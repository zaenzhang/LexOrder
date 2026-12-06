import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { openDesktopUrl } from "@/app/lib/desktop";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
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

type Capability = "verified" | "documented" | "unverified" | "unavailable" | "login-required";
type ResearchSource = {
  id: string;
  name: string;
  category: "official-free" | "official-login" | "commercial";
  region?: string;
  url: string;
  requiresLogin: boolean;
  verifiedOn: string;
  capabilities: Record<"open" | "search" | "fullText", Capability>;
  notes: string;
};
type ResearchSources = { version: string; verifiedOn: string; sources: ResearchSource[] };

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

export function ResearchSourcesSection({ client }: { client: LegalworkServerClient }) {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["lexorder-research-sources", client.baseUrl],
    queryFn: ({ signal }) => client.lexorder<ResearchSources>("/research-sources", { signal }),
  });
  const needle = search.trim().toLowerCase();
  const sources = query.data?.sources.filter(source =>
    `${source.name} ${source.region ?? ""}`.toLowerCase().includes(needle),
  ) ?? [];

  return <LayoutSection>
    <LayoutSectionHeader>
      <LayoutSectionTitle>{t("lexorder.research_sources_title")}</LayoutSectionTitle>
      <LayoutSectionDescription>{t("lexorder.research_sources_commercial_hint")}</LayoutSectionDescription>
      {query.data && <LayoutSectionDescription>
        {t("lexorder.research_sources_registry", { version: query.data.version, date: query.data.verifiedOn })}
      </LayoutSectionDescription>}
    </LayoutSectionHeader>
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
    {query.isError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
      {t("lexorder.research_sources_load_error")}
      <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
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
        {sources.map(source => <LayoutSectionItem key={source.id}>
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
        </LayoutSectionItem>)}
      </LayoutSection>
    </div>}
  </LayoutSection>;
}
