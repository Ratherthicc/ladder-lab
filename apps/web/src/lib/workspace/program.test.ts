import type { Condition, Program } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import {
  addBranch,
  addRung,
  asSeries,
  emptyProgram,
  insertContact,
  removeElement,
  removeRung,
  setCoilAddress,
  setContact,
} from "./program";

const no = (address: string): Condition => ({
  type: "contact",
  address,
  contact: "normally-open",
});

const nc = (address: string): Condition => ({
  type: "contact",
  address,
  contact: "normally-closed",
});

const series = (...conditions: Condition[]): Condition => ({
  type: "series",
  conditions,
});

const parallel = (...conditions: Condition[]): Condition => ({
  type: "parallel",
  conditions,
});

function programOf(...conditions: Condition[][]): Program {
  return {
    rungs: conditions.map((elements, i) => ({
      condition: series(...elements),
      coil: { address: `%Q0.${i}` },
    })),
  };
}

function conditionOf(program: Program, rung = 0) {
  return program.rungs[rung]?.condition;
}

describe("Rungs", () => {
  it("adds a Rung that switches the first output from the first input", () => {
    const program: Program = addRung(emptyProgram());
    expect(program.rungs).toEqual([
      {
        condition: {
          type: "series",
          conditions: [
            { type: "contact", address: "%I0.0", contact: "normally-open" },
          ],
        },
        coil: { address: "%Q0.0" },
      },
    ]);
  });

  it("removes a Rung and keeps the others in order", () => {
    const program = programOf([no("%I0.0")], [no("%I0.1")], [no("%I0.2")]);
    expect(removeRung(program, 1).rungs.map((r) => r.coil.address)).toEqual([
      "%Q0.0",
      "%Q0.2",
    ]);
  });

  it("changes a Coil's Address and keeps its kind", () => {
    const program: Program = {
      rungs: [
        {
          condition: { type: "series", conditions: [] },
          coil: { address: "%M0", kind: "set" },
        },
      ],
    };
    expect(setCoilAddress(program, 0, "%M5").rungs[0]?.coil).toEqual({
      address: "%M5",
      kind: "set",
    });
  });
});

describe("Contacts in series", () => {
  it("inserts a normally open Contact after the chosen one", () => {
    const program = programOf([no("%I0.0"), no("%I0.1")]);
    expect(conditionOf(insertContact(program, 0, [0]))).toEqual(
      series(no("%I0.0"), no("%I0.0"), no("%I0.1")),
    );
  });

  it("inserts the first Contact into an empty Rung", () => {
    const program = programOf([]);
    expect(conditionOf(insertContact(program, 0, []))).toEqual(
      series(no("%I0.0")),
    );
  });

  it("changes a Contact's Address and kind", () => {
    const program = programOf([no("%I0.0"), no("%I0.1")]);
    const changed = setContact(program, 0, [1], {
      address: "%M3",
      contact: "normally-closed",
    });
    expect(conditionOf(changed)).toEqual(series(no("%I0.0"), nc("%M3")));
  });

  it("leaves the Program it was given untouched", () => {
    const program = programOf([no("%I0.0")]);
    const before = structuredClone(program);
    setContact(insertContact(program, 0, [0]), 0, [0], { address: "%M0" });
    expect(program).toEqual(before);
  });
});

describe("parallel branches", () => {
  it("puts a new branch in parallel with the chosen Contact", () => {
    const program = programOf([no("%I0.0"), no("%I0.1")]);
    expect(conditionOf(addBranch(program, 0, [1]))).toEqual(
      series(no("%I0.0"), parallel(series(no("%I0.1")), series(no("%I0.0")))),
    );
  });

  it("adds another branch to a parallel group", () => {
    const program = programOf([
      parallel(series(no("%I0.0")), series(no("%I0.1"))),
    ]);
    expect(conditionOf(addBranch(program, 0, [0]))).toEqual(
      series(
        parallel(series(no("%I0.0")), series(no("%I0.1")), series(no("%I0.0"))),
      ),
    );
  });

  it("edits Contacts inside a branch by their path", () => {
    const program = programOf([
      parallel(series(no("%I0.0")), series(no("%I0.1"))),
    ]);
    const changed = setContact(
      insertContact(program, 0, [0, 1, 0]),
      0,
      [0, 1, 1],
      {
        address: "%Q0.0",
      },
    );
    expect(conditionOf(changed)).toEqual(
      series(parallel(series(no("%I0.0")), series(no("%I0.1"), no("%Q0.0")))),
    );
  });
});

describe("removing Contacts", () => {
  it("removes a Contact from the Rung's series", () => {
    const program = programOf([no("%I0.0"), nc("%I0.1")]);
    expect(conditionOf(removeElement(program, 0, [0]))).toEqual(
      series(nc("%I0.1")),
    );
  });

  it("removes a branch once its last Contact is gone", () => {
    const program = programOf([
      parallel(series(no("%I0.0")), series(no("%I0.1")), series(no("%I0.2"))),
    ]);
    expect(conditionOf(removeElement(program, 0, [0, 1, 0]))).toEqual(
      series(parallel(series(no("%I0.0")), series(no("%I0.2")))),
    );
  });

  it("puts the last branch of a parallel group back in series", () => {
    const program = programOf([
      no("%I0.0"),
      parallel(series(no("%I0.1"), no("%I0.2")), series(no("%I0.3"))),
      no("%I0.4"),
    ]);
    expect(conditionOf(removeElement(program, 0, [1, 1, 0]))).toEqual(
      series(no("%I0.0"), no("%I0.1"), no("%I0.2"), no("%I0.4")),
    );
  });

  it("removes a whole parallel group", () => {
    const program = programOf([
      no("%I0.0"),
      parallel(series(no("%I0.1")), series(no("%I0.2"))),
    ]);
    expect(conditionOf(removeElement(program, 0, [1]))).toEqual(
      series(no("%I0.0")),
    );
  });
});

describe("reading any Rung as a series", () => {
  it("flattens nested series and wraps lone Contacts and parallel groups", () => {
    expect(
      asSeries(parallel(no("%I0.0"), series(series(no("%I0.1")), nc("%M0")))),
    ).toEqual(
      series(parallel(series(no("%I0.0")), series(no("%I0.1"), nc("%M0")))),
    );
  });
});
