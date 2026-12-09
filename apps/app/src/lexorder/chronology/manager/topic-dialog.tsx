// Direct port from later Goose 70bc32b2; only host imports adapted.
import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { useWorkbenchLanguage } from "./language"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/lexorder/tauri-workbench/native-select"
import { Textarea } from "@/components/ui/textarea"
import { UnderstudyDialogContent, UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { engineMessageText, toMessageLocale } from "./message-copy"
import type {
  ChronologyEventRow, ChronologyEventType, ChronologyFixedMaterial, ChronologyFocusProgress, ChronologyReviewState, ChronologyViewDraft, ChronologyViewListItem,
  ChronologyViewMatch, ChronologyViewMode, ChronologyViewRule,
} from "./contracts"
import { laneColor, laneNames, laneOrder } from "./model"
import { InfoTip } from "./section"
import { NotEnabled, ReasonDialog, type ReasonRequest } from "./dialogs"
import { defaultRule, draftOf, emptyDraft, fieldNames, materialKey, measureDraft, reviewStateNames, ruleComplete, ruleFields, sendableDraft, viewLimits, type RuleField } from "./rules"

export type TopicEvent = Pick<ChronologyEventRow, "eventId" | "title" | "dateDisplay" | "type" | "reviewState" | "isKey">
export type TopicPage = { items: readonly TopicEvent[]; total: number; nextCursor: string | null }
export type PickScope = { kind: "all" } | { kind: "view"; viewId: string } | { kind: "outside" }
export type FocusCandidate = { candidateId: string; eventId: string; reason: string; event?: TopicEvent }
export type FocusState =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "estimated"; events: number; maxCalls: number; maxTokens: number }
  | { kind: "running"; progress?: ChronologyFocusProgress }
  | { kind: "finished"; progress: ChronologyFocusProgress; candidates: readonly FocusCandidate[] }
  | { kind: "error"; message: string }
export type FocusPort = {
  state: FocusState
  /** The focus text the current estimate or run is bound to. */
  boundFocus?: string
  estimate(draft: ChronologyViewDraft): void
  start(): void
  cancel(): void
  adopt(candidates: readonly FocusCandidate[], draft: ChronologyViewDraft): Promise<boolean>
}
export type TopicPorts = {
  caseId: string
  materials: readonly { material: ChronologyFixedMaterial; name: string }[]
  views: readonly ChronologyViewListItem[]
  preview(draft: ChronologyViewDraft, signal: AbortSignal): Promise<TopicPage>
  page(scope: PickScope, query: string, cursor: string | undefined, signal: AbortSignal): Promise<TopicPage>
  matchAll(scope: PickScope, query: string, signal: AbortSignal): Promise<readonly string[]>
  /** `null`: focus picking is not enabled on this engine. */
  focus: FocusPort | null
}

const PAGE = 20
const reviewStates: readonly ChronologyReviewState[] = ["needs_review", "confirmed", "disputed", "rejected"]
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function useDebounced<T>(value: T, delay = 300) {
  const [current, setCurrent] = useState(value)
  useEffect(() => { const timer = setTimeout(() => setCurrent(value), delay); return () => clearTimeout(timer) }, [value, delay])
  return current
}

function Toggle({ on, children, onClick, color }: { on: boolean; children: React.ReactNode; onClick(): void; color?: string }) {
  return <button type="button" aria-pressed={on} onClick={onClick}
    className="!min-h-6 inline-flex items-center gap-1 rounded-full border border-border px-2 text-xs hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-accent aria-pressed:font-semibold">
    {color && <span className="size-2 rounded-sm" style={{ background: color }} aria-hidden />}{children}</button>
}

