import "./fixtures/browser-dom";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";
import {
  caseToolRoute, isBoundCaseToolContext, isCaseToolWorkspace, openCaseTool, requestCaseTool, requestCaseToolFile,
  resumableCaseTool, sameCaseToolTarget, setActiveCaseTool, updateCaseToolEntry, useCaseTools,
  type ActiveCaseTool, type CaseTool, type CaseToolContext, type CaseToolOrigin,
  type CaseToolRequest, type CaseToolScope,
} from "../src/lexorder/case-tools";
import { caseToolWorkspaceFromPath, projectViewFromPath } from "../src/react-app/shell/workspace-routes";

const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "entry-test", hostToken: "entry-test-host" });
const origin: CaseToolOrigin = { href: "/workspace/project-a/tools", triggerId: "tool-card" };
const routedTools: CaseTool[] = ["evidence", "chronology", "redaction", "draft", "cite", "sms"];
const documentA = { path: "文书/合成 A.md", expectedSha256: "a".repeat(64) };

function reset() {
  useCaseTools.setState({ request: null, active: null, file: null, entries: [] });
}
beforeEach(reset);
afterEach(reset);

function scopeFor(context: CaseToolContext = {}, endpoint = client): CaseToolScope {
  return { ...context, projectId: context.projectId ?? "project-a", workspaceId: context.workspaceId ?? "matter-a", client: endpoint };
}
function prepare(tool: CaseTool, context: CaseToolContext = {}, intent: CaseToolRequest["intent"] = "open", source = origin, scope = scopeFor(context)) {
  requestCaseTool(tool, { projectId: scope.projectId, workspaceId: scope.workspaceId,
    serverUrl: scope.client.baseUrl, credentialScope: scope.client.credentialScope, ...context }, source, intent);
  const request = useCaseTools.getState().request;
  if (!request) throw new Error("Synthetic tool request was not created");
  return { request, scope };
}
function enter(tool: CaseTool, context: CaseToolContext = {}, intent: CaseToolRequest["intent"] = "open", source = origin, scope = scopeFor(context)): ActiveCaseTool {
  const prepared = prepare(tool, context, intent, source, scope);
  expect(openCaseTool(prepared.request, prepared.scope)).toBe(true);
  const active = useCaseTools.getState().active;
  if (!active) throw new Error("Synthetic tool entry was not opened");
  return active;
}

test("all six matter tools have real independent routes and retained entries", () => {
  const entries = routedTools.map(tool => enter(tool, tool === "cite" ? { sessionId: "session-a" } : {}));
  expect(useCaseTools.getState().entries.map(entry => entry.id)).toEqual(entries.map(entry => entry.id));
  expect(new Set(entries.map(entry => entry.id)).size).toBe(6);
  for (const entry of entries) {
    const route = caseToolRoute(entry.tool, entry.scope);
    const url = new URL(route, "https://synthetic.invalid");
    expect(isCaseToolWorkspace(entry.tool)).toBe(true);
    expect(url.pathname).toBe("/workspace/project-a/tools/" + entry.tool);
    expect(caseToolWorkspaceFromPath(url.pathname)).toBe(entry.tool);
    expect(projectViewFromPath(url.pathname)).toBe("tools");
  }
});

test("native review retains its existing reviews route without adding a parallel tool entry", () => {
  const chronology = enter("chronology");
  const review = enter("review", { reviewId: "review/合成 A" });
  const url = new URL(caseToolRoute("review", review.scope), "https://synthetic.invalid");
  expect(url.pathname).toBe("/workspace/project-a/reviews");
  expect(url.searchParams.get("review")).toBe("review/合成 A");
  expect(isCaseToolWorkspace("review")).toBe(false);
  expect(caseToolWorkspaceFromPath(url.pathname)).toBeUndefined();
  expect(projectViewFromPath(url.pathname)).toBe("reviews");
  expect(useCaseTools.getState().entries.map(entry => entry.id)).toEqual([chronology.id]);
});

