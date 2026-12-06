"use client";

import {
  createWorkspaceMutation,
  deleteWorkspaceMutation,
  listWorkspacesOptions,
  listWorkspacesQueryKey,
  updateWorkspaceMutation,
  type WorkspaceSummary,
} from "@ladderlab/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { apiErrorMessage } from "@/lib/api-error";

const updatedFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function useRefreshList() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: listWorkspacesQueryKey() });
}

function NewWorkspaceForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const create = useMutation({
    ...createWorkspaceMutation(),
    onSuccess: (workspace) => router.push(`/workspaces/${workspace.id}`),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ body: { name: name.trim() || "Untitled Workspace" } });
  };

  return (
    <form className="flex flex-wrap items-center gap-3" onSubmit={submit}>
      <Input
        aria-label="Name of the new Workspace"
        placeholder="Untitled Workspace"
        maxLength={100}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="h-12 max-w-80 bg-white"
      />
      <Button
        type="submit"
        variant="primary"
        disabled={create.isPending || create.isSuccess}
      >
        {create.isPending ? "Creating…" : "New Workspace"}
      </Button>
      {create.isError && (
        <p className="m-0 text-sm text-destructive">
          {apiErrorMessage(create.error)}
        </p>
      )}
    </form>
  );
}

function WorkspaceRow({ workspace }: { workspace: WorkspaceSummary }) {
  const refresh = useRefreshList();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(workspace.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const rename = useMutation({
    ...updateWorkspaceMutation(),
    onSuccess: async () => {
      await refresh();
      setRenaming(false);
    },
  });
  const remove = useMutation({
    ...deleteWorkspaceMutation(),
    onSuccess: refresh,
  });
  const path = { workspace_id: workspace.id };

  const submitRename = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === "") return;
    rename.mutate({ path, body: { name: name.trim() } });
  };

  const error = rename.error ?? remove.error;

  return (
    <li className="flex flex-wrap items-center gap-3 border-rule border-b py-3 last:border-b-0">
      {renaming ? (
        <form
          className="flex flex-1 flex-wrap items-center gap-3"
          onSubmit={submitRename}
        >
          <Input
            aria-label={`New name for ${workspace.name}`}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-12 max-w-80 bg-white"
            autoFocus
          />
          <Button type="submit" variant="primary" disabled={rename.isPending}>
            Save name
          </Button>
          <Button
            onClick={() => {
              setName(workspace.name);
              setRenaming(false);
            }}
          >
            Cancel
          </Button>
        </form>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 flex-col">
            <Link
              href={`/workspaces/${workspace.id}`}
              className="truncate font-semibold text-[17px] text-graphite underline-offset-4 hover:underline"
            >
              {workspace.name}
            </Link>
            <span className="text-[14px] text-ink-muted">
              Changed {updatedFormat.format(new Date(workspace.updated_at))}
            </span>
          </div>
          <Button onClick={() => setRenaming(true)}>Rename</Button>
          {confirmingDelete ? (
            <>
              <Button
                variant="attention"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ path })}
              >
                {remove.isPending ? "Deleting…" : "Delete for good"}
              </Button>
              <Button onClick={() => setConfirmingDelete(false)}>Keep</Button>
            </>
          ) : (
            <Button onClick={() => setConfirmingDelete(true)}>Delete</Button>
          )}
        </>
      )}
      {error && (
        <p className="m-0 basis-full text-sm text-destructive">
          {apiErrorMessage(error)}
        </p>
      )}
    </li>
  );
}

/** The signed-in Learner's saved Workspaces, with create, rename and delete. */
export function WorkspaceList() {
  const workspaces = useQuery(listWorkspacesOptions());

  return (
    <Panel title="Workspaces" plate="Saved">
      <div className="flex flex-col gap-6">
        <NewWorkspaceForm />
        {workspaces.isPending && <p className="m-0 text-ink-muted">Loading…</p>}
        {workspaces.isError && (
          <p className="m-0 text-sm text-destructive">
            {apiErrorMessage(workspaces.error)}{" "}
            <Link
              href="/sign-in?next=/workspaces"
              className="underline underline-offset-4"
            >
              Sign in again
            </Link>
          </p>
        )}
        {workspaces.data?.length === 0 && (
          <p className="m-0 text-ink-muted">
            No Workspaces yet. Name one above to start building.
          </p>
        )}
        {workspaces.data && workspaces.data.length > 0 && (
          <ul className="m-0 list-none p-0">
            {workspaces.data.map((workspace) => (
              <WorkspaceRow key={workspace.id} workspace={workspace} />
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
