import { cn } from "cn";
import type * as React from "react";
import { Plate } from "@/components/ui/plate";

const screwPositions = [
  "top-2.5 left-2.5",
  "top-2.5 right-2.5",
  "bottom-2.5 left-2.5",
  "bottom-2.5 right-2.5",
];

/** A screwed-on cabinet Panel: the top surface every page section is built on. */
function Panel({
  className,
  plate,
  title,
  titleAs: Heading = "h2",
  flush = false,
  screws = true,
  children,
  ...props
}: React.ComponentProps<"section"> & {
  plate?: React.ReactNode;
  title?: React.ReactNode;
  titleAs?: "h2" | "h3";
  /** No padding, clipped: for a Panel that holds a Workspace edge to edge. */
  flush?: boolean;
  screws?: boolean;
}) {
  return (
    <section
      data-slot="panel"
      className={cn(
        "relative rounded-panel border border-panel-edge bg-linear-to-b from-panel-top to-panel-bottom shadow-panel corner-metal",
        flush ? "overflow-hidden" : "p-8",
        className,
      )}
      {...props}
    >
      {screws &&
        screwPositions.map((position) => (
          <span
            key={position}
            aria-hidden="true"
            className={cn(
              "absolute size-3 rounded-full bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--screw-mid)_60%,var(--screw-rim))] shadow-[inset_0_0_0_1px_rgb(46_40_33/0.216)]",
              position,
            )}
          />
        ))}
      {title && (
        <div className="mb-6 flex items-baseline gap-3">
          {plate && <Plate>{plate}</Plate>}
          <Heading className="m-0 display-face text-[21.8px] text-graphite">
            {title}
          </Heading>
        </div>
      )}
      {children}
    </section>
  );
}

export { Panel };
