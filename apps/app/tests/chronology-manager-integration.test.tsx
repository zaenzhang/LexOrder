import "./fixtures/browser-dom"
import { afterEach, expect, spyOn, test } from "bun:test"
import { ChronologyViewSchema, type ChronologyExportReceipt, type ChronologyView } from "@legalwork/types/lexorder-chronology"
import { ChronologyManagerEventsInputSchema, ChronologyManagerRegisterMaterialsSchema, ChronologyManagerScopeSchema, ChronologyManagerSnapshotSchema,
  ChronologyManagerTopicPutSchema, type ChronologyManagerEventsPage, type ChronologyManagerSnapshot, type ChronologyViewDraft } from "@legalwork/types/lexorder-chronology-manager"

const { act } = await import("react")
const { createRoot } = await import("react-dom/client")
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query")
const { BrowserRouter, MemoryRouter, useLocation, useNavigate } = await import("react-router-dom")
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server")
const { CaseToolsPage } = await import("../src/lexorder/case-tools-page")
const { CaseToolsController } = await import("../src/lexorder/case-tools-controller")
const { caseToolWorkspaceFromPath } = await import("../src/react-app/shell/workspace-routes")
const { useCaseTools } = await import("../src/lexorder/case-tools")
const { ChronologyManager } = await import("../src/lexorder/chronology/chronology-manager")
const { ChronologyPanel } = await import("../src/lexorder/chronology/chronology-panel")
const { chronologyQueryKey } = await import("../src/lexorder/chronology/chronology-client")
const { chronologyManagerKey } = await import("../src/lexorder/chronology/chronology-manager-client")
const { currentLocale, setLocale } = await import("../src/i18n")

