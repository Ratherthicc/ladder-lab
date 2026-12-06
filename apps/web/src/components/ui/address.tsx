import { cn } from "cn";
import type * as React from "react";

/** An I/O Address as the Controller writes it (`%I0.0`), set inline in running text. */
function Address({ className, ...props }: React.ComponentProps<"code">) {
  return (
    <code
      data-slot="address"
      className={cn(
        "rounded-lcd border border-[rgb(45_121_64/0.28)] bg-chip-green px-2 py-px font-mono corner-metal",
        className,
      )}
      {...props}
    />
  );
}

export { Address };
