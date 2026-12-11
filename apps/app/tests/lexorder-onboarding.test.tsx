import { afterAll, afterEach, expect, mock, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { LocalPreferences, OnboardingStage } from "../src/react-app/kernel/local-provider";
import type { OfficeAddinStatus } from "@legalwork/types/desktop-ipc";
import type { PersonalLegalPreferenceView } from "@legalwork/types/lexorder-personal-preferences";

const dom = new Window({ url: "http://synthetic-onboarding.invalid" });
const restoreGlobals: (() => void)[] = [];
for (const [name, value] of Object.entries({
  window: dom, document: dom.document, navigator: dom.navigator,
  HTMLElement: dom.HTMLElement, HTMLInputElement: dom.HTMLInputElement,
  HTMLTextAreaElement: dom.HTMLTextAreaElement, HTMLButtonElement: dom.HTMLButtonElement,
  Node: dom.Node, Element: dom.Element, Document: dom.Document, DocumentFragment: dom.DocumentFragment,
  Text: dom.Text, SVGElement: dom.SVGElement, ShadowRoot: dom.ShadowRoot,
  Event: dom.Event, MouseEvent: dom.MouseEvent, CustomEvent: dom.CustomEvent,
  FocusEvent: dom.FocusEvent, InputEvent: dom.InputEvent, KeyboardEvent: dom.KeyboardEvent, PointerEvent: dom.PointerEvent,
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
const { personalLegalPreferenceKey } = await import("../src/lexorder/personal-preferences-client");
const { LexorderSetup, LexorderWelcome } = await import("../src/lexorder/onboarding/setup-steps");
const { beginSetup, cancelSetup } = await import("../src/lexorder/onboarding/setup-state");
const { nextOnboardingStage, onboardingProgress, previousOnboardingStage } = await import("../src/react-app/domains/onboarding/onboarding-steps");
const { openTrialCase } = await import("../src/lexorder/onboarding/trial-case-client");

const initial: LocalPreferences = {
  showCosts: false, showThinking: false, showThinkingChosen: false, showThinkingDefaultVersion: 2,
  hideAppMode: "recording", modelVariant: null, defaultModel: null, selectedAgent: null, releaseChannel: "stable",
  featureFlags: { microsandboxCreateSandbox: true }, hasCompletedOnboarding: true, onboardingStage: "done",
  onboardingReturnStage: null, preferredOfficeEditor: null, researchCountry: "DE", analyticsEnabled: false, fusionModels: [],
  trialPracticePending: null,
};
const savedGermany: PersonalLegalPreferenceView = { forum: "DE", hasOwnForum: true, source: "personal", revision: 7, writable: true, reason: null };
const office: OfficeAddinStatus = { supported: true, platform: "win32", toolAvailable: true, enabled: true, port: 4191,
  listenerRunning: true, portMovedFrom: null, installedAt: null, certPresent: true, certTrusted: true, caFingerprint: null,
  paneBundlePresent: true, apps: [{ id: "word", label: "Word", installed: true, enabled: false, manifestInstalled: false }] };
const cleanup: (() => Promise<void>)[] = [];
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });
afterAll(() => { setLocale(previousLocale); for (const fn of restoreGlobals.reverse()) fn(); void dom.happyDOM.abort(); });

function button(text: string, parent: ParentNode = document) {
  const element = [...parent.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === text);
  if (!element) throw new Error("Missing button: " + text);
  return element;
}
async function click(text: string) { await act(async () => { button(text).click(); await settle(); }); }
async function waitFor(check: () => boolean) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() >= deadline) throw new Error("Onboarding did not finish loading: " + document.body.textContent);
    await act(async () => { await settle(); });
  }
}
async function choose(label: string) {
  const trigger = document.querySelector<HTMLButtonElement>('[role="combobox"]');
  if (!trigger) throw new Error("Missing selector");
  await act(async () => { trigger.click(); await settle(); });
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent?.trim() === label);
  if (!option) throw new Error("Missing option: " + label);
  await act(async () => { option.focus(); await settle(); });
  await act(async () => { option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await settle(); });
}

