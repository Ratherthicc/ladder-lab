import { describe, expect, it } from "vitest";
import {
  connect,
  emptyWorkspace,
  placeComponent,
} from "@/lib/workspace/document";
import { describeDeletion } from "./undo-notice";

const at = { x: 0, y: 0 };
const supplyAndLamp = placeComponent(
  placeComponent(emptyWorkspace(), "power-supply-24v", at).workspace,
  "lamp",
  at,
).workspace;

function wiredTwice() {
  const once = connect(
    supplyAndLamp,
    { component: "PS1", port: "+24V" },
    { component: "H1", port: "X1" },
  );
  if (!once.ok) throw new Error(once.reason);
  const twice = connect(
    once.workspace,
    { component: "PS1", port: "0V" },
    { component: "H1", port: "X2" },
  );
  if (!twice.ok) throw new Error(twice.reason);
  return twice.workspace;
}

describe("describing a deletion", () => {
  it("names one Component and counts the Wires that went with it", () => {
    expect(describeDeletion(wiredTwice(), new Set(["H1"]))).toEqual({
      title: "Lamp H1 deleted",
      detail: "2 Wires went with it",
    });
  });

  it("says so when no Wires were connected", () => {
    expect(describeDeletion(supplyAndLamp, new Set(["H1"])).detail).toBe(
      "No Wires were connected",
    );
  });

  it("counts several Components and each Wire once", () => {
    expect(describeDeletion(wiredTwice(), new Set(["PS1", "H1"]))).toEqual({
      title: "2 Components deleted",
      detail: "2 Wires went with them",
    });
  });
});
