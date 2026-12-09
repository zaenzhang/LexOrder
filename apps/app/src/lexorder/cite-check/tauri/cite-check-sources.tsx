import { StatuteSourceBadge } from "../../statute-source-badge";
import { RelatedCasesLink } from "../../case-library-dialog";
import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-check-sources.tsx; host imports adapted.
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { ArrowUpRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GallerySelect } from "@/lexorder/tauri-workbench/gallery-select"
import { UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { citeLocation, citeLookup, readingLocation, type CitationSummary } from "./cite-check-types"
import type { Material } from "./personal"
import { useWorkbenchLanguage, type WorkbenchTranslate } from "./language"
import { CiteServerClientContext, useCiteWorkspaceActive } from "./case-scope"
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion"

function sourceCaption(url: URL, t: WorkbenchTranslate) {
  if (url.hostname === "www.law.cornell.edu" && url.pathname.startsWith("/uscode/text/")) {
    return t("Current U.S. Code text at Cornell LII", "Cornell LII 收录的本条《美国法典》现行文本")
  }
  if (url.hostname === "www.govinfo.gov" && url.pathname.startsWith("/link/uscode/")) {
    return t("U.S. Code text at GovInfo", "GovInfo 收录的本条《美国法典》最新版本")
  }
  if (url.hostname === "tile.loc.gov" && url.pathname.startsWith("/storage-services/service/ll/usrep/")) {
    return t("United States Reports at the Library of Congress", "美国国会图书馆收录的《美国判例汇编》原件")
  }
  return t(`Recorded public source (${url.hostname})`, `已登记的公开出处（${url.hostname}）`)
}

export function CiteExternalLink({ href, children, showSourceCaption }: {
  href: string; children: ReactNode; showSourceCaption?: boolean
}) {
  const { t } = useWorkbenchLanguage()
  const url = URL.parse(href)
  if (!url || url.protocol !== "https:" || url.username || url.password) return null
  const link = <a className="cite-external-link" href={url.href} target="_blank" rel="noreferrer">
    {children}<ArrowUpRightIcon size={13} aria-hidden="true" />
  </a>
  return showSourceCaption
    ? <div className="cite-source-lookup">{link}<span>{sourceCaption(url, t)}</span></div>
    : link
}

function authorityLabel(row: CitationSummary) {
  const citation = row.authority ?? ""
  const name = row.source?.name.replace(/\.pdf$/iu, "")
  if (row.sourceKind !== "CASE" || !name || !/\bv\./iu.test(name)) return citation
  const party = (value: string) => value.toLowerCase().replace(/\bbd\./gu, "board").replace(/[.\s]+/gu, "")
  const shortName = party(citation.split(",")[0])
  return shortName && party(name).startsWith(shortName) ? name : citation
}

type SourceGroup = { label: string; citations: CitationSummary[] }
type BindGroup = (rows: CitationSummary[], file: Material | null, label: string) => void
type CitationPage = { page: number | null; start: number }

function SourceCard({ group, marks, materials, canEdit, targeted, onRead, onOpen, onEdit, onBind, motionIndex }: {
  group: SourceGroup; marks: ReadonlyMap<string, CitationPage>; materials: Material[]; canEdit: boolean; targeted: boolean
  onRead(file: Material, focusTargetId: string): void; onOpen(id: string): void; onEdit(id: string, documentId: string | null): void; onBind?: BindGroup
  motionIndex: number
}) {
  const active = useCiteWorkspaceActive()
  const client = useContext(CiteServerClientContext)
  const { t, language } = useWorkbenchLanguage()
  const [pendingFile, setPendingFile] = useState<string | null>()
  const [showAllPlaces, setShowAllPlaces] = useState(false)
  const card = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    if (active && targeted && card.current) {
      card.current.scrollIntoView({ block: "center" })
      card.current.focus({ preventScroll: true })
    }
  }, [active, targeted])
  const files = [...new Map(group.citations.flatMap(row => {
    const file = row.source ?? materials.find(doc => doc.id === row.assignedSource?.documentId)
    return file ? [[file.id, file] as const] : []
  })).values()]
  const bindings = new Set(group.citations.map(row => row.assignedSource?.documentId ?? row.source?.id ?? "none"))
  const binding = bindings.size === 1 ? [...bindings][0] : "mixed"
  const seenUnits = new Set<string>()
  const placed = group.citations.flatMap(row => {
    const range = row.extraction?.ranges?.[0]
    const page = marks.get(row.id)?.page
    const unit = row.readingUnit
    const location = range ? citeLocation(range, unit, language) : readingLocation(page ? "第 " + page + " 页" : "", unit, language)
    if (unit) {
      const key = row.manuscript.id + ":" + unit.kind + ":" + unit.number
      if (seenUnits.has(key)) return []
      seenUnits.add(key)
    }
    return location ? [{ row, location }] : []
  })
  const lookup = group.citations[0].lookup
  const englishLookup = { UNSEARCHED: "Needs lookup", NOT_FOUND: "Not located", UNAVAILABLE: "Source text unavailable", FIXED: "Source fixed" }
  let status = lookup ? t(englishLookup[lookup], citeLookup[lookup]) : t("Needs lookup", "待查找")
  if (files.length) status = bindings.has("none") ? t("Partly supplied", "部分已提供")
    : group.citations.some(row => row.assignedSource && !row.source) ? t("File linked · Passage pending", "文件已绑定 · 待定位") : t("Supplied", "已提供")
  else if (group.citations.some(row => row.lookup !== lookup)) status = t("Mixed lookup status", "查找状态不一")
  const links = [...new Set(group.citations.flatMap(row => row.sourceUrl ? [row.sourceUrl] : []))]
  const statute = /^(\d+)\s+U\.?\s*S\.?\s*C\.?\s*§\s*(\d+[a-z0-9-]*)/iu.exec(group.label)
  if (statute) {
    const [, title, section] = statute
    links.push("https://www.law.cornell.edu/uscode/text/" + title + "/" + section,
      "https://www.govinfo.gov/link/uscode/" + title + "/" + section)
  }
  const available = new Map([...files, ...materials].map(file => [file.id, file]))
  const choices = [
    ...(binding === "mixed" ? [{ value: "mixed", label: t("Different files by citation", "各引用绑定不同"), disabled: true }] : []),
    { value: "none", label: t("No file assigned", "未指定文件") },
    ...[...available.values()].filter(file => group.citations.some(row => row.manuscript.id !== file.id))
      .map(file => ({ value: file.id, label: file.name + " · V" + file.version })),
  ]
  return <li ref={card} {...surfaceMotionItem(motionIndex)} tabIndex={targeted ? -1 : undefined} data-cite-source-target={targeted || undefined}
    className="cite-source-card data-[cite-source-target]:bg-accent data-[cite-source-target]:shadow-[inset_2px_0_var(--ring)]">
    <h3>{group.label}</h3>
    {[...new Set(group.citations.flatMap(row => row.statuteSourceKind ? [row.statuteSourceKind] : []))].map(kind => <StatuteSourceBadge key={kind} kind={kind}
      effectiveFromBasis={group.citations.some(row => row.statuteEffectiveFromBasis === "publication") ? "publication" : undefined} />)}
    {client && [...new Map(group.citations.flatMap(row => row.statuteLaw && row.statuteArticle
      ? [[row.statuteLaw + " " + row.statuteArticle, { law: row.statuteLaw, article: row.statuteArticle }] as const] : [])).values()]
      .map(statute => <RelatedCasesLink key={statute.law + statute.article} client={client} {...statute} />)}
    <div className="cite-source-meta">
      <div aria-label={t("Citation locations", "文书引用位置")} className="cite-source-references">
        {placed.length ? (showAllPlaces ? placed : placed.slice(0, 12)).map(({ row, location }) => <button className="cite-source-reference" type="button" key={row.id}
          title={row.authority ?? undefined} aria-label={row.authority + " · " + location}
          onClick={() => onOpen(row.id)}>{location}</button>)
          : <span>{t(`${group.citations.length} registered`, `已登记 ${group.citations.length} 处引用`)}</span>}
        {placed.length > 12 && <button className="cite-source-reference" type="button" onClick={() => setShowAllPlaces(!showAllPlaces)}>
          {showAllPlaces ? t("Show fewer", "收起") : t(`${placed.length - 12} more`, `另 ${placed.length - 12} 处`)}</button>}
      </div>
      <UnderstudyStatus className="cite-source-status" data-supplied={files.length > 0 || undefined}>{status}</UnderstudyStatus>
    </div>
    {[...new Set(links)].map(url => <CiteExternalLink key={url} href={url} showSourceCaption>{t("Look up", "查证")}</CiteExternalLink>)}
    {!files.length && [...new Set(group.citations.map(row => row.lookupNote).filter(Boolean))].map(note =>
      <p className="cite-source-note" key={note}>{note}</p>)}
    <GallerySelect label={t("Source file · ", "法源文件 · ") + group.label} value={binding} choices={choices}
      disabled={!canEdit || choices.length === 1} className="cite-source-select"
      onChange={value => {
        const next = value === "none" ? null : value
        if (onBind) onBind(group.citations, next ? available.get(next)! : null, group.label)
        else if (group.citations.length === 1) onEdit(group.citations[0].id, next)
        else setPendingFile(next)
      }} />
    {onBind && canEdit && files.map(file => {
      const waiting = group.citations.filter(row => row.assignedSource?.documentId === file.id && !row.source)
      return waiting.length > 0 && <button type="button" key={file.id} className="cite-external-link"
        onClick={() => onBind(waiting, file, group.label)}>{t(`Retry ${waiting.length} locations`, `重新定位 ${waiting.length} 处`)} · {file.name}</button>
    })}
    {pendingFile !== undefined && canEdit && <div className="cite-source-binding" role="group" aria-label={ct("选择要调整的引用")}>
      <p className="w-full text-sm">{ct("选择要")}{pendingFile ? "绑定到「" + available.get(pendingFile)?.name + "」" : ct("移除法源文件")}{ct("的引用")}</p>
      {group.citations.map((row, index) => <Button key={row.id} size="sm" variant="outline"
        disabled={row.manuscript.id === pendingFile || (row.source?.id ?? null) === pendingFile}
        onClick={() => { onEdit(row.id, pendingFile); setPendingFile(undefined) }}>
        {index + 1}. {row.authority}{marks.get(row.id)?.page && " · 第 " + marks.get(row.id)?.page + " 页"}
      </Button>)}
      <Button size="sm" variant="ghost" onClick={() => setPendingFile(undefined)}>{ct("取消")}</Button>
    </div>}
    {files.map(file => <Button key={file.id} id={"cite-source-original-" + group.citations[0].id + "-" + file.id} size="sm" variant="link" className="justify-self-start px-0"
      onClick={event => onRead(file, event.currentTarget.id)}>{t("Open original", "查看原件")}{files.length > 1 && " · " + file.name + " · V" + file.version}</Button>)}
  </li>
}

