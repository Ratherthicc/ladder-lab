import { z } from "zod";
import { programSchema } from "./program";

/** The Workspace document version this engine reads. */
export const WORKSPACE_VERSION = 1;

const position = z.object({ x: z.number(), y: z.number() });

/** A reference to one Port of one Component, by Component id and Port name. */
export const portRefSchema = z.object({
  component: z.string(),
  port: z.string(),
});

/**
 * A Component in a Workspace. `position` and `portSide` are layout data the engine ignores. `program` is a
 * Controller's edited Program, which only runs once downloaded.
 */
export const componentSchema = z.object({
  id: z.string().min(1),
  model: z.string(),
  position,
  portSide: z.enum(["top", "right", "bottom", "left"]).optional(),
  program: programSchema.optional(),
});

/** Where a Learner moved a Wire's long middle run: a vertical one at `x`, or a horizontal one at `y`. */
export const wireRouteSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("vertical"), x: z.number() }),
  z.object({ kind: z.literal("horizontal"), y: z.number() }),
]);

/** A Wire between two Ports. `route` is layout data the engine ignores; without one the editor picks it. */
export const wireSchema = z.object({
  id: z.string().min(1),
  from: portRefSchema,
  to: portRefSchema,
  route: wireRouteSchema.optional(),
});

export const workspaceSchema = z.object({
  version: z.literal(WORKSPACE_VERSION),
  components: z.array(componentSchema),
  wires: z.array(wireSchema),
});

export type PortRef = z.infer<typeof portRefSchema>;
export type WorkspaceComponent = z.infer<typeof componentSchema>;
export type Wire = z.infer<typeof wireSchema>;
export type WireRoute = z.infer<typeof wireRouteSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
