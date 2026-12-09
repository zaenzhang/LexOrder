import "./fixtures/browser-dom"
import { afterEach, expect, spyOn, test } from "bun:test"
import type { DraftingCatalog, DocumentDraftResult } from "../src/lexorder/drafting/drafting-client"
import type { EvidenceView } from "@legalwork/types/lexorder-evidence"
import type { LexorderOfficeConvertResult } from "@legalwork/types/lexorder-office-convert"

const { act } = await import("react")
const { createRoot } = await import("react-dom/client")
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query")
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server")
const { currentLocale, setLocale, t } = await import("../src/i18n")
const { EvidenceFilePicker } = await import("../src/lexorder/evidence/evidence-file-picker")
const { EvidenceCatalogStyle } = await import("../src/lexorder/evidence/evidence-catalog-style")
const { OfficeConvertButton } = await import("../src/lexorder/evidence/office-convert")
const { DraftingPanel } = await import("../src/lexorder/drafting/template-picker")
const { RedactionWorkspaceContent } = await import("../src/lexorder/redaction/redaction-preview")
const redaction = await import("../src/lexorder/redaction/client")
const { EvidenceWorkspaceContent } = await import("../src/lexorder/evidence/evidence-panel")
const evidence = await import("../src/lexorder/evidence/evidence-client")
const claims = await import("../src/lexorder/evidence/claim-evidence-client")
const drafting = await import("../src/lexorder/drafting/drafting-client")
const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })
const client = createLegalworkServerClient({ baseUrl: "https://synthetic-leaves.invalid", hostToken: "synthetic-host" })
const workspaceId = "synthetic-case"
const pause = () => new Promise(resolve => setTimeout(resolve, 20))
async function mount(content: (active: boolean) => React.ReactNode) {
  const previous = currentLocale(); setLocale("zh"); cleanups.push(() => setLocale(previous))
  const host = document.createElement("div"); document.body.append(host)
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } })
  const render = async (active = true) => {
    await act(async () => { root.render(<QueryClientProvider client={cache}><div hidden={!active}>{content(active)}</div><button id="other-tool">Other tool</button></QueryClientProvider>); await pause() })
    await act(async () => { await pause() })
  }
  cleanups.push(async () => { await act(async () => { root.unmount(); await pause() }); cache.clear(); host.remove() })
  await render()
  return { host, cache, render }
}
function required<ElementType extends Element>(selector: string, scope: ParentNode = document): ElementType {
  const element = scope.querySelector<ElementType>(selector); if (!element) throw new Error("Missing " + selector); return element
}
function button(text: string, scope: ParentNode = document) {
  const element = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text)
  if (!element) throw new Error("Missing action: " + text); return element
}
async function click(element: HTMLElement) { await act(async () => { element.focus(); element.click(); await pause() }) }
async function fill(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype, "value")?.set
  if (!setter) throw new Error("Missing input setter")
  await act(async () => { setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); await pause() })
}
const catalog: DraftingCatalog = { resourceVersion: "synthetic-v1", templates: [{ id: "synthetic-template", version: "template-v1", title: "合成模板", description: "", fields: [
  { key: "facts", type: "multiline", label: "合成事实", description: "", required: true, example: "" },
] }], styles: [{ id: "court-common", version: "style-v1", name: "合成样式" }] }
const result: DocumentDraftResult = { relativePath: "documents/synthetic.docx", sha256: "a".repeat(64), contentId: null, labelStatus: "not-applicable", message: "文书已生成", warnings: [],
  fonts: { source: "unverified", title: "Synthetic", body: "Synthetic", heading1: "Synthetic", heading2: "Synthetic", letterhead: "Synthetic", signature: "Synthetic", pageNumber: "Synthetic", unverified: [] } }
async function chooseTemplate(host: HTMLElement) {
  await click(required<HTMLButtonElement>('[role="combobox"]', host))
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "合成模板")
  if (!option) throw new Error("Missing actual template option")
  await act(async () => { option.focus(); option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await pause() })
}

