import type { Metadata } from "next";
import { WorkspaceEditor } from "@/components/workspace/workspace-editor";
import { PageFrame } from "@/components/workspaces/page-frame";

export const metadata: Metadata = { title: "Workspace · LadderLab" };

/**
 * The Guest editor, kept in this browser. Signed-in Learners are sent to `/workspaces` by
 * proxy.ts, so their Workspaces are saved to their Account instead.
 */
export default function WorkspacePage() {
  return (
    <PageFrame title="Workspace">
      <WorkspaceEditor />
    </PageFrame>
  );
}
