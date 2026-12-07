"use client";

import type * as React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type {
  InspectedPort,
  Inspection,
  PortGroup,
} from "@/lib/workspace/inspect";
import { Icon, modelIcon } from "./model-icon";
import { componentViews } from "./views";
import "./inspector.css";

/** Matches the `inspector-out` animation, so the panel unmounts once it has slid away. */
const exitMs = 220;

const groupTitle: Record<PortGroup["role"], string> = {
  input: "Inputs",
  output: "Outputs",
  port: "Ports",
};

function rungList(rungs: readonly number[]): string {
  const names = rungs.map(String);
  return names.length === 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** What the "Used in" chip says, spelled out for its tooltip. */
function usage(role: "input" | "output", rungs: readonly number[]): string {
  if (rungs.length === 0) {
    return role === "input"
      ? "No Rung reads this input"
      : "No Rung sets this output";
  }
  if (rungs.length === 1) {
    return role === "input"
      ? `A Contact in Rung ${rungs[0]} reads this input`
      : `The Coil in Rung ${rungs[0]} sets this output`;
  }
  return role === "input"
    ? `Contacts in Rungs ${rungList(rungs)} read this input`
    : `Coils in Rungs ${rungList(rungs)} set this output`;
}

type Tip = { text: string; x: number; y: number; shown: boolean };

/** Mounted hidden first, so showing it plays the fade-in. */
const hiddenTip: Tip = { text: "", x: 0, y: 0, shown: false };

function RungChip({
  role,
  port,
  onTip,
}: {
  role: "input" | "output";
  port: InspectedPort;
  onTip: (tip: Tip | undefined) => void;
}) {
  const text = usage(role, port.rungs);
  const live = role === "output" && port.signal === "on";
  const show = (event: React.SyntheticEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onTip({
      text,
      x: rect.right + 14,
      y: rect.top + rect.height / 2,
      shown: true,
    });
  };
  const hide = () => onTip(undefined);
  const label =
    port.rungs.length === 0
      ? "Not used"
      : port.rungs.length === 1
        ? `Rung ${port.rungs[0]}`
        : `${port.rungs.length} Rungs`;
  return (
    <button
      type="button"
      className={`rg${port.rungs.length === 0 ? " none" : live ? " live" : ""}`}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {port.rungs.length > 0 && (
        <Icon size={14}>
          <path d="M5 3v18M19 3v18M5 9h14M5 15h14" />
        </Icon>
      )}
      {label}
      <span className="sr-only">: {text}</span>
    </button>
  );
}

function PortRow({
  group,
  port,
  onTip,
}: {
  group: PortGroup;
  port: InspectedPort;
  onTip: (tip: Tip | undefined) => void;
}) {
  const role = group.role;
  return (
    <div className={role === "port" ? "prt bare" : "prt"}>
      <span
        className={`led${port.signal === "off" ? "" : ` ${port.signal}`}`}
        role="img"
        aria-label={
          port.signal === "off" ? "Off" : port.signal === "on" ? "On" : "Short"
        }
      />
      <span className="chip">{port.address ?? port.port}</span>
      {port.links.length === 0 ? (
        <span className="to empty">Not wired</span>
      ) : (
        <span>
          <span className="to">
            {port.links
              .map((l) => `${componentViews[l.model].name} ${l.component}`)
              .join(", ")}
          </span>
          <span className="via">
            {port.links
              .map((l) => `Port ${l.port} · Wire ${l.wire}`)
              .join(", ")}
          </span>
        </span>
      )}
      {role !== "port" && <RungChip role={role} port={port} onTip={onTip} />}
    </div>
  );
}

function meta(inspection: Inspection): string {
  if (inspection.model === "controller") {
    const [inputs, outputs] = inspection.groups;
    return `${inputs?.ports.length ?? 0} inputs · ${outputs?.ports.length ?? 0} outputs`;
  }
  const count = inspection.groups[0]?.ports.length ?? 0;
  return `${count} ${count === 1 ? "Port" : "Ports"}`;
}

/**
 * The panel for the one selected Component: its Ports, what they are wired to and, on a
 * Controller, which Rungs use each I/O Port. `leaving` plays the exit before it unmounts.
 */
export function Inspector({
  inspection: incoming,
  leaving,
  programOpen,
  onClose,
  onEditProgram,
}: {
  inspection: Inspection;
  leaving: boolean;
  programOpen: boolean;
  onClose: () => void;
  onEditProgram: () => void;
}) {
  const [tip, setTip] = useState<Tip>(hiddenTip);
  const onTip = (next: Tip | undefined) =>
    setTip((current) => next ?? { ...current, shown: false });
  const { inspection, phase, settle } = useSwap(incoming);
  const controller = inspection.model === "controller";
  const frameRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const size = useMeasuredSize(frameRef, contentRef, phase !== "out");
  const sizeBefore = useRef(size);
  if (phase === "out") sizeBefore.current = size;
  const resizeMs = resizeDuration(sizeBefore.current, size);
  useEffect(() => {
    if (phase !== "resize") return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(settle, quick ? 0 : resizeMs * contentLeadIn);
    return () => clearTimeout(timer);
  }, [phase, resizeMs, settle]);
  return (
    <aside
      ref={frameRef}
      className={`inspector ${leaving ? "out-l" : "in-l"}`}
      style={
        size && {
          width: size.width,
          height: size.height,
          transitionDuration: `${resizeMs}ms`,
        }
      }
      aria-labelledby="inspector-title"
    >
      <div
        ref={contentRef}
        key={inspection.id}
        className={`insp-content ${phase}`}
      >
        <div className="insp-h">
          <span className={controller ? "cap dk" : "cap"}>
            <Icon size={22}>{modelIcon[inspection.model]}</Icon>
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="kick">{inspection.id}</span>
            <span className="ttl" id="inspector-title">
              {componentViews[inspection.model].name}
            </span>
            <span className="meta">{meta(inspection)}</span>
          </span>
          <button
            type="button"
            className="ib tip-b"
            aria-label="Close inspector"
            data-tip="Close"
            onClick={onClose}
          >
            <Icon size={16}>
              <path d="M18 6 6 18M6 6l12 12" />
            </Icon>
          </button>
        </div>
        <div className="body" onScroll={() => onTip(undefined)}>
          {inspection.groups.map((group) => {
            const wired = group.ports.filter((p) => p.links.length > 0).length;
            return (
              <section key={group.role} className="sec">
                <div className="sec-h">
                  <h3 className="sec-t">
                    {groupTitle[group.role]}
                    <span className="sec-c">
                      {wired} of {group.ports.length} wired
                    </span>
                  </h3>
                  {group.role !== "port" && (
                    <span className="col">Used in</span>
                  )}
                </div>
                {group.ports.map((port) => (
                  <PortRow
                    key={port.port}
                    group={group}
                    port={port}
                    onTip={onTip}
                  />
                ))}
              </section>
            );
          })}
        </div>
        {controller && (
          <div className="insp-f">
            <button
              type="button"
              className="btn"
              aria-expanded={programOpen}
              onClick={onEditProgram}
            >
              <Icon size={18}>
                <path d="M4 3v18M20 3v18M4 8h4M11 8h2M16 8h4M4 16h16M8 5v6M11 5v6" />
              </Icon>
              Edit Program
            </button>
          </div>
        )}
      </div>
      {createPortal(
        <div
          className={`inspector-tip${tip.shown && !leaving ? " shown" : ""}`}
          aria-hidden="true"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </div>,
        document.body,
      )}
    </aside>
  );
}

/**
 * The frame's outer size for its content's, so CSS can transition between Components of different
 * sizes. `undefined` until first measured, so the panel opens at its natural size.
 */
function useMeasuredSize(
  frameRef: React.RefObject<HTMLElement | null>,
  contentRef: React.RefObject<HTMLElement | null>,
  /** Off while the old content fades out, so the frame holds its size until the new content is in. */
  tracking: boolean,
): { width: number; height: number } | undefined {
  const [size, setSize] = useState<{ width: number; height: number }>();
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!frame || !content || !tracking) return;
    const measure = () => {
      const width = content.offsetWidth + frame.offsetWidth - frame.clientWidth;
      const height =
        content.offsetHeight + frame.offsetHeight - frame.clientHeight;
      setSize((current) =>
        current?.width === width && current.height === height
          ? current
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  });
  return size;
}

