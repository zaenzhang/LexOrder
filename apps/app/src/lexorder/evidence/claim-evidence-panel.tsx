import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Link2, Loader2, Plus, RefreshCw, X } from "lucide-react";
import {
  ClaimEvidenceWriteSchema, deriveClaimEvidenceViews, formatClaimEvidenceLocator,
  type ClaimEvidenceLinkedRow, type ClaimEvidenceRelation, type ClaimEvidenceRelationInput,
  type ClaimEvidenceView, type EvidenceClaim,
} from "@legalwork/types/lexorder-claims";
import type { EvidenceItem } from "@legalwork/types/lexorder-evidence";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceSelect as Select, EvidenceSelectContent as SelectContent } from "./evidence-select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { onSyncPoke, useSyncEventsLive } from "@/react-app/kernel/sync-events";
import { claimEvidenceQueryKey, getClaimEvidence, putClaimEvidence } from "./claim-evidence-client";

export type ClaimEvidencePanelProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  active?: boolean;
  /** Pass the saved catalog revision, not the revision of an unsaved evidence editor. */
  evidenceRevision?: number;
  onOpenFile?: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
};
type EditorState = {
  base: ClaimEvidenceView;
  claims: EvidenceClaim[];
  relations: ClaimEvidenceRelationInput[];
  incoming: ClaimEvidenceView | null;
};

function relationInput(relation: ClaimEvidenceRelation): ClaimEvidenceRelationInput {
  const { id, claimId, evidenceId, purpose, locator } = relation;
  return { id, claimId, evidenceId, purpose, locator };
}
function initialState(view: ClaimEvidenceView): EditorState {
  return { base: view, claims: view.table.claims, relations: view.table.relations.map(relationInput), incoming: null };
}
function hasChanges(state: EditorState): boolean {
  return JSON.stringify(state.claims) !== JSON.stringify(state.base.table.claims)
    || JSON.stringify(state.relations) !== JSON.stringify(state.base.table.relations.map(relationInput));
}
function message(error: unknown): string {
  return error instanceof Error ? `主张与证据操作未完成：${error.message}` : "未能完成主张与证据操作，请重试。";
}

/** Preserve saved source labels while deriving both views of the local edits. */
function draftRelations(state: EditorState): ClaimEvidenceRelation[] {
  const saved = new Map(state.base.table.relations.map(relation => [relation.id, relation]));
  const evidence = new Map(state.base.evidence.map(item => [item.id, item]));
  return state.relations.map(relation => {
    const previous = saved.get(relation.id);
    const source = evidence.get(relation.evidenceId);
    const evidenceSnapshot = previous?.evidenceId === relation.evidenceId ? previous.evidenceSnapshot
      : source ? { name: source.name, path: source.path } : { name: "已移出目录的证据", path: "" };
    return { ...relation, evidenceSnapshot };
  });
}

