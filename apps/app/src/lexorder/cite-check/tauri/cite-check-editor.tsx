import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-check-editor.tsx; host imports adapted.
import { useLeaveGuard } from "./workbench-leave"
import { useCaseRequests, useCiteWorkspaceActive } from "./case-scope"
import { useRef, useState, type FormEvent } from "react"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { GallerySelect } from "@/lexorder/tauri-workbench/gallery-select"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { UnderstudyDialogContent } from "@/lexorder/tauri-workbench/understudy"
import { FixedMaterialSelection, type SelectedPassage } from "./fixed-material-selection"
import { citeDecision, citeKind, citeLookup, citePin, citeSupport, editCiteField, emptyCiteFields, isCasePage, locatorField, resetCiteReading, type CitationDetail, type CitationLocator, type CiteEntry, type CiteFields, type CiteIdentity } from "./cite-check-types"
import { errorMessage, type Material } from "./personal"

export const emptyIdentity: CiteIdentity = { kind: "CASE", publisher: "", jurisdiction: "中国内地", url: "", basis: "" }

function Choice<T extends string>({ label, options, value, onChange }: {
  label: string; options: Partial<Record<T, string>>; value: T; onChange(value: T): void
}) {
  return <label className="grid gap-1 text-sm">{label}
    <GallerySelect label={label} value={value} className="w-full" onChange={next => onChange(next as T)}
      choices={Object.entries<string | undefined>(options).flatMap(([value, label]) => label ? [{ value, label: ct(label) }] : [])} />
  </label>
}

export function CiteIdentityFields({ identity, update }: { identity: CiteIdentity; update<K extends keyof CiteIdentity>(key: K, value: CiteIdentity[K]): void }) {
  return <>
    <Choice label={ct("法源类型")} options={citeKind} value={identity.kind} onChange={kind => update("kind", kind)} />
    <label className="grid gap-1 text-sm">{ct("机关或出版者")}<Input required maxLength={300} value={identity.publisher} onChange={event => update("publisher", event.target.value)} /></label>
    <label className="grid gap-1 text-sm">{ct("法域")}<Input required maxLength={150} value={identity.jurisdiction} onChange={event => update("jurisdiction", event.target.value)} /></label>
    <label className="grid gap-1 text-sm">{ct("公开出处")}<Input type="url" maxLength={1500} value={identity.url} onChange={event => update("url", event.target.value)} /></label>
    <label className="grid gap-1 text-sm">{ct("法源身份依据")}<Textarea required maxLength={1000} aria-label={ct("法源身份依据")} value={identity.basis} onChange={event => update("basis", event.target.value)} /></label>
  </>
}

type PinPreviewResult =
  | { state: "UNCHECKED"; note: string }
  | { state: "MATCH" | "DIFFERENT"; observed: string; note: string; source: SelectedPassage }

function PrintedPinPreview({ matterId, manuscript, source, quotedText, claimedPin, onApply }: {
  matterId: string; manuscript: SelectedPassage; source: SelectedPassage; quotedText: string; claimedPin: string;
  onApply(result: Exclude<PinPreviewResult, { state: "UNCHECKED" }>): void
}) {
  const { writeCase } = useCaseRequests()
  const [preview, setPreview] = useState<PinPreviewResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function check() {
    setPreview(undefined)
    setBusy(true)
    setError("")
    try {
      setPreview(await writeCase<PinPreviewResult>(matterId, "preview-cite-pin", {
        manuscript: manuscript.range, source: source.range, quotedText, claimedPin,
      }))
    } catch (reason) { setError(errorMessage(reason)) }
    finally { setBusy(false) }
  }

  return <div className="grid gap-2">
    <GalleryButton type="button" className="justify-self-start" disabled={busy}
      onClick={() => void check()}>{busy ? ct("正在核对印刷页") : ct("核对印刷页")}</GalleryButton>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {preview && <div className="grid gap-2 rounded-md border bg-muted/40 p-3 text-sm">
      <p role="status">{preview.state === "UNCHECKED" ? preview.note
        : "文书标注 " + claimedPin + "，法源所见 " + preview.observed + "。" + preview.note}</p>
      {preview.state !== "UNCHECKED" && <GalleryButton type="button" className="justify-self-start"
        onClick={() => { onApply(preview); setPreview(undefined) }}>{ct("采用定位候选")}</GalleryButton>}
    </div>}
  </div>
}

