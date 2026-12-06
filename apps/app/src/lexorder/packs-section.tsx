import { EngineStatusSection } from "./engine-status";
import { engineStatusQueryKey, getEngineStatus } from "./engine-client";
import { useQuery } from "@tanstack/react-query";
import type { ImportedPlugin } from "@/app/lib/extension-imports";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { McpStatusMap } from "@/app/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { pluginFileInstalledName } from "@/react-app/domains/settings/pages/plugin-package-contents";
import {
  LayoutSection,
  LayoutSectionHeader,
  LayoutSectionItem,
  LayoutSectionItemDescription,
  LayoutSectionItemHeader,
  LayoutSectionItemHeaderActions,
  LayoutSectionItemTitle,
  LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";

type PackStatus = "installed" | "needs-configuration" | "connected" | "query-succeeded";

type PacksSectionProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  connectorStatuses?: Readonly<McpStatusMap>;
  /** Timestamps of successful real queries, keyed by installed connector name for this workspace and configuration. */
  successfulQueries?: Readonly<Record<string, string>>;
};

function statusOf(pack: ImportedPlugin, { connectorStatuses, successfulQueries }: Pick<PacksSectionProps, "connectorStatuses" | "successfulQueries">): PackStatus {
  const connectors = pack.files.filter(file => file.objectType === "mcp").map(pluginFileInstalledName);
  if (!connectors.length) return "installed";
  if (connectors.some(name => connectorStatuses?.[name]?.status !== "connected")) return "needs-configuration";
  if (connectors.every(name => Number.isFinite(Date.parse(successfulQueries?.[name] ?? "")))) return "query-succeeded";
  return "connected";
}

export function PacksSection({ client, workspaceId, connectorStatuses, successfulQueries }: PacksSectionProps) {
  const query = useQuery({
    queryKey: ["lexorder-installed-packs", client.baseUrl, workspaceId],
    queryFn: () => client.listCloudPlugins(workspaceId),
  });
  const engine = useQuery({
    queryKey: engineStatusQueryKey(client, workspaceId),
    queryFn: ({ signal }) => getEngineStatus(client, workspaceId, signal),
    refetchInterval: 5_000,
  });
  const enginePluginId = engine.isError ? undefined : engine.data?.installation?.pluginId;
  const packs = Object.values(query.data?.plugins ?? {}).filter(pack =>
    (pack.sourceKind === undefined || pack.sourceKind === "plugin")
    && (pack.pluginId.startsWith("lexorder:") || pack.name.startsWith("lexorder-")),
  ).filter(pack => pack.pluginId !== enginePluginId);
  return <>
  <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.packs_title")}</LayoutSectionTitle></LayoutSectionHeader>
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
    {query.isError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
      {t("lexorder.packs_load_error")}
      <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
    {query.isSuccess && !packs.length && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.packs_empty")}</p>}
    {packs.map(pack => {
      const version = pack.provenance?.version ?? pack.history?.at(-1)?.version;
      const status = statusOf(pack, { connectorStatuses, successfulQueries });
      return <LayoutSectionItem key={pack.pluginId}>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{pack.displayName ?? pack.name}</LayoutSectionItemTitle>
          {version && <LayoutSectionItemDescription>{t("lexorder.packs_version", { version })}</LayoutSectionItemDescription>}
          <LayoutSectionItemHeaderActions>
            <Badge variant="outline">{t(`lexorder.packs_status.${status}`)}</Badge>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>;
    })}
  </LayoutSection>
  <EngineStatusSection key={workspaceId} client={client} workspaceId={workspaceId} />
  </>;
}
