import { describe, expect, it } from "vitest";
import { frameStepMs, maxFrameStepMs } from "./frame-step";

describe("the time a frame steps the Simulation by", () => {
  it("is the real time since the last frame", () => {
    expect(frameStepMs(1000, 1016.5)).toBe(16.5);
  });

  it("is nothing on the first frame", () => {
    expect(frameStepMs(undefined, 1000)).toBe(0);
  });

  it("is capped at 250 ms after a long stay in a background tab", () => {
    expect(maxFrameStepMs).toBe(250);
    expect(frameStepMs(1000, 1000 + 10 * 60 * 1000)).toBe(250);
  });

  it("never goes backwards", () => {
    expect(frameStepMs(1000, 990)).toBe(0);
  });
});
