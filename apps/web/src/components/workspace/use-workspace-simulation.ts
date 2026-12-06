/**
 * Keeps one Workspace document and its always-running Simulation in step, and keeps the document
 * in a WorkspaceStore. An edit only lands in the document once the Simulation has accepted it, so
 * the two never disagree.
 */
import {
  createSimulation,
  type Simulation,
  type SimulationSnapshot,
  type Workspace,
} from "@ladderlab/sim-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { debounce } from "@/lib/workspace/debounce";
import { emptyWorkspace } from "@/lib/workspace/document";
import { frameStepMs } from "@/lib/workspace/frame-step";
import type {
  RejectionReason,
  WorkspaceStore,
} from "@/lib/workspace/guest-store";

/** Long enough that a drag or a burst of edits is saved once, not on every frame. */
const saveDelayMs = 500;

function startSimulation(workspace: Workspace): Simulation {
  const result = createSimulation(workspace);
  if (!result.ok) {
    throw new Error(
      `Workspace rejected: ${result.errors.map((e) => e.message).join("; ")}`,
    );
  }
  return result.simulation;
}

/** `openStore` runs once, after mount, so it may touch browser-only storage. */
export function useWorkspaceSimulation(openStore: () => WorkspaceStore) {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>();
  const [loadRejection, setLoadRejection] = useState<RejectionReason>();
  const workspaceRef = useRef(workspace);
  const simulationRef = useRef<Simulation | null>(null);
  simulationRef.current ??= startSimulation(workspace);
  const storeRef = useRef<WorkspaceStore | null>(null);
  const editedRef = useRef(false);

  const saveSoon = useMemo(
    () =>
      debounce((document: Workspace) => {
        void storeRef.current?.save(document);
      }, saveDelayMs),
    [],
  );

  /** The one place an accepted document becomes current, so every change is saved. */
  const commit = useCallback(
    (next: Workspace) => {
      editedRef.current = true;
      workspaceRef.current = next;
      setWorkspace(next);
      saveSoon(next);
    },
    [saveSoon],
  );

  /** Applies an edit to the latest document, so several edits in one event don't race. */
  const edit = useCallback(
    (change: (workspace: Workspace) => Workspace) => {
      const next = change(workspaceRef.current);
      if (next === workspaceRef.current) return;
      const simulation = simulationRef.current;
      if (!simulation?.updateWorkspace(next).ok) return;
      commit(next);
    },
    [commit],
  );

  const restart = useCallback(() => {
    simulationRef.current = startSimulation(workspaceRef.current);
  }, []);

  /** Loads at most once per editor, since loading a rejected document moves it aside. */
  useEffect(() => {
    if (storeRef.current) return;
    const store = openStore();
    storeRef.current = store;
    void store.load().then((result) => {
      if (result.status === "rejected") setLoadRejection(result.reason);
      if (result.status !== "loaded" || editedRef.current) return;
      workspaceRef.current = result.workspace;
      simulationRef.current = startSimulation(result.workspace);
      setWorkspace(result.workspace);
    });
  }, [openStore]);

  useEffect(() => {
    const flush = () => saveSoon.flush();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [saveSoon]);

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

  const dismissLoadRejection = useCallback(
    () => setLoadRejection(undefined),
    [],
  );

  return {
    workspace,
    snapshot,
    edit,
    restart,
    loadRejection,
    dismissLoadRejection,
  };
}