function RuleRow({ rule, index, materials, onChange, onRemove }: {
  rule: ChronologyViewRule; index: number; materials: TopicPorts["materials"]; onChange(rule: ChronologyViewRule): void; onRemove(): void
}) {
  const { t } = useWorkbenchLanguage()
  const opSelect = (ops: readonly (readonly [ChronologyViewRule["op"], string])[]) => <NativeSelect size="sm" aria-label={t("Operator", "关系")} value={rule.op}
    onChange={event => onChange({ ...rule, op: event.target.value as ChronologyViewRule["op"] } as ChronologyViewRule)}>
    {ops.map(([op, label]) => <option key={op} value={op}>{label}</option>)}</NativeSelect>
  const isNot = [["in", t("is", "是")], ["not_in", t("is not", "不是")]] as const
  let value: React.ReactNode = null
  if (rule.field === "type") value = <>{opSelect(isNot)}<span className="flex flex-wrap gap-1">{laneOrder.map(lane => <Toggle key={lane} color={laneColor[lane]} on={rule.values.includes(lane)}
    onClick={() => onChange({ ...rule, values: rule.values.includes(lane) ? rule.values.filter(item => item !== lane) : [...rule.values, lane] as ChronologyEventType[] })}>
    {t(laneNames[lane].en, laneNames[lane].zh)}</Toggle>)}</span></>
  if (rule.field === "reviewState") value = <>{opSelect(isNot)}<span className="flex flex-wrap gap-1">{reviewStates.map(state => <Toggle key={state} on={rule.values.includes(state)}
    onClick={() => onChange({ ...rule, values: rule.values.includes(state) ? rule.values.filter(item => item !== state) : [...rule.values, state] })}>
    {t(reviewStateNames[state].en, reviewStateNames[state].zh)}</Toggle>)}</span></>
  if (rule.field === "material") value = <>{opSelect(isNot)}<span className="flex flex-wrap gap-1">{materials.map(({ material, name }) => {
    const on = rule.values.some(item => materialKey(item) === materialKey(material))
    return <Toggle key={materialKey(material)} on={on} onClick={() => onChange({ ...rule, values: on ? rule.values.filter(item => materialKey(item) !== materialKey(material)) : [...rule.values, material] })}>
      <span data-original className="max-w-40 truncate">{name}</span></Toggle>
  })}</span></>
  if (rule.field === "date") value = <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
    <Input type="date" aria-label={t("From", "起")} className="h-7 w-36 text-sm" value={rule.window.from} onChange={event => onChange({ ...rule, window: { ...rule.window, from: event.target.value } })} />
    {t("to", "至")}
    <Input type="date" aria-label={t("To", "止")} className="h-7 w-36 text-sm" value={rule.window.to} onChange={event => onChange({ ...rule, window: { ...rule.window, to: event.target.value } })} />
    <InfoTip text={t("An event matches when any reading of its date overlaps this range. Undated events never match a date condition.", "事件日期的任一解释与这段时间相交即符合。无日期事件不符合任何日期条件。")} /></span>
  if (rule.field === "isKey") value = <NativeSelect size="sm" aria-label={t("Key event", "关键事件")} value={rule.value ? "yes" : "no"}
    onChange={event => onChange({ ...rule, value: event.target.value === "yes" })}>
    <option value="yes">{t("is key", "是关键")}</option><option value="no">{t("is not key", "不是关键")}</option></NativeSelect>
  if (rule.field === "keyword") value = <Input aria-label={t("Keyword", "关键词")} placeholder={t("Title, summary or quote contains…", "标题、摘要或引文含…")} className="h-7 w-64 text-sm"
    value={rule.value} onChange={event => onChange({ ...rule, value: event.target.value })} />
  return <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/60 px-2.5 py-2" data-rule={rule.field}>
    <NativeSelect size="sm" aria-label={t(`Condition ${index + 1}`, `条件 ${index + 1}`)} value={rule.field} onChange={event => onChange(defaultRule(event.target.value as RuleField))}>
      {ruleFields.map(field => <option key={field} value={field}>{t(...fieldNames[field])}</option>)}</NativeSelect>
    {value}
    {!ruleComplete(rule) && <span className="text-meta text-muted-foreground">{t("unfinished, not applied", "未填完，暂不生效")}</span>}
    <span className="flex-1" />
    <Button size="icon-xs" variant="ghost" aria-label={t("Remove condition", "删除条件")} onClick={onRemove}><XIcon /></Button>
  </li>
}

