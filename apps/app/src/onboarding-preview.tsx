/** @jsxImportSource react */
// Dev-only fixture, deliberately absent from production Vite inputs.
// Uses the real onboarding steps without creating projects or changing device settings.
import { lexorderFlags } from "@legalwork/types/lexorder-flags";
import { StrictMode, useRef, useState } from "react";
import { defaultProjectTemplates } from "@legalwork/types/workspace";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster, toast } from "@/components/ui/sonner";
import { createLegalworkServerClient, type LegalworkServerClient, type LegalworkBrowserPassword } from "@/app/lib/legalwork-server";
import { legalResearchProviders } from "@legalwork/types/legal-research";
import { ResearchDatabasesStep } from "@/react-app/domains/onboarding/research-databases";
import { setLocale, t } from "@/i18n";
import { EigenweltSignInTimeoutError } from "@/app/lib/eigenwelt-sign-in";
import { WelcomePage, type ProjectCreatePhase } from "@/react-app/domains/onboarding/welcome-page";
import { OfficeStep } from "@/react-app/domains/onboarding/office-step";
import { AudioStep } from "@/react-app/domains/onboarding/audio-step";
import { PermissionsStep } from "@/react-app/domains/onboarding/permissions-step";
import { AiPlansOverlay } from "@/react-app/domains/onboarding/ai-plans-overlay";
import { SyncProviderSetup } from "@/react-app/domains/connections/provider-auth/sync-provider-setup";
import ProviderAuthModal from "@/react-app/domains/connections/provider-auth/provider-auth-modal";
import { usageLimitFixture } from "@/react-app/design-system/usage-limit-fixture";
import type { EigenweltPlanId } from "@/app/lib/eigenwelt-plans";
import { LexorderSetup, LexorderWelcome } from "@/lexorder/onboarding/setup-steps";
import { PersonalLegalPreferenceUpdateSchema, PersonalLegalPreferenceViewSchema } from "@legalwork/types/lexorder-personal-preferences";
import type { OnboardingStage } from "@/react-app/kernel/local-provider";
import type { PreferredOfficeEditor } from "@/lexorder/onboarding/copy";
import { Button } from "@/components/ui/button";
import { OnboardingCover } from "@/react-app/domains/onboarding/onboarding-cover";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("The onboarding preview is available only in development.");
const params = new URLSearchParams(window.location.search);
const language = params.get("lang") === "de" ? "de" : params.get("lang") === "en" ? "en" : params.get("lang") === "zh" || params.has("lexorder") ? "zh" : "en";
setLocale(language);
document.documentElement.lang = language;
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
const delay = () => new Promise<void>((resolve) => window.setTimeout(resolve, 700));
const queryClient = new QueryClient();
const previewPasswords: LegalworkBrowserPassword[] = [];
let researchAttempts = 0;
let previewConfig: Record<string, unknown> = {};
let previewSandbox: Awaited<ReturnType<LegalworkServerClient["sandboxStatus"]>> = {
  enabled: params.has("sandbox-on") || params.has("managed"), supported: true, backend: "vm", available: true,
  networkMode: "approve", sync: "local",
  policy: params.has("managed") ? { mode: "enforced", locked: true, orgName: "Your firm" } : null,
};
const permissionsClient: LegalworkServerClient = {
  ...createLegalworkServerClient({ baseUrl: "http://127.0.0.1:0" }),
  canApprove: true,
  listBrowserPasswords: async origin => ({ items: previewPasswords.filter(item => origin === undefined || item.origin === origin) }),
  saveBrowserPassword: async input => {
    await delay();
    const item = { id: crypto.randomUUID(), label: input.label, origin: input.origin, username: input.username, updatedAt: new Date().toISOString(), websites: [{ name: input.label, url: input.websiteUrl ?? input.origin }] };
    previewPasswords.push(item);
    return { item };
  },
  configureResearchDatabase: async (_workspaceId, input) => {
    await delay();
    if (params.has("research-error") && researchAttempts++ === 0) throw new Error("Simulated connection failure");
    const provider = "providerId" in input ? legalResearchProviders.find(item => item.id === input.providerId) : null;
    const name = provider?.name ?? ("name" in input ? input.name : "Research");
    const item = previewPasswords.find(entry => entry.id === input.passwordId);
    if (!item) throw new Error("Choose a saved login");
    const url = provider?.researchUrl ?? ("researchUrl" in input ? input.researchUrl : item.origin);
    item.websites = [...item.websites.filter(site => site.url !== url), { name, url, providerId: provider?.id }];
    return { item };
  },
  sandboxStatus: async () => previewSandbox,
  setSandboxSettings: async settings => {
    if (previewSandbox.policy?.locked) throw new Error("Managed by your firm");
    previewSandbox = { ...previewSandbox, ...settings };
    return {};
  },
  orgPolicy: async () => ({ state: "none", orgId: null, orgName: null, role: null, revision: 0, platformURL: null, entries: {}, restored: null }),
  getProjectTemplates: async () => ({ revision: 1, defaultTemplateId: "legal_matter", templates: defaultProjectTemplates() }),
  getConfig: async () => ({ opencode: previewConfig, legalwork: {} }),
  patchConfig: async (_workspaceId, payload) => {
    previewConfig = { ...previewConfig, ...payload.opencode };
    return {};
  },
};

