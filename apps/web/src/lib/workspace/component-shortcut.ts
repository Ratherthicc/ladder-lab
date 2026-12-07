import { isTextEntry } from "./history-shortcut";

/** Which Component action, if any, a key press asks for. */
export type ComponentShortcutEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
  target: unknown;
};

/** Bare letters only, so browser shortcuts such as Ctrl+R still reach the browser; a held key acts once. */
export function componentShortcut(
  event: ComponentShortcutEvent,
): "inspect" | "turnPorts" | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
    return undefined;
  }
  if (isTextEntry(event.target)) return undefined;
  const key = event.key.toLowerCase();
  if (key === "i") return "inspect";
  if (key === "r") return "turnPorts";
  return undefined;
}
