/** A Guest's one Workspace document, kept in this browser between visits. */
import { type CheckResult, checkDocument, type WorkspaceStore } from "./store";

export type KeyValueStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

const key = "ladderlab.guest-workspace";
const backupKey = `${key}.backup`;

function check(text: string): CheckResult {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  return checkDocument(document);
}

/** Cleared once an Account holds the Workspace, or the Learner declined to keep it. */
export interface GuestWorkspaceStore extends WorkspaceStore {
  clear(): Promise<void>;
}

export function createGuestWorkspaceStore(
  storage: KeyValueStorage,
): GuestWorkspaceStore {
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
    async clear() {
      storage.removeItem(key);
    },
  };
}

/** Keeps nothing, for browsers that block storage, so the editor still works for this visit. */
const unavailableStore: GuestWorkspaceStore = {
  async load() {
    return { status: "empty" };
  },
  async save() {},
  async clear() {},
};

/**
 * The store for this browser; call it only in the browser, never while rendering on the server.
 * Reading `window.localStorage` throws when the browser's settings block storage.
 */
export function openGuestWorkspaceStore(
  getStorage: () => KeyValueStorage = () => window.localStorage,
): GuestWorkspaceStore {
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
