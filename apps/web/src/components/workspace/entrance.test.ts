import type { ComponentModelId } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import {
  connect,
  deleteComponent,
  disconnect,
  emptyWorkspace,
  placeComponent,
} from "@/lib/workspace/document";
import {
  added,
  entranceDelays,
  entranceDurationMs,
  entranceEndMs,
  entranceSpreadMs,
  entranceStartMs,
  wireEntrance,
  wireLagMs,
} from "./entrance";

const box = (id: string, x: number, y: number) => ({
  id,
  position: { x, y },
  width: 20,
  height: 20,
});

describe("wireEntrance", () => {
  it("draws from the end that appears first", () => {
    const wire = wireEntrance(600, 300);
    expect(wire.reverse).toBe(true);
    expect(wire.delay).toBe(300 + wireLagMs);
  });

  it("reaches the far end no sooner than the farthest Component finishes", () => {
    const first = entranceStartMs;
    const last = entranceStartMs + entranceSpreadMs;
    const wire = wireEntrance(first, last);
    expect(wire.delay + wire.duration).toBeGreaterThanOrEqual(
      last + entranceDurationMs,
    );
  });

  it("draws forward when its from end appears first or with the other", () => {
    expect(wireEntrance(300, 600).reverse).toBe(false);
    expect(wireEntrance(300, 300).reverse).toBe(false);
  });
});

describe("entranceDelays", () => {
  it("starts the Component nearest the centre first and the farthest last", () => {
    const delays = entranceDelays(
      [box("far", 390, -10), box("near", -10, -10), box("mid", 190, -10)],
      { x: 0, y: 0 },
    );
    expect(delays.get("near")).toBe(entranceStartMs);
    expect(delays.get("mid")).toBe(entranceStartMs + entranceSpreadMs / 2);
    expect(delays.get("far")).toBe(entranceStartMs + entranceSpreadMs);
  });

  it("measures from each Component's middle, in every direction alike", () => {
    const delays = entranceDelays(
      [box("left", -110, -10), box("below", -10, 90), box("corner", 290, -10)],
      { x: 0, y: 0 },
    );
    expect(delays.get("left")).toBe(delays.get("below"));
  });

  it("starts a lone Component right after the edge widgets", () => {
    const delays = entranceDelays([box("only", 500, 500)], { x: 0, y: 0 });
    expect(delays.get("only")).toBe(entranceStartMs);
  });

  it("ends once the last Component and any Wire drawn from it have played", () => {
    const delays = entranceDelays([box("a", 0, 0), box("b", 100, 0)], {
      x: 0,
      y: 0,
    });
    const last = entranceStartMs + entranceSpreadMs;
    const wire = wireEntrance(last, last);
    expect(entranceEndMs(delays)).toBe(
      Math.max(last + entranceDurationMs, wire.delay + wire.duration),
    );
  });
});

describe("added", () => {
  const supplyAndLamp = [
    "power-supply-24v",
    "lamp",
  ] as const satisfies ComponentModelId[];
  const both = supplyAndLamp.reduce(
    (workspace, model) =>
      placeComponent(workspace, model, { x: 0, y: 0 }).workspace,
    emptyWorkspace(),
  );
  const result = connect(
    both,
    { component: "PS1", port: "+24V" },
    { component: "H1", port: "X1" },
  );
  if (!result.ok) throw new Error(result.reason);
  const wired = result.workspace;

  it("brings back a restored Component and its Wires at once", () => {
    const back = added(deleteComponent(wired, "H1"), wired);
    expect([...back.components]).toEqual([["H1", 0]]);
    expect([...back.wires]).toEqual(["W1"]);
  });

  it("draws a restored Wire between Components that stayed", () => {
    const back = added(disconnect(wired, "W1"), wired);
    expect(back.components.size).toBe(0);
    expect([...back.wires]).toEqual(["W1"]);
  });

  it("brings back nothing when a step only removes", () => {
    const back = added(wired, both);
    expect(back.components.size + back.wires.size).toBe(0);
  });
});