/** Matches `inspector-content-out`. */
const contentOutMs = 80;

/** The new content starts fading in this far through the resize, so the two motions overlap. */
const contentLeadIn = 0.6;

/**
 * Scales the resize with the distance travelled, so a small change doesn't crawl and a large one
 * doesn't race. Zero when nothing changes.
 */
function resizeDuration(
  from: { width: number; height: number } | undefined,
  to: { width: number; height: number } | undefined,
): number {
  if (!from || !to) return 0;
  const distance = Math.max(
    Math.abs(to.height - from.height),
    Math.abs(to.width - from.width),
  );
  if (distance === 0) return 0;
  return Math.round(Math.min(340, 170 + distance * 0.35));
}

type SwapPhase = "shown" | "out" | "resize" | "in";

/**
 * Sequences a switch to another Component: the old content fades out, the frame resizes while
 * empty, then the new content fades in. Updates to the same Component show at once.
 */
function useSwap(incoming: Inspection): {
  inspection: Inspection;
  phase: SwapPhase;
  /** Skips the rest of the resize, for a switch that doesn't change the frame's size. */
  settle: () => void;
} {
  const [shownId, setShownId] = useState(incoming.id);
  const [phase, setPhase] = useState<SwapPhase>("shown");
  const held = useRef(incoming);
  if (incoming.id === shownId) held.current = incoming;
  const switching = incoming.id !== shownId;
  const quick = useRef(false);

  useEffect(() => {
    quick.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  }, []);

  useEffect(() => {
    if (!switching) return;
    setPhase("out");
    const timer = setTimeout(
      () => {
        setShownId(incoming.id);
        setPhase("resize");
      },
      quick.current ? 0 : contentOutMs,
    );
    return () => clearTimeout(timer);
  }, [switching, incoming.id]);

  const settle = useCallback(() => setPhase("in"), []);
  return { inspection: held.current, phase, settle };
}

/**
 * Keeps the last inspected id for one exit animation after the selection clears, or not at all
 * when reduced motion is asked for.
 */
export function useInspected(id: string | undefined): {
  shown: string | undefined;
  leaving: boolean;
} {
  const [shown, setShown] = useState(id);
  if (id !== undefined && id !== shown) setShown(id);
  useEffect(() => {
    if (id !== undefined) return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setShown(undefined), quick ? 0 : exitMs);
    return () => clearTimeout(timer);
  }, [id]);
  return { shown, leaving: id === undefined && shown !== undefined };
}
