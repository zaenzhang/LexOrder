/** The binding belongs to the case, rather than to an installed plugin package. */
export type LexorderEngineBinding = {
  version: 1;
  workspaceId: string;
  engineCaseId: string;
  engineCaseDir: string;
  createdAt: string;
  profileVersion: string;
};

export type EngineBindingState =
  | "unbound"
  | "ready"
  | "missing-local-case"
  | "case-mismatch"
  | "invalid-binding";

export type LexorderEngineSettings = {
  version: 1;
  enabled: boolean;
};

export type LexorderEnginePhase =
  | "not-installed"
  | "installed"
  | "needs-configuration"
  | "connected"
  | "query-succeeded";

/** Version/digest are displayed observations, never an install or execution gate. */
export type LexorderEngineInstallation = {
  pluginId: string;
  version: string | null;
  sha256: string | null;
};

export type LexorderEngineStatus = {
  workspaceId: string;
  /** Additive snapshot metadata; older servers may omit these fields. */
  busy?: boolean;
  observedAt?: string;
  enabled: boolean;
  phase: LexorderEnginePhase;
  installation: LexorderEngineInstallation | null;
  bindingState: EngineBindingState;
  configured: boolean;
  connected: boolean;
  querySucceeded: boolean;
  connectedAt: string | null;
  lastQueryAt: string | null;
  lastQueryTool: string | null;
  message: string;
};