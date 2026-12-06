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

function simulationOf(document: unknown) {
  const result = createSimulation(document);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

const off8 = [false, false, false, false, false, false, false, false];
const off4 = [false, false, false, false];

describe("a Controller", () => {
  it("is powered when its +24V and 0V terminals are on a supply", () => {
    const simulation = simulationOf({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "plc", model: "controller", position: at },
      ],
      wires: [
        wire("w1", ["psu", "+24V"], ["plc", "+24V"]),
        wire("w2", ["psu", "0V"], ["plc", "0V"]),
      ],
    });
    expect(simulation.snapshot().components.plc).toEqual({
      model: "controller",
      mode: "run",
      powered: true,
      inputs: off8,
      outputs: off4,
      timers: {},
      counters: {},
    });
  });

  it("is unpowered without a 0V return", () => {
    const simulation = simulationOf({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "plc", model: "controller", position: at },
      ],
      wires: [wire("w1", ["psu", "+24V"], ["plc", "+24V"])],
    });
    expect(simulation.snapshot().components.plc).toMatchObject({
      powered: false,
    });
  });
});

/** Supply → push button → I0, and Q0 → lamp → 0V. */
function finishLineWorkspace({ powered = true } = {}) {
  return {
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "button", model: "push-button", position: at },
      { id: "plc", model: "controller", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      ...(powered ? [wire("p1", ["psu", "+24V"], ["plc", "+24V"])] : []),
      wire("p2", ["psu", "0V"], ["plc", "0V"]),
      wire("w1", ["psu", "+24V"], ["button", "1"]),
      wire("w2", ["button", "2"], ["plc", "I0"]),
      wire("w3", ["plc", "Q0"], ["lamp", "X1"]),
      wire("w4", ["lamp", "X2"], ["psu", "0V"]),
    ],
  };
}

describe("a Controller's inputs", () => {
  it("show whether each input's Net is at +24V, without Scanning", () => {
    const simulation = simulationOf(finishLineWorkspace());
    simulation.interact("button", { type: "press" });
    expect(simulation.snapshot().components.plc).toMatchObject({
      inputs: [true, false, false, false, false, false, false, false],
    });
  });

  it("are all off while the Controller is unpowered", () => {
    const simulation = simulationOf(finishLineWorkspace({ powered: false }));
    simulation.interact("button", { type: "press" });
    expect(simulation.snapshot().components.plc).toMatchObject({
      powered: false,
      inputs: off8,
    });
  });
});

function contact(
  address: string,
  kind: "normally-open" | "normally-closed" = "normally-open",
) {
  return { type: "contact" as const, address, contact: kind };
}

/** One Rung per entry, each setting the Coil from the Contact. */
function program(...rungs: [condition: Condition, coil: string][]): Program {
  return {
    rungs: rungs.map(([condition, coil]) => ({
      condition,
      coil: { address: coil },
    })),
  };
}

function downloaded(simulation: Simulation, controller: string, p: Program) {
  const result = simulation.download(controller, p);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return simulation;
}

function lampLit(simulation: Simulation) {
  const lamp = simulation.snapshot().components.lamp;
  return lamp?.model === "lamp" && lamp.lit;
}

describe("a Controller running a one-Rung Program", () => {
  it("lights the lamp while the button is pressed", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      program([contact("%I0.0"), "%Q0.0"]),
    );

    simulation.interact("button", { type: "press" });
    simulation.step(20);
    expect(lampLit(simulation)).toBe(true);
    expect(simulation.snapshot().components.plc).toMatchObject({
      outputs: [true, false, false, false],
    });

    simulation.interact("button", { type: "release" });
    simulation.step(20);
    expect(lampLit(simulation)).toBe(false);
  });
});

describe("Scan timing", () => {
  function running() {
    return downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      program([contact("%I0.0"), "%Q0.0"]),
    );
  }

  it("Scans every 10 ms of simulated time, carrying leftover time to the next step", () => {
    const simulation = running();
    simulation.interact("button", { type: "press" });
    simulation.step(4);
    simulation.step(4);
    expect(lampLit(simulation)).toBe(false);
    simulation.step(4);
    expect(lampLit(simulation)).toBe(true);
  });

  it("sees an input change between two Scans only at the next Scan", () => {
    const simulation = running();
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    simulation.step(3);
    simulation.interact("button", { type: "release" });
    simulation.step(6);
    expect(lampLit(simulation)).toBe(true);
    simulation.step(1);
    expect(lampLit(simulation)).toBe(false);
  });

  it("runs several Scans in one long step", () => {
    const simulation = running();
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    simulation.interact("button", { type: "release" });
    simulation.step(1000);
    expect(lampLit(simulation)).toBe(false);
  });
});