function EventLine({ event, checked, onToggle, note }: { event: TopicEvent; checked?: boolean; onToggle?(): void; note?: string }) {
  const { t } = useWorkbenchLanguage()
  const body = <>
    <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{event.dateDisplay || t("No date", "无日期")}</span>
    <span className="size-2 shrink-0 rounded-sm" style={{ background: laneColor[event.type] }} aria-hidden />
    <span className="min-w-0 flex-1 truncate">{event.title}</span>
    {note && <span className="shrink-0 text-meta text-muted-foreground">{note}</span>}
    <span className="shrink-0 text-meta text-muted-foreground">{t(reviewStateNames[event.reviewState].en, reviewStateNames[event.reviewState].zh)}</span>
  </>
  return onToggle ? <label className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted/60"><Checkbox checked={checked} onCheckedChange={onToggle} />{body}</label>
    : <div className="flex items-center gap-2 px-2.5 py-1.5 text-sm">{body}</div>
}

/** New or edit topic: compose by conditions, by focus picking, or by hand; preview, measure and save. */
export type TopicDialogProps = {
  active?: boolean
  /** Edit this saved topic; absent for a new one. */
  view?: ChronologyViewListItem
  /** A new topic's starting draft. */
  initial?: ChronologyViewDraft
  ports: TopicPorts
  onSave(draft: ChronologyViewDraft): Promise<boolean>
  onDelete?(): Promise<boolean>
  onClose(): void
}