const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
  useCaseTools.setState({ request: null, active: null, file: null, entries: [] })
})
const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic", hostToken: "synthetic-host" })
const scope = { client, workspaceId: "case-a" }
const workspace = { id: "case-a", name: "Synthetic case", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "Synthetic case" } satisfies import("../src/react-app/shell/route-workspaces").RouteWorkspace
const topicId = "00000000-0000-4000-8000-000000000021", exportId = "00000000-0000-4000-8000-000000000022"
const eventA = "a".repeat(64), eventB = "b".repeat(64), sourceHash = "c".repeat(64), sourcePath = "materials/synthetic.txt"
const newMaterialPath = "materials/new-synthetic.txt", newMaterialName = "new-synthetic.txt", newMaterialHash = "e".repeat(64)
const eventText = "Synthetic receipt event", otherEventText = "Synthetic correspondence event"
const pause = () => new Promise(resolve => setTimeout(resolve, 15))
async function waitFor(check: () => boolean, message: string) {
  const deadline = Date.now() + 3000
  while (!check()) {
    if (Date.now() >= deadline) throw new Error(message + "\n" + document.body.textContent)
    await act(async () => { await pause() })
  }
}
function required<ElementType extends Element>(selector: string, parent: ParentNode = document): ElementType {
  const element = parent.querySelector<ElementType>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
function button(text: string, parent: ParentNode = document) {
  const element = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(candidate => candidate.textContent?.trim() === text)
  if (!element) throw new Error(`Missing action: ${text}`)
  return element
}
async function click(element: HTMLElement) {
  await act(async () => { element.focus(); element.click(); await pause() })
  await act(async () => { await pause() })
}
async function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set
  if (!setter) throw new Error("Missing native input setter")
  await act(async () => { element.focus(); setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); await pause() })
}
async function select(element: HTMLSelectElement, value: string) {
  await act(async () => { element.value = value; element.dispatchEvent(new Event("change", { bubbles: true })); await pause() })
}
function chronology(): ChronologyView {
  return { record: { version: 1, revision: 7, status: "draft", updatedAt: "2026-12-09T08:00:00Z", documents: [],
    events: [{ id: eventA, event: eventText, date: { precision: "month", text: "2026-10", start: "2026-10", end: null },
      source: { path: sourcePath, sha256: sourceHash, page: null, section: 1, sectionLabel: "", paragraph: 1, start: 0, end: eventText.length, quote: eventText, extraction: "native", complete: true },
      decision: "included", note: "", extractedAt: "2026-12-09T08:00:00Z", reviewedAt: null, generatedByAi: false },
    { id: eventB, event: otherEventText, date: { precision: "year", text: "2026", start: "2026", end: null },
      source: { path: sourcePath, sha256: sourceHash, page: null, section: 2, sectionLabel: "", paragraph: 2, start: 0, end: otherEventText.length, quote: otherEventText, extraction: "native", complete: true },
      decision: "pending", note: "", extractedAt: "2026-12-09T08:00:00Z", reviewedAt: null, generatedByAi: false }] },
    sources: [{ path: sourcePath, currentSha256: sourceHash }], exports: [] }
}
function snapshot(): ChronologyManagerSnapshot {
  return ChronologyManagerSnapshotSchema.parse({ caseId: "case-a", revision: 3, recordRevision: 7,
    primary: { caseId: "case-a", revision: 7, primaryChronologyId: "case-a", archivedChronologyIds: [], unresolvedCounts: {}, timelines: [{ chronologyId: "case-a", title: "Whole synthetic case", revision: 7, updatedAt: "2026-12-09T08:00:00Z",
      allCounts: { total: 2, rejected: 0, dated: 2, undated: 0, pending: 1, needsReview: 1, confirmed: 1, disputed: 0, key: 0, materialCount: 1, materialVersionCount: 1 } }] },
    views: { caseId: "case-a", chronologyId: "case-a", revision: 3, outsideCount: 1, views: [{ viewId: topicId, viewRevision: 2, name: "Synthetic payment topic", focus: "Synthetic receipts", mode: "manual", rules: [], match: "all", includeEventIds: [eventA], excludeEventIds: [], deleted: false, counts: { total: 1, needsReview: 0, key: 0 } }] },
    materials: [{ name: "Synthetic material", path: sourcePath, currentSha256: sourceHash, material: { materialId: sourcePath, versionId: sourceHash, sha256: sourceHash }, inclusion: "included", readState: "read", generation: 1, eventCount: 2, coverage: [] }],
    unavailableMaterials: [], reviews: [], spreads: { "case-a": { times: [Date.parse("2026-10-01"), Date.parse("2026-01-01")], undated: 0 } }, drafts: 1, capabilities: { focusPick: false } })
}
type Observed = { method: string; path: string; body: unknown }
function fixture() {
  const state: { manager: ChronologyManagerSnapshot; view: ChronologyView; observed: Observed[]; unexpected: string[]; failScope: boolean; failTopic: boolean; failRegister: boolean;
    delayedSelection?: (request: Request) => Promise<Response>; delayedManager?: (request: Request) => Promise<Response> } = { manager: snapshot(), view: ChronologyViewSchema.parse(chronology()), observed: [], unexpected: [], failScope: false, failTopic: false, failRegister: false }
  const page = (ids: string[], nextCursor: string | null = null): ChronologyManagerEventsPage => ({ items: ids.map(id => ({ eventId: id,
    title: id === eventA ? eventText : otherEventText, dateDisplay: id === eventA ? "2026-10" : "2026", type: id === eventA ? "payment" : "correspondence", reviewState: id === eventA ? "confirmed" : "needs_review", isKey: false })),
    total: 2, nextCursor, eventIds: ids, managerRevision: state.manager.revision, recordRevision: state.view.record.revision })
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url), path = url.pathname
    const body: unknown = request.method === "GET" ? undefined : JSON.parse(await request.text())
    state.observed.push({ method: request.method, path, body })
    if (path === "/lexorder/workspaces/case-a/chronology/manager" && request.method === "GET") return state.delayedManager ? state.delayedManager(request) : Response.json(state.manager)
    if (path === "/lexorder/workspaces/case-a/chronology" && request.method === "GET") return Response.json(state.view)
    if (path.endsWith("/ocr/settings") && request.method === "GET") return Response.json({ engines: [] })
    if (path === "/lexorder/workspaces/case-a/jurisdiction-profile") return Response.json({ jurisdiction: "cn-mainland", source: "matter", timeZone: "Asia/Shanghai", practice: {}, hidden: {} })
    if (path === "/workspace/case-a/files/list" && request.method === "GET") {
      const directory = url.searchParams.get("path")
      if (directory === "") return Response.json({ path: "", entries: [{ kind: "dir", name: "materials", path: "materials" }], truncated: false })
      if (directory === "materials") return Response.json({ path: directory, entries: [{ kind: "file", name: newMaterialName, path: newMaterialPath }], truncated: false })
    }
    if (path === "/lexorder/workspaces/case-a/chronology/manager/materials" && request.method === "POST") {
      const write = ChronologyManagerRegisterMaterialsSchema.parse(body)
      if (state.failRegister) return Response.json({ code: "chronology_manager_revision", message: "Synthetic material registration conflict; choose again" }, { status: 409 })
      expect(write.paths).toEqual([newMaterialPath])
      state.manager = { ...state.manager, revision: state.manager.revision + 1, materials: [...state.manager.materials, {
        path: newMaterialPath, name: newMaterialName, currentSha256: newMaterialHash, material: { materialId: newMaterialPath, versionId: newMaterialHash, sha256: newMaterialHash },
        inclusion: "not_yet", readState: "unread", generation: 1, eventCount: 0, coverage: [],
      }] }
      return Response.json(state.manager)
    }
    if (path === "/lexorder/workspaces/case-a/chronology/manager/events" && request.method === "POST") {
      const read = ChronologyManagerEventsInputSchema.parse(body)
      if (read.allIds) {
        if (state.delayedSelection) return state.delayedSelection(request)
        return Response.json({ ...page(read.viewId ? state.manager.views.views.find(view => view.viewId === read.viewId)?.includeEventIds ?? [] : [eventA, eventB]), total: read.viewId ? 1 : 2 })
      }
      // These are synthetic service-owned result pages, not a second implementation of topic matching.
      if (read.draft) return Response.json({ ...page([eventA]), total: 1, nextCursor: null })
      return Response.json({ ...page(read.cursor ? [eventB] : [eventA], read.cursor ? null : "synthetic-page-2"), total: 2 })
    }
    if (/^\/lexorder\/workspaces\/case-a\/chronology\/manager\/topics\/[a-f0-9-]+$/u.test(path) && request.method === "PUT") {
      const write = ChronologyManagerTopicPutSchema.parse(body)
      if (state.failTopic) return Response.json({ code: "chronology_manager_revision", message: "Synthetic topic revision changed; draft retained" }, { status: 409 })
      const id = path.split("/").at(-1)
      if (!id) throw new Error("Missing topic identity")
      const previous = state.manager.views.views.find(view => view.viewId === id)
      state.manager = { ...state.manager, revision: state.manager.revision + 1, views: { ...state.manager.views, revision: state.manager.revision + 1,
        views: [...state.manager.views.views.filter(view => view.viewId !== id), { ...write.view, viewId: id, viewRevision: (previous?.viewRevision ?? 0) + 1, deleted: false,
          counts: { total: write.view.mode === "manual" ? write.view.includeEventIds.length : 1, needsReview: 0, key: 0 } }] } }
      return Response.json(state.manager)
    }
    if (path === "/lexorder/workspaces/case-a/chronology/manager/material-scope" && request.method === "POST") {
      const write = ChronologyManagerScopeSchema.parse(body)
      if (state.failScope) return Response.json({ code: "chronology_manager_revision", message: "Synthetic material scope changed; reason retained" }, { status: 409 })
      state.manager = { ...state.manager, revision: state.manager.revision + 1, materials: state.manager.materials.map(row => ({ ...row,
        inclusion: write.changes[0].included ? "included" : "excluded", reason: write.changes[0].reason })) }
      return Response.json(state.manager)
    }
    if (path === "/lexorder/workspaces/case-a/chronology/export" && request.method === "POST") {
      const receipt: ChronologyExportReceipt = { id: exportId, relativePath: "documents/synthetic-topic.docx", sha256: "d".repeat(64), revision: state.view.record.revision,
        createdAt: "2026-12-09T09:00:00Z", eventCount: 1, selection: "included", labelStatus: "not-applicable", contentId: null, warnings: [], format: "docx",
        eventIds: [eventA], sources: [{ path: sourcePath, sha256: sourceHash }], topicScope: { viewId: topicId, name: "Synthetic payment topic", viewRevision: 2, managerRevision: state.manager.revision } }
      return Response.json(receipt)
    }
    state.unexpected.push(request.method + " " + path)
    throw new Error("Unexpected request " + request.method + " " + path)
  })
  cleanups.push(() => { fetch.mockRestore(); expect(state.unexpected).toEqual([]) })
  return { state, page }
}
async function mount(kind: "route" | "manager" | "detail" = "manager") {
  const previous = currentLocale(); setLocale("en"); cleanups.push(() => setLocale(previous))
  if (kind === "route") {
    const previousUrl = window.location.href
    window.history.replaceState(null, "", "/workspace/case-a/tools/chronology")
    cleanups.push(() => window.history.replaceState(null, "", previousUrl))
  }
  const host = document.createElement("div"); document.body.append(host)
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  // HappyDOM has no layout. Let actual buttons participate in the existing focus-restoration contract.
  const rectangle = host.getBoundingClientRect(), rectangles = Object.assign([rectangle], { item: (index: number) => index === 0 ? rectangle : null })
  const rects = spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue(rectangles)
  cleanups.push(async () => { await act(async () => { root.unmount(); await pause() }); cache.clear(); host.remove(); rects.mockRestore() })
  function Scene() {
    const location = useLocation(), navigate = useNavigate(), tool = caseToolWorkspaceFromPath(location.pathname)
    return <><output data-route>{location.pathname + location.search}</output>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <CaseToolsController workspaces={[workspace]} baseUrl={client.baseUrl} token="synthetic" hostToken="synthetic-host" onCreateSession={async () => { throw new Error("Chronology must not create a replacement session") }} onAskSmsAssistant={() => {}} />
      <CaseToolsPage active={Boolean(tool)} client={client} workspaceId="case-a" projectId="case-a" /></>
  }
  const element = kind === "route" ? <Scene /> : kind === "manager" ? <ChronologyManager scope={scope} active onOpen={() => { throw new Error("Unexpected detail navigation") }} onOpenFile={() => { throw new Error("Unexpected source navigation") }} />
    : <ChronologyPanel {...scope} active viewId={topicId} onOpenFile={() => { throw new Error("Unexpected source navigation") }} />
  const provider = <QueryClientProvider client={cache}>{element}</QueryClientProvider>
  await act(async () => { root.render(kind === "route" ? <BrowserRouter>{provider}</BrowserRouter> : <MemoryRouter initialEntries={["/workspace/case-a/tools/chronology"]}>{provider}</MemoryRouter>); await pause() })
  await waitFor(() => Boolean(kind === "detail" ? host.querySelector('.lw-tauri-chronology') : host.querySelector('[data-page-view="chronology-manager"]')), "Chronology content did not load")
  return { host, cache }
}