/** Real Lexorder steps and provider dialog; only their server/device adapters are simulated. */
function LexorderOnboardingPreview() {
  const [stage, setStage] = useState<OnboardingStage>(params.get("step") === "region" ? "region" : params.get("step") === "office" ? "office" : "ai");
  const [welcome, setWelcome] = useState(!params.has("step"));
  const [editor, setEditor] = useState<PreferredOfficeEditor>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [view, setView] = useState(() => PersonalLegalPreferenceViewSchema.parse({ forum: "DE", hasOwnForum: true, source: "personal", revision: 1, writable: true, reason: null }));
  const state = useRef(view);
  const client = useRef<LegalworkServerClient>({ ...permissionsClient, lexorder: async (path, options) => {
    if (path !== "/personal-preferences") throw new Error("Unsupported preview endpoint");
    if (options?.method === "PUT") {
      const input = PersonalLegalPreferenceUpdateSchema.parse(options.body);
      if (input.expectedRevision !== state.current.revision) throw new Error("Preview preference conflict. Refresh to retry.");
      state.current = { ...state.current, forum: input.forum, hasOwnForum: input.hasOwnForum, revision: state.current.revision + 1 };
      setView(state.current);
    }
    return structuredClone(state.current);
  } }).current;
  return <>
    <p className="fixed right-3 top-3 z-[60] max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-background/95 px-3 py-1 text-[10px] text-muted-foreground">合成预览 · 常用地区：{t("lexorder.jurisdiction." + view.forum)} · 演练案：中国内地</p>
    {welcome ? <LexorderWelcome ready busy={false} mode="first" error={null} onRetry={() => {}} onOwnMatter={() => toast.info("合成预览，不创建真实案件")} onStart={() => setWelcome(false)} />
      : stage === "permissions" ? <PermissionsStep showProgress={false} legalworkClient={permissionsClient} runtimeWorkspaceId="preview" onConfigUpdated={() => {}} onBack={() => setStage("office")} onDone={() => setStage("done")} />
      : stage === "done" ? <OnboardingCover><h1 className="text-2xl">已进入合成演练案件</h1><p className="my-4 text-sm text-muted-foreground">这是组件验收；未创建案件、连接供应商或改变本机设置。</p><Button onClick={() => { setWelcome(true); setStage("ai"); }}>重开首次设置</Button></OnboardingCover>
      : <LexorderSetup stage={stage} client={client} editor={editor} ready={!params.has("engine-unavailable")} connected={connected}
        onConnect={id => setProvider(id ?? "other")} onStage={setStage} onCancel={params.has("review") ? () => setStage("done") : undefined}
        onOfficeDone={choice => { setEditor(choice); setStage("permissions"); }} />}
    {provider && <ProviderAuthModal open allowChatGptSubscription={false} loading={false} submitting={false} error={null}
      preferredProviderId={provider === "other" ? undefined : provider} workerType="local" providers={[]} connectedProviderIds={[]} authMethods={{}}
      onSelect={async () => { throw new Error("No external authorization in this preview"); }}
      onSubmitApiKey={async () => { setConnected(true); setProvider(null); }}
      onSubmitCustomProvider={async () => { setConnected(true); setProvider(null); }}
      onFetchCustomModels={async () => ["synthetic-model"]}
      onSubmitOAuth={async () => ({ connected: false })} onClose={() => setProvider(null)} />}
    <Toaster />
  </>;
}

