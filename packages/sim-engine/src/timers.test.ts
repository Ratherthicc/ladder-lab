import { describe, expect, it } from "vitest";
import {
  type Condition,
  createSimulation,
  type Program,
  type Simulation,
  type TimerDeclaration,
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

function contact(address: string): Condition {
  return { type: "contact", address, contact: "normally-open" };
}

/** The button drives the timer's input and the timer's output lights the lamp. */
function delayed(type: TimerDeclaration["type"], presetMs = 500): Program {
  return {
    timers: [{ address: "%TM0", type, presetMs }],
    rungs: [
      { condition: contact("%I0.0"), coil: { address: "%TM0" } },
      { condition: contact("%TM0.Q"), coil: { address: "%Q0.0" } },
    ],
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

function timers(simulation: Simulation) {
  const plc = simulation.snapshot().components.plc;
  return plc?.model === "controller" ? plc.timers : undefined;
}

describe("an on-delay timer", () => {
  it("turns its output on once its input has been on for the preset", () => {
    const simulation = downloaded(finishLine(), delayed("on-delay"));
    simulation.interact("button", { type: "press" });
    simulation.step(490);
    expect(lampLit(simulation)).toBe(false);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 490 } });

    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 500 } });
  });

  it("starts over when its input is released before the preset", () => {
    const simulation = downloaded(finishLine(), delayed("on-delay"));
    simulation.interact("button", { type: "press" });
    simulation.step(300);
    simulation.interact("button", { type: "release" });
    simulation.step(10);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 0 } });

    simulation.interact("button", { type: "press" });
    simulation.step(490);
    expect(lampLit(simulation)).toBe(false);
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("turns its output off as soon as its input is released", () => {
    const simulation = downloaded(finishLine(), delayed("on-delay"));
    simulation.interact("button", { type: "press" });
    simulation.step(600);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 500 } });

    simulation.interact("button", { type: "release" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);
  });
});

describe("an off-delay timer", () => {
  it("keeps its output on for the preset after its input turns off", () => {
    const simulation = downloaded(finishLine(), delayed("off-delay"));
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("button", { type: "release" });
    simulation.step(490);
    expect(lampLit(simulation)).toBe(true);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 490 } });

    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 500 } });
  });

  it("cancels the delay when its input turns back on", () => {
    const simulation = downloaded(finishLine(), delayed("off-delay"));
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    simulation.interact("button", { type: "release" });
    simulation.step(300);
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 0 } });

    simulation.interact("button", { type: "release" });
    simulation.step(490);
    expect(lampLit(simulation)).toBe(true);
    simulation.step(10);
    expect(lampLit(simulation)).toBe(false);
  });

  it("is off after a Download until its input first turns on", () => {
    const simulation = downloaded(finishLine(), delayed("off-delay"));
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
    expect(timers(simulation)).toEqual({ "%TM0": { elapsedMs: 0 } });
  });
});

describe("a Download", () => {
  it("resets every timer", () => {
    const p: Program = {
      timers: [
        { address: "%TM0", type: "on-delay", presetMs: 500 },
        { address: "%TM63", type: "off-delay", presetMs: 1000 },
      ],
      rungs: [
        { condition: contact("%I0.0"), coil: { address: "%TM0" } },
        { condition: contact("%I0.0"), coil: { address: "%TM63" } },
        {
          condition: {
            type: "parallel",
            conditions: [contact("%TM0.Q"), contact("%TM63.Q")],
          },
          coil: { address: "%Q0.0" },
        },
      ],
    };
    const simulation = downloaded(finishLine(), p);
    simulation.interact("button", { type: "press" });
    simulation.step(600);
    simulation.interact("button", { type: "release" });
    simulation.step(200);
    expect(timers(simulation)).toEqual({
      "%TM0": { elapsedMs: 0 },
      "%TM63": { elapsedMs: 200 },
    });
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, p);
    simulation.step(10);
    expect(timers(simulation)).toEqual({
      "%TM0": { elapsedMs: 0 },
      "%TM63": { elapsedMs: 0 },
    });
    expect(lampLit(simulation)).toBe(false);
  });
});

describe("timer declarations", () => {
  it("can be reached through symbolic names", () => {
    const simulation = downloaded(finishLine(), {
      symbols: [
        { name: "Delay", address: "%TM3" },
        { name: "DelayDone", address: "%TM3.Q" },
      ],
      timers: [{ address: "%TM3", type: "on-delay", presetMs: 20 }],
      rungs: [
        { condition: contact("%I0.0"), coil: { address: "Delay" } },
        { condition: contact("DelayDone"), coil: { address: "%Q0.0" } },
      ],
    });
    simulation.interact("button", { type: "press" });
    simulation.step(20);
    expect(lampLit(simulation)).toBe(true);
  });

  it("reject a Download that misuses a timer", () => {
    const result = finishLine().download("plc", {
      timers: [
        { address: "%TM0", type: "on-delay", presetMs: 500 },
        { address: "%TM0", type: "off-delay", presetMs: 500 },
        { address: "%M0", type: "on-delay", presetMs: 500 },
        { address: "%TM64", type: "on-delay", presetMs: 500 },
      ],
      rungs: [
        { condition: contact("%TM1.Q"), coil: { address: "%Q0.0" } },
        { condition: contact("%TM0"), coil: { address: "%Q0.1" } },
        { condition: contact("%I0.0"), coil: { address: "%TM0.Q" } },
        { condition: contact("%I0.0"), coil: { address: "%TM0", kind: "set" } },
      ],
    });
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "duplicate-timer",
          path: ["timers", 1, "address"],
        }),
        expect.objectContaining({
          code: "not-a-timer-address",
          path: ["timers", 2, "address"],
        }),
        expect.objectContaining({
          code: "unknown-address",
          path: ["timers", 3, "address"],
        }),
        expect.objectContaining({
          code: "undeclared-timer",
          path: ["rungs", 0, "condition", "address"],
        }),
        expect.objectContaining({
          code: "contact-reads-timer-input",
          path: ["rungs", 1, "condition", "address"],
        }),
        expect.objectContaining({
          code: "coil-writes-timer-output",
          path: ["rungs", 2, "coil", "address"],
        }),
        expect.objectContaining({
          code: "timer-coil-kind",
          path: ["rungs", 3, "coil", "kind"],
        }),
      ],
    });
  });

  it("need a positive whole-millisecond preset", () => {
    const result = finishLine().download("plc", {
      timers: [{ address: "%TM0", type: "on-delay", presetMs: 0 }],
      rungs: [],
    });
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "invalid-program",
          path: ["timers", 0, "presetMs"],
        }),
      ],
    });
  });
});
