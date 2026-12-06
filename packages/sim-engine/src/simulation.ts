import {
  type ComponentAction,
  type ComponentModel,
  type ComponentSnapshot,
  componentModels,
  isComponentModelId,
} from "./component-models";
import { parseWorkspace, type WorkspaceError } from "./errors";
import {
  groupIntoNets,
  type NetSnapshot,
  netStateOf,
  type PortDrive,
  portKey,
} from "./nets";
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
  readonly #wires: readonly Connection[];
  #nets: NetSnapshot[] = [];
  #faulted: ReadonlySet<string> = new Set();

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
    const resolved = resolveCircuit(this.#components, [
      ...this.#wires,
      ...connections,
    ]);
    this.#nets = resolved.nets;
    this.#faulted = resolved.faulted;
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
        this.#faulted.has(component.id),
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

/** Two Ports joined by a Wire or inside a Component. */
interface Connection {
  from: PortRef;
  to: PortRef;
}

interface Driver {
  component: PlacedComponent;
  drive: PortDrive;
}

/**
 * Resolves the Nets and which Components are in Fault, re-resolving until stable so visiting order
 * doesn't matter. A Net that was shorted stays reported as the short after its supplies cut out.
 */
function resolveCircuit(
  components: readonly PlacedComponent[],
  connections: readonly Connection[],
): { nets: NetSnapshot[]; faulted: ReadonlySet<string> } {
  const ports: PortRef[] = [];
  const drivers = new Map<string, Driver>();
  for (const component of components) {
    for (const port of component.model.ports) {
      if (port.kind !== "electrical") continue;
      const ref = { component: component.id, port: port.name };
      ports.push(ref);
      if (port.drives) {
        drivers.set(portKey(ref), { component, drive: port.drives });
      }
    }
  }

  const nets = groupIntoNets(ports, connections).map((netPorts) => ({
    ports: netPorts,
    drivers: netPorts.flatMap((port) => drivers.get(portKey(port)) ?? []),
    shorted: false,
  }));
  const faulted = new Set<string>();
  const activeDrives = (net: (typeof nets)[number]) =>
    net.drivers
      .filter((driver) => !faulted.has(driver.component.id))
      .map((driver) => driver.drive);

  for (;;) {
    const newlyFaulted: string[] = [];
    for (const net of nets) {
      if (netStateOf(activeDrives(net)) !== "short") continue;
      net.shorted = true;
      for (const driver of net.drivers) {
        if (
          driver.component.model.cutsOutputOnShort &&
          !faulted.has(driver.component.id)
        ) {
          newlyFaulted.push(driver.component.id);
        }
      }
    }
    if (newlyFaulted.length === 0) break;
    for (const id of newlyFaulted) faulted.add(id);
  }

  return {
    nets: nets.map((net) => ({
      state: net.shorted ? "short" : netStateOf(activeDrives(net)),
      ports: net.ports,
    })),
    faulted,
  };
}
