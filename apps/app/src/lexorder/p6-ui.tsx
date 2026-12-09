import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { lexorderP6Zh, type LexorderP6CopyKey } from "./p6-copy";
import { zoneDiffers, zoneName } from "./zone-time";

export function p6Text(key: LexorderP6CopyKey): string {
  const localized = t(key);
  return localized === key ? lexorderP6Zh[key] : localized;
}

export function p6QueryKey(client: LegalworkServerClient, ...parts: string[]) {
  return ["lexorder-p6", client.baseUrl, client.credentialScope, ...parts];
}

const chinaDateTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatP6Date(value: string): string {
  if (!/(?:Z|T.*[+-]\d{2}:\d{2})$/i.test(value)) return value;
  const milliseconds = Date.parse(value);
  if (Number.isNaN(milliseconds)) return value;
  // Lexorder: say 北京时间 when this computer's clock shows another time, as the calendar does.
  return zoneDiffers("Asia/Shanghai", milliseconds) ? `${chinaDateTime.format(milliseconds)} ${zoneName("Asia/Shanghai")}` : chinaDateTime.format(milliseconds);
}

export function P6Error({ title, error, retry }: { title: string; error: unknown; retry?: () => void }) {
  return <Alert variant="destructive">
    <AlertTitle>{title}</AlertTitle>
    {error instanceof Error && error.message && <AlertDescription className="break-all">{error.message}</AlertDescription>}
    {retry && <Button className="mt-2 w-fit" size="sm" variant="outline" type="button" onClick={retry}>
      {p6Text("lexorder.p6.retry")}
    </Button>}
  </Alert>;
}

export function P6Loading({ children }: { children: string }) {
  return <p role="status" className="py-2 text-sm text-[var(--lw-text-secondary)]">{children}</p>;
}

export function P6Notes({ notes }: { notes: readonly string[] }) {
  const items = [...new Set(notes.filter(Boolean))];
  if (!items.length) return null;
  return <ul className="list-disc space-y-1 break-words ps-4 text-sm text-[var(--lw-text-secondary)]">
    {items.map(note => <li key={note}>{note}</li>)}
  </ul>;
}

export function P6SourceLink({ url, label }: { url: string; label?: string }) {
  if (url.startsWith("/") && !url.startsWith("//")) return <code className="break-all">{url}</code>;
  try {
    const link = new URL(url);
    if (link.protocol !== "https:" && link.protocol !== "http:") return null;
    return <a className="break-all underline underline-offset-2" href={link.href} target="_blank" rel="noopener noreferrer">
      {label ?? link.host}
    </a>;
  } catch {
    return null;
  }
}

export function P6Sources({ basis, links }: { basis: readonly string[]; links: readonly string[] }) {
  if (!basis.some(Boolean) && !links.length) return null;
  return <details className="space-y-2 text-sm">
    <summary className="cursor-pointer text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.sources")}</summary>
    <P6Notes notes={basis} />
    {links.length > 0 && <ul className="space-y-1">
      {[...new Set(links)].map(url => <li key={url}><P6SourceLink url={url} /></li>)}
    </ul>}
  </details>;
}
