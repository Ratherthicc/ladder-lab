import { createSimulation, type Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { faults, pendingWireNet, wireNets } from "./circuit";
import { connect, emptyWorkspace, placeComponent } from "./document";

const at = { x: 0, y: 0 };

function build(
  models: Parameters<typeof placeComponent>[1][],
  wires: [string, string, string, string][],
): Workspace {
  let workspace = models.reduce(
    (w, model) => placeComponent(w, model, at).workspace,
    emptyWorkspace(),
  );
  for (const [fc, fp, tc, tp] of wires) {
    const result = connect(
      workspace,
      { component: fc, port: fp },
      { component: tc, port: tp },
    );
    if (!result.ok) throw new Error(result.reason);
    workspace = result.workspace;
  }
  return workspace;
}

function snapshotOf(workspace: Workspace) {
  const result = createSimulation(workspace);
  if (!result.ok) throw new Error("rejected");
  return result.simulation.snapshot();
}

describe("the Net each Wire belongs to", () => {
  it("colours Wires by their Net: +24V, 0V and floating", () => {
    const workspace = build(
      ["power-supply-24v", "lamp", "lamp"],
      [
        ["PS1", "+24V", "H1", "X1"],
        ["PS1", "0V", "H1", "X2"],
        ["H2", "X1", "H2", "X2"],
      ],
    );
    expect(wireNets(workspace, snapshotOf(workspace))).toEqual({
      W1: "+24V",
      W2: "0V",
      W3: "floating",
    });
  });

  it("marks every Wire of a shorted Net as the short", () => {
    const workspace = build(
      ["power-supply-24v", "lamp"],
      [
        ["PS1", "+24V", "H1", "X1"],
        ["PS1", "0V", "H1", "X2"],
        ["H1", "X1", "H1", "X2"],
      ],
    );
    expect(wireNets(workspace, snapshotOf(workspace))).toEqual({
      W1: "short",
      W2: "short",
      W3: "short",
    });
  });

  it("leaves a Wire the snapshot doesn't cover yet uncoloured", () => {
    const workspace = build(
      ["power-supply-24v", "lamp", "lamp"],
      [["H1", "X1", "H2", "X1"]],
    );
    const before = snapshotOf(build(["power-supply-24v"], []));
    expect(wireNets(workspace, before)).toEqual({ W1: undefined });
    expect(wireNets(workspace, undefined)).toEqual({ W1: undefined });
  });
});

describe("Components in Fault", () => {
  const lampOnSupply: [string, string, string, string][] = [
    ["PS1", "+24V", "H1", "X1"],
    ["PS1", "0V", "H1", "X2"],
  ];

  it("explains a power supply shorted by a Wire", () => {
    const workspace = build(
      ["power-supply-24v", "lamp"],
      [...lampOnSupply, ["PS1", "+24V", "PS1", "0V"]],
    );
    expect(faults(snapshotOf(workspace))).toEqual([
      {
        component: "PS1",
        explanation:
          "Short circuit: +24V and 0V are joined. Remove the Wire that causes it.",
      },
    ]);
  });

  it("reports nothing once the shorting Wire is gone", () => {
    const workspace = build(["power-supply-24v", "lamp"], lampOnSupply);
    expect(faults(snapshotOf(workspace))).toEqual([]);
    expect(faults(undefined)).toEqual([]);
  });
});

describe("the Net a Wire being drawn would join", () => {
  const workspace = build(
    ["power-supply-24v", "lamp", "lamp"],
    [["PS1", "+24V", "H1", "X1"]],
  );
  const snapshot = snapshotOf(workspace);
  const port = (component: string, name: string) => ({
    component,
    port: name,
  });

  it("looks like the Net it starts from while it has no other end", () => {
    expect(pendingWireNet(snapshot, port("PS1", "+24V"), undefined)).toBe(
      "+24V",
    );
    expect(pendingWireNet(snapshot, port("H2", "X1"), undefined)).toBe(
      "floating",
    );
  });

  it("takes on the potential of a driven Net it joins", () => {
    expect(pendingWireNet(snapshot, port("H2", "X1"), port("PS1", "0V"))).toBe(
      "0V",
    );
  });

  it("shows the short it would make between +24V and 0V", () => {
    expect(pendingWireNet(snapshot, port("H1", "X1"), port("PS1", "0V"))).toBe(
      "short",
    );
  });

  it("stays uncoloured without a snapshot", () => {
    expect(
      pendingWireNet(undefined, port("PS1", "+24V"), undefined),
    ).toBeUndefined();
  });
});
