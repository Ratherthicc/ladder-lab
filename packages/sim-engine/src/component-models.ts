import type { NetState, PortDrive } from "./nets";
import {
  type CompiledProgram,
  type CounterState,
  clearedCounter,
  compileProgram,
  type ProgramError,
  type ProgramWarning,
  stoppedTimer,
  type TimerState,
} from "./program";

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
  | { type: "toggle" }
  | { type: "run" }
  | { type: "stop" };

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
  /** Potentials the Component drives depending on its state, on top of its Ports' fixed `drives`. */
  drives?(state: State): readonly (readonly [string, PortDrive])[];
  /** Runs after the Nets resolve; a state that isn't `===` the old one makes them resolve again. */
  settle?(netState: (port: string) => NetState, state: State): State;
  /** Makes the Component Scan every `periodMs` of simulated time. */
  scan?: {
    periodMs: number;
    run(netState: (port: string) => NetState, state: State): State;
  };
  /** Present on Components that run a Program; replaces it in one go or changes nothing. */
  download?(
    state: State,
    program: unknown,
  ):
    | { ok: true; state: State; warnings: ProgramWarning[] }
    | { ok: false; errors: ProgramError[] };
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

const controllerInputs = Array.from({ length: 8 }, (_, i) => `I${i}`);
const controllerOutputs = Array.from({ length: 4 }, (_, i) => `Q${i}`);
const memoryBits = 256;
const timerCount = 64;
const counterCount = 64;
const scanPeriodMs = 10;

export type ControllerMode = "run" | "stop";

interface ControllerState {
  mode: ControllerMode;
  program?: CompiledProgram;
  outputs: readonly boolean[];
  memory: readonly boolean[];
  /** The Addresses of the Program's Timers, in the order `timers` keeps their state. */
  timerAddresses: readonly string[];
  timers: readonly TimerState[];
  /** The Addresses of the Program's Counters, in the order `counters` keeps their state. */
  counterAddresses: readonly string[];
  counters: readonly CounterState[];
}

const outputsOff = controllerOutputs.map(() => false);
const memoryCleared: readonly boolean[] = Array.from(
  { length: memoryBits },
  () => false,
);

function isPowered(netState: (port: string) => NetState): boolean {
  return netState("+24V") === "+24V" && netState("0V") === "0V";
}

function readInputs(netState: (port: string) => NetState): boolean[] {
  const powered = isPowered(netState);
  return controllerInputs.map((port) => powered && netState(port) === "+24V");
}

const controller = defineModel({
  ports: [
    { name: "+24V", kind: "electrical" },
    { name: "0V", kind: "electrical" },
    ...[...controllerInputs, ...controllerOutputs].map(
      (name): PortDefinition => ({ name, kind: "electrical" }),
    ),
  ],
  initialState: {
    mode: "run",
    outputs: outputsOff,
    memory: memoryCleared,
    timerAddresses: [],
    timers: [],
    counterAddresses: [],
    counters: [],
  } as ControllerState,
  drives: (state) =>
    controllerOutputs.flatMap((port, i) =>
      state.outputs[i] ? [[port, "+24V"] as const] : [],
    ),
  settle: (netState, state) =>
    state.outputs.includes(true) && !isPowered(netState)
      ? { ...state, outputs: outputsOff }
      : state,
  scan: {
    periodMs: scanPeriodMs,
    run: (netState, state) => {
      if (state.mode !== "run" || !state.program || !isPowered(netState)) {
        return state;
      }
      const image = {
        inputs: readInputs(netState),
        outputs: [...state.outputs],
        memory: [...state.memory],
        timers: [...state.timers],
        counters: [...state.counters],
        periodMs: scanPeriodMs,
      };
      state.program(image);
      return {
        ...state,
        outputs: image.outputs,
        memory: image.memory,
        timers: image.timers,
        counters: image.counters,
      };
    },
  },
  interact: (state, action): ControllerState | undefined => {
    switch (action.type) {
      case "run":
        return { ...state, mode: "run" };
      case "stop":
        return { ...state, mode: "stop", outputs: outputsOff };
      default:
        return undefined;
    }
  },
  download: (state, program) => {
    const compiled = compileProgram(program, {
      inputs: controllerInputs.length,
      outputs: controllerOutputs.length,
      memory: memoryBits,
      timers: timerCount,
      counters: counterCount,
    });
    if (!compiled.ok) return compiled;
    return {
      ok: true,
      state: {
        ...state,
        program: compiled.run,
        outputs: outputsOff,
        memory: memoryCleared,
        timerAddresses: compiled.timers,
        timers: compiled.timers.map(() => stoppedTimer),
        counterAddresses: compiled.counters,
        counters: compiled.counters.map(() => clearedCounter),
      },
      warnings: compiled.warnings,
    };
  },
  snapshot: (netState, state) => ({
    mode: state.mode,
    powered: isPowered(netState),
    inputs: readInputs(netState),
    outputs: [...state.outputs],
    timers: Object.fromEntries(
      state.timerAddresses.map((address, i) => [
        address,
        { elapsedMs: state.timers[i]?.elapsedMs ?? 0 },
      ]),
    ),
    counters: Object.fromEntries(
      state.counterAddresses.map((address, i) => [
        address,
        { count: state.counters[i]?.count ?? 0 },
      ]),
    ),
  }),
});

export const componentModels = {
  controller,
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
