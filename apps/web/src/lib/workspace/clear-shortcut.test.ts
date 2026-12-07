import { describe, expect, it } from "vitest";
import { type ClearShortcutEvent, startsClearHold } from "./clear-shortcut";

const key = (
  k: string,
  extra: Partial<ClearShortcutEvent> = {},
): ClearShortcutEvent => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  defaultPrevented: false,
  target: null,
  ...extra,
});

describe("startsClearHold", () => {
  it("starts on a fresh Escape press", () => {
    expect(startsClearHold(key("Escape"))).toBe(true);
  });

  it("ignores other keys and modified Escape", () => {
    expect(startsClearHold(key("Delete"))).toBe(false);
    expect(startsClearHold(key("Escape", { shiftKey: true }))).toBe(false);
    expect(startsClearHold(key("Escape", { ctrlKey: true }))).toBe(false);
  });

  it("ignores key repeat, handled presses and typing in a field", () => {
    expect(startsClearHold(key("Escape", { repeat: true }))).toBe(false);
    expect(startsClearHold(key("Escape", { defaultPrevented: true }))).toBe(
      false,
    );
    expect(
      startsClearHold(key("Escape", { target: { tagName: "INPUT" } })),
    ).toBe(false);
  });
});
