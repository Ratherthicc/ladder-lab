import type { Program, Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import {
  deleteComponent,
  emptyWorkspace,
  placeComponent,
  setProgram,
} from "./document";
import { createEditingSession, type EditingSession } from "./editing-session";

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
