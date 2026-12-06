import { describe, expect, it } from "vitest";
import {
  type Coil,
  type Condition,
  createSimulation,
  type Program,
  type Simulation,
} from "./index";

const at = { x: 0, y: 0 };

function wire(id: string, from: [string, string], to: [string, string]) {
  return {
    id,
    from: { component: from[0], port: from[1] },
    to: { component: to[0], port: to[1] },
  };
}

/** Supply → Start button → I0, supply → Stop button → I1, and Q0 → lamp → 0V. */
function startStop(): Simulation {
  const result = createSimulation({
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "start", model: "push-button", position: at },
      { id: "stop", model: "push-button", position: at },
      { id: "plc", model: "controller", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("p1", ["psu", "+24V"], ["plc", "+24V"]),
      wire("p2", ["psu", "0V"], ["plc", "0V"]),
      wire("w1", ["psu", "+24V"], ["start", "1"]),
      wire("w2", ["start", "2"], ["plc", "I0"]),
      wire("w3", ["psu", "+24V"], ["stop", "1"]),
      wire("w4", ["stop", "2"], ["plc", "I1"]),
      wire("w5", ["plc", "Q0"], ["lamp", "X1"]),
      wire("w6", ["lamp", "X2"], ["psu", "0V"]),
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

function contact(
  address: string,
  kind: "normally-open" | "rising-edge" = "normally-open",
): Condition {
  return { type: "contact", address, contact: kind };
}

function rungs(...list: [condition: Condition, coil: Coil][]): Program {
  return { rungs: list.map(([condition, coil]) => ({ condition, coil })) };
}

function downloaded(simulation: Simulation, p: Program) {
  const result = simulation.download("plc", p);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return simulation;
}

function lampLit(simulation: Simulation) {
  const lamp = simulation.snapshot().components.lamp;
  return lamp?.model === "lamp" && lamp.lit;
}

/** Whether the lamp is lit after each of `scans` Scans. */
function litPerScan(simulation: Simulation, scans: number): boolean[] {
  return Array.from({ length: scans }, () => {
    simulation.step(10);
    return lampLit(simulation);
  });
}

const latch = rungs(
  [contact("%I0.0"), { address: "%Q0.0", kind: "set" }],
  [contact("%I0.1"), { address: "%Q0.0", kind: "reset" }],
);

describe("Set and Reset Coils", () => {
  it("latch the lamp on with Start and off with Stop", () => {
    const simulation = downloaded(startStop(), latch);
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);

    simulation.interact("start", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("start", { type: "release" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("stop", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);

    simulation.interact("stop", { type: "release" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
  });

  it("follow Rung order when both write one Address in a Scan, so the last Rung wins", () => {
    const simulation = downloaded(startStop(), latch);
    simulation.interact("start", { type: "press" });
    simulation.interact("stop", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);

    const setLast = downloaded(
      startStop(),
      rungs(
        [contact("%I0.1"), { address: "%Q0.0", kind: "reset" }],
        [contact("%I0.0"), { address: "%Q0.0", kind: "set" }],
      ),
    );
    setLast.interact("start", { type: "press" });
    setLast.interact("stop", { type: "press" });
    setLast.step(10);
    expect(lampLit(setLast)).toBe(true);
  });

  it("are not reported as a double Coil", () => {
    const result = startStop().download("plc", latch);
    expect(result.ok && result.warnings).toEqual([]);
  });

  it("are reported as a double Coil next to a plain Coil on the same Address", () => {
    const result = startStop().download(
      "plc",
      rungs(
        [contact("%I0.0"), { address: "%Q0.0", kind: "set" }],
        [contact("%I0.1"), { address: "%Q0.0" }],
      ),
    );
    expect(result.ok && result.warnings).toEqual([
      expect.objectContaining({ code: "double-coil", rungs: [0, 1] }),
    ]);
  });

  it("write a %M memory bit that keeps its value until a Download", () => {
    const program = rungs(
      [contact("%I0.0"), { address: "%M7", kind: "set" }],
      [contact("%M7"), { address: "%Q0.0" }],
    );
    const simulation = downloaded(startStop(), program);
    simulation.interact("start", { type: "press" });
    simulation.step(10);
    simulation.interact("start", { type: "release" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, program);
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
  });

  it("cannot write an input", () => {
    const result = startStop().download(
      "plc",
      rungs([contact("%I0.1"), { address: "%I0.0", kind: "reset" }]),
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual([
      expect.objectContaining({
        code: "coil-writes-input",
        path: ["rungs", 0, "coil", "address"],
      }),
    ]);
  });
});

describe("a rising-edge Contact", () => {
  it("is true in exactly one Scan while its button is held", () => {
    const simulation = downloaded(
      startStop(),
      rungs([contact("%I0.0", "rising-edge"), { address: "%Q0.0" }]),
    );
    expect(litPerScan(simulation, 2)).toEqual([false, false]);

    simulation.interact("start", { type: "press" });
    expect(litPerScan(simulation, 5)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);

    simulation.interact("start", { type: "release" });
    expect(litPerScan(simulation, 2)).toEqual([false, false]);

    simulation.interact("start", { type: "press" });
    expect(litPerScan(simulation, 2)).toEqual([true, false]);
  });

  it("toggles a latch once per press", () => {
    const simulation = downloaded(
      startStop(),
      rungs(
        [
          {
            type: "series",
            conditions: [
              contact("%I0.0", "rising-edge"),
              { type: "contact", address: "%Q0.0", contact: "normally-closed" },
            ],
          },
          { address: "%M0", kind: "set" },
        ],
        [
          {
            type: "series",
            conditions: [contact("%I0.0", "rising-edge"), contact("%Q0.0")],
          },
          { address: "%M0", kind: "reset" },
        ],
        [contact("%M0"), { address: "%Q0.0" }],
      ),
    );
    simulation.interact("start", { type: "press" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("start", { type: "release" });
    simulation.step(100);
    simulation.interact("start", { type: "press" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
  });

  it("keeps track of its Address while another branch already makes the Rung true", () => {
    const simulation = downloaded(
      startStop(),
      rungs([
        {
          type: "parallel",
          conditions: [contact("%I0.1"), contact("%I0.0", "rising-edge")],
        },
        { address: "%Q0.0" },
      ]),
    );
    simulation.interact("stop", { type: "press" });
    simulation.interact("start", { type: "press" });
    simulation.step(100);
    simulation.interact("stop", { type: "release" });
    expect(litPerScan(simulation, 2)).toEqual([false, false]);
  });

  it("sees an Address that is already on as a new edge after a Download", () => {
    const program = rungs([
      contact("%I0.0", "rising-edge"),
      { address: "%Q0.0", kind: "set" },
    ]);
    const simulation = downloaded(startStop(), program);
    simulation.interact("start", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, program);
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("works on a symbolic name", () => {
    const simulation = downloaded(startStop(), {
      symbols: [{ name: "Start", address: "%I0.0" }],
      rungs: [
        {
          condition: contact("Start", "rising-edge"),
          coil: { address: "%Q0.0" },
        },
      ],
    });
    simulation.interact("start", { type: "press" });
    expect(litPerScan(simulation, 2)).toEqual([true, false]);
  });
});
