import {
  type ComponentModelId,
  componentModels,
  isComponentModelId,
} from "./component-models";
import { parseWorkspace, type WorkspaceError } from "./errors";
import type { PortRef, Workspace } from "./workspace";

export type NetState = "+24V" | "0V" | "floating" | "short";

export interface NetSnapshot {
  state: NetState;
  ports: PortRef[];
}

export type ComponentSnapshot =
  | { model: "power-supply-24v" }
  | { model: "lamp"; lit: boolean };

/** Plain, serializable state of a Simulation at one moment. */
export interface SimulationSnapshot {
  components: Record<string, ComponentSnapshot>;
  nets: NetSnapshot[];
}

/** One running instance of a Workspace. Opaque: read it through `snapshot`. */
export interface Simulation {
  readonly workspace: Workspace;
}

export type CreateSimulationResult =
  | { ok: true; simulation: Simulation }
  | { ok: false; errors: WorkspaceError[] };

/** Validates a Workspace document and starts a Simulation of it. */
export function createSimulation(document: unknown): CreateSimulationResult {
  const parsed = parseWorkspace(document);
  if (!parsed.ok) return parsed;
  return { ok: true, simulation: { workspace: parsed.workspace } };
}

export function snapshot(simulation: Simulation): SimulationSnapshot {
  const nets = resolveNets(simulation.workspace);
  const netOf = new Map<string, NetSnapshot>();
  for (const net of nets) {
    for (const port of net.ports) netOf.set(portKey(port), net);
  }
  const stateOf = (component: string, port: string) =>
    netOf.get(portKey({ component, port }))?.state ?? "floating";

  const components: Record<string, ComponentSnapshot> = {};
  for (const component of simulation.workspace.components) {
    const model = component.model as ComponentModelId;
    if (model === "lamp") {
      const ends = [stateOf(component.id, "X1"), stateOf(component.id, "X2")];
      components[component.id] = {
        model,
        lit: ends.includes("+24V") && ends.includes("0V"),
      };
    } else {
      components[component.id] = { model };
    }
  }
  return { components, nets };
}

function portKey(ref: PortRef): string {
  return JSON.stringify([ref.component, ref.port]);
}

/** Groups every Port into Nets by its Wires and works out each Net's voltage. */
function resolveNets(workspace: Workspace): NetSnapshot[] {
  const ports: PortRef[] = [];
  const parent = new Map<string, string>();
  const drives = new Map<string, "+24V" | "0V">();

  for (const component of workspace.components) {
    if (!isComponentModelId(component.model)) continue;
    for (const port of componentModels[component.model].ports) {
      if (port.kind !== "electrical") continue;
      const ref = { component: component.id, port: port.name };
      ports.push(ref);
      parent.set(portKey(ref), portKey(ref));
      if (port.drives) drives.set(portKey(ref), port.drives);
    }
  }

  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    parent.set(key, root);
    return root;
  };

  for (const wire of workspace.wires) {
    const a = portKey(wire.from);
    const b = portKey(wire.to);
    if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  }

  const byRoot = new Map<string, NetSnapshot>();
  for (const ref of ports) {
    const root = find(portKey(ref));
    let net = byRoot.get(root);
    if (!net) {
      net = { state: "floating", ports: [] };
      byRoot.set(root, net);
    }
    net.ports.push(ref);
    const drive = drives.get(portKey(ref));
    if (drive) net.state = combine(net.state, drive);
  }
  return [...byRoot.values()];
}

function combine(state: NetState, drive: "+24V" | "0V"): NetState {
  if (state === "floating" || state === drive) return drive;
  return "short";
}