test("the actual tool route opens the manager first, routes cards to exact details, and restores the same manager and focus", async () => {
  const { state } = fixture(), { host } = await mount("route")
  const manager = required('[data-page-view="chronology-manager"]', host), managerId = useCaseTools.getState().active?.id
  const search = required<HTMLInputElement>('input[aria-label="Search materials"]', manager)
  await input(search, "Synthetic")
  const all = button("Whole synthetic case", manager)
  await click(all)
  await waitFor(() => host.querySelector('[data-route]')?.textContent === "/workspace/case-a/tools/chronology?timeline=all", "Whole-case card did not open its dedicated detail route")
  expect(host.querySelector('[data-page-view="chronology-manager"]')).toBeNull()
  expect(useCaseTools.getState().active?.origin.returnAction?.id).toBe(managerId)
  await waitFor(() => Boolean(host.querySelector('.lw-tauri-chronology')), "Whole-case detail did not load")
  await click(button("Return to chronology manager", host))
  await waitFor(() => host.querySelector('[data-page-view="chronology-manager"]') === manager, "Return created a replacement manager")
  expect(useCaseTools.getState().active?.id).toBe(managerId)
  expect(required<HTMLInputElement>('input[aria-label="Search materials"]', host)).toBe(search)
  expect(search.value).toBe("Synthetic")
  await waitFor(() => document.activeElement === all, `Return did not restore the exact whole-case card focus (expected ${all.id}; target connected ${all.isConnected}; origin trigger ${useCaseTools.getState().entries.find(entry => entry.scope.chronologyViewId === "all")?.origin.triggerId})`)
  await click(button("Synthetic payment topic", manager))
  await waitFor(() => host.querySelector('[data-route]')?.textContent === `/workspace/case-a/tools/chronology?timeline=${topicId}`, "Topic card lost its view ID")
  await waitFor(() => Boolean(host.querySelector('.lw-tauri-chronology')) && !button("Export included Word", host).disabled, "Topic membership did not become ready")
  expect(button(eventText, host)).toBeDefined()
  expect([...host.querySelectorAll("button")].some(item => item.textContent?.trim() === otherEventText)).toBe(false)
  await click(button("Export included Word", host))
  expect(state.observed.filter(item => item.path.endsWith("/chronology/export")).map(item => item.body)).toEqual([{ revision: 7, selection: "included", format: "docx", includeOriginals: false, locale: "en", viewId: topicId, managerRevision: 3, viewRevision: 2 }])
  expect(state.observed.filter(item => item.method !== "GET" && !item.path.endsWith("/manager/events"))).toHaveLength(1)
  await click(button("Return to chronology manager", host))
  await waitFor(() => host.querySelector('[data-page-view="chronology-manager"]') === manager, "Topic return lost the manager")
  expect(useCaseTools.getState().active?.id).toBe(managerId)
  expect(useCaseTools.getState().entries).toHaveLength(3)
})

