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
  type NetState,
  netStateOf,
  type PortDrive,
  portKey,
} from "./nets";
import type { Program, ProgramErrorCode, ProgramWarning } from "./program";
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

export type DownloadErrorCode =
  | ProgramErrorCode
  | "unknown-component"
  | "not-a-controller";

/** One reason a Download was rejected; `path` points into the Program. */
export interface DownloadError {
  code: DownloadErrorCode;
  path: (string | number)[];
  message: string;
}

/** A Download that succeeded but is likely a mistake, such as two Coils writing one Address. */
export type DownloadWarning = ProgramWarning;

export type DownloadResult =
  | { ok: true; warnings: DownloadWarning[] }
  | { ok: false; errors: DownloadError[] };

/** One running instance of a Workspace, which owns everything that changes while it runs. */
export interface Simulation {
  snapshot(): SimulationSnapshot;
  interact(componentId: string, action: ComponentAction): InteractResult;
  /** Advances simulated time; the engine never reads the real clock. */
  step(dtMs: number): void;
  /** Replaces a Controller's Program, or changes nothing and returns every error. */
  download(controllerId: string, program: Program): DownloadResult;
  /**
   * Switches to an edited Workspace without restarting. Components that keep their id and
   * Component Model keep their state; a changed Program only runs once Downloaded.
   */
  updateWorkspace(document: unknown): UpdateWorkspaceResult;
}

export type UpdateWorkspaceResult =
  | { ok: true }
  | { ok: false; errors: WorkspaceError[] };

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
  /** Simulated time of the Component's next Scan, for Components that Scan. */
  nextScanAt?: number;
}

class WorkspaceSimulation implements Simulation {
  #components: PlacedComponent[] = [];
  #wires: readonly Connection[] = [];
  #nets: NetSnapshot[] = [];
  #netByPort = new Map<string, NetSnapshot>();
  #faulted: ReadonlySet<string> = new Set();
  #time = 0;

  constructor(workspace: Workspace) {
    this.#load(workspace);
  }

  updateWorkspace(document: unknown): UpdateWorkspaceResult {
    const parsed = parseWorkspace(document);
    if (!parsed.ok) return parsed;
    this.#load(parsed.workspace);
    return { ok: true };
  }

  #load(workspace: Workspace): void {
    const existing = new Map(this.#components.map((c) => [c.id, c]));
    this.#components = workspace.components.flatMap((component) => {
      if (!isComponentModelId(component.model)) return [];
      const kept = existing.get(component.id);
      if (kept?.modelId === component.model) return [kept];
      const model: ComponentModel = componentModels[component.model];
      const periodMs = model.scan?.periodMs;
      return [
        {
          id: component.id,
          modelId: component.model,
          model,
          state: model.initialState,
          nextScanAt:
            periodMs === undefined ? undefined : this.#time + periodMs,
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

  step(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs < 0) {
      throw new RangeError(
        `step needs a finite time of 0 or more, got ${dtMs}`,
      );
    }
    const end = this.#time + dtMs;
    for (;;) {
      const next = this.#nextScan(end);
      if (!next?.model.scan || next.nextScanAt === undefined) break;
      this.#time = next.nextScanAt;
      next.nextScanAt += next.model.scan.periodMs;
      const state = next.model.scan.run(this.#netStateOf(next), next.state);
      if (state !== next.state) {
        next.state = state;
        this.#resolveNets();
      }
    }
    this.#time = end;
  }

  /** The Component whose Scan is due first, no later than `end`. */
  #nextScan(end: number): PlacedComponent | undefined {
    let next: PlacedComponent | undefined;
    for (const component of this.#components) {
      const at = component.nextScanAt;
      if (at === undefined || at > end) continue;
      if (next?.nextScanAt === undefined || at < next.nextScanAt) {
        next = component;
      }
    }
    return next;
  }

  download(controllerId: string, program: Program): DownloadResult {
    const component = this.#components.find((c) => c.id === controllerId);
    if (!component) {
      return {
        ok: false,
        errors: [
          {
            code: "unknown-component",
            path: [],
            message: `No Component with id "${controllerId}"`,
          },
        ],
      };
    }
    if (!component.model.download) {
      return {
        ok: false,
        errors: [
          {
            code: "not-a-controller",
            path: [],
            message: `Component "${controllerId}" does not run a Program`,
          },
        ],
      };
    }
    const result = component.model.download(component.state, program);
    if (!result.ok) return result;
    component.state = result.state;
    this.#resolveNets();
    return { ok: true, warnings: result.warnings };
  }

  #netStateOf(component: PlacedComponent): (port: string) => NetState {
    return (port) =>
      this.#netByPort.get(portKey({ component: component.id, port }))?.state ??
      "floating";
  }

  /**
   * Resolves the Nets, then lets Components settle against them, until no state changes.
   * The pass limit only guards against a Component Model whose `settle` never settles.
   */
  #resolveNets(): void {
    for (let pass = 0; pass <= this.#components.length; pass++) {
      this.#resolveNetsOnce();
      let settled = true;
      for (const component of this.#components) {
        const state = component.model.settle?.(
          this.#netStateOf(component),
          component.state,
        );
        if (state === undefined || state === component.state) continue;
        component.state = state;
        settled = false;
      }
      if (settled) return;
    }
  }

  #resolveNetsOnce(): void {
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
    this.#netByPort = new Map();
    for (const net of this.#nets) {
      for (const port of net.ports) this.#netByPort.set(portKey(port), net);
    }
  }

  snapshot(): SimulationSnapshot {
    const components: Record<string, ComponentSnapshot> = {};
    for (const component of this.#components) {
      const state = component.model.snapshot(
        this.#netStateOf(component),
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
    for (const [port, drive] of component.model.drives?.(component.state) ??
      []) {
      drivers.set(portKey({ component: component.id, port }), {
        component,
        drive,
      });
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
