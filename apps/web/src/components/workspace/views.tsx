/**
 * How each Component Model looks in the editor (ADR 0007). Port positions are plain data so a
 * test can check them against the engine's catalog without rendering.
 */
import type {
  ComponentAction,
  ComponentModelId,
  ComponentSnapshot,
} from "@ladderlab/sim-engine";
import type * as React from "react";
import { PilotLight } from "@/components/ui/pilot-light";
import { Icon, modelIcon } from "./model-icon";
import {
  PushButtonCap,
  RunStopSwitch,
  SelectorKnob,
} from "./operator-controls";

export type PortSide = "top" | "right" | "bottom" | "left";

export interface PortPlacement {
  name: string;
  /** Centre of the Port, in px from the drawing's top-left corner. */
  x: number;
  y: number;
  /** The edge a Wire leaves from. */
  side: PortSide;
}

type SnapshotOf<Id extends ComponentModelId> = Extract<
  ComponentSnapshot,
  { model: Id }
>;

export interface DrawingProps<Id extends ComponentModelId> {
  designation: string;
  /** Missing for a moment while a newly placed Component waits for its first frame. */
  snapshot: SnapshotOf<Id> | undefined;
  /** Carries out an action on the Component in the running Simulation. */
  operate?: (action: ComponentAction) => void;
  /** Whether the Component's edited Program differs from the one it last accepted. */
  programChanged?: boolean;
  /** Where the Ports sit right now, which may be a socket strip still being dragged. */
  ports: readonly PortPlacement[];
  /** Reports the edge a dragged socket strip points at; `done` once it is let go. */
  movePorts?: (side: PortSide, done: boolean) => void;
}

export interface ComponentView<Id extends ComponentModelId> {
  /** What the palette calls a Component of this Component Model. */
  name: string;
  width: number;
  height: number;
  /** Where the Ports sit when the Component has no `portSide` of its own. */
  ports: readonly PortPlacement[];
  /** Places the Ports on another edge; missing where they can't move, as on the Controller. */
  portsOn?: (side: PortSide) => readonly PortPlacement[];
  Drawing: (props: DrawingProps<Id>) => React.ReactNode;
}

/** Where a Component's Ports sit, honouring its `portSide` when its view lets them move. */
export function placedPorts(
  model: ComponentModelId,
  side: PortSide | undefined,
): readonly PortPlacement[] {
  const view = componentViews[model] as ComponentView<ComponentModelId>;
  return side && view.portsOn ? view.portsOn(side) : view.ports;
}

const keySize = 160;
/** How far above the key's top edge the name starts, mirroring its gap below the key. */
const nameAbove = 32;
const socketPitch = 36;
const socketStripPadding = 21;
/** Distance from the key edge to the middle of a Port's name. */
const labelInset = { across: 30, along: 40 };

/** Stacks Ports down one side edge, `socketPitch` apart, starting at `firstY`. */
function socketColumn(
  names: readonly string[],
  side: "left" | "right",
  width: number,
  firstY: number,
): PortPlacement[] {
  return names.map((name, i) => ({
    name,
    x: side === "left" ? 0 : width,
    y: firstY + socketPitch * i,
    side,
  }));
}

/** Ports centred along any one edge of a standard key. */
function keySockets(names: readonly string[], side: PortSide) {
  const first = (keySize - socketPitch * (names.length - 1)) / 2;
  if (side === "left" || side === "right") {
    return socketColumn(names, side, keySize, first);
  }
  return names.map(
    (name, i): PortPlacement => ({
      name,
      x: first + socketPitch * i,
      y: side === "top" ? 0 : keySize,
      side,
    }),
  );
}

/** A standard key's Ports, on the right unless moved, and free to move to any edge. */
function movableSockets(names: readonly string[], side: PortSide = "right") {
  return {
    ports: keySockets(names, side),
    portsOn: (to: PortSide) => keySockets(names, to),
  };
}

