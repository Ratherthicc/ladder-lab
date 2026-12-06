/** Browser simulation engine. No React, DOM or network imports (ADR 0001). */
export const SIM_ENGINE_VERSION = "0.0.0";
export type { ComponentModelId, PortKind } from "./component-models";
export type { WorkspaceError, WorkspaceErrorCode } from "./errors";
export {
  type ComponentSnapshot,
  type CreateSimulationResult,
  createSimulation,
  type NetSnapshot,
  type NetState,
  type Simulation,
  type SimulationSnapshot,
  snapshot,
} from "./simulation";
export {
  type PortRef,
  type Wire,
  WORKSPACE_VERSION,
  type Workspace,
  type WorkspaceComponent,
  workspaceSchema,
} from "./workspace";
