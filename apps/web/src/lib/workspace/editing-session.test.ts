import type {
  CoilKind,
  Condition,
  ContactKind,
  Program,
  Rung,
  Workspace,
} from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import {
  deleteComponent,
  emptyWorkspace,
  placeComponent,
  setProgram,
} from "./document";
import { createEditingSession, type EditingSession } from "./editing-session";
import { addCounter, addTimer, removeTimer, setTimer } from "./program";

function sessionSavingTo(saved: Workspace[]) {
  return createEditingSession(emptyWorkspace(), {
    save: (workspace) => saved.push(workspace),
  });
}

const placeLamp = (workspace: Workspace) =>
  placeComponent(workspace, "lamp", { x: 0, y: 0 }).workspace;

describe("an editing session", () => {
  it("saves an undo and a redo like any other edit", () => {
    const saved: Workspace[] = [];
    const session = sessionSavingTo(saved);
    session.edit(placeLamp);
    const withLamp = session.history.present;

    session.undo();
    expect(saved.at(-1)?.components).toEqual([]);
    session.redo();
    expect(saved.at(-1)).toBe(withLamp);
    expect(saved).toHaveLength(3);
  });

  it("neither keeps nor saves a document the Simulation rejects", () => {
    const saved: Workspace[] = [];
    const session = sessionSavingTo(saved);
    const before = session.history;

    const result = session.edit((workspace) => ({
      ...workspace,
      wires: [
        {
          id: "W1",
          from: { component: "H9", port: "x1" },
          to: { component: "H9", port: "x2" },
        },
      ],
    }));

    expect(result.ok).toBe(false);
    expect(session.history).toBe(before);
    expect(saved).toEqual([]);
  });

  it("starts a fresh history from a loaded document without saving it", () => {
    const saved: Workspace[] = [];
    const session = sessionSavingTo(saved);
    const stored = placeLamp(emptyWorkspace());

    expect(session.load(stored)).toBe(true);
    expect(session.history.present).toBe(stored);
    expect(session.history.past).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("ignores a late load once the Guest has started editing", () => {
    const session = sessionSavingTo([]);
    session.edit(placeLamp);
    const edited = session.history;

    expect(session.load(emptyWorkspace())).toBe(false);
    expect(session.history).toBe(edited);
  });
});

const lampOnButton: Program = {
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

const controllerWith = (program?: Program): Workspace => ({
  version: 1,
  components: [
    {
      id: "K1",
      model: "controller",
      position: { x: 0, y: 0 },
      ...(program && { program }),
    },
  ],
  wires: [],
});

describe("Downloads in an editing session", () => {
  it("Downloads each Controller's saved Program when it starts", () => {
    const session = createEditingSession(controllerWith(lampOnButton), {
      save: () => {},
    });

    expect(session.downloaded).toEqual({ K1: lampOnButton });
  });

  it("runs an edited Program only once it is Downloaded, without saving or recording it", () => {
    const saved: Workspace[] = [];
    const session = createEditingSession(controllerWith(), {
      save: (workspace) => saved.push(workspace),
    });
    session.edit((workspace) => setProgram(workspace, "K1", lampOnButton));
    expect(session.downloaded).toEqual({});
    const history = session.history;

    expect(session.download("K1").ok).toBe(true);
    expect(session.downloaded).toEqual({ K1: lampOnButton });
    expect(session.history).toBe(history);
    expect(saved).toHaveLength(1);
  });

  it("Downloads the saved Programs again on a Restart", () => {
    const session = createEditingSession(controllerWith(), { save: () => {} });
    session.edit((workspace) => setProgram(workspace, "K1", lampOnButton));

    session.restart();
    expect(session.downloaded).toEqual({ K1: lampOnButton });
  });

  it("Downloads the saved Programs of a loaded document", () => {
    const session = createEditingSession(emptyWorkspace(), { save: () => {} });

    session.load(controllerWith(lampOnButton));
    expect(session.downloaded).toEqual({ K1: lampOnButton });
  });

  it("forgets the Download of a Controller an edit removes", () => {
    const session = createEditingSession(controllerWith(lampOnButton), {
      save: () => {},
    });

    session.edit((workspace) => deleteComponent(workspace, "K1"));
    expect(session.downloaded).toEqual({});
    session.undo();
    expect(session.downloaded).toEqual({});
  });

  it("switches the lamp from the push button once the Rung is Downloaded, and STOP turns it off", () => {
    const session = createEditingSession(bench, { save: () => {} });
    session.edit((workspace) => setProgram(workspace, "K1", lampOnButton));
    expect(lampLitWhilePressed(session)).toBe(false);

    session.download("K1");
    expect(lampLitWhilePressed(session)).toBe(true);

    session.simulation.interact("K1", { type: "stop" });
    expect(lampLitWhilePressed(session)).toBe(false);
    session.simulation.interact("K1", { type: "run" });
    expect(lampLitWhilePressed(session)).toBe(true);
  });

  it("keeps the previous Program running when a Download is rejected", () => {
    const session = createEditingSession(
      setProgram(bench, "K1", lampOnButton),
      {
        save: () => {},
      },
    );
    session.edit((workspace) =>
      setProgram(workspace, "K1", {
        rungs: [{ ...lampOnButton.rungs[0], coil: { address: "%I0.0" } }],
      } as Program),
    );

    const result = session.download("K1");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]?.path.slice(0, 2)).toEqual([
      "rungs",
      0,
    ]);
    expect(lampLitWhilePressed(session)).toBe(true);
  });
});

const at = { x: 0, y: 0 };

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
    ["W1", "PS1", "+24V", "K1", "+24V"],
    ["W2", "PS1", "0V", "K1", "0V"],
    ["W3", "PS1", "+24V", "S1", "1"],
    ["W4", "S1", "2", "K1", "I0"],
    ["W5", "K1", "Q0", "H1", "X1"],
    ["W6", "H1", "X2", "PS1", "0V"],
  ].map(([id, a, p, b, q]) => ({
    id: id as string,
    from: { component: a as string, port: p as string },
    to: { component: b as string, port: q as string },
  })),
};

