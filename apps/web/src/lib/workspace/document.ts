/**
 * Editing operations on a Workspace document. Each returns a new document and leaves its input
 * untouched, so the editor can hand the result straight to `Simulation.updateWorkspace`.
 */
import {
  type ComponentModelId,
  catalog,
  type PortRef,
  type Program,
  type WireRoute,
  WORKSPACE_VERSION,
  type Workspace,
} from "@ladderlab/sim-engine";

type Position = Workspace["components"][number]["position"];
type PortSide = NonNullable<Workspace["components"][number]["portSide"]>;

/** Designation letters by Component Model, after IEC 81346 where one fits. */
const designationPrefix: Record<ComponentModelId, string> = {
  controller: "K",
  "power-supply-24v": "PS",
  lamp: "H",
  "push-button": "S",
  "push-button-nc": "S",
  "selector-switch": "S",
};

export function emptyWorkspace(): Workspace {
  return { version: WORKSPACE_VERSION, components: [], wires: [] };
}

/** The lowest `prefix<n>` not in `taken`, so a designation is reused only once it is free. */
function nextFreeId(prefix: string, taken: readonly string[]): string {
  const held = new Set(taken);
  for (let n = 1; ; n++) {
    const id = `${prefix}${n}`;
    if (!held.has(id)) return id;
  }
}

export function placeComponent(
  workspace: Workspace,
  model: ComponentModelId,
  position: Position,
): { workspace: Workspace; id: string } {
  const id = nextFreeId(
    designationPrefix[model],
    workspace.components.map((c) => c.id),
  );
  return {
    id,
    workspace: {
      ...workspace,
      components: [...workspace.components, { id, model, position }],
    },
  };
}

export function moveComponent(
  workspace: Workspace,
  id: string,
  position: Position,
): Workspace {
  return {
    ...workspace,
    components: workspace.components.map((c) =>
      c.id === id ? { ...c, position } : c,
    ),
  };
}

/** Removes the Component together with every Wire on its Ports. */
export function deleteComponent(workspace: Workspace, id: string): Workspace {
  return {
    ...workspace,
    components: workspace.components.filter((c) => c.id !== id),
    wires: workspace.wires.filter(
      (w) => w.from.component !== id && w.to.component !== id,
    ),
  };
}

export type ConnectRejection =
  | "same-port"
  | "duplicate-wire"
  | "unknown-port"
  | "incompatible-ports";

export type ConnectResult =
  | { ok: true; workspace: Workspace; wireId: string }
  | { ok: false; reason: ConnectRejection };

function samePort(a: PortRef, b: PortRef): boolean {
  return a.component === b.component && a.port === b.port;
}

function portKind(workspace: Workspace, ref: PortRef) {
  const component = workspace.components.find((c) => c.id === ref.component);
  if (!component || !Object.hasOwn(catalog, component.model)) return undefined;
  return catalog[component.model as ComponentModelId].ports.find(
    (p) => p.name === ref.port,
  )?.kind;
}

export function connect(
  workspace: Workspace,
  from: PortRef,
  to: PortRef,
): ConnectResult {
  if (samePort(from, to)) return { ok: false, reason: "same-port" };
  const fromKind = portKind(workspace, from);
  const toKind = portKind(workspace, to);
  if (!fromKind || !toKind) return { ok: false, reason: "unknown-port" };
  if (fromKind !== toKind) return { ok: false, reason: "incompatible-ports" };
  const duplicate = workspace.wires.some(
    (w) =>
      (samePort(w.from, from) && samePort(w.to, to)) ||
      (samePort(w.from, to) && samePort(w.to, from)),
  );
  if (duplicate) return { ok: false, reason: "duplicate-wire" };

  const wireId = nextFreeId(
    "W",
    workspace.wires.map((w) => w.id),
  );
  return {
    ok: true,
    wireId,
    workspace: {
      ...workspace,
      wires: [
        ...workspace.wires,
        { id: wireId, from: { ...from }, to: { ...to } },
      ],
    },
  };
}

export function disconnect(workspace: Workspace, wireId: string): Workspace {
  return {
    ...workspace,
    wires: workspace.wires.filter((w) => w.id !== wireId),
  };
}

/** Stores a Controller's edited Program, which only runs once Downloaded. */
export function setProgram(
  workspace: Workspace,
  controllerId: string,
  program: Program,
): Workspace {
  return {
    ...workspace,
    components: workspace.components.map((c) =>
      c.id === controllerId ? { ...c, program } : c,
    ),
  };
}

/** Pins a Wire's middle run where the Learner dragged it, or with no `route` hands it back to the editor's routing. */
export function setWireRoute(
  workspace: Workspace,
  wireId: string,
  route: WireRoute | undefined,
): Workspace {
  return {
    ...workspace,
    wires: workspace.wires.map((w) => {
      if (w.id !== wireId) return w;
      const { route: _, ...wire } = w;
      return route ? { ...wire, route } : wire;
    }),
  };
}

/** Moves a Component's socket strip to another edge of its key; Wires stay on the same Ports. */
export function setPortSide(
  workspace: Workspace,
  id: string,
  portSide: PortSide,
): Workspace {
  return {
    ...workspace,
    components: workspace.components.map((c) =>
      c.id === id ? { ...c, portSide } : c,
    ),
  };
}
