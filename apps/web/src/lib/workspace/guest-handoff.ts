/**
 * Carries a Guest Workspace left in this browser over to the signed-in Account. It always becomes
 * a new Workspace, and the browser copy is cleared only once the API has confirmed the save.
 */
import type { Workspace } from "@ladderlab/sim-engine";
import type { GuestWorkspaceStore } from "./guest-store";

/** The name the Workspace gets when the Account was just created by signing up. */
export const signUpWorkspaceName = "My first Workspace";

/** The name the Workspace gets when a Learner signing in chooses to keep it. */
export const keptWorkspaceName = "Workspace from this device";

export type KeepResult =
  | { status: "saved"; id: string }
  | { status: "failed" }
  | { status: "nothing" };

export interface GuestHandoff {
  /** The Guest Workspace worth carrying over, or `null` if there is none or it has no Components. */
  pending(): Promise<Workspace | null>;
  keep(name: string): Promise<KeepResult>;
  decline(): Promise<void>;
}

/** `create` saves a new Workspace to the Account and resolves to its id, or rejects. */
export function createGuestHandoff(
  guest: GuestWorkspaceStore,
  create: (name: string, workspace: Workspace) => Promise<string>,
): GuestHandoff {
  async function pending() {
    const loaded = await guest.load();
    if (loaded.status !== "loaded") return null;
    return loaded.workspace.components.length > 0 ? loaded.workspace : null;
  }

  return {
    pending,
    async keep(name) {
      const workspace = await pending();
      if (!workspace) return { status: "nothing" };
      let id: string;
      try {
        id = await create(name, workspace);
      } catch {
        return { status: "failed" };
      }
      await guest.clear();
      return { status: "saved", id };
    },
    /** The user decided declining deletes the browser copy; the prompt warns about it. */
    async decline() {
      await guest.clear();
    },
  };
}
