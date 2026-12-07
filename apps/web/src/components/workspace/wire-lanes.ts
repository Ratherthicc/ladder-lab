/**
 * Routes Wires as right-angled runs that leave each Port straight out of its socket strip, and spreads
 * Wires whose vertical runs would lie on top of each other into side-by-side lanes.
 * Kept free of React Flow so a test can check it on plain coordinates.
 */
import type { WireRoute } from "@ladderlab/sim-engine";

export type { WireRoute };

interface Point {
  x: number;
  y: number;
}

export type Side = "top" | "right" | "bottom" | "left";

/** Where a Wire meets its Port, and which way the Port faces. */
export interface WireEnd extends Point {
  side: Side;
}

/** `pinned` is the route a Learner dragged the Wire to, which lanes never move. */
export interface WireRun {
  id: string;
  from: WireEnd;
  to: WireEnd;
  pinned?: WireRoute;
}

/** Centre-to-centre distance between neighbouring lanes, a little more than a Wire's width. */
export const laneGap = 16;

/** How far a Wire runs straight out of its Port before it may turn, enough to clear the socket strip and the bend. */
export const portClearance = 40;

const facing: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** Half the Port handle's 30px width in workspace-editor.css: React Flow ends a Wire on the handle's edge, not its centre. */
export const portRadius = 15;

/** The centre of the Port whose handle edge React Flow reports. */
export function portCentre(edge: WireEnd): WireEnd {
  const d = facing[edge.side];
  return {
    ...edge,
    x: edge.x - d.x * portRadius,
    y: edge.y - d.y * portRadius,
  };
}

/** The point `portClearance` straight out of a Port. */
export function clearOf(end: WireEnd): Point {
  const d = facing[end.side];
  return { x: end.x + d.x * portClearance, y: end.y + d.y * portClearance };
}

/** The range a vertical run's `x` may take so the Wire never doubles back over a Port's strip. */
function verticalLimits(from: WireEnd, to: WireEnd) {
  let lo = Number.NEGATIVE_INFINITY;
  let hi = Number.POSITIVE_INFINITY;
  for (const end of [from, to]) {
    const clear = clearOf(end).x;
    if (end.side === "left") hi = Math.min(hi, clear);
    if (end.side === "right") lo = Math.max(lo, clear);
  }
  return { lo, hi };
}

/** The route a Wire takes on its own: a vertical run halfway between its ends where that fits, else a horizontal one. */
export function wireRoute(from: WireEnd, to: WireEnd): WireRoute {
  const a = clearOf(from);
  const b = clearOf(to);
  const { lo, hi } = verticalLimits(from, to);
  if (lo <= hi) {
    return { kind: "vertical", x: Math.min(hi, Math.max(lo, (a.x + b.x) / 2)) };
  }
  return { kind: "horizontal", y: (a.y + b.y) / 2 };
}

/** `route` moved to where it fits between these ends, or nothing when a vertical run cannot clear both Ports' strips. */
export function fitRoute(
  from: WireEnd,
  to: WireEnd,
  route: WireRoute,
): WireRoute | undefined {
  if (route.kind === "horizontal") return route;
  const { lo, hi } = verticalLimits(from, to);
  if (lo > hi) return undefined;
  return { kind: "vertical", x: Math.min(hi, Math.max(lo, route.x)) };
}

/** Every corner a Wire passes through, from its first Port to its second. */
export function wirePoints(
  from: WireEnd,
  to: WireEnd,
  route: WireRoute,
): Point[] {
  const a = clearOf(from);
  const b = clearOf(to);
  const middle =
    route.kind === "vertical"
      ? [
          { x: route.x, y: a.y },
          { x: route.x, y: b.y },
        ]
      : [
          { x: a.x, y: route.y },
          { x: b.x, y: route.y },
        ];
  return cornersOf([from, a, ...middle, b, to]);
}

/**
 * The corners of a Wire still being drawn from `from` to the free point `to`. It leaves its Port
 * the way a placed Wire does and turns halfway, never doubling back over its own Component.
 */
export function looseWirePoints(from: WireEnd, to: Point): Point[] {
  const a = clearOf(from);
  const d = facing[from.side];
  if (d.x !== 0) {
    const x = d.x * Math.max(d.x * a.x, (d.x * (a.x + to.x)) / 2);
    return cornersOf([from, a, { x, y: a.y }, { x, y: to.y }, to]);
  }
  const y = d.y * Math.max(d.y * a.y, (d.y * (a.y + to.y)) / 2);
  return cornersOf([from, a, { x: a.x, y }, { x: to.x, y }, to]);
}

