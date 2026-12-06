/** Public display contract. Never include full endpoint URLs, credentials or request bodies. */
export type DestinationChannel =
  | "chat-model" | "ocr" | "cloud-transcription" | "web-search" | "connector"
  | "research-database" | "express" | "yuandian" | "model-download" | "push" | "mail-server";

export type DestinationState = "configured" | "disabled" | "not-configured" | "unknown";
export type DestinationLocality = "local" | "remote" | "unknown";

export type DataDestination = {
  id: string;
  channel: DestinationChannel;
  channelLabel: string;
  label: string;
  /** Hostname and optional port only; no userinfo, path, query or fragment. */
  domain: string | null;
  locality: DestinationLocality;
  region: string | null;
  regionBasis: string | null;
  dataTypes: string[];
  state: DestinationState;
  note: string | null;
  providerId: string | null;
  modelId: string | null;
  variantId: string | null;
};

export type DestinationStorageLocation = {
  id: string;
  label: string;
  path: string | null;
  /** Existing containing folder, resolved on the service device. */
  openPath: string | null;
  contents: string;
  deletion: string;
  note: string | null;
};

export type DestinationSandboxSettings = {
  enabled: boolean;
  networkMode: "allow" | "block" | "approve";
};

export type DestinationsView = {
  schemaVersion: 1;
  generatedAt: string;
  workspaceId: string | null;
  destinations: DataDestination[];
  currentModel: DataDestination | null;
  storage: DestinationStorageLocation[];
  sandbox: {
    releaseDefault: DestinationSandboxSettings;
    current: DestinationSandboxSettings | null;
    note: string | null;
  };
  notices: string[];
};
