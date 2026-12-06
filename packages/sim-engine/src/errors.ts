import type { z } from "zod";
import {
  type ComponentModel,
  componentModels,
  isComponentModelId,
} from "./component-models";
import {
  WORKSPACE_VERSION,
  type Workspace,
  workspaceSchema,
} from "./workspace";

export type WorkspaceErrorCode =
  | "unsupported-version"
  | "invalid-document"
  | "duplicate-id"
  | "unknown-component-model"
  | "unknown-component"
  | "unknown-port"
  | "program-not-supported"
  | "incompatible-ports";

/** One problem in a Workspace document; `path` points into the document. */
export interface WorkspaceError {
  code: WorkspaceErrorCode;
  path: (string | number)[];
  message: string;
}

export type ParseResult =
  | { ok: true; workspace: Workspace }
  | { ok: false; errors: WorkspaceError[] };

/** Checks the document's shape, then that every reference in it resolves. */
export function parseWorkspace(document: unknown): ParseResult {
  const version = (document as { version?: unknown } | null)?.version;
  if (version !== WORKSPACE_VERSION) {
    return {
      ok: false,
      errors: [
        {
          code: "unsupported-version",
          path: ["version"],
          message: `Expected version ${WORKSPACE_VERSION}, got ${JSON.stringify(version)}`,
        },
      ],
    };
  }

  const parsed = workspaceSchema.safeParse(document);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map(fromZodIssue) };
  }

  const errors = checkReferences(parsed.data);
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, workspace: parsed.data };
}

function fromZodIssue(issue: z.core.$ZodIssue): WorkspaceError {
  return {
    code: "invalid-document",
    path: issue.path.map((key) =>
      typeof key === "symbol" ? String(key) : key,
    ),
    message: issue.message,
  };
}

function checkReferences(workspace: Workspace): WorkspaceError[] {
  const errors: WorkspaceError[] = [];
  const models = new Map<string, ComponentModel>();

  workspace.components.forEach((component, index) => {
    if (models.has(component.id)) {
      errors.push({
        code: "duplicate-id",
        path: ["components", index, "id"],
        message: `Component id "${component.id}" is used more than once`,
      });
    }
    if (!isComponentModelId(component.model)) {
      errors.push({
        code: "unknown-component-model",
        path: ["components", index, "model"],
        message: `Unknown Component Model "${component.model}"`,
      });
      return;
    }
    const model: ComponentModel = componentModels[component.model];
    models.set(component.id, model);
    if (component.program && !model.download) {
      errors.push({
        code: "program-not-supported",
        path: ["components", index, "program"],
        message: `Component "${component.id}" does not run a Program`,
      });
    }
  });

  const wireIds = new Set<string>();
  workspace.wires.forEach((wire, index) => {
    if (wireIds.has(wire.id)) {
      errors.push({
        code: "duplicate-id",
        path: ["wires", index, "id"],
        message: `Wire id "${wire.id}" is used more than once`,
      });
    }
    wireIds.add(wire.id);

    const kinds = (["from", "to"] as const).map((end) => {
      const ref = wire[end];
      const component = workspace.components.find(
        (c) => c.id === ref.component,
      );
      if (!component) {
        errors.push({
          code: "unknown-component",
          path: ["wires", index, end, "component"],
          message: `No Component with id "${ref.component}"`,
        });
        return undefined;
      }
      const model = models.get(ref.component);
      if (!model) return undefined;
      const port = model.ports.find((p) => p.name === ref.port);
      if (!port) {
        errors.push({
          code: "unknown-port",
          path: ["wires", index, end, "port"],
          message: `Component "${ref.component}" has no Port "${ref.port}"`,
        });
        return undefined;
      }
      return port.kind;
    });

    const [fromKind, toKind] = kinds;
    if (fromKind && toKind && fromKind !== toKind) {
      errors.push({
        code: "incompatible-ports",
        path: ["wires", index],
        message: `A Wire cannot join a ${fromKind} Port to a ${toKind} Port`,
      });
    }
  });

  return errors;
}
