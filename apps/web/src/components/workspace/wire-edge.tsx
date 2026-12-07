import type { PortRef } from "@ladderlab/sim-engine";
import {
  BaseEdge,
  type ConnectionLineComponentProps,
  type Edge,
  type EdgeProps,
  useReactFlow,
} from "@xyflow/react";
import type * as React from "react";
import { createContext, use, useRef } from "react";
import type { WireEntrance } from "./entrance";
import {
  clearOf,
  fitRoute,
  laneGap,
  looseWirePoints,
  portCentre,
  roundedPath,
  runLength,
  type WireEnd,
  type WireRoute,
  wirePoints,
  wireRoute,
} from "./wire-lanes";

/** `route` is the Wire's run after lanes are taken into account; without one the Wire takes its own route. */
export type WireEdge = Edge<
  {
    route?: WireRoute;
    /** Set while the opened Workspace first appears, to draw the Wire out between its ends. */
    entering?: WireEntrance;
  },
  "wire"
>;

/**
 * Pins a Wire's middle run where the Learner moved it, or with no route hands it back to the editor.
 * `done` closes one drag, so the whole drag undoes as one step.
 */
export const MoveWireRoute = createContext<
  (wireId: string, route: WireRoute | undefined, done: boolean) => void
>(() => {});

/** Draws a Wire as a shadowed insulated cable: a dark jacket with a bright core that flows while energised. */
export function WireEdge({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  interactionWidth,
  selected,
  data,
}: EdgeProps<WireEdge>) {
  const from = portCentre({ x: sourceX, y: sourceY, side: sourcePosition });
  const to = portCentre({ x: targetX, y: targetY, side: targetPosition });
  const route = data?.route ?? wireRoute(from, to);
  const points = wirePoints(from, to, route);
  const path = roundedPath(points, 14);
  const entering = data?.entering;
  return (
    <g
      className={
        entering
          ? `wire-drawing${entering.reverse ? " reverse" : ""}`
          : undefined
      }
      style={
        {
          "--wire-length": `${Math.ceil(runLength(points)) + 1}px`,
          ...(entering && {
            "--wire-delay": `${entering.delay}ms`,
            "--wire-duration": `${entering.duration}ms`,
          }),
        } as React.CSSProperties
      }
    >
      <path d={path} className="wire-shadow" />
      <BaseEdge path={path} interactionWidth={interactionWidth} />
      <path d={path} className="wire-core" />
      <path d={path} className="wire-flow" />
      {selected && !entering && (
        <RouteGrip wireId={id} from={from} to={to} route={route} />
      )}
    </g>
  );
}

const arrowSteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

/** A handle on the middle of a selected Wire's long run that drags, or arrow-keys, the run sideways. */
function RouteGrip({
  wireId,
  from,
  to,
  route,
}: {
  wireId: string;
  from: WireEnd;
  to: WireEnd;
  route: WireRoute;
}) {
  const move = use(MoveWireRoute);
  const { screenToFlowPosition } = useReactFlow();
  const drag = useRef<"idle" | "pressed" | "moved">("idle");
  const a = clearOf(from);
  const b = clearOf(to);
  const vertical = route.kind === "vertical";
  const at = vertical
    ? { x: route.x, y: (a.y + b.y) / 2 }
    : { x: (a.x + b.x) / 2, y: route.y };
  const toward = (offset: number): WireRoute | undefined =>
    fitRoute(
      from,
      to,
      vertical
        ? { kind: "vertical", x: Math.round(offset) }
        : { kind: "horizontal", y: Math.round(offset) },
    );
  const current = vertical ? at.x : at.y;

  const onPointerMove = (event: React.PointerEvent) => {
    if (drag.current === "idle") return;
    const p = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const next = toward(vertical ? p.x : p.y);
    if (!next) return;
    drag.current = "moved";
    move(wireId, next, false);
  };
  const endDrag = () => {
    if (drag.current === "moved") move(wireId, route, true);
    drag.current = "idle";
  };

  return (
    <foreignObject
      x={at.x - 8}
      y={at.y - 8}
      width={16}
      height={16}
      className="wire-grip-frame"
    >
      <button
        type="button"
        className={`wire-grip nodrag nopan ${vertical ? "vertical" : "horizontal"}`}
        aria-label={`Move Wire ${wireId}`}
        data-tip="Drag to move"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = "pressed";
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => move(wireId, undefined, true)}
        onKeyDown={(event) => {
          const step = arrowSteps[event.key];
          if (step === undefined) return;
          if (
            vertical !==
            (event.key === "ArrowLeft" || event.key === "ArrowRight")
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          const next = toward(current + step * laneGap);
          if (next) move(wireId, next, true);
        }}
      />
    </foreignObject>
  );
}

/** Names the Net classes a Wire drawn from `from` would take once it joins `to`. */
export const PendingWireClass = createContext<
  (from: PortRef, to: PortRef | undefined) => string
>(() => "");

/** The Wire being drawn, looking as it will once placed, so its Net shows before it is dropped. */
export function WireConnectionLine({
  fromHandle,
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toPosition,
  toHandle,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const netClass = use(PendingWireClass);
  const target = connectionStatus === "valid" ? toHandle : null;
  const from = portCentre({ x: fromX, y: fromY, side: fromPosition });
  const to = portCentre({ x: toX, y: toY, side: toPosition });
  const points = target
    ? wirePoints(from, to, wireRoute(from, to))
    : looseWirePoints(from, { x: toX, y: toY });
  const path = roundedPath(points, 14);
  const className = netClass(
    { component: fromHandle.nodeId, port: fromHandle.id ?? "" },
    target ? { component: target.nodeId, port: target.id ?? "" } : undefined,
  );
  return (
    <g className={`workspace-wire wire-pending ${className}`}>
      <path d={path} className="wire-shadow" />
      <path d={path} className="react-flow__edge-path" />
      <path d={path} className="wire-core" />
    </g>
  );
}
