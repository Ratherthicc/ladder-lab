/** What the Program editor shows about Downloads: whether the edited Program still needs one, and where its notes go. */
import type { DownloadResult, Program } from "@ladderlab/sim-engine";
import type { ElementPath } from "./program";

type Path = readonly (string | number)[];

/** Whether the edited Program differs from the one the Controller runs. */
export function isChanged(
  edited: Program | undefined,
  downloaded: Program | undefined,
): boolean {
  if (edited === undefined) return false;
  return JSON.stringify(edited) !== JSON.stringify(downloaded);
}

export interface DownloadNote {
  tone: "error" | "warning";
  path: Path;
  message: string;
}

export interface DownloadNotes {
  byRung: ReadonlyMap<number, DownloadNote[]>;
  byTimer: ReadonlyMap<number, DownloadNote[]>;
  byCounter: ReadonlyMap<number, DownloadNote[]>;
  /** Notes that point at no Rung, Timer or Counter. */
  general: DownloadNote[];
}

const placed = {
  rungs: "byRung",
  timers: "byTimer",
  counters: "byCounter",
} as const;

/** Sorts a Download's errors, or its warnings when it succeeded, by the Rung, Timer or Counter each points at. */
export function notesOf(result: DownloadResult): DownloadNotes {
  const notes: DownloadNote[] = result.ok
    ? result.warnings.map(({ path, message }) => ({
        tone: "warning",
        path,
        message,
      }))
    : result.errors.map(({ path, message }) => ({
        tone: "error",
        path,
        message,
      }));
  const sorted = {
    byRung: new Map<number, DownloadNote[]>(),
    byTimer: new Map<number, DownloadNote[]>(),
    byCounter: new Map<number, DownloadNote[]>(),
    general: [] as DownloadNote[],
  };
  for (const note of notes) {
    const [area, index] = note.path;
    const key = Object.hasOwn(placed, area as string)
      ? placed[area as keyof typeof placed]
      : undefined;
    if (key === undefined || typeof index !== "number") {
      sorted.general.push(note);
      continue;
    }
    const map = sorted[key];
    map.set(index, [...(map.get(index) ?? []), note]);
  }
  return sorted;
}

/** Whether a note's path points at the Coil, or at the element at `element`, of the given Rung. */
export function pointsAt(
  path: Path,
  rung: number,
  element: ElementPath | "coil",
): boolean {
  const prefix: Path =
    element === "coil"
      ? ["rungs", rung, "coil"]
      : [
          "rungs",
          rung,
          "condition",
          ...element.flatMap((index) => ["conditions", index]),
        ];
  return prefix.every((key, i) => path[i] === key);
}
