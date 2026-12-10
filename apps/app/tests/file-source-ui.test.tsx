import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import type { LegalworkWorkspaceDirectoryEntry } from "../src/app/lib/legalwork-server";
import type { EvidenceView } from "@legalwork/types/lexorder-evidence";

const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { currentLocale, setLocale, t } = await import("../src/i18n");
const { EvidenceWorkspaceContent } = await import("../src/lexorder/evidence/evidence-panel");
const { EvidenceCatalogStyle } = await import("../src/lexorder/evidence/evidence-catalog-style");
const { SourceLocationNotice } = await import("../src/lexorder/source-location-notice");
const { SourceVersionError, sourceBytesSha256 } = await import("../src/lexorder/file-source");
const api = await import("../src/lexorder/evidence/evidence-client");
const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 30)); }
async function render(element: React.ReactNode) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={cache}>{element}</QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  return host;
}

test("the inline evidence workspace preserves edits, saves them, and returns focus to the same original-file action", async () => {
  const locale = currentLocale(); setLocale("zh"); cleanups.push(() => setLocale(locale));
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-host" });
  const data = new TextEncoder().encode("synthetic original fixture").buffer;
  const download = spyOn(client, "downloadWorkspaceFile").mockResolvedValue({ data, contentType: "application/pdf", updatedAt: null }); cleanups.push(() => download.mockRestore());
  const view: EvidenceView = { list: { version: 1, revision: 1, updatedAt: "2026-12-09T00:00:00Z", pageNumberPosition: "center",
    items: [{ id: "evidence-a", path: "source.pdf", name: "合成证据", source: "", purpose: "", group: "", isOriginal: null }] }, latestBundle: null, sources: [{ id: "evidence-a", status: "unexported" }] };
  const read = spyOn(api, "getEvidence").mockResolvedValue(view), jobs = spyOn(api, "getLatestEvidenceExport").mockResolvedValue(null);
  const put = spyOn(api, "putEvidence").mockResolvedValue({ ...view.list, revision: 2, items: [{ ...view.list.items[0], name: "合成证据已编辑" }] });
  cleanups.push(() => { read.mockRestore(); jobs.mockRestore(); put.mockRestore(); });
  let opened: LegalworkWorkspaceDirectoryEntry | undefined;
  function Scene() {
    const [open, setOpen] = useState(true), [focusId, setFocusId] = useState<string>(), [source, setSource] = useState(false);
    return <><div hidden={!open}><EvidenceWorkspaceContent client={client} workspaceId="synthetic-case" active={open} initialFocusId={focusId}
      onOpenFile={(entry, id) => { opened = entry; setFocusId(id); setOpen(false); setSource(true); }} /></div>
      {source && <button id="close-source" onClick={() => { setSource(false); setOpen(true); }}>Close source</button>}</>;
  }
  await render(<Scene />);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  const name = [...document.querySelectorAll<HTMLInputElement>("input")].find(input => input.value === "合成证据");
  if (!name) throw new Error("Missing evidence name");
  expect(document.body.textContent).toContain("未核实");
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { setter.call(name, "合成证据已编辑"); name.dispatchEvent(new Event("input", { bubbles: true })); });
  const trigger = document.getElementById("evidence-source-synthetic-case-evidence-a");
  if (!trigger) throw new Error("Missing nearby original-file button");
  await act(async () => { trigger.click(); await settle(); });
  await act(async () => { await settle(); });
  expect(opened?.sourceLocator).toMatchObject({ page: 1, expectedSha256: await sourceBytesSha256(data) });
  await act(async () => { const close = document.getElementById("close-source"); close?.focus(); close?.click(); await settle(); });
  await act(async () => { await settle(); });
  expect(name.value).toBe("合成证据已编辑");
  expect(document.activeElement?.id).toBe(trigger.id);
  const save = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === t("lexorder.evidence.save"));
  if (!save) throw new Error("Missing inline evidence save action");
  await act(async () => { save.click(); await settle(); }); await act(async () => { await settle(); });
  expect(put).toHaveBeenCalledWith(client, "synthetic-case", { revision: 1, items: [{ ...view.list.items[0], name: "合成证据已编辑" }], pageNumberPosition: "center", includeSeparators: false });
  expect(save.disabled).toBe(true);
});

