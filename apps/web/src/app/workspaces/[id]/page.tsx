import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedWorkspaceEditor } from "@/components/workspaces/saved-workspace-editor";

export const metadata: Metadata = { title: "Workspace · LadderLab" };

export default function SavedWorkspacePage() {
  return (
    <Suspense>
      <SavedWorkspaceEditor />
    </Suspense>
  );
}