export function TopicDialog({ view, initial, ports, onSave, onDelete, onClose, active = true }: TopicDialogProps) {
  const { t, language } = useWorkbenchLanguage()
  const key = (labelKey: string, en: string, zh: string) => engineMessageText(labelKey, toMessageLocale(language)) ?? t(en, zh)
  const [draft, setDraft] = useState<ChronologyViewDraft>(() => view ? draftOf(view) : initial ?? emptyDraft())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [confirm, setConfirm] = useState<ReasonRequest | null>(null)
  const patch = (value: Partial<ChronologyViewDraft>) => setDraft(current => ({ ...current, ...value }))
  const setMode = (mode: ChronologyViewMode) => setDraft(current => ({ ...current, mode,
    rules: mode === "rules" && !current.rules.length ? [defaultRule("type")] : current.rules }))
  const sent = useMemo(() => sendableDraft(draft), [draft])
  const measured = measureDraft(sent)

  const [preview, setPreview] = useState<{ state: "loading" } | { state: "ready"; page: TopicPage } | { state: "error"; message: string }>({ state: "loading" })
  const [previewOpen, setPreviewOpen] = useState(false)
  const previewDraft = useDebounced(JSON.stringify({ rules: sent.rules, match: sent.match, include: sent.includeEventIds, exclude: sent.excludeEventIds }))
  useEffect(() => {
    if (!active || draft.mode !== "rules") return
    const controller = new AbortController()
    setPreview({ state: "loading" })
    ports.preview({ ...sent, name: sent.name || "-" }, controller.signal).then(page => { if (!controller.signal.aborted) setPreview({ state: "ready", page }) },
      cause => { if (!controller.signal.aborted) setPreview({ state: "error", message: errorText(cause) }) })
    return () => controller.abort()
  }, [previewDraft, draft.mode, ports.preview, active])

  const save = async () => {
    if (!active || saving || measured.over || !sent.name) return
    setSaving(true); setError(undefined)
    try { if (await onSave(sent)) onClose() } catch (cause) { setError(errorText(cause)) } finally { setSaving(false) }
  }
  const remove = () => onDelete && setConfirm({
    title: t("Delete this topic?", "删除这个专题？"), needsReason: false, destructive: true, confirm: t("Delete topic", "删除专题"),
    detail: <><span data-original>{view?.name}</span><span>{t("Its events stay in the whole case. Old links to it will say the topic was deleted.", "事件仍在全案。旧链接打开时会显示“专题已删除”。")}</span></>,
    run: async () => {
      try { const done = await onDelete(); if (done) onClose(); return done }
      catch (cause) { setError(errorText(cause)); return false }
    },
  })

  const modes: readonly (readonly [ChronologyViewMode, string])[] = [["rules", t("By conditions", "按条件")], ["focus_pick", t("Pick by focus", "按关注重点挑选")], ["manual", t("Pick by hand", "手动挑选")]]
  const previewCount = preview.state === "ready" ? preview.page.total : null
  return <Dialog open={active} onOpenChange={open => { if (active && !open && !saving) onClose() }}>
    <UnderstudyDialogContent keepMounted initialFocus={active ? undefined : false} finalFocus={active ? undefined : false} data-manager-dialog className="grid max-h-[88vh] w-[44rem] max-w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 sm:max-w-[44rem]" showCloseButton={!saving} data-testid="topic-dialog">
      <DialogTitle className="flex items-center gap-1.5">{view ? t("Edit topic", "配置专题") : t("New topic", "新建专题")}
        <InfoTip text={t("A topic is a saved view of the case’s facts. Nothing is read again; review decisions stay in step with the whole case.", "专题是全案事实的一个视图，不重新抽取；复核结果与全案同步。")} /></DialogTitle>
      <div className="grid min-h-0 content-start gap-3 overflow-y-auto pr-1">
        <label className="grid gap-1 text-sm text-muted-foreground">{key("chronology.views.name", "Name", "专题名称")}
          <Input className="text-foreground" value={draft.name} onChange={event => patch({ name: event.target.value })} placeholder={t("e.g. Payment dispute", "比如：付款争议")} autoFocus /></label>
        <label className="grid gap-1 text-sm text-muted-foreground"><span className="flex items-center gap-1">{key("chronology.views.focus", "Focus", "关注重点")}
          <InfoTip text={t("What this topic cares about most. It is a parameter for picking events, never an instruction.", "这个专题最在意什么。它只是挑选事件的参数，不作为指令。")} /></span>
          <Textarea className="text-foreground" rows={2} value={draft.focus} onChange={event => patch({ focus: event.target.value })} placeholder={t("e.g. when the buyer was told to pay and how the seller answered", "比如：催告付款的时间、方式和对方回应")} /></label>
        <div className="grid gap-1.5">
          <span className="flex items-center gap-1 text-sm text-muted-foreground">{t("Built", "组成方式")}
            <InfoTip text={t("By conditions: like a saved search; new events that match join automatically. By focus: events are suggested from the case’s facts and you adopt each one. By hand: only the events you tick.", "按条件：像保存的搜索，之后新事件符合就自动进来。按关注重点挑选：从全案事实里建议相关事件，由你逐件采纳。手动挑选：只含你勾选的事件。")} /></span>
          <div role="radiogroup" aria-label={t("Built", "组成方式")} className="inline-flex w-fit overflow-hidden rounded-md border border-border">
            {modes.map(([mode, label]) => {
              const off = mode === "focus_pick" && !ports.focus
              return <button key={mode} type="button" role="radio" aria-checked={draft.mode === mode} disabled={off || Boolean(view) && view?.mode !== mode && mode === "focus_pick"}
                onClick={() => setMode(mode)} className="!min-h-8 inline-flex items-center gap-1.5 px-3 text-sm hover:bg-muted disabled:text-muted-foreground aria-checked:bg-accent aria-checked:font-semibold">
                {label}{off && <NotEnabled />}</button>
            })}
          </div>
        </div>
        {draft.mode === "rules" && <RulesPanel draft={draft} ports={ports} onChange={patch} previewOpen={previewOpen} preview={preview} />}
        {draft.mode === "manual" && <ManualPanel active={active} ports={ports} selected={draft.includeEventIds} onSelected={ids => patch({ includeEventIds: ids })} />}
        {draft.mode === "focus_pick" && ports.focus && <FocusPanel active={active} port={ports.focus} draft={sent} adopted={draft.includeEventIds}
          onAdopted={ids => setDraft(current => ({ ...current, mode: "focus_pick", includeEventIds: [...new Set([...current.includeEventIds, ...ids])] }))} />}
      </div>
      <div className="grid gap-2 border-t border-border pt-3">
        <p className={"flex flex-wrap items-center gap-x-3 text-xs tabular-nums " + (measured.over ? "text-destructive" : "text-muted-foreground")} data-testid="topic-measure">
          <span>{t(`Conditions ${measured.rules}/${viewLimits.rules}`, `条件 ${measured.rules}/${viewLimits.rules}`)}</span>
          <span>{t(`Picked events ${measured.ids}/${viewLimits.ids}`, `挑选事件 ${measured.ids}/${viewLimits.ids}`)}</span>
          <span>{(measured.bytes / 1024).toFixed(1)}/{viewLimits.bytes / 1024} KB</span>
          {measured.over && <span role="alert">{key("chronology.view.limit", "Over the limit; reduce conditions or picked events", "专题超出上限，请减少条件或手动选择的事件")}</span>}
        </p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {draft.mode === "rules" && <span className="text-sm text-muted-foreground" aria-live="polite" data-testid="topic-preview-count">
            {preview.state === "loading" ? t("Counting…", "正在计数…") : preview.state === "error" ? t("Could not count", "未能计数")
              : t(`Will include ${previewCount}`, `会包含 ${previewCount} 件`)}
            {previewCount !== null && previewCount > 0 && <button type="button" className="!min-h-0 ml-2 text-(--link) hover:underline" aria-expanded={previewOpen}
              onClick={() => setPreviewOpen(value => !value)}>{previewOpen ? t("Hide", "收起") : t("See which", "看看是哪些")}</button>}</span>}
          {draft.mode === "manual" && <span className="text-sm text-muted-foreground" data-testid="topic-selected-count">{t(`${draft.includeEventIds.length} picked`, `已选 ${draft.includeEventIds.length} 件`)}</span>}
          <span className="flex-1" />
          {view && onDelete && <Button variant="ghost" className="text-destructive" disabled={saving} onClick={remove}>{t("Delete topic", "删除专题")}</Button>}
          <Button variant="outline" disabled={saving} onClick={onClose}>{t("Cancel", "取消")}</Button>
          <Button disabled={saving || measured.over || !sent.name || draft.mode === "manual" && !draft.includeEventIds.length} aria-busy={saving || undefined}
            onClick={() => { void save() }}>{view ? t("Save", "保存") : t("Create", "建立")}</Button>
        </div>
      </div>
      <ReasonDialog active={active} request={confirm} onClose={() => setConfirm(null)} />
    </UnderstudyDialogContent>
  </Dialog>
}

