"use client";

import { useEffect, useState } from "react";
import { clearHoldMs, startsClearHold } from "@/lib/workspace/clear-shortcut";
import { Icon } from "./model-icon";
import "./clear-workspace.css";

/** How long a released hold takes to drain back to nothing. */
const drainMs = 350;

/** Matches `clear-hold-out`, so the meter has faded before the dialog lifts in. */
const exitMs = 180;

const beats = 3;

/** One beat's arc on the meter's ring, with a gap either side. */
const ring = { r: 66, circumference: 2 * Math.PI * 66, gapDeg: 12 };
const beatLength = ring.circumference * ((360 / beats - ring.gapDeg) / 360);

export const trashIcon = (
  <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
);

/**
 * Holding Escape for `clearHoldMs` dims the Workspace in three beats around a trash ring, then
 * calls `onComplete`. Letting go early drains it back.
 */
export function ClearHold({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let holding = false;
    let value = 0;
    let last = 0;
    let frame = 0;
    const tick = (now: number) => {
      const step = now - last;
      last = now;
      value = Math.min(
        1,
        Math.max(0, value + (holding ? step / clearHoldMs : -step / drainMs)),
      );
      setProgress(value);
      if (value >= 1) {
        holding = false;
        setDone(true);
      } else if (holding || value > 0) {
        frame = requestAnimationFrame(tick);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!startsClearHold(event)) return;
      if (value >= 1) value = 0;
      holding = true;
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const release = (event?: KeyboardEvent) => {
      if (!event || event.key === "Escape") holding = false;
    };
    const onBlur = () => release();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", onBlur);
      cancelAnimationFrame(frame);
      setProgress(0);
      setDone(false);
    };
  }, [enabled]);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => {
      setDone(false);
      setProgress(0);
      onComplete();
    }, exitMs);
    return () => clearTimeout(timer);
  }, [done, onComplete]);

  if (progress === 0 && !done) return null;
  const beat = Math.min(beats, Math.floor(progress * beats));
  const dim = done ? 1 : Math.ceil(progress * beats - 0.001) / beats;
  const appear = 1 - (1 - Math.min(1, progress * 4)) ** 3;
  return (
    <>
      <div className="clear-dim" aria-hidden="true" style={{ opacity: dim }} />
      <div
        className={done ? "clear-hold leaving" : "clear-hold"}
        role="progressbar"
        aria-label="Hold Esc to clear the Workspace"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        style={{ opacity: appear, scale: 0.8 + 0.2 * appear }}
      >
        <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true">
          {Array.from({ length: beats }, (_, i) => {
            const fill = Math.max(0, Math.min(1, progress * beats - i));
            const rotate = `rotate(${-90 + (i * 360) / beats + ring.gapDeg / 2} 74 74)`;
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: the beats never reorder
              <g key={i} transform={rotate}>
                <circle
                  className="track"
                  cx="74"
                  cy="74"
                  r={ring.r}
                  strokeDasharray={`${beatLength} ${ring.circumference}`}
                />
                <circle
                  className="fill"
                  cx="74"
                  cy="74"
                  r={ring.r}
                  strokeDasharray={`${beatLength * fill} ${ring.circumference}`}
                />
              </g>
            );
          })}
        </svg>
        <div
          key={beat}
          className={beat > 0 && beat < beats ? "disc beat" : "disc"}
        >
          <span className={progress > 0.85 && !done ? "can shake" : "can"}>
            <Icon size={38} stroke={2}>
              {trashIcon}
            </Icon>
          </span>
        </div>
      </div>
    </>
  );
}

/** Asks before clearing the Workspace; the tip teaches the Esc hold to anyone who used the button. */
export function ClearDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);
  return (
    <>
      <div className="scrim" aria-hidden="true" onClick={onCancel} />
      <section
        className="clear-dlg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="clear-dlg-title"
        aria-describedby="clear-dlg-desc"
      >
        <div className="badge" aria-hidden="true">
          <Icon size={28} stroke={2}>
            {trashIcon}
          </Icon>
        </div>
        <h2 id="clear-dlg-title">Clear this Workspace?</h2>
        <p id="clear-dlg-desc">
          This removes every Component, Wire and the Program.
        </p>
        <div className="actions">
          {/* biome-ignore lint/a11y/noAutofocus: the safe choice takes focus so Enter can't clear by accident */}
          <button type="button" className="keep" autoFocus onClick={onCancel}>
            Keep my work
          </button>
          <button type="button" className="clear" onClick={onConfirm}>
            Clear Workspace
          </button>
        </div>
        <p className="tip">
          Tip: hold <kbd>Esc</kbd> for 2 seconds to open this.
        </p>
      </section>
    </>
  );
}