function RelationFields({ row, claims, evidence, busy, showClaim, change, remove, onOpenFile, active }: {
  row: ClaimEvidenceLinkedRow;
  claims: EvidenceClaim[];
  evidence: EvidenceItem[];
  busy: boolean;
  active: boolean;
  showClaim: boolean;
  change: (id: string, patch: Partial<ClaimEvidenceRelationInput>) => void;
  remove: (id: string) => void;
  onOpenFile?: ClaimEvidencePanelProps["onOpenFile"];
}) {
  const relation = row.relation;
  const claimItems = claims.map((claim, index) => ({ value: claim.id, label: `${index + 1}. ${claim.statement || "待填写主张"}` }));
  const evidenceItems = evidence.map((item, index) => ({ value: item.id, label: `证据 ${index + 1} · ${item.name}` }));
  if (!row.evidence) evidenceItems.push({ value: relation.evidenceId, label: `${relation.evidenceSnapshot.name}（已移出目录）` });
  const locator = relation.locator;
  const sourcePath = relation.evidenceSnapshot.path;
  return <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-border p-3">
    <legend className="px-1 text-xs text-[var(--lw-text-secondary)]">证明关系</legend>
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {showClaim ? <Label className="grid min-w-0 gap-2">主张
          <Select active={active} value={relation.claimId} items={claimItems} disabled={busy} onValueChange={value => {
            if (typeof value === "string" && claims.some(claim => claim.id === value)) change(relation.id, { claimId: value });
          }}>
            <SelectTrigger className="w-full" aria-label="关系对应的主张"><SelectValue /></SelectTrigger>
            <SelectContent active={active}>{claimItems.map(item => <SelectItem key={item.value} value={item.value} textClassName="whitespace-normal break-words">{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </Label> : <Label className="grid min-w-0 gap-2">证据
          <Select active={active} value={relation.evidenceId} items={evidenceItems} disabled={busy} onValueChange={value => {
            if (typeof value === "string" && evidence.some(item => item.id === value)) change(relation.id, { evidenceId: value });
          }}>
            <SelectTrigger className="w-full" aria-label="关系对应的证据"><SelectValue /></SelectTrigger>
            <SelectContent active={active}>{evidenceItems.map(item => <SelectItem key={item.value} value={item.value} textClassName="whitespace-normal break-words">{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </Label>}
      </div>
      <Button type="button" size="icon-sm" variant="ghost" disabled={busy} onClick={() => remove(relation.id)} aria-label="移除这条证明关系" title="移除关系，不删除主张或证据"><X /></Button>
    </div>
    <Label className="grid min-w-0 gap-2">证明目的
      <Textarea value={relation.purpose} maxLength={12000} placeholder="说明这份证据支持主张中的哪一点。" onChange={event => change(relation.id, { purpose: event.target.value })} />
    </Label>
    <div className="grid gap-3 sm:grid-cols-2">
      <Label className="grid min-w-0 gap-2">原件起始页（可留空）
        <Input type="number" min={1} step={1} value={locator.pageStart ?? ""} onChange={event => change(relation.id, {
          locator: { ...locator, pageStart: event.target.value === "" ? null : Number(event.target.value) },
        })} />
      </Label>
      <Label className="grid min-w-0 gap-2">原件结束页（单页可留空）
        <Input type="number" min={locator.pageStart ?? 1} step={1} value={locator.pageEnd ?? ""} onChange={event => change(relation.id, {
          locator: { ...locator, pageEnd: event.target.value === "" ? null : Number(event.target.value) },
        })} />
      </Label>
      <Label className="grid min-w-0 gap-2 sm:col-span-2">原件段落或条款（可留空）
        <Input value={locator.paragraph} maxLength={2000} placeholder="例如：第二段、第三条第2款；不确定时留空。" onChange={event => change(relation.id, {
          locator: { ...locator, paragraph: event.target.value },
        })} />
      </Label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--lw-text-secondary)]">
      <span>{formatClaimEvidenceLocator(locator)}</span>
      {onOpenFile && sourcePath && <Button id={`claim-evidence-source-${relation.id}`} type="button" variant="ghost" size="xs" disabled={busy || !relation.evidenceSnapshot.sha256}
        onClick={() => { const sha256 = relation.evidenceSnapshot.sha256; if (sha256) onOpenFile({ kind: "file", name: sourcePath.split("/").at(-1) ?? sourcePath, path: sourcePath,
          sourceLocator: { expectedSha256: sha256, page: locator.pageStart, locationNote: locator.paragraph } }, `claim-evidence-source-${relation.id}`); }}><FileText />{t("lexorder.evidence.open_source")}</Button>}
    </div>
    {!relation.evidenceSnapshot.sha256 && <p role="status" className="text-xs text-muted-foreground">{t("lexorder.source.unverified_version")}</p>}
    {row.evidenceStatus === "removed" && <p role="status" className="text-xs text-[var(--lw-text-secondary)]">此证据已移出目录；历史关系和原件位置仍保留，可重新选择证据或移除关系。</p>}
    {row.evidenceStatus === "replaced" && <p role="status" className="break-all text-xs text-[var(--lw-text-secondary)]">此证据的文件路径已变化，关系仍指向 {sourcePath}。请核对原件页或段；若需改用新文件，移除此关系后重新挂接。</p>}
  </fieldset>;
}

function ClaimEvidenceEditor({ view, refreshing, refresh, ...props }: ClaimEvidencePanelProps & {
  view: ClaimEvidenceView;
  refreshing: boolean;
  refresh: () => void;
}) {
  const [state, setState] = useState<EditorState>(() => initialState(view));
  const [mode, setMode] = useState<"claim" | "evidence">("claim");
  const [newClaim, setNewClaim] = useState("");
  const [newClaimId, setNewClaimId] = useState<string | null>(null);
  const [newEvidenceId, setNewEvidenceId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const claimViewButton = useRef<HTMLButtonElement>(null);
  const evidenceViewButton = useRef<HTMLButtonElement>(null);
  const focusViewButton = () => (mode === "claim" ? claimViewButton.current : evidenceViewButton.current)?.focus();
  const queries = useQueryClient();
  const dirty = hasChanges(state);
  const busy = saving || refreshing;
  useEffect(() => {
    setState(current => {
      if (view.table.revision < current.base.table.revision || view.evidenceRevision < current.base.evidenceRevision) return current;
      if (!hasChanges(current)) return initialState(view);
      if (view.table.revision !== current.base.table.revision) return { ...current, incoming: view };
      // The evidence list may change independently. Keep local edits while refreshing its identifiers.
      return { ...current, base: view, incoming: null };
    });
  }, [view]);
  const views = deriveClaimEvidenceViews({ claims: state.claims, relations: draftRelations(state) }, state.base.evidence);
  const markEdited = () => { setError(null); setNotice(null); };
  const changeRelation = (id: string, patch: Partial<ClaimEvidenceRelationInput>) => {
    setState(current => ({ ...current, relations: current.relations.map(relation => relation.id === id ? { ...relation, ...patch } : relation) }));
    markEdited();
  };
  const removeRelation = (id: string) => {
    setState(current => ({ ...current, relations: current.relations.filter(relation => relation.id !== id) }));
    markEdited();
    focusViewButton();
  };
  const addClaim = () => {
    if (busy || !newClaim.trim()) return;
    const claim: EvidenceClaim = { id: crypto.randomUUID(), statement: newClaim.trim() };
    setState(current => ({ ...current, claims: [...current.claims, claim] }));
    setNewClaim(""); setNewClaimId(claim.id); setMode("claim"); markEdited();
  };
  const addRelation = () => {
    if (busy || !newClaimId || !newEvidenceId || !state.claims.some(claim => claim.id === newClaimId)
      || !state.base.evidence.some(item => item.id === newEvidenceId)) return;
    const relation: ClaimEvidenceRelationInput = {
      id: crypto.randomUUID(), claimId: newClaimId, evidenceId: newEvidenceId, purpose: "",
      locator: { pageStart: null, pageEnd: null, paragraph: "" },
    };
    setState(current => ({ ...current, relations: [...current.relations, relation] }));
    markEdited();
  };
  const save = async () => {
    if (busy || saveInFlight.current) return;
    const parsed = ClaimEvidenceWriteSchema.safeParse({
      revision: state.base.table.revision, evidenceRevision: state.base.evidenceRevision,
      claims: state.claims, relations: state.relations,
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "请核对主张、证据和原件页码。"); return; }
    saveInFlight.current = true; setSaving(true); setError(null); setNotice(null);
    const queryKey = claimEvidenceQueryKey(props.client, props.workspaceId);
    try {
      const saved = await putClaimEvidence(props.client, props.workspaceId, parsed.data);
      await queries.cancelQueries({ queryKey, exact: true });
      setState(initialState(saved));
      queries.setQueryData(queryKey, saved);
      setNotice(`已保存主张与证据关系，第 ${saved.table.revision} 版。`);
    } catch (failure) {
      setError(message(failure));
      if (failure instanceof LegalworkServerError && failure.status === 409) refresh();
    } finally { saveInFlight.current = false; setSaving(false); }
  };
  const rowFields = (row: ClaimEvidenceLinkedRow, showClaim: boolean) => <RelationFields key={row.relation.id} active={props.active !== false}
    row={row} claims={state.claims} evidence={state.base.evidence} busy={busy} showClaim={showClaim}
    change={changeRelation} remove={removeRelation} onOpenFile={props.onOpenFile} />;
  const claimOptions = state.claims.map((claim, index) => ({ value: claim.id, label: `${index + 1}. ${claim.statement || "待填写主张"}` }));
  const evidenceOptions = state.base.evidence.map((item, index) => ({ value: item.id, label: `证据 ${index + 1} · ${item.name}` }));

  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="主张与证据关系">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-medium">主张与证据 <span className="font-normal text-[var(--lw-text-secondary)]">草稿</span></h3>
        <p role="status" className="mt-1 text-xs text-[var(--lw-text-secondary)]">{state.claims.length} 项主张 · {state.relations.length} 条关系 · 第 {state.base.table.revision} 版{dirty ? " · 有未保存修改" : ""}</p>
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={refresh}><RefreshCw className={refreshing ? "animate-spin" : undefined} />刷新关系与目录</Button>
    </div>
    <p className="text-xs text-[var(--lw-text-secondary)]">两个视图使用同一份关系表。页码和段落指原件位置，合订顺序变化不会改写它们；未挂接提示不妨碍保存或证据导出。</p>
    {state.incoming && <div role="status" className="space-y-2 rounded-[var(--lw-radius-lg)] border border-border p-3">
      <p className="text-sm text-[var(--lw-text-secondary)]">服务器已有第 {state.incoming.table.revision} 版，本地修改仍保留。请核对后选择是否载入服务器版本。</p>
      <details className="text-sm"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">查看服务器版本</summary>
        <div className="mt-2 space-y-3">{deriveClaimEvidenceViews(state.incoming.table, state.incoming.evidence).byClaim.map(group => <div key={group.claim.id}>
          <p className="whitespace-pre-wrap break-words font-medium">{group.claim.statement}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[var(--lw-text-secondary)]">{group.rows.map(row => <li key={row.relation.id} className="whitespace-pre-wrap break-words">{row.relation.evidenceSnapshot.name} · {row.relation.purpose || "证明目的待补"} · {formatClaimEvidenceLocator(row.relation.locator)}</li>)}</ul>
        </div>)}</div>
      </details>
      <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal text-start" disabled={busy} onClick={() => {
        if (state.incoming) setState(initialState(state.incoming));
        markEdited();
      }}>载入服务器版本，舍弃本地修改</Button>
    </div>}
    <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-border p-3">
      <legend className="px-1 text-sm">添加主张或关系</legend>
      <Label className="grid min-w-0 gap-2">新主张
        <Textarea value={newClaim} maxLength={12000} onChange={event => setNewClaim(event.target.value)} placeholder="先写明需要证明的主张；暂时没有证据也可以添加并保存。" />
      </Label>
      <Button type="button" variant="outline" size="sm" disabled={busy || !newClaim.trim()} onClick={addClaim}><Plus />添加主张</Button>
      <div className="grid gap-3 sm:grid-cols-2">
        <Label className="grid min-w-0 gap-2">选择主张
          <Select active={props.active !== false} items={claimOptions} value={newClaimId} disabled={busy || !claimOptions.length} onValueChange={value => setNewClaimId(typeof value === "string" ? value : null)}>
            <SelectTrigger className="w-full" aria-label="选择要挂接的主张"><SelectValue placeholder="请选择主张" /></SelectTrigger>
            <SelectContent active={props.active !== false}>{claimOptions.map(item => <SelectItem key={item.value} value={item.value} textClassName="whitespace-normal break-words">{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </Label>
        <Label className="grid min-w-0 gap-2">选择证据
          <Select active={props.active !== false} items={evidenceOptions} value={newEvidenceId} disabled={busy || !evidenceOptions.length} onValueChange={value => setNewEvidenceId(typeof value === "string" ? value : null)}>
            <SelectTrigger className="w-full" aria-label="选择要挂接的证据"><SelectValue placeholder="请选择证据" /></SelectTrigger>
            <SelectContent active={props.active !== false}>{evidenceOptions.map(item => <SelectItem key={item.value} value={item.value} textClassName="whitespace-normal break-words">{item.label}</SelectItem>)}</SelectContent>
          </Select>
        </Label>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={busy || !state.claims.some(claim => claim.id === newClaimId) || !state.base.evidence.some(item => item.id === newEvidenceId)} onClick={addRelation}><Link2 />添加关系</Button>
      {!state.base.evidence.length && <p className="text-xs text-[var(--lw-text-secondary)]">请先在证据目录添加并保存材料，再挂接证据；主张可以先独立保存。</p>}
    </fieldset>
    <div role="group" aria-label="关系视图" className="flex flex-wrap gap-2">
      <Button ref={claimViewButton} type="button" size="sm" variant="choice" aria-pressed={mode === "claim"} onClick={() => setMode("claim")}>按主张看</Button>
      <Button ref={evidenceViewButton} type="button" size="sm" variant="choice" aria-pressed={mode === "evidence"} onClick={() => setMode("evidence")}>按证据看</Button>
    </div>
    <div aria-live="polite" className="space-y-1 text-xs text-[var(--lw-text-secondary)]">
      {views.unlinkedClaimIds.length > 0 && <p>{views.unlinkedClaimIds.length} 项主张尚未挂接当前目录中的证据。</p>}
      {views.unlinkedEvidenceIds.length > 0 && <p>{views.unlinkedEvidenceIds.length} 份证据尚未挂接任何主张。</p>}
      {views.removedEvidenceIds.length > 0 && <p>{views.removedEvidenceIds.length} 份已挂接证据已移出目录，历史关系仍保留。</p>}
    </div>
    {mode === "claim" ? <div {...surfaceMotionGroup} className="space-y-4">
      {!state.claims.length && <p className="text-sm text-[var(--lw-text-secondary)]">尚无主张。在上方添加第一项主张。</p>}
      {views.byClaim.map((group, index) => <section key={group.claim.id} {...surfaceMotionItem(index)} className="space-y-3 rounded-[var(--lw-radius-xl)] border border-border p-4" aria-label={`主张 ${index + 1}`}>
        <div className="flex items-start gap-2">
          <Label className="grid min-w-0 flex-1 gap-2">主张 {index + 1}
            <Textarea value={group.claim.statement} maxLength={12000} disabled={busy} onChange={event => {
              setState(current => ({ ...current, claims: current.claims.map(claim => claim.id === group.claim.id ? { ...claim, statement: event.target.value } : claim) }));
              markEdited();
            }} />
          </Label>
          <Button type="button" size="icon-sm" variant="ghost" disabled={busy} aria-label={`删除主张 ${index + 1} 及其关系`} title="删除主张及其关系，不删除证据" onClick={() => {
            setState(current => ({ ...current, claims: current.claims.filter(claim => claim.id !== group.claim.id), relations: current.relations.filter(relation => relation.claimId !== group.claim.id) }));
            if (newClaimId === group.claim.id) setNewClaimId(null);
            markEdited();
            focusViewButton();
          }}><X /></Button>
        </div>
        {!group.rows.length && <p className="text-xs text-[var(--lw-text-secondary)]">该主张尚无证据。在上方选择本主张和证据，点击「添加关系」。</p>}
        {group.rows.map(row => rowFields(row, false))}
      </section>)}
    </div> : <div {...surfaceMotionGroup} className="space-y-4">
      {!views.byEvidence.length && <p className="text-sm text-[var(--lw-text-secondary)]">证据目录中尚无材料。</p>}
      {views.byEvidence.map((group, index) => <section key={group.evidence.id} {...surfaceMotionItem(index)} className="space-y-3 rounded-[var(--lw-radius-xl)] border border-border p-4" aria-label={group.evidence.name}>
        <h4 className="break-words text-sm font-medium">{group.evidence.name}{group.removed ? "（已移出目录）" : ""}</h4>
        <p className="break-all text-xs text-[var(--lw-text-secondary)]">{group.evidence.path}</p>
        {!group.rows.length && <p className="text-xs text-[var(--lw-text-secondary)]">这份证据尚未挂接主张。</p>}
        {group.rows.map(row => rowFields(row, true))}
      </section>)}
    </div>}
    <div className="space-y-2" aria-live="polite">
      {dirty && <p className="text-xs text-[var(--lw-text-secondary)]">切换视图会保留当前修改；离开前请保存主张与证据关系。</p>}
      {notice && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{notice}</p>}
      {error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{error}</p>}
      <Button type="button" variant="outline" disabled={busy || !dirty} onClick={() => void save()}>{saving && <Loader2 className="animate-spin" />}{saving ? "正在保存关系…" : "保存主张与证据关系"}</Button>
    </div>
  </section>;
}

/** Embed after the evidence editor's form so relation saves remain independent of bundle exports. */
export function ClaimEvidencePanel({ active = true, ...props }: ClaimEvidencePanelProps) {
  const queries = useQueryClient();
  const { baseUrl, credentialScope } = props.client;
  const queryKey = claimEvidenceQueryKey(props.client, props.workspaceId);
  const view = useQuery({
    queryKey,
    queryFn: ({ signal }) => getClaimEvidence(props.client, props.workspaceId, signal),
    enabled: active,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (active && props.evidenceRevision !== undefined) void queries.invalidateQueries({ queryKey: claimEvidenceQueryKey(props.client, props.workspaceId), exact: true });
  }, [active, props.evidenceRevision, baseUrl, credentialScope, props.workspaceId, queries]);
  useEffect(() => {
    if (!active) return;
    return onSyncPoke(poke => {
      if ((poke.projects || poke.resync) && useSyncEventsLive.getState().baseUrl === baseUrl) {
        void queries.invalidateQueries({ queryKey: claimEvidenceQueryKey(props.client, props.workspaceId), exact: true });
      }
    });
  }, [active, baseUrl, credentialScope, props.workspaceId, queries]);
  if (!view.data) return <section aria-label="主张与证据关系" className="space-y-2">
    {view.error ? <><p role="alert" className="wrap-anywhere text-sm text-destructive">{message(view.error)}</p>
      <Button type="button" variant="outline" size="sm" disabled={view.isFetching} onClick={() => void view.refetch()}>重新加载主张与证据</Button></>
      : <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取主张与证据关系…</p>}
  </section>;
  return <>
    {view.error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{message(view.error)}</p>}
    <ClaimEvidenceEditor key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId}
      {...props} active={active} view={view.data} refreshing={view.isFetching} refresh={() => void view.refetch()} />
  </>;
}
