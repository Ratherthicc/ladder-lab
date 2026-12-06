/**
 * One Workspace being edited: its history, its always-running Simulation and where it is saved.
 * Every change, undo and redo included, goes through the Simulation first, and only an accepted
 * document becomes the present and is saved, so the three never disagree.
 */
import {
  createSimulation,
  type DownloadResult,
  type Simulation,
  type UpdateWorkspaceResult,
  type Workspace,
} from "@ladderlab/sim-engine";
import {
  type Downloaded,
  download,
  downloadSaved,
  keepPresent,
} from "./downloads";
import {
  amend,
  createHistory,
  type History,
  record,
  redo,
  undo,
} from "./history";

/** `amend` folds an edit into the last history step, for the later frames of a drag. */
export type EditMode = "record" | "amend";

export type EditingSessionOptions = {
  save: (workspace: Workspace) => void;
  onChange?: (history: History) => void;
  onDownloaded?: (downloaded: Downloaded) => void;
};

function startSimulation(workspace: Workspace): Simulation {
  const result = createSimulation(workspace);
  if (!result.ok) {
    throw new Error(
      `Workspace rejected: ${result.errors.map((e) => e.message).join("; ")}`,
    );
  }
  return result.simulation;
}

export function createEditingSession(
  initial: Workspace,
  { save, onChange, onDownloaded }: EditingSessionOptions,
) {
  let history = createHistory(initial);
  let simulation = startSimulation(initial);
  let downloaded = downloadSaved(simulation, initial);
  let edited = false;

  const setDownloaded = (next: Downloaded) => {
    if (next === downloaded) return;
    downloaded = next;
    onDownloaded?.(downloaded);
  };

  const commit = (next: History): UpdateWorkspaceResult => {
    if (next.present === history.present) return { ok: true };
    const result = simulation.updateWorkspace(next.present);
    if (!result.ok) return result;
    history = next;
    edited = true;
    onChange?.(history);
    setDownloaded(keepPresent(downloaded, history.present));
    save(history.present);
    return result;
  };

  return {
    get history() {
      return history;
    },
    get simulation() {
      return simulation;
    },
    get downloaded(): Downloaded {
      return downloaded;
    },

    /** Applies `change` to the latest document, so several edits in one event don't race. */
    edit(
      change: (workspace: Workspace) => Workspace,
      mode: EditMode = "record",
    ): UpdateWorkspaceResult {
      const next = change(history.present);
      return commit(
        mode === "amend" ? amend(history, next) : record(history, next),
      );
    },
    undo: () => commit(undo(history)),
    redo: () => commit(redo(history)),

    /** Sends a Controller's edited Program to the Simulation; it changes neither the document nor its history. */
    download(controllerId: string): DownloadResult {
      const sent = download(
        simulation,
        history.present,
        controllerId,
        downloaded,
      );
      setDownloaded(sent.downloaded);
      return sent.result;
    },

    restart() {
      simulation = startSimulation(history.present);
      setDownloaded(downloadSaved(simulation, history.present));
    },

    /** Takes over a stored document, unless the Guest has already started editing this one. */
    load(workspace: Workspace): boolean {
      if (edited) return false;
      simulation = startSimulation(workspace);
      history = createHistory(workspace);
      onChange?.(history);
      setDownloaded(downloadSaved(simulation, workspace));
      return true;
    },
  };
}

export type EditingSession = ReturnType<typeof createEditingSession>;
