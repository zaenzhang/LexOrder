/** @jsxImportSource react */
import { lexorderFlags } from "@legalwork/types/lexorder-flags";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { t } from "../../i18n";
import { resolveWorkspaceListSelectedId, workspaceSetRuntimeActive, workspaceSetSelected } from "../../app/lib/desktop";
import { isDesktopRuntime } from "../../app/utils";
import { useLocal } from "../kernel/local-provider";
import { ProjectStep, type ProjectCreatePhase } from "../domains/onboarding/welcome-page";
import type { CreateProjectInput } from "../domains/workspace/create-project-modal";
import { createProjectWithLegalContext, type PendingCreatedProject } from "@/lexorder/create-project";
import { projectErrorMessage } from "../domains/workspace/project-errors";
import { resolveLegalworkConnection } from "./legalwork-connection";
import { analyticsSurface, captureAnalyticsEvent, discardPendingAnalytics, getStoredAnalyticsConsent } from "../../app/lib/analytics";
import { captureAppError } from "../../app/lib/app-error";
import { createLegalworkServerClient, LegalworkServerError, type LegalworkServerClient } from "../../app/lib/legalwork-server";
import { writeActiveWorkspaceId } from "./session-memory";
import { homeRoute } from "./workspace-routes";
import { ensureDesktopLocalLegalworkConnection } from "./desktop-local-legalwork";
import { useBootState } from "./boot-state";
import { LexorderWelcome } from "@/lexorder/onboarding/setup-steps";
import { openTrialCase } from "@/lexorder/onboarding/trial-case-client";
import { beginSetup } from "@/lexorder/onboarding/setup-state";

/**
 * First launch: the welcome screen opens the practice matter, or makes the
 * member's own first matter, and the in-app setup (onboarding-steps.ts)
 * continues there. The same screen reopens the practice matter and starts
 * "set up again".
 */
