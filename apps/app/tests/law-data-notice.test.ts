import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { invalidateLawDataQueries } from "../src/react-app/kernel/sync-events";
import { lawDataUpdateName } from "../src/react-app/domains/session/sidebar/sidebar-law-data-badge";

test("a law data change re-reads statute, case and practice data and the deadline calendar, not other calendars", () => {
  const cache = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const base = "http://fixture.test";
  const keys = {
    statutes: ["lexorder-statute-read", base, "t-1"],
    cases: ["lexorder-cases", base, "search"],
    status: ["lexorder-law-data", base, "status"],
    templates: ["lexorder-resource-catalog", base],
    deadlines: ["calendar", base, "workspace-1", "lexorder-deadlines"],
    events: ["calendar", base, "workspace-1", "events"],
    unrelated: ["project-notes", base],
  };
  for (const key of Object.values(keys)) cache.setQueryData(key, "cached");
  invalidateLawDataQueries(cache);
  const invalidated = Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, cache.getQueryState(key)?.isInvalidated]));
  expect(invalidated).toEqual({ statutes: true, cases: true, status: true, templates: true, deadlines: true, events: false, unrelated: false });
  cache.clear();
});

test("the notice names local packs by region and others by their title before a bracketed note", () => {
  expect(lawDataUpdateName({ title: "广东省地方性法规", region: "广东省" })).toBe("广东省");
  expect(lawDataUpdateName({ title: "全国性法律法规（2026.12.12）" })).toBe("全国性法律法规");
  expect(lawDataUpdateName({ title: "Bundesrecht (RIS)" })).toBe("Bundesrecht");
  expect(lawDataUpdateName({ title: "（无名）" })).toBe("（无名）");
});
