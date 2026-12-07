import type { Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { componentViews } from "@/components/workspace/views";
import {
  connect,
  emptyWorkspace,
  placeComponent,
  setProgram,
} from "./document";
import { inspect } from "./inspect";

const ports = (model: keyof typeof componentViews) =>
  componentViews[model].ports.map((p) => p.name);

function wire(
  workspace: Workspace,
  from: [string, string],
  to: [string, string],
): Workspace {
  const result = connect(
    workspace,
    { component: from[0], port: from[1] },
    { component: to[0], port: to[1] },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.workspace;
}

function circuit(): Workspace {
  let w = emptyWorkspace();
  for (const model of ["controller", "push-button", "lamp"] as const) {
    w = placeComponent(w, model, { x: 0, y: 0 }).workspace;
  }
  w = wire(w, ["S1", "2"], ["K1", "I0"]);
  w = wire(w, ["K1", "Q0"], ["H1", "X1"]);
  return setProgram(w, "K1", {
    symbols: [{ name: "Start", address: "%I0.0" }],
    rungs: [
      {
        condition: {
          type: "contact",
          address: "Start",
          contact: "normally-open",
        },
        coil: { address: "%Q0.0" },
      },
      {
        condition: {
          type: "series",
          conditions: [
            { type: "contact", address: "%I0.0", contact: "normally-closed" },
            { type: "contact", address: "%I0.2", contact: "normally-open" },
          ],
        },
        coil: { address: "%M0" },
      },
    ],
  });
}

describe("inspect", () => {
  it("lists a Controller's inputs and outputs with their Wires and Rungs", () => {
    const inspection = inspect(circuit(), undefined, ports("controller"), "K1");
    const [inputs, outputs] = inspection?.groups ?? [];
    expect(inputs?.ports.map((p) => p.address)).toEqual(
      Array.from({ length: 8 }, (_, i) => `%I0.${i}`),
    );
    expect(inputs?.ports[0]).toMatchObject({
      links: [{ component: "S1", model: "push-button", port: "2", wire: "W1" }],
      rungs: [1, 2],
      signal: "off",
    });
    expect(inputs?.ports[2]?.rungs).toEqual([2]);
    expect(outputs?.ports[0]).toMatchObject({
      address: "%Q0.0",
      links: [{ component: "H1", port: "X1", wire: "W2" }],
      rungs: [1],
    });
    expect(outputs?.ports[1]).toMatchObject({ links: [], rungs: [] });
  });

  it("lists another Component's Ports with the far end of each Wire", () => {
    const inspection = inspect(circuit(), undefined, ports("lamp"), "H1");
    expect(inspection?.groups).toEqual([
      {
        role: "port",
        ports: [
          {
            port: "X1",
            links: [
              { component: "K1", model: "controller", port: "Q0", wire: "W2" },
            ],
            signal: "off",
            rungs: [],
          },
          { port: "X2", links: [], signal: "off", rungs: [] },
        ],
      },
    ]);
  });

  it("finds nothing for an id no Component has", () => {
    expect(inspect(circuit(), undefined, [], "K9")).toBeUndefined();
  });
});
