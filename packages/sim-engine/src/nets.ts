import type { PortRef } from "./workspace";

export type NetState = "+24V" | "0V" | "floating" | "short";

/** What an electrical Port forces onto its Net. */
export type PortDrive = "+24V" | "0V";

export interface NetSnapshot {
  state: NetState;
  ports: PortRef[];
}

export function portKey(ref: PortRef): string {
  return JSON.stringify([ref.component, ref.port]);
}

/** Groups Ports into Nets by the Wires between them. */
export function groupIntoNets(
  ports: readonly PortRef[],
  wires: readonly { from: PortRef; to: PortRef }[],
): PortRef[][] {
  const parent = new Map<string, string>();
  for (const port of ports) parent.set(portKey(port), portKey(port));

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

  const byRoot = new Map<string, PortRef[]>();
  for (const port of ports) {
    const root = find(portKey(port));
    let net = byRoot.get(root);
    if (!net) {
      net = [];
      byRoot.set(root, net);
    }
    net.push(port);
  }
  return [...byRoot.values()];
}

/** The state of a Net whose Ports drive the given potentials. */
export function netStateOf(drives: Iterable<PortDrive>): NetState {
  let state: NetState = "floating";
  for (const drive of drives) {
    if (state === "floating" || state === drive) state = drive;
    else return "short";
  }
  return state;
}