describe("a Controller that doesn't Scan", () => {
  const lightQ0 = program([contact("%I0.0", "normally-closed"), "%Q0.0"]);

  it("has no Program in a new Simulation, so its outputs stay off", () => {
    const simulation = simulationOf(finishLineWorkspace());
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
    expect(simulation.snapshot().components.plc).toMatchObject({
      mode: "run",
      outputs: off4,
    });
  });

  it("keeps its outputs off while unpowered", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace({ powered: false })),
      "plc",
      lightQ0,
    );
    simulation.step(100);
    expect(simulation.snapshot().components.plc).toMatchObject({
      outputs: off4,
    });
  });

  it("turns its outputs off in Stop and back on in Run", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      lightQ0,
    );
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    expect(simulation.interact("plc", { type: "stop" })).toEqual({ ok: true });
    expect(lampLit(simulation)).toBe(false);
    simulation.step(100);
    expect(simulation.snapshot().components.plc).toMatchObject({
      mode: "stop",
      outputs: off4,
    });

    simulation.interact("plc", { type: "run" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("turns its outputs off as soon as it loses power", () => {
    const simulation = simulationOf({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "switch", model: "selector-switch", position: at },
        { id: "plc", model: "controller", position: at },
        { id: "lamp", model: "lamp", position: at },
      ],
      wires: [
        wire("p1", ["psu", "+24V"], ["switch", "1"]),
        wire("p2", ["switch", "2"], ["plc", "+24V"]),
        wire("p3", ["psu", "0V"], ["plc", "0V"]),
        wire("w1", ["plc", "Q0"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
      ],
    });
    simulation.interact("switch", { type: "set", position: "on" });
    downloaded(simulation, "plc", lightQ0).step(10);
    expect(lampLit(simulation)).toBe(true);

    simulation.interact("switch", { type: "set", position: "off" });
    expect(lampLit(simulation)).toBe(false);
    expect(simulation.snapshot().components.plc).toMatchObject({
      powered: false,
      outputs: off4,
    });
  });
});

describe("Download", () => {
  it("is rejected with every error, and the previous Program keeps running", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      program([contact("%I0.0"), "%Q0.0"]),
    );
    const result = simulation.download(
      "plc",
      program(
        [contact("I0.0"), "%Q0.0"],
        [contact("%I0.9"), "%Q0.4"],
        [contact("%I0.1"), "%I0.2"],
      ),
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "malformed-address",
          path: ["rungs", 0, "condition", "address"],
        }),
        expect.objectContaining({
          code: "unknown-address",
          path: ["rungs", 1, "condition", "address"],
        }),
        expect.objectContaining({
          code: "unknown-address",
          path: ["rungs", 1, "coil", "address"],
        }),
        expect.objectContaining({
          code: "coil-writes-input",
          path: ["rungs", 2, "coil", "address"],
        }),
      ],
    });

    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });

  it("is rejected for a Program of the wrong shape", () => {
    const simulation = simulationOf(finishLineWorkspace());
    const malformed = JSON.parse('{"rungs":[{"coil":{"address":"%Q0.0"}}]}');
    expect(simulation.download("plc", malformed)).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "invalid-program",
          path: ["rungs", 0, "condition"],
        }),
      ],
    });
  });

  it("is rejected for a Component that isn't a Controller, or doesn't exist", () => {
    const simulation = simulationOf(finishLineWorkspace());
    const p = program([contact("%I0.0"), "%Q0.0"]);
    expect(simulation.download("lamp", p)).toEqual({
      ok: false,
      errors: [expect.objectContaining({ code: "not-a-controller" })],
    });
    expect(simulation.download("nobody", p)).toEqual({
      ok: false,
      errors: [expect.objectContaining({ code: "unknown-component" })],
    });
  });

  it("resets the Controller's memory", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      program([contact("%I0.0", "normally-closed"), "%Q0.0"]),
    );
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);

    downloaded(simulation, "plc", program([contact("%Q0.0"), "%Q0.1"]));
    expect(lampLit(simulation)).toBe(false);
    simulation.step(10);
    expect(simulation.snapshot().components.plc).toMatchObject({
      outputs: off4,
    });
  });

  it("keeps a stopped Controller in Stop", () => {
    const simulation = simulationOf(finishLineWorkspace());
    simulation.interact("plc", { type: "stop" });
    downloaded(simulation, "plc", program([contact("%I0.0"), "%Q0.0"]));
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(simulation.snapshot().components.plc).toMatchObject({
      mode: "stop",
      outputs: off4,
    });
  });
});

