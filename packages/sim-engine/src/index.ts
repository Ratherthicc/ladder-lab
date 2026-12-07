/** Browser simulation engine. No React, DOM or network imports (ADR 0001). */
export const SIM_ENGINE_VERSION = "0.0.0";
export { type CatalogEntry, catalog, componentModelIds } from "./catalog";
export type {
  ComponentAction,
  ComponentModelId,
  ComponentSnapshot,
  ControllerMode,
  PortKind,
  SwitchPosition,
} from "./component-models";
export {
  type ParseResult,
  parseWorkspace,
  type WorkspaceError,
  type WorkspaceErrorCode,
} from "./errors";
export { type NetSnapshot, type NetState, netStateOf } from "./nets";
export {
  type Coil,
  type CoilKind,
  type Condition,
  type ContactKind,
  type CounterDeclaration,
  type Program,
  type ProgramError,
  type ProgramErrorCode,
  programSchema,
  type Rung,
  type SymbolicName,
  type TimerDeclaration,
  type TimerType,
} from "./program";
export {
  type CreateSimulationResult,
  createSimulation,
  type DownloadError,
  type DownloadErrorCode,
  type DownloadResult,
  type DownloadWarning,
  type InteractionError,
  type InteractionErrorCode,
  type InteractResult,
  type Simulation,
  type SimulationSnapshot,
  type UpdateWorkspaceResult,
} from "./simulation";
export {
  type PortRef,
  type Wire,
  type WireRoute,
  WORKSPACE_VERSION,
  type Workspace,
  type WorkspaceComponent,
  workspaceSchema,
} from "./workspace";
