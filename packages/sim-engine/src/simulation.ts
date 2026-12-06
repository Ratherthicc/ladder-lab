import {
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
import type { PortRef, Wire, Workspace } from "./workspace";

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
  readonly #faulted: ReadonlySet<string>;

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
    const resolved = resolveCircuit(this.#components, workspace.wires);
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
  wires: readonly Wire[],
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

  const nets = groupIntoNets(ports, wires).map((netPorts) => ({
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
