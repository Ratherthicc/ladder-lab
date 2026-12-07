import { describe, expect, it } from "vitest";
import {
  fitRoute,
  laneGap,
  looseWirePoints,
  portClearance,
  type Side,
  type WireRoute,
  wirePoints,
  wireRoutes,
} from "./wire-lanes";

const end = (x: number, y: number, side: Side) => ({ x, y, side });

const runX = (route: WireRoute | undefined) =>
  route?.kind === "vertical" ? route.x : undefined;

describe("wireRoutes", () => {
  it("runs a lone Wire halfway between its Ports", () => {
    const routes = wireRoutes([
      { id: "a", from: end(0, 100, "right"), to: end(200, 0, "left") },
    ]);
    expect(routes).toEqual({ a: { kind: "vertical", x: 100 } });
  });

  it("puts the lower of two rising Wires further right so they do not cross", () => {
    const routes = wireRoutes([
      { id: "upper", from: end(0, 100, "right"), to: end(200, 0, "left") },
      { id: "lower", from: end(0, 130, "right"), to: end(200, 30, "left") },
    ]);
    expect(runX(routes.upper)).toBe(100 - laneGap / 2);
    expect(runX(routes.lower)).toBe(100 + laneGap / 2);
  });

  it("puts the upper of two falling Wires further right", () => {
    const routes = wireRoutes([
      { id: "upper", from: end(0, 0, "right"), to: end(200, 100, "left") },
      { id: "lower", from: end(0, 30, "right"), to: end(200, 130, "left") },
    ]);
    expect(runX(routes.upper)).toBe(100 + laneGap / 2);
    expect(runX(routes.lower)).toBe(100 - laneGap / 2);
  });

  it("reads a Wire the same whichever end it was drawn from", () => {
    const routes = wireRoutes([
      { id: "upper", from: end(200, 0, "left"), to: end(0, 100, "right") },
      { id: "lower", from: end(0, 130, "right"), to: end(200, 30, "left") },
    ]);
    expect(runX(routes.upper)).toBe(100 - laneGap / 2);
    expect(runX(routes.lower)).toBe(100 + laneGap / 2);
  });

  it("leaves Wires alone when their vertical runs do not overlap", () => {
    const routes = wireRoutes([
      { id: "a", from: end(0, 0, "right"), to: end(200, 50, "left") },
      { id: "b", from: end(0, 300, "right"), to: end(200, 400, "left") },
    ]);
    expect(runX(routes.a)).toBe(100);
    expect(runX(routes.b)).toBe(100);
  });

  it("gives stacked Ports that both turn at their strip their own lanes, lower one outside", () => {
    const routes = wireRoutes([
      { id: "one", from: end(400, 100, "left"), to: end(300, -200, "right") },
      { id: "two", from: end(400, 136, "left"), to: end(300, -200, "right") },
    ]);
    const one = runX(routes.one) as number;
    const two = runX(routes.two) as number;
    expect(one - two).toBe(laneGap);
    expect(one).toBeLessThanOrEqual(400 - portClearance);
  });
});

describe("wirePoints", () => {
  it("leaves a Port straight out past its strip before turning", () => {
    const from = end(0, 100, "right");
    const to = end(80, 0, "left");
    const points = wirePoints(
      from,
      to,
      wireRoutes([{ id: "a", from, to }]).a as WireRoute,
    );
    expect(points[0]).toEqual({ x: 0, y: 100 });
    expect(points[1]?.y).toBe(100);
    expect(points[1]?.x).toBeGreaterThanOrEqual(portClearance);
  });
});

describe("a Wire still being drawn", () => {
  it("leaves its Port and turns halfway to the pointer", () => {
    expect(looseWirePoints(end(0, 0, "right"), { x: 200, y: 100 })).toEqual([
      { x: 0, y: 0 },
      { x: 120, y: 0 },
      { x: 120, y: 100 },
      { x: 200, y: 100 },
    ]);
  });

  it("turns at the clearance rather than double back over its Component", () => {
    expect(looseWirePoints(end(0, 0, "right"), { x: -60, y: 100 })).toEqual([
      { x: 0, y: 0 },
      { x: portClearance, y: 0 },
      { x: portClearance, y: 100 },
      { x: -60, y: 100 },
    ]);
  });

  it("leaves a top Port upwards", () => {
    expect(looseWirePoints(end(0, 0, "top"), { x: 50, y: -200 })).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: -120 },
      { x: 50, y: -120 },
      { x: 50, y: -200 },
    ]);
  });
});

describe("a Wire routed by hand", () => {
  it("keeps its run where it was dragged and leaves the lanes to the others", () => {
    const routes = wireRoutes([
      {
        id: "moved",
        from: end(0, 100, "right"),
        to: end(200, 0, "left"),
        pinned: { kind: "vertical", x: 150 },
      },
      { id: "auto", from: end(0, 130, "right"), to: end(200, 30, "left") },
    ]);
    expect(routes).toEqual({
      moved: { kind: "vertical", x: 150 },
      auto: { kind: "vertical", x: 100 },
    });
  });

  it("keeps a dragged run clear of the Ports' strips", () => {
    expect(
      fitRoute(end(0, 100, "right"), end(200, 0, "left"), {
        kind: "vertical",
        x: 500,
      }),
    ).toEqual({ kind: "vertical", x: 200 - portClearance });
  });
});
