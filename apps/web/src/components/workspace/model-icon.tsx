import type { ComponentModelId } from "@ladderlab/sim-engine";
import type * as React from "react";

/** The line icon each Component Model wears on its key cap in the toolbar, tray and Inspector. */
export const modelIcon: Record<ComponentModelId, React.ReactNode> = {
  "power-supply-24v": (
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  ),
  controller: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <rect x="9" y="9" width="6" height="6" />
      <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 15h3M1 9h3M1 15h3" />
    </>
  ),
  "push-button": (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  "push-button-nc": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M6 18 18 6" />
    </>
  ),
  "selector-switch": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12 17 7" />
    </>
  ),
  lamp: (
    <>
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6M10 22h4" />
    </>
  ),
};

/** A 24-unit stroke icon at `size` pixels. */
export function Icon({
  size,
  stroke = 2,
  children,
}: {
  size: number;
  stroke?: number;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
