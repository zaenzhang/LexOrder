import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { createLegalworkServerClient, type LegalworkServerClient } from "../src/app/lib/legalwork-server";
import { deadlineLegalContextKey } from "../src/lexorder/deadlines/deadline-client";
import { personalLegalPreferenceKey } from "../src/lexorder/personal-preferences-client";
import { useResourceCatalog } from "../src/lexorder/resource-catalog-client";

function renderScope(cache: QueryClient, client: LegalworkServerClient, workspaceId?: string) {
  function Scope() {
    const { recommended } = useResourceCatalog(client, workspaceId, "recommended");
    return <p>{recommended.join(",")}</p>;
  }
  return renderToStaticMarkup(<QueryClientProvider client={cache}><Scope /></QueryClientProvider>);
}

test("resource recommendations keep server and credential scopes separate", () => {
  const cache = new QueryClient();
  const first = createLegalworkServerClient({ baseUrl: "https://synthetic-a.example", token: "synthetic-a" });
  const second = createLegalworkServerClient({ baseUrl: "https://synthetic-b.example", token: "synthetic-b" });
  cache.setQueryData(personalLegalPreferenceKey(first), { forum: "DE" });
  cache.setQueryData(personalLegalPreferenceKey(second), { forum: "cn-mainland" });
  expect(renderScope(cache, first)).toBe("<p>DE</p>");
  expect(renderScope(cache, second)).toBe("<p>cn-mainland</p>");
  cache.clear();
});

test("an existing unset matter does not adopt the personal region", () => {
  const cache = new QueryClient();
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.example", token: "synthetic" });
  cache.setQueryData(personalLegalPreferenceKey(client), { forum: "DE" });
  cache.setQueryData(deadlineLegalContextKey(client, "synthetic-unset"), {
    context: { version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [],
  });
  expect(renderScope(cache, client, "synthetic-unset")).toBe("<p></p>");
  cache.clear();
});

test("matter governing law precedes its forum and does not change the no-matter recommendation", () => {
  const cache = new QueryClient();
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.example", token: "synthetic" });
  cache.setQueryData(personalLegalPreferenceKey(client), { forum: "DE" });
  cache.setQueryData(deadlineLegalContextKey(client, "synthetic-mixed"), {
    context: { version: 1, forum: "DE", governingLaw: ["cn-mainland"], comparative: ["FR"], asOf: null, history: [] }, calculationsNeedingReview: [],
  });
  expect(renderScope(cache, client, "synthetic-mixed")).toBe("<p>cn-mainland,DE,FR</p>");
  expect(renderScope(cache, client)).toBe("<p>DE</p>");
  cache.clear();
});
