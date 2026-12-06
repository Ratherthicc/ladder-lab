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

const capColour = {
  green:
    "bg-[radial-gradient(circle_at_35%_30%,var(--start-green-hi),var(--start-green)_55%,var(--start-green-lo))]",
  red: "bg-[radial-gradient(circle_at_35%_30%,#d8524d,var(--stop-red)_55%,var(--stop-red-deep))]",
};

export function PushButtonCap({
  label,
  colour,
  pressed,
  operate,
}: {
  label: string;
  colour: keyof typeof capColour;
  pressed: boolean;
  operate: Operate | undefined;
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
      className="nodrag nopan grid size-12 cursor-pointer place-items-center rounded-full border border-graphite/40 bg-linear-to-b from-screw-mid to-screw-rim shadow-[0_2px_3px_rgb(46_40_33/0.35)] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-3"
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
      <span
        aria-hidden="true"
        className={`size-9 rounded-full border border-graphite/30 transition-transform duration-75 ${capColour[colour]} ${
          pressed
            ? "translate-y-px scale-90 shadow-[inset_0_2px_3px_rgb(46_40_33/0.45)]"
            : "shadow-[0_2px_2px_rgb(46_40_33/0.35),inset_0_2px_2px_rgb(255_255_255/0.35)]"
        }`}
      />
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
      className="nodrag nopan grid size-12 cursor-pointer place-items-center rounded-full border border-graphite/40 bg-linear-to-b from-plate to-graphite shadow-[0_2px_3px_rgb(46_40_33/0.35)] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-3"
      onClick={(event) => {
        keepSelection(event);
        toggle();
      }}
      onKeyDown={(event) => {
        if (operatingKey(event) && !event.repeat) toggle();
      }}
      onKeyUp={operatingKey}
    >
      <span
        aria-hidden="true"
        className={`h-9 w-2.5 rounded-full bg-plate-ink shadow-[0_1px_1px_rgb(46_40_33/0.5)] transition-transform duration-100 ${
          on ? "rotate-45" : "-rotate-45"
        }`}
      />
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
      className="nodrag nopan flex cursor-pointer items-center gap-1 rounded-[6px] border border-graphite/40 bg-plate p-0.5 font-mono text-[9px] leading-none shadow-[0_1px_2px_rgb(46_40_33/0.35)] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-3"
      onClick={(event) => {
        keepSelection(event);
        toggle();
      }}
      onKeyDown={(event) => {
        if (operatingKey(event) && !event.repeat) toggle();
      }}
      onKeyUp={operatingKey}
    >
      <span
        aria-hidden="true"
        className={`rounded-[4px] px-1.5 py-1 ${running ? "bg-plate-ink text-plate" : "text-plate-ink/70"}`}
      >
        RUN
      </span>
      <span
        aria-hidden="true"
        className={`rounded-[4px] px-1.5 py-1 ${running ? "text-plate-ink/70" : "bg-plate-ink text-plate"}`}
      >
        STOP
      </span>
    </button>
  );
}
