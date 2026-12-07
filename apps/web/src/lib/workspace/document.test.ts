import { describe, expect, it } from "vitest";
import {
  connect,
  deleteComponent,
  disconnect,
  emptyWorkspace,
  moveComponent,
  placeComponent,
  setPortSide,
  setProgram,
  setWireRoute,
} from "./document";

const at = { x: 0, y: 0 };

function placed(...models: Parameters<typeof placeComponent>[1][]) {
  return models.reduce(
    (workspace, model) => placeComponent(workspace, model, at).workspace,
    emptyWorkspace(),
  );
}

function connected(
  workspace: ReturnType<typeof emptyWorkspace>,
  from: [string, string],
  to: [string, string],
) {
  const result = connect(
    workspace,
    { component: from[0], port: from[1] },
    { component: to[0], port: to[1] },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.workspace;
}

describe("placing Components", () => {
  it("adds the Component at its position under a designation for its Component Model", () => {
    const { workspace, id } = placeComponent(
      emptyWorkspace(),
      "power-supply-24v",
      { x: 40, y: 80 },
    );
    expect(id).toBe("PS1");
    expect(workspace.components).toEqual([
      { id: "PS1", model: "power-supply-24v", position: { x: 40, y: 80 } },
    ]);
  });

  it("numbers designations per Component Model", () => {
    const workspace = placed("power-supply-24v", "lamp", "lamp", "push-button");
    expect(workspace.components.map((c) => c.id)).toEqual([
      "PS1",
      "H1",
      "H2",
      "S1",
    ]);
  });

  it("shares one letter between Component Models of the same kind", () => {
    const workspace = placed(
      "push-button",
      "push-button-nc",
      "selector-switch",
    );
    expect(workspace.components.map((c) => c.id)).toEqual(["S1", "S2", "S3"]);
  });

  it("designates the Controller K", () => {
    expect(placeComponent(emptyWorkspace(), "controller", at).id).toBe("K1");
  });

  it("reuses a designation only once no Component holds it", () => {
    const three = placed("lamp", "lamp", "lamp");
    const withoutH2 = deleteComponent(three, "H2");
    expect(placeComponent(three, "lamp", at).id).toBe("H4");
    expect(placeComponent(withoutH2, "lamp", at).id).toBe("H2");
  });

  it("leaves the original document untouched", () => {
    const before = emptyWorkspace();
    placeComponent(before, "lamp", at);
    expect(before.components).toEqual([]);
  });
});

describe("moving Components", () => {
  it("changes only the moved Component's position", () => {
    const workspace = moveComponent(placed("lamp", "lamp"), "H2", {
      x: 120,
      y: 60,
    });
    expect(workspace.components.map((c) => c.position)).toEqual([
      at,
      { x: 120, y: 60 },
    ]);
  });
});

describe("moving a socket strip", () => {
  it("sets only that Component's Port side and keeps its Wires", () => {
    const wired = connected(
      placed("power-supply-24v", "lamp"),
      ["PS1", "+24V"],
      ["H1", "X1"],
    );
    const moved = setPortSide(wired, "H1", "top");
    expect(moved.components.map((c) => c.portSide)).toEqual([undefined, "top"]);
    expect(moved.wires).toEqual(wired.wires);
  });
});

describe("connecting Ports", () => {
  const supplyAndLamp = placed("power-supply-24v", "lamp");

  it("adds a Wire between the two Ports", () => {
    const result = connect(
      supplyAndLamp,
      { component: "PS1", port: "+24V" },
      { component: "H1", port: "X1" },
    );
    expect(result).toEqual({
      ok: true,
      wireId: "W1",
      workspace: {
        ...supplyAndLamp,
        wires: [
          {
            id: "W1",
            from: { component: "PS1", port: "+24V" },
            to: { component: "H1", port: "X1" },
          },
        ],
      },
    });
  });

  it("numbers Wires with the lowest free number", () => {
    const two = connected(
      connected(supplyAndLamp, ["PS1", "+24V"], ["H1", "X1"]),
      ["PS1", "0V"],
      ["H1", "X2"],
    );
    const third = connect(
      disconnect(two, "W1"),
      { component: "PS1", port: "+24V" },
      { component: "H1", port: "X2" },
    );
    expect(third.ok && third.wireId).toBe("W1");
  });

  it("rejects a second Wire between the same two Ports, in either direction", () => {
    const once = connected(supplyAndLamp, ["PS1", "+24V"], ["H1", "X1"]);
    expect(
      connect(
        once,
        { component: "H1", port: "X1" },
        { component: "PS1", port: "+24V" },
      ),
    ).toEqual({ ok: false, reason: "duplicate-wire" });
  });

  it("rejects a Wire from a Port to itself", () => {
    expect(
      connect(
        supplyAndLamp,
        { component: "H1", port: "X1" },
        { component: "H1", port: "X1" },
      ),
    ).toEqual({ ok: false, reason: "same-port" });
  });

  it("allows several Wires on one Port", () => {
    const both = connected(
      connected(
        placed("power-supply-24v", "lamp", "lamp"),
        ["PS1", "+24V"],
        ["H1", "X1"],
      ),
      ["PS1", "+24V"],
      ["H2", "X1"],
    );
    expect(both.wires.map((w) => [w.from, w.to])).toEqual([
      [
        { component: "PS1", port: "+24V" },
        { component: "H1", port: "X1" },
      ],
      [
        { component: "PS1", port: "+24V" },
        { component: "H2", port: "X1" },
      ],
    ]);
  });

  it("rejects a Wire to a Port the Component doesn't have", () => {
    expect(
      connect(
        supplyAndLamp,
        { component: "H1", port: "X9" },
        { component: "PS1", port: "0V" },
      ),
    ).toEqual({ ok: false, reason: "unknown-port" });
    expect(
      connect(
        supplyAndLamp,
        { component: "H7", port: "X1" },
        { component: "PS1", port: "0V" },
      ),
    ).toEqual({ ok: false, reason: "unknown-port" });
  });
});

describe("removing", () => {
  const wired = connected(
    connected(
      placed("power-supply-24v", "lamp", "lamp"),
      ["PS1", "+24V"],
      ["H1", "X1"],
    ),
    ["PS1", "0V"],
    ["H2", "X2"],
  );

  it("disconnecting removes only that Wire", () => {
    expect(disconnect(wired, "W1").wires.map((w) => w.id)).toEqual(["W2"]);
  });

  it("deleting a Component removes it and its Wires", () => {
    const workspace = deleteComponent(wired, "H1");
    expect(workspace.components.map((c) => c.id)).toEqual(["PS1", "H2"]);
    expect(workspace.wires.map((w) => w.id)).toEqual(["W2"]);
  });
});

describe("Programs", () => {
  const program = {
    rungs: [
      {
        condition: {
          type: "series" as const,
          conditions: [
            {
              type: "contact" as const,
              address: "%I0.0",
              contact: "normally-open" as const,
            },
          ],
        },
        coil: { address: "%Q0.0" },
      },
    ],
  };

  it("stores the edited Program on its Controller only", () => {
    const workspace = setProgram(placed("controller", "lamp"), "K1", program);
    expect(workspace.components).toEqual([
      { id: "K1", model: "controller", position: at, program },
      { id: "H1", model: "lamp", position: at },
    ]);
  });
});

describe("routing Wires by hand", () => {
  const wired = connected(
    placed("power-supply-24v", "lamp"),
    ["PS1", "+24V"],
    ["H1", "X1"],
  );

  it("pins the Wire's run where it was dragged", () => {
    const pinned = setWireRoute(wired, "W1", { kind: "vertical", x: 40 });
    expect(pinned.wires[0]?.route).toEqual({ kind: "vertical", x: 40 });
  });

  it("drops the pin when handed back to the editor", () => {
    const pinned = setWireRoute(wired, "W1", { kind: "vertical", x: 40 });
    expect(setWireRoute(pinned, "W1", undefined)).toEqual(wired);
  });
});
