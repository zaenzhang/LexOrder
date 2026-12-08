import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import type { AppItemSyncInput, AppMatterSyncPreview } from "@legalwork/types/lexorder-im-apps";

const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { currentLocale, setLocale } = await import("../src/i18n");
const api = await import("../src/lexorder/notify/apps-client");
const { SingleMatterSyncDialog } = await import("../src/lexorder/notify/single-sync-dialog");
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 15)); }

async function fixture(calendarItemId: string, calendarItemRevision?: number) {
  const originalLocale = currentLocale(); setLocale("zh");
  const preview: AppMatterSyncPreview = { platform: "feishu", workspaceId: "synthetic-case", expectedRevision: 1,
    from: "2026-12-07", through: "2027-01-06", notes: [],
    targets: [{ operation: "event", targetKey: "c".repeat(64), calendarId: "synthetic-calendar", operatorId: "synthetic-operator", assigneeIds: [] }],
    items: ["a", "b"].map(id => ({ sourceId: id.repeat(64), sourceVersion: "d".repeat(64), itemId: id, itemRevision: 1,
      occurrenceId: null, title: "合成事项 " + id, startAt: "2026-12-08T01:00:00Z", endAt: "2026-12-08T02:00:00Z",
      dueAt: "2026-12-08T01:00:00Z", timeZone: "Asia/Shanghai" })),
  };
  const read = spyOn(api, "previewNotifyAppMatterSync").mockResolvedValue(preview);
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const selections: AppItemSyncInput[] = [];
  const closes: boolean[] = [];
  function Demo() {
    const [error, setError] = useState("");
    return <SingleMatterSyncDialog client={createLegalworkServerClient({ baseUrl: "https://synthetic.invalid" })}
      workspaceId="synthetic-case" input={{ platform: "feishu", expectedRevision: 1 }} open busy={false}
      calendarItemId={calendarItemId} calendarItemRevision={calendarItemRevision} error={error} onOpenChange={value => closes.push(value)}
      onConfirm={async input => { selections.push(input); if (selections.length === 1) { setError("所选事项已更改，请刷新预览。"); return false; } setError(""); return true; }} />;
  }
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); read.mockRestore(); host.remove(); setLocale(originalLocale); });
  await act(async () => { root.render(<QueryClientProvider client={cache}><Demo /></QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  const confirm = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "确认同步这一项");
  if (!confirm) throw new Error("Missing confirmation button");
  return { confirm, selections, closes };
}

test("failed single-item confirmation stays open with the selected item and closes only after a receipt", async () => {
  const local = await fixture("b");
  expect(local.confirm.disabled).toBe(false);
  await act(async () => { local.confirm.click(); await settle(); });
  expect(local.closes).toEqual([]);
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("所选事项已更改，请刷新预览。");
  expect(local.selections[0]).toMatchObject({ sourceId: "b".repeat(64), operation: "event", targetKey: "c".repeat(64) });
  await act(async () => { local.confirm.click(); await settle(); });
  expect(local.closes).toEqual([false]);
  expect(local.selections).toHaveLength(2);
  expect(local.selections[1]).toEqual(local.selections[0]);
});

test("an unavailable calendar item requires a new explicit selection", async () => {
  const local = await fixture("removed-item");
  expect(local.confirm.disabled).toBe(true);
  await act(async () => { local.confirm.click(); await settle(); });
  expect(local.selections).toEqual([]);
  expect(local.closes).toEqual([]);
});

test("a calendar entry cannot confirm a different saved revision", async () => {
  const local = await fixture("b", 0);
  expect(local.confirm.disabled).toBe(true);
  expect(document.querySelector('[role="alert"]')?.textContent).toContain("所选事项已更改");
  await act(async () => { local.confirm.click(); await settle(); });
  expect(local.selections).toEqual([]);
});
