/**
 * Where a Guest's one Workspace document is kept between visits. Only the document is stored,
 * never Simulation state.
 */
import { parseWorkspace, type Workspace } from "@ladderlab/sim-engine";

export type RejectionReason = "invalid" | "unsupported-version";

/** A rejected document has been moved aside, so the caller can start empty and say why. */
export type LoadResult =
  | { status: "empty" }
  | { status: "loaded"; workspace: Workspace }
  | { status: "rejected"; reason: RejectionReason };

/** Async so a store backed by IndexedDB or the API can stand in without changing callers. */
export interface WorkspaceStore {
  load(): Promise<LoadResult>;
  save(workspace: Workspace): Promise<void>;
}

export type KeyValueStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

const key = "ladderlab.guest-workspace";
const backupKey = `${key}.backup`;

function check(
  text: string,
): { ok: true; workspace: Workspace } | { ok: false; reason: RejectionReason } {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const parsed = parseWorkspace(document);
  if (parsed.ok) return parsed;
  const unsupported = parsed.errors.some(
    (e) => e.code === "unsupported-version",
  );
  return { ok: false, reason: unsupported ? "unsupported-version" : "invalid" };
}

export function createGuestWorkspaceStore(
  storage: KeyValueStorage,
): WorkspaceStore {
  return {
    async load() {
      const stored = storage.getItem(key);
      if (stored === null) return { status: "empty" };
      const checked = check(stored);
      if (checked.ok) return { status: "loaded", workspace: checked.workspace };
      storage.setItem(backupKey, stored);
      storage.removeItem(key);
      return { status: "rejected", reason: checked.reason };
    },
    async save(workspace) {
      storage.setItem(key, JSON.stringify(workspace));
    },
  };
}

/** Keeps nothing, for browsers that block storage, so the editor still works for this visit. */
const unavailableStore: WorkspaceStore = {
  async load() {
    return { status: "empty" };
  },
  async save() {},
};

/**
 * The store for this browser; call it only in the browser, never while rendering on the server.
 * Reading `window.localStorage` throws when the browser's settings block storage.
 */
export function openGuestWorkspaceStore(
  getStorage: () => KeyValueStorage = () => window.localStorage,
): WorkspaceStore {
  try {
    return createGuestWorkspaceStore(getStorage());
  } catch (error) {
    console.warn(
      "This browser blocks storage, so the Workspace won't be kept",
      error,
    );
    return unavailableStore;
  }
}