function OnboardingPreview() {
  const signInAttempt = useRef(0);
  const [analytics, setAnalytics] = useState(true);
  const [phase, setPhase] = useState<ProjectCreatePhase | null>(null);
  const [step, setStep] = useState(params.get("step") ?? "welcome");
  const [researchCountry, setResearchCountry] = useState(params.get("country") ?? "");
  const previewAction = () => toast.info("Preview only", { description: "Account and device settings are unchanged." });
  return (
    <>
      <div className="fixed right-6 top-5 z-50 rounded-full border border-border bg-background/90 px-3 py-1 text-[10px] text-muted-foreground">Preview · Simulated setup</div>
      {lexorderFlags.subscription && step === "ai" && params.has("sync-flow") ? <SyncFlowPreview />
      : step === "research" ? <ResearchDatabasesStep client={permissionsClient} workspaceId="preview" totalSteps={params.has("web") ? 4 : 7} initialCountry={researchCountry} onCountryChange={setResearchCountry} onBack={() => setStep("permissions")} onDone={previewAction} />
      : step === "office" ? <OfficeStep onBack={() => setStep("welcome")} onDone={() => setStep("audio")} />
      : step === "audio" || step === "dictation" ? <AudioStep feature={step === "audio" ? "meetings" : "dictation"} legalworkClient={null} workspaceId={null} onBack={() => setStep(step === "dictation" ? "audio" : "office")} onDone={() => setStep(step === "audio" ? "dictation" : lexorderFlags.subscription ? "ai" : "permissions")} />
      : step === "permissions" ? <PermissionsStep totalSteps={params.has("web") ? 4 : 7} legalworkClient={permissionsClient} runtimeWorkspaceId="preview" onConfigUpdated={() => {}} onBack={params.has("web") ? undefined : () => setStep("dictation")} onDone={() => setStep("research")} />
      : lexorderFlags.subscription && step === "ai" ? <AiPlansOverlay
        totalSteps={params.has("web") ? 4 : 7}
        mode="onboarding"
        variant="new"
        account={null}
        serverReady
        onBack={params.has("web") ? undefined : () => setStep("dictation")}
        onStartSignIn={async options => {
          if (!params.has("signin-timeout")) throw new Error("Sign-in is disabled in this preview.");
          const sessionId = `preview-timeout-${++signInAttempt.current}`;
          console.info("[timeout-preview] sign-in", JSON.stringify({ sessionId, ...options }));
          return { authorizeUrl: "about:blank", sessionId };
        }}
        onWaitSignIn={async () => {
          if (params.has("signin-timeout")) throw new EigenweltSignInTimeoutError(t("providers.eigenwelt_signin_timeout"));
          return { connected: false, cancelled: true };
        }}
        onSignedIn={() => setStep("permissions")}
        onBringOwnModel={() => setStep("permissions")}
        onOpenBilling={previewAction}
        onCheckModels={async () => false}
      />
      : <WelcomePage
        client={permissionsClient}
        totalSteps={params.has("web") ? 4 : 7}
        analyticsEnabled={analytics}
        onAnalyticsChange={setAnalytics}
        busy={phase !== null}
        busyPhase={phase}
        error={params.has("error") ? t("projects.create_folder_failed") : null}
        onPickFolder={params.has("web") ? undefined : async () => "/Users/you/Documents/Contract review"}
        onCreateProject={async (input) => {
          setPhase("project");
          await delay();
          setPhase("engine");
          await delay();
          setPhase(null);
          toast.success(`Preview: ${input.name}`, { description: "No project was created." });
          setStep(params.has("web") ? lexorderFlags.subscription ? "ai" : "permissions" : "office");
        }}
      />}
      <Toaster />
    </>
  );
}

