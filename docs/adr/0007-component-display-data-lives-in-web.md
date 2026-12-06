# Component display data lives in apps/web, not with Component Models

ADR 0006 puts each **Component Model**'s **Ports** and behavior in `packages/sim-engine`. How a **Component** looks (its label, its drawing, where each **Port** sits on it and which controls trigger which action) lives in `apps/web`, in one view per **Component Model** keyed by its id. The engine stays about behavior and free of layout, and the views can use React and the theme directly.

## Consequences

- The view registry is typed as a record over every **Component Model** id, so adding a **Component Model** to the engine fails the web typecheck until it has a view.
- A test checks that each view places exactly the **Ports** its **Component Model** defines, since **Port** names are only strings to the type system.
