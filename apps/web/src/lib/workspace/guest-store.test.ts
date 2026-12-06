import type { Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { createGuestWorkspaceStore } from "./guest-store";

function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
}

const wired: Workspace = {
  version: 1,
  components: [
    { id: "PS1", model: "power-supply-24v", position: { x: 40, y: 80 } },
    { id: "H1", model: "lamp", position: { x: 300, y: 120 } },
  ],
  wires: [
    {
      id: "W1",
      from: { component: "PS1", port: "+24V" },
      to: { component: "H1", port: "X1" },
    },
  ],
};

describe("the Guest Workspace store", () => {
  it("brings back the Components, positions and Wires it saved", async () => {
    const storage = fakeStorage();
    await createGuestWorkspaceStore(storage).save(wired);

    expect(await createGuestWorkspaceStore(storage).load()).toEqual({
      status: "loaded",
      workspace: wired,
    });
  });

  it("has nothing to load before the first save", async () => {
    expect(await createGuestWorkspaceStore(fakeStorage()).load()).toEqual({
      status: "empty",
    });
  });

  it("moves a document that fails to parse to the backup key and starts empty", async () => {
    const stored = JSON.stringify({
      ...wired,
      components: [
        { id: "X1", model: "retired-model", position: { x: 0, y: 0 } },
      ],
      wires: [],
    });
    const storage = fakeStorage({ "ladderlab.guest-workspace": stored });

    expect(await createGuestWorkspaceStore(storage).load()).toEqual({
      status: "rejected",
      reason: "invalid",
    });
    expect(Object.fromEntries(storage.items)).toEqual({
      "ladderlab.guest-workspace.backup": stored,
    });
  });

  it("treats stored text that isn't JSON as an invalid document", async () => {
    const storage = fakeStorage({ "ladderlab.guest-workspace": "{oops" });

    expect(await createGuestWorkspaceStore(storage).load()).toEqual({
      status: "rejected",
      reason: "invalid",
    });
    expect(Object.fromEntries(storage.items)).toEqual({
      "ladderlab.guest-workspace.backup": "{oops",
    });
  });

  it("moves a document of an unsupported version to the backup key and says so", async () => {
    const stored = JSON.stringify({ ...wired, version: 2 });
    const storage = fakeStorage({ "ladderlab.guest-workspace": stored });

    expect(await createGuestWorkspaceStore(storage).load()).toEqual({
      status: "rejected",
      reason: "unsupported-version",
    });
    expect(Object.fromEntries(storage.items)).toEqual({
      "ladderlab.guest-workspace.backup": stored,
    });
  });
});