/** Drops repeated points and the middle of any three in a line, leaving only real corners. */
function cornersOf(points: readonly Point[]): Point[] {
  const corners: Point[] = [];
  for (const { x, y } of points) {
    const last = corners.at(-1);
    if (last && last.x === x && last.y === y) continue;
    const before = corners.at(-2);
    if (
      last &&
      before &&
      ((before.x === last.x && last.x === x) ||
        (before.y === last.y && last.y === y))
    ) {
      corners.pop();
    }
    corners.push({ x, y });
  }
  return corners;
}

/** An SVG path through `points` with each corner rounded, never by more than half its shorter side. */
export function roundedPath(points: readonly Point[], radius: number): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let d = `M ${first.x} ${first.y}`;
  rest.forEach((p, i) => {
    const prev = points[i] as Point;
    const next = rest[i + 1];
    if (!next) {
      d += ` L ${p.x} ${p.y}`;
      return;
    }
    const r = Math.min(
      radius,
      Math.hypot(p.x - prev.x, p.y - prev.y) / 2,
      Math.hypot(next.x - p.x, next.y - p.y) / 2,
    );
    const towards = (q: Point) => {
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      return {
        x: p.x + ((q.x - p.x) / length) * r,
        y: p.y + ((q.y - p.y) / length) * r,
      };
    };
    const enter = towards(prev);
    const leave = towards(next);
    d += ` L ${enter.x} ${enter.y} Q ${p.x} ${p.y} ${leave.x} ${leave.y}`;
  });
  return d;
}

/** Each Wire's route, with vertical runs that would lie on top of each other moved into lanes. */
export function wireRoutes(
  runs: readonly WireRun[],
  gap: number = laneGap,
): Record<string, WireRoute> {
  const routes: Record<string, WireRoute> = {};
  const spans: {
    id: string;
    centre: number;
    top: number;
    bottom: number;
    order: [number, number];
    lo: number;
    hi: number;
  }[] = [];
  for (const run of runs) {
    const pinned = run.pinned && fitRoute(run.from, run.to, run.pinned);
    const route = pinned ?? wireRoute(run.from, run.to);
    routes[run.id] = route;
    if (pinned || route.kind !== "vertical") continue;
    const a = clearOf(run.from);
    const b = clearOf(run.to);
    const [start, end] = a.x <= b.x ? [a, b] : [b, a];
    spans.push({
      id: run.id,
      centre: route.x,
      top: Math.min(a.y, b.y),
      bottom: Math.max(a.y, b.y),
      order: end.y < start.y ? [start.y, end.y] : [-start.y, -end.y],
      ...verticalLimits(run.from, run.to),
    });
  }

  const group = spans.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (group[r] !== r) r = group[r] as number;
    return r;
  };
  spans.forEach((a, i) => {
    spans.forEach((b, j) => {
      if (
        j > i &&
        Math.abs(a.centre - b.centre) < gap &&
        a.top <= b.bottom &&
        b.top <= a.bottom
      ) {
        group[root(j)] = root(i);
      }
    });
  });

  const clusters = new Map<number, typeof spans>();
  spans.forEach((span, i) => {
    const key = root(i);
    clusters.set(key, [...(clusters.get(key) ?? []), span]);
  });

  for (const cluster of clusters.values()) {
    if (cluster.length < 2) continue;
    cluster.sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1]);
    const xs = cluster.map(
      (span, i) => span.centre + (i - (cluster.length - 1) / 2) * gap,
    );
    const least = Math.max(
      ...cluster.map((span, i) => span.lo - (xs[i] as number)),
    );
    const most = Math.min(
      ...cluster.map((span, i) => span.hi - (xs[i] as number)),
    );
    const shift = least <= most ? Math.min(most, Math.max(least, 0)) : 0;
    cluster.forEach((span, i) => {
      routes[span.id] = { kind: "vertical", x: (xs[i] as number) + shift };
    });
  }
  return routes;
}

/** The length of the straight runs between `points`; never shorter than their rounded path. */
export function runLength(points: readonly Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}