export function CiteCheckEditor({ matterId, materials, detail, bindingDocumentId, canConfirm, onClose, onSaved }: {
  matterId: string; materials: Material[]; detail?: CitationDetail; bindingDocumentId?: string | null;
  canConfirm: boolean; onClose(): void; onSaved(id: string): Promise<void>
}) {
  const active = useCiteWorkspaceActive()
  const { writeCase } = useCaseRequests()
  const [id] = useState(() => detail?.id ?? crypto.randomUUID())
  const changingBinding = bindingDocumentId !== undefined
  const [fields, setFields] = useState<CiteFields>(() => {
    const entry = detail?.entry ?? emptyCiteFields
    return changingBinding ? resetCiteReading(entry) : entry
  })
  const initialLookup = changingBinding ? undefined : detail?.entry.lookup
  const [lookupState, setLookup] = useState<keyof typeof citeLookup>(bindingDocumentId ? "FIXED" : initialLookup?.state ?? "UNSEARCHED")
  const [lookupNotes, setLookupNotes] = useState(initialLookup && "notes" in initialLookup ? initialLookup.notes : "")
  const knownIdentity = (documentId?: string): CiteIdentity => materials.find(item => item.id === documentId)?.identity ?? emptyIdentity
  const [identity, setIdentity] = useState<CiteIdentity>(() => {
    if (initialLookup?.state !== "FIXED") return knownIdentity(bindingDocumentId ?? undefined)
    const known = knownIdentity(initialLookup.range.documentId)
    return { kind: initialLookup.identity.kind, publisher: initialLookup.identity.publisher || known.publisher, jurisdiction: initialLookup.identity.jurisdiction || known.jurisdiction,
      url: initialLookup.identity.url || known.url, basis: initialLookup.identity.basis || known.basis }
  })
  const [manuscript, setManuscript] = useState<SelectedPassage | undefined>(
    detail && { ...detail.manuscript, range: detail.entry.manuscript })
  const [source, setSource] = useState<SelectedPassage | undefined>(
    detail?.source && initialLookup?.state === "FIXED" ? { ...detail.source, range: initialLookup.range } : undefined)
  const request = useRef<{ key: string; data: string }>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const saved = useRef(false)
  async function retryRead() {
    if (!saved.current) return
    await onSaved(id)
    saved.current = false
  }
  useLeaveGuard(() => ({ dirty: !saved.current, busy, retryRead: saved.current ? retryRead : undefined }))

  function update<K extends keyof CiteFields>(key: K, value: CiteFields[K]) {
    setFields(prior => editCiteField(prior, key, value))
  }

  function resetReading() {
    setFields(resetCiteReading)
  }

  function updateIdentity<K extends keyof CiteIdentity>(key: K, value: CiteIdentity[K]) {
    setIdentity(prior => ({ ...prior, [key]: value }))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saved.current) { try { await retryRead() } catch (reason) { setError(errorMessage(reason)) }; return }
    if (!manuscript || missing.length) return
    const { authority, claim, quotedText, claimedPin, pin, support, decision } = fields
    const lookup: CiteEntry["lookup"] = lookupState === "FIXED" && source ? { state: "FIXED", range: source.range, identity }
      : lookupState === "UNAVAILABLE" || lookupState === "NOT_FOUND" ? { state: lookupState, notes: lookupNotes } : { state: "UNSEARCHED" }
    const entry = { authority, claim, quotedText, claimedPin, pin, support, decision, manuscript: manuscript.range, lookup }
    const data = JSON.stringify(entry)
    const requestId = request.current?.data === data ? request.current.key : crypto.randomUUID()
    request.current = { key: requestId, data }
    setBusy(true)
    setError("")
    try {
      await writeCase(matterId, "save-cite-entry", { id, requestId, expectedRevision: detail?.revision ?? 0, entry })
      saved.current = true
      await retryRead()
    } catch (reason) { setError(errorMessage(reason)) }
    finally { setBusy(false) }
  }

  const missing = [
    !manuscript && "文书原文选区", !fields.authority.trim() && "被引法源", !fields.claim.trim() && "文书主张",
    ...(lookupState === "NOT_FOUND" || lookupState === "UNAVAILABLE" ? [!lookupNotes.trim() && "查询范围和结果"] : []),
    ...(lookupState === "FIXED" ? [!source && "法源原文选区", !identity.publisher.trim() && "机关或出版者", !identity.jurisdiction.trim() && "法域", !identity.basis.trim() && "法源身份依据",
      ...(fields.claimedPin.trim() && fields.pin.state !== "UNCHECKED" ? [!fields.pin.observed.trim() && "法源所见定位", !fields.pin.note.trim() && "定位依据"] : [])] : []),
    ...(canConfirm ? [fields.support.state !== "UNREVIEWED" && !fields.support.note.trim() && "支持判断依据", fields.decision.state !== "PENDING" && !fields.decision.note.trim() && "处理理由"] : []),
  ].filter(item => item !== false)
  const title = detail ? ct("编辑核引") : ct("新增核引")
  const sameRange = detail && manuscript && manuscript.range.anchorId === detail.entry.manuscript.anchorId &&
    manuscript.range.start === detail.entry.manuscript.start && manuscript.range.end === detail.entry.manuscript.end
  const savedLocator = sameRange ? detail.citationLocator : undefined
  const locator: CitationLocator = savedLocator && (savedLocator.kind === "SECTION" || savedLocator.kind === "INHERITED" || fields.claimedPin === detail?.entry.claimedPin)
    ? savedLocator : { kind: "RECORDED", written: "", inherited: "", section: "", recorded: fields.claimedPin }
  const field = locatorField(locator)
  return <Dialog open={active} onOpenChange={open => { if (active && !open && !busy && !saved.current) onClose() }}>
    <UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[min(65rem,calc(100vw-2rem))]">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{ct("固定文书和法源片段后，分别保存原文核对及人工决定。")}</DialogDescription>
      <form onSubmit={save} noValidate className="grid gap-4">
        <fieldset disabled={busy || saved.current} className="grid min-w-0 gap-4 lg:grid-cols-2">
          <section aria-label={ct("文书与主张")} className="grid min-w-0 content-start gap-3">
            <FixedMaterialSelection matterId={matterId} title={ct("文书")} materials={detail ? [detail.manuscript.document] : materials}
              value={manuscript} onChange={selection => { setManuscript(selection); resetReading() }} />
            <label className="grid gap-1 text-sm">{ct("被引法源")}<Input required maxLength={300} value={fields.authority}
              onChange={event => update("authority", event.target.value)} /></label>
            <label className="grid gap-1 text-sm">{ct("文书主张")}<Textarea aria-label={ct("文书主张")} required maxLength={2000} value={fields.claim}
              onChange={event => update("claim", event.target.value)} /></label>
            <label className="grid gap-1 text-sm">{ct("直接引文")}<Textarea aria-label={ct("直接引文")} maxLength={3000} value={fields.quotedText}
              onChange={event => update("quotedText", event.target.value)} /></label>
            {(locator.kind === "SECTION" || locator.kind === "INHERITED") && <p className="text-sm">{ct(field.label)} · {field.value}</p>}
            {savedLocator?.kind === "RECORDED" && savedLocator.inherited && <p className="text-sm">{ct("承前定位 ·") + " "}{savedLocator.inherited}</p>}
            {locator.kind !== "INHERITED" && <label className="grid gap-1 text-sm">{locator.kind === "EXPLICIT" ? ct(field.label) : ct("记录定位")}<Input maxLength={160} value={fields.claimedPin}
              onChange={event => update("claimedPin", event.target.value)} /></label>}
          </section>
          <section aria-label={ct("法源核验")} className="grid min-w-0 content-start gap-3">
            <Choice label={ct("法源查找")} options={citeLookup} value={lookupState} onChange={next => { setLookup(next); resetReading() }} />
            {(lookupState === "NOT_FOUND" || lookupState === "UNAVAILABLE") &&
              <label className="grid gap-1 text-sm">{ct("查询范围和结果")}<Textarea aria-label={ct("查询范围和结果")} required maxLength={2000} value={lookupNotes}
                onChange={event => { setLookupNotes(event.target.value); resetReading() }} /></label>}
            {lookupState === "FIXED" && <>
              <FixedMaterialSelection matterId={matterId} title={ct("法源")} maxLength={800} materials={materials.filter(item => item.id !== manuscript?.range.documentId)}
                value={source} initialDocumentId={bindingDocumentId ?? undefined}
                onDocumentChange={id => setIdentity(knownIdentity(id))}
                onChange={setSource} />
              <CiteIdentityFields identity={identity} update={updateIdentity} />
              {fields.claimedPin.trim() && <>
                {isCasePage(locator, identity.kind) && manuscript && source && fields.quotedText.trim() &&
                  <PrintedPinPreview key={JSON.stringify([manuscript.range, source.range, fields.claimedPin, fields.quotedText])}
                    matterId={matterId} manuscript={manuscript} source={source}
                    claimedPin={fields.claimedPin} quotedText={fields.quotedText}
                    onApply={({ state, observed, note, source: foundSource }) => {
                      const original = source.range
                      const next = foundSource.range
                      const changedRange = original.anchorId !== next.anchorId || original.start !== next.start || original.end !== next.end
                      setSource(foundSource)
                      setFields(prior => ({ ...prior, pin: { state, observed, note },
                        support: changedRange ? emptyCiteFields.support : prior.support, decision: emptyCiteFields.decision }))
                    }} />}
                <Choice label={ct("定位核对")} options={citePin} value={fields.pin.state} onChange={state => update("pin", { ...emptyCiteFields.pin, state })} />
                {fields.pin.state !== "UNCHECKED" && <>
                  <label className="grid gap-1 text-sm">{ct("法源所见定位")}<Input required maxLength={160} value={fields.pin.observed}
                    onChange={event => update("pin", { ...fields.pin, observed: event.target.value })} /></label>
                  <label className="grid gap-1 text-sm">{ct("定位依据")}<Textarea aria-label={ct("定位依据")} required maxLength={1000} value={fields.pin.note}
                    onChange={event => update("pin", { ...fields.pin, note: event.target.value })} /></label>
                </>}
              </>}
            </>}
          </section>
        </fieldset>
        {canConfirm && <fieldset disabled={busy || saved.current} className="grid gap-3 rounded-md border p-3 md:grid-cols-2">
          <legend className="px-1 text-sm">{ct("人工复核")}</legend>
          <div className="grid content-start gap-3">
            <Choice label={ct("主张支持")} value={fields.support.state}
              options={lookupState === "FIXED" ? citeSupport : { UNREVIEWED: citeSupport.UNREVIEWED, INSUFFICIENT: citeSupport.INSUFFICIENT }}
              onChange={state => update("support", { ...emptyCiteFields.support, state })} />
            {fields.support.state !== "UNREVIEWED" && <label className="grid gap-1 text-sm">{ct("支持判断依据")}<Textarea aria-label={ct("支持判断依据")} required maxLength={2000} value={fields.support.note} onChange={event => update("support", { ...fields.support, note: event.target.value })} />
            </label>}
          </div>
          <div className="grid content-start gap-3">
            <Choice label={ct("处理决定")} options={citeDecision} value={fields.decision.state} onChange={state => update("decision", { ...fields.decision, state })} />
            {fields.decision.state !== "PENDING" && <label className="grid gap-1 text-sm">{ct("处理理由")}<Textarea aria-label={ct("处理理由")} required maxLength={2000} value={fields.decision.note} onChange={event => update("decision", { ...fields.decision, note: event.target.value })} />
            </label>}
          </div>
        </fieldset>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <GalleryButton type="submit" variant="primary" className="justify-self-start" disabled={busy || missing.length > 0}>{ct("保存核引")}</GalleryButton>
        <p className="text-sm text-muted-foreground">{missing.length ? ct("还缺：") + missing.join("、") + ct("。补全后才能保存。") : ct("可以保存。保存后会记入本案核引记录。")}</p>
      </form>
    </UnderstudyDialogContent>
  </Dialog>
}
