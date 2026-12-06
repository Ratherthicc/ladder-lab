/**
 * Editing operations on a Controller's Program. Each returns a new Program and leaves its input
 * untouched, so an edit can go through the Workspace document like any other change.
 *
 * The editor sees each Rung's condition as a series of Contacts and parallel branches, each branch
 * again a series. An element is found by its path: its index in the Rung's series, then for each
 * branch it sits in, the branch's index and its index in that branch.
 */
import type {
  CoilKind,
  Condition,
  ContactKind,
  CounterDeclaration,
  Program,
  Rung,
  TimerDeclaration,
} from "@ladderlab/sim-engine";

export type Contact = Extract<Condition, { type: "contact" }>;

export interface Series {
  type: "series";
  conditions: Element[];
}

export interface Parallel {
  type: "parallel";
  conditions: Series[];
}

export type Element = Contact | Parallel;

export type ElementPath = readonly number[];

export function emptyProgram(): Program {
  return { rungs: [] };
}

function newContact(): Contact {
  return { type: "contact", address: "%I0.0", contact: "normally-open" };
}

function newRung(): Rung {
  return {
    condition: { type: "series", conditions: [newContact()] },
    coil: { address: "%Q0.0" },
  };
}

/** Any condition as the series the editor works on; AND and OR group freely, so the logic stays the same. */
export function asSeries(condition: Condition): Series {
  switch (condition.type) {
    case "contact":
      return { type: "series", conditions: [condition] };
    case "parallel":
      return { type: "series", conditions: [asParallel(condition)] };
    case "series":
      return {
        type: "series",
        conditions: condition.conditions.flatMap((c): Element[] => {
          if (c.type === "contact") return [c];
          if (c.type === "parallel") return [asParallel(c)];
          return asSeries(c).conditions;
        }),
      };
  }
}

function asParallel(condition: { conditions: Condition[] }): Parallel {
  return { type: "parallel", conditions: condition.conditions.map(asSeries) };
}

export function addRung(program: Program): Program {
  return { ...program, rungs: [...program.rungs, newRung()] };
}

export function removeRung(program: Program, rung: number): Program {
  return { ...program, rungs: program.rungs.filter((_, i) => i !== rung) };
}

function updateRung(
  program: Program,
  index: number,
  change: (rung: Rung) => Rung,
): Program {
  return {
    ...program,
    rungs: program.rungs.map((rung, i) => (i === index ? change(rung) : rung)),
  };
}

/** Changes a Coil's Address or kind; a kind of `undefined` makes it a plain Coil. */
export function setCoil(
  program: Program,
  rung: number,
  change: { address?: string; kind?: CoilKind | undefined },
): Program {
  return updateRung(program, rung, (r) => {
    const { kind, ...coil } = { ...r.coil, ...change };
    return { ...r, coil: kind === undefined ? coil : { ...coil, kind } };
  });
}

/** Changes the series a path of branch steps leads to; a path that leads nowhere changes nothing. */
function updateSeries(
  series: Series,
  path: ElementPath,
  change: (series: Series) => Series,
): Series {
  const [index, branch, ...rest] = path;
  if (index === undefined || branch === undefined) return change(series);
  return {
    ...series,
    conditions: series.conditions.map((element, i) =>
      i === index && element.type === "parallel"
        ? {
            ...element,
            conditions: element.conditions.map((s, b) =>
              b === branch ? updateSeries(s, rest, change) : s,
            ),
          }
        : element,
    ),
  };
}

function updateCondition(
  program: Program,
  rung: number,
  seriesPath: ElementPath,
  change: (series: Series) => Series,
): Program {
  return updateRung(program, rung, (r) => ({
    ...r,
    condition: updateSeries(asSeries(r.condition), seriesPath, change),
  }));
}

/** Inserts a new Contact after the element at `path`, or at the start of an empty Rung for `[]`. */
export function insertContact(
  program: Program,
  rung: number,
  path: ElementPath,
): Program {
  const at = path.at(-1);
  return updateCondition(program, rung, path.slice(0, -1), (series) => ({
    ...series,
    conditions: series.conditions.toSpliced(
      at === undefined ? 0 : at + 1,
      0,
      newContact(),
    ),
  }));
}

