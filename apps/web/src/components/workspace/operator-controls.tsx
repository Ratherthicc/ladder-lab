/**
 * The parts of a Component a Guest operates while the Simulation runs. They carry React Flow's
 * `nodrag` class so operating one never moves its Component.
 */
import type { ComponentAction } from "@ladderlab/sim-engine";
import type * as React from "react";
import { useRef } from "react";
import {
  grab,
  type Hold,
  type HoldChange,
  isOperatingKey,
  letGo,
  noHold,
} from "./controls";

type Operate = (action: ComponentAction) => void;

/** Keeps React Flow from treating Space and Enter on a control as selecting its Component. */
function operatingKey(event: React.KeyboardEvent): boolean {
  if (!isOperatingKey(event.key)) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

/** Operating a Component leaves the selection alone, so an open Program editor stays open while the Guest tests it. */
function keepSelection(event: React.MouseEvent) {
  event.stopPropagation();
}

/** A push button set into its key cap; its icon glows in `colour` while held. */
export function PushButtonCap({
  label,
  colour,
  pressed,
  operate,
  children,
}: {
  label: string;
  colour: "green" | "red";
  pressed: boolean;
  operate: Operate | undefined;
  children: React.ReactNode;
}) {
  const hold = useRef<Hold>(noHold);
  const apply = (change: HoldChange) => {
    hold.current = change.hold;
    if (change.action) operate?.(change.action);
  };
  const releasePointer = () => apply(letGo(hold.current, "pointer"));
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={!operate}
      className={`key-well nodrag nopan ${colour}${pressed ? " pressed" : ""} focus-visible:outline-2 focus-visible:outline-focus`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        apply(grab(hold.current, "pointer"));
      }}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onKeyDown={(event) => {
        if (operatingKey(event)) apply(grab(hold.current, "key"));
      }}
      onKeyUp={(event) => {
        if (operatingKey(event)) apply(letGo(hold.current, "key"));
      }}
      onBlur={() => apply(letGo(hold.current, "key"))}
      onClick={keepSelection}
    >
      {children}
    </button>
  );
}

export function SelectorKnob({
  label,
  on,
  operate,
}: {
  label: string;
  on: boolean;
  operate: Operate | undefined;
}) {
  const toggle = () => operate?.({ type: "toggle" });
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={!operate}
      className="key-knob nodrag nopan focus-visible:outline-2 focus-visible:outline-focus"
      onClick={(event) => {
        keepSelection(event);
        toggle();
      }}
      onKeyDown={(event) => {
        if (operatingKey(event) && !event.repeat) toggle();
      }}
      onKeyUp={operatingKey}
    >
      <span aria-hidden="true" className="key-knob-bulge" />
    </button>
  );
}

/** The Controller's RUN/STOP switch; STOP turns its outputs off until it runs again. */
export function RunStopSwitch({
  label,
  running,
  operate,
}: {
  label: string;
  running: boolean;
  operate: Operate | undefined;
}) {
  const toggle = () => operate?.({ type: running ? "stop" : "run" });
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={running}
      disabled={!operate}
      className="run-stop nodrag nopan focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-3"
      onClick={(event) => {
        keepSelection(event);
        toggle();
      }}
      onKeyDown={(event) => {
        if (operatingKey(event) && !event.repeat) toggle();
      }}
      onKeyUp={operatingKey}
    >
      <span aria-hidden="true" className="run-stop-thumb" />
      <span aria-hidden="true" className="run-stop-legend for-run">
        RUN
      </span>
      <span aria-hidden="true" className="run-stop-legend for-stop">
        STOP
      </span>
    </button>
  );
}
