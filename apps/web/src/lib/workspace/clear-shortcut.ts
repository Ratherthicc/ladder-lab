import { isTextEntry } from "./history-shortcut";

/** How long Escape must be held to ask to clear the Workspace. */
export const clearHoldMs = 2000;

export type ClearShortcutEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  target: unknown;
};

/** Whether a key press starts the hold; repeats are ignored so a hold that began elsewhere never counts. */
export function startsClearHold(event: ClearShortcutEvent): boolean {
  if (event.key !== "Escape" || event.repeat || event.defaultPrevented) {
    return false;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    return false;
  }
  return !isTextEntry(event.target);
}
