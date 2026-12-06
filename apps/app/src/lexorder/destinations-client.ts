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

export function destinationsQuery(client: DestinationsClient, selection: DestinationSelection = {}) {
  const search = new URLSearchParams();
  if (selection.workspaceId) search.set("workspaceId", selection.workspaceId);
  if (selection.model) {
    search.set("providerId", selection.model.providerID);
    search.set("modelId", selection.model.modelID);
    if (selection.modelVariant !== undefined) search.set("variantId", selection.modelVariant ?? "");
  }
  const suffix = search.size ? "?" + search.toString() : "";
  return {
    queryKey: ["lexorder-destinations", client.baseUrl, client.credentialScope,
      selection.workspaceId, selection.model?.providerID, selection.model?.modelID, selection.modelVariant],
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
