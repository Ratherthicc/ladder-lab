import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { AccountLink } from "@/components/auth/account-link";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { buttonVariants } from "@/components/ui/button";
import { ListIcon, PlayIcon } from "@/components/ui/icons";
import { Panel } from "@/components/ui/panel";
import "@/components/landing/landing.css";

export default function Home() {
  return (
    <div className="lp-page mx-auto box-border flex leading-[normal] w-full max-w-400 flex-col gap-26 px-[clamp(12px,1.4vw,20px)] pt-7 pb-16">
      <div className="mb-14 box-border flex min-h-[calc(min(100svh,1100px)-28px)] flex-col gap-12">
        <header className="lp-rise flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="display-face text-[22px] no-underline hover:text-ink-muted"
          >
            LADDERLAB
          </Link>
          <nav
            aria-label="Main"
            className="flex flex-wrap items-center gap-7 font-semibold text-[15px]"
          >
            <a href="#how" className="no-underline hover:text-ink-muted">
              How it works
            </a>
            <a href="#start" className="no-underline hover:text-ink-muted">
              Lessons
            </a>
            <AccountLink />
          </nav>
        </header>
        <Hero />
      </div>

      <HowItWorks />

      <section id="start" className="lp-view scroll-mt-10">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-x-[clamp(56px,7vw,104px)] gap-y-8 px-[clamp(8px,2.4vw,32px)]">
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
              <h2 className="m-0 display-face text-[clamp(24px,2.2vw,32px)] leading-[1.1]">
                READY WHEN YOU ARE
              </h2>
              <p className="m-0 max-w-[46em] text-[17px] text-ink-muted leading-[1.55]">
                Lesson 1 takes you from an empty Workspace to a lamp you switch
                with your own Program.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 [zoom:1.05]">
              <Link
                href="/sign-up"
                className={buttonVariants({ variant: "primary" })}
              >
                <PlayIcon data-icon="inline-start" aria-hidden="true" />
                Start Lesson 1
              </Link>
              <Link href="/sign-up" className={buttonVariants()}>
                <ListIcon data-icon="inline-start" aria-hidden="true" />
                See all Lessons
              </Link>
              <Link href="/workspace" className={buttonVariants()}>
                Try it without an Account
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Panel>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-rule border-t pt-6">
        <span className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <span className="display-face text-[16px]">LADDERLAB</span>
          <span className="text-[14px] text-ink-muted">
            Learn industrial automation by building it.
          </span>
        </span>
      </footer>
    </div>
  );
}
