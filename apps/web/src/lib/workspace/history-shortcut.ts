/** Which history step, if any, a key press asks the Workspace editor for. */
export type HistoryShortcutEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  target: unknown;
};

const textEntryTags = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** Typing targets keep their own undo, such as text fields in the ladder editor. */
export function isTextEntry(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false;
  const { tagName, isContentEditable } = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  };
  return (
    isContentEditable === true ||
    (typeof tagName === "string" && textEntryTags.has(tagName))
  );
}

export function historyShortcut(
  event: HistoryShortcutEvent,
): "undo" | "redo" | undefined {
  if (!event.ctrlKey && !event.metaKey) return undefined;
  if (isTextEntry(event.target)) return undefined;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && !event.shiftKey) return "redo";
  return undefined;
}
