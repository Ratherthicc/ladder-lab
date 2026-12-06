/**
 * The cap keeps one frame's work bounded after the browser pauses `requestAnimationFrame` in a
 * background tab, so returning to the tab can't freeze the page.
 */
export const maxFrameStepMs = 250;

/** Simulated time to step by for a frame at `now`, given the previous frame's timestamp. */
export function frameStepMs(previous: number | undefined, now: number): number {
  if (previous === undefined) return 0;
  return Math.min(Math.max(now - previous, 0), maxFrameStepMs);
}