test("browser back from a chronology detail restores the manager card despite sharing the same pathname", async () => {
  fixture()
  const { host } = await mount("route")
  const manager = required('[data-page-view="chronology-manager"]', host), all = button("Whole synthetic case", manager)
  const managerId = useCaseTools.getState().active?.id
  await click(all)
  await waitFor(() => Boolean(host.querySelector('.lw-tauri-chronology')), "Whole-case detail did not open")
  await click(button("Browser back", host))
  await waitFor(() => host.querySelector('[data-page-view="chronology-manager"]') === manager, "Browser back lost the manager")
  await act(async () => { await pause() })
  expect(useCaseTools.getState().active?.id).toBe(managerId)
  expect(document.activeElement === all).toBe(true)
})

test("returning to a rules topic card keeps the same focused button after a delayed manager refresh settles", async () => {
  const { state, page } = fixture()
  state.manager.views.views[0] = { ...state.manager.views.views[0], mode: "rules", rules: [{ field: "keyword", op: "contains", value: "receipt" }], includeEventIds: [] }
  // The actual server owns rule membership. This fixture supplies its saved topic's one member.
  state.delayedSelection = async () => Response.json({ ...page([eventA]), total: 1 })
  const { host, cache } = await mount("route")
  const manager = required('[data-page-view="chronology-manager"]', host), managerId = useCaseTools.getState().active?.id
  const search = required<HTMLInputElement>('input[aria-label="Search materials"]', manager)
  await input(search, "Synthetic")
  const topicButton = button("Synthetic payment topic", manager)
  await click(topicButton)
  await waitFor(() => Boolean(host.querySelector('.lw-tauri-chronology')) && !button("Export included Word", host).disabled
    && cache.isFetching({ queryKey: chronologyManagerKey(scope), exact: true }) === 0, "Rules topic detail did not finish loading")
  let release: ((response: Response) => void) | undefined
  const refreshRequests: Request[] = []
  state.delayedManager = request => new Promise((resolve, reject) => {
    refreshRequests.push(request)
    const abort = () => reject(new DOMException("Synthetic manager refresh aborted", "AbortError"))
    request.signal.addEventListener("abort", abort, { once: true })
    release = response => { request.signal.removeEventListener("abort", abort); resolve(response) }
  })
  await click(button("Return to chronology manager", host))
  await waitFor(() => refreshRequests.length > 0 && document.activeElement === topicButton, "Return did not focus the original topic card while refresh was pending")
  expect(host.querySelector('[data-page-view="chronology-manager"]')).toBe(manager)
  expect(button("Synthetic payment topic", host)).toBe(topicButton)
  expect(cache.isFetching({ queryKey: chronologyManagerKey(scope), exact: true })).toBe(1)
  // Hold a real pending response for the reported latency; assertions below depend on completion, not elapsed time.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 150)) })
  expect(document.activeElement).toBe(topicButton)
  const refreshed = structuredClone(state.manager)
  refreshed.revision++
  refreshed.views.revision++
  refreshed.views.views[0].counts = { ...refreshed.views.views[0].counts, key: 1 }
  refreshed.drafts++
  state.manager = refreshed
  await act(async () => { release?.(Response.json(refreshed)); await pause() })
  await waitFor(() => cache.isFetching({ queryKey: chronologyManagerKey(scope), exact: true }) === 0
    && cache.getQueryData<ChronologyManagerSnapshot>(chronologyManagerKey(scope))?.revision === refreshed.revision, "Delayed manager refresh did not settle")
  await act(async () => {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  })
  expect(refreshRequests).toHaveLength(1)
  expect(host.querySelector('[data-page-view="chronology-manager"]')).toBe(manager)
  expect(button("Synthetic payment topic", host)).toBe(topicButton)
  expect(document.activeElement).toBe(topicButton)
  expect(required<HTMLInputElement>('input[aria-label="Search materials"]', host)).toBe(search)
  expect(search.value).toBe("Synthetic")
  expect(useCaseTools.getState().active?.id).toBe(managerId)
})