/** The key edge nearest the pointer, judged against the key's own proportions. */
function sideTowards(event: React.PointerEvent, key: Element): PortSide {
  const box = key.getBoundingClientRect();
  const dx = (event.clientX - (box.left + box.width / 2)) / box.width;
  const dy = (event.clientY - (box.top + box.height / 2)) / box.height;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "bottom" : "top";
}

function SocketStrip({
  side,
  ports,
  movePorts,
}: {
  side: PortSide;
  ports: readonly PortPlacement[];
  movePorts: ((side: PortSide, done: boolean) => void) | undefined;
}) {
  const across = side === "left" || side === "right";
  const along = ports.map((p) => (across ? p.y : p.x));
  const start = Math.min(...along) - socketStripPadding;
  const length = Math.max(...along) + socketStripPadding - start;
  const edge = across ? ports[0]?.x : ports[0]?.y;
  const style: React.CSSProperties = across
    ? { left: edge, top: start, height: length }
    : { top: edge, left: start, width: length };
  if (!movePorts) {
    return (
      <span
        aria-hidden="true"
        className={`socket-strip ${across ? "" : "horizontal"}`}
        style={style}
      />
    );
  }
  const key = (event: React.SyntheticEvent) =>
    (event.currentTarget as Element).closest(".component-key");
  const arrows: Record<string, PortSide> = {
    ArrowUp: "top",
    ArrowRight: "right",
    ArrowDown: "bottom",
    ArrowLeft: "left",
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a button can't take arrow keys and a drag the same way
    <span
      role="button"
      tabIndex={0}
      aria-label="Move Ports to another edge with the arrow keys"
      className={`socket-strip movable nodrag nopan ${across ? "" : "horizontal"}`}
      style={style}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const box = key(event);
        if (box && event.currentTarget.hasPointerCapture(event.pointerId)) {
          movePorts(sideTowards(event, box), false);
        }
      }}
      onPointerUp={(event) => {
        const box = key(event);
        if (box) movePorts(sideTowards(event, box), true);
      }}
      onPointerCancel={() => movePorts(side, true)}
      onKeyDown={(event) => {
        const to = arrows[event.key];
        if (!to) return;
        event.preventDefault();
        event.stopPropagation();
        movePorts(to, true);
      }}
    />
  );
}

/** The dark strips the Port handles sit in, one per side, with each Port's name inside the key. */
function Sockets({
  ports,
  lamps,
  movePorts,
}: {
  ports: readonly PortPlacement[];
  lamps?: Record<string, boolean>;
  movePorts?: (side: PortSide, done: boolean) => void;
}) {
  const sides = (["top", "right", "bottom", "left"] as const).filter((side) =>
    ports.some((port) => port.side === side),
  );
  return (
    <>
      {sides.map((side) => (
        <SocketStrip
          key={movePorts ? "movable" : side}
          side={side}
          ports={ports.filter((p) => p.side === side)}
          movePorts={movePorts}
        />
      ))}
      {ports.map((port) => {
        const lamp = lamps?.[port.name];
        const led = lamp !== undefined && (
          <PilotLight
            state={lamp ? "on" : "off"}
            size={10}
            label={`${port.name} ${lamp ? "on" : "off"}`}
          />
        );
        return (
          <span
            key={port.name}
            className="port-label"
            style={
              {
                left: { left: port.x + labelInset.across, top: port.y },
                right: { right: labelInset.across, top: port.y },
                top: {
                  left: port.x,
                  top: port.y + labelInset.along,
                  transform: "translate(-50%, -50%)",
                },
                bottom: {
                  left: port.x,
                  top: port.y - labelInset.along,
                  transform: "translate(-50%, -50%)",
                },
              }[port.side]
            }
          >
            {port.side === "right" && led}
            <span aria-hidden="true">{port.name}</span>
            {port.side === "left" && led}
          </span>
        );
      })}
    </>
  );
}

