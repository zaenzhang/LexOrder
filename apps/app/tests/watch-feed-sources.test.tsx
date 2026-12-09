import "./fixtures/browser-dom";
import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { CalendarItemSchema, type CalendarItem } from "@legalwork/types/calendar";
import { MatterFeedEventSchema } from "@legalwork/types/lexorder-watch";
import { ServiceRecordSchema } from "@legalwork/types/lexorder-service";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
// The native editor requires the full desktop WorkspaceProvider. Exercise its real
// HTTP handoff here; the desktop QA owns the editor itself and its geometry.
mock.module("../src/react-app/domains/calendar/deadline-dialog", () => ({ DeadlineDialog: (props: {
  item: CalendarItem | null; workspaceId: string; projectId: string; onClose(): void;
}) => <section data-native-calendar={props.item?.id} data-workspace={props.workspaceId} data-project={props.projectId}>
  <h2>{props.item?.title}</h2><button type="button" onClick={props.onClose}>Close original record</button>
</section> }));
const { MatterFeedPanel } = await import("../src/lexorder/watch/feed-panel");
const { scopedFeedSource, formatFeedTime } = await import("../src/lexorder/watch/feed-source");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { useCaseTools } = await import("../src/lexorder/case-tools");
const { currentLocale, setLocale } = await import("../src/i18n");
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); useCaseTools.setState({ request: null, active: null, file: null, entries: [] }); });
const settle = () => new Promise(resolve => setTimeout(resolve, 30));
const workspaceId = "synthetic-api-case", projectId = "synthetic-app-project";
const calendarId = "ae674bc1-6654-43c7-8cb1-c5a4ec20fcaa", candidateId = "a0c074de-1a44-4938-8ee1-2658904ec04a", smsId = "a".repeat(64);
const occurredAt = "2026-12-08T00:30:00Z";
function event(fields: Record<string, unknown>) {
  return MatterFeedEventSchema.parse({ id: "synthetic-event", workspaceId, kind: "sms", title: "Synthetic update", occurredAt,
    status: "draft", basis: [], sourceLinks: [], notes: [], ...fields });
}
const sms = event({ id: "sms-event", source: { kind: "sms", workspaceId, sourceId: smsId, candidates: [{ id: candidateId, kind: "hearing" }] },
  basis: ["SMSbasis: private-technical-trace " + smsId] });
const calendarEvent = event({ id: "calendar-event", kind: "calendar", title: "Synthetic calendar change", detail: "technical detail hidden by structured dates",
  source: { kind: "calendar", workspaceId, calendarItemId: calendarId, start: "2026-12-09T08:30:00+01:00", timeZone: "Europe/Berlin" } });
const service = event({ id: "service-event", kind: "service", title: "Synthetic delivery update", source: { kind: "service", workspaceId, recordId: "synthetic-service" } });

function button(text: string) {
  const found = [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === text);
  if (!found) throw new Error("Missing source button: " + text);
  return found;
}
async function click(text: string) { await act(async () => {
  const trigger = button(text), disclosure = trigger.closest("details");
  if (disclosure && !disclosure.open) disclosure.querySelector("summary")?.click();
  trigger.focus(); trigger.click(); await settle();
}); await act(async () => { await settle(); }); }

