# Component Models are TypeScript code in sim-engine, not data

Each **Component Model**, its **Ports** and its behavior, is written as TypeScript in `packages/sim-engine`. A saved **Workspace** references each **Component**'s **Component Model** by id and stores only what differs per **Component**. Behavior such as a power supply cutting its output on a short is ordinary code, typed and tested like the rest of the engine.

## Considered Options

- **Data-driven Component Models (JSON from the backend, editable by Authors)**: lets **Authors** add hardware without a release, but needs a behavior mini-language and an interpreter for it, which is a large design of its own. Revisit when **Authors** need custom hardware.

## Consequences

- Adding or changing a **Component Model** is a code change and a release. **Authors** pick from the catalog that ships with the engine.
- **Component Model** ids are stored in saved **Workspaces**, so an id must never be reused for different hardware, and removing a **Component Model** needs a plan for **Workspaces** that use it.
