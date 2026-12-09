import { ct } from "./copy";
import { useLeaveGuard } from "./workbench-leave"
import { useId, useState } from "react"
import { useWorkbenchLanguage } from "./language"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { CaseMaterialReader } from "./materials"
import type { Anchor, FixedRange, Material } from "./personal"
import { sourceOffset } from "./source-selection"

export type SelectedPassage = { range: FixedRange; text: string; location: string; page: number | null }

export function FixedMaterialSelection({ matterId, materials, title, englishTitle, value, onChange, disabled, initialDocumentId, onDocumentChange, maxLength = 6000 }: {
  matterId: string; materials: Material[]; title: string; englishTitle?: string; value?: SelectedPassage;
  onChange(value: SelectedPassage | undefined): void; disabled?: boolean; initialDocumentId?: string; onDocumentChange?(documentId: string): void; maxLength?: number
}) {
  const { t } = useWorkbenchLanguage()
  const chooseId = useId()
  const label = englishTitle ? t(englishTitle, title) : title
  const [documentId, setDocumentId] = useState(value?.range.documentId ?? initialDocumentId ?? "")
  const [picking, setPicking] = useState(false)
  const [excerpt, setExcerpt] = useState<{ anchor: Anchor; text: string }>()
  const [span, setSpan] = useState<{ start: number; end: number }>()
  useLeaveGuard(() => ({ dirty: Boolean(excerpt || span || picking || (documentId && documentId !== value?.range.documentId)),
    discard: () => { setExcerpt(undefined); setSpan(undefined); setPicking(false); setDocumentId(value?.range.documentId ?? initialDocumentId ?? "") } }))
  const document = materials.find(item => item.id === documentId)
  const selectedText = excerpt && span ? excerpt.text.slice(span.start, span.end) : ""
  return <div className="grid min-w-0 gap-2">
    <label className="grid gap-1 text-sm">{label}
      <select aria-label={label} className="h-8 min-w-0 rounded-md border bg-background px-2" value={documentId} disabled={disabled}
        onChange={event => {
          if (value && value.range.documentId !== event.target.value) onChange(undefined)
          onDocumentChange?.(event.target.value)
          setDocumentId(event.target.value); setExcerpt(undefined); setSpan(undefined)
        }}>
        <option value="">{t("Choose a document version", "选择案卷材料版本", "Dokumentversion auswählen")}</option>
        {materials.map(item => <option key={item.id} value={item.id}>{item.name} · V{item.version}</option>)}
      </select>
    </label>
    <Button id={chooseId} type="button" variant="outline" size="sm" className="justify-self-start" disabled={disabled || !document}
      onClick={() => setPicking(true)}>{t("Choose " + label + " text", "选择" + label + "原文", label + ": Text auswählen")}</Button>
    {excerpt && <div className="grid gap-2">
      <label className="grid gap-1 text-sm">{t("Select a passage", "从" + label + "选取文字", "Textstelle auswählen")}
        <Textarea readOnly value={excerpt.text} className="h-40" onSelect={event => {
          const { selectionStart, selectionEnd } = event.currentTarget
          setSpan({ start: sourceOffset(excerpt.text, selectionStart), end: sourceOffset(excerpt.text, selectionEnd) })
        }} />
      </label>
      <Button type="button" variant="outline" size="sm" className="justify-self-start"
        disabled={disabled || !selectedText.trim() || selectedText.length > maxLength} onClick={() => {
          if (!span) return
          const { anchor } = excerpt
          onChange({ range: { documentId: anchor.documentId, parseRunId: anchor.runId, anchorId: anchor.anchorId, ...span },
            text: selectedText, location: anchor.locationLabel, page: "page" in anchor.location ? anchor.location.page : null })
          setExcerpt(undefined)
          setSpan(undefined)
        }}>{t("Use selected passage", "固定" + label + "选区", "Ausgewählte Textstelle verwenden")}</Button>
    </div>}
    {value && <blockquote aria-label={t("Fixed " + label + " text", label + "固定原文", label + ": festgehaltener Text")} className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-sm">
      {value.text}
    </blockquote>}
    {picking && document && <CaseMaterialReader matterId={matterId} material={document} returnFocusTargetId={chooseId} onClose={() => setPicking(false)}
      onAnchor={(anchor, text) => { setExcerpt({ anchor, text }); setSpan(undefined); setPicking(false) }} />}
  </div>
}
