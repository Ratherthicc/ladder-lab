/**
 * How input on a Component's controls becomes actions on the running Simulation, kept free of
 * the DOM so it can be tested on its own.
 */
import type { ComponentAction } from "@ladderlab/sim-engine";

/** What is holding a push button down: the pointer and the keyboard hold it independently. */
export type HoldSource = "pointer" | "key";

export type Hold = ReadonlySet<HoldSource>;

export const noHold: Hold = new Set();

export interface HoldChange {
  hold: Hold;
  action?: ComponentAction;
}

/** Presses the button only when nothing held it before. */
export function grab(hold: Hold, source: HoldSource): HoldChange {
  if (hold.has(source)) return { hold };
  const next = new Set(hold).add(source);
  return hold.size === 0
    ? { hold: next, action: { type: "press" } }
    : { hold: next };
}

/** Releases the button only when nothing else still holds it. */
export function letGo(hold: Hold, source: HoldSource): HoldChange {
  if (!hold.has(source)) return { hold };
  const next = new Set(hold);
  next.delete(source);
  return next.size === 0
    ? { hold: next, action: { type: "release" } }
    : { hold: next };
}

/** Space and Enter, the keys that activate a button. */
export function isOperatingKey(key: string): boolean {
  return key === " " || key === "Enter";
}
