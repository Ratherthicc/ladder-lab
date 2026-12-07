"use client";

import type { ComponentModelId } from "@ladderlab/sim-engine";
import { useReactFlow, useViewport } from "@xyflow/react";
import Link from "next/link";
import type * as React from "react";
import { useEffect, useState } from "react";
import { trashIcon } from "./clear-workspace";
import { Icon, modelIcon } from "./model-icon";
import { componentViews } from "./views";

/** The drag payload a key cap carries onto the Workspace. */
export const modelDragType = "application/x-ladderlab-model";

/** Matches the `ws-out-r` animation, so the Guest notice unmounts once it has faded. */
const exitMs = 180;

const zoomMs = 200;

const darkCaps: ReadonlySet<ComponentModelId> = new Set(["controller"]);

const ladderIcon = (
  <path d="M4 3v18M20 3v18M4 8h4M11 8h2M16 8h4M4 16h16M8 5v6M11 5v6" />
);

const closeIcon = <path d="M18 6 6 18M6 6l12 12" />;

function prefersQuickMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How the save state reads in the title pill. */
export type SaveStatus = {
  label: string;
  /** Spelled out in the pill's tooltip. */
  detail: string;
  tone: "on" | "off" | "fault";
};

export function TitleBar({
  backHref,
  title,
  status,
}: {
  backHref: string;
  title: string;
  status: SaveStatus;
}) {
  return (
    <>
      <Link href={backHref} className="pn back">
        <Icon size={18}>
          <path d="M15 18l-6-6 6-6" />
        </Icon>
        Back
      </Link>
      <div className="pn title">
        <h1>{title}</h1>
        <output className="saved tip-b" data-tip={status.detail}>
          <span className={`led ${status.tone}`} />
          {status.label}
        </output>
      </div>
    </>
  );
}

/** Tells a Guest their Workspace stays in this browser, until they dismiss it. */
export function GuestNotice() {
  const [state, setState] = useState<"shown" | "leaving" | "gone">("shown");
  useEffect(() => {
    if (state !== "leaving") return;
    const timer = setTimeout(
      () => setState("gone"),
      prefersQuickMotion() ? 0 : exitMs,
    );
    return () => clearTimeout(timer);
  }, [state]);
  if (state === "gone") return null;
  return (
    <section
      className={`pn guest${state === "leaving" ? " out-r" : ""}`}
      aria-labelledby="guest-title"
    >
      <span className="led fault" />
      <div style={{ minWidth: 0 }}>
        <h2 id="guest-title">You're building as a Guest</h2>
        <p>Your Workspace is saved in this browser only.</p>
      </div>
      <Link href="/sign-up" className="btn">
        Create Account
      </Link>
      <button
        type="button"
        className="ib tip-b"
        aria-label="Dismiss"
        data-tip="Dismiss"
        onClick={() => setState("leaving")}
      >
        <Icon size={16}>{closeIcon}</Icon>
      </button>
    </section>
  );
}

/**
 * Pointer users add a Component only by dragging it out; a click does nothing. Enter or Space
 * (a click with `detail` 0) still places it, since a keyboard has no way to drag.
 */
function placeFromKeyboard(
  place: (model: ComponentModelId) => void,
  model: ComponentModelId,
) {
  return (event: React.MouseEvent) => {
    if (event.detail === 0) place(model);
  };
}

function startDrag(model: ComponentModelId) {
  return (event: React.DragEvent) => {
    event.dataTransfer.setData(modelDragType, model);
    event.dataTransfer.effectAllowed = "copy";
  };
}

/** The quick key caps; the rest of the Component Models sit in the All Components tray. */
const quickModels: readonly ComponentModelId[] = [
  "power-supply-24v",
  "controller",
  "push-button",
];

