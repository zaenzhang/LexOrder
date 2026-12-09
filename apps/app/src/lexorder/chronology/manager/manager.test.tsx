import "../../../../tests/fixtures/browser-dom"
import { afterEach, expect, test } from "bun:test"
import type { ChronologyManagerPageProps, ManagerMaterial, ReviewItem } from "./manager-view"
import type { ChronologyViewDraft, ChronologyViewListItem } from "./contracts"
import type { TopicPage, TopicPorts } from "./topic-dialog"

const { act, useState } = await import("react")
const { createRoot } = await import("react-dom/client")
const { ChronologyManagerPage } = await import("./manager-view")
const { TopicDialog } = await import("./topic-dialog")
const { ReasonDialog } = await import("./dialogs")
const { currentLocale, setLocale } = await import("@/i18n")
const { emptyDraft, sendableDraft, measureDraft, materialKey } = await import("./rules")
const cleanups: (() => void | Promise<void>)[] = []
const pause = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms))
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

async function render(element: React.ReactNode) {
  const locale = currentLocale(); setLocale("en"); cleanups.push(() => setLocale(locale))
  const host = document.createElement("div"); document.body.append(host)
  const root = createRoot(host)
  cleanups.push(async () => { await act(async () => { root.unmount(); await pause() }); host.remove() })
  await act(async () => { root.render(element); await pause() })
  await act(async () => { await pause() })
  return host
}
function button(text: string, scope: ParentNode = document) {
  const value = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text)
  if (!value) throw new Error(`Missing action: ${text}`)
  return value
}
async function click(element: HTMLElement) { await act(async () => { element.click(); await pause() }) }
async function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set
  if (!setter) throw new Error("Missing native input setter")
  await act(async () => { setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); await pause() })
}
function required<ElementType extends Element>(selector: string, scope: ParentNode = document): ElementType {
  const element = scope.querySelector<ElementType>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
const eventA = "a".repeat(64), eventB = "b".repeat(64), eventC = "c".repeat(64)
const material: ManagerMaterial = { material: { materialId: "synthetic.txt", versionId: "d".repeat(64), sha256: "d".repeat(64) },
  path: "synthetic.txt", name: "Synthetic material", currentSha256: "d".repeat(64), generation: 1, eventCount: 2, inclusion: "included", readState: "read", coverage: [] }
const topic: ChronologyViewListItem = { ...emptyDraft(), rules: [{ field: "type", op: "in", values: ["payment"] }], name: "Synthetic payments", viewId: "00000000-0000-4000-8000-000000000020", viewRevision: 3, deleted: false, counts: { total: 2, needsReview: 1, key: 1 } }
const review: ReviewItem = { eventId: eventA, contentHash: "e".repeat(64), materialVersionId: material.material.versionId, flag: "possible_conflict",
  relatedEventIds: [eventB], comparisonDigest: "f".repeat(64), basis: "date_variation", sourcePinIds: [], title: "Synthetic payment", date: "2026-10", materialName: material.name,
  related: [{ eventId: eventB, title: "Synthetic receipt", date: "2026-11" }], sources: [{ name: material.name, paragraph: 2 }] }
function props(on: ChronologyManagerPageProps["on"]): ChronologyManagerPageProps {
  return { caseTitle: "Synthetic case", primary: { caseId: "case-a", revision: 1, primaryChronologyId: "case-a", archivedChronologyIds: [], unresolvedCounts: {},
    timelines: [{ chronologyId: "case-a", title: "Whole synthetic case", revision: 1, updatedAt: "2026-12-09T00:00:00Z",
      allCounts: { total: 6, rejected: 1, needsReview: 2, confirmed: 3, disputed: 0, pending: 2, key: 1, dated: 4, undated: 1, materialCount: 1, materialVersionCount: 1 } }] },
    views: { caseId: "case-a", chronologyId: "case-a", revision: 1, views: [topic], outsideCount: 3 }, materials: [material], reviews: [review], canAck: true, opened: {},
    spreads: { "case-a": { times: [Date.parse("2026-10-01"), Date.parse("2026-11-01")], undated: 1 } }, on }
}
const pageA: TopicPage = { items: [{ eventId: eventA, title: "Synthetic first event", dateDisplay: "2026-10", type: "payment", reviewState: "needs_review", isKey: false }], total: 2, nextCursor: "second-page" }
const pageB: TopicPage = { items: [{ eventId: eventB, title: "Synthetic second event", dateDisplay: "2026", type: "correspondence", reviewState: "confirmed", isKey: true }], total: 2, nextCursor: null }
function ports(overrides: Partial<TopicPorts> = {}): TopicPorts {
  return { caseId: "case-a", materials: [{ material: material.material, name: material.name }], views: [topic],
    preview: async () => pageA, page: async (_scope, _query, cursor) => cursor ? pageB : pageA,
    matchAll: async () => [eventA, eventB], focus: null, ...overrides }
}

test("the original manager opens whole-case/topic/review targets with their exact identity and real counts", async () => {
  const opened: unknown[] = []
  const host = await render(<ChronologyManagerPage {...props({ open: target => opened.push(target) })} />)
  expect(host.querySelectorAll('[data-card="primary"]')).toHaveLength(1)
  expect(host.querySelectorAll('[data-card="topic"]')).toHaveLength(1)
  expect(required('[data-card="primary"] [data-testid="card-total"]', host).textContent).toBe("5 events")
  expect(host.querySelectorAll('[data-testid="card-spark"]')).toHaveLength(1)
  await click(button("Synthetic payments", host))
  await click(required('[data-card="primary"] [data-testid="card-review"]', host))
  await click(button("2026-11 · Synthetic receipt", host))
  expect(opened).toEqual([{ chronologyId: "case-a", viewId: topic.viewId }, { chronologyId: "case-a", show: "review" }, { chronologyId: "case-a", eventId: eventB }])
  expect(host.querySelector('[data-testid="chronology-older"]')).toBeNull()
})

test("material inclusion and pair acknowledgement require reasons and preserve pinned source/content identities", async () => {
  const scopes: unknown[] = [], acknowledgements: unknown[] = [], originals: unknown[] = []
  await render(<ChronologyManagerPage {...props({ open: () => {}, openMaterial: row => originals.push(row), scope: async (...args) => { scopes.push(args); return true }, ack: async (...args) => { acknowledgements.push(args); return true } })} />)
  await click(button("Open", required('[data-testid="chronology-material-table"]')))
  expect(originals).toEqual([material])
  await click(button("Leave out"))
  const reason = required<HTMLTextAreaElement>('[role="dialog"] textarea')
  await input(reason, "Synthetic exclusion reason")
  expect(reason.value).toBe("Synthetic exclusion reason")
  await click(button("Leave out", required('[role="dialog"]')))
  expect(scopes).toEqual([[material, false, "Synthetic exclusion reason"]])
  await click(button("Checked"))
  await click(button("Checked", required('[role="dialog"]')))
  expect(acknowledgements).toEqual([[review, "Checked; both events stay as they are"]])
})

test("a failed original confirmation retains the entered reason and offers the same action again", async () => {
  const reasons: string[] = []
  await render(<ReasonDialog request={{ title: "Synthetic action", confirm: "Confirm synthetic", run: async reason => { reasons.push(reason); throw new Error("Synthetic revision conflict") } }} onClose={() => { throw new Error("Must stay open") }} />)
  const reason = required<HTMLTextAreaElement>('textarea')
  expect(button("Confirm synthetic").disabled).toBe(true)
  await input(reason, "Keep this synthetic reason")
  expect(button("Confirm synthetic").disabled).toBe(false)
  await click(button("Confirm synthetic"))
  expect(document.querySelector('[data-dialog-problem]')?.textContent).toBe("Synthetic revision conflict")
  expect(reason.value).toBe("Keep this synthetic reason")
  expect(reasons).toEqual(["Keep this synthetic reason"])
})

test("topic rules preview and save use the original sendable draft, with focus selection unavailable", async () => {
  const previews: ChronologyViewDraft[] = [], saved: ChronologyViewDraft[] = []
  let closed = 0
  const initial = { ...emptyDraft(), name: " Synthetic rules ", focus: " synthetic focus ", rules: [{ field: "keyword", op: "contains", value: " receipt " }, { field: "type", op: "in", values: [] }] } satisfies ChronologyViewDraft
  await render(<TopicDialog initial={initial} ports={ports({ preview: async draft => { previews.push(draft); return pageA } })} onSave={async draft => { saved.push(draft); return true }} onClose={() => { closed++ }} />)
  expect(button("Pick by focusNot enabled").disabled).toBe(true)
  expect(previews).toEqual([{ ...initial, name: "Synthetic rules", focus: "synthetic focus", rules: [{ field: "keyword", op: "contains", value: "receipt" }] }])
  await click(button("See which"))
  expect(document.querySelector('[data-testid="topic-preview-list"]')?.textContent).toContain("Synthetic first event")
  await click(button("Create"))
  expect(saved).toEqual(previews)
  expect(closed).toBe(1)
})

test("original manual selection retains picks across pages and saves the exact selected IDs", async () => {
  const saved: ChronologyViewDraft[] = [], requests: unknown[] = []
  const initial = { ...emptyDraft(), name: "Synthetic manual", mode: "manual" } satisfies ChronologyViewDraft
  const port = ports({ page: async (...args) => { requests.push(args.slice(0, 3)); return args[2] ? pageB : pageA } })
  await render(<TopicDialog initial={initial} ports={port} onSave={async draft => { saved.push(draft); return true }} onClose={() => {}} />)
  await click(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]'))
  expect(document.querySelector('[data-testid="topic-selected-count"]')?.textContent).toBe("1 picked")
  await click(required<HTMLButtonElement>('button[aria-label="Next page"]'))
  await click(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]'))
  await click(required<HTMLButtonElement>('button[aria-label="Previous page"]'))
  expect(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]').checked).toBe(true)
  expect(document.querySelector('[data-testid="topic-selected-count"]')?.textContent).toBe("2 picked")
  await click(button("Create"))
  expect(saved[0]?.includeEventIds).toEqual([eventA, eventB])
  expect(requests).toEqual([[{ kind: "all" }, "", undefined], [{ kind: "all" }, "", "second-page"], [{ kind: "all" }, "", undefined]])
})

test("closing the original topic editor aborts its pending preview and late replies cannot reopen it", async () => {
  let requestSignal: AbortSignal | undefined, reply: ((value: TopicPage) => void) | undefined
  const port = ports({ preview: (_draft, signal) => { requestSignal = signal; return new Promise(resolve => { reply = resolve }) } })
  function Scene() { const [open, setOpen] = useState(true); return open ? <TopicDialog ports={port} onSave={async () => true} onClose={() => setOpen(false)} /> : <p>Closed synthetic topic</p> }
  await render(<Scene />)
  await click(button("Cancel"))
  expect(requestSignal?.aborted).toBe(true)
  await act(async () => { reply?.(pageA); await pause() })
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(document.body.textContent).not.toContain("Synthetic first event")
})

test("exact Goose draft limits count UTF-8 bytes and combined includes/excludes", () => {
  expect(measureDraft({ ...emptyDraft(), includeEventIds: Array(500).fill(eventA), excludeEventIds: Array(501).fill(eventB) }).over).toBe(true)
  const draft = { ...emptyDraft(), focus: "合成".repeat(12000) }
  expect(measureDraft(draft).bytes).toBeGreaterThan(65536)
  expect(measureDraft(draft).over).toBe(true)
  expect(sendableDraft({ ...emptyDraft(), rules: [{ field: "date", op: "intersects", window: { from: "2026-10-01", to: "" } }] }).rules).toEqual([{ field: "date", op: "intersects", window: { from: "2026-10-01", to: "9999-12-31" } }])
  expect(materialKey(material.material)).not.toBe(materialKey({ ...material.material, versionId: "e".repeat(64) }))
})

test("hiding the retained topic closes its portal, preserves input, aborts reads and ignores the old reply", async () => {
  const signals: AbortSignal[] = []
  let reply: ((value: TopicPage) => void) | undefined, closeCalls = 0
  const port = ports({ preview: (_draft, signal) => { signals.push(signal); return signals.length === 1 ? new Promise(resolve => { reply = resolve }) : Promise.resolve(pageB) } })
  function Scene() {
    const [active, setActive] = useState(true)
    return <><button id="synthetic-route-switch" onClick={() => setActive(value => !value)}>Switch synthetic route</button>
      <button id="synthetic-route-focus">Current route focus</button>
      <TopicDialog active={active} initial={{ ...emptyDraft(), name: "Synthetic name" }} ports={port} onSave={async () => true} onClose={() => { closeCalls++ }} /></>
  }
  await render(<Scene />)
  await input(required<HTMLInputElement>('[data-testid="topic-dialog"] input[placeholder="e.g. Payment dispute"]'), "Synthetic unsaved name")
  await click(required('#synthetic-route-switch'))
  expect(signals[0]?.aborted).toBe(true)
  expect(required('[data-testid="topic-dialog"]').hasAttribute("data-open")).toBe(false)
  const focus = required<HTMLElement>('#synthetic-route-focus'); focus.focus()
  await act(async () => { focus.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); reply?.(pageA); await pause() })
  expect(closeCalls).toBe(0)
  expect(document.activeElement).toBe(focus)
  expect(signals).toHaveLength(1)
  await click(required('#synthetic-route-switch'))
  expect(required<HTMLInputElement>('[data-testid="topic-dialog"] input[placeholder="e.g. Payment dispute"]').value).toBe("Synthetic unsaved name")
  expect(signals).toHaveLength(2)
  await click(button("See which"))
  expect(required('[data-testid="topic-preview-list"]').textContent).toContain("Synthetic second event")
  expect(required('[data-testid="topic-preview-list"]').textContent).not.toContain("Synthetic first event")
})

