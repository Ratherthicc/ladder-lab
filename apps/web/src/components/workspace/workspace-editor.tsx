"use client";

import {
  type ComponentModelId,
  catalog,
  type NetState,
  type UpdateWorkspaceResult,
  type Workspace,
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
import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@xyflow/react/dist/base.css";
import { Toast } from "@/components/ui/toast";
import { faults, wireNets } from "@/lib/workspace/circuit";
import {
  connect,
  deleteComponent,
  disconnect,
  moveComponent,
  placeComponent,
  setProgram,
} from "@/lib/workspace/document";
import { isChanged } from "@/lib/workspace/download";
import { openGuestWorkspaceStore } from "@/lib/workspace/guest-store";
import { historyShortcut } from "@/lib/workspace/history-shortcut";
import { inspect } from "@/lib/workspace/inspect";
import { emptyProgram } from "@/lib/workspace/program";
import type { RejectionReason, WorkspaceStore } from "@/lib/workspace/store";
import { type ComponentNode, ComponentNodeView } from "./component-node";
import { Inspector, useInspected } from "./inspector";
import { liveBlocksOf, ProgramEditor } from "./program-editor";
import {
  type EditMode,
  useWorkspaceSimulation,
} from "./use-workspace-simulation";
import { componentViews } from "./views";
import {
  ComponentTray,
  GuestNotice,
  modelDragType,
  ProgramDialog,
  type SaveStatus,
  TitleBar,
  type Tool,
  Toolbar,
  ZoomControls,
} from "./workspace-chrome";
import "./workspace-editor.css";
import "./workspace-shell.css";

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

/** The attribution moves into the zoom corner's shadow; React Flow's MIT licence allows hiding it. */
const proOptions = { hideAttribution: true };

/** Spreads Components placed in a row so they don't land exactly on top of each other. */
const placementStagger = 24;

const guestRejectionDetail: Record<RejectionReason, string> = {
  invalid:
    "It was kept in this browser as a backup, and the editor started empty.",
  "unsupported-version":
    "It was saved by a different version of LadderLab. It was kept in this browser as a backup, and the editor started empty.",
};

const rejectionToastMs = 6000;

const guestStatus: SaveStatus = {
  label: "Saved on this device",
  detail: "Kept in this browser only",
  tone: "on",
};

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
  title: string;
  /** Where the Back button leads. */
  backHref: string;
  status: SaveStatus;
  /** Shows the notice that a Guest's Workspace stays in this browser. */
  guest: boolean;
};

