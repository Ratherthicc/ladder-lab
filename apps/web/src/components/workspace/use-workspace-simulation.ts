/**
 * Runs an editing session for the Workspace editor: renders its history, steps its Simulation
 * every frame and keeps the document in a WorkspaceStore.
 */
import type {
  ComponentAction,
  DownloadResult,
  SimulationSnapshot,
  Workspace,
} from "@ladderlab/sim-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { debounce } from "@/lib/workspace/debounce";
import { emptyWorkspace } from "@/lib/workspace/document";
import {
  createEditingSession,
  type EditingSession,
} from "@/lib/workspace/editing-session";
import { frameStepMs } from "@/lib/workspace/frame-step";
import { canRedo, canUndo } from "@/lib/workspace/history";
import type { RejectionReason, WorkspaceStore } from "@/lib/workspace/store";

export type { EditMode } from "@/lib/workspace/editing-session";

/** Long enough that a drag or a burst of edits is saved once, not on every frame. */
const saveDelayMs = 500;

/** Reuses each Component's previous snapshot when it is unchanged, so only Components that changed re-render. */
function keepUnchanged(
  previous: SimulationSnapshot | undefined,
  next: SimulationSnapshot,
): SimulationSnapshot {
  if (!previous) return next;
  const components: SimulationSnapshot["components"] = {};
  for (const [id, component] of Object.entries(next.components)) {
    const before = previous.components[id];
    components[id] =
      before && JSON.stringify(before) === JSON.stringify(component)
        ? before
        : component;
  }
  return { ...next, components };
}

/** `openStore` runs once, after mount, so it may touch browser-only storage. */
export function useWorkspaceSimulation(openStore: () => WorkspaceStore) {
  const storeRef = useRef<WorkspaceStore | null>(null);
  const saveSoon = useMemo(
    () =>
      debounce((document: Workspace) => {
        storeRef.current?.save(document).catch((error: unknown) => {
          console.warn("The Workspace could not be saved", error);
        });
      }, saveDelayMs),
    [],
  );

  const sessionRef = useRef<EditingSession | null>(null);
  sessionRef.current ??= createEditingSession(emptyWorkspace(), {
    save: saveSoon,
    onChange: (next) => setHistory(next),
    onDownloaded: (next) => setDownloaded(next),
  });
  const session = sessionRef.current;
  const [history, setHistory] = useState(session.history);
  const [downloaded, setDownloaded] = useState(session.downloaded);
  const [downloadResults, setDownloadResults] = useState<
    Readonly<Record<string, DownloadResult>>
  >({});

  /** Keeps each Controller's last Download result, so its errors stay beside the Rungs they name. */
  const download = useCallback(
    (controllerId: string) => {
      const result = session.download(controllerId);
      setDownloadResults((current) => ({ ...current, [controllerId]: result }));
      return result;
    },
    [session],
  );
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>();
  const [loadRejection, setLoadRejection] = useState<RejectionReason>();
  const [opened, setOpened] = useState(false);
  const [running, setRunning] = useState(true);
  const runningRef = useRef(running);
  runningRef.current = running;

  /** Operating a Component changes only the Simulation, never the document or its history. */
  const operate = useCallback(
    (componentId: string, action: ComponentAction) => {
      session.simulation.interact(componentId, action);
    },
    [session],
  );

  /** Notes from Downloads before a Restart describe Programs that no longer run. */
  const restart = useCallback(() => {
    session.restart();
    setDownloadResults({});
  }, [session]);

  /** Loads at most once per editor, since loading a rejected document moves it aside. */
  useEffect(() => {
    if (storeRef.current) return;
    const store = openStore();
    storeRef.current = store;
    void store.load().then((result) => {
      if (result.status === "rejected") setLoadRejection(result.reason);
      if (result.status === "loaded") session.load(result.workspace);
      setOpened(true);
    });
  }, [openStore, session]);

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
      const simulation = session.simulation;
      if (runningRef.current) simulation.step(frameStepMs(previous, now));
      const next = simulation.snapshot();
      const json = JSON.stringify(next);
      if (json !== lastJson) {
        lastJson = json;
        setSnapshot((previous) => keepUnchanged(previous, next));
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [session]);

  const dismissLoadRejection = useCallback(
    () => setLoadRejection(undefined),
    [],
  );

  return {
    workspace: history.present,
    /** Turns true once the saved document has been read, whether or not there was one. */
    opened,
    snapshot,
    edit: session.edit,
    operate,
    undo: session.undo,
    redo: session.redo,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    restart,
    /** Whether simulated time advances; Stop freezes the circuit as it is. */
    running,
    setRunning,
    downloaded,
    downloadResults,
    download,
    loadRejection,
    dismissLoadRejection,
  };
}
