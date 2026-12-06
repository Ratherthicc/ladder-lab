import { describe, expect, it } from "vitest";
import { createSimulation, type SimulationSnapshot } from "./index";

const at = { x: 0, y: 0 };

function wire(id: string, from: [string, string], to: [string, string]) {
  return {
    id,
    from: { component: from[0], port: from[1] },
    to: { component: to[0], port: to[1] },
  };
}

function lampWorkspace(wires: ReturnType<typeof wire>[]) {
  return {
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires,
  };
}

function simulate(document: unknown) {
  const result = createSimulation(document);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation.snapshot();
}

function netOf(state: SimulationSnapshot, component: string, port: string) {
  return state.nets.find((net) =>
    net.ports.some((p) => p.component === component && p.port === port),
  )?.state;
}

describe("a powered lamp", () => {
  it("lights when wired from +24V through the lamp to 0V", () => {
    const state = simulate(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
      ]),
    );
    expect(state.components.lamp).toEqual({ model: "lamp", lit: true });
  });

  it("lights when wired the other way round", () => {
    const state = simulate(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X2"]),
        wire("w2", ["lamp", "X1"], ["psu", "0V"]),
      ]),
    );
    expect(state.components.lamp).toEqual({ model: "lamp", lit: true });
  });

  it("stays unlit with the +24V Wire removed, and that Net floats", () => {
    const state = simulate(
      lampWorkspace([wire("w2", ["lamp", "X2"], ["psu", "0V"])]),
    );
    expect(state.components.lamp).toEqual({ model: "lamp", lit: false });
    expect(netOf(state, "lamp", "X1")).toBe("floating");
    expect(netOf(state, "psu", "+24V")).toBe("+24V");
    expect(netOf(state, "lamp", "X2")).toBe("0V");
  });

  it("stays unlit with the 0V Wire removed, and that Net floats", () => {
    const state = simulate(
      lampWorkspace([wire("w1", ["psu", "+24V"], ["lamp", "X1"])]),
    );
    expect(state.components.lamp).toEqual({ model: "lamp", lit: false });
    expect(netOf(state, "lamp", "X2")).toBe("floating");
    expect(netOf(state, "lamp", "X1")).toBe("+24V");
  });

  it("reports a Net joining +24V and 0V as a short", () => {
    const state = simulate(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X1"], ["psu", "0V"]),
      ]),
    );
    expect(netOf(state, "lamp", "X1")).toBe("short");
    expect(state.components.lamp).toEqual({ model: "lamp", lit: false });
  });

  it("accepts duplicate Wires and a Wire between Ports of the same Component", () => {
    const state = simulate(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w3", ["lamp", "X1"], ["lamp", "X1"]),
        wire("w4", ["lamp", "X2"], ["psu", "0V"]),
      ]),
    );
    expect(state.components.lamp).toEqual({ model: "lamp", lit: true });
  });

  it("returns a snapshot that survives a JSON round trip", () => {
    const state = simulate(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
      ]),
    );
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe("a short across a power supply", () => {
  const lampWires = [
    wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
    wire("w2", ["lamp", "X2"], ["psu", "0V"]),
  ];
  const shortingWire = wire("short", ["psu", "+24V"], ["psu", "0V"]);

  it("puts the supply into Fault and leaves the lamp it powers unlit", () => {
    const state = simulate(lampWorkspace([...lampWires, shortingWire]));
    expect(state.components.psu).toEqual({
      model: "power-supply-24v",
      fault: true,
    });
    expect(state.components.lamp).toEqual({ model: "lamp", lit: false });
    expect(netOf(state, "psu", "+24V")).toBe("short");
  });

  it("clears the Fault and lights the lamp again without the shorting Wire", () => {
    simulate(lampWorkspace([...lampWires, shortingWire]));
    const state = simulate(lampWorkspace(lampWires));
    expect(state.components.psu).toEqual({
      model: "power-supply-24v",
      fault: false,
    });
    expect(state.components.lamp).toEqual({ model: "lamp", lit: true });
  });
});

