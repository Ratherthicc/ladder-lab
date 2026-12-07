import type {
  ComponentAction,
  ComponentModelId,
  ComponentSnapshot,
} from "@ladderlab/sim-engine";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import type * as React from "react";
import { type ComponentView, componentViews, type PortSide } from "./views";

export type ComponentNodeData = {
  model: ComponentModelId;
  snapshot: ComponentSnapshot | undefined;
  operate: (componentId: string, action: ComponentAction) => void;
  programChanged: boolean;
};

export type ComponentNode = Node<ComponentNodeData, "component">;

const handlePosition: Record<PortSide, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
};

/** Draws one Component from its view, with a React Flow handle on each Port. */
export function ComponentNodeView({
  id,
  data,
  selected,
}: NodeProps<ComponentNode>) {
  const view = componentViews[data.model] as ComponentView<ComponentModelId>;
  const Drawing = view.Drawing as (props: {
    designation: string;
    snapshot: ComponentSnapshot | undefined;
    operate: (action: ComponentAction) => void;
    programChanged: boolean;
  }) => React.ReactNode;
  return (
    <div
      className={`relative rounded-[14px] ${selected ? "outline-[2.5px] outline-amber outline-offset-8" : ""}`}
      style={{ width: view.width, height: view.height }}
    >
      <Drawing
        designation={id}
        snapshot={data.snapshot}
        operate={(action) => data.operate(id, action)}
        programChanged={data.programChanged}
      />
      {view.ports.map((port) => (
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