test("the retained evidence picker closes while inactive, keeps its selection and starts no hidden directory read", async () => {
  const listing = spyOn(client, "listWorkspaceDirectory").mockResolvedValue({ path: "", entries: [{ kind: "file", name: "synthetic.pdf", path: "synthetic.pdf" }], truncated: false })
  cleanups.push(() => listing.mockRestore())
  let closed = 0
  const local = await mount(active => <EvidenceFilePicker active={active} client={client} workspaceId={workspaceId} existingPaths={[]} onAdd={() => {}} close={() => { closed++ }} />)
  const checkbox = required<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')
  await click(checkbox); expect(checkbox.checked).toBe(true)
  await local.render(false)
  expect(required('[data-slot="dialog-content"]').hasAttribute("data-open")).toBe(false)
  const reads = listing.mock.calls.length, outside = required<HTMLElement>('#other-tool'); outside.focus()
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await local.cache.invalidateQueries(); await pause() })
  expect(document.activeElement).toBe(outside); expect(closed).toBe(0); expect(listing).toHaveBeenCalledTimes(reads)
  await local.render(true)
  expect(required<HTMLInputElement>('[role="dialog"] input[type="checkbox"]').checked).toBe(true)
})

test("hiding the catalog style picker closes its portal and cancels its own configuration read", async () => {
  let signal: AbortSignal | undefined
  const read = spyOn(drafting, "listDraftingTemplates").mockImplementation((_client, _workspace, requestSignal) => { signal = requestSignal; return new Promise(() => {}) })
  cleanups.push(() => read.mockRestore())
  const local = await mount(active => <EvidenceCatalogStyle active={active} client={client} workspaceId={workspaceId} path="catalog.docx" exportId="synthetic-export" disabled={false} onOpenFile={() => {}} />)
  await click(button(t("lexorder.evidence.style_output"), local.host))
  expect(read).toHaveBeenCalledTimes(1)
  await local.render(false)
  expect(required('[data-slot="dialog-content"]').hasAttribute("data-open")).toBe(false)
  expect(signal?.aborted).toBe(true)
})

test("the Office conversion dialog closes while inactive and preserves its search without calling a host", async () => {
  const listing = spyOn(client, "listWorkspaceDirectory").mockResolvedValue({ path: "", entries: [{ kind: "file", name: "synthetic.docx", path: "synthetic.docx" }], truncated: false })
  cleanups.push(() => listing.mockRestore())
  const local = await mount(active => <OfficeConvertButton active={active} client={client} workspaceId={workspaceId} convertOffice={async () => { throw new Error("Must not call a host") }} onOpenFile={() => {}} />)
  await click(button("Word/WPS 转 PDF", local.host))
  await fill(required<HTMLInputElement>('input[aria-label="搜索 Word 文档"]'), "synthetic")
  await local.render(false)
  expect(required('[data-slot="dialog-content"]').hasAttribute("data-open")).toBe(false)
  const reads = listing.mock.calls.length
  await act(async () => { await local.cache.invalidateQueries(); await pause() })
  expect(listing).toHaveBeenCalledTimes(reads)
  await local.render(true)
  expect(required<HTMLInputElement>('input[aria-label="搜索 Word 文档"]').value).toBe("synthetic")
})

