"use client";

import {
  type ComponentModelId,
  catalog,
  type NetState,
  type PortRef,
  type UpdateWorkspaceResult,
  type Workspace,
} from "@ladderlab/sim-engine";
import {
  Background,
  ConnectionMode,
  type EdgeChangeset,
  type IsValidConnection,
  type NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import type * as React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "@xyflow/react/dist/base.css";
import { Toast } from "@/components/ui/toast";
import { faults, pendingWireNet, wireNets } from "@/lib/workspace/circuit";
import { componentShortcut } from "@/lib/workspace/component-shortcut";
import {
  connect,
  deleteComponent,
  disconnect,
  emptyWorkspace,
  moveComponent,
  placeComponent,
  setPortSide,
  setProgram,
  setWireRoute,
} from "@/lib/workspace/document";
import { isChanged } from "@/lib/workspace/download";
import { openGuestWorkspaceStore } from "@/lib/workspace/guest-store";
import { historyShortcut } from "@/lib/workspace/history-shortcut";
import { inspect } from "@/lib/workspace/inspect";
import { emptyProgram } from "@/lib/workspace/program";
import type { RejectionReason, WorkspaceStore } from "@/lib/workspace/store";
import { ClearDialog, ClearHold } from "./clear-workspace";
import {
  ComponentMenu,
  type ComponentMenuTarget,
  menuExitMs,
} from "./component-menu";
import { type ComponentNode, ComponentNodeView } from "./component-node";
import {
  added,
  type Entrance,
  entranceDelays,
  entranceEndMs,
  wireEntrance,
} from "./entrance";
import { Inspector, useInspected } from "./inspector";
import { PlacementPreview } from "./placement-preview";
import { liveBlocksOf, ProgramEditor } from "./program-editor";
import {
  type Deletion,
  describeDeletion,
  UndoNotice,
  undoNoticeExitMs,
  undoWindowMs,
} from "./undo-notice";
import { useLeaving } from "./use-leaving";
import {
  type EditMode,
  useWorkspaceSimulation,
} from "./use-workspace-simulation";
import {
  type ComponentView,
  componentViews,
  type PortSide,
  placedPorts,
} from "./views";
import {
  MoveWireRoute,
  PendingWireClass,
  WireConnectionLine,
  WireEdge,
  type WireEdge as WireEdgeType,
} from "./wire-edge";
import { type WireRoute, wireRoutes } from "./wire-lanes";
import {
  ComponentTray,
  GuestNotice,
  modelDragType,
  ProgramDialog,
  type SaveStatus,
  TitleBar,
  Toolbar,
  ZoomControls,
} from "./workspace-chrome";
import "./workspace-editor.css";
import "./workspace-shell.css";

const nodeTypes = { component: ComponentNodeView };
const edgeTypes = { wire: WireEdge };

const palette: readonly ComponentModelId[] = [
  "power-supply-24v",
  "controller",
  "lamp",
  "push-button",
  "push-button-nc",
  "selector-switch",
];

const deleteKeys = ["Backspace", "Delete"];
/** The edge Turn Ports moves the Ports to next, going clockwise. */
const clockwise: Record<PortSide, PortSide> = {
  top: "right",
  right: "bottom",
  bottom: "left",
  left: "top",
};

/** The attribution moves into the zoom corner's shadow; React Flow's MIT licence allows hiding it. */
const proOptions = { hideAttribution: true };

/** Components snap to this grid so a layout lines up; the canvas dots mark it. */
const grid = 24;
const snapGrid: [number, number] = [grid, grid];

/** Spreads Components placed in a row so they don't land exactly on top of each other. */
const placementStagger = grid;

const onGrid = (point: { x: number; y: number }) => ({
  x: Math.round(point.x / grid) * grid,
  y: Math.round(point.y / grid) * grid,
});

const guestRejectionDetail: Record<RejectionReason, string> = {
  invalid:
    "It was kept in this browser as a backup, and the editor started empty.",
  "unsupported-version":
    "It was saved by a different version of LadderLab. It was kept in this browser as a backup, and the editor started empty.",
};

const rejectionToastMs = 6000;
/** Matches the `component-land` animation, after which the dropped Component settles for good. */
const landingMs = 400;
/** Matches the reversed `component-enter` animation, after which deleted Components leave the canvas. */
const exitMs = 380;

type Drawn = { nodes: ComponentNode[]; edges: WireEdgeType[] };
type Departure = Drawn & { key: number };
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

function sameNode(a: ComponentNode, b: ComponentNode): boolean {
  if (
    a.position.x !== b.position.x ||
    a.position.y !== b.position.y ||
    a.selected !== b.selected ||
    a.width !== b.width ||
    a.height !== b.height
  ) {
    return false;
  }
  const keys = Object.keys(b.data) as (keyof ComponentNode["data"])[];
  return keys.every((key) => a.data[key] === b.data[key]);
}

function sameRoute(a: WireRoute | undefined, b: WireRoute | undefined) {
  if (!a || !b) return a === b;
  return a.kind === "vertical"
    ? b.kind === "vertical" && a.x === b.x
    : b.kind === "horizontal" && a.y === b.y;
}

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
    opened,
    snapshot,
    edit: editSimulation,
    operate,
    undo: undoSimulation,
    redo: redoSimulation,
    canUndo,
    canRedo,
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
  /** The last deletion, offered back until anything else changes the Workspace. */
  const [deletion, setDeletion] = useState<Deletion>();
  const deletions = useRef(0);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  /** The Workspace an undo or redo stepped away from, and how it was drawn, until the step shows. */
  const steppedFrom = useRef<{ workspace: Workspace; drawn: Drawn }>(undefined);
  const edit = useCallback(
    (change: (workspace: Workspace) => Workspace, mode?: EditMode) => {
      steppedFrom.current = undefined;
      setDeletion(undefined);
      report(editSimulation(change, mode));
    },
    [editSimulation, report],
  );
  const step = useCallback(
    (move: () => UpdateWorkspaceResult) => {
      setDeletion(undefined);
      steppedFrom.current = {
        workspace: workspaceRef.current,
        drawn: drawnRef.current,
      };
      const result = move();
      if (!result.ok) steppedFrom.current = undefined;
      report(result);
    },
    [report],
  );
  const undo = useCallback(() => step(undoSimulation), [step, undoSimulation]);
  const redo = useCallback(() => step(redoSimulation), [step, redoSimulation]);
  useEffect(() => {
    if (!deletion) return;
    const timer = setTimeout(() => setDeletion(undefined), undoWindowMs);
    return () => clearTimeout(timer);
  }, [deletion]);
  const shownDeletion = useLeaving(deletion, undoNoticeExitMs);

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
  const screenCentre = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect
      ? screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        })
      : { x: 0, y: 0 };
  }, [screenToFlowPosition]);
  const placedCount = useRef(0);
  /** Stands in for the browser's faded copy of the toolbar button, so only the preview shows. */
  const blankDragImage = useRef<HTMLSpanElement>(null);
  const [dragged, setDragged] = useState<{
    model: ComponentModelId;
    at: { x: number; y: number } | undefined;
  }>();
  const [landed, setLanded] = useState<string>();
  useEffect(() => {
    if (landed === undefined) return;
    const timer = setTimeout(() => setLanded(undefined), landingMs);
    return () => clearTimeout(timer);
  }, [landed]);
  /** What enters as the opened Workspace appears, or as an undo or redo brings it back. */
  const [entrance, setEntrance] = useState<Entrance>();
  const screenCentreRef = useRef(screenCentre);
  screenCentreRef.current = screenCentre;
  /**
   * Runs once the Workspace has opened and again each time Next shows this route after keeping it
   * hidden, since that re-runs effects without remounting. A layout effect, so the Components never
   * paint before their entrance hides them.
   */
  useLayoutEffect(() => {
    if (!opened) return;
    const { components, wires } = workspaceRef.current;
    setEntrance({
      components: entranceDelays(
        components.map((component) => ({
          id: component.id,
          position: component.position,
          ...componentViews[component.model as ComponentModelId],
        })),
        screenCentreRef.current(),
      ),
      wires: new Set(wires.map((wire) => wire.id)),
    });
    return () => setEntrance(undefined);
  }, [opened]);
  useEffect(() => {
    if (entrance === undefined) return;
    const timer = setTimeout(
      () => setEntrance(undefined),
      entranceEndMs(entrance.components),
    );
    return () => clearTimeout(timer);
  }, [entrance]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [menuTarget, setMenuTarget] = useState<ComponentMenuTarget>();
  const closeMenu = useCallback(() => setMenuTarget(undefined), []);
  const shownMenu = useLeaving(menuTarget, menuExitMs);
  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: ComponentNode) => {
      event.preventDefault();
      setMenuTarget({
        id: node.id,
        model: node.data.model,
        at: { x: event.clientX, y: event.clientY },
      });
    },
    [],
  );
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

  const portDragStepTaken = useRef(false);
  /** Reads the Components through a ref so it stays one function while a Component is dragged. */
  const movePorts = useCallback(
    (componentId: string, side: PortSide, done: boolean) => {
      const current = workspaceRef.current.components.find(
        (c) => c.id === componentId,
      );
      const changed = current?.portSide !== side;
      if (changed) {
        edit(
          (w) => setPortSide(w, componentId, side),
          portDragStepTaken.current ? "amend" : "record",
        );
        portDragStepTaken.current = !done;
      } else if (done) {
        portDragStepTaken.current = false;
      }
    },
    [edit],
  );

  const routeDragStepTaken = useRef(false);
  const moveWireRoute = useCallback(
    (wireId: string, route: WireRoute | undefined, done: boolean) => {
      const current = workspaceRef.current.wires.find(
        (w) => w.id === wireId,
      )?.route;
      if (!sameRoute(current, route)) {
        edit(
          (w) => setWireRoute(w, wireId, route),
          routeDragStepTaken.current ? "amend" : "record",
        );
        routeDragStepTaken.current = !done;
      } else if (done) {
        routeDragStepTaken.current = false;
      }
    },
    [edit],
  );

  const previousNodes = useRef(new Map<string, ComponentNode>());
  /**
   * Hands React Flow the previous object for every unchanged Component, so a drag frame
   * re-renders only the dragged one instead of every drawing on the Canvas.
   */
  const nodes = useMemo((): ComponentNode[] => {
    const next = workspace.components.map((component): ComponentNode => {
      const model = component.model as ComponentModelId;
      const view = componentViews[model];
      const node: ComponentNode = {
        id: component.id,
        type: "component",
        position: component.position,
        width: view.width,
        height: view.height,
        selected: selected.has(component.id),
        data: {
          model,
          portSide: component.portSide,
          snapshot: snapshot?.components[component.id],
          operate,
          movePorts: model === "controller" ? undefined : movePorts,
          landing: component.id === landed,
          entering: entrance?.components.get(component.id),
          targeted: component.id === menuTarget?.id,
          programChanged: isChanged(
            component.program,
            downloaded[component.id],
          ),
        },
      };
      const previous = previousNodes.current.get(component.id);
      return previous && sameNode(previous, node) ? previous : node;
    });
    previousNodes.current = new Map(next.map((node) => [node.id, node]));
    return next;
  }, [
    workspace.components,
    snapshot,
    selected,
    operate,
    movePorts,
    downloaded,
    landed,
    entrance,
    menuTarget?.id,
  ]);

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
  const closeTray = useCallback(() => setTrayOpen(false), []);
  const [clearOpen, setClearOpen] = useState(false);
  const askToClear = useCallback(() => {
    setClearOpen(true);
    setTrayOpen(false);
  }, []);
  const cancelClear = useCallback(() => setClearOpen(false), []);

  const nets = useMemo(
    () => wireNets(workspace, snapshot),
    [workspace, snapshot],
  );
  const faulted = useMemo(() => faults(snapshot), [snapshot]);
  const pendingWireClass = useCallback(
    (from: PortRef, to: PortRef | undefined) =>
      netClass[pendingWireNet(snapshot, from, to) ?? "unknown"],
    [snapshot],
  );

  const routes = useMemo(() => {
    const at = (end: { component: string; port: string }) => {
      const component = workspace.components.find(
        (c) => c.id === end.component,
      );
      const port = component
        ? placedPorts(
            component.model as ComponentModelId,
            component.portSide,
          ).find((p) => p.name === end.port)
        : undefined;
      return component && port
        ? {
            x: component.position.x + port.x,
            y: component.position.y + port.y,
            side: port.side,
          }
        : undefined;
    };
    return wireRoutes(
      workspace.wires.flatMap((wire) => {
        const from = at(wire.from);
        const to = at(wire.to);
        return from && to
          ? [{ id: wire.id, from, to, pinned: wire.route }]
          : [];
      }),
    );
  }, [workspace.components, workspace.wires]);

  const edges = useMemo(
    (): WireEdgeType[] =>
      workspace.wires.map((wire) => ({
        id: wire.id,
        source: wire.from.component,
        sourceHandle: wire.from.port,
        target: wire.to.component,
        targetHandle: wire.to.port,
        type: "wire",
        className: `workspace-wire ${netClass[nets[wire.id] ?? "unknown"]}`,
        selected: selected.has(wire.id),
        data: {
          route: routes[wire.id],
          entering: entrance?.wires.has(wire.id)
            ? wireEntrance(
                entrance.components.get(wire.from.component) ?? 0,
                entrance.components.get(wire.to.component) ?? 0,
              )
            : undefined,
        },
      })),
    [workspace.wires, nets, selected, routes, entrance],
  );

  /** Deleted Components and their Wires, kept on the canvas while they fade out. */
  const [departures, setDepartures] = useState<readonly Departure[]>([]);
  const departed = useRef(0);
  const drawnRef = useRef({ nodes, edges });
  drawnRef.current = { nodes, edges };
  /** Call before deleting Components `ids` and Wires `wires`, or pass the canvas as drawn before they went. */
  const depart = useCallback(
    (
      ids: ReadonlySet<string>,
      wires: ReadonlySet<string> = new Set(),
      drawn: Drawn = drawnRef.current,
    ) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const { nodes, edges } = drawn;
      const departure: Departure = {
        key: ++departed.current,
        nodes: nodes
          .filter((node) => ids.has(node.id))
          .map((node) => ({
            ...node,
            className: "component-exiting",
            selected: false,
            selectable: false,
            draggable: false,
            connectable: false,
            deletable: false,
          })),
        edges: edges
          .filter(
            (edge) =>
              ids.has(edge.source) ||
              ids.has(edge.target) ||
              wires.has(edge.id),
          )
          .map((edge) => ({
            ...edge,
            className: `${edge.className} wire-exiting${ids.has(edge.source) ? "" : " into-target"}`,
            data: { ...edge.data, entering: undefined },
            selected: false,
            selectable: false,
            deletable: false,
          })),
      };
      setDepartures((current) => [...current, departure]);
      setTimeout(
        () =>
          setDepartures((current) =>
            current.filter((d) => d.key !== departure.key),
          ),
        exitMs,
      );
    },
    [],
  );
  /** An undo or redo plays what it takes away leaving, and what it brings back entering. */
  useLayoutEffect(() => {
    const from = steppedFrom.current;
    if (from === undefined || from.workspace === workspace) return;
    steppedFrom.current = undefined;
    const gone = added(workspace, from.workspace);
    if (gone.components.size > 0 || gone.wires.size > 0) {
      depart(new Set(gone.components.keys()), gone.wires, from.drawn);
    }
    const back = added(from.workspace, workspace);
    if (back.components.size > 0 || back.wires.size > 0) setEntrance(back);
  }, [workspace, depart]);
  /** Anything back on the canvas, such as after an undo, wins over its departing copy so no id shows twice. */
  const shownNodes = useMemo(() => {
    if (departures.length === 0) return nodes;
    const live = new Set(nodes.map((node) => node.id));
    return [
      ...nodes,
      ...departures.flatMap((d) => d.nodes).filter((n) => !live.has(n.id)),
    ];
  }, [nodes, departures]);
  const shownEdges = useMemo(() => {
    if (departures.length === 0) return edges;
    const live = new Set(edges.map((edge) => edge.id));
    return [
      ...edges,
      ...departures.flatMap((d) => d.edges).filter((e) => !live.has(e.id)),
    ];
  }, [edges, departures]);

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
      const removed = new Set<string>();
      for (const change of changes) {
        if (change.type === "remove") removed.add(change.id);
      }
      const removal =
        removed.size > 0
          ? describeDeletion(workspaceRef.current, removed)
          : undefined;
      if (removal) depart(removed);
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
      if (removal) setDeletion({ ...removal, key: ++deletions.current });
      updateSelection(changes);
    },
    [edit, updateSelection, depart],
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
    const centre = screenCentre();
    const stagger = (placedCount.current++ % 6) * placementStagger;
    edit(
      (current) =>
        placeComponent(
          current,
          model,
          onGrid({
            x: centre.x - view.width / 2 + stagger,
            y: centre.y - view.height / 2 + stagger,
          }),
        ).workspace,
    );
  };

  /** Where a Component dropped at this pointer position lands: centred on the pointer, on the grid. */
  const dropPosition = (model: ComponentModelId, event: React.DragEvent) => {
    const view = componentViews[model];
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    return onGrid({ x: at.x - view.width / 2, y: at.y - view.height / 2 });
  };

  const onDragStart = (event: React.DragEvent) => {
    const model = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-model]",
    )?.dataset.model;
    if (!model || !(model in componentViews)) return;
    if (blankDragImage.current) {
      event.dataTransfer.setDragImage(blankDragImage.current, 0, 0);
    }
    setDragged({ model: model as ComponentModelId, at: undefined });
  };

  const onDragOver = (event: React.DragEvent) => {
    if (!event.dataTransfer.types.includes(modelDragType)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (dragged) {
      const at = dropPosition(dragged.model, event);
      if (at.x !== dragged.at?.x || at.y !== dragged.at?.y) {
        setDragged({ model: dragged.model, at });
      }
    }
  };

  const onDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setDragged((current) => current && { model: current.model, at: undefined });
  };

  const onDrop = (event: React.DragEvent) => {
    setDragged(undefined);
    const model = event.dataTransfer.getData(modelDragType);
    if (!(model in componentViews)) return;
    event.preventDefault();
    const at = dropPosition(model as ComponentModelId, event);
    setLanded(placeComponent(workspace, model as ComponentModelId, at).id);
    edit(
      (current) =>
        placeComponent(current, model as ComponentModelId, at).workspace,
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

  const clearWorkspace = () => {
    setClearOpen(false);
    setProgramOpen(false);
    const all = new Set(workspace.components.map((c) => c.id));
    const removal = describeDeletion(workspace, all);
    depart(all);
    edit(() => emptyWorkspace());
    setSelected(new Set());
    setDeletion({ ...removal, key: ++deletions.current });
  };
  const removeComponent = (id: string) => {
    const removal = describeDeletion(workspace, new Set([id]));
    depart(new Set([id]));
    edit((current) => deleteComponent(current, id));
    setDeletion({ ...removal, key: ++deletions.current });
    setSelected((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  };
  const menuActions = (target: Pick<ComponentMenuTarget, "id" | "model">) => {
    const view = componentViews[
      target.model
    ] as ComponentView<ComponentModelId>;
    const component = workspace.components.find((c) => c.id === target.id);
    const side = component?.portSide ?? view.ports[0]?.side;
    return {
      inspect: () => setSelected(new Set([target.id])),
      turnPorts:
        view.portsOn && side
          ? () => edit((w) => setPortSide(w, target.id, clockwise[side]))
          : undefined,
      editProgram:
        target.model === "controller"
          ? () => openProgram(target.id)
          : undefined,
      remove: () => removeComponent(target.id),
    };
  };
  const selectedComponent = workspace.components.find(
    (c) => c.id === inspectedId,
  );
  const selectedActions =
    selectedComponent &&
    menuActions({
      id: selectedComponent.id,
      model: selectedComponent.model as ComponentModelId,
    });
  useEffect(() => {
    if (!selectedActions) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const shortcut = componentShortcut(event);
      const action = shortcut && selectedActions[shortcut];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedActions]);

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
      ref={canvasRef}
      className={`ws workspace-canvas${running ? " running" : ""}`}
      role="application"
      aria-label="Workspace"
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={() => setDragged(undefined)}
    >
      <span ref={blankDragImage} aria-hidden="true" className="ws-drag-blank" />
      <MoveWireRoute value={moveWireRoute}>
        <PendingWireClass value={pendingWireClass}>
          <ReactFlow
            aria-label="Workspace canvas"
            nodes={shownNodes}
            edges={shownEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeContextMenu={onNodeContextMenu}
            onPaneContextMenu={closeMenu}
            onMoveStart={closeMenu}
            isValidConnection={isValidConnection}
            connectionMode={ConnectionMode.Loose}
            connectionLineComponent={WireConnectionLine}
            deleteKeyCode={deleteKeys}
            snapToGrid
            snapGrid={snapGrid}
            proOptions={proOptions}
          >
            <Background
              gap={grid}
              size={2.8}
              color="#bdb5ad"
              bgColor="transparent"
            />
            {dragged?.at && (
              <PlacementPreview
                model={dragged.model}
                designation={
                  placeComponent(workspace, dragged.model, dragged.at).id
                }
                at={dragged.at}
              />
            )}
          </ReactFlow>
        </PendingWireClass>
      </MoveWireRoute>
      <TitleBar backHref={backHref} title={title} status={status} />
      {shownMenu.shown && (
        <ComponentMenu
          target={shownMenu.shown}
          leaving={shownMenu.leaving}
          actions={menuActions(shownMenu.shown)}
          onClose={closeMenu}
        />
      )}
      {shownDeletion.shown && (
        <UndoNotice
          key={shownDeletion.shown.key}
          deletion={shownDeletion.shown}
          leaving={shownDeletion.leaving}
          onUndo={undo}
        />
      )}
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
      {trayOpen && (
        <ComponentTray models={palette} place={place} onClose={closeTray} />
      )}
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
      <ClearHold
        enabled={!clearOpen && !programOpen && workspace.components.length > 0}
        onComplete={askToClear}
      />
      {clearOpen && (
        <ClearDialog onCancel={cancelClear} onConfirm={clearWorkspace} />
      )}
      <Toolbar
        canUndo={canUndo}
        onUndo={undo}
        canRedo={canRedo}
        onRedo={redo}
        trayOpen={trayOpen}
        onTray={() => {
          setTrayOpen(!trayOpen);
          setProgramOpen(false);
        }}
        programOpen={programOpen}
        canClear={workspace.components.length > 0}
        onClear={askToClear}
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