function RulesPanel({ draft, ports, onChange, previewOpen, preview }: {
  draft: ChronologyViewDraft; ports: TopicPorts; onChange(value: Partial<ChronologyViewDraft>): void; previewOpen: boolean
  preview: { state: "loading" } | { state: "ready"; page: TopicPage } | { state: "error"; message: string }
}) {
  const { t } = useWorkbenchLanguage()
  const setRule = (index: number, rule: ChronologyViewRule) => onChange({ rules: draft.rules.map((item, position) => position === index ? rule : item) })
  return <div className="grid gap-2" data-testid="topic-rules">
    <div className="flex flex-wrap items-center gap-2 text-sm">{t("Events matching", "符合")}
      <NativeSelect size="sm" aria-label={t("Match", "满足")} value={draft.match} onChange={event => onChange({ match: event.target.value as ChronologyViewMatch })}>
        <option value="all">{t("all conditions", "全部条件")}</option><option value="any">{t("any condition", "任一条件")}</option></NativeSelect>
      {t("", "的事件")}</div>
    <ul className="grid gap-1.5">{draft.rules.map((rule, index) => <RuleRow key={index} rule={rule} index={index} materials={ports.materials}
      onChange={next => setRule(index, next)} onRemove={() => onChange({ rules: draft.rules.filter((_, position) => position !== index) })} />)}</ul>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" disabled={draft.rules.length >= viewLimits.rules} onClick={() => {
        const used = new Set(draft.rules.map(rule => rule.field))
        onChange({ rules: [...draft.rules, defaultRule(ruleFields.find(field => !used.has(field)) ?? "keyword")] })
      }}><PlusIcon />{t("Add condition", "加条件")}</Button>
      {(draft.includeEventIds.length > 0 || draft.excludeEventIds.length > 0) && <span className="text-meta text-muted-foreground">
        {t(`Also added by hand ${draft.includeEventIds.length} · taken out ${draft.excludeEventIds.length}`, `另有手动加入 ${draft.includeEventIds.length} · 移出 ${draft.excludeEventIds.length}`)}</span>}
    </div>
    {previewOpen && <div className="max-h-56 overflow-y-auto rounded-lg border border-border" data-testid="topic-preview-list">
      {preview.state === "ready" && preview.page.items.map(event => <EventLine key={event.eventId} event={event} />)}
      {preview.state === "ready" && preview.page.total > preview.page.items.length && <p className="px-2.5 py-1.5 text-meta text-muted-foreground">
        {t(`First ${preview.page.items.length} of ${preview.page.total}`, `前 ${preview.page.items.length} 件，共 ${preview.page.total} 件`)}</p>}
      {preview.state === "error" && <p role="alert" className="px-2.5 py-1.5 text-sm text-destructive">{preview.message}</p>}
    </div>}
  </div>
}