function lampLitWhilePressed(session: EditingSession): boolean {
  const { simulation } = session;
  simulation.interact("S1", { type: "press" });
  simulation.step(50);
  const lamp = simulation.snapshot().components.H1;
  simulation.interact("S1", { type: "release" });
  simulation.step(50);
  return lamp?.model === "lamp" && lamp.lit;
}

/** The bench with a second push button, S2, on I1. */
const twoButtonBench: Workspace = {
  ...bench,
  components: [
    ...bench.components,
    { id: "S2", model: "push-button", position: at },
  ],
  wires: [
    ...bench.wires,
    {
      id: "W7",
      from: { component: "PS1", port: "+24V" },
      to: { component: "S2", port: "1" },
    },
    {
      id: "W8",
      from: { component: "S2", port: "2" },
      to: { component: "K1", port: "I1" },
    },
  ],
};

const contact = (
  address: string,
  kind: ContactKind = "normally-open",
): Condition => ({ type: "contact", address, contact: kind });

const rung = (
  conditions: Condition[],
  address: string,
  kind?: CoilKind,
): Rung => ({
  condition: { type: "series", conditions },
  coil: kind ? { address, kind } : { address },
});

function runningOnBench(program: Program): EditingSession {
  const session = createEditingSession(twoButtonBench, { save: () => {} });
  session.edit((workspace) => setProgram(workspace, "K1", program));
  const result = session.download("K1");
  if (!result.ok) throw new Error(result.errors[0]?.message);
  return session;
}

function press(session: EditingSession, button: string, holdMs = 50) {
  session.simulation.interact(button, { type: "press" });
  session.simulation.step(holdMs);
  session.simulation.interact(button, { type: "release" });
  session.simulation.step(50);
}

