import { useEffect, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceSelect as Select, EvidenceSelectContent as SelectContent } from "./evidence-select";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { readCaseToolDocument } from "../case-tools";
import { draftingCatalogKey, listDraftingTemplates, type DocumentDraftResult } from "../drafting/drafting-client";

export function EvidenceCatalogStyle({ client, workspaceId, path, exportId, disabled, onOpenFile, active = true }: {
  client: LegalworkServerClient; workspaceId: string; path: string; exportId: string; disabled: boolean;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false), [chosenStyle, setStyleId] = useState<string | null>(null);
  const triggerId = useId(), cache = useQueryClient();
  // This popup owns cancellation; a drafting workspace may use the same catalog concurrently.
  const queryKey = [...draftingCatalogKey(client, workspaceId), "evidence-style"];
  const catalog = useQuery({ queryKey, queryFn: ({ signal }) => listDraftingTemplates(client, workspaceId, signal), enabled: active && open, retry: false });
  useEffect(() => { if (!active || !open) void cache.cancelQueries({ queryKey, exact: true }); }, [active, open, client.baseUrl, client.credentialScope, workspaceId, cache]);
  // Starts on the first style the matter's region brings.
  const styles = catalog.data?.styles ?? [], styleId = chosenStyle ?? styles[0]?.id ?? null, selected = styles.find(style => style.id === styleId);
  const apply = useMutation({ mutationFn: async (id: string) => {
    const style = catalog.data?.styles.find(item => item.id === id);
    if (!style || !catalog.data) throw new Error(t("lexorder.drafting.style"));
    const source = await readCaseToolDocument(client, workspaceId, path);
    return client.lexorder<DocumentDraftResult>(`/workspaces/${encodeURIComponent(workspaceId)}/document-restyle`, {
      method: "POST", body: { sourcePath: path, expectedSha256: source.expectedSha256, evidenceCatalogExportId: exportId, styleId: id, styleVersion: style.version, resourceVersion: catalog.data.resourceVersion },
    });
  } });
  const styleLabel = (style: { id: string; name: string }) => style.id === "court-common" ? t("lexorder.evidence.style_court")
    : style.id === "gbt9704" ? t("lexorder.evidence.style_official") : style.name;
  const error = catalog.error ?? apply.error;
  return <Dialog open={active && open} onOpenChange={value => { if (active) setOpen(value); }}>
    <DialogTrigger render={<Button id={triggerId} type="button" variant="outline" size="sm" disabled={!active || disabled || !client.canApprove} />}>{t("lexorder.evidence.style_output")}</DialogTrigger>
    <DialogContent keepMounted initialFocus={active ? undefined : false} finalFocus={active ? undefined : false} className="sm:max-w-xl">
      <DialogHeader><DialogTitle>{t("lexorder.evidence.style_output")}</DialogTitle><DialogDescription>{t("lexorder.evidence.style_copy_note")}</DialogDescription></DialogHeader>
      <p className="break-all text-xs text-muted-foreground">{path}</p>
      {catalog.isPending && <p role="status">{t("common.loading")}</p>}
      <Label>{t("lexorder.drafting.style")}</Label>
      <Select active={active && open} value={selected?.id ?? null} items={styles.map(style => ({ value: style.id, label: styleLabel(style) }))} disabled={apply.isPending} onValueChange={setStyleId}>
        <SelectTrigger aria-label={t("lexorder.drafting.style")}><SelectValue /></SelectTrigger>
        <SelectContent active={active && open}>{styles.map(style => <SelectItem key={style.id} value={style.id}>{styleLabel(style)}</SelectItem>)}</SelectContent>
      </Select>
      {error && <p role="alert" className="text-sm text-destructive">{error instanceof LegalworkServerError && error.code === "source_changed" ? t("lexorder.source.changed") : error instanceof Error ? error.message : t("lexorder.evidence.export_failed")}</p>}
      <Button type="button" disabled={!active || disabled || !selected || !client.canApprove || apply.isPending || apply.isSuccess && apply.variables === selected.id} onClick={() => { if (active && selected) apply.mutate(selected.id); }}>{apply.isPending ? t("common.loading") : t("lexorder.evidence.style_output")}</Button>
      {apply.data && <div className="space-y-2">
        <p className="break-all text-xs">{apply.data.relativePath}</p>
        <Button type="button" variant="outline" disabled={!active} onClick={() => { const result = apply.data; if (active && result) { setOpen(false); onOpenFile({ kind: "file", path: result.relativePath, name: result.relativePath.split("/").at(-1) ?? result.relativePath }, triggerId); } }}>{t("lexorder.evidence.open_word")}</Button>
      </div>}
    </DialogContent>
  </Dialog>;
}
