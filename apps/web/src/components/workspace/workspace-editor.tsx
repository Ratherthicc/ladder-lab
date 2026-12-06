"use client";

import type {
  ComponentModelId,
  NetState,
  UpdateWorkspaceResult,
  Workspace,
} from "@ladderlab/sim-engine";
import {
  ConnectionMode,
  type Edge,
  type EdgeChangeset,
  type IsValidConnection,
  type NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@xyflow/react/dist/base.css";
import { Redo2, Undo2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogActions,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { faults, wireNets } from "@/lib/workspace/circuit";
import {
  connect,
  deleteComponent,
  disconnect,
  emptyWorkspace,
  moveComponent,
  placeComponent,
  setProgram,
} from "@/lib/workspace/document";
import { isChanged } from "@/lib/workspace/download";
import { openGuestWorkspaceStore } from "@/lib/workspace/guest-store";
import { historyShortcut } from "@/lib/workspace/history-shortcut";
import { emptyProgram } from "@/lib/workspace/program";
import type { RejectionReason, WorkspaceStore } from "@/lib/workspace/store";
import { type ComponentNode, ComponentNodeView } from "./component-node";
import { liveBlocksOf, ProgramEditor } from "./program-editor";
import {
  type EditMode,
  useWorkspaceSimulation,
} from "./use-workspace-simulation";
import { componentViews } from "./views";
import "./workspace-editor.css";

const nodeTypes = { component: ComponentNodeView };

const palette: readonly ComponentModelId[] = [
  "power-supply-24v",
  "controller",
  "lamp",
  "push-button",
  "push-button-nc",
  "selector-switch",
];

const deleteKeys = ["Backspace", "Delete"];

/** Spreads Components placed in a row so they don't land exactly on top of each other. */
const placementStagger = 24;

const guestRejectionDetail: Record<RejectionReason, string> = {
  invalid:
    "It was kept in this browser as a backup, and the editor started empty.",
  "unsupported-version":
    "It was saved by a different version of LadderLab. It was kept in this browser as a backup, and the editor started empty.",
};

const rejectionToastMs = 6000;

const netClass: Record<NetState | "unknown", string> = {
  "+24V": "net-24v",
  "0V": "net-0v",
  floating: "net-floating",
  short: "net-short",
  unknown: "",
};

function portOf(node: string, handle: string | null | undefined) {
  return { component: node, port: handle ?? "" };
}

type EditorProps = {
  /** Called once, after mount, so it may touch browser-only storage. */
  openStore: () => WorkspaceStore;
  /** What happened to a saved document that couldn't be opened. */
  rejectionDetail: Record<RejectionReason, string>;
};

function Editor({ openStore, rejectionDetail }: EditorProps) {
  const {
    workspace,
    snapshot,
    edit: editSimulation,
    operate,
    undo: undoSimulation,
    redo: redoSimulation,
    canUndo,
    canRedo,
    restart,
    downloaded,
    downloadResults,
    download,
    loadRejection,
    dismissLoadRejection,
  } = useWorkspaceSimulation(openStore);
  const [rejection, setRejection] = useState<{ message: string }>();
  const report = useCallback((result: UpdateWorkspaceResult) => {
    if (!result.ok) {
      setRejection({
        message: result.errors.map((e) => e.message).join(" "),
      });
    }
  }, []);
  const edit = useCallback(
    (change: (workspace: Workspace) => Workspace, mode?: EditMode) =>
      report(editSimulation(change, mode)),
    [editSimulation, report],
  );
  const undo = useCallback(
    () => report(undoSimulation()),
    [undoSimulation, report],
  );
  const redo = useCallback(
    () => report(redoSimulation()),
    [redoSimulation, report],
  );
  const clear = () => edit(emptyWorkspace);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step = historyShortcut(event);
      if (!step) return;
      event.preventDefault();
      if (step === "undo") undo();
      else redo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);
  useEffect(() => {
    if (rejection === undefined) return;
    const timer = setTimeout(() => setRejection(undefined), rejectionToastMs);
    return () => clearTimeout(timer);
  }, [rejection]);
  const { screenToFlowPosition } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  const placedCount = useRef(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const dragStepTaken = useRef(false);

  useEffect(() => {
    const ids = new Set([
      ...workspace.components.map((c) => c.id),
      ...workspace.wires.map((w) => w.id),
    ]);
    setSelected((current) =>
      [...current].every((id) => ids.has(id))
        ? current
        : new Set([...current].filter((id) => ids.has(id))),
    );
  }, [workspace]);

  const nodes = useMemo(
    (): ComponentNode[] =>
      workspace.components.map((component) => {
        const model = component.model as ComponentModelId;
        const view = componentViews[model];
        return {
          id: component.id,
          type: "component",
          position: component.position,
          width: view.width,
          height: view.height,
          selected: selected.has(component.id),
          data: {
            model,
            snapshot: snapshot?.components[component.id],
            operate,
            programChanged: isChanged(
              component.program,
              downloaded[component.id],
            ),
          },
        };
      }),
    [workspace.components, snapshot, selected, operate, downloaded],
  );

  const selectedController = workspace.components.find(
    (c) => c.model === "controller" && selected.has(c.id),
  );

  const nets = useMemo(
    () => wireNets(workspace, snapshot),
    [workspace, snapshot],
  );
  const faulted = useMemo(() => faults(snapshot), [snapshot]);

  const edges = useMemo(
    (): Edge[] =>
      workspace.wires.map((wire) => ({
        id: wire.id,
        source: wire.from.component,
        sourceHandle: wire.from.port,
        target: wire.to.component,
        targetHandle: wire.to.port,
        type: "smoothstep",
        className: `workspace-wire ${netClass[nets[wire.id] ?? "unknown"]}`,
        selected: selected.has(wire.id),
      })),
    [workspace.wires, nets, selected],
  );

  const updateSelection = useCallback(
    (changes: Iterable<{ id: string; type: string; selected?: boolean }>) => {
      setSelected((current) => {
        let next: Set<string> | undefined;
        for (const change of changes) {
          if (change.type !== "select" && change.type !== "remove") continue;
          next ??= new Set(current);
          if (change.type === "select" && change.selected) next.add(change.id);
          else next.delete(change.id);
        }
        return next ?? current;
      });
    },
    [],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<ComponentNode>) => {
      let positioned = false;
      let moved = false;
      let dragging = false;
      for (const change of changes) {
        if (change.type !== "position") continue;
        positioned = true;
        moved ||= change.position !== undefined;
        dragging ||= change.dragging === true;
      }
      const mode: EditMode =
        moved && dragStepTaken.current ? "amend" : "record";
      if (positioned) {
        dragStepTaken.current = dragging && (moved || dragStepTaken.current);
      }
      edit((current) => {
        let next: Workspace = current;
        for (const change of changes) {
          if (change.type === "position" && change.position) {
            next = moveComponent(next, change.id, change.position);
          } else if (change.type === "remove") {
            next = deleteComponent(next, change.id);
          }
        }
        return next;
      }, mode);
      updateSelection(changes);
    },
    [edit, updateSelection],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset) => {
      edit((current) => {
        let next: Workspace = current;
        for (const change of changes) {
          if (change.type === "remove") next = disconnect(next, change.id);
        }
        return next;
      });
      updateSelection(changes);
    },
    [edit, updateSelection],
  );

  const onConnect = useCallback(
    (connection: {
      source: string;
      sourceHandle?: string | null;
      target: string;
      targetHandle?: string | null;
    }) => {
      edit((current) => {
        const result = connect(
          current,
          portOf(connection.source, connection.sourceHandle),
          portOf(connection.target, connection.targetHandle),
        );
        return result.ok ? result.workspace : current;
      });
    },
    [edit],
  );

  const isValidConnection = useCallback<IsValidConnection>(
    (connection) =>
      connect(
        workspace,
        portOf(connection.source, connection.sourceHandle),
        portOf(connection.target, connection.targetHandle),
      ).ok,
    [workspace],
  );

  const place = (model: ComponentModelId) => {
    const view = componentViews[model];
    const rect = canvasRef.current?.getBoundingClientRect();
    const centre = rect
      ? screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        })
      : { x: 0, y: 0 };
    const stagger = (placedCount.current++ % 6) * placementStagger;
    edit(
      (current) =>
        placeComponent(current, model, {
          x: Math.round(centre.x - view.width / 2 + stagger),
          y: Math.round(centre.y - view.height / 2 + stagger),
        }).workspace,
    );
  };

  const deleteSelected = () => {
    edit((current) => {
      let next = current;
      for (const id of selected) {
        next = deleteComponent(disconnect(next, id), id);
      }
      return next;
    });
    setSelected(new Set());
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="m-0 rounded-panel border border-amber-lo bg-chip-amber px-4 py-2 text-[14px] text-amber-ink min-[900px]:hidden">
        The Workspace editor works best on a larger screen.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-[14px] text-ink-muted">Add</span>
        {palette.map((model) => (
          <Button key={model} onClick={() => place(model)}>
            {componentViews[model].name}
          </Button>
        ))}
        <span className="flex-1" />
        <Button
          size="icon"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 aria-hidden="true" />
        </Button>
        <Button disabled={selected.size === 0} onClick={deleteSelected}>
          Delete
        </Button>
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button />}
            disabled={
              workspace.components.length === 0 && workspace.wires.length === 0
            }
          >
            Clear
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Clear the Workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every Component and Wire. You can bring them back
              with Undo.
            </AlertDialogDescription>
            <AlertDialogActions>
              <AlertDialogClose render={<Button />}>Cancel</AlertDialogClose>
              <AlertDialogClose
                render={<Button variant="attention" />}
                onClick={clear}
              >
                Clear Workspace
              </AlertDialogClose>
            </AlertDialogActions>
          </AlertDialogContent>
        </AlertDialog>
        <Button variant="primary" onClick={restart}>
          Restart
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div
          ref={canvasRef}
          className="workspace-canvas relative min-h-[420px] flex-1 overflow-hidden rounded-panel shadow-well corner-metal well-ground [--dot-pitch:24px] [--dot-size:1.2px]"
        >
          <ReactFlow
            aria-label="Workspace"
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={deleteKeys}
          />
          {(faulted.length > 0 ||
            rejection !== undefined ||
            loadRejection !== undefined) && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 flex max-w-110 flex-col gap-2">
              {loadRejection !== undefined && (
                <Toast
                  tone="fault"
                  title="Your saved Workspace couldn't be opened"
                  className="pointer-events-auto"
                  onDismiss={dismissLoadRejection}
                >
                  {rejectionDetail[loadRejection]}
                </Toast>
              )}
              {faulted.map((fault) => (
                <Toast
                  key={fault.component}
                  tone="fault"
                  title={`${fault.component} is in Fault`}
                  className="pointer-events-auto"
                >
                  {fault.explanation}
                </Toast>
              ))}
              {rejection !== undefined && (
                <Toast
                  tone="fault"
                  title="That change was undone"
                  className="pointer-events-auto"
                  onDismiss={() => setRejection(undefined)}
                >
                  {rejection.message}
                </Toast>
              )}
            </div>
          )}
        </div>
        {selectedController && (
          <div className="flex w-[min(460px,45%)] min-w-80 flex-col">
            <ProgramEditor
              controllerId={selectedController.id}
              program={selectedController.program}
              changed={isChanged(
                selectedController.program,
                downloaded[selectedController.id],
              )}
              result={downloadResults[selectedController.id]}
              live={liveBlocksOf(snapshot?.components[selectedController.id])}
              onChange={(change) =>
                edit((current) => {
                  const controller = current.components.find(
                    (c) => c.id === selectedController.id,
                  );
                  return setProgram(
                    current,
                    selectedController.id,
                    change(controller?.program ?? emptyProgram()),
                  );
                })
              }
              onDownload={() => download(selectedController.id)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The Workspace editor: place, move and wire Components while the Simulation runs. Without props
 * it edits the Guest's Workspace in this browser.
 */
export function WorkspaceEditor({
  openStore = openGuestWorkspaceStore,
  rejectionDetail = guestRejectionDetail,
}: Partial<EditorProps>) {
  return (
    <ReactFlowProvider>
      <Editor openStore={openStore} rejectionDetail={rejectionDetail} />
    </ReactFlowProvider>
  );
}
