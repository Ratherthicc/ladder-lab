import { cn } from "cn";
import type * as React from "react";

/** Engraved label plate, e.g. "PLC" or a Panel's number. */
function Plate({
  className,
  size = "md",
  ...props
}: React.ComponentProps<"span"> & { size?: "md" | "sm" }) {
  return (
    <span
      data-slot="plate"
      className={cn(
        "inline-block rounded-plate bg-plate px-2.5 py-0.75 font-mono text-plate-ink uppercase leading-[1.2] tracking-[0.1em] shadow-plate corner-metal",
        size === "sm" ? "text-[9.3px]" : "text-[10.2px]",
        className,
      )}
      {...props}
    />
  );
}

export { Plate };
