import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce } from "./debounce";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("debounce", () => {
  it("runs once with the last value after calls stop for the delay", () => {
    const saved: number[] = [];
    const save = debounce((n: number) => saved.push(n), 500);

    for (let frame = 1; frame <= 30; frame++) {
      save(frame);
      vi.advanceTimersByTime(16);
    }
    expect(saved).toEqual([]);

    vi.advanceTimersByTime(500);
    expect(saved).toEqual([30]);
  });

  it("runs a pending call at once when flushed, and only once", () => {
    const saved: number[] = [];
    const save = debounce((n: number) => saved.push(n), 500);

    save(1);
    save(2);
    save.flush();
    expect(saved).toEqual([2]);

    vi.advanceTimersByTime(500);
    save.flush();
    expect(saved).toEqual([2]);
  });
});
