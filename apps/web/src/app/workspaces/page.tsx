import type { Metadata } from "next";
import { PageFrame } from "@/components/workspaces/page-frame";
import { WorkspaceList } from "@/components/workspaces/workspace-list";

export const metadata: Metadata = { title: "Your Workspaces · LadderLab" };

export default function WorkspacesPage() {
  return (
    <PageFrame title="Your Workspaces">
      <WorkspaceList />
    </PageFrame>
  );
}