test("a retained manager reason cannot write or handle Escape while its workspace is hidden", async () => {
  const writes: unknown[] = []
  function Scene() {
    const [active, setActive] = useState(true)
    return <><button id="synthetic-manager-route" onClick={() => setActive(value => !value)}>Switch synthetic manager</button>
      <ChronologyManagerPage active={active} {...props({ open: () => {}, scope: async (...args) => { writes.push(args); return true } })} /></>
  }
  await render(<Scene />)
  await click(button("Leave out"))
  await input(required<HTMLTextAreaElement>('textarea'), "Synthetic retained reason")
  await click(required('#synthetic-manager-route'))
  expect(required('[data-manager-dialog]').hasAttribute("data-open")).toBe(false)
  await click(button("Leave out", required('[data-manager-dialog]')))
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await pause() })
  expect(writes).toEqual([])
  await click(required('#synthetic-manager-route'))
  expect(required<HTMLTextAreaElement>('textarea').value).toBe("Synthetic retained reason")
  await click(button("Leave out", required('[data-manager-dialog]')))
  expect(writes).toEqual([[material, false, "Synthetic retained reason"]])
})

test("hiding manual selection cancels matching-all and never adds its late IDs to the retained draft", async () => {
  let allSignal: AbortSignal | undefined, reply: ((ids: readonly string[]) => void) | undefined
  const saved: ChronologyViewDraft[] = []
  const port = ports({ matchAll: (_scope, _query, signal) => { allSignal = signal; return new Promise(resolve => { reply = resolve }) } })
  function Scene() {
    const [active, setActive] = useState(true)
    return <><button id="synthetic-manual-route" onClick={() => setActive(value => !value)}>Switch synthetic manual</button>
      <TopicDialog active={active} initial={{ ...emptyDraft(), name: "Synthetic manual", mode: "manual" }} ports={port} onSave={async draft => { saved.push(draft); return true }} onClose={() => {}} /></>
  }
  await render(<Scene />)
  await click(required<HTMLInputElement>('[data-testid="topic-pick-list"] input[type="checkbox"]'))
  await click(button("Pick all 2 matching"))
  await click(required('#synthetic-manual-route'))
  expect(allSignal?.aborted).toBe(true)
  await act(async () => { reply?.([eventA, eventB, eventC]); await pause() })
  await click(required('#synthetic-manual-route'))
  expect(required('[data-testid="topic-selected-count"]').textContent).toBe("1 picked")
  await click(button("Create"))
  expect(saved[0]?.includeEventIds).toEqual([eventA])
})

test("switching the host locale updates fixed manager copy without translating case and source data", async () => {
  const host = await render(<ChronologyManagerPage {...props({ open: () => {} })} />)
  expect(host.textContent).toContain("Material inclusion")
  await act(async () => { setLocale("de"); await pause() })
  expect(host.textContent).toContain("Sachverhaltschronologie")
  expect(host.textContent).toContain("Materialauswahl")
  expect(host.textContent).toContain("Synthetic material")
  expect(host.textContent).toContain("Synthetic payments")
  expect(host.textContent).not.toContain("Material inclusion")
  await act(async () => { setLocale("zh"); await pause() })
  expect(host.textContent).toContain("材料纳入")
  expect(host.textContent).toContain("Synthetic material")
})