async function setup(input: { stage?: OnboardingStage; prefs?: LocalPreferences; writable?: boolean; status?: OfficeAddinStatus; review?: boolean; ready?: boolean; statusFails?: boolean } = {}) {
  setLocale("zh");
  let view = { ...savedGermany, writable: input.writable ?? true };
  const writes: unknown[] = [];
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-onboarding.invalid", hostToken: "synthetic-owner" });
  const request = spyOn(client, "lexorder").mockImplementation(async (path, options) => {
    if (path !== "/personal-preferences") throw new Error("Unexpected endpoint");
    if (options?.method === "PUT") {
      writes.push(options.body);
      const { PersonalLegalPreferenceUpdateSchema } = await import("@legalwork/types/lexorder-personal-preferences");
      const body = PersonalLegalPreferenceUpdateSchema.parse(options.body);
      if (body.expectedRevision !== view.revision) throw new Error("合成偏好已变化，请刷新后重试。");
      view = { ...view, forum: body.forum, hasOwnForum: body.hasOwnForum, revision: view.revision + 1 };
    }
    return structuredClone(view);
  });
  const install = mock(async (_app: unknown) => ({ ok: true, status: { ...office, apps: office.apps.map(app => ({ ...app, enabled: true, manifestInstalled: true })) } }));
  Object.defineProperty(window, "__LEGALWORK_ELECTRON__", { configurable: true, value: { invokeDesktop: async (method: string, ...args: unknown[]) => {
    if (method === "officeAddinInstall") return install(args[0]);
    if (method === "officeAddinStatus") {
      if (input.statusFails) throw new Error("Synthetic unavailable status");
      return structuredClone(input.status ?? office);
    }
    throw new Error("Unexpected native operation: " + method);
  } } });
  const connected: (string | undefined)[] = [];
  const stages: OnboardingStage[] = [];
  let result = { ...beginSetup(input.prefs ?? initial, input.review ?? false), onboardingStage: input.stage ?? "ai" };
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The welcome route has already made or opened this project, as in production.
  const flow = { desktop: true, recorder: true, project: false };
  function Harness() {
    const [prefs, setPrefs] = useState(result);
    result = prefs;
    const move = (stage: OnboardingStage) => {
      stages.push(stage);
      setPrefs(previous => ({ ...previous, onboardingStage: stage }));
    };
    return <QueryClientProvider client={cache}><LexorderSetup stage={prefs.onboardingStage} client={client} editor={prefs.preferredOfficeEditor}
      ready={input.ready ?? true} connected={false} onConnect={provider => connected.push(provider)}
      progress={stage => onboardingProgress(stage, flow)} onNext={from => move(nextOnboardingStage(from, flow))}
      onBack={from => {
        const previous = previousOnboardingStage(from, flow);
        return previous ? () => move(previous) : undefined;
      }}
      onOfficeDone={(_result, editor) => {
        stages.push(nextOnboardingStage("office", flow));
        setPrefs(previous => ({ ...previous, preferredOfficeEditor: editor, onboardingStage: nextOnboardingStage("office", flow) }));
      }}
      onCancel={input.review ? () => setPrefs(cancelSetup) : undefined} /></QueryClientProvider>;
  }
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); request.mockRestore(); Reflect.deleteProperty(window, "__LEGALWORK_ELECTRON__"); host.remove(); });
  await act(async () => { root.render(<Harness />); await settle(); });
  await act(async () => { await settle(); });
  return { host, writes, connected, stages, install, result: () => result, view: () => view,
    async externalPreference(next: PersonalLegalPreferenceView) { view = next; await act(async () => { cache.setQueryData(personalLegalPreferenceKey(client), next); await settle(); }); } };
}

test("the actual model and region steps allow no model key and keep saved Germany before real permissions", async () => {
  const api = await setup({ ready: false });
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("2");
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuemax")).toBe("7");
  expect(button("打开模型配置").disabled).toBe(true);
  await click("稍后配置");
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("3");
  await waitFor(() => document.querySelector('[role="combobox"]')?.textContent?.includes("德国") === true);
  expect(document.querySelector('[role="combobox"]')?.textContent).toContain("德国");
  await click("保留当前设置，继续");
  expect(api.result().onboardingStage).toBe("permissions");
  expect(api.stages).toEqual(["region", "permissions"]);
  expect(api.writes).toEqual([]);
  expect(api.view().forum).toBe("DE");
  expect(api.install).not.toHaveBeenCalled();
});

test("unavailable Office detection does not block proceeding to research or claim an installed add-in", async () => {
  const api = await setup({ stage: "office", statusFails: true });
  expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("6");
  await click("Word");
  expect(api.host.textContent).toContain("无法读取本机 Office 安装状态");
  await click("继续");
  expect(api.result().onboardingStage).toBe("research");
  expect(api.install).not.toHaveBeenCalled();
});

