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
import { Plate } from "@/components/ui/plate";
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
}

export interface ComponentView<Id extends ComponentModelId> {
  /** What the palette calls a Component of this Component Model. */
  name: string;
  width: number;
  height: number;
  ports: readonly PortPlacement[];
  Drawing: (props: DrawingProps<Id>) => React.ReactNode;
}

function Housing({
  designation,
  className,
  children,
}: {
  designation: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`relative flex size-full flex-col items-center rounded-[14px] border border-card-edge bg-linear-to-b from-card-top to-card-bottom shadow-card corner-metal ${className ?? ""}`}
    >
      <Plate size="sm" className="mt-2.5">
        {designation}
      </Plate>
      {children}
    </div>
  );
}

function PortLabel({ port }: { port: PortPlacement }) {
  const above = port.side === "bottom";
  return (
    <span
      aria-hidden="true"
      className="absolute -translate-x-1/2 font-mono text-[10px] text-ink-label leading-none"
      style={{ left: port.x, top: above ? port.y - 20 : port.y + 10 }}
    >
      {port.name}
    </span>
  );
}

const powerSupplyPorts: readonly PortPlacement[] = [
  { name: "+24V", x: 38, y: 110, side: "bottom" },
  { name: "0V", x: 102, y: 110, side: "bottom" },
];

const powerSupply: ComponentView<"power-supply-24v"> = {
  name: "Power supply",
  width: 140,
  height: 110,
  ports: powerSupplyPorts,
  Drawing: ({ designation, snapshot }) => {
    const fault = snapshot?.fault ?? false;
    return (
      <Housing designation={designation}>
        <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-ink-label">
          <PilotLight
            state={fault ? "fault" : "on"}
            size={10}
            label={fault ? "Fault" : "Output on"}
          />
          {fault ? "FAULT" : "DC OK"}
        </div>
        <span className="mt-1 font-semibold text-[13px]">24 V DC</span>
        {powerSupplyPorts.map((port) => (
          <PortLabel key={port.name} port={port} />
        ))}
      </Housing>
    );
  },
};

const lampPorts: readonly PortPlacement[] = [
  { name: "X1", x: 28, y: 0, side: "top" },
  { name: "X2", x: 72, y: 0, side: "top" },
];

const lamp: ComponentView<"lamp"> = {
  name: "Lamp",
  width: 100,
  height: 110,
  ports: lampPorts,
  Drawing: ({ designation, snapshot }) => {
    const lit = snapshot?.lit ?? false;
    return (
      <Housing designation={designation} className="justify-end pb-3">
        {lampPorts.map((port) => (
          <PortLabel key={port.name} port={port} />
        ))}
        <PilotLight
          state={lit ? "attention" : "off"}
          size={40}
          label={lit ? "Lamp lit" : "Lamp off"}
          className={
            lit
              ? "shadow-[0_0_18px_6px_rgb(251_192_78/0.55),inset_0_-2px_2px_rgb(46_40_33/0.18)]"
              : undefined
          }
        />
      </Housing>
    );
  },
};

const switchPorts: readonly PortPlacement[] = [
  { name: "1", x: 28, y: 0, side: "top" },
  { name: "2", x: 72, y: 0, side: "top" },
];

/** Both push button Component Models share one drawing, so it takes either snapshot. */
type PushButtonDrawingProps = Omit<
  DrawingProps<ComponentModelId>,
  "snapshot"
> & {
  snapshot: { pressed: boolean } | undefined;
};

function pushButtonView<Id extends "push-button" | "push-button-nc">({
  name,
  contact,
  colour,
}: {
  name: string;
  contact: string;
  colour: "green" | "red";
}): ComponentView<Id> {
  return {
    name,
    width: 100,
    height: 110,
    ports: switchPorts,
    Drawing: ({ designation, snapshot, operate }: PushButtonDrawingProps) => (
      <Housing designation={designation} className="justify-end gap-1 pb-2">
        {switchPorts.map((port) => (
          <PortLabel key={port.name} port={port} />
        ))}
        <PushButtonCap
          label={`${designation} push button`}
          colour={colour}
          pressed={snapshot?.pressed ?? false}
          operate={operate}
        />
        <span className="font-mono text-[10px] text-ink-label leading-none">
          {contact}
        </span>
      </Housing>
    ),
  };
}

