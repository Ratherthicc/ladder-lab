import type { DownloadError, Program } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { isChanged, notesOf, pointsAt } from "./download";

const lampProgram: Program = {
  rungs: [
    {
      condition: {
        type: "series",
        conditions: [
          { type: "contact", address: "%I0.0", contact: "normally-open" },
        ],
      },
      coil: { address: "%Q0.0" },
    },
  ],
};

describe("the Changed, not Downloaded badge", () => {
  it("shows while the edited Program differs from the one last Downloaded", () => {
    const edited: Program = {
      rungs: lampProgram.rungs.map((r) => ({
        ...r,
        coil: { address: "%Q0.1" },
      })),
    };
    expect(isChanged(edited, lampProgram)).toBe(true);
  });

  it("goes once the same Program is Downloaded", () => {
    expect(isChanged(structuredClone(lampProgram), lampProgram)).toBe(false);
  });

  it("shows for a Program that was never Downloaded", () => {
    expect(isChanged(lampProgram, undefined)).toBe(true);
  });

  it("doesn't show for a Controller with no Program and nothing Downloaded", () => {
    expect(isChanged(undefined, undefined)).toBe(false);
  });
});

describe("Download notes", () => {
  const error = (path: DownloadError["path"], message: string) => ({
    code: "unknown-address" as const,
    path,
    message,
  });

  it("puts each error next to the Rung its path points at", () => {
    const notes = notesOf({
      ok: false,
      errors: [
        error(["rungs", 1, "coil", "address"], "No %Q0.9"),
        error(
          ["rungs", 0, "condition", "conditions", 0, "address"],
          "No %I0.9",
        ),
        error(
          ["rungs", 1, "condition", "conditions", 2, "address"],
          "No %M999",
        ),
      ],
    });
    expect(notes.byRung.get(0)?.map((n) => n.message)).toEqual(["No %I0.9"]);
    expect(notes.byRung.get(1)?.map((n) => n.message)).toEqual([
      "No %Q0.9",
      "No %M999",
    ]);
    expect(notes.general).toEqual([]);
  });

  it("puts errors in a Timer or Counter declaration next to that declaration", () => {
    const notes = notesOf({
      ok: false,
      errors: [
        error(["timers", 1, "address"], "No %TM99"),
        error(["counters", 0, "presetCount"], "Too small"),
      ],
    });
    expect(notes.byTimer.get(1)?.map((n) => n.message)).toEqual(["No %TM99"]);
    expect(notes.byCounter.get(0)?.map((n) => n.message)).toEqual([
      "Too small",
    ]);
    expect(notes.general).toEqual([]);
    expect(notes.byRung.size).toBe(0);
  });

  it("keeps errors that point at no Rung for the whole Program", () => {
    const notes = notesOf({
      ok: false,
      errors: [error([], "Not a Controller")],
    });
    expect(notes.general.map((n) => n.message)).toEqual(["Not a Controller"]);
  });

  it("shows warnings as notes that don't block", () => {
    const notes = notesOf({
      ok: true,
      warnings: [
        {
          code: "double-coil",
          path: ["rungs", 1, "coil", "address"],
          rungs: [0, 1],
          message: "Rungs 1 and 2 both write %Q0.0, so Rung 2 wins",
        },
      ],
    });
    expect(notes.byRung.get(1)).toEqual([
      {
        tone: "warning",
        path: ["rungs", 1, "coil", "address"],
        message: "Rungs 1 and 2 both write %Q0.0, so Rung 2 wins",
      },
    ]);
  });
});

describe("pointing at an element", () => {
  const path = [
    "rungs",
    2,
    "condition",
    "conditions",
    1,
    "conditions",
    0,
    "conditions",
    3,
    "address",
  ];

  it("finds the Contact a path points at inside branches", () => {
    expect(pointsAt(path, 2, [1, 0, 3])).toBe(true);
  });

  it("doesn't match another Contact or another Rung", () => {
    expect(pointsAt(path, 2, [1, 0, 2])).toBe(false);
    expect(pointsAt(path, 1, [1, 0, 3])).toBe(false);
  });

  it("finds the Coil with the path `coil`", () => {
    expect(pointsAt(["rungs", 0, "coil", "address"], 0, "coil")).toBe(true);
    expect(pointsAt(["rungs", 0, "coil", "address"], 0, [0])).toBe(false);
  });
});