async function fixture(mode: "found" | "missing" | "foreign" | "late" = "found") {
  const locale = currentLocale(); setLocale("en"); cleanups.push(() => setLocale(locale));
  const item = CalendarItemSchema.parse({ id: calendarId, uid: "synthetic-uid", projectId: mode === "foreign" ? "another-case" : workspaceId,
    kind: "event", title: "Actual original calendar title", description: "Synthetic original", start: "2026-12-09T08:30:00+01:00", end: null, timeZone: "Europe/Berlin",
    status: "active", verified: false, assigneeUserId: null, taskIds: [], reminders: [], provenance: { kind: "manual", source: "Synthetic source", reason: "" },
    ical: "", revision: 3, createdAt: occurredAt, updatedAt: occurredAt, deletedAt: null });
  const legacy = event({ id: `calendar:${workspaceId}:${calendarId}:1`, kind: "calendar", title: "Legacy without locator", basis: ["原生日历修订 1"] });
  const foreignTarget = event({ id: "foreign-target", source: { kind: "sms", workspaceId: "another-case", sourceId: "foreign-source", candidates: [] } });
  const foreignEvent = event({ id: "foreign-event", workspaceId: "another-case", title: "DO NOT SHOW OTHER CASE", source: { kind: "sms", workspaceId: "another-case", sourceId: "foreign-source", candidates: [] } });
  const external = event({ id: "external-event", kind: "external", sourceLinks: ["https://example.invalid/synthetic-source", "https://user:secret@example.invalid/private", "javascript:alert(1)"] });
  const requests: string[] = [], delayed = Promise.withResolvers<Response>();
  const fetcher = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url); requests.push(url.pathname);
    if (url.origin !== "https://synthetic-watch.invalid") throw new Error("External requests forbidden");
    if (url.pathname.endsWith("/watch/feed")) return Response.json({ events: [sms, calendarEvent, service, legacy, foreignTarget, foreignEvent, external], timeZone: "America/New_York", lastCheckedAt: null, notes: [] });
    if (url.pathname === `/workspace/${workspaceId}/calendar/${calendarId}`) {
      if (mode === "missing") return Response.json({ code: "missing", message: "Synthetic missing original" }, { status: 404 });
      if (mode === "late") return delayed.promise;
      return Response.json({ item });
    }
    if (url.pathname === `/lexorder/workspaces/${workspaceId}/service-records`) {
      const record = (id: string, documentName: string) => ServiceRecordSchema.parse({ id, documentName, status: "draft", method: "direct", serviceDate: "2026-12-08",
        deadlineIds: [], sourceIds: [], basis: "Synthetic original delivery basis", createdAt: occurredAt, serviceUpdatedAt: occurredAt, updatedAt: occurredAt });
      return Response.json({ records: mode === "missing" ? [record("other-record", "DO NOT SUBSTITUTE OTHER RECORD")]
        : [record("synthetic-service", "Actual original delivery document"), record("other-record", "DO NOT SUBSTITUTE OTHER RECORD")] });
    }
    throw new Error("Unexpected request: " + url.pathname);
  });
  cleanups.push(() => fetcher.mockRestore());
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic-watch.invalid", hostToken: "synthetic-host" });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const render = (id: string) => root.render(<QueryClientProvider client={cache}><MatterFeedPanel client={client} workspaceId={id} projectId={projectId} projectName="Synthetic case" /></QueryClientProvider>);
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); host.remove(); });
  await act(async () => { render(workspaceId); await settle(); }); await act(async () => { await settle(); });
  return { host, requests, item, delayed, client, render };
}

test("expanded feed sources contain original-record links only, and SMS clicks preserve the original case/source/candidate", async () => {
  const local = await fixture();
  const disclosures = [...local.host.querySelectorAll("details")];
  expect(disclosures.every(disclosure => !disclosure.open)).toBe(true);
  await act(async () => { for (const disclosure of disclosures) disclosure.querySelector("summary")?.click(); await settle(); });
  expect(disclosures.every(disclosure => disclosure.open)).toBe(true);
  expect(local.host.textContent).not.toContain(smsId);
  expect(local.host.textContent).not.toContain("SMSbasis");
  expect(local.host.textContent).not.toContain("原生日历修订");
  expect(local.host.textContent).not.toContain("technical detail");
  expect(local.host.textContent).not.toContain("DO NOT SHOW OTHER CASE");
  expect(local.host.querySelectorAll("details ul")).toHaveLength(0);
  expect(local.host.querySelectorAll('button').length).toBe(5);
  expect(local.host.querySelectorAll('a[href="https://example.invalid/synthetic-source"]').length).toBe(1);
  expect(local.host.querySelector('a[href*="secret"]')).toBeNull();
  await click("View original SMS");
  expect(useCaseTools.getState().request).toMatchObject({ tool: "sms", context: { projectId, workspaceId, serverUrl: local.client.baseUrl,
    credentialScope: local.client.credentialScope, smsId }, origin: { triggerId: button("View original SMS").id } });
  await click("View hearing candidate");
  expect(useCaseTools.getState().request?.context).toMatchObject({ projectId, workspaceId, smsId, candidateId });
  expect(local.requests).toEqual([`/lexorder/workspaces/${workspaceId}/watch/feed`]);
  const clock = local.host.querySelector("time");
  expect(clock?.dateTime).toBe(occurredAt);
  expect(clock?.textContent).toMatch(/Dec 7|7 Dec/u);
  expect(clock?.textContent).toMatch(/07:30|7:30/u);
});