test("generic reopening resumes the current saved context and stable entry id while updating the return origin", () => {
  const first = enter("cite", { sessionId: "session-a", document: documentA });
  updateCaseToolEntry(first.id, entry => ({ ...entry, scope: { ...entry.scope, document: undefined, reportId: "report-current" } }));
  enter("chronology");
  const newOrigin: CaseToolOrigin = { href: "/workspace/project-a/session/session-b", triggerId: "new-origin", practice: true };
  const refreshedClient = createLegalworkServerClient({ baseUrl: client.baseUrl, token: "entry-test", hostToken: "entry-test-host" });
  // A citation check belongs to its chat, so reopening names the chat.
  const prepared = prepare("cite", { sessionId: "session-a" }, "open", newOrigin, scopeFor({ sessionId: "session-a" }, refreshedClient));
  expect(resumableCaseTool(prepared.request, prepared.scope)?.id).toBe(first.id);
  expect(openCaseTool(prepared.request, prepared.scope)).toBe(true);
  const resumed = useCaseTools.getState().active;
  expect(resumed?.id).toBe(first.id);
  expect(resumed?.scope.sessionId).toBe("session-a");
  expect(resumed?.scope.reportId).toBe("report-current");
  expect(resumed?.scope.document).toBeUndefined();
  expect(resumed?.scope.client === refreshedClient).toBe(true);
  expect(resumed?.origin).toEqual(newOrigin);
  expect(useCaseTools.getState().entries).toHaveLength(2);
  expect(useCaseTools.getState().entries.at(-1)?.origin).toEqual(newOrigin);
});

test("returning to the directory clears the active handoff while preserving the resumable tool instance", () => {
  const first = enter("evidence");
  expect(requestCaseToolFile(first.scope, { kind: "file", name: "合成.txt", path: "材料/合成.txt" }, first.id)).toBe(true);
  setActiveCaseTool(null, { request: null, file: null });
  expect(useCaseTools.getState().active).toBeNull();
  expect(useCaseTools.getState().file).toBeNull();
  expect(useCaseTools.getState().entries.map(entry => entry.id)).toEqual([first.id]);
  expect(enter("evidence").id).toBe(first.id);
});

test("an exact route without a report or document opens an independent empty target and can return to the historical entry", () => {
  const manuscript = enter("cite", { sessionId: "session-a", document: documentA });
  const historical = enter("cite", { sessionId: "session-a", reportId: "report-a" });
  const empty = enter("cite", { sessionId: "session-a" }, "route");
  expect(empty.id).not.toBe(historical.id);
  expect(empty.id).not.toBe(manuscript.id);
  expect(empty.scope.reportId).toBeUndefined();
  expect(empty.scope.document).toBeUndefined();
  expect(useCaseTools.getState().entries.find(entry => entry.id === historical.id)?.scope.reportId).toBe("report-a");
  expect(useCaseTools.getState().entries.find(entry => entry.id === manuscript.id)?.scope.document).toEqual(documentA);
  const returned = enter("cite", { sessionId: "session-a", reportId: "report-a" }, "route");
  expect(returned.id).toBe(historical.id);
  expect(useCaseTools.getState().entries).toHaveLength(3);
});

test("explicit manuscript paths, fixed versions, reports and owning sessions never reuse another target", () => {
  const targets: CaseToolContext[] = [
    { sessionId: "session-a", document: documentA },
    { sessionId: "session-a", document: { ...documentA, expectedSha256: "b".repeat(64) } },
    { sessionId: "session-a", document: { path: "文书/合成 B.md", expectedSha256: documentA.expectedSha256 } },
    { sessionId: "session-a", reportId: "report-a" },
    { sessionId: "session-a", reportId: "report-b" },
    { sessionId: "session-b", reportId: "report-a" },
  ];
  const entries = targets.map(context => enter("cite", context));
  expect(new Set(entries.map(entry => entry.id)).size).toBe(targets.length);
  for (const [index, target] of targets.entries()) {
    const resumed = enter("cite", target, "route");
    expect(resumed.id).toBe(entries[index]?.id);
    expect(resumed.scope.sessionId).toBe(target.sessionId);
    expect(resumed.scope.reportId).toBe(target.reportId);
    expect(resumed.scope.document).toEqual(target.document);
    const url = new URL(caseToolRoute("cite", resumed.scope), "https://synthetic.invalid");
    expect(url.searchParams.get("report")).toBe(target.reportId ?? null);
    expect(url.searchParams.get("file")).toBe(target.document?.path ?? null);
    expect(url.searchParams.get("sha256")).toBe(target.document?.expectedSha256 ?? null);
  }
  expect(useCaseTools.getState().entries).toHaveLength(targets.length);
});

