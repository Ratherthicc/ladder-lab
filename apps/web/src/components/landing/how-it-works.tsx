"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PilotLight } from "@/components/ui/pilot-light";
import { Plate } from "@/components/ui/plate";

/** The hero intro runs about this long; the sequence below waits for it so the two never compete. */
const HERO_INTRO_MS = 2600;
/** Must match the `.lp-s-e1` and `.lp-s-e4` delays in landing.css, when card 3's Rung energizes. */
const RUN_AT_MS = 4600;
const COIL_AT_MS = 5150;
const SCAN_TIMES_MS = [4, 3, 4, 5, 4, 3];

type Phase = { started: boolean; running: boolean; coil: boolean };

/** Starts the sequence once the section is in view; reduced motion jumps straight to the end state. */
function useSequence() {
  const ref = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<Phase>({
    started: false,
    running: false,
    coil: false,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const el = ref.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduce || !el || !("IntersectionObserver" in window)) {
      setPhase({ started: true, running: true, coil: true });
      return;
    }

    const heroDone = performance.now() + HERO_INTRO_MS;
    const timers: number[] = [];
    let interval: number | undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        const wait = Math.max(0, heroDone - performance.now());
        timers.push(
          window.setTimeout(() => {
            setPhase((p) => ({ ...p, started: true }));
            timers.push(
              window.setTimeout(() => {
                setPhase((p) => ({ ...p, running: true }));
                interval = window.setInterval(() => setTick((t) => t + 1), 550);
              }, RUN_AT_MS),
              window.setTimeout(
                () => setPhase((p) => ({ ...p, coil: true })),
                COIL_AT_MS,
              ),
            );
          }, wait),
        );
      },
      { threshold: 0.25 },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      for (const t of timers) window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, []);

  return { ref, phase, tick };
}

const card =
  "lp-s-card flex flex-col gap-6 rounded-card border border-card-edge bg-linear-to-b from-card-top to-card-bottom px-3 pt-3 pb-8 shadow-[inset_0_1px_0_var(--highlight),0_2px_0_var(--panel-ledge),0_6px_14px_rgb(46_40_33/0.1)]";
const stage = "h-55 rounded-[14px] shadow-well well-ground [--dot-pitch:18px]";
const strip =
  "flex justify-around rounded-md bg-[#d3ccc4] p-1.5 shadow-[inset_0_1px_2px_rgb(46_40_33/0.28)]";
const tiny = "font-mono text-[8.5px] text-ink-muted tracking-[0.06em]";

function TerminalStrip() {
  return (
    <div className={strip}>
      <span className="size-3 rounded-full bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--screw-mid)_60%,var(--screw-rim))] shadow-[inset_0_0_0_1px_rgb(46_40_33/0.22)]" />
      <span className="size-3 rounded-full bg-[radial-gradient(circle_at_35%_35%,var(--highlight),var(--screw-mid)_60%,var(--screw-rim))] shadow-[inset_0_0_0_1px_rgb(46_40_33/0.22)]" />
    </div>
  );
}

function Module({ plate, className }: { plate: string; className: string }) {
  return (
    <div
      className={`relative box-border flex h-30 w-21 flex-col justify-between rounded-[9px] border p-2 shadow-[inset_0_1px_0_var(--highlight),0_2px_0_var(--panel-ledge)] ${className}`}
    >
      <TerminalStrip />
      <Plate size="sm">{plate}</Plate>
      <TerminalStrip />
    </div>
  );
}

function StepText({
  n,
  title,
  className,
  live = false,
  children,
}: {
  n: string;
  title: string;
  className: string;
  live?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`lp-s-text flex flex-col gap-2.5 px-4 ${className}`}>
      <span
        className={`font-bold font-mono text-[13px] tracking-[0.1em] ${live ? "text-start-green" : "text-ink-muted"}`}
      >
        {n}
      </span>
      <h3 className="m-0 display-face text-[24px] leading-[1.2]">{title}</h3>
      <p className="m-0 text-[17px] text-ink-muted leading-[1.55]">
        {children}
      </p>
    </div>
  );
}