test("selecting or cancelling a changed region does not save it; a review returns to its former stage", async () => {
  const api = await setup({ stage: "region", review: true });
  await choose("中国内地");
  expect(api.writes).toEqual([]);
  await click("取消设置");
  expect(api.result().onboardingStage).toBe("done");
  expect(api.writes).toEqual([]);
  expect(api.view().forum).toBe("DE");
});

test("going back discards a draft; only Save and continue updates the shared personal preference", async () => {
  const api = await setup({ stage: "region" });
  await choose("中国内地");
  await click("上一步");
  await click("稍后配置");
  expect(document.querySelector('[role="combobox"]')?.textContent).toContain("德国");
  await choose("中国内地");
  await click("保存并继续");
  expect(api.writes).toEqual([{ forum: "cn-mainland", hasOwnForum: true, expectedRevision: 7 }]);
  expect(api.result().onboardingStage).toBe("permissions");
  expect(api.view().revision).toBe(8);
});

test("read-only personal preferences still permit continuing without a false save", async () => {
  const api = await setup({ stage: "region", writable: false });
  expect(button("保存并继续").disabled).toBe(true);
  await click("保留当前设置，继续");
  expect(api.result().onboardingStage).toBe("permissions");
  expect(api.writes).toEqual([]);
});

test("an edited region keeps its original revision when another window changes the saved preference", async () => {
  const api = await setup({ stage: "region" });
  await choose("中国内地");
  await api.externalPreference({ ...savedGermany, forum: "FR", revision: 8 });
  await click("保存并继续");
  expect(api.writes).toEqual([{ forum: "cn-mainland", hasOwnForum: true, expectedRevision: 7 }]);
  expect(api.result().onboardingStage).toBe("region");
  expect(api.host.textContent).toContain("合成偏好已变化");
  await click("刷新");
  expect(document.querySelector('[role="combobox"]')?.textContent).toContain("法国");
  await click("保留当前设置，继续");
  expect(api.writes).toHaveLength(1);
  expect(api.view().forum).toBe("FR");
});

test("WPS is a choice, not a claimed installed or connected add-in; installed Word does not auto-advance", async () => {
  const api = await setup({ stage: "office", status: { ...office, apps: office.apps.map(app => ({ ...app, enabled: true, manifestInstalled: true })) } });
  expect(api.result().onboardingStage).toBe("office");
  await click("WPS");
  expect(api.host.textContent).toContain("此处未检测安装状态");
  expect(api.host.textContent).toContain("当前文档连接：未验证");
  expect(api.host.textContent).not.toContain("Microsoft Word Add-in");
  await click("继续");
  expect(api.result().preferredOfficeEditor).toBe("wps");
  expect(api.install).not.toHaveBeenCalled();
});

test("Word add-in uses the native install only after an explicit click and still requires document connection", async () => {
  const api = await setup({ stage: "office" });
  await click("Word");
  expect(api.install).not.toHaveBeenCalled();
  expect(api.host.textContent).toContain("安装包内加载项：已提供");
  expect(api.host.textContent).toContain("本机连接服务：正在运行");
  await click("安装");
  expect(api.install.mock.calls).toEqual([["word"]]);
  expect(api.host.textContent).toContain("当前文档连接：未验证");
  expect(api.result().onboardingStage).toBe("office");
});

test("the model step offers all eight native presets and opens the selected provider without advancing", async () => {
  const api = await setup();
  const { cnBrandedProviderTemplates } = await import("../src/lexorder/cn-provider-templates");
  const templates = cnBrandedProviderTemplates();
  expect(templates).toHaveLength(8);
  for (const template of templates) {
    await choose(template.name);
    await click("打开模型配置");
    expect(api.result().onboardingStage).toBe("ai");
  }
  expect(api.connected).toEqual(templates.map(template => template.id));
  expect(api.writes).toEqual([]);
});

test("review cancellation preserves an unfinished real permission stage", () => {
  const pending = { ...initial, onboardingStage: "permissions" } satisfies LocalPreferences;
  const reviewing = beginSetup(pending, true);
  expect(cancelSetup(reviewing)).toEqual(pending);
  expect(reviewing.onboardingReturnStage).toBe("permissions");
  expect(nextOnboardingStage("region", { desktop: true, recorder: true, project: false })).toBe("permissions");
});

