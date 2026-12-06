import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Address } from "@/components/ui/address";
import { buttonVariants } from "@/components/ui/button";
import { PlayIcon } from "@/components/ui/icons";
import { Panel } from "@/components/ui/panel";
import { PilotLight } from "@/components/ui/pilot-light";
import { Plate } from "@/components/ui/plate";
import { Toast } from "@/components/ui/toast";
import { Well, WellRule } from "@/components/ui/well";

const delay = (seconds: number): CSSProperties => ({
  animationDelay: `${seconds}s`,
});

const moduleCard =
  "lp-rise flex flex-col gap-2 rounded-bezel border border-card-edge bg-linear-to-b from-card-top to-card-bottom px-3 py-3 sm:px-4.5 sm:py-3.5";
const moduleLabel = "font-mono text-[10.2px] text-ink-muted tracking-[0.08em]";

function FlowingWire({
  drawAt,
  energizeAt,
}: {
  drawAt: number;
  energizeAt: number;
}) {
  return (
    <svg
      className="lp-draw min-w-3 flex-[1_1_24px] sm:min-w-6"
      width="64"
      height="12"
      viewBox="0 0 64 12"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={delay(drawAt)}
    >
      <line
        className="lp-flow"
        x1="0"
        y1="6"
        x2="64"
        y2="6"
        stroke="var(--start-green)"
        strokeWidth="3"
        strokeDasharray="6 5"
        strokeLinecap="round"
        style={{ animationDelay: `${energizeAt}s, ${energizeAt + 0.15}s` }}
      />
    </svg>
  );
}

/** A Start button, the Controller and a lamp, then the Rung that links them, energizing in sequence. */
function FirstRung() {
  return (
    <Panel plate="01" title="Your first Rung" className="p-5 sm:p-8">
      <Well className="px-3 py-5 sm:px-6 sm:py-7">
        <div className="flex items-center justify-between gap-1.5 sm:gap-3">
          <div className={`${moduleCard} items-center`} style={delay(0.2)}>
            <span
              aria-hidden="true"
              className="lp-press block size-8.5 rounded-full border border-[rgb(46_40_33/0.3)] bg-[radial-gradient(circle_at_35%_35%,#fff,var(--start-green-hi)_50%,var(--start-green-lo))]"
              style={delay(0.8)}
            />
            <span className={moduleLabel}>START</span>
          </div>
          <FlowingWire drawAt={0.3} energizeAt={0.88} />
          <div className={moduleCard} style={delay(0.38)}>
            <span className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
              <Plate size="sm">PLC</Plate>
              <span className="font-extrabold text-[14px]">Controller</span>
            </span>
            <span className="flex flex-col gap-1 font-mono text-[10.2px] text-ink-muted sm:flex-row sm:gap-3">
              <span className="flex items-center gap-1.5">
                <span className="lp-lamp" style={delay(0.95)}>
                  <PilotLight state="on" size={10} />
                </span>
                I0.0
              </span>
              <span className="flex items-center gap-1.5">
                <span className="lp-lamp" style={delay(1.25)}>
                  <PilotLight state="on" size={10} />
                </span>
                Q0.0
              </span>
            </span>
          </div>
          <FlowingWire drawAt={0.46} energizeAt={1.32} />
          <div className={`${moduleCard} items-center`} style={delay(0.52)}>
            <span className="lp-lamp" style={delay(1.42)}>
              <PilotLight state="on" size={30} label="Lamp on" />
            </span>
            <span className={moduleLabel}>LAMP</span>
          </div>
        </div>
        <WellRule />
        <div className="lp-rise flex flex-col gap-1.5" style={delay(0.62)}>
          <svg
            viewBox="0 0 480 60"
            className="h-auto w-full"
            aria-hidden="true"
            stroke="var(--start-green)"
            strokeWidth="3"
            fill="none"
          >
            <line x1="6" y1="4" x2="6" y2="56" stroke="var(--graphite)" />
            <line x1="474" y1="4" x2="474" y2="56" stroke="var(--graphite)" />
            <line x1="6" y1="30" x2="150" y2="30" />
            <line x1="150" y1="14" x2="150" y2="46" />
            <line
              className="lp-wire"
              x1="170"
              y1="14"
              x2="170"
              y2="46"
              style={delay(1)}
            />
            <line
              className="lp-wire"
              x1="170"
              y1="30"
              x2="326"
              y2="30"
              style={delay(1.06)}
            />
            <path
              className="lp-wire"
              d="M330 14 A16 16 0 0 0 330 46"
              style={delay(1.18)}
            />
            <path
              className="lp-wire"
              d="M350 14 A16 16 0 0 1 350 46"
              style={delay(1.18)}
            />
            <line x1="354" y1="30" x2="474" y2="30" stroke="var(--graphite)" />
          </svg>
          <div className="flex justify-between whitespace-nowrap pr-[2%] pl-[20%] text-[12px] sm:pr-5 sm:pl-27.5 sm:text-[14px] text-ink-muted">
            <span>
              Contact <Address>%I0.0</Address>
            </span>
            <span>
              Coil <Address>%Q0.0</Address>
            </span>
          </div>
        </div>
      </Well>
    </Panel>
  );
}

export function Hero() {
  return (
    <section className="flex flex-1 flex-wrap content-center items-center gap-x-[clamp(64px,8vw,128px)] gap-y-12 pb-31">
      <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-9">
        <h1 className="m-0 display-face text-[clamp(26px,3.8vw,58px)] leading-[1.04]">
          <span className="lp-row" style={delay(0.1)}>
            WIRE IT.
          </span>{" "}
          <span className="lp-row" style={delay(0.6)}>
            RUN IT.
          </span>{" "}
          <span className="lp-row whitespace-nowrap" style={delay(1.1)}>
            <span className="lp-glow">WATCH IT GLOW.</span>
          </span>
        </h1>
        <p
          className="lp-rise m-0 max-w-[30em] text-ink-muted text-xl leading-normal"
          style={delay(1.5)}
        >
          A control cabinet in your browser tab. Wire up Components, program the
          Controller and run the Simulation. Nothing to install.
        </p>
        <div
          className="lp-rise flex flex-wrap gap-3.5 [zoom:1.15]"
          style={delay(1.58)}
        >
          <Link
            href="/sign-up"
            className={buttonVariants({ variant: "primary" })}
          >
            <PlayIcon data-icon="inline-start" aria-hidden="true" />
            Start Lesson 1
          </Link>
          <Link href="/workspace" className={buttonVariants()}>
            Try it without an Account
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="flex min-w-0 flex-[1_1_500px] flex-col sm:[zoom:1.2]">
        <div className="lp-rise" style={delay(0.1)}>
          <FirstRung />
        </div>
        <div
          className="lp-rise lp-toast relative z-2 -mt-6.5 max-w-100 xl:-ml-10 self-start"
          style={delay(1.72)}
        >
          <Toast title="Nice, the lamp is on!">
            You pressed Start, %I0.0 closed the Contact and the Coil drove
            %Q0.0.
          </Toast>
        </div>
      </div>
    </section>
  );
}
