import { describe, expect, it } from "vitest";
import { grab, isOperatingKey, letGo, noHold } from "./controls";

describe("Push button hold", () => {
  it("presses on the first grab and releases when it lets go", () => {
    const grabbed = grab(noHold, "pointer");
    expect(grabbed.action).toEqual({ type: "press" });
    expect(letGo(grabbed.hold, "pointer").action).toEqual({ type: "release" });
  });

  it("stays pressed until both the pointer and the key let go", () => {
    const byPointer = grab(noHold, "pointer");
    const byBoth = grab(byPointer.hold, "key");
    expect(byBoth.action).toBeUndefined();
    const keyOff = letGo(byBoth.hold, "key");
    expect(keyOff.action).toBeUndefined();
    expect(letGo(keyOff.hold, "pointer").action).toEqual({ type: "release" });
  });

  it("does nothing when a source that isn't holding lets go", () => {
    expect(letGo(noHold, "pointer").action).toBeUndefined();
    expect(letGo(grab(noHold, "key").hold, "pointer").action).toBeUndefined();
  });

  it("does nothing when a source grabs again, as a repeating key does", () => {
    const once = grab(noHold, "key");
    expect(grab(once.hold, "key").action).toBeUndefined();
  });
});

describe("Operating keys", () => {
  it.each([" ", "Enter"])("%j operates a control", (key) => {
    expect(isOperatingKey(key)).toBe(true);
  });

  it.each(["a", "Tab", "Delete", "ArrowUp"])("%j does not", (key) => {
    expect(isOperatingKey(key)).toBe(false);
  });
});
