import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceEditor } from "@/components/workspace/workspace-editor";

export const metadata: Metadata = { title: "Workspace · LadderLab" };

/** Open to Guests: nothing here needs an Account, and the Workspace is kept in this browser. */
export default function WorkspacePage() {
  return (
    <div className="mx-auto box-border flex h-svh w-full max-w-400 flex-col gap-4 px-[clamp(12px,1.4vw,20px)] pt-5 pb-5">
      <header className="flex flex-wrap items-baseline justify-between gap-4">
        <Link
          href="/"
          className="display-face text-[22px] no-underline hover:text-ink-muted"
        >
          LADDERLAB
        </Link>
        <h1 className="m-0 font-semibold text-[15px] text-ink-muted">
          Workspace
        </h1>
      </header>
      <WorkspaceEditor />
    </div>
  );
}