const selectorSwitch: ComponentView<"selector-switch"> = {
  name: "Selector switch",
  width: 100,
  height: 110,
  ports: switchPorts,
  Drawing: ({ designation, snapshot, operate }) => {
    const on = snapshot?.position === "on";
    return (
      <Housing designation={designation} className="justify-end gap-1 pb-2">
        {switchPorts.map((port) => (
          <PortLabel key={port.name} port={port} />
        ))}
        <SelectorKnob
          label={`${designation} selector switch`}
          on={on}
          operate={operate}
        />
        <span
          aria-hidden="true"
          className="flex w-16 justify-between font-mono text-[10px] text-ink-label leading-none"
        >
          <span className={on ? undefined : "font-bold text-graphite"}>0</span>
          <span className={on ? "font-bold text-graphite" : undefined}>1</span>
        </span>
      </Housing>
    );
  },
};

const portPitch = 28;

const controllerInputs = Array.from({ length: 8 }, (_, i) => `I${i}`);
const controllerOutputs = Array.from({ length: 4 }, (_, i) => `Q${i}`);
const controllerWidth = 340;
const controllerHeight = 180;

/** Supply and inputs along the top, outputs along the bottom, as on a compact Controller's terminals. */
const controllerPorts: readonly PortPlacement[] = [
  ...["+24V", "0V", ...controllerInputs].map(
    (name, i): PortPlacement => ({
      name,
      x: portPitch * (i + 1) + (i >= 2 ? portPitch / 2 : 0),
      y: 0,
      side: "top",
    }),
  ),
  ...controllerOutputs.map(
    (name, i): PortPlacement => ({
      name,
      x: controllerWidth - portPitch * (controllerOutputs.length - i),
      y: controllerHeight,
      side: "bottom",
    }),
  ),
];

function IoLamps({
  names,
  states,
  heading,
}: {
  names: readonly string[];
  states: readonly boolean[] | undefined;
  heading: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-4 font-mono text-[9px] text-ink-label">{heading}</span>
      {names.map((name, i) => {
        const on = states?.[i] ?? false;
        return (
          <span key={name} className="flex flex-col items-center gap-0.5">
            <PilotLight
              state={on ? "on" : "off"}
              size={9}
              label={`${name} ${on ? "on" : "off"}`}
            />
            <span className="font-mono text-[8px] text-ink-label leading-none">
              {name.slice(1)}
            </span>
          </span>
        );
      })}
    </div>
  );
}

const controller: ComponentView<"controller"> = {
  name: "Controller",
  width: controllerWidth,
  height: controllerHeight,
  ports: controllerPorts,
  Drawing: ({ designation, snapshot, operate, programChanged }) => {
    const powered = snapshot?.powered ?? false;
    const running = (snapshot?.mode ?? "run") === "run";
    return (
      <Housing designation={designation} className="pt-5">
        {controllerPorts.map((port) => (
          <PortLabel key={port.name} port={port} />
        ))}
        <div className="mt-2 flex w-full items-center gap-3 px-4">
          <span className="flex items-center gap-1 font-mono text-[9px] text-ink-label">
            <PilotLight
              state={powered ? "on" : "off"}
              size={9}
              label={powered ? "Powered" : "Not powered"}
            />
            PWR
          </span>
          <span className="flex items-center gap-1 font-mono text-[9px] text-ink-label">
            <PilotLight
              state={powered ? (running ? "on" : "attention") : "off"}
              size={9}
              label={running ? "Mode RUN" : "Mode STOP"}
            />
            {running ? "RUN" : "STOP"}
          </span>
          <span className="flex-1" />
          <RunStopSwitch
            label={`${designation} RUN/STOP switch`}
            running={running}
            operate={operate}
          />
        </div>
        <div className="mt-2 flex w-full flex-col gap-1.5 px-4">
          <IoLamps
            names={controllerInputs}
            states={snapshot?.inputs}
            heading="I"
          />
          <IoLamps
            names={controllerOutputs}
            states={snapshot?.outputs}
            heading="Q"
          />
        </div>
        {programChanged && (
          <span className="absolute bottom-6 left-3 rounded-[6px] border border-amber-lo bg-chip-amber px-1.5 py-0.5 text-[10px] text-amber-ink">
            Changed, not Downloaded
          </span>
        )}
      </Housing>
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
    name: "Push button (NO)",
    contact: "NO",
    colour: "green",
  }),
  "push-button-nc": pushButtonView({
    name: "Push button (NC)",
    contact: "NC",
    colour: "red",
  }),
  "selector-switch": selectorSwitch,
};
