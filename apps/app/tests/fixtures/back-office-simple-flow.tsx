import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { BackOfficeStore } from "../../../server/src/back-office/store";
import { openSqlite } from "../../../server/src/runtime-db";
import type { ProjectField } from "@legalwork/types/workspace";
import type { MatterLedgerRow } from "@legalwork/types/lexorder-matter-ledger";

const window = new Window({ url: "http://localhost" });
window.document.open();
window.document.write("<!doctype html><html><head></head><body></body></html>");
window.document.close();
for (const [key, value] of Object.entries({
  window, document: window.document, navigator: window.navigator, localStorage: window.localStorage,
  HTMLElement: window.HTMLElement, HTMLInputElement: window.HTMLInputElement,
  Element: window.Element, Node: window.Node, Event: window.Event,
  MutationObserver: window.MutationObserver, ResizeObserver: window.ResizeObserver,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
})) Object.defineProperty(globalThis, key, { value, configurable: true });
const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { MemoryRouter, useLocation, useNavigate } = await import("react-router-dom");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient, LegalworkServerError } = await import("../../src/app/lib/legalwork-server");
const { BackOfficePage } = await import("../../src/react-app/domains/back-office/back-office-page");
const { BackOfficeTabNavigationProvider } = await import("../../src/react-app/domains/back-office/back-office-navigation");
const { ProjectMatterClients } = await import("../../src/react-app/domains/workspace/project-matter-clients");
const { ProjectProperties } = await import("../../src/react-app/domains/workspace/project-properties");
const { projectFieldsSchema } = await import("@legalwork/types/workspace");
const { t, setLocale } = await import("../../src/i18n");
setLocale("en");
const ledgerRows: MatterLedgerRow[] = [
  { workspaceId: "synthetic-server-case-a", name: "Synthetic ledger case A", caseNumber: "Synthetic A", court: "Synthetic court", cause: "Synthetic claim", parties: [], partyText: "Synthetic party", stage: "Trial", assignee: "Synthetic lawyer A", receivedDate: null, internalNumber: "A", archiveNumber: "", nextDeadline: null, status: "draft", basis: "Synthetic fixture", sourceUrls: [], notes: [] },
  { workspaceId: "synthetic-server-case-b", name: "Synthetic ledger case B", caseNumber: "Synthetic B", court: "Synthetic court", cause: "Synthetic claim", parties: [], partyText: "Synthetic party", stage: "Closed", assignee: "Synthetic lawyer B", receivedDate: null, internalNumber: "B", archiveNumber: "", nextDeadline: null, status: "draft", basis: "Synthetic fixture", sourceUrls: [], notes: [] },
];
const priorFetch = globalThis.fetch;
globalThis.fetch = async (input, _init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.pathname !== "/lexorder/ledger") throw new Error("Unexpected synthetic fetch " + url.pathname);
  const stage = url.searchParams.get("stage"), assignee = url.searchParams.get("assignee"), query = url.searchParams.get("query")?.toLowerCase();
  return Response.json({ rows: ledgerRows.filter(row => (!stage || row.stage === stage) && (!assignee || row.assignee === assignee)
    && (!query || row.name.toLowerCase().includes(query))), issues: [] });
};
const store = new BackOfficeStore(await openSqlite(":memory:"));
const actor = { userId: "owner", model: true, edit: true, finance: true };
const abc = store.saveRecord("local", actor, { objectId: "clients", revision: 0, values: { name: "ABC GmbH" } });
const alice = store.saveRecord("local", actor, { objectId: "people", revision: 0, values: { name: "Alice" } });
const bob = store.saveRecord("local", actor, { objectId: "people", revision: 0, values: { name: "Bob" } });
const localMatter = { ...abc, id: crypto.randomUUID(), objectId: "matters", values: { name: "Warehouse lease renewal" } };
let writes = 0, teamSyncIssue = false, replica = "first", retireDuringWrite = false;
const client = {
  ...createLegalworkServerClient({ baseUrl: "http://localhost" }),
  backOffice: async (path: string, options?: { body?: unknown }) => {
    if (path.startsWith("?")) return { scope: teamSyncIssue ? "firm" : "local", directoryId: teamSyncIssue ? "team:fixture" : "local:fixture", ...(teamSyncIssue ? { localRows: path.includes("pendingLocalObject=matters") ? [localMatter] : [], firstSync: { unassigned: 25, waiting: 3, selection: "fixture", firm: "Review firm" } } : {}), model: store.model("local"), records: store.records("local", actor), views: [], permissions: { ...actor, replicaId: replica }, sync: { enabled: teamSyncIssue, cursor: 0, pending: 0, error: teamSyncIssue ? "Back Office sync failed (HTTP 500)." : null } };
    if (path === "/projects") return { projects: [] };
    if (path === "/records" && options?.body) {
      if (retireDuringWrite) { retireDuringWrite = false; throw new LegalworkServerError(409, "back_office_replica_changed", "Replica replaced"); }
      assert.equal(Reflect.get(Object(options.body), "expectedUserId"), actor.userId);
      assert.equal(Reflect.get(Object(options.body), "directoryId"), teamSyncIssue ? "team:fixture" : "local:fixture");
      writes++; return { record: store.saveRecord("local", actor, options.body) };
    }
    throw new Error(`Unexpected request ${path}`);
  },
};
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const host = document.createElement("div"); document.body.append(host);
const root = createRoot(host);
const initialFields: ProjectField[] = [{ id: "client", label: "Internal note", type: "text", value: "Keep me" },
  { id: "people", label: "Witnesses", labelSource: "custom", type: "backoffice", objectId: "people", multiple: true, value: null },
  { id: "matter", label: "Matters", labelSource: "suggested", type: "backoffice", objectId: "matters", multiple: true, quickAction: true, value: null },
  { id: "lead", label: "Lead", type: "backoffice", objectId: "people", multiple: true, quickAction: true, value: null },
  { id: "direct_client", label: "Client", type: "backoffice", objectId: "clients", multiple: true, quickAction: true, value: null }];