function lampLit(session: EditingSession): boolean {
  const lamp = session.simulation.snapshot().components.H1;
  return lamp?.model === "lamp" && lamp.lit;
}

function controllerOf(session: EditingSession) {
  const controller = session.simulation.snapshot().components.K1;
  if (controller?.model !== "controller") throw new Error("No Controller K1");
  return controller;
}

describe("Set and Reset Coils, rising edges, Timers and Counters on a bench", () => {
  it("latches the lamp on with a Set Coil and turns it off with a Reset Coil", () => {
    const session = runningOnBench({
      rungs: [
        rung([contact("%I0.0")], "%Q0.0", "set"),
        rung([contact("%I0.1")], "%Q0.0", "reset"),
      ],
    });

    press(session, "S1");
    expect(lampLit(session)).toBe(true);
    press(session, "S2");
    expect(lampLit(session)).toBe(false);
  });

  it("turns the lamp on its preset after the input turns on, counting the elapsed time", () => {
    const session = runningOnBench({
      ...setTimer(addTimer({ rungs: [] }), 0, { presetMs: 1000 }),
      rungs: [
        rung([contact("%I0.0")], "%TM0"),
        rung([contact("%TM0.Q")], "%Q0.0"),
      ],
    });

    session.simulation.interact("S1", { type: "press" });
    session.simulation.step(500);
    expect(controllerOf(session).timers["%TM0"]?.elapsedMs).toBe(500);
    expect(lampLit(session)).toBe(false);
    session.simulation.step(500);
    expect(lampLit(session)).toBe(true);
    session.simulation.interact("S1", { type: "release" });
    session.simulation.step(50);
    expect(lampLit(session)).toBe(false);
    expect(controllerOf(session).timers["%TM0"]?.elapsedMs).toBe(0);
  });

  it("turns the lamp on after the preset number of presses and clears on reset", () => {
    const session = runningOnBench({
      ...addCounter({ rungs: [] }),
      rungs: [
        rung([contact("%I0.0")], "%C0"),
        rung([contact("%I0.1")], "%C0.R"),
        rung([contact("%C0.Q")], "%Q0.0"),
      ],
    });

    press(session, "S1");
    press(session, "S1");
    expect(controllerOf(session).counters["%C0"]?.count).toBe(2);
    expect(lampLit(session)).toBe(false);
    press(session, "S1");
    expect(lampLit(session)).toBe(true);

    press(session, "S2");
    expect(controllerOf(session).counters["%C0"]?.count).toBe(0);
    expect(lampLit(session)).toBe(false);
  });

  it("toggles the lamp once per press with a rising-edge Contact, however long it is held", () => {
    const session = runningOnBench({
      rungs: [
        rung([contact("%I0.0", "rising-edge")], "%M0"),
        rung(
          [
            {
              type: "parallel",
              conditions: [
                {
                  type: "series",
                  conditions: [
                    contact("%M0"),
                    contact("%Q0.0", "normally-closed"),
                  ],
                },
                {
                  type: "series",
                  conditions: [
                    contact("%M0", "normally-closed"),
                    contact("%Q0.0"),
                  ],
                },
              ],
            },
          ],
          "%Q0.0",
        ),
      ],
    });

    press(session, "S1", 500);
    expect(lampLit(session)).toBe(true);
    press(session, "S1", 730);
    expect(lampLit(session)).toBe(false);
  });

  it("rejects a Download that still uses a removed Timer, at the Rung that uses it", () => {
    const session = createEditingSession(twoButtonBench, { save: () => {} });
    const program: Program = {
      ...addTimer({ rungs: [] }),
      rungs: [
        rung([contact("%I0.0")], "%M0"),
        rung([contact("%TM0.Q")], "%Q0.0"),
      ],
    };
    session.edit((workspace) =>
      setProgram(workspace, "K1", removeTimer(program, 0)),
    );

    const result = session.download("K1");
    expect(!result.ok && result.errors.map((e) => [e.code, e.path[1]])).toEqual(
      [["undeclared-timer", 1]],
    );
  });
});
