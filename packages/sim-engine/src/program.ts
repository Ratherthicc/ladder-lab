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

export interface Program {
  symbols?: SymbolicName[];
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
  | "unknown-symbol";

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

/** The input, output and memory bits a Controller has, which its Program's Addresses must name. */
export interface ControllerIo {
  inputs: number;
  outputs: number;
  memory: number;
}

/** A Controller's input, output and memory bits during one Scan. */
export interface ScanImage {
  readonly inputs: readonly boolean[];
  outputs: boolean[];
  memory: boolean[];
}

/** Runs every Rung once against the image, in order; it keeps rising-edge Contacts' previous values between calls. */
export type CompiledProgram = (image: ScanImage) => void;

export type CompileResult =
  | { ok: true; run: CompiledProgram; warnings: ProgramWarning[] }
  | { ok: false; errors: ProgramError[] };

type Path = (string | number)[];

type Area = "I" | "Q" | "M";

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

  const resolve = (address: string, path: Path): Bit | undefined => {
    if (!SYMBOLIC_NAME.test(address)) {
      return parseAddress(address, io, path, errors);
    }
    if (!symbols.has(address)) {
      errors.push({
        code: "unknown-symbol",
        path,
        message: `No symbolic name ${address}`,
      });
    }
    return symbols.get(address);
  };

  const read = (address: string, path: Path) => {
    const bit = resolve(address, path);
    if (!bit) return () => false;
    const { area, index } = bit;
    return (image: ScanImage) => readBits(image, area)[index] ?? false;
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
    const { kind } = rung.coil;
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
    run: (image) => {
      for (const rung of rungs) rung(image);
    },
  };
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
        const rising = current && !previous;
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

function readBits(image: ScanImage, area: Area): readonly boolean[] {
  return area === "I" ? image.inputs : writableBits(image, area);
}

function writableBits(image: ScanImage, area: "Q" | "M"): boolean[] {
  return area === "Q" ? image.outputs : image.memory;
}

function formatAddress({ area, index }: Bit): string {
  return area === "M" ? `%M${index}` : `%${area}0.${index}`;
}

const IO_ADDRESS = /^%([IQ])(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const MEMORY_ADDRESS = /^%M(0|[1-9]\d*)$/;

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
  const count = { I: io.inputs, Q: io.outputs, M: io.memory }[bit.area];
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
  const io = IO_ADDRESS.exec(address);
  if (!io) return undefined;
  return {
    area: io[1] === "I" ? "I" : "Q",
    word: Number(io[2]),
    index: Number(io[3]),
  };
}
