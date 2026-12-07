import {
  type ComponentModel,
  type ComponentModelId,
  componentModels,
  type PortKind,
} from "./component-models";

/** What an editor may know about a Component Model; its behavior stays inside the engine. */
export interface CatalogEntry {
  ports: readonly { readonly name: string; readonly kind: PortKind }[];
  runsProgram: boolean;
  /** Simulated time between Scans, for Components that Scan. */
  scanPeriodMs?: number;
}

export const componentModelIds = Object.keys(
  componentModels,
) as readonly ComponentModelId[];

function entryOf(model: ComponentModel): CatalogEntry {
  return Object.freeze({
    ports: Object.freeze(
      model.ports.map(({ name, kind }) => Object.freeze({ name, kind })),
    ),
    runsProgram: model.download !== undefined,
    ...(model.scan && { scanPeriodMs: model.scan.periodMs }),
  });
}

export const catalog: Readonly<Record<ComponentModelId, CatalogEntry>> =
  Object.freeze(
    Object.fromEntries(
      componentModelIds.map((id) => [id, entryOf(componentModels[id])]),
    ) as Record<ComponentModelId, CatalogEntry>,
  );