test("a failed drafting catalog refresh retains the real form and draft, keeps generation disabled, and retries the same catalog", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog), generate = spyOn(drafting, "createDocumentDraft").mockResolvedValue(result)
  cleanups.push(() => { read.mockRestore(); generate.mockRestore() })
  const local = await mount(active => <DraftingPanel active={active} client={client} workspaceId={workspaceId} onOpenFile={() => {}} />)
  await chooseTemplate(local.host)
  const facts = required<HTMLTextAreaElement>('textarea', local.host)
  await fill(facts, "合成未保存事实")
  expect(button(t("lexorder.drafting.generate_open"), local.host).disabled).toBe(false)
  read.mockRejectedValue(new Error("Synthetic catalog unavailable"))
  await act(async () => { await local.cache.invalidateQueries({ queryKey: drafting.draftingCatalogKey(client, workspaceId), exact: true }); await pause() })
  expect(local.host.querySelector("textarea") === facts).toBe(true)
  expect(facts.value).toBe("合成未保存事实")
  expect(facts.closest("fieldset")?.disabled).toBe(true)
  expect(button(t("lexorder.drafting.generate_open"), local.host).disabled).toBe(true)
  expect(generate).not.toHaveBeenCalled()
  await act(async () => { required<HTMLFormElement>("form", local.host).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await pause() })
  expect(generate).not.toHaveBeenCalled()
  read.mockResolvedValue(catalog)
  await click(button(t("lexorder.drafting.retry"), local.host))
  expect(local.host.querySelector("textarea") === facts).toBe(true)
  expect(facts.value).toBe("合成未保存事实")
  expect(button(t("lexorder.drafting.generate_open"), local.host).disabled).toBe(false)
  read.mockResolvedValue({ ...catalog, resourceVersion: "synthetic-v2" })
  await act(async () => { await local.cache.invalidateQueries({ queryKey: drafting.draftingCatalogKey(client, workspaceId), exact: true }); await pause() })
  expect(local.host.querySelector("textarea")).toBeNull()
  expect(button(t("lexorder.drafting.generate_open"), local.host).disabled).toBe(true)
})

test("hiding a drafting workspace closes an already open template popup without changing its selection", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog)
  cleanups.push(() => read.mockRestore())
  const local = await mount(active => <DraftingPanel active={active} client={client} workspaceId={workspaceId} onOpenFile={() => {}} />)
  await chooseTemplate(local.host)
  await fill(required<HTMLTextAreaElement>("textarea", local.host), "合成菜单切换草稿")
  await click(required<HTMLButtonElement>('[role="combobox"]', local.host))
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(true)
  await local.render(false)
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false)
  await local.render(true)
  expect(required<HTMLTextAreaElement>("textarea", local.host).value).toBe("合成菜单切换草稿")
})

test("hiding redaction closes its open model-choice popup without starting recognition", async () => {
  const read = spyOn(redaction, "getRedactionOptions").mockResolvedValue({ warnings: [], nameModels: [], ocrEngines: [], batches: [] })
  const listing = spyOn(client, "listWorkspaceDirectory").mockResolvedValue({ path: "", entries: [{ kind: "file", name: "synthetic.txt", path: "synthetic.txt" }], truncated: false })
  const preview = spyOn(redaction, "previewRedaction")
  cleanups.push(() => { read.mockRestore(); listing.mockRestore(); preview.mockRestore() })
  const local = await mount(active => <RedactionWorkspaceContent active={active} client={client} workspaceId={workspaceId} onOpenFile={() => {}} />)
  const checkbox = required<HTMLInputElement>('input[type="checkbox"]', local.host), fileRow = checkbox.closest("li")
  await click(checkbox)
  expect(fileRow?.hasAttribute("data-surface-motion-item")).toBe(true)
  await click(required<HTMLButtonElement>('[role="combobox"]', local.host))
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(true)
  await local.render(false)
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false)
  await local.render(true)
  expect(required<HTMLInputElement>('input[type="checkbox"]', local.host) === checkbox).toBe(true)
  expect(checkbox.closest("li") === fileRow).toBe(true)
  expect(checkbox.checked).toBe(true)
  expect(preview).not.toHaveBeenCalled()
})

test("a generated draft preserves its receipt and editable output handoff with an exact persistent return trigger", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog), generate = spyOn(drafting, "createDocumentDraft").mockResolvedValue(result)
  cleanups.push(() => { read.mockRestore(); generate.mockRestore() })
  const opened: unknown[] = [], generated: DocumentDraftResult[] = []
  const local = await mount(active => <DraftingPanel active={active} client={client} workspaceId={workspaceId} onOpenFile={(...args) => { opened.push(args) }} onGenerated={value => generated.push(value)} />)
  await chooseTemplate(local.host)
  await fill(required<HTMLTextAreaElement>('textarea', local.host), "合成待生成事实")
  const submit = button(t("lexorder.drafting.generate_open"), local.host)
  await click(submit)
  expect(submit.id).not.toBe("")
  expect(opened).toEqual([[{ kind: "file", path: result.relativePath, name: "synthetic.docx" }, submit.id]])
  expect(generated).toEqual([result])
})