export function Toolbar({
  canUndo,
  onUndo,
  canRedo,
  onRedo,
  trayOpen,
  onTray,
  programOpen,
  onProgram,
  canClear,
  onClear,
  place,
  running,
  onRun,
  scanMs,
}: {
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
  trayOpen: boolean;
  onTray: () => void;
  programOpen: boolean;
  onProgram: () => void;
  /** False on an empty Workspace, which has nothing to clear. */
  canClear: boolean;
  onClear: () => void;
  place: (model: ComponentModelId) => void;
  running: boolean;
  onRun: () => void;
  /** The Controllers' Scan period, or `undefined` when there is no Controller. */
  scanMs: number | undefined;
}) {
  const runLabel = running ? "Stop Simulation" : "Run Simulation";
  return (
    <div className="pn tools" role="toolbar" aria-label="Workspace tools">
      <button
        type="button"
        className="btn prog clr"
        aria-label="Clear Workspace"
        data-tip="Remove every Component · hold Esc"
        disabled={!canClear}
        onClick={onClear}
      >
        <Icon size={22} stroke={1.9}>
          {trashIcon}
        </Icon>
        Clear
      </button>
      <button
        type="button"
        className="ib"
        aria-label="Undo"
        aria-keyshortcuts="Control+Z Meta+Z"
        data-tip="Undo · Ctrl+Z"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Icon size={22} stroke={1.9}>
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </Icon>
      </button>
      <button
        type="button"
        className="ib"
        aria-label="Redo"
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        data-tip="Redo · Ctrl+Shift+Z"
        disabled={!canRedo}
        onClick={onRedo}
      >
        <Icon size={22} stroke={1.9}>
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </Icon>
      </button>
      <span className="sep" aria-hidden="true" />
      {quickModels.map((model) => (
        <button
          key={model}
          type="button"
          className={darkCaps.has(model) ? "ck dk" : "ck"}
          aria-label={`Add ${componentViews[model].name}`}
          data-tip={componentViews[model].name}
          draggable
          data-model={model}
          onDragStart={startDrag(model)}
          onClick={placeFromKeyboard(place, model)}
        >
          <Icon size={22} stroke={1.9}>
            {modelIcon[model]}
          </Icon>
        </button>
      ))}
      <button
        type="button"
        className={trayOpen ? "ck more on" : "ck more"}
        aria-label="All Components"
        aria-expanded={trayOpen}
        data-tip="All Components"
        onClick={onTray}
      >
        <Icon size={22} stroke={2.4}>
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </Icon>
      </button>
      <span className="sep" aria-hidden="true" />
      <button
        type="button"
        className={programOpen ? "btn prog on" : "btn prog"}
        aria-expanded={programOpen}
        data-tip="Edit the Controller's Program"
        onClick={onProgram}
      >
        <Icon size={22} stroke={1.9}>
          {ladderIcon}
        </Icon>
        Program
      </button>
      <output className="lcd" data-tip="Time the Controller takes for one scan">
        <span className={running ? "led on beat" : "led"} />
        {!running
          ? "Stopped"
          : scanMs === undefined
            ? "Running"
            : `Scan ${scanMs} ms`}
      </output>
      <button
        type="button"
        className={running ? "run stop" : "run"}
        aria-label={runLabel}
        data-tip={runLabel}
        onClick={onRun}
      >
        {running ? (
          <svg
            key="stop"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <rect
              x="4"
              y="4"
              width="16"
              height="16"
              rx="2.5"
              fill="currentColor"
            />
          </svg>
        ) : (
          <svg
            key="run"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <polygon points="7 4 20 12 7 20" fill="currentColor" />
          </svg>
        )}
      </button>
    </div>
  );
}

export function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  return (
    <fieldset className="pn zoom" aria-label="Zoom">
      <button
        type="button"
        className="ib"
        aria-label="Zoom out"
        data-tip="Zoom out"
        onClick={() => zoomOut({ duration: zoomMs })}
      >
        <Icon size={20} stroke={2.4}>
          <path d="M5 12h14" />
        </Icon>
      </button>
      <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
      <button
        type="button"
        className="ib"
        aria-label="Zoom in"
        data-tip="Zoom in"
        onClick={() => zoomIn({ duration: zoomMs })}
      >
        <Icon size={20} stroke={2.4}>
          <path d="M12 5v14M5 12h14" />
        </Icon>
      </button>
      <button
        type="button"
        className="ib tip-r"
        aria-label="Fit to screen"
        data-tip="Fit everything on screen"
        onClick={() => fitView({ duration: zoomMs })}
      >
        <Icon size={20} stroke={2.4}>
          <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M16 21h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        </Icon>
      </button>
    </fieldset>
  );
}

/** The full Component palette, popped up from the toolbar; Escape closes it. */
export function ComponentTray({
  models,
  place,
  onClose,
}: {
  models: readonly ComponentModelId[];
  place: (model: ComponentModelId) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return (
    <section className="pn tray pop" aria-label="All Components">
      <div className="sheet-h">
        <span className="pl">Components</span>
        <span className="lb">Drag onto the Workspace</span>
      </div>
      <div className="tray-grid">
        {models.map((model) => (
          <button
            key={model}
            type="button"
            className="kb"
            draggable
            data-model={model}
            onDragStart={startDrag(model)}
            onClick={placeFromKeyboard(place, model)}
          >
            <span className={darkCaps.has(model) ? "cap dk" : "cap"}>
              <Icon size={22} stroke={1.9}>
                {modelIcon[model]}
              </Icon>
            </span>
            {componentViews[model].name}
          </button>
        ))}
      </div>
    </section>
  );
}

/** A modal sheet over the Workspace; Escape or the scrim closes it. */
export function ProgramDialog({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return (
    <>
      <div className="scrim" aria-hidden="true" onClick={onClose} />
      <section
        className="pn dlg"
        role="dialog"
        aria-modal="true"
        aria-label="Program"
      >
        <div className="sheet-h">
          <span className="pl">Program</span>
          <button
            type="button"
            className="ib"
            aria-label="Close"
            data-tip="Close"
            onClick={onClose}
          >
            <Icon size={22} stroke={1.9}>
              {closeIcon}
            </Icon>
          </button>
        </div>
        {children}
      </section>
    </>
  );
}
