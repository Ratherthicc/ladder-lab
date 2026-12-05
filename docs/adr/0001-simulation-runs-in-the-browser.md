# The simulation runs in the browser, not in the Python backend

The PLC scan loop, ladder logic evaluation and Component behavior run client-side in `packages/sim-engine`, a framework-independent TypeScript package. A simulated controller cycles every few milliseconds, and every switch flip on a simulated HMI has to show up immediately. Running that on the server would add network lag to every interaction and cost server resources for every active learner. The Python backend handles everything that isn't the simulation itself: accounts, **Lessons**, saved **Workspaces** and progress.

## Considered Options

- **Simulate on the FastAPI server over WebSockets**: rejected for latency and per-user server cost.
- **One shared engine for both sides (Python on Pyodide/WASM, or a Rust core)**: rejected as too complex for the current stage. Revisit if the server ever needs to replay a simulation, for example to grade a Lesson automatically.

## Consequences

- `sim-engine` must not import React, the DOM or network code, so it can be tested in isolation and run in a Web Worker later.
- The backend cannot run a learner's logic. Any server-side checking of a Lesson's result needs a new decision.
