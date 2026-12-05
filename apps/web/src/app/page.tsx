import { SIM_ENGINE_VERSION } from "@ladderlab/sim-engine";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-16">
      <h1 className="text-3xl font-semibold tracking-tight">LadderLab</h1>
      <p className="text-muted-foreground">
        Simulation engine v{SIM_ENGINE_VERSION}
      </p>
    </main>
  );
}
