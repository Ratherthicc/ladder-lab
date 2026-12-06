import { describe, expect, it } from "vitest";
import {
  type Coil,
  type Condition,
  type CounterDeclaration,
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

/** Supply → Count button → I0, supply → Reset button → I1, and Q0 → lamp → 0V. */
function countAndReset(): Simulation {
  const result = createSimulation({
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "count", model: "push-button", position: at },
      { id: "reset", model: "push-button", position: at },
      { id: "plc", model: "controller", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("p1", ["psu", "+24V"], ["plc", "+24V"]),
      wire("p2", ["psu", "0V"], ["plc", "0V"]),
      wire("w1", ["psu", "+24V"], ["count", "1"]),
      wire("w2", ["count", "2"], ["plc", "I0"]),
      wire("w3", ["psu", "+24V"], ["reset", "1"]),
      wire("w4", ["reset", "2"], ["plc", "I1"]),
      wire("w5", ["plc", "Q0"], ["lamp", "X1"]),
      wire("w6", ["lamp", "X2"], ["psu", "0V"]),
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

function contact(address: string): Condition {
  return { type: "contact", address, contact: "normally-open" };
}

function program(
  counters: CounterDeclaration[],
  ...list: [condition: Condition, coil: Coil][]
): Program {
  return {
    counters,
    rungs: list.map(([condition, coil]) => ({ condition, coil })),
  };
}

/** I0 counts on %C0, I1 resets it, and %C0.Q lights the lamp. */
const countToThree = program(
  [{ address: "%C0", presetCount: 3 }],
  [contact("%I0.0"), { address: "%C0" }],
  [contact("%I0.1"), { address: "%C0.R" }],
  [contact("%C0.Q"), { address: "%Q0.0" }],
);

function downloaded(simulation: Simulation, p: Program) {
  const result = simulation.download("plc", p);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return simulation;
}

function lampLit(simulation: Simulation) {
  const lamp = simulation.snapshot().components.lamp;
  return lamp?.model === "lamp" && lamp.lit;
}

function counters(simulation: Simulation) {
  const plc = simulation.snapshot().components.plc;
  return plc?.model === "controller" ? plc.counters : undefined;
}

function click(simulation: Simulation, button: string, holdMs = 10) {
  simulation.interact(button, { type: "press" });
  simulation.step(holdMs);
  simulation.interact(button, { type: "release" });
  simulation.step(10);
}

function downloadErrors(p: unknown) {
  const result = countAndReset().download("plc", p as Program);
  return result.ok ? [] : result.errors;
}

describe("an up Counter", () => {
  it("turns its output on after as many presses as its preset", () => {
    const simulation = downloaded(countAndReset(), countToThree);
    expect(counters(simulation)).toEqual({ "%C0": { count: 0 } });

    click(simulation, "count");
    click(simulation, "count");
    expect(counters(simulation)).toEqual({ "%C0": { count: 2 } });
    expect(lampLit(simulation)).toBe(false);

    click(simulation, "count");
    simulation.step(10);
    expect(counters(simulation)).toEqual({ "%C0": { count: 3 } });
    expect(lampLit(simulation)).toBe(true);
  });

  it("counts a held button once", () => {
    const simulation = downloaded(countAndReset(), countToThree);
    click(simulation, "count", 500);
    expect(counters(simulation)).toEqual({ "%C0": { count: 1 } });
  });

  it("keeps counting past its preset with the output on", () => {
    const simulation = downloaded(countAndReset(), countToThree);
    for (let i = 0; i < 5; i++) click(simulation, "count");
    simulation.step(10);
    expect(counters(simulation)).toEqual({ "%C0": { count: 5 } });
    expect(lampLit(simulation)).toBe(true);
  });

  it("is zeroed by its reset input, which turns the output off", () => {
    const simulation = downloaded(countAndReset(), countToThree);
    for (let i = 0; i < 3; i++) click(simulation, "count");
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    click(simulation, "reset");
    simulation.step(10);
    expect(counters(simulation)).toEqual({ "%C0": { count: 0 } });
    expect(lampLit(simulation)).toBe(false);
  });

  it("does not count while its reset input is on, whatever the Rung order", () => {
    const resetFirst = program(
      [{ address: "%C0", presetCount: 3 }],
      [contact("%I0.1"), { address: "%C0.R" }],
      [contact("%I0.0"), { address: "%C0" }],
    );
    for (const p of [countToThree, resetFirst]) {
      const simulation = downloaded(countAndReset(), p);
      simulation.interact("reset", { type: "press" });
      click(simulation, "count");
      expect(counters(simulation)).toEqual({ "%C0": { count: 0 } });
    }
  });

  it("is reset by a Download", () => {
    const simulation = downloaded(countAndReset(), countToThree);
    for (let i = 0; i < 3; i++) click(simulation, "count");
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, countToThree);
    simulation.step(10);
    expect(counters(simulation)).toEqual({ "%C0": { count: 0 } });
    expect(lampLit(simulation)).toBe(false);
  });

  it("can be named by a symbolic name", () => {
    const simulation = downloaded(countAndReset(), {
      symbols: [{ name: "Parts", address: "%C5" }],
      counters: [{ address: "%C5", presetCount: 1 }],
      rungs: [{ condition: contact("%I0.0"), coil: { address: "Parts" } }],
    });
    click(simulation, "count");
    expect(counters(simulation)).toEqual({ "%C5": { count: 1 } });
  });

  it("appears in the snapshot only when declared", () => {
    const simulation = downloaded(
      countAndReset(),
      program([], [contact("%I0.0"), { address: "%Q0.0" }]),
    );
    expect(counters(simulation)).toEqual({});
  });
});

describe("a Program with Counters", () => {
  it("must declare a Counter it uses", () => {
    expect(
      downloadErrors(program([], [contact("%C1.Q"), { address: "%Q0.0" }])),
    ).toEqual([
      expect.objectContaining({
        code: "undeclared-counter",
        path: ["rungs", 0, "condition", "address"],
      }),
    ]);
  });

  it("declares Counters on %C0 to %C63 only", () => {
    expect(
      downloadErrors(program([{ address: "%C64", presetCount: 1 }])),
    ).toEqual([
      expect.objectContaining({
        code: "unknown-address",
        path: ["counters", 0, "address"],
      }),
    ]);
    expect(
      downloadErrors(program([{ address: "%M0", presetCount: 1 }])),
    ).toEqual([
      expect.objectContaining({
        code: "not-a-counter-address",
        path: ["counters", 0, "address"],
      }),
    ]);
    expect(
      downloadErrors(program([{ address: "%C0.Q", presetCount: 1 }])),
    ).toEqual([
      expect.objectContaining({
        code: "not-a-counter-address",
        path: ["counters", 0, "address"],
      }),
    ]);
  });

  it("declares each Counter once", () => {
    expect(
      downloadErrors(
        program([
          { address: "%C0", presetCount: 1 },
          { address: "%C0", presetCount: 2 },
        ]),
      ),
    ).toEqual([
      expect.objectContaining({
        code: "duplicate-counter",
        path: ["counters", 1, "address"],
      }),
    ]);
  });

  it("needs a preset of at least one", () => {
    expect(
      downloadErrors(program([{ address: "%C0", presetCount: 0 }])),
    ).toEqual([
      expect.objectContaining({
        code: "invalid-program",
        path: ["counters", 0, "presetCount"],
      }),
    ]);
  });

  it("cannot write a Counter's output", () => {
    expect(
      downloadErrors(
        program(
          [{ address: "%C0", presetCount: 1 }],
          [contact("%I0.0"), { address: "%C0.Q" }],
        ),
      ),
    ).toEqual([
      expect.objectContaining({
        code: "coil-writes-counter-output",
        path: ["rungs", 0, "coil", "address"],
      }),
    ]);
  });

  it("drives a Counter's inputs with plain Coils only", () => {
    for (const address of ["%C0", "%C0.R"]) {
      expect(
        downloadErrors(
          program(
            [{ address: "%C0", presetCount: 1 }],
            [contact("%I0.0"), { address, kind: "set" }],
          ),
        ),
      ).toEqual([
        expect.objectContaining({
          code: "counter-coil-kind",
          path: ["rungs", 0, "coil", "kind"],
        }),
      ]);
    }
  });

  it("cannot read a Counter's inputs with a Contact", () => {
    for (const address of ["%C0", "%C0.R"]) {
      expect(
        downloadErrors(
          program(
            [{ address: "%C0", presetCount: 1 }],
            [contact(address), { address: "%Q0.0" }],
          ),
        ),
      ).toEqual([
        expect.objectContaining({
          code: "contact-reads-counter-input",
          path: ["rungs", 0, "condition", "address"],
        }),
      ]);
    }
  });
});
