import { SIM_ENGINE_VERSION } from "@ladderlab/sim-engine";
import { AccountLink } from "@/components/auth/account-link";

export default function Home() {
  return (
    <>
      <header className="flex justify-end p-4">
        <AccountLink />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-2 p-16">
        <h1 className="text-3xl font-semibold tracking-tight">LadderLab</h1>
        <p className="text-muted-foreground">
          Simulation engine v{SIM_ENGINE_VERSION}
        </p>
      </main>
    </>
  );
}
