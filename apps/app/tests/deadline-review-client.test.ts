import { afterEach, expect, spyOn, test } from "bun:test";
import { DateCandidateSchema } from "@legalwork/types/lexorder-dates";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import { recalculateDeadlineCandidate } from "../src/lexorder/deadlines/deadline-client";

const id = "10000000-0000-4000-8000-000000000001";
function candidate(workspaceId = "synthetic-a", candidateId = id) {
  return DateCandidateSchema.parse({ kind: "candidate", id: candidateId, workspaceId, ruleId: "civil-defense-15d", triggerDate: "2026-12-01", title: "合成期限", due: "2026-12-16", sourceKind: "calculation", sourceId: "20000000-0000-4000-8000-000000000001", dedupeKey: "synthetic", timeZone: "Asia/Shanghai", calendarItemId: null, createdAt: "2026-12-07T08:00:00.000Z", updatedAt: "2026-12-07T08:00:00.000Z", history: [], reviewRequired: false, reviewReason: null, matterSnapshot: { version: 1, workspaceId, forum: "cn-mainland", forumDetails: { kind: "court" } } });
}
const client = createLegalworkServerClient({ baseUrl: "http://synthetic-deadline.invalid" });
let restore = () => {};
afterEach(() => restore());

test("recalculation sends the explicitly reviewed rule and date to the selected matter and candidate", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: "calculated", candidate: candidate(), warnings: ["合成资料待核"] }));
  restore = () => fetch.mockRestore();
  const result = await recalculateDeadlineCandidate(client, "synthetic-a", id, { ruleId: "civil-defense-15d", triggerDate: "2026-12-01" });
  expect(result.status).toBe("calculated");
  expect(String(fetch.mock.calls[0]?.[0])).toContain(`/lexorder/workspace/synthetic-a/deadline/candidates/${id}/recalculate`);
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ ruleId: "civil-defense-15d", triggerDate: "2026-12-01" });
});

test("a recalculation response for a different matter or candidate cannot replace the selected row", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: "calculated", candidate: candidate("synthetic-b"), warnings: [] }));
  restore = () => fetch.mockRestore();
  await expect(recalculateDeadlineCandidate(client, "synthetic-a", id, { ruleId: "civil-defense-15d", triggerDate: "2026-12-01" })).rejects.toThrow("未对应当前案件候选");
  fetch.mockResolvedValue(Response.json({ status: "calculated", candidate: candidate("synthetic-a", "10000000-0000-4000-8000-000000000002"), warnings: [] }));
  await expect(recalculateDeadlineCandidate(client, "synthetic-a", id, { ruleId: "civil-defense-15d", triggerDate: "2026-12-01" })).rejects.toThrow("未对应当前案件候选");
});

test("a pending-facts response remains pending without fabricating a calculated candidate", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: "needs_information", message: "请核对送达日期", missingFacts: ["起算日期"] }));
  restore = () => fetch.mockRestore();
  expect(await recalculateDeadlineCandidate(client, "synthetic-a", id, { ruleId: "civil-defense-15d", triggerDate: "2026-12-01" })).toEqual({ status: "needs_information", message: "请核对送达日期", missingFacts: ["起算日期"] });
});
