"use client";

import type { ComponentModelId } from "@ladderlab/sim-engine";
import type * as React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { componentShortcut } from "@/lib/workspace/component-shortcut";
import { Icon, modelIcon } from "./model-icon";
import { componentViews } from "./views";
import "./component-menu.css";

/** Matches `component-menu-out`. */
export const menuExitMs = 120;
/** Keeps the card this far from the window's edges when it would open past them. */
const edgeGap = 8;

export type ComponentMenuTarget = {
  id: string;
  model: ComponentModelId;
  /** Where the right-click happened, in window pixels. */
  at: { x: number; y: number };
};

export type ComponentMenuActions = {
  inspect: () => void;
  /** Missing where the Ports can't move, as on the Controller. */
  turnPorts: (() => void) | undefined;
  /** Only the Controller has a Program. */
  editProgram: (() => void) | undefined;
  remove: () => void;
};

/** The card a right-click on a Component opens: it names the Component and lists what can be done to it. */
export function ComponentMenu({
  target,
  leaving,
  actions,
  onClose,
}: {
  target: ComponentMenuTarget;
  leaving: boolean;
  actions: ComponentMenuActions;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(target.at);

  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    const { width, height } = card.getBoundingClientRect();
    setAt({
      x: Math.max(
        edgeGap,
        Math.min(target.at.x, window.innerWidth - width - edgeGap),
      ),
      y: Math.max(
        edgeGap,
        Math.min(target.at.y, window.innerHeight - height - edgeGap),
      ),
    });
    card.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [target.at]);

  useEffect(() => {
    if (leaving) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onClose);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("resize", onClose);
    };
  }, [leaving, onClose]);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const step =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step !== 0) {
      event.preventDefault();
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      run(actions.remove)();
    } else if (componentShortcut(event) === "inspect") {
      event.preventDefault();
      run(actions.inspect)();
    } else if (componentShortcut(event) === "turnPorts" && actions.turnPorts) {
      event.preventDefault();
      run(actions.turnPorts)();
    } else if (event.key === "Tab") {
      event.preventDefault();
      onClose();
    }
  };

  const view = componentViews[target.model];
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`${view.name} ${target.id}`}
      className={`ws-cmenu nokey ${leaving ? "leaving" : ""}`}
      style={{ left: at.x, top: at.y }}
      onKeyDown={onMenuKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="ws-cmenu-h">
        <span
          className={`ws-cmenu-cap ${target.model === "controller" ? "dk" : ""}`}
          aria-hidden="true"
        >
          <Icon size={22}>{modelIcon[target.model]}</Icon>
        </span>
        <span className="ws-cmenu-name">
          <span className="ttl">{target.id}</span>
          <span className="sub">{view.name}</span>
        </span>
      </div>
      <MenuItem onSelect={run(actions.inspect)} label="Inspect" shortcut="I">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </MenuItem>
      {actions.turnPorts && (
        <MenuItem
          onSelect={run(actions.turnPorts)}
          label="Turn Ports"
          shortcut="R"
        >
          <path d="M20 12a8 8 0 1 1-2.3-5.7" />
          <path d="M20 4v5h-5" />
        </MenuItem>
      )}
      {actions.editProgram && (
        <MenuItem onSelect={run(actions.editProgram)} label="Edit Program">
          <path d="M4 6h16M4 12h10M4 18h7" />
        </MenuItem>
      )}
      <hr className="ws-cmenu-rule" />
      <MenuItem
        onSelect={run(actions.remove)}
        label="Delete"
        danger
        shortcut="Del"
      >
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
      </MenuItem>
    </div>,
    document.body,
  );
}

function MenuItem({
  onSelect,
  label,
  danger,
  shortcut,
  children,
}: {
  onSelect: () => void;
  label: string;
  danger?: boolean;
  shortcut?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={danger ? "ws-cmenu-item danger" : "ws-cmenu-item"}
      onClick={onSelect}
    >
      <Icon size={18}>{children}</Icon>
      {label}
      {shortcut && <kbd>{shortcut}</kbd>}
    </button>
  );
}