test("connected rules creation sends the exact preview and CAS draft, and reopening reads the saved topic", async () => {
  const { state } = fixture(), { host } = await mount()
  await click(button("New topic", host))
  const dialog = required<HTMLElement>('[data-testid="topic-dialog"]')
  await input(required<HTMLInputElement>('input[placeholder="e.g. Payment dispute"]', dialog), " Synthetic rule topic ")
  await input(required<HTMLTextAreaElement>('textarea', dialog), " Synthetic receipt focus ")
  await select(required<HTMLSelectElement>('select[aria-label="Condition 1"]', dialog), "keyword")
  await input(required<HTMLInputElement>('input[aria-label="Keyword"]', dialog), " receipt ")
  const expected: ChronologyViewDraft = { name: "Synthetic rule topic", focus: "Synthetic receipt focus", mode: "rules", rules: [{ field: "keyword", op: "contains", value: "receipt" }], match: "all", includeEventIds: [], excludeEventIds: [] }
  await waitFor(() => state.observed.some(item => item.path.endsWith("/manager/events") && JSON.stringify(item.body) === JSON.stringify({ draft: expected, limit: 20 })), "Rules preview did not use the exact trimmed draft")
  expect(button("Pick by focusNot enabled", dialog).disabled).toBe(true)
  await click(button("Create", dialog))
  await waitFor(() => !document.querySelector('[data-testid="topic-dialog"]'), "Saved topic editor did not close")
  const put = state.observed.filter(item => item.method === "PUT")
  expect(put).toHaveLength(1)
  expect(put[0]?.body).toEqual({ managerRevision: 3, expectedViewRevision: 0, view: expected })
  const savedId = put[0]?.path.split("/").at(-1)
  expect(state.manager.views.views.find(view => view.viewId === savedId)?.name).toBe(expected.name)
  const card = [...host.querySelectorAll<HTMLElement>('[data-card="topic"]')].find(item => item.textContent?.includes(expected.name))
  if (!card) throw new Error("Saved rules topic card missing")
  await click(button("Edit", card))
  expect(required<HTMLInputElement>('[data-testid="topic-dialog"] input[placeholder="e.g. Payment dispute"]').value).toBe(expected.name)
  expect(required<HTMLInputElement>('[data-testid="topic-dialog"] input[aria-label="Keyword"]').value).toBe("receipt")
})

