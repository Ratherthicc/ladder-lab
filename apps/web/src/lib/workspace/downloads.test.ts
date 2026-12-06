import {
  createSimulation,
  type Program,
  type Simulation,
  type Workspace,
} from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { deleteComponent, setProgram } from "./document";
import { download, downloadSaved, keepPresent } from "./downloads";

const at = { x: 0, y: 0 };

const lampFromButton: Program = {
  rungs: [
    {
      condition: {
        type: "series",
        conditions: [
          { type: "contact", address: "%I0.0", contact: "normally-open" },
        ],
      },
      coil: { address: "%Q0.0" },
    },
  ],
};

/** A powered Controller with a push button on I0 and a lamp on Q0. */
const bench: Workspace = {
  version: 1,
  components: [
    { id: "PS1", model: "power-supply-24v", position: at },
    { id: "K1", model: "controller", position: at },
    { id: "S1", model: "push-button", position: at },
    { id: "H1", model: "lamp", position: at },
  ],
  wires: [
    {
      id: "W1",
      from: { component: "PS1", port: "+24V" },
      to: { component: "K1", port: "+24V" },
    },
    {
      id: "W2",
      from: { component: "PS1", port: "0V" },
      to: { component: "K1", port: "0V" },
    },
    {
      id: "W3",
      from: { component: "PS1", port: "+24V" },
      to: { component: "S1", port: "1" },
    },
    {
      id: "W4",
      from: { component: "S1", port: "2" },
      to: { component: "K1", port: "I0" },
    },
    {
      id: "W5",
      from: { component: "K1", port: "Q0" },
      to: { component: "H1", port: "X1" },
    },
    {
      id: "W6",
      from: { component: "H1", port: "X2" },
      to: { component: "PS1", port: "0V" },
    },
  ],
};

function start(workspace: Workspace): Simulation {
  const result = createSimulation(workspace);
  if (!result.ok) throw new Error(result.errors[0]?.message);
  return result.simulation;
}

function lampLitWhilePressed(simulation: Simulation): boolean {
  simulation.interact("S1", { type: "press" });
  simulation.step(50);
  const lamp = simulation.snapshot().components.H1;
  simulation.interact("S1", { type: "release" });
  simulation.step(50);
  return lamp?.model === "lamp" && lamp.lit;
}

describe("Downloading a Program", () => {
  it("makes the push button switch the lamp through the Rung", () => {
    const workspace = setProgram(bench, "K1", lampFromButton);
    const simulation = start(workspace);
    expect(lampLitWhilePressed(simulation)).toBe(false);

    const { result, downloaded } = download(simulation, workspace, "K1", {});
    expect(result.ok).toBe(true);
    expect(downloaded).toEqual({ K1: lampFromButton });
    expect(lampLitWhilePressed(simulation)).toBe(true);
  });

  it("keeps the previous Program running when the edited one is invalid", () => {
    const workspace = setProgram(bench, "K1", lampFromButton);
    const simulation = start(workspace);
    const first = download(simulation, workspace, "K1", {});

    const broken: Program = {
      rungs: [{ ...lampFromButton.rungs[0], coil: { address: "%Q0.9" } }],
    } as Program;
    const { result, downloaded } = download(
      simulation,
      setProgram(workspace, "K1", broken),
      "K1",
      first.downloaded,
    );
    expect(result.ok).toBe(false);
    expect(downloaded).toBe(first.downloaded);
    expect(lampLitWhilePressed(simulation)).toBe(true);
  });

  it("Downloads an empty Program for a Controller that has none yet", () => {
    const simulation = start(bench);
    const { result, downloaded } = download(simulation, bench, "K1", {});
    expect(result.ok).toBe(true);
    expect(downloaded).toEqual({ K1: { rungs: [] } });
  });
});

describe("starting a Simulation", () => {
  it("Downloads every Controller's saved Program", () => {
    const workspace = setProgram(bench, "K1", lampFromButton);
    const simulation = start(workspace);
    expect(downloadSaved(simulation, workspace)).toEqual({
      K1: lampFromButton,
    });
    expect(lampLitWhilePressed(simulation)).toBe(true);
  });

  it("leaves out a saved Program the Controller rejects", () => {
    const broken = {
      rungs: [{ ...lampFromButton.rungs[0], coil: { address: "%I0.0" } }],
    } as Program;
    const workspace = setProgram(bench, "K1", broken);
    expect(downloadSaved(start(workspace), workspace)).toEqual({});
  });
});

describe("forgetting Downloads", () => {
  it("drops the record of a Controller that left the Workspace", () => {
    const downloaded = { K1: lampFromButton };
    expect(keepPresent(downloaded, deleteComponent(bench, "K1"))).toEqual({});
  });

  it("returns the same record when every Controller is still there", () => {
    const downloaded = { K1: lampFromButton };
    expect(keepPresent(downloaded, bench)).toBe(downloaded);
  });
});
