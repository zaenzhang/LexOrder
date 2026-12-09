import type { SourceLocator } from "@legalwork/types/file-source";
import { t } from "@/i18n";
import { SourceVersionError } from "./file-source";

export function SourceLocationNotice({ locator, loading, error, located }: {
  locator: SourceLocator; loading: boolean; error: unknown; located: boolean | null;
}) {
  return <aside className="max-h-56 shrink-0 overflow-auto border-b px-4 py-3 text-xs" aria-label={t("lexorder.source.saved_quote")}>
    <p role={error ? "alert" : "status"} className={error ? "text-destructive" : "text-muted-foreground"}>
      {error ? t(error instanceof SourceVersionError && error.kind === "changed" ? "lexorder.source.changed"
        : error instanceof SourceVersionError && error.kind === "position" ? "lexorder.source.not_located" : "lexorder.source.unavailable")
        : loading ? t("lexorder.source.checking") : t("lexorder.source.verified")}
    </p>
    {locator.locationNote && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{locator.locationNote}</p>}
    <p className="mt-1 text-muted-foreground">{locator.page ? t("lexorder.source.page", { page: locator.page }) : t("lexorder.source.no_page")}
      {locator.paragraph ? ` · ¶ ${locator.paragraph}` : ""}
      {locator.entryIndex !== undefined ? ` · ${t("lexorder.source.record", { number: locator.entryIndex + 1 })}` : ""}
      {locator.lineStart ? ` · ${t("lexorder.source.lines", { from: locator.lineStart, to: locator.lineEnd ?? locator.lineStart })}` : ""}
    </p>
    {!loading && !error && located !== null && <p className="mt-1 text-muted-foreground">{t(located ? "lexorder.source.located" : "lexorder.source.not_located")}</p>}
    {locator.quote && <blockquote className="mt-2 whitespace-pre-wrap border-l-2 pl-3 text-sm">{locator.quote}</blockquote>}
    <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground">SHA-256: {locator.expectedSha256}</p>
  </aside>;
}
