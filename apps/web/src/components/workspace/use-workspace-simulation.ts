/**
 * Keeps one Workspace document and its always-running Simulation in step. An edit only lands
 * in the document once the Simulation has accepted it, so the two never disagree.
 */
import {
  type ComponentAction,
  createSimulation,
  type Simulation,
  type SimulationSnapshot,
  type UpdateWorkspaceResult,
  type Workspace,
} from "@ladderlab/sim-engine";
import { useCallback, useEffect, useRef, useState } from "react";
import { emptyWorkspace } from "@/lib/workspace/document";
import { frameStepMs } from "@/lib/workspace/frame-step";

function startSimulation(workspace: Workspace): Simulation {
  const result = createSimulation(workspace);
  if (!result.ok) {
    throw new Error(
      `Workspace rejected: ${result.errors.map((e) => e.message).join("; ")}`,
    );
  }
  return result.simulation;
}

export function useWorkspaceSimulation() {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>();
  const workspaceRef = useRef(workspace);
  const simulationRef = useRef<Simulation | null>(null);
  simulationRef.current ??= startSimulation(workspace);

  /**
   * Applies an edit to the latest document, so several edits in one event don't race. A rejected
   * edit is rolled back: the previous document stays and the rejection is returned.
   */
  const edit = useCallback(
    (change: (workspace: Workspace) => Workspace): UpdateWorkspaceResult => {
      const next = change(workspaceRef.current);
      const simulation = simulationRef.current;
      if (next === workspaceRef.current || !simulation) return { ok: true };
      const result = simulation.updateWorkspace(next);
      if (!result.ok) return result;
      workspaceRef.current = next;
      setWorkspace(next);
      return result;
    },
    [],
  );

  /** Operating a Component changes only the Simulation, never the document. */
  const operate = useCallback(
    (componentId: string, action: ComponentAction) => {
      simulationRef.current?.interact(componentId, action);
    },
    [],
  );

  const restart = useCallback(() => {
    simulationRef.current = startSimulation(workspaceRef.current);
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

  return { workspace, snapshot, edit, operate, restart };
}