function PlaceStage() {
  return (
    <div
      aria-hidden="true"
      className={`${stage} flex items-center justify-center gap-7`}
    >
      <div className="relative z-0 flex flex-col gap-2 rounded-[10px] bg-chip p-2.5 shadow-[inset_0_1px_0_var(--highlight),0_1px_2px_rgb(46_40_33/0.12)]">
        <span className={tiny}>CATALOG</span>
        <Plate size="sm">PSU</Plate>
        <span className="lp-s-pick">
          <Plate size="sm">BTN</Plate>
        </span>
        <Plate size="sm">PLC</Plate>
      </div>
      <div className="lp-s-zone relative z-1 box-border h-37.5 w-26 rounded-[10px] border-2 border-lamp-off border-dashed">
        <div className="lp-s-drag absolute top-0.5 left-1 box-border flex h-35.5 w-23 flex-col gap-2.5 rounded-[9px] border border-panel-edge bg-linear-to-b from-[#f4efe9] to-[#e5ded7] p-2 shadow-[inset_0_1px_0_var(--highlight),0_2px_0_var(--panel-ledge)]">
          <TerminalStrip />
          <span className="self-start">
            <Plate size="sm">BTN</Plate>
          </span>
          <div className="flex flex-1 items-center justify-center">
            <span className="box-border block size-7.5 rounded-full border-4 border-plate bg-[radial-gradient(circle_at_35%_35%,#5fa572,var(--start-green)_55%,#225e31)]" />
          </div>
          <svg
            aria-hidden="true"
            className="lp-s-cursor absolute -right-3 bottom-6.5"
            width="22"
            height="22"
            viewBox="0 0 22 22"
          >
            <path
              d="M4 2 L18 9 L11.5 11 L9 18 Z"
              fill="var(--graphite)"
              stroke="#fff"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

function WireStage() {
  return (
    <div
      aria-hidden="true"
      className={`${stage} relative flex items-center justify-center gap-16`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 360 220"
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 size-full"
        fill="none"
        strokeLinecap="round"
      >
        <path
          className="lp-s-bad"
          d="M127 154 C 160 206, 200 206, 233 154"
          pathLength={100}
          stroke="var(--stop-red)"
          strokeWidth="3.5"
          strokeDasharray="100"
        />
        <path
          className="lp-s-good"
          d="M127 66 C 160 10, 200 10, 233 66"
          pathLength={100}
          stroke="#2f6b3e"
          strokeWidth="3.5"
          strokeDasharray="100"
        />
        <path
          className="lp-s-flow"
          d="M127 66 C 160 10, 200 10, 233 66"
          stroke="#c9f2d2"
          strokeWidth="1.6"
          strokeDasharray="3 8"
        />
      </svg>
      <Module
        plate="PSU"
        className="border-[#a9a198] bg-linear-to-b from-[#e8e2db] to-[#d8d1c9]"
      />
      <Module
        plate="BTN"
        className="border-panel-edge bg-linear-to-b from-[#f4efe9] to-[#e5ded7]"
      />
      <span
        className={`${tiny} lp-s-chip absolute bottom-3.5 left-1/2 flex [transform:translateX(-50%)] items-center gap-1.5 rounded-full bg-chip px-2 py-0.75 text-stop-red-ink shadow-[inset_0_1px_0_var(--highlight),0_1px_0_rgb(46_40_33/0.063)]`}
      >
        FAULT · UNDO
      </span>
    </div>
  );
}

function RunStage({ phase, tick }: { phase: Phase; tick: number }) {
  const scan = phase.running
    ? `${SCAN_TIMES_MS[tick % SCAN_TIMES_MS.length]} ms`
    : "-- ms";
  return (
    <div
      aria-hidden="true"
      className={`${stage} box-border flex flex-col justify-center gap-4.5 px-7 py-6`}
    >
      <div className="flex justify-between rounded-md bg-lcd px-3 py-2 font-lcd text-[14px] text-lcd-ink shadow-[inset_0_2px_5px_rgb(46_40_33/0.4)]">
        <span>SCAN</span>
        <span>{scan}</span>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 300 60"
        className="h-auto w-full overflow-visible"
        fill="none"
        stroke="var(--start-green)"
        strokeWidth="3"
      >
        <line x1="4" y1="4" x2="4" y2="56" stroke="var(--graphite)" />
        <line x1="296" y1="4" x2="296" y2="56" stroke="var(--graphite)" />
        <line className="lp-s-e1" x1="4" y1="30" x2="90" y2="30" />
        <line className="lp-s-e1" x1="90" y1="14" x2="90" y2="46" />
        <line className="lp-s-e2" x1="108" y1="14" x2="108" y2="46" />
        <line className="lp-s-e3" x1="108" y1="30" x2="200" y2="30" />
        <path className="lp-s-e4" d="M204 14 A16 16 0 0 0 204 46" />
        <path className="lp-s-e4" d="M222 14 A16 16 0 0 1 222 46" />
        <line x1="226" y1="30" x2="296" y2="30" stroke="var(--graphite)" />
        <rect
          className="lp-s-sweep"
          x="2"
          y="0"
          width="6"
          height="60"
          rx="3"
          fill="var(--pilot-green)"
          stroke="none"
        />
      </svg>
      <div className={`${tiny} flex justify-between`}>
        <span className="flex items-center gap-1.25">
          <PilotLight state={phase.running ? "on" : "off"} size={10} />
          %I0.0
        </span>
        <span className="flex items-center gap-1.25">
          <PilotLight state={phase.coil ? "on" : "off"} size={10} />
          %Q0.0
        </span>
      </div>
    </div>
  );
}

export function HowItWorks() {
  const { ref, phase, tick } = useSequence();
  return (
    <section
      id="how"
      ref={ref}
      className={`${phase.started ? "lp-how-on" : "lp-how-wait"} box-border flex min-h-svh flex-col justify-center gap-14 pt-28 pb-12`}
    >
      <h2 className="lp-s-title m-0 display-face text-[clamp(30px,3.4vw,52px)] leading-[1.04]">
        THREE STEPS TO A<br />
        RUNNING SIMULATION
      </h2>

      <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-6 p-0">
        <li className={`${card} lp-s-c1`}>
          <PlaceStage />
          <StepText n="01" title="Place Components" className="lp-s-t1">
            Controllers, power supplies, push buttons and lamps, straight from
            the catalog.
          </StepText>
        </li>
        <li className={`${card} lp-s-c2`}>
          <WireStage />
          <StepText n="02" title="Wire them up" className="lp-s-t2">
            Drag a Wire from Port to Port. Mistakes become Faults you can see
            and undo.
          </StepText>
        </li>
        <li className={`${card} lp-s-c3`}>
          <RunStage phase={phase} tick={tick} />
          <StepText n="03" title="Program and run" className="lp-s-t3" live>
            Write Rungs with Contacts, Coils, Timers and Counters, then watch
            every Scan.
          </StepText>
        </li>
      </ol>

      <div className="lp-s-cta flex justify-center">
        <Link href="/sign-up" className={buttonVariants()}>
          Open a Workspace
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
