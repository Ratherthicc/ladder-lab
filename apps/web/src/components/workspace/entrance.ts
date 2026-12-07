import type { Workspace } from "@ladderlab/sim-engine";

/** Waits for the edge widgets to rise in before the first Component appears. */
export const entranceStartMs = 260;
/** How long after the first Component the farthest one starts. */
export const entranceSpreadMs = 520;
/** Matches the `component-enter` animation. */
export const entranceDurationMs = 380;

type Box = {
  id: string;
  position: { x: number; y: number };
  width: number;
  height: number;
};

/**
 * When each Component starts its entrance: those nearest the centre first, then outward
 * in rings, so the Workspace spreads out from the middle of the screen.
 */
export function entranceDelays(
  boxes: readonly Box[],
  centre: { x: number; y: number },
): ReadonlyMap<string, number> {
  const distances = boxes.map((box) => ({
    id: box.id,
    distance: Math.hypot(
      box.position.x + box.width / 2 - centre.x,
      box.position.y + box.height / 2 - centre.y,
    ),
  }));
  const nearest = Math.min(...distances.map((d) => d.distance));
  const farthest = Math.max(...distances.map((d) => d.distance));
  const range = farthest - nearest;
  return new Map(
    distances.map(({ id, distance }) => [
      id,
      Math.round(
        entranceStartMs +
          (range > 0 ? ((distance - nearest) / range) * entranceSpreadMs : 0),
      ),
    ]),
  );
}

/** How long after its first end pops in a Wire starts to draw out of it. */
export const wireLagMs = 150;
/** Long enough that a Wire reaches its far end only once that Component has popped in. */
export const wireDrawMs = 750;

export type WireEntrance = {
  delay: number;
  duration: number;
  /** Drawn from its `to` end, because that end appears first. */
  reverse: boolean;
};

/** Draws a Wire out of whichever end appears first. */
export function wireEntrance(fromDelay: number, toDelay: number): WireEntrance {
  return {
    delay: Math.min(fromDelay, toDelay) + wireLagMs,
    duration: wireDrawMs,
    reverse: toDelay < fromDelay,
  };
}

/** What plays an entrance: each Component's delay, and which Wires draw out of their ends. */
export type Entrance = {
  components: ReadonlyMap<string, number>;
  wires: ReadonlySet<string>;
};

/** What `after` has that `before` lacks, all set to enter at once. */
export function added(before: Workspace, after: Workspace): Entrance {
  const had = new Set([
    ...before.components.map((c) => c.id),
    ...before.wires.map((w) => w.id),
  ]);
  return {
    components: new Map(
      after.components.filter((c) => !had.has(c.id)).map((c) => [c.id, 0]),
    ),
    wires: new Set(after.wires.filter((w) => !had.has(w.id)).map((w) => w.id)),
  };
}

/** The last moment any entrance is still playing. */
export function entranceEndMs(delays: ReadonlyMap<string, number>): number {
  return (
    Math.max(entranceStartMs, ...delays.values()) +
    Math.max(entranceDurationMs, wireLagMs + wireDrawMs)
  );
}