export function setContact(
  program: Program,
  rung: number,
  path: ElementPath,
  change: { address?: string; contact?: ContactKind },
): Program {
  const at = path.at(-1);
  return updateCondition(program, rung, path.slice(0, -1), (series) => ({
    ...series,
    conditions: series.conditions.map((element, i) =>
      i === at && element.type === "contact"
        ? { ...element, ...change }
        : element,
    ),
  }));
}

/** Puts a new branch in parallel with the element at `path`, or adds one to the parallel group there. */
export function addBranch(
  program: Program,
  rung: number,
  path: ElementPath,
): Program {
  const at = path.at(-1);
  const branch: Series = { type: "series", conditions: [newContact()] };
  return updateCondition(program, rung, path.slice(0, -1), (series) => ({
    ...series,
    conditions: series.conditions.map((element, i): Element => {
      if (i !== at) return element;
      if (element.type === "parallel") {
        return { ...element, conditions: [...element.conditions, branch] };
      }
      return {
        type: "parallel",
        conditions: [{ type: "series", conditions: [element] }, branch],
      };
    }),
  }));
}

/** Removes the element at `path`; a branch left empty goes, and a group left with one branch joins the series. */
export function removeElement(
  program: Program,
  rung: number,
  path: ElementPath,
): Program {
  const at = path.at(-1);
  const removed = updateCondition(
    program,
    rung,
    path.slice(0, -1),
    (series) => ({
      ...series,
      conditions: series.conditions.filter((_, i) => i !== at),
    }),
  );
  return updateRung(removed, rung, (r) => ({
    ...r,
    condition: tidy(asSeries(r.condition)),
  }));
}

function tidy(series: Series): Series {
  return {
    ...series,
    conditions: series.conditions.flatMap((element): Element[] => {
      if (element.type === "contact") return [element];
      const branches = element.conditions
        .map(tidy)
        .filter((branch) => branch.conditions.length > 0);
      const [only] = branches;
      if (branches.length === 1 && only) return only.conditions;
      return branches.length === 0
        ? []
        : [{ ...element, conditions: branches }];
    }),
  };
}

function lowestFreeAddress(
  declarations: readonly { address: string }[],
  prefix: string,
): string {
  const used = new Set(declarations.map((d) => d.address));
  let index = 0;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}

export function addTimer(program: Program): Program {
  const timers = program.timers ?? [];
  return {
    ...program,
    timers: [
      ...timers,
      {
        address: lowestFreeAddress(timers, "%TM"),
        type: "on-delay",
        presetMs: 1000,
      },
    ],
  };
}

export function setTimer(
  program: Program,
  timer: number,
  change: Partial<TimerDeclaration>,
): Program {
  return {
    ...program,
    timers: program.timers?.map((t, i) =>
      i === timer ? { ...t, ...change } : t,
    ),
  };
}

/** Removes only the declaration: Rungs still using the Timer get a Download error there. */
export function removeTimer(program: Program, timer: number): Program {
  return {
    ...program,
    timers: program.timers?.filter((_, i) => i !== timer),
  };
}

export function addCounter(program: Program): Program {
  const counters = program.counters ?? [];
  return {
    ...program,
    counters: [
      ...counters,
      { address: lowestFreeAddress(counters, "%C"), presetCount: 3 },
    ],
  };
}

export function setCounter(
  program: Program,
  counter: number,
  change: Partial<CounterDeclaration>,
): Program {
  return {
    ...program,
    counters: program.counters?.map((c, i) =>
      i === counter ? { ...c, ...change } : c,
    ),
  };
}

/** Removes only the declaration: Rungs still using the Counter get a Download error there. */
export function removeCounter(program: Program, counter: number): Program {
  return {
    ...program,
    counters: program.counters?.filter((_, i) => i !== counter),
  };
}
