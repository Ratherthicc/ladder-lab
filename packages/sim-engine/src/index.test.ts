import { describe, expect, it } from "vitest";
import { SIM_ENGINE_VERSION } from "./index";

describe("sim-engine", () => {
  it("exposes a version", () => {
    expect(SIM_ENGINE_VERSION).toBe("0.0.0");
  });
});