export function WelcomeRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const search = new URLSearchParams(location.search);
  const mode = search.get("practice") === "1" ? "practice" : search.get("trial") === "1" ? "trial" : search.get("setup") === "1" ? "setup" : "first";
  const ownMatter = search.get("project") === "1";
  const local = useLocal();
  const { markRouteReady } = useBootState();
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const creating = useRef(false);
  const [client, setClient] = useState<LegalworkServerClient | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // The welcome screen can open while its server connection is being resolved.
    markRouteReady();
    let cancelled = false;
    const connect = () => {
      void resolveLegalworkConnection().then(({ normalizedBaseUrl, resolvedToken, resolvedHostToken }) => {
        if (cancelled) return;
        if (!normalizedBaseUrl || !(resolvedToken || resolvedHostToken)) throw new Error("Project server unavailable.");
        setClient(createLegalworkServerClient({ baseUrl: normalizedBaseUrl, token: resolvedToken || undefined, hostToken: resolvedHostToken || undefined }));
        setError(null);
      }).catch(() => { if (!cancelled) setError(t("welcome.project_server_unavailable")); });
    };
    connect();
    window.addEventListener("legalwork-server-settings-changed", connect);
    return () => { cancelled = true; window.removeEventListener("legalwork-server-settings-changed", connect); };
  }, [connectionAttempt, markRouteReady]);
  const createdProjectId = useRef<string | null>(null);
  const pendingCreatedProject = useRef<PendingCreatedProject>(null);
  const [createPhase, setCreatePhase] = useState<ProjectCreatePhase | null>(null);
  // Commit consent only once setup starts; preserve a previous opt-out. Without telemetry there is no choice to commit.
  const [analyticsEnabled, setAnalyticsEnabled] = useState(() => lexorderFlags.telemetry && (getStoredAnalyticsConsent() ?? true));

  useEffect(() => {
    // React Router may commit navigation after the preferences update. Do not
    // replace the new project's destination with the returning-user redirect.
    if (local.prefs.hasCompletedOnboarding && mode === "first" && !createdProjectId.current) {
      navigate("/home", { replace: true });
    }
  }, [local.prefs.hasCompletedOnboarding, mode, navigate]);

  useEffect(() => {
    if (local.prefs.hasCompletedOnboarding) return;
    captureAnalyticsEvent("onboarding_welcome_viewed", { surface: analyticsSurface() });
    // Mount-only: one view event per visit to the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** "Use your own matter": the first project, with its jurisdiction, then setup in it. */
  const handleCreateProject = useCallback(async (input: CreateProjectInput) => {
    if (creating.current || !input.name.trim()) return;
    creating.current = true;
    setError(null);
    setCreatePhase("project");
    captureAnalyticsEvent("onboarding_started", { surface: analyticsSurface() });
    try {
      if (!client) throw new Error(t("welcome.project_server_unavailable"));
      const list = await createProjectWithLegalContext(client, input, pendingCreatedProject);
      const createdId = resolveWorkspaceListSelectedId(list);
      const workspace = list.workspaces.find((item) => item.id === createdId);
      if (!createdId || !workspace) throw new Error("Created project missing from server response");
      writeActiveWorkspaceId(createdId);
      if (isDesktopRuntime()) {
        setCreatePhase("engine");
        await workspaceSetSelected(createdId).catch(() => undefined);
        await workspaceSetRuntimeActive(createdId).catch(() => undefined);
        // The project is already saved; startup can be retried by the session route.
        await ensureDesktopLocalLegalworkConnection({ route: "session", workspace, allWorkspaces: list.workspaces }).catch(() => undefined);
      }
      captureAnalyticsEvent("workspace_created", { source: "onboarding", surface: analyticsSurface() });
      if (!analyticsEnabled) discardPendingAnalytics();
      createdProjectId.current = createdId;
      local.setPrefs((prev) => ({ ...beginSetup(prev, false), ...(lexorderFlags.telemetry ? { analyticsEnabled } : {}), trialPracticePending: null }));
      navigate(homeRoute(createdId), { replace: true });
    } catch (error) {
      captureAppError("workspace_create", error);
      setError(projectErrorMessage(error, true));
    } finally {
      creating.current = false;
      setCreatePhase(null);
    }
  }, [analyticsEnabled, client, local, navigate]);

  const handleOpenTrial = async (practice = false) => {
    if (creating.current || !client) return;
    creating.current = true;
    setError(null);
    setCreatePhase("project");
    try {
      const trial = await openTrialCase(client);
      if (!active.current) return;
      const list = await client.listWorkspaces();
      if (!active.current) return;
      const workspaces = list.workspaces;
      if (!workspaces) throw new Error("Practice matter list missing from server response");
      const workspace = workspaces.find(item => item.id === trial.workspaceId);
      if (!workspace) throw new Error("Practice matter missing from server response");
      writeActiveWorkspaceId(workspace.id);
      if (isDesktopRuntime()) {
        setCreatePhase("engine");
        await workspaceSetSelected(workspace.id).catch(() => undefined);
        await workspaceSetRuntimeActive(workspace.id).catch(() => undefined);
        await ensureDesktopLocalLegalworkConnection({ route: "session", workspace, allWorkspaces: workspaces }).catch(() => undefined);
      }
      if (!active.current) return;
      createdProjectId.current = workspace.id;
      if (mode === "first" && lexorderFlags.telemetry && !analyticsEnabled) discardPendingAnalytics();
      // Reopening a practice matter is independent of every saved preference.
      if (mode === "first" || mode === "setup" || practice) local.setPrefs(previous => {
        const next = mode === "first" || mode === "setup" || !previous.hasCompletedOnboarding ? beginSetup(previous, mode === "setup") : previous;
        return { ...next, ...(mode === "first" && lexorderFlags.telemetry ? { analyticsEnabled } : {}), trialPracticePending: practice ? { workspaceId: workspace.id } : null };
      });
      else if (local.prefs.trialPracticePending !== null) local.setPrefs(previous => ({ ...previous, trialPracticePending: null }));
      navigate(homeRoute(workspace.id), { replace: true });
    } catch (failure) {
      if (!active.current) return;
      captureAppError("workspace_create", failure);
      setError(failure instanceof LegalworkServerError && failure.code?.startsWith("lexorder_trial_") ? failure.message : projectErrorMessage(failure, true));
    } finally {
      creating.current = false;
      if (active.current) setCreatePhase(null);
    }
  };

  if (!ownMatter) return <LexorderWelcome
    busy={createPhase !== null} ready={client !== null} error={error} mode={mode}
    onStart={() => void handleOpenTrial(mode === "practice")}
    onStartPractice={() => void handleOpenTrial(true)}
    onOwnMatter={() => navigate("/welcome?project=1")}
    onCancel={mode === "first" ? undefined : () => navigate(homeRoute(search.get("returnProject")), { replace: true })}
    onRetry={() => setConnectionAttempt(attempt => attempt + 1)}
    analytics={lexorderFlags.telemetry && mode === "first" ? { enabled: analyticsEnabled, onChange: setAnalyticsEnabled } : undefined}
  />;

  return (
    <ProjectStep
      client={client}
      onCreateProject={handleCreateProject}
      onRetryConnection={() => setConnectionAttempt((attempt) => attempt + 1)}
      onBack={() => navigate("/welcome", { replace: true })}
      busy={createPhase !== null}
      busyPhase={createPhase}
      error={error}
    />
  );
}