test("connected manual creation uses real paginated event requests and persists exact selected source event IDs", async () => {
  const { state } = fixture(), { host } = await mount()
  await click(button("New topic", host))
  const dialog = required<HTMLElement>('[data-testid="topic-dialog"]')
  await input(required<HTMLInputElement>('input[placeholder="e.g. Payment dispute"]', dialog), "Synthetic manual topic")
  await click(button("Pick by hand", dialog))
  await waitFor(() => Boolean(dialog.querySelector('[data-testid="topic-pick-list"] input[type="checkbox"]')), "Manual first page did not load")
  await click(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]', dialog))
  expect(required('[data-testid="topic-selected-count"]', dialog).textContent).toBe("1 picked")
  await click(required<HTMLButtonElement>('button[aria-label="Next page"]', dialog))
  await waitFor(() => dialog.querySelector('[data-testid="topic-pick-list"]')?.textContent?.includes(otherEventText) === true, "Second manual page did not load")
  await click(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]', dialog))
  expect(required('[data-testid="topic-selected-count"]', dialog).textContent).toBe("2 picked")
  await click(button("Create", dialog))
  const put = state.observed.filter(item => item.method === "PUT")
  expect(put).toHaveLength(1)
  expect(put[0]?.body).toEqual({ managerRevision: 3, expectedViewRevision: 0, view: { name: "Synthetic manual topic", focus: "", mode: "manual", rules: [], match: "all", includeEventIds: [eventA, eventB], excludeEventIds: [] } })
  expect(state.observed.filter(item => item.path.endsWith("/manager/events")).map(item => item.body)).toContainEqual({ outside: false, query: "", cursor: "synthetic-page-2", limit: 20 })
})

