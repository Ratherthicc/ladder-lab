import { describe, expect, it } from "vitest";
import { componentShortcut } from "./component-shortcut";

const key = (
  k: string,
  extra: Partial<Parameters<typeof componentShortcut>[0]> = {},
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  target: null,
  ...extra,
});

describe("componentShortcut", () => {
  it("maps I and R in either case", () => {
    expect(componentShortcut(key("i"))).toBe("inspect");
    expect(componentShortcut(key("R"))).toBe("turnPorts");
  });

  it("leaves modified keys to the browser", () => {
    expect(componentShortcut(key("r", { ctrlKey: true }))).toBeUndefined();
    expect(componentShortcut(key("r", { metaKey: true }))).toBeUndefined();
    expect(componentShortcut(key("i", { altKey: true }))).toBeUndefined();
  });

  it("ignores a held key and typing in a field", () => {
    expect(componentShortcut(key("r", { repeat: true }))).toBeUndefined();
    expect(
      componentShortcut(key("r", { target: { tagName: "INPUT" } })),
    ).toBeUndefined();
  });

  it("ignores other keys", () => {
    expect(componentShortcut(key("x"))).toBeUndefined();
  });
});