test("switching evidence tabs closes the catalog picker while retaining both its selection and unsaved catalog text", async () => {
  const view: EvidenceView = { list: { version: 1, revision: 1, updatedAt: "2026-12-09T08:00:00Z", pageNumberPosition: "center",
    items: [{ id: "synthetic-evidence", path: "original.pdf", name: "合成目录名称", source: "", purpose: "", group: "", isOriginal: null }] }, latestBundle: null, sources: [] }
  const read = spyOn(evidence, "getEvidence").mockResolvedValue(view), jobs = spyOn(evidence, "getLatestEvidenceExport").mockResolvedValue(null)
  const listing = spyOn(client, "listWorkspaceDirectory").mockResolvedValue({ path: "", entries: [{ kind: "file", path: "new.pdf", name: "new.pdf" }], truncated: false })
  const relations = spyOn(claims, "getClaimEvidence").mockResolvedValue({ table: { version: 1, status: "draft", revision: 0, updatedAt: "2026-12-09T08:00:00Z", claims: [], relations: [] }, evidence: view.list.items, evidenceRevision: 1 })
  cleanups.push(() => { read.mockRestore(); jobs.mockRestore(); listing.mockRestore(); relations.mockRestore() })
  const local = await mount(active => <EvidenceWorkspaceContent active={active} client={client} workspaceId={workspaceId} onOpenFile={() => {}} />)
  const name = [...local.host.querySelectorAll<HTMLInputElement>("input")].find(item => item.value === "合成目录名称")
  if (!name) throw new Error("Missing catalog field")
  const catalogRow = name.closest("li")
  expect(catalogRow?.hasAttribute("data-surface-motion-item")).toBe(true)
  await fill(name, "合成未保存目录名称")
  await click(button(t("lexorder.evidence.add_files"), local.host))
  await click(required<HTMLInputElement>('[role="dialog"] input[type="checkbox"]'))
  // The host can switch its own tabs while a retained picker is open; it must not leave the old portal active.
  await click(button("主张与证据", local.host))
  expect(required('[data-slot="dialog-content"]').hasAttribute("data-open")).toBe(false)
  expect(name.value).toBe("合成未保存目录名称")
  await click(button("证据目录", local.host))
  expect(required('[data-slot="dialog-content"]').hasAttribute("data-open")).toBe(true)
  expect(required<HTMLInputElement>('[role="dialog"] input[type="checkbox"]').checked).toBe(true)
  expect([...local.host.querySelectorAll<HTMLInputElement>("input")].find(item => item.value === name.value) === name).toBe(true)
  expect(name.closest("li") === catalogRow).toBe(true)
  await click(button(t("common.cancel"), required('[role="dialog"]')))
  const catalogTab = required<HTMLElement>('[role="tabpanel"]:not([hidden])', local.host)
  await click(required<HTMLButtonElement>('[role="combobox"]', catalogTab))
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(true)
  await local.render(false)
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false)
  await local.render(true)
  await click(button("主张与证据", local.host))
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false)
  await click(required<HTMLButtonElement>('[role="combobox"][aria-label="选择要挂接的证据"]', local.host))
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(true)
  await local.render(false)
  expect(Boolean(document.querySelector('[data-slot="select-content"][data-open]'))).toBe(false)
})

