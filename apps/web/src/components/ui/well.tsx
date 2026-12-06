import { cn } from "cn";
import type * as React from "react";

/** Recessed stage inside a Panel or card where live Components sit. */
function Well({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="well"
      className={cn(
        "flex flex-col gap-7 rounded-panel px-6 py-7 shadow-well corner-metal well-ground [--dot-pitch:36px] [--dot-size:1.5px]",
        className,
      )}
      {...props}
    />
  );
}

function WellRule({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="well-rule"
      role="presentation"
      className={cn("h-px bg-divider", className)}
      {...props}
    />
  );
}

export { Well, WellRule };