test("a material-scope rejection preserves the reason and exact pinned material until an explicit retry succeeds", async () => {
  const { state } = fixture(); state.failScope = true
  const { host } = await mount()
  await click(button("Leave out", host))
  const reason = required<HTMLTextAreaElement>('[data-manager-dialog] textarea')
  await input(reason, "Synthetic material no longer in scope")
  await click(button("Leave out", required('[data-manager-dialog]')))
  await waitFor(() => document.body.textContent?.includes("Synthetic material scope changed; reason retained") === true, "Scope error was lost")
  expect(reason.value).toBe("Synthetic material no longer in scope")
  const expected = { managerRevision: 3, recordRevision: 7, changes: [{ material: { materialId: sourcePath, versionId: sourceHash, sha256: sourceHash }, included: false, reason: reason.value }] }
  expect(state.observed.filter(item => item.path.endsWith("/material-scope")).map(item => item.body)).toEqual([expected])
  expect(state.view.record.events.map(event => event.id)).toEqual([eventA, eventB])
  state.failScope = false
  await click(button("Leave out", required('[data-manager-dialog]')))
  await waitFor(() => !document.querySelector('[data-manager-dialog]'), "Confirmed scope change did not close its reason dialog")
  expect(state.observed.filter(item => item.path.endsWith("/material-scope")).map(item => item.body)).toEqual([expected, expected])
  expect(required('[data-card="primary"] [data-testid="card-total"]', host).textContent).toContain("2")
  expect(state.observed.some(item => /\/chronology\/(?:events|structure)/u.test(item.path))).toBe(false)
})

test("a topic CAS rejection keeps the real editor and all unsaved conditions without an automatic second write", async () => {
  const { state } = fixture(); state.failTopic = true
  const { host } = await mount()
  await click(button("New topic", host))
  const name = required<HTMLInputElement>('[data-testid="topic-dialog"] input[placeholder="e.g. Payment dispute"]')
  await input(name, "Synthetic conflict draft")
  await click(button("Create", required('[data-testid="topic-dialog"]')))
  await waitFor(() => document.body.textContent?.includes("Synthetic topic revision changed; draft retained") === true, "Topic CAS error was lost")
  expect(required<HTMLInputElement>('[data-testid="topic-dialog"] input[placeholder="e.g. Payment dispute"]')).toBe(name)
  expect(name.value).toBe("Synthetic conflict draft")
  expect(state.observed.filter(item => item.method === "PUT")).toHaveLength(1)
  expect(state.manager.views.views).toHaveLength(1)
})

async function openMaterialPicker(host: ParentNode) {
  await click(button("Choose matter materials", host))
  const dialog = required<HTMLElement>('[role="dialog"]')
  await waitFor(() => [...dialog.querySelectorAll("button")].some(item => item.textContent?.trim() === "materials"), "The case root directory did not load")
  await click(button("materials", dialog))
  await waitFor(() => [...dialog.querySelectorAll("label")].some(item => item.textContent?.includes(newMaterialName)), "The case materials directory did not load")
  const label = [...dialog.querySelectorAll("label")].find(item => item.textContent?.includes(newMaterialName))
  if (!label) throw new Error("Missing synthetic case material checkbox")
  return { dialog, checkbox: required<HTMLInputElement>('input[type="checkbox"]', label) }
}

test("registering chosen case materials adds an unread manager row without extracting or changing existing facts", async () => {
  const { state } = fixture(), { host } = await mount()
  const originalEvents = structuredClone(state.view.record.events)
  const { dialog, checkbox } = await openMaterialPicker(host)
  await click(checkbox)
  expect(checkbox.checked).toBe(true)
  await click(button("Use selected materials (1)", dialog))
  await waitFor(() => Boolean(host.querySelector(`tr[data-material="${newMaterialPath}"]`)), "Registered material did not appear in the manager's unread group")
  expect(required(`tr[data-material="${newMaterialPath}"]`, host).textContent).toContain("New, not read")
  expect(button("To handle 1", host).getAttribute("aria-pressed")).toBe("true")
  expect(state.observed.filter(item => item.path.endsWith("/manager/materials")).map(item => item.body)).toEqual([
    { managerRevision: 3, recordRevision: 7, paths: [newMaterialPath], reason: "Selected from this matter's files" },
  ])
  expect(state.observed.filter(item => item.path.endsWith("/extract"))).toEqual([])
  expect(state.view.record.events).toEqual(originalEvents)
})

