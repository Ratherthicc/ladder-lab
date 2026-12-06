import type { NetState, PortDrive } from "./nets";

/** Network Ports exist only so a Wire between the two kinds can be rejected. */
export type PortKind = "electrical" | "network";

export interface PortDefinition {
  name: string;
  kind: PortKind;
  drives?: PortDrive;
}

/** Something a Learner does to a Component in a running Simulation. */
export type ComponentAction =
  | { type: "press" }
  | { type: "release" }
  | { type: "set"; position: SwitchPosition }
  | { type: "toggle" };

export type SwitchPosition = "on" | "off";

/**
 * A Component Model's Ports and behavior. `State` is what changes on a Component while
 * its Simulation runs.
 */
export interface ComponentModel<
  Snapshot extends object = object,
  State = unknown,
> {
  ports: readonly PortDefinition[];
  initialState?: State;
  /** Pairs of Ports the Component joins inside itself, putting them on one Net. */
  connections?(state: State): readonly (readonly [string, string])[];
  /** Returns the new state, or `undefined` when the Component doesn't support the action. */
  interact?(state: State, action: ComponentAction): State | undefined;
  /** Whether the Component goes into Fault, and stops driving, while it drives a shorted Net. */
  cutsOutputOnShort?: boolean;
  snapshot(
    netState: (port: string) => NetState,
    state: State,
    fault: boolean,
  ): Snapshot;
}

function defineModel<Snapshot extends object, State = undefined>(
  model: ComponentModel<Snapshot, State>,
): ComponentModel<Snapshot, State> {
  return model;
}

/** A momentary push button, normally open or normally closed. */
function pushButton({ closedWhilePressed }: { closedWhilePressed: boolean }) {
  return defineModel({
    ports: [
      { name: "1", kind: "electrical" },
      { name: "2", kind: "electrical" },
    ],
    initialState: { pressed: false },
    connections: (state) =>
      state.pressed === closedWhilePressed ? [["1", "2"]] : [],
    interact: (_state, action) => {
      switch (action.type) {
        case "press":
          return { pressed: true };
        case "release":
          return { pressed: false };
        default:
          return undefined;
      }
    },
    snapshot: (_netState, state) => ({ pressed: state.pressed }),
  });
}

export const componentModels = {
  "power-supply-24v": defineModel({
    ports: [
      { name: "+24V", kind: "electrical", drives: "+24V" },
      { name: "0V", kind: "electrical", drives: "0V" },
    ],
    cutsOutputOnShort: true,
    snapshot: (_netState, _state, fault) => ({ fault }),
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
  "push-button": pushButton({ closedWhilePressed: true }),
  "push-button-nc": pushButton({ closedWhilePressed: false }),
  "selector-switch": defineModel({
    ports: [
      { name: "1", kind: "electrical" },
      { name: "2", kind: "electrical" },
    ],
    initialState: { position: "off" },
    connections: (state) => (state.position === "on" ? [["1", "2"]] : []),
    interact: (state, action): { position: SwitchPosition } | undefined => {
      switch (action.type) {
        case "set":
          return { position: action.position };
        case "toggle":
          return { position: state.position === "on" ? "off" : "on" };
        default:
          return undefined;
      }
    },
    snapshot: (_netState, state) => ({ position: state.position }),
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
