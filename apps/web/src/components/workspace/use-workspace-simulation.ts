/**
 * Keeps one Workspace document, its editing history and its always-running Simulation in step.
 * A document only becomes the present once the Simulation has accepted it, so the two never
 * disagree, and undo and redo reach the Simulation the same way as any other edit.
 */
import {
  createSimulation,
  type Simulation,
  type SimulationSnapshot,
  type UpdateWorkspaceResult,
  type Workspace,
} from "@ladderlab/sim-engine";
import { useCallback, useEffect, useRef, useState } from "react";
import { emptyWorkspace } from "@/lib/workspace/document";
import { frameStepMs } from "@/lib/workspace/frame-step";
import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  type History,
  record,
  redo,
  undo,
} from "@/lib/workspace/history";

function startSimulation(workspace: Workspace): Simulation {
  const result = createSimulation(workspace);
  if (!result.ok) {
    throw new Error(
      `Workspace rejected: ${result.errors.map((e) => e.message).join("; ")}`,
    );
  }
  return result.simulation;
}

/** `amend` folds an edit into the last history step, for the later frames of a drag. */
export type EditMode = "record" | "amend";

export function useWorkspaceSimulation() {
  const [history, setHistory] = useState(() => createHistory(emptyWorkspace()));
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>();
  const historyRef = useRef(history);
  const simulationRef = useRef<Simulation | null>(null);
  simulationRef.current ??= startSimulation(history.present);

  /** Moves to `next` once the Simulation accepts its document; on rejection nothing changes. */
  const commit = useCallback((next: History): UpdateWorkspaceResult => {
    const simulation = simulationRef.current;
    if (next.present === historyRef.current.present || !simulation) {
      return { ok: true };
    }
    const result = simulation.updateWorkspace(next.present);
    if (!result.ok) return result;
    historyRef.current = next;
    setHistory(next);
    return result;
  }, []);

  /** Applies an edit to the latest document, so several edits in one event don't race. */
  const edit = useCallback(
    (
      change: (workspace: Workspace) => Workspace,
      mode: EditMode = "record",
    ): UpdateWorkspaceResult => {
      const current = historyRef.current;
      const next = change(current.present);
      return commit(
        mode === "amend" ? amend(current, next) : record(current, next),
      );
    },
    [commit],
  );

  const undoEdit = useCallback(
    () => commit(undo(historyRef.current)),
    [commit],
  );
  const redoEdit = useCallback(
    () => commit(redo(historyRef.current)),
    [commit],
  );

  const restart = useCallback(() => {
    simulationRef.current = startSimulation(historyRef.current.present);
  }, []);

  useEffect(() => {
    let frame = 0;
    let previous: number | undefined;
    let lastJson = "";
    const tick = (now: number) => {
      const simulation = simulationRef.current;
      if (simulation) {
        simulation.step(frameStepMs(previous, now));
        const next = simulation.snapshot();
        const json = JSON.stringify(next);
        if (json !== lastJson) {
          lastJson = json;
          setSnapshot(next);
        }
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return {
    workspace: history.present,
    snapshot,
    edit,
    undo: undoEdit,
    redo: redoEdit,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    restart,
  };
}