test("choosing an editor while reviewing cannot finish setup or clear an unfinished permission return", async () => {
  const pending = { ...initial, onboardingStage: "permissions" } satisfies LocalPreferences;
  const api = await setup({ stage: "office", review: true, prefs: pending });
  await click("WPS");
  await click("继续");
  expect(api.result().onboardingStage).toBe("research");
  expect(api.result().onboardingReturnStage).toBe("permissions");
  expect(api.result().preferredOfficeEditor).toBe("wps");
  const cancelled = cancelSetup(api.result());
  expect(cancelled.onboardingStage).toBe("permissions");
  expect(cancelled.onboardingReturnStage).toBeNull();
  expect(cancelled.preferredOfficeEditor).toBe("wps");
  expect(cancelled.researchCountry).toBe("DE");
});

test("opening the writable trial uses only its explicit host API and validates the synthetic response", async () => {
  const client = createLegalworkServerClient({ baseUrl: "http://synthetic-trial.invalid", hostToken: "synthetic-owner" });
  const request = spyOn(client, "lexorder").mockResolvedValue({ workspaceId: "same-practice-copy", reused: true, synthetic: true });
  expect(await openTrialCase(client)).toEqual({ workspaceId: "same-practice-copy", reused: true, synthetic: true });
  expect(request.mock.calls).toEqual([["/trial-case", { method: "POST", body: {} }]]);
  request.mockResolvedValue({ workspaceId: "ordinary-matter", reused: true, synthetic: false });
  await expect(openTrialCase(client)).rejects.toThrow();
  request.mockRestore();
});

test("the returning-user welcome does not open or create a trial until clicked, and cancel is available", async () => {
  let starts = 0;
  let cancels = 0;
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => { root.render(<LexorderWelcome mode="trial" busy={false} ready error={null} onStart={() => starts++} onOwnMatter={() => {}} onRetry={() => {}} onCancel={() => cancels++} />); await settle(); });
  expect(starts).toBe(0);
  await click("取消设置");
  expect(cancels).toBe(1);
  expect(starts).toBe(0);
  await click("打开演练案件");
  expect(starts).toBe(1);
  await act(async () => { root.unmount(); await settle(); }); host.remove();
});

async function welcomeRoute(input: { path: string; prefs?: LocalPreferences; failure?: boolean }) {
  const { MemoryRouter, Routes, Route, useLocation, useNavigate } = await import("react-router-dom");
  const connection = await import("../src/react-app/shell/legalwork-connection");
  const resolve = spyOn(connection, "resolveLegalworkConnection").mockResolvedValue({ normalizedBaseUrl: "http://127.0.0.1:41999", resolvedToken: "synthetic-client", resolvedHostToken: "synthetic-owner", hostInfo: null, source: "stored-settings" });
  const calls: string[] = [];
  const fetcher = spyOn(globalThis, "fetch").mockImplementation(async url => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    if (path === "/lexorder/trial-case") return input.failure
      ? new Response(JSON.stringify({ code: "lexorder_trial_missing", message: "演练案件的文件夹已移除，请恢复原文件夹后重开。" }), { status: 404 })
      : Response.json({ workspaceId: "same-practice-copy", synthetic: true, reused: true });
    if (path === "/workspaces") return Response.json({ selectedId: "same-practice-copy", workspaces: [{ id: "same-practice-copy", name: "合成练习", path: "/synthetic/practice", preset: "starter", workspaceType: "local" }] });
    throw new Error("Unexpected onboarding request: " + path);
  });
  const { LocalContext } = await import("../src/react-app/kernel/local-context");
  const { BootStateProvider } = await import("../src/react-app/shell/boot-state");
  const { WelcomeRoute } = await import("../src/react-app/shell/welcome-route");
  let latest = input.prefs ?? initial;
  let preferenceWrites = 0;
  function Destination() { const location = useLocation(); const navigate = useNavigate(); return <><output>{location.pathname + location.search}</output><button onClick={() => navigate("/welcome?trial=1")}>重开演练</button></>; }
  function Harness() {
    const [prefs, setPrefs] = useState(latest); latest = prefs;
    return <QueryClientProvider client={cache}><LocalContext value={{ ui: { view: "settings", tab: "general" }, setUi: () => {}, prefs, setPrefs: updater => { preferenceWrites++; setPrefs(updater); }, ready: true }}>
      <BootStateProvider><MemoryRouter initialEntries={[input.path]}><Routes><Route path="/welcome" element={<WelcomeRoute />} /><Route path="/home" element={<Destination />} /></Routes></MemoryRouter></BootStateProvider>
    </LocalContext></QueryClientProvider>;
  }
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(<Harness />); await settle(); });
  await act(async () => { await settle(); });
  cleanup.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); resolve.mockRestore(); fetcher.mockRestore(); host.remove(); });
  return { calls, host, prefs: () => latest, preferenceWrites: () => preferenceWrites };
}

