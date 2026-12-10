/** @jsxImportSource react */
/**
 * Onboarding: the Office step. One row per detected app (Word, Excel,
 * PowerPoint), each with its own install button — mirroring the settings
 * screen. The certificate prompt is a consequence of the click. The standard
 * flow skips absent Office; Lexorder keeps an optional Word/WPS choice visible.
 */
import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { captureAnalyticsEvent } from "@/app/lib/analytics";
import { desktopBridge } from "@/app/lib/desktop";
import excelIcon from "@/assets/office/excel.png";
import powerpointIcon from "@/assets/office/powerpoint.png";
import wordIcon from "@/assets/office/word.png";
import type { OfficeAddinAppId, OfficeAddinStatus } from "@legalwork/types/desktop-ipc";
import { t } from "@/i18n";
import { HubTabs } from "../settings/segmented-tabs";
import { setupText, type PreferredOfficeEditor } from "@/lexorder/onboarding/copy";

import {
  CoverBackButton,
  CoverSkipButton,
  OnboardingCover,
  StepDots,
  onboardingDemoActive,
} from "./onboarding-cover";
import type { OnboardingProgress } from "./onboarding-steps";

type OfficeApp = { id: OfficeAddinAppId; label: string; enabled: boolean; installed: boolean };

/** The real app icons, extracted from the Office apps themselves. */
const OFFICE_APP_ICONS: Record<string, string> = {
  word: wordIcon,
  excel: excelIcon,
  powerpoint: powerpointIcon,
};

function OfficeAppIcon(props: { appId: OfficeAddinAppId }) {
  const icon = OFFICE_APP_ICONS[props.appId];
  if (!icon) return null;
  return <img src={icon} alt="" className="size-7 shrink-0" aria-hidden />;
}