test("a generic session-bound card resumes only that session rather than the most recently viewed other session", () => {
  const first = enter("cite", { sessionId: "session-a", reportId: "report-a" });
  enter("cite", { sessionId: "session-b", reportId: "report-b" });
  const resumed = enter("cite", { sessionId: "session-a" });
  expect(resumed.id).toBe(first.id);
  expect(resumed.scope.reportId).toBe("report-a");
  expect(resumed.scope.sessionId).toBe("session-a");
});

test("exact SMS and candidate links stay independent and an empty SMS route does not inherit a previous candidate", () => {
  const first = enter("sms", { smsId: "sms-a", candidateId: "candidate-a" });
  const sibling = enter("sms", { smsId: "sms-a", candidateId: "candidate-b" });
  const other = enter("sms", { smsId: "sms-b", candidateId: "candidate-a" });
  const empty = enter("sms", {}, "route");
  expect(new Set([first.id, sibling.id, other.id, empty.id]).size).toBe(4);
  expect(empty.scope.smsId).toBeUndefined();
  expect(empty.scope.candidateId).toBeUndefined();
  const resumed = enter("sms", { smsId: "sms-a", candidateId: "candidate-a" }, "route");
  expect(resumed.id).toBe(first.id);
  const url = new URL(caseToolRoute("sms", resumed.scope), "https://synthetic.invalid");
  expect(url.searchParams.get("sms")).toBe("sms-a");
  expect(url.searchParams.get("candidate")).toBe("candidate-a");
});

test("two explicit new SMS texts retain independent input instances before either has a saved message id", () => {
  const first = enter("sms", { smsText: "合成短信甲：请于2026年12月10日到庭。" });
  const second = enter("sms", { smsText: "合成短信乙：请于2026年12月11日提交材料。" });
  expect(second.id).not.toBe(first.id);
  expect(useCaseTools.getState().entries.find(entry => entry.id === first.id)?.scope.smsText).toBe(first.scope.smsText);
  expect(useCaseTools.getState().entries.find(entry => entry.id === second.id)?.scope.smsText).toBe(second.scope.smsText);
  expect(enter("sms", { smsText: first.scope.smsText }).id).toBe(first.id);
  const url = new URL(caseToolRoute("sms", second.scope), "https://synthetic.invalid");
  expect(url.pathname).toBe("/workspace/project-a/tools/sms");
  expect(url.search).toBe("");
});

test("stale preparation cannot replace the latest request or acquire its tool entry", () => {
  const stale = prepare("draft", { document: documentA });
  const current = prepare("chronology");
  expect(openCaseTool(stale.request, stale.scope)).toBe(false);
  expect(useCaseTools.getState().request?.id).toBe(current.request.id);
  expect(useCaseTools.getState().entries).toHaveLength(0);
  expect(openCaseTool(current.request, current.scope)).toBe(true);
  expect(useCaseTools.getState().active?.id).toBe(current.request.id);
  expect(requestCaseToolFile(stale.scope, { kind: "file", name: "旧稿.md", path: documentA.path }, stale.request.id)).toBe(false);
  expect(useCaseTools.getState().file).toBeNull();
});