test("opening a restyled catalog preserves the editable output handoff and returns to the persistent style entry", async () => {
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(catalog)
  const download = spyOn(client, "downloadWorkspaceFile").mockResolvedValue({ data: new TextEncoder().encode("synthetic catalog").buffer, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", updatedAt: null })
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json(result))
  cleanups.push(() => { read.mockRestore(); download.mockRestore(); fetch.mockRestore() })
  const opened: unknown[] = []
  const local = await mount(active => <EvidenceCatalogStyle active={active} client={client} workspaceId={workspaceId} path="catalog.docx" exportId="synthetic-export" disabled={false} onOpenFile={(...args) => { opened.push(args) }} />)
  const trigger = button(t("lexorder.evidence.style_output"), local.host)
  await click(trigger)
  await click(button(t("lexorder.evidence.style_output"), required('[role="dialog"]')))
  await click(button(t("lexorder.evidence.open_word"), required('[role="dialog"]')))
  expect(trigger.id).not.toBe("")
  expect(opened).toEqual([[{ kind: "file", path: result.relativePath, name: "synthetic.docx" }, trigger.id]])
})

test("an authorized Office conversion can finish while hidden and its result returns to the persistent conversion entry", async () => {
  const listing = spyOn(client, "listWorkspaceDirectory").mockResolvedValue({ path: "", entries: [{ kind: "file", path: "synthetic.docx", name: "synthetic.docx" }], truncated: false })
  cleanups.push(() => listing.mockRestore())
  let finish: (value: LexorderOfficeConvertResult) => void = () => { throw new Error("Missing synthetic conversion") }
  const conversion = new Promise<LexorderOfficeConvertResult>(resolve => { finish = resolve })
  const opened: unknown[] = []
  const local = await mount(active => <OfficeConvertButton active={active} client={client} workspaceId={workspaceId} convertOffice={() => conversion} onOpenFile={(...args) => { opened.push(args) }} />)
  const trigger = button("Word/WPS 转 PDF", local.host)
  await click(trigger)
  await click(button("synthetic.docx", required('[role="dialog"]')))
  await click(button("转换为 PDF", required('[role="dialog"]')))
  await local.render(false)
  await act(async () => { finish({ ok: true, status: "converted", sourcePath: "synthetic.docx", sourceSha256: "b".repeat(64), sourceChanged: false,
    pdfPath: "synthetic-converted.pdf", engine: "word", createdAt: "2026-12-09T08:00:00Z", message: "合成转换完成" }); await pause() })
  expect(opened).toEqual([])
  await local.render(true)
  await click(button("打开 PDF", required('[role="dialog"]')))
  expect(trigger.id).not.toBe("")
  expect(opened).toEqual([[{ kind: "file", path: "synthetic-converted.pdf", name: "synthetic-converted.pdf" }, trigger.id]])
})

test("drafting repeat-row motion preserves the row and input identities when editing, revisiting and removing a sibling", async () => {
  const repeatCatalog: DraftingCatalog = { ...catalog, templates: [{ ...catalog.templates[0], prefill: { parties: [{ name: "合成甲", aliases: [{ alias: "甲的合成别名" }] }, { name: "合成乙", aliases: [{ alias: "乙的合成别名" }] }] }, fields: [
    ...catalog.templates[0].fields, { key: "parties", type: "list", label: "合成人员", description: "", required: false, example: null,
      fields: [{ key: "name", type: "text", label: "合成姓名", description: "", required: false, example: "" },
        { key: "aliases", type: "list", label: "合成别名", description: "", required: false, example: null,
          fields: [{ key: "alias", type: "text", label: "别名", description: "", required: false, example: "" }] }] },
  ] }] }
  const read = spyOn(drafting, "listDraftingTemplates").mockResolvedValue(repeatCatalog)
  cleanups.push(() => read.mockRestore())
  const local = await mount(active => <DraftingPanel active={active} client={client} workspaceId={workspaceId} onOpenFile={() => {}} />)
  await chooseTemplate(local.host)
  const rows = [...local.host.querySelectorAll<HTMLElement>('[data-surface-motion-item]')]
  expect(rows).toHaveLength(2)
  expect(rows.map(row => row.style.animationDelay)).toEqual(["0ms", "75ms"])
  const first = required<HTMLInputElement>("input", rows[0]), second = required<HTMLInputElement>("input", rows[1])
  await fill(first, "合成甲已编辑")
  await local.render(false); await local.render(true)
  expect(local.host.querySelectorAll('[data-surface-motion-item]')[0] === rows[0]).toBe(true)
  expect(required<HTMLInputElement>("input", rows[0]) === first).toBe(true)
  expect(first.value).toBe("合成甲已编辑")
  await click(required<HTMLButtonElement>(":scope > button", rows[0]))
  expect(local.host.querySelectorAll('[data-surface-motion-item]')[0] === rows[1]).toBe(true)
  expect(required<HTMLInputElement>("input", rows[1]) === second).toBe(true)
  expect(second.value).toBe("合成乙")
})
