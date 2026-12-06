import { z } from "zod";

/** A rising-edge Contact is true for one Scan when its Address goes from off to on. */
export type ContactKind = "normally-open" | "normally-closed" | "rising-edge";

/** The conditions of a Rung: Contacts combined in series (AND) and in parallel (OR). */
export type Condition =
  | { type: "contact"; address: string; contact: ContactKind }
  | { type: "series"; conditions: Condition[] }
  | { type: "parallel"; conditions: Condition[] };

/** Without a kind, a Coil writes the Rung's result; Set and Reset act only while it is true. */
export type CoilKind = "set" | "reset";

export interface Coil {
  address: string;
  kind?: CoilKind;
}

export interface Rung {
  condition: Condition;
  coil: Coil;
}

/** A name a Program may use in place of an Address. */
export interface SymbolicName {
  name: string;
  address: string;
}

export type TimerType = "on-delay" | "off-delay";

/** A Timer the Program uses: a Coil on `address` drives its input and `<address>.Q` reads its output. */
export interface TimerDeclaration {
  address: string;
  type: TimerType;
  presetMs: number;
}

/** An up Counter the Program uses: a Coil on `address` counts, one on `<address>.R` resets it and `<address>.Q` reads its output. */
export interface CounterDeclaration {
  address: string;
  presetCount: number;
}

export interface Program {
  symbols?: SymbolicName[];
  timers?: TimerDeclaration[];
  counters?: CounterDeclaration[];
  rungs: Rung[];
}

const SYMBOLIC_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("contact"),
      address: z.string(),
      contact: z.enum(["normally-open", "normally-closed", "rising-edge"]),
    }),
    z.object({
      type: z.literal("series"),
      conditions: z.array(conditionSchema),
    }),
    z.object({
      type: z.literal("parallel"),
      conditions: z.array(conditionSchema),
    }),
  ]),
);

export const programSchema = z.object({
  symbols: z
    .array(
      z.object({
        name: z
          .string()
          .regex(
            SYMBOLIC_NAME,
            "A symbolic name starts with a letter or _ and has only letters, digits and _",
          ),
        address: z.string(),
      }),
    )
    .optional(),
  timers: z
    .array(
      z.object({
        address: z.string(),
        type: z.enum(["on-delay", "off-delay"]),
        presetMs: z.number().int().positive(),
      }),
    )
    .optional(),
  counters: z
    .array(
      z.object({
        address: z.string(),
        presetCount: z.number().int().positive(),
      }),
    )
    .optional(),
  rungs: z.array(
    z.object({
      condition: conditionSchema,
      coil: z.object({
        address: z.string(),
        kind: z.enum(["set", "reset"]).optional(),
      }),
    }),
  ),
});

export type ProgramErrorCode =
  | "invalid-program"
  | "malformed-address"
  | "unknown-address"
  | "coil-writes-input"
  | "duplicate-symbol"
  | "unknown-symbol"
  | "not-a-timer-address"
  | "duplicate-timer"
  | "undeclared-timer"
  | "coil-writes-timer-output"
  | "contact-reads-timer-input"
  | "timer-coil-kind"
  | "not-a-counter-address"
  | "duplicate-counter"
  | "undeclared-counter"
  | "coil-writes-counter-output"
  | "contact-reads-counter-input"
  | "counter-coil-kind";

/** One problem in a Program; `path` points into the Program. */
export interface ProgramError {
  code: ProgramErrorCode;
  path: (string | number)[];
  message: string;
}

/** Something in a Program that runs but is likely a mistake; `path` points into the Program. */
export interface ProgramWarning {
  code: "double-coil";
  path: (string | number)[];
  /** The earlier and the later Rung whose Coils write the same Address; the later one wins. */
  rungs: [number, number];
  message: string;
}

/** The input, output and memory bits, Timers and Counters a Controller has, which its Program's Addresses must name. */
export interface ControllerIo {
  inputs: number;
  outputs: number;
  memory: number;
  timers: number;
  counters: number;
}

export interface TimerState {
  elapsedMs: number;
  output: boolean;
}

/** `input` and `reset` are what the Coils on the Counter's inputs last wrote. */
export interface CounterState {
  count: number;
  input: boolean;
  reset: boolean;
}

/** A Controller's bits, Timers and Counters during one Scan; `timers` and `counters` follow the order of the Program's declarations. */
export interface ScanImage {
  readonly inputs: readonly boolean[];
  outputs: boolean[];
  memory: boolean[];
  timers: TimerState[];
  counters: CounterState[];
  readonly periodMs: number;
}

/** Runs every Rung once against the image, in order; it keeps rising-edge Contacts' previous values between calls. */
export type CompiledProgram = (image: ScanImage) => void;

