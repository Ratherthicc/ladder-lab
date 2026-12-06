/** What the editor shows about the running circuit, read from a Simulation snapshot. */
import type {
  NetState,
  PortRef,
  SimulationSnapshot,
  Workspace,
} from "@ladderlab/sim-engine";

function portKey(ref: PortRef): string {
  return JSON.stringify([ref.component, ref.port]);
}

/**
 * The state of the Net each Wire sits on. A Wire's two Ports are always on the same Net; a Wire
 * the snapshot doesn't cover yet, such as one placed since the last frame, is `undefined`.
 */
export function wireNets(
  workspace: Workspace,
  snapshot: SimulationSnapshot | undefined,
): Record<string, NetState | undefined> {
  const stateByPort = new Map<string, NetState>();
  for (const net of snapshot?.nets ?? []) {
    for (const port of net.ports) stateByPort.set(portKey(port), net.state);
  }
  return Object.fromEntries(
    workspace.wires.map((wire) => [
      wire.id,
      stateByPort.get(portKey(wire.from)),
    ]),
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
