import { cn } from "cn";
import type * as React from "react";

type LampState = "on" | "off" | "attention" | "fault" | "empty";

const lampFill: Record<LampState, string> = {
  on: "bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--pilot-green)_45%,var(--pilot-green-deep))]",
  off: "bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--lamp-off)_45%,var(--lamp-off-deep))]",
  attention:
    "bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--amber)_45%,var(--amber-deep))]",
  fault:
    "bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--stop-red)_45%,var(--stop-red-deep))]",
  empty:
    "border-[rgb(46_40_33/0.22)] bg-(--lamp-empty) shadow-[inset_0_1px_2px_rgb(46_40_33/0.18)]",
};

/** A panel lamp. Without `label` it is decorative and hidden from assistive tech. */
function PilotLight({
  className,
  state = "off",
  size = 12,
  label,
  style,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  state?: LampState;
  size?: number;
  label?: string;
}) {
  return (
    <span
      data-slot="pilot-light"
      data-state={state}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      className={cn(
        "inline-block flex-none rounded-full border border-[rgb(46_40_33/0.324)] shadow-[inset_0_-2px_2px_rgb(46_40_33/0.18),inset_0_2px_2px_rgb(255_255_255/0.6)]",
        lampFill[state],
        className,
      )}
      style={{ width: size, height: size, ...style }}
      {...props}
    />
  );
}

export { PilotLight, type LampState };