export function OfficeStep(props: {
  onDone: (result: "installed" | "skipped" | "unavailable", editor?: PreferredOfficeEditor) => void;
  variant?: "standard" | "lexorder";
  preferredEditor?: PreferredOfficeEditor;
  onCancel?: () => void;
  progress?: OnboardingProgress;
  /** Absent on the first in-session step — the welcome screen is gone by then. */
  onBack?: () => void;
  /** False when the user navigated back here: show the rows (all installed)
   * instead of skipping forward again. Self-skip on missing Office stays. */
  autoAdvance?: boolean;
}) {
  const demo = onboardingDemoActive();
  const lexorder = props.variant === "lexorder";
  const [editor, setEditor] = useState<PreferredOfficeEditor>(props.preferredEditor ?? null);
  const [apps, setApps] = useState<OfficeApp[] | null>(null);
  const [status, setStatus] = useState<OfficeAddinStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [certTrusted, setCertTrusted] = useState(true);
  const [busyApp, setBusyApp] = useState<OfficeAddinAppId | null>(null);
  /** An app was enabled by a click on THIS screen — drives the restart note. */
  const [installedHere, setInstalledHere] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    captureAnalyticsEvent("onboarding_office_viewed");
    if (demo) {
      setApps([
        { id: "word" as OfficeAddinAppId, label: "Word", enabled: false, installed: true },
        { id: "excel" as OfficeAddinAppId, label: "Excel", enabled: false, installed: true },
        { id: "powerpoint" as OfficeAddinAppId, label: "PowerPoint", enabled: false, installed: true },
      ]);
      setCertTrusted(false);
      return;
    }
    void (async () => {
      try {
        const status = await desktopBridge.officeAddinStatus();
        setStatus(status);
        if (!status.supported && !lexorder) {
          props.onDone("unavailable");
          return;
        }
        const detected = status.supported ? status.apps.filter((app) => app.installed) : [];
        if (detected.length === 0 && !lexorder) {
          props.onDone("unavailable");
          return;
        }
        if (!lexorder && (props.autoAdvance ?? true) && detected.every((app) => app.enabled)) {
          props.onDone("installed");
          return;
        }
        setApps(detected);
        setCertTrusted(status.certTrusted);
      } catch {
        if (lexorder) { setStatusError(true); setApps([]); }
        else props.onDone("unavailable");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const install = async (app: OfficeApp) => {
    setBusyApp(app.id);
    setError(null);
    try {
      if (demo) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
      } else {
        const result = await desktopBridge.officeAddinInstall(app.id);
        if (!result.ok) {
          setError(result.error ?? t("office_addins.install_failed"));
          return;
        }
        setCertTrusted(result.status.certTrusted);
        setStatus(result.status);
        setApps(result.status.apps.filter(entry => entry.installed));
      }
      captureAnalyticsEvent("office_addin_installed", { app: app.id, surface: "onboarding" });
      if (demo) setApps(
        (current) =>
          current?.map((entry) => (entry.id === app.id ? { ...entry, enabled: true } : entry)) ??
          current,
      );
      setInstalledHere(true);
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : String(installError));
    } finally {
      setBusyApp(null);
    }
  };

  // Status still loading (or the step is about to self-skip): an empty
  // cover, so the app never shows between the welcome screen and the next
  // step.
  if (!apps && !lexorder) return <OnboardingCover>{null}</OnboardingCover>;

  const visibleApps = (apps ?? []).filter(app => !lexorder || editor === "word" && app.id === "word");
  const busy = busyApp !== null;
  const complete = () => props.onDone(editor === "word" && visibleApps.some(app => app.enabled) ? "installed" : "skipped", editor);

  const anyInstalled = (apps ?? []).some((app) => app.enabled);

  return (
    <OnboardingCover
      footerLeft={
        <div className="flex items-center gap-2">{props.onBack ? (
          <CoverBackButton label={t("onboarding.back")} disabled={busy} onClick={props.onBack} />
        ) : null}{props.onCancel && <Button variant="ghost" size="sm" disabled={busy} onClick={props.onCancel}>{setupText("cancel")}</Button>}</div>
      }
      footerRight={
        lexorder ? <Button size="sm" disabled={busy} onClick={complete}>{setupText("next")}</Button> : anyInstalled ? (
          <Button size="sm" disabled={busy} onClick={() => props.onDone("installed")}>
            {t("onboarding.continue")}
          </Button>
        ) : (
          <CoverSkipButton label={t("onboarding.skip")} disabled={busy} onClick={() => props.onDone("skipped")} />
        )
      }
    >
      <div className="flex w-full max-w-md flex-col gap-8">
        <div>
          {props.progress ? <StepDots step={props.progress.step} total={props.progress.total} /> : null}
          <h1 className="text-[32px] font-medium leading-[1.15] tracking-[-0.04em] text-foreground">
            {lexorder ? setupText("office") : t("onboarding_office.title")}
          </h1>
          <p className="mt-3 max-w-sm text-[14px] leading-[1.6] text-dls-secondary">
            {lexorder ? setupText("officeHint") : t("onboarding_office.subtitle")}
          </p>
        </div>
        {lexorder && <div className="space-y-3">
          <HubTabs<"wps" | "word" | "later"> label={setupText("editor")} value={editor ?? "later"} disabled={busy}
            items={[{ id: "wps", label: "WPS" }, { id: "word", label: "Word" }, { id: "later", label: setupText("later") }]}
            onChange={value => setEditor(value === "later" ? null : value)} />
          {editor === "wps" && <p className="text-sm leading-relaxed text-muted-foreground">{setupText("wpsHint")}</p>}
          {editor === "word" && <>
            {!apps && <p role="status" className="text-sm text-muted-foreground">{setupText("checking")}</p>}
            {apps && !visibleApps.length && <p className="text-sm text-muted-foreground">{setupText(statusError ? "statusUnknown" : "wordMissing")}</p>}
            {status && <ul className="space-y-1 text-xs text-muted-foreground"><li>{setupText(status.paneBundlePresent ? "bundleReady" : "bundleMissing")}</li><li>{setupText(status.listenerRunning ? "listenerReady" : "listenerStopped")}</li></ul>}
          </>}
          {editor && <p className="text-xs leading-relaxed text-muted-foreground">{setupText("connectionUnknown")}</p>}
        </div>}

        {/* One row per detected Office app, like the settings screen. */}
        <div className="flex flex-col">
          {visibleApps.map((app, index) => (
            <div
              key={app.id}
              className={
                "flex items-center justify-between gap-4 py-3" +
                (index > 0 ? " border-t border-dls-border" : "")
              }
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <OfficeAppIcon appId={app.id} />
                <span className="truncate text-[14px] font-medium text-dls-text">
                  Microsoft {app.label} Add-in
                </span>
              </span>
              <div className="flex h-8 w-24 shrink-0 items-center justify-end">
                {app.enabled ? (
                  <span className="inline-flex h-full items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-green-11">
                    <Check className="size-4 shrink-0" />
                    {t("onboarding_office.done")}
                  </span>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-full"
                    aria-busy={busyApp === app.id}
                    disabled={busyApp !== null}
                    onClick={() => void install(app)}
                  >
                    {busyApp === app.id ? <Loader2 aria-hidden className="absolute animate-spin" /> : null}
                    <span className={busyApp === app.id ? "opacity-0" : ""}>
                      {t("office_addins.install")}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          {error ? <p className="text-[12.5px] text-red-11">{error}</p> : null}
          {/* Keep both messages in the same grid cell so changing the hint
              never changes the centered content's height, even when translated. */}
          {(!lexorder || editor === "word") && <div className="grid text-[13px] leading-5 text-dls-secondary" aria-live="polite">
            <p aria-hidden={installedHere || certTrusted} className={`col-start-1 row-start-1 ${installedHere || certTrusted ? "invisible" : ""}`}>
              {t("onboarding_office.cert_hint")}
            </p>
            <p aria-hidden={!installedHere} className={`col-start-1 row-start-1 ${installedHere ? "" : "invisible"}`}>
              {t("onboarding_office.restart_note")}
            </p>
          </div>}
        </div>
      </div>
    </OnboardingCover>
  );
}
