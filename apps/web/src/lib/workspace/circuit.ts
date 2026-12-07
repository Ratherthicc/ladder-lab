/** What the editor shows about the running circuit, read from a Simulation snapshot. */
import {
  type NetState,
  netStateOf,
  type PortRef,
  type SimulationSnapshot,
  type Workspace,
} from "@ladderlab/sim-engine";

function portKey(ref: PortRef): string {
  return JSON.stringify([ref.component, ref.port]);
}

function netStates(
  snapshot: SimulationSnapshot | undefined,
): Map<string, NetState> {
  const stateByPort = new Map<string, NetState>();
  for (const net of snapshot?.nets ?? []) {
    for (const port of net.ports) stateByPort.set(portKey(port), net.state);
  }
  return stateByPort;
}

/**
 * The state of the Net each Wire sits on. A Wire's two Ports are always on the same Net; a Wire
 * the snapshot doesn't cover yet, such as one placed since the last frame, is `undefined`.
 */
export function wireNets(
  workspace: Workspace,
  snapshot: SimulationSnapshot | undefined,
): Record<string, NetState | undefined> {
  const stateByPort = netStates(snapshot);
  return Object.fromEntries(
    workspace.wires.map((wire) => [
      wire.id,
      stateByPort.get(portKey(wire.from)),
    ]),
  );
}

/**
 * The state of the Net a Wire being drawn from `from` would sit on once it joins `to`, so it can
 * look like that Wire before it is placed.
 */
export function pendingWireNet(
  snapshot: SimulationSnapshot | undefined,
  from: PortRef,
  to: PortRef | undefined,
): NetState | undefined {
  const stateByPort = netStates(snapshot);
  const ends = [from, ...(to ? [to] : [])].map((end) =>
    stateByPort.get(portKey(end)),
  );
  if (ends.includes(undefined)) return undefined;
  if (ends.includes("short")) return "short";
  return netStateOf(
    ends.filter(
      (state): state is "+24V" | "0V" => state === "+24V" || state === "0V",
    ),
  );
}

export interface Fault {
  component: string;
  explanation: string;
}

/** Only a power supply goes into Fault, by cutting its output on a short. */
const shortExplanation =
  "Short circuit: +24V and 0V are joined. Remove the Wire that causes it.";

/** The Components in Fault, each with a plain-language explanation for the Guest. */
export function faults(snapshot: SimulationSnapshot | undefined): Fault[] {
  return Object.entries(snapshot?.components ?? {}).flatMap(
    ([component, state]) =>
      state.model === "power-supply-24v" && state.fault
        ? [{ component, explanation: shortExplanation }]
        : [],
  );
}