// Explicit, local-only checkout/sign-in simulation. No account or payment API is called.
function SyncFlowPreview() {
  const [plan, setPlan] = useState<EigenweltPlanId | null>(params.get("sync-flow") === "signed-in" ? "sync" : null);
  const [waiting, setWaiting] = useState(false);
  const [providerAuth, setProviderAuth] = useState<{ preferredProviderId?: string; startOAuth?: boolean } | null>(null);
  const [oauthStarts, setOauthStarts] = useState(0);
  const fixture = useRef(usageLimitFixture("sync", params.get("role") !== "member", "openai"));
  const [previewClient] = useState<LegalworkServerClient>(() => ({
    ...createLegalworkServerClient({ baseUrl: "https://legalwork-preview.invalid" }),
    eigenweltEntitlements: async () => fixture.current.entitlements,
    eigenweltUsage: async () => fixture.current.usage,
    eigenweltUsageAction: async (_workspaceId, action) => {
      if (action.action === "request") return { ok: true };
      if (action.action !== "memberChange" || !fixture.current.usage.isAdmin) throw new Error("Preview action unavailable");
      if (action.preview) return { quoteId: "preview-quote", amountCents: 1500, recurringAmountCents: action.target.kind === "plan" && action.target.plan === "pro" ? 8900 : 3900, billingInterval: "month" };
      if (action.target.kind !== "plan" || (action.target.plan !== "plus" && action.target.plan !== "pro")) throw new Error("Preview plan unavailable");
      fixture.current = usageLimitFixture(action.target.plan, true, "openai");
      fixture.current.usage.me.remainingCents = fixture.current.usage.me.allowanceCents;
      setPlan(action.target.plan);
      return { ok: true };
    },
  }));
  const finish = useRef<(() => void) | null>(null);
  return <>
    {plan ? <div className="p-12"><h1 className="text-2xl">Sync plan active · Preview</h1></div> : <AiPlansOverlay
      mode="onboarding"
      variant={params.get("variant") === "ended" ? "ended" : params.get("sync-flow") === "sign-in" ? "signed-out" : "new"}
      account={null}
      serverReady
      onStartSignIn={async options => { sessionStorage.setItem("preview-checkout", JSON.stringify(options)); setWaiting(true); return { authorizeUrl: "about:blank", sessionId: "preview" }; }}
      onWaitSignIn={async (_sessionId, options) => new Promise<{ connected: boolean }>(resolve => {
        finish.current = () => resolve({ connected: !options.cancelled() });
      })}
      onSignedIn={selected => setPlan(selected ?? "sync")}
      onBringOwnModel={() => toast.info("Preview provider connection")}
      onOpenBilling={() => {}}
      onCheckModels={async () => false}
    />}
    {waiting && <button className="fixed bottom-6 right-6 z-[60] rounded-full border bg-background px-4 py-2 text-sm" onClick={() => {
      setWaiting(false);
      finish.current?.();
    }}>Complete simulated checkout / sign-in</button>}
    <SyncProviderSetup
      client={previewClient}
      workspaceId="preview"
      paused={providerAuth !== null}
      connection={plan ? {
        connected: true, platformURL: null,
        account: { userId: "preview", orgId: "preview", userName: "Preview", userEmail: null, orgName: "Preview" },
        entitlements: { plan, subscriptionStatus: "active", features: [], seats: 1, usage: {
          window: "month", allowanceCents: 0, remainingCents: 0, usedPercent: 0, resetsAt: null,
          dailyAllowanceCents: 0, dailyRemainingCents: 0, dailyUsedPercent: 0,
          extraUsageEnabled: true, prepaidBalanceCents: 0,
        } },
      } : null}
      connectedProviders={params.get("own-provider") === "connected" ? [{ id: "openai" }] : []}
      onChooseProvider={(preferredProviderId, startOAuth) => setProviderAuth({ preferredProviderId, startOAuth })}
    />
    <p className="fixed bottom-4 left-4 text-xs text-muted-foreground">Preview OAuth starts: {oauthStarts}</p>
    {providerAuth && <ProviderAuthModal open loading={false} submitting={false} error={null}
      preferredProviderId={providerAuth.preferredProviderId} startOAuth={providerAuth.startOAuth}
      workerType={params.get("worker") === "remote" ? "remote" : "local"}
      providers={[{ id: "openai", name: "OpenAI", env: [] }, { id: "anthropic", name: "Anthropic", env: [] }]}
      connectedProviderIds={[]}
      authMethods={{
        openai: [
          { type: "api", label: "API key", methodIndex: 1 },
          { type: "oauth", label: "ChatGPT Plus/Pro (browser)", methodIndex: 3 },
          { type: "oauth", label: "ChatGPT Plus/Pro (headless)", methodIndex: 7 },
        ],
        anthropic: [{ type: "api", label: "API key", methodIndex: 0 }],
      }}
      onSelect={async (_providerId, methodIndex) => {
        setOauthStarts(value => value + 1);
        toast.info(`Preview OAuth method: ${methodIndex}`);
        return { methodIndex: methodIndex ?? 3, authorization: { url: "about:blank", method: "auto", instructions: "Simulated sign-in. No account is connected." } };
      }}
      onSubmitOAuth={async () => ({ connected: false, pending: true })}
      onSubmitApiKey={async () => { toast.info("Preview connection only"); setProviderAuth(null); }}
      onClose={() => setProviderAuth(null)}
    />}
  </>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Preview root element not found");
createRoot(root).render(<StrictMode><QueryClientProvider client={queryClient}><TooltipProvider>{params.has("lexorder") ? <LexorderOnboardingPreview /> : <OnboardingPreview />}</TooltipProvider></QueryClientProvider></StrictMode>);
