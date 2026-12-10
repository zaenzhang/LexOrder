import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import type { DestinationsView } from "@legalwork/types/lexorder-destinations";
import { destinationsQuery, type DestinationSelection } from "../src/lexorder/destinations-client";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { DestinationChip } = await import("../src/lexorder/destination-chip");
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 20)); }
const view: DestinationsView = {
  schemaVersion: 1, generatedAt: "2026-12-08T09:00:00Z", workspaceId: "synthetic-case", currentModel: null,
  destinations: [{ id: "synthetic-search", channel: "web-search", channelLabel: "网页搜索", label: "合成已有配置", domain: "configured.example.invalid",
    locality: "remote", region: null, regionBasis: null, dataTypes: ["合成关键词"], state: "configured", note: null, providerId: null, modelId: null, variantId: null }],
  storage: [], sandbox: { releaseDefault: { enabled: false, networkMode: "allow" }, current: { enabled: false, networkMode: "allow" }, note: null }, notices: [],
};
const noModels: { name: string; model: DestinationSelection["model"] }[] = [
  { name: "empty composer placeholder", model: { providerID: "", modelID: "" } },
  { name: "absent model", model: undefined },
  { name: "missing provider", model: { providerID: "", modelID: "synthetic-model" } },
  { name: "missing model", model: { providerID: "synthetic-provider", modelID: "" } },
  { name: "blank identifiers", model: { providerID: "  ", modelID: "  " } },
];
function clientFixture() {
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: "synthetic-host" });
  const requests = spyOn(client, "lexorder").mockResolvedValue(view);
  cleanups.push(async () => { requests.mockRestore(); });
  return { client, requests };
}
async function render(model: DestinationSelection["model"]) {
  const local = clientFixture(), host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host), cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); host.remove(); });
  await act(async () => { root.render(<QueryClientProvider client={cache}><DestinationChip client={local.client} workspaceId="synthetic-case" model={model} modelVariant="" /></QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  return { ...local, cache, host };
}

test("absent, partial and empty model selections omit every model parameter and share the unselected query key", async () => {
  const { client, requests } = clientFixture();
  const baseline = destinationsQuery(client, { workspaceId: "synthetic-case" }).queryKey;
  for (const { model } of noModels) {
    const query = destinationsQuery(client, { workspaceId: "synthetic-case", model, modelVariant: "" });
    await query.queryFn({ signal: new AbortController().signal });
    expect(requests.mock.calls.at(-1)?.[0]).toBe("/destinations?workspaceId=synthetic-case");
    expect(query.queryKey).toEqual(baseline);
  }
});

for (const { name, model } of noModels) test(`${name} shows no selected model and does not request or poll model destinations`, async () => {
  const local = await render(model);
  expect(local.host.textContent).toContain("尚未选择模型");
  expect(local.requests).not.toHaveBeenCalled();
  await act(async () => { await local.cache.refetchQueries({ type: "active" }); await settle(); });
  expect(local.requests).not.toHaveBeenCalled();
});

test("opening unselected model details still reads existing workspace configuration without empty model parameters", async () => {
  const local = await render({ providerID: "", modelID: "" });
  expect(local.requests).not.toHaveBeenCalled();
  const button = local.host.querySelector<HTMLButtonElement>("button");
  if (!button) throw new Error("Missing destination chip");
  await act(async () => { button.click(); await settle(); });
  await act(async () => { await settle(); });
  expect(local.requests).toHaveBeenCalledTimes(1);
  expect(local.requests.mock.calls[0][0]).toBe("/destinations?workspaceId=synthetic-case");
  expect(document.body.textContent).toContain("configured.example.invalid");
  expect(local.host.textContent).toContain("尚未选择模型");
});

test("valid model selections preserve explicit variant clearing and named variants", async () => {
  const { client, requests } = clientFixture();
  for (const modelVariant of [undefined, null, "", "careful"]) {
    const query = destinationsQuery(client, { workspaceId: "synthetic-case", model: { providerID: "synthetic-provider", modelID: "synthetic-model" }, modelVariant });
    await query.queryFn({ signal: new AbortController().signal });
    const suffix = modelVariant === undefined ? "" : "&variantId=" + (modelVariant ?? "");
    expect(requests.mock.calls.at(-1)?.[0]).toBe("/destinations?workspaceId=synthetic-case&providerId=synthetic-provider&modelId=synthetic-model" + suffix);
  }
});

test("a valid selected model still reads its own destination without borrowing another configured channel", async () => {
  const local = await render({ providerID: "synthetic-provider", modelID: "synthetic-model" });
  expect(local.requests).toHaveBeenCalledTimes(1);
  expect(local.requests.mock.calls[0][0]).toBe("/destinations?workspaceId=synthetic-case&providerId=synthetic-provider&modelId=synthetic-model&variantId=");
  expect(local.host.textContent).toContain("发送去向未确认");
  expect(local.host.textContent).not.toContain("configured.example.invalid");
});
