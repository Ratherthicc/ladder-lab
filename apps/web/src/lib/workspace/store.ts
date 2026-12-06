/**
 * Where the editor keeps a Workspace document between visits. Only the document is stored, never
 * Simulation state.
 */
import { parseWorkspace, type Workspace } from "@ladderlab/sim-engine";

export type RejectionReason = "invalid" | "unsupported-version";

/** A rejected document is kept by the store, so the caller can start empty and say why. */
export type LoadResult =
  | { status: "empty" }
  | { status: "loaded"; workspace: Workspace }
  | { status: "rejected"; reason: RejectionReason };

/** Async so a store backed by IndexedDB or the API can stand in without changing callers. */
export interface WorkspaceStore {
  load(): Promise<LoadResult>;
  save(workspace: Workspace): Promise<void>;
}

export type CheckResult =
  | { ok: true; workspace: Workspace }
  | { ok: false; reason: RejectionReason };

/** Runs a stored document past the engine, which alone knows the Component Models (ADR 0009). */
export function checkDocument(document: unknown): CheckResult {
  const parsed = parseWorkspace(document);
  if (parsed.ok) return parsed;
  const unsupported = parsed.errors.some(
    (e) => e.code === "unsupported-version",
  );
  return { ok: false, reason: unsupported ? "unsupported-version" : "invalid" };
}
