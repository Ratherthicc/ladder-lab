/**
 * Editing history as a stack of Workspace documents. Since the document is the only source of
 * truth, undoing is just going back to an earlier document.
 */
import type { Workspace } from "@ladderlab/sim-engine";

export type History = {
  readonly past: readonly Workspace[];
  readonly present: Workspace;
  readonly future: readonly Workspace[];
};

export function createHistory(present: Workspace): History {
  return { past: [], present, future: [] };
}

export function record(history: History, next: Workspace): History {
  if (next === history.present) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: [],
  };
}

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: History): History {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
  };
}

export function canUndo(history: History): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History): boolean {
  return history.future.length > 0;
}

/** Replaces the present without adding a step, so a gesture such as a drag undoes as one edit. */
export function amend(history: History, next: Workspace): History {
  return { ...history, present: next };
}
