/** The store for a Learner's saved Workspace, which the API holds. */
import type { Workspace } from "@ladderlab/sim-engine";
import { checkDocument, type WorkspaceStore } from "./store";

/**
 * `document` is what the API returned, already fetched so a failed request never opens an empty
 * editor that would overwrite it. Saves go out one at a time, so they land in order.
 */
export function createApiWorkspaceStore(
  document: unknown,
  send: (workspace: Workspace) => Promise<void>,
): WorkspaceStore {
  const checked = checkDocument(document);
  /** A newer app's document is never overwritten by this one. */
  const readOnly = !checked.ok && checked.reason === "unsupported-version";
  let queue: Promise<unknown> = Promise.resolve();

  return {
    async load() {
      if (checked.ok) return { status: "loaded", workspace: checked.workspace };
      return { status: "rejected", reason: checked.reason };
    },
    save(workspace) {
      if (readOnly) return Promise.resolve();
      const saved = queue.then(() => send(workspace));
      queue = saved.catch(() => {});
      return saved;
    },
  };
}
