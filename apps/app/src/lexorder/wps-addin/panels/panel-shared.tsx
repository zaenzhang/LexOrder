import { useEffect, useId, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { draftingCatalogKey, listDraftingTemplates, type DocumentDraftResult } from "@/lexorder/drafting/drafting-client";

export function usePanelLifetime() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  return alive;
}

export function panelError(error: unknown, fallback: string): string {
  return error instanceof Error && /\p{Script=Han}/u.test(error.message) ? error.message : fallback;
}

export function useDraftingCatalog(client: LegalworkServerClient, workspaceId: string) {
  return useQuery({
    queryKey: draftingCatalogKey(client, workspaceId),
    queryFn: ({ signal }) => listDraftingTemplates(client, workspaceId, signal),
    enabled: Boolean(workspaceId),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useRefreshChangedCatalog(client: LegalworkServerClient, workspaceId: string) {
  const cache = useQueryClient();
  return (error: unknown) => {
    if (error instanceof LegalworkServerError && error.code === "lexorder_drafting_scope_changed") {
      void cache.invalidateQueries({ queryKey: draftingCatalogKey(client, workspaceId) });
    }
  };
}

export function ChoiceField({ label, value, options, placeholder, disabled, onChange }: {
  label: string;
  value: string | null;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return <div className="grid min-w-0 gap-2">
    <Label htmlFor={id}>{label}</Label>
    <Select value={value} items={options} disabled={disabled}
      onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

export function CatalogError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return <div className="grid gap-3">
    <p role="alert" className="text-sm text-destructive">无法读取案件的模板和版式，请检查本地服务连接后重试。</p>
    <Button type="button" variant="outline" disabled={retrying} onClick={onRetry}>{retrying ? "正在重新加载…" : "重新加载"}</Button>
  </div>;
}

export function DocumentResultSummary({ result, opening, openError, onOpen }: {
  result: DocumentDraftResult;
  opening: boolean;
  openError: string | null;
  onOpen: () => void;
}) {
  const warnings = Array.from(new Set([
    ...result.warnings,
    ...(result.labelStatus === "not-written" ? ["生成内容标识未写入，请查看文书后续交付要求。"] : []),
  ]));
  return <section aria-label="文书结果" className="grid min-w-0 gap-3 rounded-[var(--lw-radius-lg)] border p-3 text-sm [overflow-wrap:anywhere]">
    <p role="status" className="font-medium">{result.message}</p>
    <p className="break-all">案件文件：{result.relativePath}</p>
    {result.labelStatus === "written" && <p>已写入生成内容标识。</p>}
    {warnings.length > 0 && <ul className="list-disc space-y-1 ps-4 text-muted-foreground">
      {warnings.map(warning => <li key={warning}>{warning}</li>)}
    </ul>}
    {result.fonts.unverified.length > 0 && <p className="text-muted-foreground">
      字体待核对：{result.fonts.unverified.join("、")}。实际显示以 WPS 当前环境为准。
    </p>}
    {openError && <p role="alert" className="text-destructive">文书已生成，但未能在 WPS 中打开：{openError}。可先在案件文件夹中找到上述文件。</p>}
    <Button type="button" variant="outline" disabled={opening} onClick={onOpen}>
      {opening ? "正在打开…" : "在 WPS 中打开文书"}
    </Button>
  </section>;
}