export type CompileResult =
  | {
      ok: true;
      run: CompiledProgram;
      /** The Addresses of the declared Timers, in the order `ScanImage.timers` keeps them. */
      timers: string[];
      /** The Addresses of the declared Counters, in the order `ScanImage.counters` keeps them. */
      counters: string[];
      warnings: ProgramWarning[];
    }
  | { ok: false; errors: ProgramError[] };

type Path = (string | number)[];

/** `TM` is a Timer's input and `TM.Q` its output; `C` is a Counter's count input, `C.R` its reset input and `C.Q` its output. */
type Area = "I" | "Q" | "M" | "TM" | "TM.Q" | "C" | "C.R" | "C.Q";

interface Bit {
  area: Area;
  index: number;
}

/** Checks a Program against a Controller's I/O and, if it is valid, prepares it to run. */
export function compileProgram(
  program: unknown,
  io: ControllerIo,
): CompileResult {
  const parsed = programSchema.safeParse(program);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        code: "invalid-program",
        path: issue.path.map((key) =>
          typeof key === "symbol" ? String(key) : key,
        ),
        message: issue.message,
      })),
    };
  }

  const errors: ProgramError[] = [];
  const symbols = new Map<string, Bit | undefined>();
  parsed.data.symbols?.forEach((symbol, i) => {
    const bit = parseAddress(
      symbol.address,
      io,
      ["symbols", i, "address"],
      errors,
    );
    if (symbols.has(symbol.name)) {
      errors.push({
        code: "duplicate-symbol",
        path: ["symbols", i, "name"],
        message: `The symbolic name ${symbol.name} is used more than once`,
      });
      return;
    }
    symbols.set(symbol.name, bit);
  });

  const timers = new Map<number, { slot: number } & TimerDeclaration>();
  parsed.data.timers?.forEach((timer, i) => {
    const path = ["timers", i, "address"];
    const bit = parseAddress(timer.address, io, path, errors);
    if (!bit) return;
    if (bit.area !== "TM") {
      errors.push({
        code: "not-a-timer-address",
        path,
        message: `A Timer is declared on a Timer Address, not ${timer.address}`,
      });
      return;
    }
    if (timers.has(bit.index)) {
      errors.push({
        code: "duplicate-timer",
        path,
        message: `The Timer ${timer.address} is declared more than once`,
      });
      return;
    }
    timers.set(bit.index, { ...timer, slot: timers.size });
  });

  const counters = new Map<number, { slot: number } & CounterDeclaration>();
  parsed.data.counters?.forEach((counter, i) => {
    const path = ["counters", i, "address"];
    const bit = parseAddress(counter.address, io, path, errors);
    if (!bit) return;
    if (bit.area !== "C") {
      errors.push({
        code: "not-a-counter-address",
        path,
        message: `A Counter is declared on a Counter Address, not ${counter.address}`,
      });
      return;
    }
    if (counters.has(bit.index)) {
      errors.push({
        code: "duplicate-counter",
        path,
        message: `The Counter ${counter.address} is declared more than once`,
      });
      return;
    }
    counters.set(bit.index, { ...counter, slot: counters.size });
  });

  const resolve = (address: string, path: Path): Bit | undefined => {
    const bit = SYMBOLIC_NAME.test(address)
      ? resolveSymbol(address, path)
      : parseAddress(address, io, path, errors);
    if (bit && (bit.area === "TM" || bit.area === "TM.Q")) {
      if (!timers.has(bit.index)) {
        errors.push({
          code: "undeclared-timer",
          path,
          message: `The Timer ${formatAddress({ area: "TM", index: bit.index })} is not declared`,
        });
        return undefined;
      }
    }
    if (bit && isCounterArea(bit.area) && !counters.has(bit.index)) {
      errors.push({
        code: "undeclared-counter",
        path,
        message: `The Counter ${formatAddress({ area: "C", index: bit.index })} is not declared`,
      });
      return undefined;
    }
    return bit;
  };

  const resolveSymbol = (name: string, path: Path): Bit | undefined => {
    if (!symbols.has(name)) {
      errors.push({
        code: "unknown-symbol",
        path,
        message: `No symbolic name ${name}`,
      });
    }
    return symbols.get(name);
  };

  const read = (address: string, path: Path) => {
    const bit = resolve(address, path);
    if (!bit) return () => false;
    const { area, index } = bit;
    switch (area) {
      case "TM":
        errors.push({
          code: "contact-reads-timer-input",
          path,
          message: `A Contact reads a Timer's output ${formatAddress({ area: "TM.Q", index })}, not its input`,
        });
        return () => false;
      case "TM.Q": {
        const slot = timers.get(index)?.slot ?? 0;
        return (image: ScanImage) => image.timers[slot]?.output ?? false;
      }
      case "C":
      case "C.R":
        errors.push({
          code: "contact-reads-counter-input",
          path,
          message: `A Contact reads a Counter's output ${formatAddress({ area: "C.Q", index })}, not its input`,
        });
        return () => false;
      case "C.Q": {
        const counter = counters.get(index);
        const slot = counter?.slot ?? 0;
        const preset = counter?.presetCount ?? 0;
        return (image: ScanImage) =>
          (image.counters[slot]?.count ?? 0) >= preset;
      }
      default:
        return (image: ScanImage) => readBits(image, area)[index] ?? false;
    }
  };

  const compileCondition = (
    condition: Condition,
    path: Path,
  ): ((image: ScanImage) => boolean) => {
    switch (condition.type) {
      case "contact": {
        return compileContact(
          read(condition.address, [...path, "address"]),
          condition.contact,
        );
      }
      case "series": {
        const parts = condition.conditions.map((c, i) =>
          compileCondition(c, [...path, "conditions", i]),
        );
        return (image) => evaluateAll(parts, image).every(Boolean);
      }
      case "parallel": {
        const parts = condition.conditions.map((c, i) =>
          compileCondition(c, [...path, "conditions", i]),
        );
        return (image) => evaluateAll(parts, image).some(Boolean);
      }
    }
  };

  const warnings: ProgramWarning[] = [];
  const lastWriter = new Map<string, { rung: number; kind?: CoilKind }>();
  const rungs = parsed.data.rungs.map((rung, i) => {
    const condition = compileCondition(rung.condition, [
      "rungs",
      i,
      "condition",
    ]);
    const coilPath = ["rungs", i, "coil", "address"];
    const coil = resolve(rung.coil.address, coilPath);
    if (!coil) return () => {};
    const address = formatAddress(coil);
    const { area, index } = coil;
    if (area === "I") {
      errors.push({
        code: "coil-writes-input",
        path: coilPath,
        message: `A Coil cannot write to the input ${address}`,
      });
      return () => {};
    }
    if (area === "TM.Q") {
      errors.push({
        code: "coil-writes-timer-output",
        path: coilPath,
        message: `A Coil drives a Timer's input, not its output ${address}`,
      });
      return () => {};
    }
    const { kind } = rung.coil;
    if (area === "TM" && kind !== undefined) {
      errors.push({
        code: "timer-coil-kind",
        path: ["rungs", i, "coil", "kind"],
        message: `A Timer's input ${address} is driven by a plain Coil, not a ${kind === "set" ? "Set" : "Reset"} Coil`,
      });
      return () => {};
    }
    if (area === "C.Q") {
      errors.push({
        code: "coil-writes-counter-output",
        path: coilPath,
        message: `A Coil drives a Counter's inputs, not its output ${address}`,
      });
      return () => {};
    }
    if ((area === "C" || area === "C.R") && kind !== undefined) {
      errors.push({
        code: "counter-coil-kind",
        path: ["rungs", i, "coil", "kind"],
        message: `A Counter's input ${address} is driven by a plain Coil, not a ${kind === "set" ? "Set" : "Reset"} Coil`,
      });
      return () => {};
    }
    const earlierWriter = lastWriter.get(address);
    const earlier = earlierWriter?.rung;
    if (
      earlier !== undefined &&
      (kind === undefined || earlierWriter?.kind === undefined)
    ) {
      warnings.push({
        code: "double-coil",
        path: coilPath,
        rungs: [earlier, i],
        message: `Rungs ${earlier + 1} and ${i + 1} both write ${address}, so Rung ${i + 1} wins`,
      });
    }
    lastWriter.set(address, { rung: i, kind });
    const timer = area === "TM" ? timers.get(index) : undefined;
    if (timer) {
      return (image: ScanImage) => {
        const { slot } = timer;
        image.timers[slot] = runTimer(
          timer,
          image.timers[slot] ?? stoppedTimer,
          condition(image),
          image.periodMs,
        );
      };
    }
    const counter =
      area === "C" || area === "C.R" ? counters.get(index) : undefined;
    if (counter) {
      const write = area === "C" ? countInput : resetInput;
      return (image: ScanImage) => {
        const { slot } = counter;
        image.counters[slot] = write(
          image.counters[slot] ?? clearedCounter,
          condition(image),
        );
      };
    }
    if (area !== "Q" && area !== "M") return () => {};
    return (image: ScanImage) => {
      const result = condition(image);
      const bits = writableBits(image, area);
      if (kind === undefined) bits[index] = result;
      else if (result) bits[index] = kind === "set";
    };
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    warnings,
    timers: [...timers.keys()].map((index) =>
      formatAddress({ area: "TM", index }),
    ),
    counters: [...counters.keys()].map((index) =>
      formatAddress({ area: "C", index }),
    ),
    run: (image) => {
      for (const rung of rungs) rung(image);
    },
  };
}