test("retained entries cannot resume across a changed matter, server, token or host credential", () => {
  const first = enter("chronology");
  const scopes = [
    scopeFor({ projectId: "project-b" }), scopeFor({ workspaceId: "matter-b" }),
    scopeFor({}, createLegalworkServerClient({ baseUrl: "https://another.synthetic.invalid", token: "entry-test", hostToken: "entry-test-host" })),
    scopeFor({}, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "other-token", hostToken: "entry-test-host" })),
    scopeFor({}, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "entry-test", hostToken: "other-host" })),
  ];
  for (const scope of scopes) {
    const prepared = prepare("chronology", {}, "open", origin, scope);
    expect(resumableCaseTool(prepared.request, prepared.scope)).toBeUndefined();
    expect(openCaseTool(prepared.request, prepared.scope)).toBe(true);
    expect(useCaseTools.getState().active?.id).not.toBe(first.id);
  }
  expect(useCaseTools.getState().entries).toHaveLength(6);
});

test("a bound request rejects credential substitution and blocked entries cannot resume or accept file results", () => {
  const first = enter("evidence");
  const prepared = prepare("evidence");
  const wrongCredential = scopeFor({}, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "wrong-credential" }));
  expect(openCaseTool(prepared.request, wrongCredential)).toBe(false);
  expect(useCaseTools.getState().active?.id).toBe(first.id);
  updateCaseToolEntry(first.id, entry => ({ ...entry, blocked: true }));
  let updated = false;
  updateCaseToolEntry(first.id, entry => { updated = true; return { ...entry, blocked: false }; });
  expect(updated).toBe(false);
  expect(requestCaseToolFile(first.scope, { kind: "file", name: "材料.txt", path: "材料/材料.txt" }, first.id)).toBe(false);
  expect(useCaseTools.getState().file).toBeNull();
  const resumed = enter("evidence");
  expect(resumed.id).not.toBe(first.id);
  expect(useCaseTools.getState().entries.find(entry => entry.id === first.id)?.blocked).toBe(true);
});

test("the current action id alone does not authorize file handoff from another matter or credential scope", () => {
  const current = enter("evidence");
  const otherScopes = [
    scopeFor({ projectId: "project-b" }), scopeFor({ workspaceId: "matter-b" }),
    scopeFor({}, createLegalworkServerClient({ baseUrl: "https://another.synthetic.invalid", token: "entry-test", hostToken: "entry-test-host" })),
    scopeFor({}, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "other-token", hostToken: "entry-test-host" })),
    scopeFor({}, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "entry-test", hostToken: "other-host" })),
  ];
  for (const scope of otherScopes) {
    expect(requestCaseToolFile(scope, { kind: "file", name: "同名.txt", path: "材料/同名.txt" }, current.id)).toBe(false);
    expect(useCaseTools.getState().file).toBeNull();
    expect(useCaseTools.getState().active?.id).toBe(current.id);
  }
});

test("a hidden entry may update its own saved context but its late file handoff cannot steal the active tool", () => {
  const first = enter("draft");
  const current = enter("sms", { smsId: "sms-current" });
  updateCaseToolEntry(first.id, entry => ({ ...entry, scope: { ...entry.scope, document: documentA } }));
  expect(useCaseTools.getState().active?.id).toBe(current.id);
  expect(useCaseTools.getState().entries.find(entry => entry.id === first.id)?.scope.document).toEqual(documentA);
  expect(requestCaseToolFile(first.scope, { kind: "file", name: "合成 A.md", path: documentA.path }, first.id)).toBe(false);
  expect(useCaseTools.getState().active?.id).toBe(current.id);
  expect(useCaseTools.getState().file).toBeNull();
  const resumed = enter("draft");
  expect(resumed.id).toBe(first.id);
  expect(resumed.scope.document).toEqual(documentA);
  expect(requestCaseToolFile(resumed.scope, { kind: "file", name: "合成 A.md", path: documentA.path }, resumed.id, "exact-receipt")).toBe(true);
  expect(useCaseTools.getState().file?.focusTargetId).toBe("exact-receipt");
});

