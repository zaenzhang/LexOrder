import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { legalResearchProviders } from "@legalwork/types/legal-research";
import { isMcpOnlyResearchProvider, officialLegalResearchMcpEntries } from "@/app/legal-research-mcp";
import type { RegionalResearchSource } from "@legalwork/types/lexorder-resource-catalog";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { ExternalLink } from "lucide-react";
import { openDesktopUrl } from "@/app/lib/desktop";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { resourceCatalogCopy } from "./resource-catalog-copy";
import { useResourceCatalog } from "./resource-catalog-client";
import { ResourceScopeSelect } from "./resource-scope-select";
import {
  LayoutSection,
  LayoutSectionDescription,
  LayoutSectionHeader,
  LayoutSectionItem,
  LayoutSectionItemDescription,
  LayoutSectionItemHeader,
  LayoutSectionItemHeaderActions,
  LayoutSectionItemTitle,
  LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";

type ResearchSource = RegionalResearchSource;

const capabilityLabels = {
  open: "lexorder.research_sources_cap_open",
  search: "lexorder.research_sources_cap_search",
  fullText: "lexorder.research_sources_cap_full_text",
} satisfies Record<keyof ResearchSource["capabilities"], string>;

function SourceCapabilities({ capabilities }: { capabilities: ResearchSource["capabilities"] }) {
  const fields: (keyof ResearchSource["capabilities"])[] = ["open", "search", "fullText"];
  return <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--lw-text-secondary)]">
    {fields.map(field => <div key={field} className="flex gap-1">
      <dt className="font-medium">{t(capabilityLabels[field])}</dt>
      <dd>{t(`lexorder.research_sources_check.${capabilities[field]}`)}</dd>
    </div>)}
  </dl>;
}

