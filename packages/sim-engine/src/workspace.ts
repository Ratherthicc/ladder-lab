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
 * A Component in a Workspace. `position` is layout data the engine ignores. `program` is a
 * Controller's edited Program, which only runs once downloaded.
 */
export const componentSchema = z.object({
  id: z.string().min(1),
  model: z.string(),
  position,
  program: programSchema.optional(),
});

export const wireSchema = z.object({
  id: z.string().min(1),
  from: portRefSchema,
  to: portRefSchema,
});

export const workspaceSchema = z.object({
  version: z.literal(WORKSPACE_VERSION),
  components: z.array(componentSchema),
  wires: z.array(wireSchema),
});

export type PortRef = z.infer<typeof portRefSchema>;
export type WorkspaceComponent = z.infer<typeof componentSchema>;
export type Wire = z.infer<typeof wireSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