describe("two Controllers in one Simulation", () => {
  it("run their own Programs independently", () => {
    const simulation = simulationOf({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "button", model: "push-button", position: at },
        { id: "a", model: "controller", position: at },
        { id: "b", model: "controller", position: at },
      ],
      wires: [
        wire("p1", ["psu", "+24V"], ["a", "+24V"]),
        wire("p2", ["psu", "0V"], ["a", "0V"]),
        wire("p3", ["psu", "+24V"], ["b", "+24V"]),
        wire("p4", ["psu", "0V"], ["b", "0V"]),
        wire("w1", ["psu", "+24V"], ["button", "1"]),
        wire("w2", ["button", "2"], ["a", "I0"]),
        wire("w3", ["button", "2"], ["b", "I0"]),
      ],
    });
    downloaded(simulation, "a", program([contact("%I0.0"), "%Q0.0"]));
    downloaded(
      simulation,
      "b",
      program([contact("%I0.0", "normally-closed"), "%Q0.3"]),
    );
    simulation.interact("b", { type: "stop" });

    simulation.interact("button", { type: "press" });
    simulation.step(10);
    const outputs = () => {
      const { a, b } = simulation.snapshot().components;
      return [a, b].map((c) => c?.model === "controller" && c.outputs);
    };
    expect(outputs()).toEqual([[true, false, false, false], off4]);

    simulation.interact("b", { type: "run" });
    simulation.interact("button", { type: "release" });
    simulation.step(10);
    expect(outputs()).toEqual([off4, [false, false, false, true]]);
  });
});

describe("a Rung's conditions", () => {
  /** I0 and I1 each wired from +24V through their own push button. */
  function twoButtons(rung: Condition) {
    const simulation = simulationOf({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "b0", model: "push-button", position: at },
        { id: "b1", model: "push-button", position: at },
        { id: "plc", model: "controller", position: at },
      ],
      wires: [
        wire("p1", ["psu", "+24V"], ["plc", "+24V"]),
        wire("p2", ["psu", "0V"], ["plc", "0V"]),
        wire("w1", ["psu", "+24V"], ["b0", "1"]),
        wire("w2", ["b0", "2"], ["plc", "I0"]),
        wire("w3", ["psu", "+24V"], ["b1", "1"]),
        wire("w4", ["b1", "2"], ["plc", "I1"]),
      ],
    });
    downloaded(simulation, "plc", program([rung, "%Q0.0"]));
    return (pressed: [boolean, boolean]) => {
      pressed.forEach((down, i) => {
        simulation.interact(`b${i}`, { type: down ? "press" : "release" });
      });
      simulation.step(10);
      const plc = simulation.snapshot().components.plc;
      return plc?.model === "controller" && plc.outputs[0];
    };
  }

  const truthTable = (
    q: (pressed: [boolean, boolean]) => boolean | undefined,
  ) => [q([false, false]), q([true, false]), q([false, true]), q([true, true])];

  it("in series are all needed", () => {
    const q = twoButtons({
      type: "series",
      conditions: [contact("%I0.0"), contact("%I0.1")],
    });
    expect(truthTable(q)).toEqual([false, false, false, true]);
  });

  it("in parallel need any one", () => {
    const q = twoButtons({
      type: "parallel",
      conditions: [contact("%I0.0"), contact("%I0.1")],
    });
    expect(truthTable(q)).toEqual([false, true, true, true]);
  });

  it("nest, with normally closed Contacts true while their Address is off", () => {
    const q = twoButtons({
      type: "parallel",
      conditions: [
        {
          type: "series",
          conditions: [contact("%I0.0"), contact("%I0.1", "normally-closed")],
        },
        {
          type: "series",
          conditions: [contact("%I0.0", "normally-closed"), contact("%I0.1")],
        },
      ],
    });
    expect(truthTable(q)).toEqual([false, true, true, false]);
  });

  it("can read an output bit written by an earlier Rung in the same Scan", () => {
    const simulation = downloaded(
      simulationOf(finishLineWorkspace()),
      "plc",
      program([contact("%I0.0"), "%Q0.1"], [contact("%Q0.1"), "%Q0.0"]),
    );
    simulation.interact("button", { type: "press" });
    simulation.step(10);
    expect(lampLit(simulation)).toBe(true);
  });
});

describe("a Program saved in the Workspace", () => {
  function withProgram(id: string, saved: unknown) {
    const document = finishLineWorkspace();
    return {
      ...document,
      components: document.components.map((c) =>
        c.id === id ? { ...c, program: saved } : c,
      ),
    };
  }

  it("is the Learner's source, and doesn't run until it is downloaded", () => {
    const simulation = simulationOf(
      withProgram(
        "plc",
        program([contact("%I0.0", "normally-closed"), "%Q0.0"]),
      ),
    );
    simulation.step(100);
    expect(lampLit(simulation)).toBe(false);
  });

  it("may be unfinished, with Addresses only a Download would reject", () => {
    expect(
      createSimulation(withProgram("plc", program([contact("%I"), "%I0.9"]))),
    ).toMatchObject({ ok: true });
  });

  it("is rejected when its shape is wrong", () => {
    const result = createSimulation(
      withProgram("plc", { rungs: [{ coil: { address: "%Q0.0" } }] }),
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "invalid-document",
          path: ["components", 2, "program", "rungs", 0, "condition"],
        }),
      ],
    });
  });

  it("is rejected on a Component that isn't a Controller", () => {
    const result = createSimulation(
      withProgram("lamp", program([contact("%I0.0"), "%Q0.0"])),
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        expect.objectContaining({
          code: "program-not-supported",
          path: ["components", 3, "program"],
        }),
      ],
    });
  });
});