export const stoppedTimer: TimerState = { elapsedMs: 0, output: false };

function runTimer(
  timer: TimerDeclaration,
  state: TimerState,
  input: boolean,
  periodMs: number,
): TimerState {
  const elapsedMs = Math.min(timer.presetMs, state.elapsedMs + periodMs);
  const done = elapsedMs >= timer.presetMs;
  if (timer.type === "on-delay") {
    return input ? { elapsedMs, output: done } : stoppedTimer;
  }
  if (input) return { elapsedMs: 0, output: true };
  return state.output ? { elapsedMs, output: !done } : state;
}

export const clearedCounter: CounterState = {
  count: 0,
  input: false,
  reset: false,
};

function countInput(state: CounterState, input: boolean): CounterState {
  const counts = isRisingEdge(state.input, input) && !state.reset;
  return { ...state, input, count: counts ? state.count + 1 : state.count };
}

/** Zeroes the count for as long as the reset input is on, whichever Rung runs first. */
function resetInput(state: CounterState, reset: boolean): CounterState {
  return { ...state, reset, count: reset ? 0 : state.count };
}

function isRisingEdge(previous: boolean, current: boolean): boolean {
  return current && !previous;
}

function isCounterArea(area: Area): boolean {
  return area === "C" || area === "C.R" || area === "C.Q";
}

