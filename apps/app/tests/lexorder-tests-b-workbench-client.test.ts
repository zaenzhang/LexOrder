import { afterEach, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { CITE_WORKBENCH_DOCX_MIME, CITE_WORKBENCH_MAX_FILE_BYTES, type CiteWorkbenchView } from "@legalwork/types/lexorder-cite-workbench";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { citeWorkbenchPath, downloadCiteWorkbench, getCiteWorkbench, runCiteWorkbench, saveCiteWorkbenchMark } from "../src/lexorder/cite-check/workbench-client";

const cleanups: (() => void)[] = [];
const documentId = "a".repeat(64);
const reportId = "10000000-0000-4000-8000-000000000001";
const secondReportId = "10000000-0000-4000-8000-000000000002";
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });

function savedView(): CiteWorkbenchView {
  return {
    result: { source: "ts", document: { id: documentId, kind: "text", title: "合成文书",
      blocks: [{ id: "paragraph-1", paragraph: 1, section: 0, text: "合成材料。" }], notes: [] },
    report: { status: "no_references", id: reportId, checkedAt: "2026-12-07T00:00:00.000Z",
      asOf: "2026-12-07", source: "text", rows: [] }, originals: {} },
    marks: { documentId, reportId, marks: [], revisions: [] },
  };
}

type Outcome<T> = { status: "fulfilled"; value: T } | { status: "rejected"; reason: unknown };
function watch<T>(promise: Promise<T>) {
  let settled = false;
  const result = promise.then((value): Outcome<T> => { settled = true; return { status: "fulfilled", value }; },
    (reason: unknown): Outcome<T> => { settled = true; return { status: "rejected", reason }; });
  return { result, settled: () => settled };
}

// Keep native timer handles for type compatibility, but drive deadlines without real waits.
function deadlineClock() {
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  const timers: { handle: ReturnType<typeof setTimeout>; due: number; active: boolean; run: () => void }[] = [];
  let now = 0;
  const schedule = spyOn(globalThis, "setTimeout").mockImplementation((callback, delay, ...args) => {
    if (typeof callback !== "function") throw new Error("Expected a timer callback");
    const handle = nativeSetTimeout(() => {}, 60_000);
    timers.push({ handle, due: now + (delay ?? 0), active: true, run: () => callback(...args) });
    return handle;
  });
  const cancel = spyOn(globalThis, "clearTimeout").mockImplementation(handle => {
    for (const timer of timers) if (timer.handle === handle) timer.active = false;
    nativeClearTimeout(handle);
  });
  cleanups.push(() => {
    schedule.mockRestore(); cancel.mockRestore();
    for (const timer of timers) nativeClearTimeout(timer.handle);
  });
  return { advance(milliseconds: number) {
    const target = now + milliseconds;
    for (;;) {
      const next = timers.filter(timer => timer.active && timer.due <= target).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      now = next.due; next.active = false; nativeClearTimeout(next.handle); next.run();
    }
    now = target;
  } };
}

function fixture() {
  const requests: { url: string; init: RequestInit; reply: (body: unknown) => void }[] = [];
  const originalFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => new Promise<Response>((resolve, reject) => {
      const signal = init.signal;
      const abort = () => reject(signal?.reason ?? new DOMException("Synthetic cancellation", "AbortError"));
      requests.push({ url: String(input), init, reply(body) {
        signal?.removeEventListener("abort", abort); resolve(Response.json(body));
      } });
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
    }), { preconnect: originalFetch.preconnect },
  ));
  const warnings = spyOn(console, "warn").mockImplementation(() => {});
  cleanups.push(() => fetch.mockRestore(), () => warnings.mockRestore());
  const clock = deadlineClock();
  const client = createLegalworkServerClient({ baseUrl: "http://workbench-tests.invalid", token: "synthetic-token", hostToken: "synthetic-host-token" });
  const scope = { client, workspaceId: "合成案件 /甲", sessionId: "session/?#one" };
  return { client, scope, requests, clock };
}

async function flush() { for (let turn = 0; turn < 8; turn++) await Promise.resolve(); }

function replaceGlobal(name: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  cleanups.push(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else Reflect.deleteProperty(globalThis, name);
  });
}

function fileReader(mode: "load" | "error" | "abort" | "invalid") {
  class SyntheticFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    readAsDataURL() {
      queueMicrotask(() => {
        if (mode === "error") this.onerror?.();
        else if (mode === "abort") this.onabort?.();
        else { this.result = mode === "invalid" ? "synthetic-invalid-data-url" : "data:application/octet-stream;base64,c3ludGhldGlj"; this.onload?.(); }
      });
    }
  }
  replaceGlobal("FileReader", SyntheticFileReader);
}