function Editor({
  openStore,
  rejectionDetail,
  title,
  backHref,
  status,
  guest,
}: EditorProps) {
  const {
    workspace,
    snapshot,
    edit: editSimulation,
    operate,
    undo: undoSimulation,
    redo: redoSimulation,
    restart,
    running,
    setRunning,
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

  const inspectedId =
    selected.size === 1
      ? workspace.components.find((c) => selected.has(c.id))?.id
      : undefined;
  const { shown: shownId, leaving } = useInspected(inspectedId);
  const inspection = useMemo(() => {
    const component = workspace.components.find((c) => c.id === shownId);
    return component
      ? inspect(
          workspace,
          snapshot,
          componentViews[component.model as ComponentModelId].ports.map(
            (p) => p.name,
          ),
          component.id,
        )
      : undefined;
  }, [workspace, snapshot, shownId]);
  const inspectedController = workspace.components.find(
    (c) => c.model === "controller" && c.id === inspectedId,
  )?.id;
  const [programFor, setProgramFor] = useState<string>();
  const [programOpen, setProgramOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [tool, setTool] = useState<Tool>("select");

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

  const onDragOver = (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes(modelDragType)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const onDrop = (event: React.DragEvent) => {
    const model = event.dataTransfer.getData(modelDragType);
    if (!(model in componentViews)) return;
    event.preventDefault();
    const view = componentViews[model as ComponentModelId];
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    edit(
      (current) =>
        placeComponent(current, model as ComponentModelId, {
          x: Math.round(at.x - view.width / 2),
          y: Math.round(at.y - view.height / 2),
        }).workspace,
    );
    setTrayOpen(false);
  };

  const controllers = workspace.components.filter(
    (c) => c.model === "controller",
  );
  const programController = workspace.components.find(
    (c) => c.model === "controller" && c.id === programFor,
  );
  const scanMs =
    controllers.length > 0 ? catalog.controller.scanPeriodMs : undefined;

  const openProgram = (controllerId: string | undefined) => {
    setProgramFor(controllerId);
    setProgramOpen(true);
    setTrayOpen(false);
  };

  const toggleRun = () => {
    if (!running) restart();
    setRunning(!running);
  };

  return (
    <div
      className={`ws workspace-canvas${running ? " running" : ""}${tool === "wire" ? " ws-wiring" : ""}`}
      role="application"
      aria-label="Workspace"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <ReactFlow
        aria-label="Workspace canvas"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        connectionMode={ConnectionMode.Loose}
        deleteKeyCode={deleteKeys}
        nodesDraggable={tool === "select"}
        proOptions={proOptions}
      />
      <TitleBar backHref={backHref} title={title} status={status} />
      {inspection && (
        <Inspector
          inspection={inspection}
          leaving={leaving}
          programOpen={programOpen && programFor === inspection.id}
          onClose={() => setSelected(new Set())}
          onEditProgram={() => openProgram(inspection.id)}
        />
      )}
      {guest && <GuestNotice />}
      {(faulted.length > 0 ||
        rejection !== undefined ||
        loadRejection !== undefined) && (
        <div className={`ws-toasts ${inspection ? "beside" : ""}`}>
          {loadRejection !== undefined && (
            <Toast
              tone="fault"
              title="Your saved Workspace couldn't be opened"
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
            >
              {fault.explanation}
            </Toast>
          ))}
          {rejection !== undefined && (
            <Toast
              tone="fault"
              title="That change was undone"
              onDismiss={() => setRejection(undefined)}
            >
              {rejection.message}
            </Toast>
          )}
        </div>
      )}
      {trayOpen && <ComponentTray models={palette} place={place} />}
      {programOpen && (
        <ProgramDialog onClose={() => setProgramOpen(false)}>
          {programController ? (
            <ProgramEditor
              controllerId={programController.id}
              program={programController.program}
              changed={isChanged(
                programController.program,
                downloaded[programController.id],
              )}
              result={downloadResults[programController.id]}
              live={liveBlocksOf(snapshot?.components[programController.id])}
              onChange={(change) =>
                edit((current) => {
                  const controller = current.components.find(
                    (c) => c.id === programController.id,
                  );
                  return setProgram(
                    current,
                    programController.id,
                    change(controller?.program ?? emptyProgram()),
                  );
                })
              }
              onDownload={() => download(programController.id)}
            />
          ) : (
            <div className="dlg-empty">
              Select a Controller on the Workspace to edit the Program it runs.
            </div>
          )}
        </ProgramDialog>
      )}
      <Toolbar
        tool={tool}
        onTool={setTool}
        trayOpen={trayOpen}
        onTray={() => {
          setTrayOpen(!trayOpen);
          setProgramOpen(false);
        }}
        programOpen={programOpen}
        onProgram={() =>
          programOpen
            ? setProgramOpen(false)
            : openProgram(
                inspectedController ??
                  (controllers.length === 1 ? controllers[0]?.id : undefined),
              )
        }
        place={place}
        running={running}
        onRun={toggleRun}
        scanMs={scanMs}
      />
      <ZoomControls />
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
  title = "Untitled Workspace",
  backHref = "/",
  status = guestStatus,
  guest = true,
}: Partial<EditorProps>) {
  return (
    <ReactFlowProvider>
      <Editor
        openStore={openStore}
        rejectionDetail={rejectionDetail}
        title={title}
        backHref={backHref}
        status={status}
        guest={guest}
      />
    </ReactFlowProvider>
  );
}
