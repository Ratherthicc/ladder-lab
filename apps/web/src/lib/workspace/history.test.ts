import { describe, expect, it } from "vitest";
import { emptyWorkspace, moveComponent, placeComponent } from "./document";
import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  record,
  redo,
  undo,
} from "./history";

const empty = emptyWorkspace();
const withLamp = placeComponent(empty, "lamp", { x: 0, y: 0 }).workspace;
const lampMoved = moveComponent(withLamp, "H1", { x: 50, y: 50 });

describe("undo", () => {
  it("goes back to the document before the last edit", () => {
    const history = record(createHistory(empty), withLamp);
    expect(history.present).toBe(withLamp);
    expect(undo(history).present).toBe(empty);
  });
});

describe("redo", () => {
  it("reapplies undone edits in order", () => {
    const undone = undo(
      undo(record(record(createHistory(empty), withLamp), lampMoved)),
    );
    expect(undone.present).toBe(empty);
    expect(redo(undone).present).toBe(withLamp);
    expect(redo(redo(undone)).present).toBe(lampMoved);
  });
});

describe("a new edit after an undo", () => {
  it("discards the redo history", () => {
    const undone = undo(record(createHistory(empty), withLamp));
    const branched = record(undone, lampMoved);
    expect(canRedo(branched)).toBe(false);
    expect(redo(branched).present).toBe(lampMoved);
  });
});

describe("canUndo and canRedo", () => {
  it("are false for a fresh history", () => {
    const history = createHistory(empty);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
  });

  it("follow the edits on either side of the present", () => {
    const edited = record(createHistory(empty), withLamp);
    expect(canUndo(edited)).toBe(true);
    expect(canRedo(edited)).toBe(false);
    const undone = undo(edited);
    expect(canUndo(undone)).toBe(false);
    expect(canRedo(undone)).toBe(true);
  });
});

describe("a drag", () => {
  it("is undone in one step when its later frames amend the first", () => {
    const frame = (x: number) => moveComponent(withLamp, "H1", { x, y: 0 });
    let history = record(createHistory(empty), withLamp);
    history = record(history, frame(10));
    history = amend(history, frame(20));
    history = amend(history, frame(30));
    expect(history.present).toEqual(frame(30));
    expect(undo(history).present).toBe(withLamp);
    expect(redo(undo(history)).present).toEqual(frame(30));
  });
});

describe("recording", () => {
  it("adds no step when the document didn't change", () => {
    const history = record(createHistory(empty), withLamp);
    expect(record(history, withLamp)).toBe(history);
  });

  it("lets Clear be undone back to the full Workspace", () => {
    const cleared = record(
      record(createHistory(empty), withLamp),
      emptyWorkspace(),
    );
    expect(cleared.present.components).toEqual([]);
    expect(undo(cleared).present).toBe(withLamp);
  });
});
