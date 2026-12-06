import type { Workspace } from "@ladderlab/sim-engine";
import { describe, expect, it } from "vitest";
import { createApiWorkspaceStore } from "./api-store";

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

const moved: Workspace = {
  ...wired,
  components: wired.components.map((c) => ({
    ...c,
    position: { x: c.position.x + 10, y: c.position.y },
  })),
};

/** Records each document sent, and lets the test decide when each request finishes. */
function fakeApi() {
  const sent: Workspace[] = [];
  const pending: { resolve: () => void; reject: (e: Error) => void }[] = [];
  const save = (document: Workspace) => {
    sent.push(document);
    return new Promise<void>((resolve, reject) => {
      pending.push({ resolve, reject });
    });
  };
  return { sent, pending, save };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a saved Workspace's store", () => {
  it("opens the document the API returned", async () => {
    const store = createApiWorkspaceStore(wired, fakeApi().save);

    expect(await store.load()).toEqual({ status: "loaded", workspace: wired });
  });

  it("rejects a document the engine doesn't accept, and an edit then replaces it", async () => {
    const api = fakeApi();
    const store = createApiWorkspaceStore(
      { version: 1, components: [{ model: "retired-model" }], wires: [] },
      api.save,
    );

    expect(await store.load()).toEqual({
      status: "rejected",
      reason: "invalid",
    });
    void store.save(wired);
    await settle();
    expect(api.sent).toEqual([wired]);
  });

  it("never overwrites a document from a newer version of LadderLab", async () => {
    const api = fakeApi();
    const store = createApiWorkspaceStore({ ...wired, version: 2 }, api.save);

    expect(await store.load()).toEqual({
      status: "rejected",
      reason: "unsupported-version",
    });
    await store.save(wired);
    expect(api.sent).toEqual([]);
  });

  it("sends one save at a time, so an older document can't land after a newer one", async () => {
    const api = fakeApi();
    const store = createApiWorkspaceStore(wired, api.save);

    const first = store.save(wired);
    const second = store.save(moved);
    await settle();
    expect(api.sent).toEqual([wired]);

    api.pending[0]?.resolve();
    await first;
    await settle();
    expect(api.sent).toEqual([wired, moved]);
    api.pending[1]?.resolve();
    await second;
  });

  it("still sends the next save after one fails", async () => {
    const api = fakeApi();
    const store = createApiWorkspaceStore(wired, api.save);

    const first = store.save(wired);
    const second = store.save(moved);
    await settle();
    api.pending[0]?.reject(new Error("offline"));

    await expect(first).rejects.toThrow("offline");
    await settle();
    expect(api.sent).toEqual([wired, moved]);
    api.pending[1]?.resolve();
    await second;
  });
});