test("the actual client keeps encoded case/session paths separate and forwards text, identity and caller signal", async () => {
  const { scope, requests, clock } = fixture();
  const controller = new AbortController();
  const input = { kind: "text", title: "  合成标题  ", text: "合成材料。", asOf: "2026-12-07", expectedReportId: reportId };
  const pending = watch(runCiteWorkbench(scope, { ...input, kind: "text" }, controller.signal));
  const request = requests[0];
  expect(citeWorkbenchPath(scope)).toBe(`/workspaces/${encodeURIComponent(scope.workspaceId)}/sessions/${encodeURIComponent(scope.sessionId)}/cite-check/workbench`);
  expect(request.url).toBe("http://workbench-tests.invalid/lexorder" + citeWorkbenchPath(scope));
  expect(request.init.method).toBe("POST");
  expect(JSON.parse(String(request.init.body))).toEqual({ ...input, title: "合成标题" });
  expect(request.init.signal).toBe(controller.signal);
  expect(new Headers(request.init.headers).get("X-LegalWork-Host-Token")).toBe("synthetic-host-token");
  clock.advance(180_001);
  await flush();
  expect(pending.settled()).toBe(false);
  request.reply(savedView());
  expect(await pending.result).toEqual({ status: "fulfilled", value: savedView() });
  expect(requests).toHaveLength(1);
});

test("out-of-order responses for separate cases do not reuse another case's request or result", async () => {
  const { scope, requests } = fixture();
  const secondScope = { ...scope, workspaceId: "synthetic-case-b", sessionId: "synthetic-session-b" };
  const first = getCiteWorkbench(scope);
  const second = getCiteWorkbench(secondScope);
  expect(requests[0].url).not.toBe(requests[1].url);
  requests[1].reply({ result: null, marks: null });
  expect(await second).toEqual({ result: null, marks: null });
  requests[0].reply(savedView());
  expect(await first).toEqual(savedView());
  expect(requests).toHaveLength(2);
});

test("read and run retain caller cancellation even after the ordinary request deadline", async () => {
  const { scope, requests, clock } = fixture();
  for (const operation of [
    (signal: AbortSignal) => getCiteWorkbench(scope, signal),
    (signal: AbortSignal) => runCiteWorkbench(scope, { kind: "text", title: "合成", text: "合成材料。", expectedReportId: null }, signal),
  ]) {
    const controller = new AbortController();
    const pending = watch(operation(controller.signal));
    clock.advance(30_001); await flush();
    expect(pending.settled()).toBe(false);
    const reason = new DOMException("Synthetic user cancellation", "AbortError");
    controller.abort(reason);
    expect(await pending.result).toEqual({ status: "rejected", reason });
  }
  expect(requests).toHaveLength(2);
});

test("the workbench timeout exemption does not extend to an adjacent ordinary endpoint", async () => {
  const { scope, client, requests, clock } = fixture();
  const pending = watch(client.lexorder(citeWorkbenchPath(scope) + "-preview"));
  clock.advance(9_999); await flush();
  expect(pending.settled()).toBe(false);
  clock.advance(1);
  expect((await pending.result).status).toBe("rejected");
  expect(requests[0].init.signal?.aborted).toBe(true);
  expect(requests).toHaveLength(1);
});

test("a save preserves row encoding and revision while strict input rejects a forged actor", async () => {
  const { scope, requests, clock } = fixture();
  const input = { documentId, reportId, expectedRevision: 7, status: null, note: "合成备注" };
  const pending = watch(saveCiteWorkbenchMark(scope, "row /?#", input));
  expect(requests[0].url).toBe("http://workbench-tests.invalid/lexorder" + citeWorkbenchPath(scope) + "/rows/" + encodeURIComponent("row /?#"));
  expect(requests[0].init.method).toBe("PUT");
  expect(JSON.parse(String(requests[0].init.body))).toEqual(input);
  clock.advance(30_001); await flush();
  expect(pending.settled()).toBe(false);
  const snapshot = { documentId, reportId, marks: [], revisions: [] };
  requests[0].reply(snapshot);
  expect(await pending.result).toEqual({ status: "fulfilled", value: snapshot });
  const forged = { ...input, actor: "assistant" };
  await expect(saveCiteWorkbenchMark(scope, "1", forged)).rejects.toMatchObject({ name: "ZodError" });
  expect(requests).toHaveLength(1);
});