function Key({
  designation,
  height,
  className,
  portSide,
  children,
}: {
  designation: string;
  height: number;
  className?: string;
  /**
   * Moves the legends clear of a socket strip on the top or bottom edge. With Ports on the bottom
   * the name goes above the key, since the Wires leaving them run through the space below.
   */
  portSide?: PortSide;
  children?: React.ReactNode;
}) {
  return (
    <>
      <div
        className={`component-key ${portSide ? `ports-${portSide}` : ""} ${className ?? ""}`}
      >
        {children}
      </div>
      <span
        className="component-name"
        style={{ top: portSide === "bottom" ? -nameAbove : height + 22 }}
      >
        {designation}
      </span>
    </>
  );
}

function KeyIcon({
  model,
  size = 52,
}: {
  model: ComponentModelId;
  size?: number;
}) {
  return (
    <span className="component-key-icon">
      <Icon size={size} stroke={1.8}>
        {modelIcon[model]}
      </Icon>
    </span>
  );
}

const powerSupplySockets = movableSockets(["+24V", "0V"]);

const powerSupply: ComponentView<"power-supply-24v"> = {
  name: "Power supply",
  width: keySize,
  height: keySize,
  ...powerSupplySockets,
  Drawing: ({ designation, snapshot, ports, movePorts }) => {
    const fault = snapshot?.fault ?? false;
    return (
      <Key designation={designation} height={keySize} portSide={ports[0]?.side}>
        <KeyIcon model="power-supply-24v" />
        <Sockets ports={ports} movePorts={movePorts} />
        <span className="key-legend start flex items-center gap-1.5">
          <PilotLight
            state={fault ? "fault" : "on"}
            size={10}
            label={fault ? "Fault" : "Output on"}
          />
          {fault ? "FAULT" : "DC OK"}
        </span>
      </Key>
    );
  },
};

const lampSockets = movableSockets(["X1", "X2"], "left");

const lamp: ComponentView<"lamp"> = {
  name: "Lamp",
  width: keySize,
  height: keySize,
  ...lampSockets,
  Drawing: ({ designation, snapshot, ports, movePorts }) => {
    const lit = snapshot?.lit ?? false;
    return (
      <Key
        designation={designation}
        height={keySize}
        className={lit ? "lit" : undefined}
        portSide={ports[0]?.side}
      >
        <span role="img" aria-label={lit ? "Lamp lit" : "Lamp off"}>
          <KeyIcon model="lamp" />
        </span>
        <Sockets ports={ports} movePorts={movePorts} />
      </Key>
    );
  },
};

const switchSockets = movableSockets(["1", "2"]);

/** Both push button Component Models share one drawing, so it takes either snapshot. */
type PushButtonDrawingProps = Omit<
  DrawingProps<ComponentModelId>,
  "snapshot"
> & {
  snapshot: { pressed: boolean } | undefined;
};

function pushButtonView<Id extends "push-button" | "push-button-nc">({
  model,
  name,
  contact,
  colour,
}: {
  model: Id;
  name: string;
  contact: string;
  colour: "green" | "red";
}): ComponentView<Id> {
  return {
    name,
    width: keySize,
    height: keySize,
    ...switchSockets,
    Drawing: ({
      designation,
      snapshot,
      operate,
      ports,
      movePorts,
    }: PushButtonDrawingProps) => (
      <Key designation={designation} height={keySize} portSide={ports[0]?.side}>
        <span aria-hidden="true" className="key-legend start">
          {contact}
        </span>
        <PushButtonCap
          label={`${designation} push button`}
          colour={colour}
          pressed={snapshot?.pressed ?? false}
          operate={operate}
        >
          <Icon size={52} stroke={1.8}>
            {modelIcon[model]}
          </Icon>
        </PushButtonCap>
        <Sockets ports={ports} movePorts={movePorts} />
      </Key>
    ),
  };
}

