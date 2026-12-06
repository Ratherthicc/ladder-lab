"use client";

import { createWorkspace, listWorkspacesQueryKey } from "@ladderlab/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogActions,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useCurrentAccount } from "@/hooks/use-current-account";
import {
  createGuestHandoff,
  type GuestHandoff,
  keptWorkspaceName,
} from "@/lib/workspace/guest-handoff";
import { openGuestWorkspaceStore } from "@/lib/workspace/guest-store";

/** The handoff for this browser's Guest Workspace; call it only in the browser. */
export function openGuestHandoff(): GuestHandoff {
  return createGuestHandoff(
    openGuestWorkspaceStore(),
    async (name, workspace) => {
      const { data } = await createWorkspace({
        body: { name, document: workspace },
        throwOnError: true,
      });
      return data.id;
    },
  );
}

/** Pages that sign a person in, where the question would interrupt; /verify-email saves on its own. */
const quietPaths = ["/sign-in", "/sign-up", "/verify-email"];

type Phase = "asking" | "saving" | "failed";

/**
 * Asks a signed-in Learner whether to keep a Guest Workspace left in this browser, at most once
 * per Account and visit. It could be someone else's on a shared computer, so it is never kept
 * without asking.
 */
export function GuestHandoffPrompt() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const accountId = useCurrentAccount().data?.id;
  const quiet = quietPaths.includes(pathname);
  const checkedFor = useRef<string | null>(null);
  const [handoff, setHandoff] = useState<GuestHandoff | null>(null);
  const [phase, setPhase] = useState<Phase>("asking");

  useEffect(() => {
    if (!accountId || quiet || checkedFor.current === accountId) return;
    checkedFor.current = accountId;
    const found = openGuestHandoff();
    void found.pending().then((workspace) => {
      if (workspace) setHandoff(found);
    });
  }, [accountId, quiet]);

  if (!handoff) return null;

  const close = () => {
    setHandoff(null);
    setPhase("asking");
  };

  const keep = async () => {
    setPhase("saving");
    const result = await handoff.keep(keptWorkspaceName);
    if (result.status === "failed") {
      setPhase("failed");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: listWorkspacesQueryKey() });
    close();
  };

  const decline = async () => {
    await handoff.decline();
    close();
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && close()}>
      <AlertDialogContent>
        <AlertDialogTitle>
          Keep the Workspace you built on this device?
        </AlertDialogTitle>
        <AlertDialogDescription>
          Keeping it saves it to your Account as a new Workspace named “
          {keptWorkspaceName}”. If you don't keep it, it will be deleted from
          this browser.
        </AlertDialogDescription>
        {phase === "failed" && (
          <p className="m-0 text-sm text-destructive">
            It couldn't be saved. It stays in this browser, so you can try again
            now or on your next visit.
          </p>
        )}
        <AlertDialogActions>
          {phase === "failed" ? (
            <Button onClick={close}>Ask me later</Button>
          ) : (
            <Button
              variant="attention"
              disabled={phase === "saving"}
              onClick={decline}
            >
              Don't keep, delete it
            </Button>
          )}
          <Button
            variant="primary"
            disabled={phase === "saving"}
            onClick={keep}
          >
            {phase === "saving"
              ? "Saving…"
              : phase === "failed"
                ? "Try again"
                : "Keep it"}
          </Button>
        </AlertDialogActions>
      </AlertDialogContent>
    </AlertDialog>
  );
}