describe("two power supplies", () => {
  function twoSupplies(wires: ReturnType<typeof wire>[]) {
    return {
      version: 1,
      components: [
        { id: "psuA", model: "power-supply-24v", position: at },
        { id: "psuB", model: "power-supply-24v", position: at },
        { id: "lampB", model: "lamp", position: at },
      ],
      wires,
    };
  }
  const lampOnB = [
    wire("w1", ["psuB", "+24V"], ["lampB", "X1"]),
    wire("w2", ["lampB", "X2"], ["psuB", "0V"]),
  ];

  it("shorting one doesn't affect a lamp powered by the other", () => {
    const state = simulate(
      twoSupplies([
        ...lampOnB,
        wire("short", ["psuA", "+24V"], ["psuA", "0V"]),
      ]),
    );
    expect(state.components.psuA).toMatchObject({ fault: true });
    expect(state.components.psuB).toMatchObject({ fault: false });
    expect(state.components.lampB).toEqual({ model: "lamp", lit: true });
  });

  it("both go into Fault when one's +24V is wired to the other's 0V", () => {
    const short = wire("short", ["psuA", "+24V"], ["psuB", "0V"]);
    for (const wires of [
      [...lampOnB, short],
      [short, ...lampOnB],
    ]) {
      const state = simulate(twoSupplies(wires));
      expect(state.components.psuA).toMatchObject({ fault: true });
      expect(state.components.psuB).toMatchObject({ fault: true });
      expect(state.components.lampB).toEqual({ model: "lamp", lit: false });
      expect(netOf(state, "psuB", "+24V")).toBe("floating");
    }
  });
});

describe("an invalid Workspace document", () => {
  function errorsOf(document: unknown) {
    const result = createSimulation(document);
    if (result.ok) throw new Error("expected the document to be rejected");
    return result.errors;
  }

  it("is rejected for an unknown Component Model", () => {
    const document = lampWorkspace([]);
    document.components.push({ id: "x", model: "toaster", position: at });
    expect(errorsOf(document)).toEqual([
      expect.objectContaining({
        code: "unknown-component-model",
        path: ["components", 2, "model"],
      }),
    ]);
  });

  it("is rejected for a Wire to a missing Port", () => {
    const document = lampWorkspace([
      wire("w1", ["psu", "+24V"], ["lamp", "X3"]),
    ]);
    expect(errorsOf(document)).toEqual([
      expect.objectContaining({
        code: "unknown-port",
        path: ["wires", 0, "to", "port"],
      }),
    ]);
  });

  it("is rejected for a Wire to a missing Component", () => {
    const document = lampWorkspace([
      wire("w1", ["nobody", "+24V"], ["lamp", "X1"]),
    ]);
    expect(errorsOf(document)).toEqual([
      expect.objectContaining({
        code: "unknown-component",
        path: ["wires", 0, "from", "component"],
      }),
    ]);
  });

  it("is rejected for a wrong version", () => {
    expect(errorsOf({ ...lampWorkspace([]), version: 2 })).toEqual([
      expect.objectContaining({
        code: "unsupported-version",
        path: ["version"],
      }),
    ]);
  });

  it("is rejected when its shape is wrong", () => {
    const document = { version: 1, components: [{ id: "psu" }], wires: [] };
    expect(errorsOf(document)).toContainEqual(
      expect.objectContaining({
        code: "invalid-document",
        path: ["components", 0, "model"],
      }),
    );
  });
});

function buttonSimulation() {
  const result = createSimulation({
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "button", model: "push-button", position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("w1", ["psu", "+24V"], ["button", "1"]),
      wire("w2", ["button", "2"], ["lamp", "X1"]),
      wire("w3", ["lamp", "X2"], ["psu", "0V"]),
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

describe("a push button switching a lamp", () => {
  it("reports whether the button is pressed", () => {
    const simulation = buttonSimulation();
    expect(simulation.snapshot().components.button).toEqual({
      model: "push-button",
      pressed: false,
    });
    simulation.interact("button", { type: "press" });
    expect(simulation.snapshot().components.button).toEqual({
      model: "push-button",
      pressed: true,
    });
  });

  it("joins its terminals into one Net only while pressed", () => {
    const simulation = buttonSimulation();
    expect(netOf(simulation.snapshot(), "button", "2")).toBe("floating");
    simulation.interact("button", { type: "press" });
    expect(netOf(simulation.snapshot(), "button", "2")).toBe("+24V");
  });

  it("lights the lamp only while the button is held down", () => {
    const simulation = buttonSimulation();
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: false,
    });

    expect(simulation.interact("button", { type: "press" })).toEqual({
      ok: true,
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });

    expect(simulation.interact("button", { type: "release" })).toEqual({
      ok: true,
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: false,
    });
  });
});

describe("an interaction the Simulation can't carry out", () => {
  function lampSimulation() {
    const result = createSimulation(
      lampWorkspace([
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
      ]),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    return result.simulation;
  }

  it("is reported for an unknown Component", () => {
    const simulation = lampSimulation();
    expect(simulation.interact("nobody", { type: "press" })).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "unknown-component" }),
    });
  });

  it("is reported for an action the Component doesn't support", () => {
    const simulation = lampSimulation();
    const before = simulation.snapshot();
    expect(simulation.interact("lamp", { type: "press" })).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "unsupported-action" }),
    });
    expect(simulation.snapshot()).toEqual(before);
  });

  it("is reported for an action no Component knows", () => {
    const simulation = buttonSimulation();
    const action = JSON.parse('{"type":"explode"}');
    expect(simulation.interact("button", action)).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "unsupported-action" }),
    });
  });
});