/** `defaultScope` is the jurisdiction the list starts on; without it, the recommended sources of the matter or region. */
export function ResearchSourcesSection({ client, workspaceId, defaultScope = "recommended" }: { client: LegalworkServerClient; workspaceId?: string | null; defaultScope?: string }) {
  const location = useLocation();
  const passwords = useQuery({
    queryKey: ["browser-passwords", client.baseUrl, client.credentialScope],
    queryFn: () => client.listBrowserPasswords(), enabled: client.canApprove,
  });
  const [params, setParams] = useSearchParams();
  const search = params.get("legalResourceSearch") ?? "";
  const selection = params.get("legalResourceScope") ?? defaultScope;
  const setSearch = (value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set("legalResourceSearch", value); else next.delete("legalResourceSearch");
    return next;
  }, { replace: true });
  const setSelection = (value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value === defaultScope) next.delete("legalResourceScope"); else next.set("legalResourceScope", value);
    return next;
  }, { replace: true });
  const copy = resourceCatalogCopy();
  const { query, recommended, scopeError, scopePending, refresh } = useResourceCatalog(client, workspaceId, selection);
  const needle = search.trim().toLowerCase();
  const sources = query.data?.sources.filter(source =>
    `${source.name} ${source.region ?? ""}`.toLowerCase().includes(needle),
  ) ?? [];

  return <LayoutSection>
    <LayoutSectionHeader>
      <LayoutSectionTitle>{copy.title}</LayoutSectionTitle>
      <LayoutSectionDescription>{copy.loginHint}</LayoutSectionDescription>
    </LayoutSectionHeader>
    <ResourceScopeSelect value={selection} recommended={recommended} workspaceId={workspaceId} onChange={setSelection} />
    {(scopePending || query.isPending && !scopeError) && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
    {(query.isError || scopeError) && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
      {copy.loadError}
      <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>{t("common.refresh")}</Button>
    </div>}
    {query.data && <details className="space-y-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer">{copy.gaps}</summary>
      <p>{copy.versions}：{query.data.versions.mainlandSources}；{copy.checked}：{query.data.versions.researchProvidersCheckedAt}</p>
      <p>{copy.statutes}：{query.data.statutes.length}；{copy.templates}：{query.data.templates.length}；{copy.styles}：{query.data.styles.length}。</p>
      {query.data.citations.map(profile => <p key={profile.jurisdiction}>{jurisdictionLabel(profile.jurisdiction)}：{profile.level === "original-text" ? copy.original : profile.level === "format-only" ? copy.format : copy.unavailable}{profile.version ? `（${profile.version === "bundled" ? copy.bundled : profile.version}）` : ""}</p>)}
      {query.data.gaps.map(note => <p key={note}>{note}</p>)}
      <p>{copy.connectedHint}</p>
    </details>}
    {query.data && <Input
      type="search"
      aria-label={t("lexorder.research_sources_filter")}
      placeholder={t("lexorder.research_sources_filter")}
      value={search}
      onChange={event => setSearch(event.currentTarget.value)}
    />}
    {query.data && !sources.length && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.research_sources_empty")}</p>}
    {sources.length > 0 && <div role="region" aria-label={t("lexorder.research_sources_title")} tabIndex={0} className="max-h-[min(60vh,38rem)] overflow-y-auto rounded-[var(--lw-radius-lg)] focus-visible:outline-ring">
      <LayoutSection>
        {sources.map(source => {
          const provider = legalResearchProviders.find(item => item.id === (source.providerId ?? source.id));
          const connections = passwords.data?.items.filter(connection => connection.websites.some(site =>
            Boolean(provider && site.providerId === provider.id) || site.url === source.url || site.url === provider?.researchUrl,
          )) ?? [];
          const mcpEntries = officialLegalResearchMcpEntries.filter(entry => entry.researchProviderId === provider?.id);
          const connectPath = provider && !isMcpOnlyResearchProvider(provider.id) ? "/settings/extensions?connection=" + encodeURIComponent("research:" + provider.id)
            + "&returnTo=" + encodeURIComponent(location.pathname + location.search) : undefined;
          return <LayoutSectionItem key={source.id}>
          <LayoutSectionItemHeader>
            <LayoutSectionItemTitle className="flex-wrap">
              {source.name}
              <Badge variant="outline">{t(`lexorder.research_sources_category.${source.category}`)}</Badge>
            </LayoutSectionItemTitle>
            <LayoutSectionItemDescription className="flex flex-wrap gap-x-3">
              {source.region && <span>{source.region}</span>}
              {source.requiresLogin && <span>{t("lexorder.research_sources_login")}</span>}
              <span>{t("lexorder.research_sources_checked_on", { date: source.verifiedOn })}</span>
            </LayoutSectionItemDescription>
            <LayoutSectionItemHeaderActions>
              {mcpEntries.map(entry => <Button key={entry.id} type="button" variant="outline" size="sm" nativeButton={false}
                render={<Link to={"/settings/extensions?connection=" + encodeURIComponent("service:" + entry.id) + "&returnTo=" + encodeURIComponent(location.pathname + location.search)} />}>
                {entry.name}
              </Button>)}
              {connectPath && <Button type="button" variant="outline" size="sm" nativeButton={false}
                aria-label={source.name + "：" + (connections.length ? copy.loginManage : copy.loginSetup)}
                disabled={!client.canApprove} render={<Link to={connectPath} />}>
                {passwords.isError ? copy.loginReadError : passwords.isPending && client.canApprove ? t("common.loading") : connections.length ? `${copy.loginSaved}（${connections.length}）` : copy.loginSetup}
              </Button>}
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t("lexorder.research_sources_open_named", { name: source.name })}
                onClick={() => void openDesktopUrl(source.url).catch(() => toast.error(t("lexorder.research_sources_open_error")))}
              >
                <ExternalLink aria-hidden="true" />
                {t("lexorder.research_sources_open")}
              </Button>
            </LayoutSectionItemHeaderActions>
          </LayoutSectionItemHeader>
          <SourceCapabilities capabilities={source.capabilities} />
          <LayoutSectionItemDescription>{source.notes}</LayoutSectionItemDescription>
        </LayoutSectionItem>;
        })}
      </LayoutSection>
    </div>}
  </LayoutSection>;
}
