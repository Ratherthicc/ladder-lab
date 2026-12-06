# The API stores Workspace documents without checking their contents

The FastAPI backend stores a **Workspace** document as JSONB after checking only that it is a JSON object with an integer `version` under a size cap. Whether its **Components**, **Ports** and **Wires** make sense is checked in the browser by `sim-engine` when the document is loaded. Full validation needs the **Component Model** catalog, which lives only in `sim-engine` (ADR 0006), and the backend can't run it (ADR 0001).

## Considered Options

- **Validate against a JSON Schema generated from the engine's Zod schema**: catches shape errors but not unknown **Ports** or **Wires** between incompatible **Ports**, and is a second copy of the schema to keep in step.

## Consequences

- A saved document can fail to load, for example after a **Component Model** is removed, so the editor must handle a rejected document instead of assuming saved means valid.
- Anything server-side that needs to understand a document, such as checking a **Lesson** result, needs a new decision.