test("inactive evidence workspaces do not read and a hidden or reactivated late source request cannot navigate", async () => {
  const locale = currentLocale(); setLocale("zh"); cleanups.push(() => setLocale(locale));
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-host" });
  const view: EvidenceView = { list: { version: 1, revision: 1, updatedAt: "2026-12-09T00:00:00Z", pageNumberPosition: "center",
    items: [{ id: "evidence-late", path: "source.pdf", name: "合成延迟原件", source: "", purpose: "", group: "", isOriginal: null }] }, latestBundle: null, sources: [] };
  const read = spyOn(api, "getEvidence").mockResolvedValue(view), jobs = spyOn(api, "getLatestEvidenceExport").mockResolvedValue(null);
  cleanups.push(() => { read.mockRestore(); jobs.mockRestore(); });
  const late = Promise.withResolvers<Awaited<ReturnType<typeof client.downloadWorkspaceFile>>>(), data = new TextEncoder().encode("synthetic late original").buffer;
  let downloads = 0;
  const download = spyOn(client, "downloadWorkspaceFile").mockImplementation(() => ++downloads === 1 ? late.promise : Promise.resolve({ data, contentType: "application/pdf", updatedAt: null }));
  cleanups.push(() => download.mockRestore());
  const opened = spyOn({ open: (_entry: LegalworkWorkspaceDirectoryEntry) => undefined }, "open");
  function Scene() {
    const [active, setActive] = useState(false);
    return <><button onClick={() => setActive(current => !current)}>Toggle evidence workspace</button><div hidden={!active}>
      <EvidenceWorkspaceContent client={client} workspaceId="synthetic-case" active={active} onOpenFile={opened} /></div></>;
  }
  await render(<Scene />);
  expect(read).not.toHaveBeenCalled(); expect(jobs).not.toHaveBeenCalled();
  const toggle = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Toggle evidence workspace");
  if (!toggle) throw new Error("Missing workspace activation control");
  await act(async () => { toggle.click(); await settle(); }); await act(async () => { await settle(); });
  const trigger = document.getElementById("evidence-source-synthetic-case-evidence-late"); if (!trigger) throw new Error("Missing source action");
  await act(async () => { trigger.click(); await settle(); });
  await act(async () => { toggle.click(); await settle(); });
  await act(async () => { toggle.click(); await settle(); });
  await act(async () => { late.resolve({ data, contentType: "application/pdf", updatedAt: null }); await settle(); });
  expect(opened).not.toHaveBeenCalled();
  await act(async () => { trigger.click(); await settle(); });
  expect(opened).toHaveBeenCalledTimes(1);
  expect(opened.mock.calls[0]?.[0].sourceLocator?.expectedSha256).toBe(await sourceBytesSha256(data));
});

test("read-only users can see the catalog style entry without starting a write or loading hidden configuration", async () => {
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic-viewer" });
  const request = spyOn(client, "lexorder"); cleanups.push(() => request.mockRestore());
  const host = await render(<EvidenceCatalogStyle client={client} workspaceId="synthetic-case" path="catalog.docx" exportId="synthetic-batch" disabled={false} onOpenFile={() => undefined} />);
  const button = host.querySelector<HTMLButtonElement>("button");
  expect(button?.disabled).toBe(true);
  button?.click();
  expect(request).not.toHaveBeenCalled();
});

test("the actual catalog style click sends its frozen batch identity, source digest and selected style versions once", async () => {
  const locale = currentLocale(); setLocale("zh"); cleanups.push(() => setLocale(locale));
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-host" });
  const data = new TextEncoder().encode("synthetic frozen catalog bytes").buffer, bodies: unknown[] = [];
  const download = spyOn(client, "downloadWorkspaceFile").mockResolvedValue({ data, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", updatedAt: null });
  cleanups.push(() => download.mockRestore());
  const fetcher = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url);
    if (url.origin !== client.baseUrl) throw new Error("External request forbidden");
    if (request.method === "GET" && url.pathname === "/lexorder/workspaces/synthetic-case/document-templates") return Response.json({ templates: [],
      resourceVersion: "synthetic-resource-version", styles: [{ id: "court-common", name: "合成既有法院版式", version: "a".repeat(64) }] });
    if (request.method === "POST" && url.pathname === "/lexorder/workspaces/synthetic-case/document-restyle") {
      bodies.push(await request.json());
      return Response.json({ relativePath: "文书/合成重新排版.docx", sha256: "b".repeat(64), contentId: null, labelStatus: "not-applicable", warnings: [], message: "版式已应用" });
    }
    throw new Error("Unexpected request: " + request.method + " " + url.pathname);
  });
  cleanups.push(() => fetcher.mockRestore());
  const exportId = "20261209T052419754Z-8f2d5df6-04ec-45c6-8356-16168a2aa8fc", path = "证据导出/20261209-第1次/证据目录（草稿）.docx";
  const host = await render(<EvidenceCatalogStyle client={client} workspaceId="synthetic-case" path={path} exportId={exportId} disabled={false} onOpenFile={() => undefined} />);
  const trigger = host.querySelector<HTMLButtonElement>("button"); if (!trigger) throw new Error("Missing catalog style entry");
  await act(async () => { trigger.click(); await settle(); }); await act(async () => { await settle(); });
  const apply = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent === t("lexorder.evidence.style_output"));
  if (!apply) throw new Error("Missing catalog style apply action");
  expect(apply.disabled).toBe(false);
  await act(async () => { apply.click(); await settle(); }); await act(async () => { await settle(); });
  expect(bodies).toEqual([{ sourcePath: path, expectedSha256: await sourceBytesSha256(data), evidenceCatalogExportId: exportId,
    styleId: "court-common", styleVersion: "a".repeat(64), resourceVersion: "synthetic-resource-version" }]);
  expect(download).toHaveBeenCalledWith("synthetic-case", path);
  expect(apply.disabled).toBe(true);
  await act(async () => { apply.click(); await settle(); });
  expect(bodies).toHaveLength(1);
});

for (const locale of ["zh", "en", "de"]) test(`${locale} source failures preserve the exact saved excerpt and disclose the missing location`, async () => {
  const before = currentLocale(); setLocale(locale); cleanups.push(() => setLocale(before));
  const quote = "合成摘录：甲🙂乙，完整保留。";
  const host = await render(<SourceLocationNotice locator={{ expectedSha256: "a".repeat(64), page: null, quote }} loading={false} error={new SourceVersionError("changed")} located={false} />);
  expect(host.querySelector("blockquote")?.textContent).toBe(quote);
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(t("lexorder.source.changed"));
  expect(host.textContent).toContain(t("lexorder.source.no_page"));
});
