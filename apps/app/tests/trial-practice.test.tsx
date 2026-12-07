import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { TrialPracticeProgress, TrialPracticeReference, TrialPracticeStep } from "@legalwork/types/lexorder-trial-practice";

const dom = new Window({ url: "http://synthetic-practice.invalid" });
const restoreGlobals: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment,
  Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent, FocusEvent: dom.FocusEvent,
  KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
  MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver,
  getComputedStyle: dom.getComputedStyle.bind(dom),
  requestAnimationFrame: dom.requestAnimationFrame.bind(dom), cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  restoreGlobals.push(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
}
const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { setLocale, currentLocale } = await import("../src/i18n");
const previousLocale = currentLocale();
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { TrialPractice } = await import("../src/lexorder/practice/trial-practice");
const { getTrialPractice } = await import("../src/lexorder/practice/client");
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });
afterAll(() => { setLocale(previousLocale); for (const fn of restoreGlobals.reverse()) fn(); void dom.happyDOM.abort(); });

function progress(): TrialPracticeProgress {
  return { workspaceId: "synthetic-practice", name: "合成演练案", synthetic: true, checkedAt: "2026-12-07T12:00:00.000Z", notes: ["合成响应，只读测试。"], steps: [
    { id: "evidence", status: "done", message: "同批合成 Word 目录及 PDF 已留存。", sourceFiles: [{ label: "合成合同", path: "材料/合成合同.pdf", available: true }], results: [
      { kind: "file", label: "合成目录 Word", path: "产物/合成目录.docx", sha256: "a".repeat(64), exportId: "same-export" },
      { kind: "file", label: "合成合订本 PDF", path: "产物/合成合订本.pdf", sha256: "b".repeat(64), exportId: "same-export" }] },
    { id: "draft", status: "not-started", message: "尚未保存对应草稿。", sourceFiles: [{ label: "缺失合成材料", path: "材料/缺失合成材料.pdf", available: false }], results: [] },
    { id: "cite", status: "needs-review", message: "正文版本已变化，旧报告保留供核对。", sourceFiles: [], results: [{ kind: "cite-report", label: "原版核引报告", sessionId: "original-session", reportId: "original-report", documentPath: "产物/合成草稿.docx", inputSha256: "c".repeat(64) }] },
    { id: "sms", status: "needs-review", message: "需核实实际送达日期。", sourceFiles: [], results: [{ kind: "sms", label: "待核合成短信", smsId: "same-sms", candidateId: "same-candidate" }], smsText: "【合成法院】请核实送达材料。" },
    { id: "deadline", status: "unavailable", message: "合成日历读取失败；未当作尚无登记。", sourceFiles: [], results: [] },
  ] };
}
function button(text: string, parent: ParentNode = document) {
  const element = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === text);
  if (!element) throw new Error("Missing button: " + text);
  return element;
}
function article(title: string) {
  const element = [...document.querySelectorAll<HTMLElement>("article")].find(node => node.getAttribute("aria-label") === title);
  if (!element) throw new Error("Missing practice step: " + title);
  return element;
}
async function click(text: string, parent?: ParentNode) { await act(async () => { button(text, parent).focus(); button(text, parent).click(); await settle(); }); }

async function setup(input: { failAction?: boolean; closed?: boolean } = {}) {
  setLocale("zh");
  let state = progress();
  const events: string[] = [];
  const starts: TrialPracticeStep[] = [];
  const references: TrialPracticeReference[] = [];
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-practice.invalid", hostToken: "synthetic-owner" });
  const request = spyOn(client, "lexorder").mockImplementation(async path => {
    if (path !== "/workspaces/synthetic-practice/trial-progress") throw new Error("Unexpected practice request");
    return structuredClone(state);
  });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Harness() {
    const [open, setOpen] = useState(!input.closed);
    return <QueryClientProvider client={cache}><button onClick={() => setOpen(true)}>打开五步演练</button><TrialPractice client={client} workspaceId="synthetic-practice" open={open}
      onOpenChange={next => { events.push("open:" + next); setOpen(next); }}
      onStartStep={step => { events.push("start:" + step.id); starts.push(step); if (input.failAction) throw new Error("合成工具不可用，请重试原事项。"); }}
      onOpenResult={reference => { events.push("result:" + reference.kind); references.push(reference); }} /></QueryClientProvider>;
  }
  await act(async () => { root.render(<Harness />); await settle(); });
  await act(async () => { await settle(); });
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); request.mockRestore(); host.remove(); });
  return { request, starts, references, events, host, setProgress(value: TrialPracticeProgress) { state = value; } };
}