const chronologyViewA = "660d116c-28cd-4303-9c2c-c89c63960693", chronologyViewB = "c1bf93b0-cf9d-4c0f-bf04-780a78301358";
const chronologyEventA = "c".repeat(64), chronologyEventB = "d".repeat(64);

test("the chronology card always resumes its manager, while detail return actions retain that same manager instance", () => {
  const manager = enter("chronology");
  const detailOrigin: CaseToolOrigin = { href: caseToolRoute("chronology", manager.scope), triggerId: "manager-open-all", returnAction: manager };
  const all = enter("chronology", { chronologyViewId: "all" }, "open", detailOrigin);
  const topic = enter("chronology", { chronologyViewId: chronologyViewA }, "open", { ...detailOrigin, triggerId: "manager-open-topic" });
  expect(all.id).not.toBe(manager.id); expect(topic.id).not.toBe(manager.id); expect(topic.id).not.toBe(all.id);
  expect(all.origin.returnAction?.id).toBe(manager.id); expect(topic.origin.returnAction?.id).toBe(manager.id);
  setActiveCaseTool(topic.origin.returnAction ?? null);
  expect(useCaseTools.getState().active?.id).toBe(manager.id);
  expect(enter("chronology", { chronologyViewId: chronologyViewA }).id).toBe(topic.id);
  const reopened = enter("chronology", {}, "open", { href: "/home?project=project-a", triggerId: "home-chronology" });
  expect(reopened.id).toBe(manager.id); expect(reopened.scope.chronologyViewId).toBeUndefined();
  expect(reopened.origin.triggerId).toBe("home-chronology");
  expect(useCaseTools.getState().entries).toHaveLength(3);
  expect(useCaseTools.getState().entries.find(entry => entry.id === all.id)?.scope.chronologyViewId).toBe("all");
  expect(new URL(caseToolRoute("chronology", reopened.scope), "https://synthetic.invalid").searchParams.has("timeline")).toBe(false);
});

test("chronology view, landing filter, selected fact and session each identify an independent exact target", () => {
  const targets: CaseToolContext[] = [
    {}, { chronologyViewId: "all" }, { chronologyViewId: chronologyViewA }, { chronologyViewId: chronologyViewB },
    { chronologyViewId: chronologyViewA, chronologyShow: "review" },
    { chronologyViewId: chronologyViewA, chronologyShow: "undated" },
    { chronologyViewId: chronologyViewA, chronologyShow: "outside" },
    { chronologyViewId: chronologyViewA, chronologyShow: "key" },
    { chronologyViewId: chronologyViewA, chronologyShow: "review", chronologyEventId: chronologyEventA },
    { chronologyViewId: chronologyViewA, chronologyShow: "review", chronologyEventId: chronologyEventB },
    { chronologyViewId: chronologyViewA, sessionId: "session-a" },
    { chronologyViewId: chronologyViewA, sessionId: "session-b" },
  ];
  const entries = targets.map(target => enter("chronology", target));
  expect(new Set(entries.map(entry => entry.id)).size).toBe(targets.length);
  for (const [index, target] of targets.entries()) {
    expect(enter("chronology", target, "route").id).toBe(entries[index]?.id);
    for (const [otherIndex, other] of targets.entries()) expect(sameCaseToolTarget(target, other)).toBe(index === otherIndex);
  }
  expect(useCaseTools.getState().entries).toHaveLength(targets.length);
});

test("generic chronology cards keep their session and create a manager when only details exist", () => {
  const detail = enter("chronology", { chronologyViewId: "all", sessionId: "session-a" });
  const managerA = enter("chronology", { sessionId: "session-a" });
  expect(managerA.id).not.toBe(detail.id); expect(managerA.scope.chronologyViewId).toBeUndefined();
  const managerB = enter("chronology", { sessionId: "session-b" });
  expect(managerB.id).not.toBe(managerA.id);
  enter("chronology", { chronologyViewId: chronologyViewA, sessionId: "session-a" });
  expect(enter("chronology", { sessionId: "session-a" }).id).toBe(managerA.id);
  expect(enter("chronology", { sessionId: "session-b" }).id).toBe(managerB.id);
});

