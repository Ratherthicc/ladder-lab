/** What the Inspector shows about one Component: where each Port is wired and which Rungs use it. */
import type {
  ComponentModelId,
  Condition,
  NetState,
  Program,
  SimulationSnapshot,
  Workspace,
} from "@ladderlab/sim-engine";
import { wireNets } from "./circuit";

export interface PortLink {
  component: string;
  model: ComponentModelId;
  port: string;
  wire: string;
}

export type PortSignal = "on" | "off" | "fault";

export interface InspectedPort {
  port: string;
  /** The Address a Program uses for a Controller's I/O Port. */
  address?: string;
  signal: PortSignal;
  links: PortLink[];
  /** 1-based Rung numbers whose Contacts read, or whose Coils set, this Port's Address. */
  rungs: number[];
}

export interface PortGroup {
  /** Controller I/O groups say whether the Program reads or sets their Ports. */
  role: "input" | "output" | "port";
  ports: InspectedPort[];
}

export interface Inspection {
  id: string;
  model: ComponentModelId;
  groups: PortGroup[];
}

const netSignal: Record<NetState, PortSignal> = {
  "+24V": "on",
  "0V": "off",
  floating: "off",
  short: "fault",
};

function contactAddresses(condition: Condition): string[] {
  return condition.type === "contact"
    ? [condition.address]
    : condition.conditions.flatMap(contactAddresses);
}

/** Rung numbers per Address, with symbolic names resolved to the Address they stand for. */
function rungsByAddress(
  program: Program | undefined,
  role: "input" | "output",
): Map<string, number[]> {
  const symbols = new Map(
    program?.symbols?.map((s) => [s.name, s.address]) ?? [],
  );
  const used = new Map<string, number[]>();
  program?.rungs.forEach((rung, i) => {
    const addresses =
      role === "input" ? contactAddresses(rung.condition) : [rung.coil.address];
    for (const name of new Set(addresses.map((a) => symbols.get(a) ?? a))) {
      used.set(name, [...(used.get(name) ?? []), i + 1]);
    }
  });
  return used;
}

/** `undefined` when no Component has `id`. */
export function inspect(
  workspace: Workspace,
  snapshot: SimulationSnapshot | undefined,
  portNames: readonly string[],
  id: string,
): Inspection | undefined {
  const component = workspace.components.find((c) => c.id === id);
  if (!component) return undefined;
  const model = component.model as ComponentModelId;
  const nets = wireNets(workspace, snapshot);
  const models = new Map(
    workspace.components.map((c) => [c.id, c.model as ComponentModelId]),
  );

  const portOf = (port: string): Omit<InspectedPort, "rungs" | "signal"> => ({
    port,
    links: workspace.wires.flatMap((wire): PortLink[] => {
      const [near, far] =
        wire.from.component === id && wire.from.port === port
          ? [wire.from, wire.to]
          : [wire.to, wire.from];
      if (near.component !== id || near.port !== port) return [];
      const farModel = models.get(far.component);
      return farModel ? [{ ...far, model: farModel, wire: wire.id }] : [];
    }),
  });

  if (model !== "controller") {
    return {
      id,
      model,
      groups: [
        {
          role: "port",
          ports: portNames.map((name) => {
            const port = portOf(name);
            const net = port.links[0] && nets[port.links[0].wire];
            return {
              ...port,
              signal: net ? netSignal[net] : "off",
              rungs: [],
            };
          }),
        },
      ],
    };
  }

  const state = snapshot?.components[id];
  const io = state?.model === "controller" ? state : undefined;
  const group = (role: "input" | "output", letter: "I" | "Q"): PortGroup => {
    const used = rungsByAddress(component.program, role);
    const states = role === "input" ? io?.inputs : io?.outputs;
    return {
      role,
      ports: portNames
        .filter((name) => /^[IQ]\d+$/.test(name) && name[0] === letter)
        .map((name) => {
          const bit = Number(name.slice(1));
          const address = `%${letter}0.${bit}`;
          return {
            ...portOf(name),
            address,
            signal: states?.[bit] ? "on" : "off",
            rungs: used.get(address) ?? [],
          };
        }),
    };
  };
  return { id, model, groups: [group("input", "I"), group("output", "Q")] };
}
