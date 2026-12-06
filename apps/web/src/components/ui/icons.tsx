import { cn } from "cn";
import type * as React from "react";

/**
 * Cabinet icons whose shapes differ from current lucide-react: the design system draws the
 * older, sharper glyphs, and each carries its own hover nudge inside a Button.
 */
type IconProps = React.ComponentProps<"svg">;

function Glyph({ className, children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

const pathNudge =
  "transition-transform duration-320 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:transition-none";

function PlayIcon({ className, ...props }: IconProps) {
  return (
    <Glyph
      fill="currentColor"
      className={cn(
        "origin-[45%_50%] group-hover/button:[transform:scale(1.16)_translateX(1px)]",
        className,
      )}
      {...props}
    >
      <polygon points="6 3 20 12 6 21 6 3" />
    </Glyph>
  );
}

function LogInIcon(props: IconProps) {
  const push = `${pathNudge} group-hover/button:translate-x-[2.5px]`;
  return (
    <Glyph {...props}>
      <path className={push} d="m10 17 5-5-5-5" />
      <path className={push} d="M15 12H3" />
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    </Glyph>
  );
}

function ListIcon(props: IconProps) {
  const pull = `${pathNudge} group-hover/button:-translate-x-0.5`;
  return (
    <Glyph {...props}>
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
      <path d="M3 6h.01" />
      <path className={pull} d="M8 12h13" style={{ transitionDelay: "40ms" }} />
      <path className={pull} d="M8 18h13" style={{ transitionDelay: "80ms" }} />
      <path className={pull} d="M8 6h13" />
    </Glyph>
  );
}

function CircleCheckIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </Glyph>
  );
}

export { CircleCheckIcon, ListIcon, LogInIcon, PlayIcon };