export function CiteSources({ rows, marks, materials, canEdit, targetCitationId, onRead, onOpen, onEdit, onBind }: {
  rows: CitationSummary[]; marks: ReadonlyMap<string, CitationPage>; materials: Material[]; canEdit: boolean; targetCitationId?: string
  onRead(file: Material, focusTargetId: string): void; onOpen(id: string): void; onEdit(id: string, documentId: string | null): void; onBind?: BindGroup
}) {
  const { t } = useWorkbenchLanguage()
  const groups = new Map<string, SourceGroup>()
  const ordered = rows.filter(row => row.authority).sort((left, right) => {
    const a = left.extraction?.ranges?.[0] ?? marks.get(left.id), b = right.extraction?.ranges?.[0] ?? marks.get(right.id)
    return (a?.page ?? Infinity) - (b?.page ?? Infinity) || (a?.start ?? Infinity) - (b?.start ?? Infinity)
  })
  for (const row of ordered) {
    const label = row.extraction?.authorityLabel ?? authorityLabel(row)
    const key = row.extraction ? row.extraction.authorityKey ?? row.id : label.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ")
    const group = groups.get(key)
    if (group) group.citations.push(row)
    else groups.set(key, { label, citations: [row] })
  }

  const listed = [...groups].filter(([, group]) => group.citations.some(row => row.needsSource !== false || row.source || row.sourceUrl || row.assignedSource))
  return listed.length ? <ul {...surfaceMotionGroup} className="cite-source-list" aria-label={t("Sources and citations", "法源与文书引用")}>
    {listed.map(([key, group], index) => <SourceCard key={key} motionIndex={index} group={group} marks={marks} materials={materials} canEdit={canEdit}
      targeted={group.citations.some(row => row.id === targetCitationId)}
      onRead={onRead} onOpen={onOpen} onEdit={onEdit} onBind={onBind} />)}
  </ul> : <p className="text-muted-foreground">{t("No sources have been registered for this view.", "当前范围暂无已登记的法源。")}</p>
}
