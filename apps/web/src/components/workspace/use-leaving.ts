import { useEffect, useState } from "react";

/**
 * Keeps the last value for `exitMs` after it goes away, so its exit animation can play, or not at
 * all when reduced motion is asked for.
 */
export function useLeaving<T>(
  value: T | undefined,
  exitMs: number,
): { shown: T | undefined; leaving: boolean } {
  const [shown, setShown] = useState(value);
  if (value !== undefined && value !== shown) setShown(value);
  useEffect(() => {
    if (value !== undefined) return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setShown(undefined), quick ? 0 : exitMs);
    return () => clearTimeout(timer);
  }, [value, exitMs]);
  return { shown, leaving: value === undefined && shown !== undefined };
}
