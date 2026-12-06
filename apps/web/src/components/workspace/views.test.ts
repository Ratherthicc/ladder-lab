import { catalog, componentModelIds } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { componentViews } from "./views";

describe("Component views", () => {
  it.each(
    componentModelIds,
  )("%s places exactly its Component Model's Ports", (id) => {
    const placed = componentViews[id].ports.map((p) => p.name);
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual(
      catalog[id].ports.map((p) => p.name).sort(),
    );
  });

  it.each(componentModelIds)("%s keeps its Ports inside its drawing", (id) => {
    const view = componentViews[id];
    for (const port of view.ports) {
      expect(port.x).toBeGreaterThanOrEqual(0);
      expect(port.x).toBeLessThanOrEqual(view.width);
      expect(port.y).toBeGreaterThanOrEqual(0);
      expect(port.y).toBeLessThanOrEqual(view.height);
    }
  });
});