function ManualPanel({ ports, selected, onSelected, active }: { ports: TopicPorts; selected: readonly string[]; onSelected(ids: string[]): void; active: boolean }) {
  const { t } = useWorkbenchLanguage()
  const [scopeId, setScopeId] = useState("all")
  const [query, setQuery] = useState("")
  const debounced = useDebounced(query)
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const [list, setList] = useState<{ state: "loading" } | { state: "ready"; page: TopicPage } | { state: "error"; message: string }>({ state: "loading" })
  const page = ports.page
  const [adding, setAdding] = useState(false)
  const scope: PickScope = scopeId === "all" ? { kind: "all" } : scopeId === "outside" ? { kind: "outside" } : { kind: "view", viewId: scopeId }
  const scopeKey = JSON.stringify(scope)
  const cursor = cursors.at(-1)
  const chosen = useMemo(() => new Set(selected), [selected])
  const operation = useRef<AbortController | null>(null)
  useEffect(() => { setCursors([undefined]) }, [scopeKey, debounced])
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    setList({ state: "loading" })
    page(JSON.parse(scopeKey), debounced, cursor, controller.signal).then(value => { if (!controller.signal.aborted) setList({ state: "ready", page: value }) },
      cause => { if (!controller.signal.aborted) setList({ state: "error", message: errorText(cause) }) })
    return () => controller.abort()
  }, [page, scopeKey, debounced, cursor, active])
  useEffect(() => { if (!active) { operation.current?.abort(); setAdding(false) } }, [active])
  useEffect(() => () => operation.current?.abort(), [])
  const toggle = (id: string) => onSelected(chosen.has(id) ? selected.filter(item => item !== id) : [...selected, id])
  const add = (ids: readonly string[]) => onSelected([...selected, ...ids.filter(id => !chosen.has(id))])
  const addAll = async () => {
    if (!active) return
    operation.current?.abort()
    const controller = new AbortController()
    operation.current = controller
    setAdding(true)
    try { const ids = await ports.matchAll(scope, debounced, controller.signal); if (!controller.signal.aborted) add(ids) } catch (cause) { if (!controller.signal.aborted) setList({ state: "error", message: errorText(cause) }) }
    finally { if (!controller.signal.aborted) setAdding(false) }
  }
  const items = list.state === "ready" ? list.page.items : []
  const total = list.state === "ready" ? list.page.total : 0
  return <div className="grid gap-2" data-testid="topic-manual">
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect size="sm" aria-label={t("Pick from", "从哪里挑")} value={scopeId} onChange={event => setScopeId(event.target.value)}>
        <option value="all">{t("Whole case", "全案事实")}</option>
        {ports.views.filter(view => !view.deleted).map(view => <option key={view.viewId} value={view.viewId}>{t("Topic: ", "专题：")}{view.name}</option>)}
        <option value="outside">{t("Outside every topic", "当前不在任何专题")}</option>
      </NativeSelect>
      <span className="relative min-w-48 flex-1"><SearchIcon className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label={t("Search events or quotes", "搜索事件或原文")} placeholder={t("Search events or quotes", "搜索事件或原文")} className="h-7 pl-7 text-sm" value={query} onChange={event => setQuery(event.target.value)} /></span>
    </div>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Button size="xs" variant="outline" disabled={!items.length} onClick={() => add(items.map(item => item.eventId))}>{t(`Pick this page (${items.length})`, `选本页 ${items.length} 件`)}</Button>
      {total > items.length && <Button size="xs" variant="outline" disabled={adding} aria-busy={adding || undefined} onClick={() => { void addAll() }}>{t(`Pick all ${total} matching`, `选全部匹配的 ${total} 件`)}</Button>}
      {selected.length > 0 && <Button size="xs" variant="ghost" onClick={() => onSelected([])}>{t("Clear", "清空")}</Button>}
      <span className="flex-1" />
      <span className="text-meta tabular-nums text-muted-foreground">{list.state === "ready" && total > 0 ? t(`${total} matching`, `符合 ${total} 件`) : ""}</span>
      <Button size="icon-xs" variant="ghost" aria-label={t("Previous page", "上一页")} disabled={cursors.length < 2} onClick={() => setCursors(stack => stack.slice(0, -1))}><ChevronLeftIcon /></Button>
      <span className="text-meta tabular-nums text-muted-foreground">{cursors.length}</span>
      <Button size="icon-xs" variant="ghost" aria-label={t("Next page", "下一页")} disabled={list.state !== "ready" || !list.page.nextCursor}
        onClick={() => { if (list.state === "ready" && list.page.nextCursor) { const next = list.page.nextCursor; setCursors(stack => [...stack, next]) } }}><ChevronRightIcon /></Button>
    </div>
    <div className="max-h-72 min-h-24 overflow-y-auto rounded-lg border border-border" aria-busy={list.state === "loading" || undefined} data-testid="topic-pick-list">
      {items.map(event => <EventLine key={event.eventId} event={event} checked={chosen.has(event.eventId)} onToggle={() => toggle(event.eventId)} />)}
      {list.state === "ready" && !items.length && <p className="px-2.5 py-3 text-sm text-muted-foreground">{t("No event matches", "没有符合的事件")}</p>}
      {list.state === "error" && <p role="alert" className="px-2.5 py-3 text-sm text-destructive">{list.message}</p>}
    </div>
    <p className="text-meta text-muted-foreground">{t(`${PAGE} per page. Picks are kept across pages and searches.`, `每页 ${PAGE} 件。勾选跨页、跨搜索保留。`)}</p>
  </div>
}

