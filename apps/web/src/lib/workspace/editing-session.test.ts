import type { Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { emptyWorkspace, placeComponent } from "./document";
import { createEditingSession } from "./editing-session";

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
