# The Workspace editor uses React Flow, driven by the Workspace document

The editor draws **Components** as React Flow (`@xyflow/react`) nodes and each **Port** as a handle, so pan, zoom, drag, selection and drag-to-connect come from the library instead of being built by hand. React Flow runs in controlled mode: the Workspace document is the only source of truth, and nodes and edges are derived from it on every render, never stored on their own.

## Considered Options

- **Hand-rolled SVG**: full control over looks and **Wire** routing and no mapping layer, but pan, zoom, hit-testing, connection dragging and accessibility would all be ours to build and maintain.

## Consequences

- Every editor change is an edit to the Workspace document, which then goes to `Simulation.updateWorkspace`; React Flow's own change events are translated, not applied to separate node state.
- The library's default styling has to be overridden to match the Control Cabinet theme.
