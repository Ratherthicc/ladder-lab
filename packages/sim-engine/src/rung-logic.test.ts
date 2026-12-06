import { describe, expect, it } from "vitest";
import {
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

/** Supply → push button → I0, and Q0 → lamp → 0V. */
function finishLine(): Simulation {
  const result = createSimulation({
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "button", model: "push-button", position: at },
      { id: "plc", model: "controller", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("p1", ["psu", "+24V"], ["plc", "+24V"]),
      wire("p2", ["psu", "0V"], ["plc", "0V"]),
      wire("w1", ["psu", "+24V"], ["button", "1"]),
      wire("w2", ["button", "2"], ["plc", "I0"]),
      wire("w3", ["plc", "Q0"], ["lamp", "X1"]),
      wire("w4", ["lamp", "X2"], ["psu", "0V"]),
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

function contact(
  address: string,
  kind: "normally-open" | "normally-closed" = "normally-open",
): Condition {
  return { type: "contact", address, contact: kind };
}

function rungs(...list: [condition: Condition, coil: string][]): Program {
  return {
    rungs: list.map(([condition, coil]) => ({
      condition,
      coil: { address: coil },
    })),
  };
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

function outputs(simulation: Simulation) {
  const plc = simulation.snapshot().components.plc;
  return plc?.model === "controller" ? plc.outputs : undefined;
}

describe("a normally closed Contact", () => {
  it("keeps the lamp lit until its button is pressed", () => {
    const simulation = downloaded(
      finishLine(),
      rungs([contact("%I0.0", "normally-closed"), "%Q0.0"]),
    );
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);

    simulation.interact("button", { type: "release" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });
});

describe("%M memory bits", () => {
  it("carry a value from one Rung to a later Rung in the same Scan", () => {
    const simulation = downloaded(
      finishLine(),
      rungs([contact("%I0.0"), "%M0"], [contact("%M0"), "%Q0.0"]),
    );
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("are read before a later Rung writes them, so an earlier Rung sees the last Scan's value", () => {
    const simulation = downloaded(
      finishLine(),
      rungs([contact("%M0"), "%Q0.0"], [contact("%I0.0"), "%M0"]),
    );
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("keep their value between Scans and are cleared by a Download", () => {
    const latch = rungs(
      [
        {
          type: "parallel",
          conditions: [contact("%I0.0"), contact("%M255")],
        },
        "%M255",
      ],
      [contact("%M255"), "%Q0.0"],
    );
    const simulation = downloaded(finishLine(), latch);
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    simulation.interact("button", { type: "release" });
    simulation.step(100);
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, latch);
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
  });

  it("number 256, from %M0 to %M255", () => {
    const result = finishLine().download(
      "plc",
      rungs([contact("%M256"), "%M0"], [contact("%M01"), "%Q0.0"]),
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "unknown-address",
          path: ["rungs", 0, "condition", "address"],
        }),
        expect.objectContaining({
          code: "malformed-address",
          path: ["rungs", 1, "condition", "address"],
        }),
      ],
    });
  });
});

describe("a double coil", () => {
  it("lets the last Rung win and warns, naming both Rungs", () => {
    const simulation = finishLine();
    const result = simulation.download(
      "plc",
      rungs(
        [contact("%I0.0"), "%Q0.0"],
        [contact("%I0.0"), "%Q0.1"],
        [contact("%I0.0", "normally-closed"), "%Q0.0"],
      ),
    );
    expect(result).toEqual({
      ok: true,
      warnings: [
        {
          code: "double-coil",
          path: ["rungs", 2, "coil", "address"],
          rungs: [0, 2],
          message: expect.stringContaining("%Q0.0"),
        },
      ],
    });

    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(outputs(simulation)).toEqual([false, true, false, false]);
  });

  it("is found through symbolic names", () => {
    const result = finishLine().download("plc", {
      symbols: [{ name: "Lamp", address: "%Q0.0" }],
      rungs: [
        { condition: contact("%I0.0"), coil: { address: "Lamp" } },
        { condition: contact("%I0.0"), coil: { address: "%Q0.0" } },
      ],
    });
    expect(result).toEqual({
      ok: true,
      warnings: [
        expect.objectContaining({ code: "double-coil", rungs: [0, 1] }),
      ],
    });
  });

  it("is not reported for a Program without one", () => {
    expect(
      finishLine().download("plc", rungs([contact("%I0.0"), "%Q0.0"])),
    ).toEqual({ ok: true, warnings: [] });
  });
});

describe("symbolic names", () => {
  it("stand for their Address in Contacts and Coils", () => {
    const simulation = downloaded(finishLine(), {
      symbols: [
        { name: "StartButton", address: "%I0.0" },
        { name: "Running", address: "%M7" },
        { name: "Lamp", address: "%Q0.0" },
      ],
      rungs: [
        { condition: contact("StartButton"), coil: { address: "Running" } },
        { condition: contact("Running"), coil: { address: "Lamp" } },
      ],
    });
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("reject the Download when a name is unknown, used twice or names a bad Address", () => {
    const simulation = downloaded(
      finishLine(),
      rungs([contact("%I0.0"), "%Q0.0"]),
    );
    const result = simulation.download("plc", {
      symbols: [
        { name: "Lamp", address: "%Q0.0" },
        { name: "Lamp", address: "%Q0.1" },
        { name: "Nowhere", address: "%Q0.9" },
        { name: "Input", address: "%I0.0" },
      ],
      rungs: [
        { condition: contact("StopButton"), coil: { address: "Lamp" } },
        { condition: contact("%I0.0"), coil: { address: "Input" } },
      ],
    });
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "duplicate-symbol",
          path: ["symbols", 1, "name"],
        }),
        expect.objectContaining({
          code: "unknown-address",
          path: ["symbols", 2, "address"],
        }),
        expect.objectContaining({
          code: "unknown-symbol",
          path: ["rungs", 0, "condition", "address"],
        }),
        expect.objectContaining({
          code: "coil-writes-input",
          path: ["rungs", 1, "coil", "address"],
        }),
      ],
    });

    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("must not look like an Address", () => {
    const result = finishLine().download("plc", {
      symbols: [{ name: "%Q0.0", address: "%Q0.1" }],
      rungs: [],
    });
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "invalid-program",
          path: ["symbols", 0, "name"],
        }),
      ],
    });
  });
});