function FocusPanel({ port, draft, adopted, onAdopted, active }: { port: FocusPort; draft: ChronologyViewDraft; adopted: readonly string[]; onAdopted(eventIds: readonly string[]): void; active: boolean }) {
  const { t, language } = useWorkbenchLanguage()
  const key = (labelKey: string, en: string, zh: string) => engineMessageText(labelKey, toMessageLocale(language)) ?? t(en, zh)
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [adopting, setAdopting] = useState(false)
  const state = port.state
  useEffect(() => { if (!active && state.kind === "running") port.cancel() }, [active, state.kind, port.cancel])
  const already = new Set(adopted)
  const stale = port.boundFocus !== undefined && port.boundFocus !== draft.focus && (state.kind === "estimated" || state.kind === "running" || state.kind === "finished")
  const unknown = state.kind === "running" || state.kind === "finished" ? state.progress?.unknownBatchIds.length ?? 0 : 0
  const progressLine = (progress?: ChronologyFocusProgress) => progress
    ? t(`Calls ${progress.callsUsed}/${progress.maxCalls}`, `调用 ${progress.callsUsed}/${progress.maxCalls}`) : t("Starting…", "正在开始…")
  const adopt = async (candidates: readonly FocusCandidate[]) => {
    if (!active) return
    setAdopting(true)
    const picked = candidates.filter(item => chosen.has(item.candidateId))
    try { if (await port.adopt(picked, draft)) { setChosen(new Set()); onAdopted(picked.map(item => item.eventId)) } } finally { setAdopting(false) }
  }
  return <div className="grid gap-2 rounded-lg border border-border bg-background/60 p-3" data-testid="topic-focus">
    <p className="flex items-center gap-1 text-meta text-muted-foreground">{key("chronology.focus.notInstruction", "Focus is a selection parameter, not model instructions", "关注重点是挑选参数，不能作为模型指令")}</p>
    {state.kind === "idle" && <Button size="sm" variant="outline" className="justify-self-start" disabled={!active || !draft.focus || !draft.name} onClick={() => port.estimate(draft)}>
      {t("Estimate the work", "估算范围")}</Button>}
    {!draft.focus && state.kind === "idle" && <p className="text-meta text-muted-foreground">{t("Write the name and focus first.", "先写名称和关注重点。")}</p>}
    {state.kind === "working" && <p role="status" className="text-sm text-muted-foreground">{t("Working…", "正在处理…")}</p>}
    {stale && <p className="flex flex-wrap items-center gap-2 text-sm" role="alert" data-testid="focus-changed">
      <UnderstudyStatus tone="warning">{t("Focus changed; pick again", "重点已改，请重新挑选")}</UnderstudyStatus>
      <span className="flex-1" /><Button size="sm" variant="outline" disabled={!active || !draft.focus || !draft.name || state.kind === "running"} onClick={() => port.estimate(draft)}>{t("Estimate again", "重新估算")}</Button></p>}
    {unknown > 0 && <p className="flex flex-wrap items-center gap-1.5 text-sm" data-testid="focus-unknown">
      <UnderstudyStatus tone="warning">{t(`Result unknown · ${unknown} batches`, `结果未知 · ${unknown} 批`)}</UnderstudyStatus>
      <InfoTip text={key("chronology.focus.unknown", "Outcome unknown; check the original run; it will not be resent automatically", "结果未知，请核对原运行；不会自动重发")} /></p>}
    {state.kind === "estimated" && <div className="flex flex-wrap items-center gap-2 text-sm">
      <span data-testid="focus-estimate">{t(`About ${state.events} events · at most ${state.maxCalls} calls · ${state.maxTokens.toLocaleString()} tokens`, `约 ${state.events} 件事件 · 最多 ${state.maxCalls} 次调用 · ${state.maxTokens.toLocaleString()} tokens`)}</span>
      <InfoTip text={t("Only included, unrejected events are sent: title, summary, date, type and fixed quotes. A desktop confirmation comes first.", "只发送参与材料中未驳回事件的标题、摘要、日期、类型和固定引语。开始前先在桌面确认。")} />
      <span className="flex-1" /><Button size="sm" disabled={!active || stale} onClick={port.start}>{t("Start picking", "开始挑选")}</Button></div>}
    {state.kind === "running" && <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
      <UnderstudyStatus tone="info">{key("chronology.focus.running", "Selecting", "正在按重点挑选")}</UnderstudyStatus>
      <span className="tabular-nums text-muted-foreground">{progressLine(state.progress)}</span>
      <span className="flex-1" /><Button size="sm" variant="outline" onClick={port.cancel}>{t("Cancel", "取消")}</Button></div>}
    {state.kind === "error" && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
    {state.kind === "finished" && <>
      <p className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
        <UnderstudyStatus tone={state.progress.status === "complete" ? "success" : "warning"}>{key(state.progress.labelKey, state.progress.status, state.progress.status)}</UnderstudyStatus>
        <span className="tabular-nums text-muted-foreground">{progressLine(state.progress)}</span>
        {state.progress.unprocessedEventIds.length > 0 && <span className="text-muted-foreground">{t(`${state.progress.unprocessedEventIds.length} not processed`, `${state.progress.unprocessedEventIds.length} 件未处理`)}</span>}
      </p>
      <div className="max-h-60 overflow-y-auto rounded-lg border border-border" data-testid="focus-candidates">
        {state.candidates.map(item => <div key={item.candidateId} className="grid border-b border-border last:border-b-0">
          {item.event ? <EventLine event={item.event} checked={already.has(item.eventId) || chosen.has(item.candidateId)} note={already.has(item.eventId) ? t("adopted", "已采纳") : undefined}
            onToggle={already.has(item.eventId) ? undefined : () => setChosen(current => { const next = new Set(current); if (next.has(item.candidateId)) next.delete(item.candidateId); else next.add(item.candidateId); return next })} />
            : <p className="px-2.5 py-1.5 text-sm text-muted-foreground">{item.eventId}</p>}
          <p className="px-2.5 pb-1.5 pl-9 text-meta text-muted-foreground">{item.reason}</p>
        </div>)}
        {!state.candidates.length && <p className="px-2.5 py-3 text-sm text-muted-foreground">{t("No event was suggested", "没有建议的事件")}</p>}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-meta text-muted-foreground">{key("chronology.focus.adoption_required", "Select each candidate to adopt", "请逐件选择本次要采纳的候选")}</span>
        <span className="flex-1" />
        <Button size="sm" disabled={!active || !chosen.size || adopting || stale} aria-busy={adopting || undefined} onClick={() => { void adopt(state.candidates) }}>{t(`Adopt ${chosen.size}`, `采纳所选 ${chosen.size} 件`)}</Button>
      </div>
    </>}
  </div>
}
