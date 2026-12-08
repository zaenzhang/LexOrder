import type { DestinationsView } from "@legalwork/types/lexorder-destinations";

/** Structural view of the existing LegalworkServerClient, not a second HTTP client. */
export type DestinationsClient = {
  baseUrl: string;
  credentialScope?: string;
  lexorder: <T = unknown>(path: string, options?: { signal?: AbortSignal }) => Promise<T>;
};

export type DestinationSelection = {
  workspaceId?: string;
  model?: { providerID: string; modelID: string };
  modelVariant?: string | null;
};

export type DestinationFolderHost = {
  info: () => Promise<{ running: boolean; baseUrl: string | null }>;
  open: (path: string) => Promise<void>;
};

export function selectedDestinationModel(model: DestinationSelection["model"]) {
  const providerID = model?.providerID.trim();
  const modelID = model?.modelID.trim();
  return providerID && modelID ? { providerID, modelID } : undefined;
}

export function destinationsQuery(client: DestinationsClient, selection: DestinationSelection = {}) {
  const model = selectedDestinationModel(selection.model);
  const search = new URLSearchParams();
  if (selection.workspaceId) search.set("workspaceId", selection.workspaceId);
  if (model) {
    search.set("providerId", model.providerID);
    search.set("modelId", model.modelID);
    if (selection.modelVariant !== undefined) search.set("variantId", selection.modelVariant ?? "");
  }
  const suffix = search.size ? "?" + search.toString() : "";
  return {
    queryKey: ["lexorder-destinations", client.baseUrl, client.credentialScope,
      selection.workspaceId, model?.providerID, model?.modelID, model ? selection.modelVariant : undefined],
    queryFn: ({ signal }: { signal: AbortSignal }) => client.lexorder<DestinationsView>("/destinations" + suffix, { signal }),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  };
}

/** The current desktop sidecar must match; a loopback-looking remote URL alone is insufficient. */
export function isDestinationServiceLocal(baseUrl: string, info: { running: boolean; baseUrl: string | null }): boolean {
  if (!info.running || !info.baseUrl) return false;
  try {
    const client = new URL(baseUrl);
    const desktop = new URL(info.baseUrl);
    return client.origin === desktop.origin
      && client.pathname.replace(/\/+$/u, "") === desktop.pathname.replace(/\/+$/u, "");
  } catch { return false; }
}

export async function openDestinationFolder(host: DestinationFolderHost, client: DestinationsClient, path: string): Promise<void> {
  if (!isDestinationServiceLocal(client.baseUrl, await host.info())) {
    throw new Error("此目录位于连接的服务设备，请在那台设备上打开。");
  }
  await host.open(path);
}