test("the actual returning-user route keeps preferences and reopens the same server-provided copy", async () => {
  const api = await welcomeRoute({ path: "/welcome?trial=1" });
  expect(api.calls).toEqual([]);
  await click("打开演练案件");
  expect(api.host.textContent).toContain("/home?project=same-practice-copy");
  expect(api.prefs()).toEqual(initial);
  expect(api.preferenceWrites()).toBe(0);
  await click("重开演练");
  expect(api.calls).toEqual(["/lexorder/trial-case", "/workspaces"]);
  await click("打开演练案件");
  expect(api.calls).toEqual(["/lexorder/trial-case", "/workspaces", "/lexorder/trial-case", "/workspaces"]);
  expect(api.prefs()).toEqual(initial);
});

test("the actual route cancels to the calling matter before any trial request", async () => {
  const api = await welcomeRoute({ path: "/welcome?setup=1&returnProject=personal-matter" });
  await click("取消设置");
  expect(api.host.textContent).toContain("/home?project=personal-matter");
  expect(api.calls).toEqual([]);
  expect(api.preferenceWrites()).toBe(0);
});

test("the actual first-launch route starts at model setup without writing a personal jurisdiction", async () => {
  const api = await welcomeRoute({ path: "/welcome", prefs: { ...initial, hasCompletedOnboarding: false } });
  await click("开始首次设置");
  expect(api.calls).toEqual(["/lexorder/trial-case", "/workspaces"]);
  expect(api.prefs().onboardingStage).toBe("ai");
  expect(api.prefs().onboardingReturnStage).toBeNull();
  expect(api.host.textContent).toContain("/home?project=same-practice-copy");
});

test("a missing original practice folder remains an actionable error instead of opening another matter", async () => {
  const api = await welcomeRoute({ path: "/welcome?trial=1", failure: true });
  await click("打开演练案件");
  expect(api.calls).toEqual(["/lexorder/trial-case"]);
  expect(api.host.textContent).toContain("恢复原文件夹");
  expect(api.preferenceWrites()).toBe(0);
});

test("ordinary first setup creates no practice intent; practice requires an explicit welcome action", async () => {
  const api = await welcomeRoute({ path: "/welcome", prefs: { ...initial, hasCompletedOnboarding: false } });
  expect(api.prefs().trialPracticePending).toBeNull();
  await click("设置并打开五步演练");
  expect(api.prefs().trialPracticePending).toEqual({ workspaceId: "same-practice-copy" });
  expect(api.prefs().onboardingStage).toBe("ai");
  expect(nextOnboardingStage("ai", { desktop: true, recorder: true, project: false })).toBe("region");
  expect(api.prefs().trialPracticePending).toEqual({ workspaceId: "same-practice-copy" });
});

test("returning users request practice without resetting model, Office, region or setup preferences", async () => {
  const prefs = { ...initial, preferredOfficeEditor: "wps", defaultModel: { providerID: "synthetic-provider", modelID: "synthetic-model" } } satisfies LocalPreferences;
  const api = await welcomeRoute({ path: "/welcome?practice=1", prefs });
  expect(api.calls).toEqual([]);
  await click("打开五步演练");
  expect(api.prefs()).toEqual({ ...prefs, trialPracticePending: { workspaceId: "same-practice-copy" } });
  expect(api.host.textContent).toContain("/home?project=same-practice-copy");
});

test("cancelling the explicit practice welcome records no intent and makes no trial request", async () => {
  const api = await welcomeRoute({ path: "/welcome?practice=1&returnProject=personal-matter" });
  await click("取消设置");
  expect(api.calls).toEqual([]);
  expect(api.prefs()).toEqual(initial);
});

test("choosing the ordinary matter entrance withdraws a previous unfinished practice request", async () => {
  const api = await welcomeRoute({ path: "/welcome?trial=1", prefs: { ...initial, trialPracticePending: { workspaceId: "same-practice-copy" } } });
  await click("打开演练案件");
  expect(api.prefs().trialPracticePending).toBeNull();
  expect(api.prefs().onboardingStage).toBe("done");
});
