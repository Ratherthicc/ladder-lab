import Link from "next/link";
import type { ReactNode } from "react";

/** The header and full-height column shared by the Workspace pages. */
export function PageFrame({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto box-border flex h-svh w-full max-w-400 flex-col gap-4 px-[clamp(12px,1.4vw,20px)] pt-5 pb-5">
      <header className="flex flex-wrap items-baseline justify-between gap-4">
        <Link
          href="/"
          className="display-face text-[22px] no-underline hover:text-ink-muted"
        >
          LADDERLAB
        </Link>
        <div className="flex flex-wrap items-baseline gap-4">
          {aside}
          <h1 className="m-0 font-semibold text-[15px] text-ink-muted">
            {title}
          </h1>
        </div>
      </header>
      {children}
    </div>
  );
}
