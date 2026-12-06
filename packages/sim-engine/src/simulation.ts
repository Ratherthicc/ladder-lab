import {
  type ComponentModel,
  type ComponentSnapshot,
  componentModels,
  isComponentModelId,
} from "./component-models";
import { parseWorkspace, type WorkspaceError } from "./errors";
import { type NetPort, type NetSnapshot, portKey, resolveNets } from "./nets";
import type { Workspace } from "./workspace";

/** Plain, serializable state of a Simulation at one moment. */
export interface SimulationSnapshot {
  components: Record<string, ComponentSnapshot>;
  nets: NetSnapshot[];
}

/** One running instance of a Workspace, which owns everything that changes while it runs. */
export interface Simulation {
  snapshot(): SimulationSnapshot;
}

export type CreateSimulationResult =
  | { ok: true; simulation: Simulation }
  | { ok: false; errors: WorkspaceError[] };

/** Validates a Workspace document and starts a Simulation of it. */
export function createSimulation(document: unknown): CreateSimulationResult {
  const parsed = parseWorkspace(document);
  if (!parsed.ok) return parsed;
  return { ok: true, simulation: new WorkspaceSimulation(parsed.workspace) };
}

interface PlacedComponent {
  id: string;
  modelId: ComponentSnapshot["model"];
  model: ComponentModel;
}

class WorkspaceSimulation implements Simulation {
  readonly #components: PlacedComponent[];
  readonly #nets: NetSnapshot[];

  constructor(workspace: Workspace) {
    this.#components = workspace.components.flatMap((component) =>
      isComponentModelId(component.model)
        ? [
            {
              id: component.id,
              modelId: component.model,
              model: componentModels[component.model],
            },
          ]
        : [],
    );
    const ports: NetPort[] = this.#components.flatMap((component) =>
      component.model.ports
        .filter((port) => port.kind === "electrical")
        .map((port) => ({
          ref: { component: component.id, port: port.name },
          drives: port.drives,
        })),
    );
    this.#nets = resolveNets(ports, workspace.wires);
  }

  snapshot(): SimulationSnapshot {
    const netOf = new Map<string, NetSnapshot>();
    for (const net of this.#nets) {
      for (const port of net.ports) netOf.set(portKey(port), net);
    }

    const components: Record<string, ComponentSnapshot> = {};
    for (const component of this.#components) {
      const state = component.model.snapshot(
        (port) =>
          netOf.get(portKey({ component: component.id, port }))?.state ??
          "floating",
      );
      components[component.id] = {
        model: component.modelId,
        ...state,
      } as ComponentSnapshot;
    }
    return {
      components,
      nets: this.#nets.map((net) => ({
        state: net.state,
        ports: net.ports.map((port) => ({ ...port })),
      })),
    };
  }
}
