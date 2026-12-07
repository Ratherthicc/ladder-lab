import { describe, expect, it } from "vitest";
import { catalog, componentModelIds, parseWorkspace } from "./index";

describe("the Component Model catalog", () => {
  it("lists every Component Model id", () => {
    expect([...componentModelIds].sort()).toEqual([
      "controller",
      "lamp",
      "power-supply-24v",
      "push-button",
      "push-button-nc",
      "selector-switch",
    ]);
  });

  it("describes a lamp's Ports and that it runs no Program", () => {
    expect(catalog.lamp).toEqual({
      ports: [
        { name: "X1", kind: "electrical" },
        { name: "X2", kind: "electrical" },
      ],
      runsProgram: false,
    });
  });

  it("describes a power supply's Ports without how it drives them", () => {
    expect(catalog["power-supply-24v"]).toEqual({
      ports: [
        { name: "+24V", kind: "electrical" },
        { name: "0V", kind: "electrical" },
      ],
      runsProgram: false,
    });
  });

  it("marks the controller as running a Program", () => {
    expect(catalog.controller.runsProgram).toBe(true);
    expect(catalog.controller.scanPeriodMs).toBe(10);
    expect(catalog.controller.ports.map((p) => p.name)).toContain("I0");
  });

  it("has an entry for every id", () => {
    for (const id of componentModelIds) expect(catalog[id]).toBeDefined();
  });
});

describe("parseWorkspace", () => {
  it("accepts a valid document", () => {
    const result = parseWorkspace({ version: 1, components: [], wires: [] });
    expect(result).toEqual({
      ok: true,
      workspace: { version: 1, components: [], wires: [] },
    });
  });

  it("rejects a Wire to an unknown Port", () => {
    const result = parseWorkspace({
      version: 1,
      components: [{ id: "H1", model: "lamp", position: { x: 0, y: 0 } }],
      wires: [
        {
          id: "W1",
          from: { component: "H1", port: "X9" },
          to: { component: "H1", port: "X1" },
        },
      ],
    });
    expect(result.ok).toBe(false);
  });
});
