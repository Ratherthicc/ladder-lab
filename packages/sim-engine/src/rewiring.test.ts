import { describe, expect, it } from "vitest";
import { createSimulation, type Program, type Simulation } from "./index";

const at = { x: 0, y: 0 };

function wire(id: string, from: [string, string], to: [string, string]) {
  return {
    id,
    from: { component: from[0], port: from[1] },
    to: { component: to[0], port: to[1] },
  };
}

function simulationOf(document: unknown) {
  const result = createSimulation(document);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

function updated(simulation: Simulation, document: unknown) {
  const result = simulation.updateWorkspace(document);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return simulation;
}

const lightWhilePressed: Program = {
  rungs: [
    {
      condition: {
        type: "contact",
        address: "%I0.0",
        contact: "normally-open",
      },
      coil: { address: "%Q0.0" },
    },
  ],
};

const lightWhileReleased: Program = {
  rungs: [
    {
      condition: {
        type: "contact",
        address: "%I0.0",
        contact: "normally-closed",
      },
      coil: { address: "%Q0.0" },
    },
  ],
};

/** Supply → push button → I0, and Q0 → lamp → 0V. */
function finishLine({
  lampWired = true,
  program,
}: {
  lampWired?: boolean;
  program?: Program;
} = {}) {
  return {
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "button", model: "push-button", position: at },
      { id: "plc", model: "controller", position: at, program },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("p1", ["psu", "+24V"], ["plc", "+24V"]),
      wire("p2", ["psu", "0V"], ["plc", "0V"]),
      wire("w1", ["psu", "+24V"], ["button", "1"]),
      wire("w2", ["button", "2"], ["plc", "I0"]),
      ...(lampWired ? [wire("w3", ["plc", "Q0"], ["lamp", "X1"])] : []),
      wire("w4", ["lamp", "X2"], ["psu", "0V"]),
    ],
  };
}

function running(document: unknown, program: Program) {
  const simulation = simulationOf(document);
  const result = simulation.download("plc", program);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return simulation;
}

function lit(simulation: Simulation, id = "lamp") {
  const lamp = simulation.snapshot().components[id];
  return lamp?.model === "lamp" && lamp.lit;
}

describe("rewiring a running Simulation", () => {
  it("turns the lamp off when its Wire is removed and on again when it is added back", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lit(simulation)).toBe(true);

    updated(simulation, finishLine({ lampWired: false }));
    expect(lit(simulation)).toBe(false);

    updated(simulation, finishLine());
    expect(lit(simulation)).toBe(true);
    expect(simulation.snapshot().components.button).toEqual({
      model: "push-button",
      pressed: true,
    });
    simulation.step(10);
    expect(lit(simulation)).toBe(true);
  });

  it("keeps the Downloaded Program running after a rewire", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    updated(simulation, finishLine({ lampWired: false }));
    updated(simulation, finishLine());
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lit(simulation)).toBe(true);
  });

  it("keeps a stopped Controller in Stop", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    simulation.interact("plc", { type: "stop" });
    updated(simulation, finishLine({ lampWired: false }));
    expect(simulation.snapshot().components.plc).toMatchObject({
      mode: "stop",
    });
  });

  it("lights a new lamp added to an already powered Net at once", () => {
    const simulation = simulationOf({
      version: 1,
      components: [{ id: "psu", model: "power-supply-24v", position: at }],
      wires: [],
    });
    updated(simulation, {
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "lamp", model: "lamp", position: at },
      ],
      wires: [
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
      ],
    });
    expect(lit(simulation)).toBe(true);
  });

  it("drops a removed Component's state, so re-adding the same id starts it fresh", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    simulation.interact("button", { type: "press" });
    simulation.step(10);

    const withoutButton = finishLine();
    withoutButton.components = withoutButton.components.filter(
      (c) => c.id !== "button",
    );
    withoutButton.wires = withoutButton.wires.filter(
      (w) => w.from.component !== "button" && w.to.component !== "button",
    );
    updated(simulation, withoutButton);
    expect(simulation.snapshot().components.button).toBeUndefined();

    updated(simulation, finishLine());
    expect(simulation.snapshot().components.button).toEqual({
      model: "push-button",
      pressed: false,
    });
  });

  it("starts a Component fresh when its id now names a different Component Model", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    simulation.interact("button", { type: "press" });
    const document = finishLine();
    const button = document.components.find((c) => c.id === "button");
    if (button) button.model = "push-button-nc";
    updated(simulation, document);
    expect(simulation.snapshot().components.button).toEqual({
      model: "push-button-nc",
      pressed: false,
    });
  });

  it("Scans a Controller added while running", () => {
    const simulation = simulationOf({ version: 1, components: [], wires: [] });
    simulation.step(25);
    updated(simulation, finishLine());
    const result = simulation.download("plc", lightWhilePressed);
    expect(result.ok).toBe(true);
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lit(simulation)).toBe(true);
  });

  it("does not run a Program edited in the document until it is Downloaded", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    updated(simulation, finishLine({ program: lightWhileReleased }));
    simulation.step(10);
    expect(lit(simulation)).toBe(false);

    simulation.download("plc", lightWhileReleased);
    simulation.step(10);
    expect(lit(simulation)).toBe(true);
  });

  it("rejects an invalid document and keeps running on the old one", () => {
    const simulation = running(finishLine(), lightWhilePressed);
    simulation.interact("button", { type: "press" });
    simulation.step(10);

    const result = simulation.updateWorkspace({
      version: 1,
      components: [{ id: "lamp", model: "lamp", position: at }],
      wires: [wire("w1", ["psu", "+24V"], ["lamp", "X1"])],
    });
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "unknown-component",
          path: ["wires", 0, "from", "component"],
        }),
      ],
    });
    expect(lit(simulation)).toBe(true);
    simulation.interact("button", { type: "release" });
    simulation.step(10);
    expect(lit(simulation)).toBe(false);
  });
});