test("chronology routes encode only stable target identifiers, never raw SMS text, and empty routes stay managers", () => {
  const context: CaseToolContext = { chronologyViewId: chronologyViewA, chronologyShow: "review", chronologyEventId: chronologyEventA,
    sessionId: "session-a", smsText: "不得放入URL的合成短信正文" };
  const detail = enter("chronology", context), url = new URL(caseToolRoute("chronology", detail.scope), "https://synthetic.invalid");
  expect(url.pathname).toBe("/workspace/project-a/tools/chronology");
  expect([...url.searchParams.entries()]).toEqual([["session", "session-a"], ["timeline", chronologyViewA], ["show", "review"], ["event", chronologyEventA]]);
  expect(decodeURIComponent(url.href)).not.toContain(context.smsText);
  const manager = enter("chronology", {}, "route");
  expect(manager.id).not.toBe(detail.id); expect(manager.scope.chronologyViewId).toBeUndefined();
  expect(caseToolRoute("chronology", manager.scope)).toBe("/workspace/project-a/tools/chronology");
  expect(isBoundCaseToolContext({ chronologyViewId: chronologyViewA })).toBe(true);
  expect(isBoundCaseToolContext({ chronologyShow: "review" })).toBe(true);
  expect(isBoundCaseToolContext({ chronologyEventId: chronologyEventA })).toBe(true);
  const otherTool = new URL(caseToolRoute("evidence", detail.scope), "https://synthetic.invalid");
  expect(otherTool.searchParams.has("timeline")).toBe(false); expect(otherTool.searchParams.has("show")).toBe(false); expect(otherTool.searchParams.has("event")).toBe(false);
});

test("the same chronology view cannot resume through a changed case, server, token, host credential or blocked entry", () => {
  const target: CaseToolContext = { chronologyViewId: chronologyViewA, chronologyShow: "review", chronologyEventId: chronologyEventA, sessionId: "session-a" };
  const first = enter("chronology", target);
  const scopes = [
    scopeFor({ ...target, projectId: "project-b" }), scopeFor({ ...target, workspaceId: "matter-b" }),
    scopeFor(target, createLegalworkServerClient({ baseUrl: "https://another.synthetic.invalid", token: "entry-test", hostToken: "entry-test-host" })),
    scopeFor(target, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "other-token", hostToken: "entry-test-host" })),
    scopeFor(target, createLegalworkServerClient({ baseUrl: client.baseUrl, token: "entry-test", hostToken: "other-host" })),
  ];
  for (const scope of scopes) {
    const prepared = prepare("chronology", target, "open", origin, scope);
    expect(resumableCaseTool(prepared.request, prepared.scope)).toBeUndefined();
    expect(openCaseTool(prepared.request, prepared.scope)).toBe(true);
    expect(useCaseTools.getState().active?.id).not.toBe(first.id);
  }
  updateCaseToolEntry(first.id, entry => ({ ...entry, blocked: true }));
  expect(enter("chronology", target).id).not.toBe(first.id);
});

test("a stale chronology detail preparation and its file handoff cannot replace the newer manager", () => {
  const stale = prepare("chronology", { chronologyViewId: chronologyViewA, chronologyEventId: chronologyEventA });
  const current = prepare("chronology");
  expect(openCaseTool(stale.request, stale.scope)).toBe(false);
  expect(openCaseTool(current.request, current.scope)).toBe(true);
  const manager = useCaseTools.getState().active;
  expect(manager?.scope.chronologyViewId).toBeUndefined();
  expect(requestCaseToolFile(stale.scope, { kind: "file", name: "来源.txt", path: "材料/来源.txt" }, stale.request.id)).toBe(false);
  expect(useCaseTools.getState().active?.id).toBe(manager?.id); expect(useCaseTools.getState().file).toBeNull();
});
