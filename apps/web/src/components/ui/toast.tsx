import { cn } from "cn";
import { TriangleAlert, X } from "lucide-react";
import type * as React from "react";
import { CircleCheckIcon } from "@/components/ui/icons";

/** A friendly reaction to something the Learner did; `fault` tone always carries the warning icon. */
function Toast({
  className,
  tone = "success",
  title,
  children,
  onDismiss,
  ...props
}: Omit<React.ComponentProps<"output">, "title"> & {
  tone?: "success" | "fault";
  title: React.ReactNode;
  onDismiss?: () => void;
}) {
  const fault = tone === "fault";
  const Icon = fault ? TriangleAlert : CircleCheckIcon;
  return (
    <output
      data-slot="toast"
      className={cn(
        "flex items-start gap-3.5 rounded-toast border py-4 pr-3 pl-4 shadow-toast corner-metal",
        fault
          ? "border-toast-edge-fault bg-toast-surface-fault"
          : "border-toast-edge bg-toast-surface",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "flex size-10 flex-none items-center justify-center rounded-card shadow-[inset_0_1px_0_rgb(255_255_255/0.8)] corner-metal",
          fault
            ? "bg-toast-icon-well-fault text-stop-red-ink"
            : "bg-toast-icon-well text-start-green",
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="flex flex-1 flex-col gap-1 pt-px">
        <b className="font-semibold text-[16px] text-graphite">{title}</b>
        {children && (
          <span className="text-[15px] text-ink-body leading-normal">
            {children}
          </span>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="-mt-1.5 -mr-1 flex size-10 flex-none cursor-pointer items-center justify-center rounded-panel border-0 bg-transparent text-ink-muted corner-metal focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-1"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </output>
  );
}

export { Toast };
