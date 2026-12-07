import type { ComponentModelId } from "@ladderlab/sim-engine";
import { ViewportPortal } from "@xyflow/react";
import type * as React from "react";
import {
  type ComponentView,
  componentViews,
  type DrawingProps,
  placedPorts,
} from "./views";

/** Height of the base a key cap stands on, which the drop box takes in too. */
const keyBase = 10;

/**
 * Shows where a Component dragged from the toolbar or tray will land: an amber drop box at its
 * future position, with the Component's own key held up above it.
 */
export function PlacementPreview({
  model,
  designation,
  at,
}: {
  model: ComponentModelId;
  designation: string;
  /** Top-left corner the Component would be placed at, in flow coordinates. */
  at: { x: number; y: number };
}) {
  const view = componentViews[model] as ComponentView<ComponentModelId>;
  const Drawing = view.Drawing as (
    props: DrawingProps<ComponentModelId>,
  ) => React.ReactNode;
  return (
    <ViewportPortal>
      <div
        aria-hidden="true"
        className="placement-preview"
        style={{
          transform: `translate(${at.x}px, ${at.y}px)`,
          width: view.width,
          height: view.height,
        }}
      >
        <span
          className="placement-drop"
          style={{ height: view.height + keyBase }}
        />
        <div className="placement-ghost">
          <Drawing
            designation={designation}
            snapshot={undefined}
            ports={placedPorts(model, undefined)}
          />
        </div>
      </div>
    </ViewportPortal>
  );
}