test("practice is read-only and closed until explicitly opened; cancellation returns focus", async () => {
  const api = await setup({ closed: true });
  expect(api.request).not.toHaveBeenCalled();
  await click("打开五步演练");
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("合成演练案");
  expect(api.request).toHaveBeenCalledTimes(1);
  expect(api.request.mock.calls[0]?.[0]).toBe("/workspaces/synthetic-practice/trial-progress");
  await click("关闭演练");
  expect(document.activeElement?.textContent?.trim()).toBe("打开五步演练");
  expect(api.starts).toEqual([]);
  expect(api.references).toEqual([]);
});

test("all five steps are independent; unavailable records stay distinct from not-started", async () => {
  const api = await setup();
  expect(document.querySelectorAll("article")).toHaveLength(5);
  expect(document.querySelectorAll('[role="checkbox"],input[type="checkbox"]')).toHaveLength(0);
  expect(article("登记本案期限").textContent).toContain("记录读取失败");
  expect(article("起草文书").textContent).toContain("尚无完成记录");
  await click("打开工具", article("登记本案期限"));
  expect(api.events.slice(-2)).toEqual(["open:false", "start:deadline"]);
  expect(api.starts[0]?.id).toBe("deadline");
  expect(api.request).toHaveBeenCalledTimes(1);
});

test("reopening a citation result preserves its original chat, report and input version", async () => {
  const api = await setup();
  await click("原版核引报告", article("核对同版引文"));
  expect(api.references).toEqual([{ kind: "cite-report", label: "原版核引报告", sessionId: "original-session", reportId: "original-report", documentPath: "产物/合成草稿.docx", inputSha256: "c".repeat(64) }]);
  expect(api.events.slice(-2)).toEqual(["open:false", "result:cite-report"]);
});

test("the matching Word/PDF export references and missing material are inspectable without fake completion", async () => {
  const api = await setup();
  await click("材料、版本与回执", article("整理证据目录"));
  expect(article("整理证据目录").textContent).toContain("same-export");
  expect(article("整理证据目录").textContent).toContain("a".repeat(64));
  await click("材料、版本与回执", article("起草文书"));
  expect(button("缺失合成材料", article("起草文书")).disabled).toBe(true);
  await click("合成目录 Word", article("整理证据目录"));
  expect(api.references[0]).toEqual(progress().steps[0].results[0]);
});

test("only refreshed server records change status, and a failed tool returns to the same pending step", async () => {
  const api = await setup({ failAction: true });
  await click("继续核对", article("核实法院短信"));
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("合成工具不可用");
  expect(article("核实法院短信").textContent).toContain("需要核对");
  const updated = progress();
  updated.steps[3] = { ...updated.steps[3], status: "done", message: "服务端已留存合成短信确认。" };
  api.setProgress(updated);
  expect(article("核实法院短信").textContent).not.toContain("服务端已留存");
  await click("刷新进度");
  expect(article("核实法院短信").textContent).toContain("服务端已留存");
  for (const [, options] of api.request.mock.calls) expect(options?.method).toBeUndefined();
});

test("the client rejects wrong-matter, ordinary and duplicate-step responses", async () => {
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-other.invalid" });
  const request = spyOn(client, "lexorder").mockResolvedValue({ ...progress(), workspaceId: "other-matter" });
  await expect(getTrialPractice(client, "synthetic-practice")).rejects.toThrow("不属于当前案件");
  request.mockResolvedValue({ ...progress(), synthetic: false });
  await expect(getTrialPractice(client, "synthetic-practice")).rejects.toThrow("无法核对");
  const duplicate = progress(); duplicate.steps[4] = duplicate.steps[0]; request.mockResolvedValue(duplicate);
  await expect(getTrialPractice(client, "synthetic-practice")).rejects.toThrow("无法核对");
  request.mockRestore();
});

test("a host-document report reopens by its actual chat and report without inventing a saved path", async () => {
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-host-report.invalid" });
  const state = progress();
  const reference: TrialPracticeReference = { kind: "cite-report", label: "合成宿主报告", sessionId: "same-host-session", reportId: "same-host-report", inputSha256: "d".repeat(64) };
  state.steps[2].results = [reference];
  const request = spyOn(client, "lexorder").mockResolvedValue(state);
  expect((await getTrialPractice(client, state.workspaceId)).steps[2].results).toEqual([reference]);
  request.mockRestore();
});