test("a failed material registration makes no automatic retry and reopening the real picker retains the selected paths", async () => {
  const { state } = fixture(); state.failRegister = true
  const { host } = await mount()
  const first = await openMaterialPicker(host)
  await click(first.checkbox)
  expect(first.checkbox.checked).toBe(true)
  await click(button("Use selected materials (1)", first.dialog))
  await waitFor(() => document.body.textContent?.includes("Synthetic material registration conflict; choose again") === true, "Material registration error was lost")
  expect(state.observed.filter(item => item.path.endsWith("/manager/materials"))).toHaveLength(1)
  expect(host.querySelector(`tr[data-material="${newMaterialPath}"]`)).toBeNull()
  const reopened = await openMaterialPicker(host)
  expect(reopened.checkbox.checked).toBe(true)
  expect(button("Use selected materials (1)", reopened.dialog)).toBeDefined()
  expect(state.observed.filter(item => item.path.endsWith("/manager/materials"))).toHaveLength(1)
  expect(state.observed.filter(item => item.path.endsWith("/extract"))).toEqual([])
})

test("topic detail writes remain disabled until both source-record and manager versions align, preserving the unsaved review note", async () => {
  const { state, page } = fixture(), { host, cache } = await mount("detail")
  await waitFor(() => !button("Export included Word", host).disabled, "Initial topic scope did not align")
  await click(button(eventText, host))
  const note = required<HTMLTextAreaElement>('textarea[aria-label="Reviewer note"]')
  await input(note, "Synthetic unsaved review note across a scope update")
  expect(document.body.textContent).toContain("Unsaved changes; save edits or choose a review action.")
  type PendingSelection = { request: Request; settled: boolean; respond(response: Response): void }
  const pending: PendingSelection[] = []
  const live = () => pending.filter(item => !item.settled && !item.request.signal.aborted)
  state.delayedSelection = request => new Promise((resolve, reject) => {
    const entry: PendingSelection = { request, settled: false, respond: response => { entry.settled = true; request.signal.removeEventListener("abort", abort); resolve(response) } }
    const abort = () => { entry.settled = true; reject(new DOMException("Synthetic read aborted", "AbortError")) }
    pending.push(entry)
    if (request.signal.aborted) abort(); else request.signal.addEventListener("abort", abort, { once: true })
  })
  state.view = { ...state.view, record: { ...state.view.record, revision: 8,
    events: state.view.record.events.map(event => event.id === eventA ? { ...event, note: "Synthetic saved note from another window" } : event) } }
  state.manager = { ...state.manager, revision: 4, recordRevision: 8 }
  await act(async () => {
    cache.setQueryData(chronologyQueryKey(scope), state.view)
    cache.setQueryData(chronologyManagerKey(scope), state.manager)
    await pause()
  })
  await waitFor(() => live().length === 1, "Version mismatch did not reread topic membership")
  expect(button("Export included Word", host).disabled).toBe(true)
  expect(button("Include and save").disabled).toBe(true)
  expect(note.disabled).toBe(true)
  expect(note.value).toBe("Synthetic unsaved review note across a scope update")
  await act(async () => { live()[0]?.respond(Response.json({ ...page([eventA]), total: 1, managerRevision: 4, recordRevision: 7 })); await pause() })
  await waitFor(() => live().length === 1, "A mismatched record version was accepted without a new membership read")
  expect(button("Include and save").disabled).toBe(true)
  expect(button("Export included Word", host).disabled).toBe(true)
  await act(async () => { live()[0]?.respond(Response.json({ ...page([eventA]), total: 1, managerRevision: 4, recordRevision: 8 })); await pause() })
  await waitFor(() => !button("Export included Word", host).disabled, "Matching dual versions did not release the write gate")
  expect(required<HTMLTextAreaElement>('textarea[aria-label="Reviewer note"]')).toBe(note)
  expect(note.value).toBe("Synthetic unsaved review note across a scope update")
  expect(document.body.textContent).toContain("This event changed elsewhere. Your input is retained")
  expect(state.observed.filter(item => item.path.endsWith("/chronology/export") || /\/chronology\/events\//u.test(item.path))).toEqual([])
})
