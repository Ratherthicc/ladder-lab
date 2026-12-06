import {
  type ComponentAction,
  type ComponentModel,
  type ComponentSnapshot,
  componentModels,
  isComponentModelId,
} from "./component-models";
import { parseWorkspace, type WorkspaceError } from "./errors";
import { type NetPort, type NetSnapshot, portKey, resolveNets } from "./nets";
import type { PortRef, Workspace } from "./workspace";

/** Plain, serializable state of a Simulation at one moment. */
export interface SimulationSnapshot {
  components: Record<string, ComponentSnapshot>;
  nets: NetSnapshot[];
}

export type InteractionErrorCode = "unknown-component" | "unsupported-action";

/** Why an interaction with a Component was not carried out. */
export interface InteractionError {
  code: InteractionErrorCode;
  message: string;
}

export type InteractResult =
  | { ok: true }
  | { ok: false; error: InteractionError };

/** One running instance of a Workspace, which owns everything that changes while it runs. */
export interface Simulation {
  snapshot(): SimulationSnapshot;
  interact(componentId: string, action: ComponentAction): InteractResult;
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
  state: unknown;
}

class WorkspaceSimulation implements Simulation {
  readonly #components: PlacedComponent[];
  readonly #ports: NetPort[];
  readonly #wires: readonly { from: PortRef; to: PortRef }[];
  #nets: NetSnapshot[] = [];

  constructor(workspace: Workspace) {
    this.#components = workspace.components.flatMap((component) => {
      if (!isComponentModelId(component.model)) return [];
      const model: ComponentModel = componentModels[component.model];
      return [
        {
          id: component.id,
          modelId: component.model,
          model,
          state: model.initialState,
        },
      ];
    });
    this.#ports = this.#components.flatMap((component) =>
      component.model.ports
        .filter((port) => port.kind === "electrical")
        .map((port) => ({
          ref: { component: component.id, port: port.name },
          drives: port.drives,
        })),
    );
    this.#wires = workspace.wires;
    this.#resolveNets();
  }

  interact(componentId: string, action: ComponentAction): InteractResult {
    const component = this.#components.find((c) => c.id === componentId);
    if (!component) {
      return {
        ok: false,
        error: {
          code: "unknown-component",
          message: `No Component with id "${componentId}"`,
        },
      };
    }
    const state = component.model.interact?.(component.state, action);
    if (state === undefined) {
      return {
        ok: false,
        error: {
          code: "unsupported-action",
          message: `Component "${componentId}" does not support ${JSON.stringify(action.type)}`,
        },
      };
    }
    component.state = state;
    this.#resolveNets();
    return { ok: true };
  }

  #resolveNets(): void {
    const connections = this.#components.flatMap((component) =>
      (component.model.connections?.(component.state) ?? []).map(
        ([from, to]) => ({
          from: { component: component.id, port: from },
          to: { component: component.id, port: to },
        }),
      ),
    );
    this.#nets = resolveNets(this.#ports, [...this.#wires, ...connections]);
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
        component.state,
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
