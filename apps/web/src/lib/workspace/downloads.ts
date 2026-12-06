/**
 * Which Program each Controller in a Simulation last accepted. A Download changes only the
 * Simulation, never the Workspace document, so this record lives beside the document.
 */
import {
  type ComponentModelId,
  catalog,
  type DownloadResult,
  type Program,
  type Simulation,
  type Workspace,
} from "@ladderlab/sim-engine";
import { emptyProgram } from "./program";

/** The Program each Controller last accepted, by Component id. */
export type Downloaded = Readonly<Record<string, Program>>;

function controllers(workspace: Workspace) {
  return workspace.components.filter(
    (c) =>
      Object.hasOwn(catalog, c.model) &&
      catalog[c.model as ComponentModelId].runsProgram,
  );
}

/** Downloads a Controller's edited Program; a rejected one leaves the record and the running Program as they were. */
export function download(
  simulation: Simulation,
  workspace: Workspace,
  controllerId: string,
  downloaded: Downloaded,
): { result: DownloadResult; downloaded: Downloaded } {
  const program =
    workspace.components.find((c) => c.id === controllerId)?.program ??
    emptyProgram();
  const result = simulation.download(controllerId, program);
  return {
    result,
    downloaded: result.ok
      ? { ...downloaded, [controllerId]: program }
      : downloaded,
  };
}

/** Downloads every Controller's saved Program, as a real Controller keeps its Program through a power cycle. */
export function downloadSaved(
  simulation: Simulation,
  workspace: Workspace,
): Downloaded {
  let downloaded: Downloaded = {};
  for (const controller of controllers(workspace)) {
    if (controller.program === undefined) continue;
    downloaded = download(
      simulation,
      workspace,
      controller.id,
      downloaded,
    ).downloaded;
  }
  return downloaded;
}

/** Forgets Controllers that left the Workspace, so one put back starts without a Program. */
export function keepPresent(
  downloaded: Downloaded,
  workspace: Workspace,
): Downloaded {
  const present = new Set(controllers(workspace).map((c) => c.id));
  const ids = Object.keys(downloaded);
  if (ids.every((id) => present.has(id))) return downloaded;
  return Object.fromEntries(
    Object.entries(downloaded).filter(([id]) => present.has(id)),
  );
}