test("calendar source click reads the exact scoped item, reuses the native editor and restores feed focus", async () => {
  const local = await fixture(), trigger = button("View calendar item");
  Object.defineProperty(trigger, "getClientRects", { value: () => [{}] });
  await click("View calendar item");
  expect(local.requests).toContain(`/workspace/${workspaceId}/calendar/${calendarId}`);
  expect(document.querySelector("[data-native-calendar]")?.getAttribute("data-native-calendar")).toBe(calendarId);
  expect(document.querySelector("[data-native-calendar]")?.getAttribute("data-workspace")).toBe(workspaceId);
  expect(document.querySelector("[data-native-calendar]")?.getAttribute("data-project")).toBe(projectId);
  expect(document.body.textContent).toContain("Actual original calendar title");
  await click("Close original record");
  expect(document.querySelector("[data-native-calendar]")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

for (const mode of ["missing", "foreign"]) test(`${mode} calendar original never substitutes another record or case`, async () => {
  const local = await fixture(mode === "missing" ? "missing" : "foreign"); await click("View calendar item");
  expect(document.querySelector("[data-native-calendar]")).toBeNull();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("The original record is unavailable");
  expect(local.requests).toEqual([`/lexorder/workspaces/${workspaceId}/watch/feed`, `/workspace/${workspaceId}/calendar/${calendarId}`]);
});

for (const mode of ["found", "missing"]) test(`${mode} delivery target reuses the records panel without selecting another original`, async () => {
  const local = await fixture(mode === "missing" ? "missing" : "found"); await click("View service record");
  expect(local.requests).toContain(`/lexorder/workspaces/${workspaceId}/service-records`);
  expect(document.body.textContent).not.toContain("DO NOT SUBSTITUTE OTHER RECORD");
  if (mode === "found") expect(document.body.textContent).toContain("Actual original delivery document");
  else expect(document.body.textContent).toContain("This original service record is unavailable");
});

test("a delayed original cannot appear after switching to another case", async () => {
  const local = await fixture("late"); await click("View calendar item");
  await act(async () => { local.render("other-api-case"); await settle(); });
  await act(async () => { local.delayed.resolve(Response.json({ item: local.item })); await settle(); });
  expect(document.querySelector("[data-native-calendar]")).toBeNull();
  expect(local.host.textContent).not.toContain("Actual original calendar title");
});

test("scope and time helpers keep old locators absent, reject incompatible target kinds, and preserve unknown-zone clocks", () => {
  expect(scopedFeedSource(event({ id: "calendar:looks-like-id", kind: "calendar" }), workspaceId)).toBeNull();
  expect(scopedFeedSource({ ...calendarEvent, kind: "sms" }, workspaceId)).toBeNull();
  expect(formatFeedTime("2026-12-08T00:30:00Z", null)).toBe("2026-12-08 00:30:00 UTC");
  expect(formatFeedTime("2026-12-08T08:30:00", "Asia/Shanghai")).toBe("2026-12-08 08:30:00");
});