function switchedLampSimulation(model: string) {
  const result = createSimulation({
    version: 1,
    components: [
      { id: "psu", model: "power-supply-24v", position: at },
      { id: "switch", model, position: at },
      { id: "lamp", model: "lamp", position: at },
    ],
    wires: [
      wire("w1", ["psu", "+24V"], ["switch", "1"]),
      wire("w2", ["switch", "2"], ["lamp", "X1"]),
      wire("w3", ["lamp", "X2"], ["psu", "0V"]),
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.simulation;
}

describe("a selector switch switching a lamp", () => {
  it("keeps the lamp lit after being turned on, without further interaction", () => {
    const simulation = switchedLampSimulation("selector-switch");
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: false,
    });

    expect(
      simulation.interact("switch", { type: "set", position: "on" }),
    ).toEqual({ ok: true });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });
    simulation.interact("lamp", { type: "press" });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });
  });

  it("reports its position, which a toggle flips", () => {
    const simulation = switchedLampSimulation("selector-switch");
    expect(simulation.snapshot().components.switch).toEqual({
      model: "selector-switch",
      position: "off",
    });

    expect(simulation.interact("switch", { type: "toggle" })).toEqual({
      ok: true,
    });
    expect(simulation.snapshot().components.switch).toEqual({
      model: "selector-switch",
      position: "on",
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });

    simulation.interact("switch", { type: "toggle" });
    expect(simulation.snapshot().components.switch).toEqual({
      model: "selector-switch",
      position: "off",
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: false,
    });
  });
});

describe("a normally closed push button switching a lamp", () => {
  it("keeps the lamp lit and turns it off only while pressed", () => {
    const simulation = switchedLampSimulation("push-button-nc");
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });

    expect(simulation.interact("switch", { type: "press" })).toEqual({
      ok: true,
    });
    expect(simulation.snapshot().components.switch).toEqual({
      model: "push-button-nc",
      pressed: true,
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: false,
    });

    expect(simulation.interact("switch", { type: "release" })).toEqual({
      ok: true,
    });
    expect(simulation.snapshot().components.lamp).toEqual({
      model: "lamp",
      lit: true,
    });
  });
});

describe("a short through a pressed push button", () => {
  it("faults the supply while pressed and recovers on release", () => {
    const result = createSimulation({
      version: 1,
      components: [
        { id: "psu", model: "power-supply-24v", position: at },
        { id: "button", model: "push-button", position: at },
        { id: "lamp", model: "lamp", position: at },
      ],
      wires: [
        wire("w1", ["psu", "+24V"], ["lamp", "X1"]),
        wire("w2", ["lamp", "X2"], ["psu", "0V"]),
        wire("w3", ["psu", "+24V"], ["button", "1"]),
        wire("w4", ["button", "2"], ["psu", "0V"]),
      ],
    });
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const simulation = result.simulation;

    simulation.interact("button", { type: "press" });
    let state = simulation.snapshot();
    expect(state.components.psu).toMatchObject({ fault: true });
    expect(state.components.lamp).toEqual({ model: "lamp", lit: false });
    expect(netOf(state, "button", "1")).toBe("short");

    simulation.interact("button", { type: "release" });
    state = simulation.snapshot();
    expect(state.components.psu).toMatchObject({ fault: false });
    expect(state.components.lamp).toEqual({ model: "lamp", lit: true });
  });
});