let savedFields = initialFields, projectWrites = 0, failProjectSave = false;
function Links() {
  const [fields, setFields] = useState(initialFields);
  const save = async (next: ProjectField[]) => { if (failProjectSave) throw new Error("Please retry"); projectWrites++; savedFields = next; setFields(next); };
  return <><ProjectProperties client={client} fields={fields} onSave={async (id, value) => save(projectFieldsSchema.parse(fields.map(field => field.id === id ? { ...field, value } : field)))} />
    <ProjectMatterClients client={client} fields={fields} /></>;
}
function CurrentRoute() {
  const { pathname, search } = useLocation();
  return <output data-current-route={pathname + search} />;
}
let openedLedgerMatter: string | null = null;
function BackOfficeFlow() {
  const location = useLocation(), navigate = useNavigate();
  return location.pathname.startsWith("/back-office") ? <BackOfficePage client={client} onOpenMatter={workspaceId => {
    openedLedgerMatter = workspaceId; navigate("/workspace/synthetic-ui-case-a/project");
  }} /> : <main><h1>Synthetic opened case</h1><button type="button" onClick={() => navigate(-1)}>Return to ledger</button></main>;
}
async function render(links = false, path = "/back-office/matters") {
  await act(async () => { root.render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[path]}><CurrentRoute />{links ? <Links /> : <BackOfficeFlow />}</MemoryRouter></QueryClientProvider>); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
}
function input(label: string) { const element = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`input[aria-label="${label}"], textarea[aria-label="${label}"]`); assert.ok(element, `Missing ${label}: ${document.body.textContent?.slice(-1300)}`); return element; }
function button(text: string) { const element = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.getAttribute("aria-label") === text || button.textContent?.trim() === text); assert.ok(element, `Missing button ${text}: ${document.body.textContent?.slice(-1300)}`); return element; }
async function click(label: string) { await act(async () => button(label).click()); }
async function type(label: string, value: string) { await act(async () => { const element = input(label); element.focus(); const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set; assert.ok(setter); setter.call(element, value); element.dispatchEvent(new window.Event("input", { bubbles: true })); }); }
async function key(label: string, key: string, metaKey = false) { await act(async () => input(label).dispatchEvent(new window.KeyboardEvent("keydown", { key, metaKey, bubbles: true, cancelable: true }))); }