function compileContact(
  bit: (image: ScanImage) => boolean,
  kind: ContactKind,
): (image: ScanImage) => boolean {
  switch (kind) {
    case "normally-open":
      return bit;
    case "normally-closed":
      return (image) => !bit(image);
    case "rising-edge": {
      let previous = false;
      return (image) => {
        const current = bit(image);
        const rising = isRisingEdge(previous, current);
        previous = current;
        return rising;
      };
    }
  }
}

/** Evaluates every part, so a rising-edge Contact sees every Scan even when an earlier part decides the result. */
function evaluateAll(
  parts: ((image: ScanImage) => boolean)[],
  image: ScanImage,
): boolean[] {
  return parts.map((part) => part(image));
}

function readBits(image: ScanImage, area: "I" | "Q" | "M"): readonly boolean[] {
  return area === "I" ? image.inputs : writableBits(image, area);
}

function writableBits(image: ScanImage, area: "Q" | "M"): boolean[] {
  return area === "Q" ? image.outputs : image.memory;
}

function formatAddress({ area, index }: Bit): string {
  switch (area) {
    case "M":
      return `%M${index}`;
    case "TM":
      return `%TM${index}`;
    case "TM.Q":
      return `%TM${index}.Q`;
    case "C":
      return `%C${index}`;
    case "C.R":
      return `%C${index}.R`;
    case "C.Q":
      return `%C${index}.Q`;
    default:
      return `%${area}0.${index}`;
  }
}

const IO_ADDRESS = /^%([IQ])(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const MEMORY_ADDRESS = /^%M(0|[1-9]\d*)$/;
const TIMER_ADDRESS = /^%TM(0|[1-9]\d*)(\.Q)?$/;
const COUNTER_ADDRESS = /^%C(0|[1-9]\d*)(\.[RQ])?$/;

function parseAddress(
  address: string,
  io: ControllerIo,
  path: Path,
  errors: ProgramError[],
): Bit | undefined {
  const bit = matchAddress(address);
  if (!bit) {
    errors.push({
      code: "malformed-address",
      path,
      message: `"${address}" is not an Address`,
    });
    return undefined;
  }
  const count = {
    I: io.inputs,
    Q: io.outputs,
    M: io.memory,
    TM: io.timers,
    "TM.Q": io.timers,
    C: io.counters,
    "C.R": io.counters,
    "C.Q": io.counters,
  }[bit.area];
  if (bit.word !== 0 || bit.index >= count) {
    errors.push({
      code: "unknown-address",
      path,
      message: `The Controller has no Address ${address}`,
    });
    return undefined;
  }
  return { area: bit.area, index: bit.index };
}

function matchAddress(address: string): (Bit & { word: number }) | undefined {
  const memory = MEMORY_ADDRESS.exec(address);
  if (memory) return { area: "M", word: 0, index: Number(memory[1]) };
  const timer = TIMER_ADDRESS.exec(address);
  if (timer) {
    return {
      area: timer[2] ? "TM.Q" : "TM",
      word: 0,
      index: Number(timer[1]),
    };
  }
  const counter = COUNTER_ADDRESS.exec(address);
  if (counter) {
    const suffix = counter[2];
    return {
      area: suffix === ".R" ? "C.R" : suffix === ".Q" ? "C.Q" : "C",
      word: 0,
      index: Number(counter[1]),
    };
  }
  const io = IO_ADDRESS.exec(address);
  if (!io) return undefined;
  return {
    area: io[1] === "I" ? "I" : "Q",
    word: Number(io[2]),
    index: Number(io[3]),
  };
}
