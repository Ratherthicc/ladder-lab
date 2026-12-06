import { describe, expect, it } from "vitest";
import { historyShortcut } from "./history-shortcut";

const key = (
  k: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
  target: unknown = null,
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
  target,
});

describe("historyShortcut", () => {
  it("maps Ctrl+Z to undo", () => {
    expect(historyShortcut(key("z", { ctrlKey: true }))).toBe("undo");
  });

  it("maps Ctrl+Shift+Z and Ctrl+Y to redo", () => {
    expect(historyShortcut(key("Z", { ctrlKey: true, shiftKey: true }))).toBe(
      "redo",
    );
    expect(historyShortcut(key("y", { ctrlKey: true }))).toBe("redo");
  });

  it("accepts Cmd in place of Ctrl", () => {
    expect(historyShortcut(key("z", { metaKey: true }))).toBe("undo");
    expect(historyShortcut(key("z", { metaKey: true, shiftKey: true }))).toBe(
      "redo",
    );
  });

  it("leaves undo in text fields to the field itself", () => {
    const undoIn = (target: unknown) =>
      historyShortcut(key("z", { ctrlKey: true }, target));
    expect(undoIn({ tagName: "INPUT" })).toBeUndefined();
    expect(undoIn({ tagName: "TEXTAREA" })).toBeUndefined();
    expect(undoIn({ tagName: "DIV", isContentEditable: true })).toBeUndefined();
    expect(undoIn({ tagName: "DIV", isContentEditable: false })).toBe("undo");
  });

  it("ignores Z without a modifier", () => {
    expect(historyShortcut(key("z"))).toBeUndefined();
    expect(historyShortcut(key("Z", { shiftKey: true }))).toBeUndefined();
  });
});