test("a mismatched report/marks response is rejected rather than displayed", async () => {
  const { scope, requests } = fixture();
  const pending = watch(getCiteWorkbench(scope));
  requests[0].reply({ ...savedView(), marks: { documentId, reportId: secondReportId, marks: [], revisions: [] } });
  const result = await pending.result;
  expect(result.status).toBe("rejected");
  if (result.status !== "rejected") throw new Error("Expected schema rejection");
  expect(result.reason).toMatchObject({ name: "ZodError" });
  expect(requests).toHaveLength(1);
});

const fileKinds: ("docx" | "pdf")[] = ["docx", "pdf"];
test.each(fileKinds)("a synthetic %s file is encoded into the existing API contract", async kind => {
  const { scope, requests } = fixture();
  fileReader("load");
  const pending = watch(runCiteWorkbench(scope, { kind, title: "合成文书", file: new File(["synthetic"], "fixture"), expectedReportId: null }));
  await flush();
  expect(JSON.parse(String(requests[0].init.body))).toEqual({ kind, title: "合成文书", base64: "c3ludGhldGlj", expectedReportId: null });
  requests[0].reply(savedView());
  expect((await pending.result).status).toBe("fulfilled");
});

const readFailures: ("error" | "abort" | "invalid")[] = ["error", "abort", "invalid"];
test.each(readFailures)("FileReader %s rejects without sending an incomplete document", async mode => {
  const { scope, requests } = fixture();
  fileReader(mode);
  await expect(runCiteWorkbench(scope, { kind: "pdf", title: "合成文书", file: new File(["synthetic"], "fixture.pdf"), expectedReportId: null }))
    .rejects.toThrow(mode === "abort" ? "文书读取已中断。" : "无法读取所选文书。");
  expect(requests).toHaveLength(0);
});

test("empty and over-limit files fail before a reader or HTTP request is created", async () => {
  const { scope, requests } = fixture();
  for (const file of [new File([], "empty.pdf"), new File([new Uint8Array(CITE_WORKBENCH_MAX_FILE_BYTES + 1)], "oversized.pdf")]) {
    await expect(runCiteWorkbench(scope, { kind: "pdf", title: "合成文书", file, expectedReportId: null })).rejects.toThrow("8 MiB");
  }
  expect(requests).toHaveLength(0);
});

test("export downloads the exact saved identity and releases its temporary URL after the click", async () => {
  const { scope, requests, clock } = fixture();
  const dom = new Window({ url: "http://synthetic-workbench.invalid" });
  replaceGlobal("document", dom.document);
  const clicked: { fileName: string; url: string }[] = [];
  const click = spyOn(dom.HTMLAnchorElement.prototype, "click").mockImplementation(() => {
    const link = document.querySelector("a");
    if (!link) throw new Error("Expected the download anchor to be attached before click");
    clicked.push({ fileName: link.download, url: link.href });
  });
  const createUrl = spyOn(URL, "createObjectURL").mockReturnValue("blob:synthetic-workbench-download");
  const revokeUrl = spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  cleanups.push(() => click.mockRestore(), () => createUrl.mockRestore(), () => revokeUrl.mockRestore());
  const pending = downloadCiteWorkbench(scope, { documentId, reportId, format: "docx" });
  const url = new URL(requests[0].url);
  expect(Object.fromEntries(url.searchParams)).toEqual({ documentId, reportId, format: "docx" });
  expect(url.pathname.endsWith("/cite-check/workbench/export")).toBe(true);
  const bytes = Buffer.from("PK synthetic checklist");
  requests[0].reply({ fileName: "合成核引清单.docx", mimeType: CITE_WORKBENCH_DOCX_MIME, base64: bytes.toString("base64") });
  await pending;
  expect(clicked).toEqual([{ fileName: "合成核引清单.docx", url: "blob:synthetic-workbench-download" }]);
  expect(document.querySelector("a")).toBeNull();
  expect(createUrl).toHaveBeenCalledTimes(1);
  const blob = createUrl.mock.calls[0][0];
  if (!(blob instanceof Blob)) throw new Error("Expected a binary download Blob");
  expect(blob.type).toBe(CITE_WORKBENCH_DOCX_MIME);
  expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array(bytes));
  clock.advance(999);
  expect(revokeUrl).not.toHaveBeenCalled();
  clock.advance(1);
  expect(revokeUrl).toHaveBeenCalledWith("blob:synthetic-workbench-download");
});