const selectorSwitch: ComponentView<"selector-switch"> = {
  name: "Selector switch",
  width: keySize,
  height: keySize,
  ...switchSockets,
  Drawing: ({ designation, snapshot, operate, ports, movePorts }) => (
    <Key designation={designation} height={keySize} portSide={ports[0]?.side}>
      <span aria-hidden="true" className="key-legend start">
        OFF
      </span>
      <span aria-hidden="true" className="key-legend end">
        ON
      </span>
      <SelectorKnob
        label={`${designation} selector switch`}
        on={snapshot?.position === "on"}
        operate={operate}
      />
      <Sockets ports={ports} movePorts={movePorts} />
    </Key>
  ),
};

const controllerInputs = Array.from({ length: 8 }, (_, i) => `I${i}`);
const controllerOutputs = Array.from({ length: 4 }, (_, i) => `Q${i}`);
const controllerWidth = 300;
const controllerHeight = 400;

/** Supply and inputs down the left edge, outputs down the right, so signals flow left to right. */
const controllerPorts: readonly PortPlacement[] = [
  ...socketColumn(
    ["+24V", "0V", ...controllerInputs],
    "left",
    controllerWidth,
    38,
  ),
  ...socketColumn(controllerOutputs, "right", controllerWidth, 146),
];

function ioLamps(
  names: readonly string[],
  states: readonly boolean[] | undefined,
): Record<string, boolean> {
  return Object.fromEntries(
    names.map((name, i) => [name, states?.[i] ?? false]),
  );
}

/** A status light whose halo fades in and out, so a change of mode is seen as well as shown. */
function ModeLamp({
  state,
  label,
  children,
}: {
  state: "on" | "attention" | "off";
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="mode-lamp" data-state={state}>
      <PilotLight state={state} size={10} label={label} />
      {children}
    </span>
  );
}

const controller: ComponentView<"controller"> = {
  name: "Controller",
  width: controllerWidth,
  height: controllerHeight,
  ports: controllerPorts,
  Drawing: ({ designation, snapshot, operate, programChanged, ports }) => {
    const powered = snapshot?.powered ?? false;
    const running = (snapshot?.mode ?? "run") === "run";
    return (
      <Key designation={designation} height={controllerHeight} className="dark">
        <KeyIcon model="controller" size={64} />
        <Sockets
          ports={ports}
          lamps={{
            ...ioLamps(controllerInputs, snapshot?.inputs),
            ...ioLamps(controllerOutputs, snapshot?.outputs),
          }}
        />
        {programChanged && (
          <span className="absolute top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[6px] border border-amber-lo bg-chip-amber px-1.5 py-0.5 text-[10px] text-amber-ink">
            Changed, not Downloaded
          </span>
        )}
        <div className="controller-mode">
          <div className="mode-strip">
            <RunStopSwitch
              label={`${designation} RUN/STOP switch`}
              running={running}
              operate={operate}
            />
          </div>
          <div className="controller-mode-lamps">
            <ModeLamp
              state={powered ? "on" : "off"}
              label={powered ? "Powered" : "Not powered"}
            >
              PWR
            </ModeLamp>
            <ModeLamp
              state={powered ? (running ? "on" : "attention") : "off"}
              label={running ? "Mode RUN" : "Mode STOP"}
            >
              {running ? "RUN" : "STOP"}
            </ModeLamp>
          </div>
        </div>
      </Key>
    );
  },
};

/** One view per Component Model; a new Component Model fails the typecheck until it has one. */
export const componentViews: {
  [Id in ComponentModelId]: ComponentView<Id>;
} = {
  "power-supply-24v": powerSupply,
  lamp,
  controller,
  "push-button": pushButtonView({
    model: "push-button",
    name: "Push button (NO)",
    contact: "NO",
    colour: "green",
  }),
  "push-button-nc": pushButtonView({
    model: "push-button-nc",
    name: "Push button (NC)",
    contact: "NC",
    colour: "red",
  }),
  "selector-switch": selectorSwitch,
};
