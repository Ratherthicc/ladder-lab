import type { NetState, PortDrive } from "./nets";

/** Network Ports exist only so a Wire between the two kinds can be rejected. */
export type PortKind = "electrical" | "network";

export interface PortDefinition {
  name: string;
  kind: PortKind;
  drives?: PortDrive;
}

/** A Component Model's Ports and how its snapshot follows from its Ports' Nets. */
export interface ComponentModel<State extends object = object> {
  ports: readonly PortDefinition[];
  /** Whether the Component goes into Fault, and stops driving, while it drives a shorted Net. */
  cutsOutputOnShort?: boolean;
  snapshot(netState: (port: string) => NetState, fault: boolean): State;
}

function defineModel<State extends object>(
  model: ComponentModel<State>,
): ComponentModel<State> {
  return model;
}

export const componentModels = {
  "power-supply-24v": defineModel({
    ports: [
      { name: "+24V", kind: "electrical", drives: "+24V" },
      { name: "0V", kind: "electrical", drives: "0V" },
    ],
    cutsOutputOnShort: true,
    snapshot: (_netState, fault) => ({ fault }),
  }),
  lamp: defineModel({
    ports: [
      { name: "X1", kind: "electrical" },
      { name: "X2", kind: "electrical" },
    ],
    snapshot: (netState) => {
      const ends = [netState("X1"), netState("X2")];
      return { lit: ends.includes("+24V") && ends.includes("0V") };
    },
  }),
};

export type ComponentModelId = keyof typeof componentModels;

/** A Component's state in a snapshot, tagged with its Component Model. */
export type ComponentSnapshot = {
  [Id in ComponentModelId]: { model: Id } & ReturnType<
    (typeof componentModels)[Id]["snapshot"]
  >;
}[ComponentModelId];

export function isComponentModelId(model: string): model is ComponentModelId {
  return Object.hasOwn(componentModels, model);
}
