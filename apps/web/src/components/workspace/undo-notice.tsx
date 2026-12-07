"use client";

import type { ComponentModelId, Workspace } from "@ladderlab/sim-engine";
import type * as React from "react";
import { Icon } from "./model-icon";
import { componentViews } from "./views";
import "./undo-notice.css";

/** How long a deletion can be taken back from the notice; Ctrl Z still works after it closes. */
export const undoWindowMs = 5000;
/** Matches `undo-notice-out`. */
export const undoNoticeExitMs = 160;

export type Deletion = {
  /** Tells deletions apart, so a second one restarts the countdown. */
  key: number;
  title: string;
  detail: string;
};

/** Describes deleting `ids` from `workspace`, counting the Wires that go with them. */
export function describeDeletion(
  workspace: Workspace,
  ids: ReadonlySet<string>,
): Omit<Deletion, "key"> {
  const wires = workspace.wires.filter(
    (w) => ids.has(w.from.component) || ids.has(w.to.component),
  ).length;
  const only = ids.size === 1 ? [...ids][0] : undefined;
  const component = workspace.components.find((c) => c.id === only);
  const title = component
    ? `${componentViews[component.model as ComponentModelId].name} ${component.id} deleted`
    : `${ids.size} Components deleted`;
  const detail =
    wires === 0
      ? "No Wires were connected"
      : `${wires} ${wires === 1 ? "Wire" : "Wires"} went with ${ids.size === 1 ? "it" : "them"}`;
  return { title, detail };
}

const undoKeys =
  typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform)
    ? "⌘ Z"
    : "Ctrl Z";

/** Says what was just deleted and offers it back while a bar drains. */
export function UndoNotice({
  deletion,
  leaving,
  onUndo,
}: {
  deletion: Deletion;
  leaving: boolean;
  onUndo: () => void;
}) {
  return (
    <output
      className={`ws-undo ${leaving ? "leaving" : ""}`}
      style={{ "--undo-ms": `${undoWindowMs}ms` } as React.CSSProperties}
    >
      <div className="ws-undo-what">
        <span className="ws-undo-tile" aria-hidden="true">
          <Icon size={20}>
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="M19 6l-1 14H6L5 6" />
          </Icon>
        </span>
        <span className="ws-undo-text">
          <span className="ttl">{deletion.title}</span>
          <span className="sub">{deletion.detail}</span>
        </span>
      </div>
      <span className="ws-undo-rule" aria-hidden="true" />
      <button type="button" className="ws-undo-btn" onClick={onUndo}>
        Undo
        <kbd>{undoKeys}</kbd>
      </button>
      <span className="ws-undo-track" aria-hidden="true">
        <span className="ws-undo-drain" />
      </span>
    </output>
  );
}