try {
  await render();
  const caseLedgerItem = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.trim() === t("lexorder.p6.ledger.title"));
  assert.equal(caseLedgerItem(), undefined);
  await click(t("back_office.more"));
  const ledgerLink = caseLedgerItem();
  assert.ok(ledgerLink);
  assert.equal(ledgerLink.getAttribute("role"), "menuitem");
  assert.equal(ledgerLink.textContent?.trim(), t("lexorder.p6.ledger.title"));
  const firstItem = document.querySelector<HTMLElement>('[role="menuitem"]');
  assert.ok(firstItem);
  await act(async () => {
    firstItem.focus();
    firstItem.dispatchEvent(new window.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
  });
  assert.equal(document.activeElement, ledgerLink, "Keyboard navigation reaches the ledger link");
  await act(async () => ledgerLink.click());
  const currentPath = () => document.querySelector("output[data-current-route]")?.getAttribute("data-current-route");
  assert.equal(currentPath(), "/back-office/matters?lexorder=ledger");
  assert.equal(document.querySelector('[role="menu"]'), null, "The native More menu closes on ledger selection");
  const ledgerSearch = document.querySelector<HTMLInputElement>('input[type="search"]'); assert.ok(ledgerSearch);
  await act(async () => {
    ledgerSearch.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(ledgerSearch), "value")?.set; assert.ok(setter);
    setter.call(ledgerSearch, "Synthetic ledger"); ledgerSearch.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  async function ledgerFilter(label: string, value: string) {
    const element = [...document.querySelectorAll<HTMLLabelElement>("label[for]")].find(item => item.textContent?.trim() === label);
    assert.ok(element);
    const trigger = document.getElementById(element.htmlFor); assert.ok(trigger);
    await act(async () => trigger.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent?.trim() === value); assert.ok(option);
    await act(async () => option.focus());
    await act(async () => option.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    await act(async () => option.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Enter", bubbles: true, cancelable: true })));
  }
  await ledgerFilter(t("lexorder.p6.ledger.stage"), "Trial");
  await ledgerFilter(t("lexorder.p6.ledger.assignee"), "Synthetic lawyer A");
  const beforeCase = new URL(currentPath() ?? "", "http://localhost");
  assert.equal(beforeCase.pathname, "/back-office/matters");
  assert.equal(beforeCase.searchParams.get("ledgerQuery"), "Synthetic ledger");
  assert.equal(beforeCase.searchParams.get("ledgerStage"), "Trial");
  assert.equal(beforeCase.searchParams.get("ledgerAssignee"), "Synthetic lawyer A");
  await act(async () => { button("Synthetic ledger case A").focus(); button("Synthetic ledger case A").click(); });
  assert.equal(openedLedgerMatter, "synthetic-server-case-a", "The owning server case ID reaches the shell callback");
  assert.equal(currentPath(), "/workspace/synthetic-ui-case-a/project");
  await click("Return to ledger");
  assert.ok(currentPath()?.startsWith("/back-office/matters?"), "Browser back restores a Back Office route");
  for (const key of ["ledgerQuery", "ledgerStage", "ledgerAssignee"]) {
    assert.equal(new URL(currentPath() ?? "", "http://localhost").searchParams.get(key), beforeCase.searchParams.get(key));
  }
  assert.equal(document.querySelector<HTMLInputElement>('input[type="search"]')?.value, "Synthetic ledger");
  assert.equal(document.activeElement, button("Synthetic ledger case A"), "Returning restores focus to the selected case row");
  await click(t("common.back"));
  assert.equal(currentPath(), "/back-office/matters");
  assert.equal(document.activeElement, button(t("back_office.more")), "Closing the ledger restores its native menu trigger");
  await act(async () => root.render(null));
  await render(false, "/back-office/matters?lexorder=ledger&ledgerQuery=case+A&ledgerStage=Trial&ledgerAssignee=Synthetic+lawyer+A");
  assert.equal(document.querySelector<HTMLInputElement>('input[type="search"]')?.value, "case A", "A directly reopened ledger restores its saved query");
  assert.ok(button("Synthetic ledger case A"));
  assert.equal([...document.querySelectorAll("button")].some(item => item.textContent?.trim() === "Synthetic ledger case B"), false);
  await click(t("common.back"));
  assert.equal(currentPath(), "/back-office/matters");
  await act(async () => root.render(null));
  await render();
  await click("Create");
  assert.equal(document.querySelector('[role="dialog"], [aria-modal="true"]'), null, "Create must leave the table interactive");
  assert.ok(input("Matter name").closest("aside.bo-detail"), "Create opens in the same side panel as an existing record");
  assert.equal(input("Matter name").value, "Untitled");
  assert.equal(writes, 1, "Create saves a row immediately");
  assert.equal(document.querySelectorAll(".bo-grid-row[data-index]").length, 1);
  assert.equal(document.activeElement, input("Matter name"), "The new row is ready to rename");
  await type("Matter name", "Acquisition");
  await key("Matter name", "Enter");
  assert.equal(writes, 2);
  await click("Edit File number");
  await type("File number", "2026/042");
  await click("Save");
  await click("Edit Clients");
  await type("Search Clients", "ABC");
  const clientOption = [...document.querySelectorAll<HTMLButtonElement>('button[role="option"]')].find(option => option.textContent?.includes("ABC GmbH"));
  assert.ok(clientOption);
  replica = "next";
  await act(async () => { await cache.invalidateQueries({ queryKey: ["back-office"] }); });
  assert.equal(input("Search Clients").value, "ABC", "Refreshing the cache preserves the open picker and its search");
  retireDuringWrite = true;
  await act(async () => clientOption.click());
  assert.equal(document.querySelector('button[type="submit"]')?.textContent === "Apply", false);
  await key("Search Clients", "Escape");
  assert.equal(writes, 4);
  const matter = store.records("local", actor, "matters").find(record => record.values.name === "Acquisition"); assert.ok(matter);
  assert.deepEqual(matter.values.clients, [abc.id]);
  assert.equal(matter.values.fileNumber, "2026/042");

  await click("Edit Clients");
  await type("Search Clients", "Case client");
  await click("Create Client");
  await click("Create and select");
  assert.equal(document.querySelector('input[aria-label="Search Clients"]'), null, "Create and select commits the link");
  const linkedClient = store.records("local", actor, "clients").find(row => row.values.name === "Case client");
  assert.ok(linkedClient);
  assert.deepEqual(store.raw("local", matter.id)?.values.clients, [linkedClient.id, abc.id]);
  assert.ok(document.querySelector("aside.bo-detail")?.textContent?.includes("Case client"));
  // Restore the original single-client case for the following project inheritance checks.
  await click("Edit Clients");
  const selectedClient = [...document.querySelectorAll<HTMLButtonElement>('button[role="option"]')].find(row => row.textContent?.includes("Case client"));
  assert.ok(selectedClient); await act(async () => selectedClient.click()); await key("Search Clients", "Escape");

  const linkedPath = "/back-office/matters?record=" + matter.id;
  function LinkedMatterTab() {
    const [path, setPath] = useState(linkedPath);
    const [title, setTitle] = useState("");
    return <BackOfficeTabNavigationProvider path={path} onNavigate={setPath}>
      <output aria-label="Back Office tab title">{title}</output>
      <button onClick={() => setPath(linkedPath)}>Open linked record</button>
      <BackOfficePage client={client} onTitleChange={setTitle} />
    </BackOfficeTabNavigationProvider>;
  }
  await act(async () => root.render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={["/workspace/example/session/chat"]}><LinkedMatterTab /></MemoryRouter></QueryClientProvider>));
  assert.equal(input("Matter name").value, "Acquisition");
  await click("Close record");
  assert.equal(document.querySelector("aside.bo-detail"), null);
  await click("Open linked record");
  assert.equal(input("Matter name").value, "Acquisition", "Clicking the same saved citation reopens a closed record");
  const tabTitle = document.querySelector('output[aria-label="Back Office tab title"]');
  assert.equal(tabTitle?.textContent, "Matters");
  await click(t("back_office.more"));
  const embeddedLedger = caseLedgerItem(); assert.ok(embeddedLedger);
  await act(async () => embeddedLedger.click());
  assert.equal(tabTitle?.textContent, t("lexorder.p6.ledger.title"), "The existing Back Office tab owns the ledger title");
  await click(t("common.back"));
  assert.equal(input("Matter name").value, "Acquisition", "Closing the ledger restores the original record in its owning tab");
  assert.equal(tabTitle?.textContent, "Matters");
  assert.equal(document.activeElement, button(t("back_office.more")));
  await click("People");
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  assert.equal(tabTitle?.textContent, "People", "Selecting a table updates the workspace tab title");

  await render(true);
  assert.ok(document.body.textContent?.includes("Witnesses"), "Intentional empty roles remain visible on Home");
  assert.equal(button("Edit Client").textContent?.trim(), t("projects.empty_value"));
  await click("Edit Matters");
  await type("Search Matters…", "ABC 042");
  assert.ok(document.body.textContent?.includes("ABC GmbH · Ref. 2026/042"));
  await key("Search Matters…", "Enter");
  await key("Search Matters…", "Enter", true);
  assert.equal(projectWrites, 1);
  assert.equal(savedFields[0].value, "Keep me");
  assert.ok(document.body.textContent?.includes("Clients from linked matters"));
  assert.ok(document.body.textContent?.includes("via Acquisition"));
  assert.equal(savedFields.filter(field => field.type === "backoffice" && field.objectId === "clients" && field.value !== null).length, 0, "Inherited clients are displayed, not copied into project data");
  await click("Edit Lead");
  await type("Search Lead…", "Alice");
  await key("Search Lead…", "Enter");
  await key("Search Lead…", "Enter", true);
  assert.equal(savedFields.find(field => field.id === "people")?.value, null, "Named role remains unchanged");
  assert.deepEqual(savedFields.find(field => field.id === "lead")?.value, { directoryId: "local:fixture", recordIds: [alice.id] });
  await click("Edit Client");
  await type("Search Client…", "New client");
  await key("Search Client…", "Enter");
  assert.ok(![...document.querySelectorAll("button")].some(item => item.textContent?.trim() === "Apply"), "Outer action is hidden during nested creation");
  await key("Client name", "Enter", true);
  assert.equal(writes, 8);
  assert.equal(savedFields[0].value, "Keep me");
  assert.equal(savedFields.find(field => field.id === "direct_client")?.type, "backoffice");
  await click("Edit Client: New client");
  await type("Search Client…", "ABC"); await key("Search Client…", "Enter");
  await key("Search Client…", "Enter", true);
  assert.ok(!document.body.textContent?.includes("Clients from linked matters"), "Directly linked clients do not get a duplicate inherited section");

  await click(t("projects.edit_value", { name: "Witnesses" }));
  await type("Search Witnesses…", "Alice"); await key("Search Witnesses…", "Enter");
  await type("Search Witnesses…", "Bob"); await key("Search Witnesses…", "Enter");
  await key("Search Witnesses…", "Enter", true);
  assert.deepEqual(savedFields.find(field => field.id === "people")?.value, { directoryId: "local:fixture", recordIds: [alice.id, bob.id] });
  failProjectSave = true;
  await click(t("projects.remove_reference", { name: "Alice", field: "Witnesses" }));
  assert.ok(document.querySelector('[role="alert"]')?.textContent?.includes(t("projects.failed")));
  assert.deepEqual(savedFields.find(field => field.id === "people")?.value, { directoryId: "local:fixture", recordIds: [alice.id, bob.id] }, "Failed unlink retains both references");
  failProjectSave = false;
  await click(t("projects.remove_reference", { name: "Alice", field: "Witnesses" }));
  assert.deepEqual(savedFields.find(field => field.id === "people")?.value, { directoryId: "local:fixture", recordIds: [bob.id] }, "Each remove button unlinks only its own record");
  assert.deepEqual(savedFields.find(field => field.id === "lead")?.value, { directoryId: "local:fixture", recordIds: [alice.id] }, "Unlinking a role leaves independent references intact");
  await click(t("projects.remove_reference", { name: "Bob", field: "Witnesses" }));
  assert.ok(document.body.textContent?.includes("Witnesses"), "Clearing an intentional role keeps it visible for reuse");
  assert.equal(savedFields.find(field => field.id === "people")?.value, null, "The field definition remains");
  assert.ok(store.records("local", actor, "people").some(record => record.id === bob.id), "Unlinking does not delete the Back Office record");
  await click(t("projects.remove_reference", { name: "ABC GmbH", field: "Client" }));
  assert.ok(document.body.textContent?.includes("Clients from linked matters"), "Removing the direct link reveals the remaining matter relationship");

  const model = store.model("local"), object = model.objects.find(object => object.id === "matters"); assert.ok(object);
  store.saveModel("local", actor, { ...model, objects: model.objects.map(item => item.id === "matters" ? { ...item, quickCreateFields: ["subject"] } : item) }, model.revision);
  await act(async () => cache.invalidateQueries({ queryKey: ["back-office", client.baseUrl] }));
  await render(); await click("Create");
  assert.ok(button("Edit Subject")); assert.ok(button("Edit File number"));
  assert.equal(document.querySelector('button[aria-label="Create and select"]'), null);
  await click("Close record");
  assert.equal(document.querySelector("aside.bo-detail"), null);
  teamSyncIssue = true;
  await act(async () => cache.invalidateQueries({ queryKey: ["back-office", client.baseUrl] }));
  await render();
  assert.doesNotMatch(host.textContent ?? "", /records on this computer|records are waiting|HTTP 500|last sync could not finish/i);
  const localRow = document.querySelector('[aria-label="Select Warehouse lease renewal"]');
  assert.ok(localRow, host.textContent ?? "Missing local matter");
  assert.ok(localRow.closest('[role="row"]')?.textContent?.includes("On this computer"));
  assert.ok(!localRow.hasAttribute("disabled") && localRow.getAttribute("aria-disabled") !== "true");
  const emptyCell = localRow.closest('[role="row"]')?.querySelector<HTMLElement>('[data-col="1"]');
  assert.ok(emptyCell); await act(async () => emptyCell.click());
  assert.ok(input("File number"), "Empty fields on pending local rows open their editor");
  await key("File number", "Escape");
  await click("More actions");
  const syncMenu = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.trim() === "Team sync");
  assert.ok(syncMenu); await act(async () => syncMenu.click());
  assert.ok(button("Share with Review firm"));
  assert.ok(document.body.textContent?.includes("Sync will retry automatically."));
  console.log("Simple Back Office flow passed");
} finally { await act(async () => root.unmount()); cache.clear(); store.close(); globalThis.fetch = priorFetch; await window.happyDOM.close(); }
