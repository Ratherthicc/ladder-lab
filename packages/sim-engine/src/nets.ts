import type { PortRef } from "./workspace";

export type NetState = "+24V" | "0V" | "floating" | "short";

/** What an electrical Port forces onto its Net. */
export type PortDrive = "+24V" | "0V";

export interface NetSnapshot {
  state: NetState;
  ports: PortRef[];
}

/** An electrical Port as the Net resolver sees it. */
export interface NetPort {
  ref: PortRef;
  drives?: PortDrive;
}

export function portKey(ref: PortRef): string {
  return JSON.stringify([ref.component, ref.port]);
}

/** Groups Ports into Nets by the Wires between them and works out each Net's state. */
export function resolveNets(
  ports: readonly NetPort[],
  wires: readonly { from: PortRef; to: PortRef }[],
): NetSnapshot[] {
  const parent = new Map<string, string>();
  for (const port of ports) parent.set(portKey(port.ref), portKey(port.ref));

  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    parent.set(key, root);
    return root;
  };

  for (const wire of wires) {
    const a = portKey(wire.from);
    const b = portKey(wire.to);
    if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  }

  const byRoot = new Map<string, NetSnapshot>();
  for (const port of ports) {
    const root = find(portKey(port.ref));
    let net = byRoot.get(root);
    if (!net) {
      net = { state: "floating", ports: [] };
      byRoot.set(root, net);
    }
    net.ports.push(port.ref);
    if (port.drives) net.state = combine(net.state, port.drives);
  }
  return [...byRoot.values()];
}

function combine(state: NetState, drive: PortDrive): NetState {
  if (state === "floating" || state === drive) return drive;
  return "short";
}
