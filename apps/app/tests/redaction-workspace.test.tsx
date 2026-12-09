import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import type { RedactionOptions, RedactionPreview, RedactionResult } from "@legalwork/types/lexorder-redaction";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "../src/app/lib/legalwork-server";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { RedactionWorkspaceContent } = await import("../src/lexorder/redaction/redaction-preview");
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
const workspaceId = "synthetic-redaction-case", sessionId = "synthetic-redaction-session";
const preview: RedactionPreview = { previewId: "synthetic-preview", createdAt: "2026-12-09T08:00:00Z", mapRevision: 3,
  documents: [{ id: "document-one", path: "synthetic.txt", format: "text", sha256: "a".repeat(64), warnings: [],
    segments: [{ id: "segment-one", documentId: "document-one", text: "合成甲方与甲方签署合同。", label: "合成第1段", source: "text" }] }],
  candidates: [{ id: "candidate-one", documentId: "document-one", segmentId: "segment-one", start: 2, end: 4, original: "甲方", replacement: "主体A", mappingId: "mapping-one", kind: "organization", confidence: "high", source: "dictionary" },
    { id: "candidate-two", documentId: "document-one", segmentId: "segment-one", start: 5, end: 7, original: "甲方", replacement: "主体A", mappingId: "mapping-one", kind: "organization", confidence: "high", source: "dictionary" }],
  warnings: [], destinations: [] };
const result: RedactionResult = { batchId: "synthetic-batch", mapRevision: 4, warnings: [],
  files: [{ sourcePath: "synthetic.txt", path: "脱敏副本/synthetic-redacted.txt", format: "text", sha256: "b".repeat(64) }] };
const options: RedactionOptions = { warnings: [], nameModels: [], ocrEngines: [], batches: [] };
type RequestRecord = { path: string; method: string; body: unknown; signal: AbortSignal };
function button(text: string) {
  const found = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === text);
  if (!found) throw new Error("Missing workspace action: " + text); return found;
}
async function click(text: string) { await act(async () => { button(text).click(); await settle(); }); await act(async () => { await settle(); }); }
async function edit(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing native input setter");
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); await settle(); });
}
async function fixture(mode: "ordinary" | "preview-late" | "apply-late" = "ordinary", initiallyActive = true) {
  const requests: RequestRecord[] = [], late = Promise.withResolvers<Response>();
  let delayed = false;
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic-redaction.invalid", hostToken: "synthetic-host" });
  const fetcher = spyOn(globalThis, "fetch").mockImplementation(async (resource, init) => {
    const request = new Request(resource, init), url = new URL(request.url);
    if (url.origin !== client.baseUrl) throw new Error("External requests forbidden");
    const body: unknown = request.method === "GET" ? null : await request.json();
    requests.push({ path: url.pathname + url.search, method: request.method, body, signal: request.signal });
    if (url.pathname === `/lexorder/workspaces/${workspaceId}/redaction/options`) return Response.json(options);
    if (url.pathname === `/workspace/${workspaceId}/files/list`) return Response.json({ entries: [{ kind: "file", path: "synthetic.txt", name: "synthetic.txt" }], truncated: false });
    if (url.pathname === `/lexorder/workspaces/${workspaceId}/redaction/preview`) {
      if (mode === "preview-late" && !delayed) { delayed = true; return late.promise; }
      return Response.json(preview);
    }
    if (url.pathname === `/lexorder/workspaces/${workspaceId}/redaction/apply`) {
      if (mode === "apply-late") return late.promise;
      return Response.json(result);
    }
    throw new Error("Unexpected request: " + request.method + " " + url.pathname);
  });
  cleanups.push(() => fetcher.mockRestore());
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const opened: Array<{ entry: LegalworkWorkspaceDirectoryEntry; focusTargetId?: string }> = [];
  let config: { active: boolean; workspaceId: string; sessionId: string; client: LegalworkServerClient; initialFocusId?: string } = {
    active: initiallyActive, workspaceId, sessionId, client,
  };
  const render = (next: Partial<typeof config> = {}) => {
    config = { ...config, ...next };
    root.render(<QueryClientProvider client={cache}><button id="outside-workspace">Outside workspace</button><div hidden={!config.active}>
      <RedactionWorkspaceContent {...config} onOpenFile={(entry, focusTargetId) => {
        opened.push({ entry, focusTargetId }); render({ active: false, initialFocusId: focusTargetId });
      }} /></div></QueryClientProvider>);
  };
  cleanups.push(async () => { await act(async () => root.unmount()); cache.clear(); host.remove(); });
  await act(async () => { render(); await settle(); }); await act(async () => { await settle(); });
  const update = async (next: Partial<typeof config>) => { await act(async () => { render(next); await settle(); }); await act(async () => { await settle(); }); };
  async function identify() {
    const choice = host.querySelector<HTMLElement>('[role="checkbox"]'); if (!choice) throw new Error("Missing actual material choice");
    // Happy DOM does not implement Base UI's forwarded PointerEvent default
    // action. Click its real native input so React receives the checked change.
    const input = choice.parentElement?.querySelector<HTMLInputElement>('input[type="checkbox"]'); if (!input) throw new Error("Missing native material checkbox");
    await act(async () => { input.click(); await settle(); });
    expect(choice.getAttribute("aria-checked")).toBe("true");
    expect(button("识别并预览").disabled).toBe(false);
    await click("识别并预览");
  }
  return { host, requests, opened, late, update, identify, client };
}

