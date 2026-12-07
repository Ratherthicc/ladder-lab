import type {
  ComponentAction,
  ComponentModelId,
  ComponentSnapshot,
} from "@ladderlab/sim-engine";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import type * as React from "react";
import {
  type ComponentView,
  componentViews,
  type DrawingProps,
  type PortSide,
  placedPorts,
} from "./views";

export type ComponentNodeData = {
  model: ComponentModelId;
  portSide: PortSide | undefined;
  snapshot: ComponentSnapshot | undefined;
  operate: (componentId: string, action: ComponentAction) => void;
  /** Missing for the Controller, whose Ports stay where its terminals are. */
  movePorts:
    | ((componentId: string, side: PortSide, done: boolean) => void)
    | undefined;
  programChanged: boolean;
  /** Set for a moment after the Component is dropped from the toolbar or tray, to play its landing. */
  landing: boolean;
  /** Milliseconds until it pops in, while the opened Workspace first appears. */
  entering: number | undefined;
  /** Set while its context menu is open, which rings it like a selection without selecting it. */
  targeted: boolean;
};

export type ComponentNode = Node<ComponentNodeData, "component">;

const handlePosition: Record<PortSide, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
};

/**
 * Draws one Component from its view, with a React Flow handle on each Port. Animations move only
 * the body: React Flow measures Ports where they are drawn, so a moving Port would misplace its Wires.
 */
export function ComponentNodeView({
  id,
  data,
  selected,
}: NodeProps<ComponentNode>) {
  const view = componentViews[data.model] as ComponentView<ComponentModelId>;
  const Drawing = view.Drawing as (
    props: DrawingProps<ComponentModelId>,
  ) => React.ReactNode;
  const ports = placedPorts(data.model, data.portSide);
  const movePorts = data.movePorts;
  return (
    <div
      className={`relative${data.landing ? " component-landing" : ""}${data.entering === undefined ? "" : " component-entering"}`}
      style={
        {
          width: view.width,
          height: view.height,
          "--enter-delay":
            data.entering === undefined ? undefined : `${data.entering}ms`,
        } as React.CSSProperties
      }
    >
      {data.landing && <span aria-hidden="true" className="landing-dust" />}
      <div className="component-body">
        <span
          aria-hidden="true"
          className={`component-selection ${selected || data.targeted ? "shown" : ""}`}
        />
        <Drawing
          designation={id}
          snapshot={data.snapshot}
          operate={(action) => data.operate(id, action)}
          programChanged={data.programChanged}
          ports={ports}
          movePorts={
            view.portsOn && movePorts
              ? (side, done) => movePorts(id, side, done)
              : undefined
          }
        />
      </div>
      {ports.map((port) => (
        <Handle
          key={port.name}
          id={port.name}
          type="source"
          position={handlePosition[port.side]}
          aria-label={`${id} Port ${port.name}`}
          title={`${id}:${port.name}`}
          className="workspace-port"
          style={{ left: port.x, top: port.y }}
        />
      ))}
    </div>
  );
}
