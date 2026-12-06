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
  /** Notes that point at no Rung. */
  general: DownloadNote[];
}

function rungOf(path: Path): number | undefined {
  const [area, index] = path;
  return area === "rungs" && typeof index === "number" ? index : undefined;
}

/** Sorts a Download's errors, or its warnings when it succeeded, by the Rung each points at. */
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
  const byRung = new Map<number, DownloadNote[]>();
  const general: DownloadNote[] = [];
  for (const note of notes) {
    const rung = rungOf(note.path);
    if (rung === undefined) general.push(note);
    else byRung.set(rung, [...(byRung.get(rung) ?? []), note]);
  }
  return { byRung, general };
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
