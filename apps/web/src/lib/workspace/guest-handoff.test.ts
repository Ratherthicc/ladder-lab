import type { Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { createGuestHandoff } from "./guest-handoff";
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

const empty: Workspace = { version: 1, components: [], wires: [] };

/** Records each Workspace the Account was asked to create, and fails when told to. */
function fakeApi({ fail = false } = {}) {
  const created: { name: string; workspace: Workspace }[] = [];
  const create = async (name: string, workspace: Workspace) => {
    if (fail) throw new Error("offline");
    created.push({ name, workspace });
    return `ws-${created.length}`;
  };
  return { created, create };
}

function guestWith(workspace: Workspace) {
  const storage = fakeStorage({
    "ladderlab.guest-workspace": JSON.stringify(workspace),
  });
  return { storage, store: createGuestWorkspaceStore(storage) };
}

describe("handing a Guest Workspace over to an Account", () => {
  it("offers a Guest Workspace that has Components", async () => {
    const { store } = guestWith(wired);
    const handoff = createGuestHandoff(store, fakeApi().create);

    expect(await handoff.pending()).toEqual(wired);
  });

  it("never offers an empty Guest Workspace", async () => {
    const { store } = guestWith(empty);
    const handoff = createGuestHandoff(store, fakeApi().create);

    expect(await handoff.pending()).toBeNull();
  });

  it("has nothing to offer when this browser holds no Guest Workspace", async () => {
    const store = createGuestWorkspaceStore(fakeStorage());
    const handoff = createGuestHandoff(store, fakeApi().create);

    expect(await handoff.pending()).toBeNull();
  });

  it("saves it as a new Workspace under the given name and then clears the browser copy", async () => {
    const { storage, store } = guestWith(wired);
    const api = fakeApi();
    const handoff = createGuestHandoff(store, api.create);

    expect(await handoff.keep("My first Workspace")).toEqual({
      status: "saved",
      id: "ws-1",
    });
    expect(api.created).toEqual([
      { name: "My first Workspace", workspace: wired },
    ]);
    expect(storage.items.size).toBe(0);
    expect(await handoff.pending()).toBeNull();
  });

  it("keeps the browser copy when the save fails, so it is offered again", async () => {
    const { store } = guestWith(wired);
    const handoff = createGuestHandoff(store, fakeApi({ fail: true }).create);

    expect(await handoff.keep("My first Workspace")).toEqual({
      status: "failed",
    });
    expect(await handoff.pending()).toEqual(wired);
  });

  it("saves nothing when there is nothing to carry over", async () => {
    const { store } = guestWith(empty);
    const api = fakeApi();
    const handoff = createGuestHandoff(store, api.create);

    expect(await handoff.keep("My first Workspace")).toEqual({
      status: "nothing",
    });
    expect(api.created).toEqual([]);
  });

  it("declining leaves the Account untouched and deletes the browser copy", async () => {
    const { storage, store } = guestWith(wired);
    const api = fakeApi();
    const handoff = createGuestHandoff(store, api.create);

    await handoff.decline();

    expect(api.created).toEqual([]);
    expect(storage.items.size).toBe(0);
    expect(await handoff.pending()).toBeNull();
  });
});
