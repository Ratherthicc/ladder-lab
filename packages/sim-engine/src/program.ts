import { z } from "zod";

export type ContactKind = "normally-open" | "normally-closed";

/** The conditions of a Rung: Contacts combined in series (AND) and in parallel (OR). */
export type Condition =
  | { type: "contact"; address: string; contact: ContactKind }
  | { type: "series"; conditions: Condition[] }
  | { type: "parallel"; conditions: Condition[] };

export interface Coil {
  address: string;
}

export interface Rung {
  condition: Condition;
  coil: Coil;
}

export interface Program {
  rungs: Rung[];
}

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("contact"),
      address: z.string(),
      contact: z.enum(["normally-open", "normally-closed"]),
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
  rungs: z.array(
    z.object({
      condition: conditionSchema,
      coil: z.object({ address: z.string() }),
    }),
  ),
});

export type ProgramErrorCode =
  | "invalid-program"
  | "malformed-address"
  | "unknown-address"
  | "coil-writes-input";

/** One problem in a Program; `path` points into the Program. */
export interface ProgramError {
  code: ProgramErrorCode;
  path: (string | number)[];
  message: string;
}

/** The input and output bits a Controller has, which its Program's Addresses must name. */
export interface ControllerIo {
  inputs: number;
  outputs: number;
}

/** A Controller's input and output bits during one Scan. */
export interface ScanImage {
  readonly inputs: readonly boolean[];
  outputs: boolean[];
}

/** Runs every Rung once against the image, in order. */
export type CompiledProgram = (image: ScanImage) => void;

export type CompileResult =
  | { ok: true; run: CompiledProgram }
  | { ok: false; errors: ProgramError[] };

type Path = (string | number)[];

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
  const read = (address: string, path: Path) => {
    const bit = resolveAddress(address, io, path, errors);
    if (!bit) return () => false;
    const { area, index } = bit;
    return (image: ScanImage) =>
      (area === "I" ? image.inputs : image.outputs)[index] ?? false;
  };

  const compileCondition = (
    condition: Condition,
    path: Path,
  ): ((image: ScanImage) => boolean) => {
    switch (condition.type) {
      case "contact": {
        const bit = read(condition.address, [...path, "address"]);
        return condition.contact === "normally-open"
          ? bit
          : (image) => !bit(image);
      }
      case "series": {
        const parts = condition.conditions.map((c, i) =>
          compileCondition(c, [...path, "conditions", i]),
        );
        return (image) => parts.every((part) => part(image));
      }
      case "parallel": {
        const parts = condition.conditions.map((c, i) =>
          compileCondition(c, [...path, "conditions", i]),
        );
        return (image) => parts.some((part) => part(image));
      }
    }
  };

  const rungs = parsed.data.rungs.map((rung, i) => {
    const condition = compileCondition(rung.condition, [
      "rungs",
      i,
      "condition",
    ]);
    const coilPath = ["rungs", i, "coil", "address"];
    const coil = resolveAddress(rung.coil.address, io, coilPath, errors);
    if (coil?.area === "I") {
      errors.push({
        code: "coil-writes-input",
        path: coilPath,
        message: `A Coil cannot write to the input ${rung.coil.address}`,
      });
    }
    return (image: ScanImage) => {
      const result = condition(image);
      if (coil?.area === "Q") image.outputs[coil.index] = result;
    };
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    run: (image) => {
      for (const rung of rungs) rung(image);
    },
  };
}

const ADDRESS = /^%([IQ])(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function resolveAddress(
  address: string,
  io: ControllerIo,
  path: Path,
  errors: ProgramError[],
): { area: "I" | "Q"; index: number } | undefined {
  const match = ADDRESS.exec(address);
  if (!match) {
    errors.push({
      code: "malformed-address",
      path,
      message: `"${address}" is not an Address`,
    });
    return undefined;
  }
  const area = match[1] === "I" ? "I" : "Q";
  const word = Number(match[2]);
  const index = Number(match[3]);
  const count = area === "I" ? io.inputs : io.outputs;
  if (word !== 0 || index >= count) {
    errors.push({
      code: "unknown-address",
      path,
      message: `The Controller has no Address ${address}`,
    });
    return undefined;
  }
  return { area, index };
}
