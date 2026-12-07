"use client";

import {
  getWorkspaceOptions,
  updateWorkspace,
  type WorkspaceResponse,
} from "@ladderlab/api-client";
import type { Workspace } from "@ladderlab/sim-engine";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import type { SaveStatus } from "@/components/workspace/workspace-chrome";
import { WorkspaceEditor } from "@/components/workspace/workspace-editor";
import { apiErrorMessage } from "@/lib/api-error";
import { createApiWorkspaceStore } from "@/lib/workspace/api-store";
import type { RejectionReason } from "@/lib/workspace/store";
import { PageFrame } from "./page-frame";

const rejectionDetail: Record<RejectionReason, string> = {
  invalid:
    "It holds something this version of LadderLab doesn't recognise, so the editor started empty. Your first change replaces the saved version.",
  "unsupported-version":
    "It was saved by a newer version of LadderLab. Reload the page to get the newest version. Nothing you change here is saved, so the Workspace stays as it was.",
};

type SaveState = "idle" | "saved" | "saving" | "failed";

const saveStatus: Record<SaveState, SaveStatus> = {
  idle: { label: "Saved", detail: "Saved to your Account", tone: "on" },
  saved: {
    label: "All changes saved",
    detail: "Saved to your Account",
    tone: "on",
  },
  saving: { label: "Saving…", detail: "Saving to your Account", tone: "off" },
  failed: {
    label: "Not saved",
    detail: "Check your connection; the next change tries again.",
    tone: "fault",
  },
};

function Editor({ saved }: { saved: WorkspaceResponse }) {
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const openStore = useCallback(
    () =>
      createApiWorkspaceStore(saved.document, async (workspace: Workspace) => {
        setSaveState("saving");
        try {
          await updateWorkspace({
            path: { workspace_id: saved.id },
            body: { document: workspace },
            throwOnError: true,
            keepalive: true,
          });
          setSaveState("saved");
        } catch (error) {
          setSaveState("failed");
          throw error;
        }
      }),
    [saved],
  );

  return (
    <main className="h-svh">
      <WorkspaceEditor
        openStore={openStore}
        rejectionDetail={rejectionDetail}
        title={saved.name}
        backHref="/workspaces"
        status={saveStatus[saveState]}
        guest={false}
      />
    </main>
  );
}

/**
 * Opens one of the Learner's saved Workspaces. The editor mounts only once the document has
 * arrived, so a failed request can't start an empty editor that would save over it.
 */
export function SavedWorkspaceEditor() {
  const { id } = useParams<{ id: string }>();
  const saved = useQuery({
    ...getWorkspaceOptions({ path: { workspace_id: id } }),
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });

  if (saved.data) return <Editor key={saved.data.id} saved={saved.data} />;

  return (
    <PageFrame title="Workspace">
      {saved.isPending ? (
        <p className="m-0 text-ink-muted">Opening the Workspace…</p>
      ) : (
        <p className="m-0 text-sm text-destructive">
          {apiErrorMessage(
            saved.error,
            "The Workspace couldn't be opened. Please try again.",
          )}{" "}
          <Link href="/workspaces" className="underline underline-offset-4">
            Back to your Workspaces
          </Link>
        </p>
      )}
    </PageFrame>
  );
}