test("inline redaction content starts no hidden GET and reads the actual case/session only on activation", async () => {
  const local = await fixture("ordinary", false);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(local.requests).toHaveLength(0);
  await local.update({ active: true });
  expect(local.requests.map(request => request.path).sort()).toEqual([
    `/lexorder/workspaces/${workspaceId}/redaction/options?sessionId=${sessionId}`, `/workspace/${workspaceId}/files/list?path=`,
  ]);
  expect(local.requests.every(request => request.method === "GET")).toBe(true);
});

test("candidate choices, uniform replacements and filters survive hiding; apply and result focus reuse the same inline workspace", async () => {
  const local = await fixture(); await local.identify();
  const candidate = local.host.querySelector<HTMLElement>('[id$="-candidate-candidate-one"]');
  const replacement = local.host.querySelector<HTMLInputElement>('input[id*="-replacement-"]');
  const filter = local.host.querySelector<HTMLInputElement>('input[aria-label="筛选脱敏候选"]');
  if (!candidate || !replacement || !filter) throw new Error("Actual preview controls missing");
  const candidateInput = candidate.parentElement?.querySelector<HTMLInputElement>('input[type="checkbox"]'); if (!candidateInput) throw new Error("Missing native candidate checkbox");
  await act(async () => { candidateInput.click(); await settle(); }); await edit(replacement, "合成统一代称"); await edit(filter, "甲方");
  await local.update({ active: false }); const hiddenReads = local.requests.length;
  await act(async () => { window.dispatchEvent(new Event("focus")); await settle(); });
  expect(local.requests).toHaveLength(hiddenReads);
  await local.update({ active: true });
  expect(candidateInput.checked).toBe(false); expect(replacement.value).toBe("合成统一代称"); expect(filter.value).toBe("甲方");
  await click("生成 1 份脱敏副本");
  expect(local.requests.find(request => request.path.endsWith("/preview"))?.body).toEqual({ paths: ["synthetic.txt"], sessionId });
  expect(local.requests.find(request => request.path.endsWith("/apply"))?.body).toEqual({ previewId: preview.previewId, mapRevision: 3,
    selections: [{ candidateId: "candidate-one", selected: false, replacement: "合成统一代称" }, { candidateId: "candidate-two", selected: true, replacement: "合成统一代称" }] });
  const open = button("打开副本"); expect(open.id).not.toBe("");
  await click("打开副本");
  expect(local.opened).toEqual([{ entry: { kind: "file", path: result.files[0].path, name: "synthetic-redacted.txt" }, focusTargetId: open.id }]);
  document.getElementById("outside-workspace")?.focus(); await local.update({ active: true });
  expect(document.activeElement).toBe(open);
  expect(document.body.textContent).toContain("已生成脱敏副本");
  expect(local.requests.filter(request => request.path.endsWith("/apply"))).toHaveLength(1);
});

test("hiding a pending preview aborts its request, ignores an uncooperative late response, and allows a fresh retry", async () => {
  const local = await fixture("preview-late"); await local.identify();
  const pending = local.requests.find(request => request.path.endsWith("/preview")); if (!pending) throw new Error("No preview request");
  await local.update({ active: false }); expect(pending.signal.aborted).toBe(true);
  await local.update({ active: true });
  await act(async () => { local.late.resolve(Response.json(preview)); await settle(); });
  expect(local.host.querySelector('input[id*="-replacement-"]')).toBeNull();
  expect(button("识别并预览").disabled).toBe(false);
  await click("识别并预览");
  expect(local.host.querySelector('input[id*="-replacement-"]')).not.toBeNull();
  expect(local.requests.filter(request => request.path.endsWith("/preview"))).toHaveLength(2);
});

for (const scope of ["workspace", "credential", "session"]) test(`${scope} changes abort the old preview and never project its result into the new scope`, async () => {
  const local = await fixture("preview-late"); await local.identify();
  const pending = local.requests.find(request => request.path.endsWith("/preview")); if (!pending) throw new Error("No preview request");
  await local.update({ active: false, ...(scope === "workspace" ? { workspaceId: "other-synthetic-case" } : scope === "session" ? { sessionId: "other-synthetic-session" }
    : { client: createLegalworkServerClient({ baseUrl: local.client.baseUrl, hostToken: "different-synthetic-host" }) }) });
  expect(pending.signal.aborted).toBe(true);
  await act(async () => { local.late.resolve(Response.json(preview)); await settle(); });
  expect(local.host.querySelector('input[id*="-replacement-"]')).toBeNull();
  expect(local.host.textContent).toContain("已选 0 份");
  expect(local.opened).toHaveLength(0);
});

test("an already requested copy can finish while hidden without a hidden options refresh or navigation, then reopen its saved result", async () => {
  const local = await fixture("apply-late"); await local.identify(); await click("生成 1 份脱敏副本");
  const pending = local.requests.find(request => request.path.endsWith("/apply")); if (!pending) throw new Error("No apply request");
  await local.update({ active: false }); const hiddenRequests = local.requests.length;
  expect(pending.signal.aborted).toBe(false);
  await act(async () => { local.late.resolve(Response.json(result)); await settle(); });
  expect(local.requests).toHaveLength(hiddenRequests); expect(local.opened).toHaveLength(0);
  expect(button("打开副本").disabled).toBe(true);
  await local.update({ active: true }); expect(button("打开副本").disabled).toBe(false);
  expect(local.host.textContent).toContain(result.files[0].path);
});
