/** @jsxImportSource react */
import { lexorderFlags } from "@legalwork/types/lexorder-flags";
import { useEffect, useState } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import { cnBrandedProviderTemplates } from "../cn-provider-templates";
import { JurisdictionSelect } from "../jurisdiction-select";
import { usePersonalLegalPreference, useSavePersonalLegalPreference } from "../personal-preferences-client";
import { CoverBackButton, CoverSkipButton, OnboardingCover, StepDots } from "@/react-app/domains/onboarding/onboarding-cover";
import type { OnboardingProgress } from "@/react-app/domains/onboarding/onboarding-steps";
import { setupText } from "./copy";
import type { PreferredOfficeEditor } from "./copy";
import type { OnboardingStage } from "@/react-app/kernel/local-provider";
import { OfficeStep } from "@/react-app/domains/onboarding/office-step";

/** Lexorder's own steps of onboarding-steps.ts. */
export type LexorderSetupStep = "ai" | "region" | "office";

/**
 * Lexorder's own steps where the step table puts them: the model (where the
 * subscription's plan screen does not take its place), the usual practice
 * region and the document editor. Production and the isolated dev fixture
 * render it alike; what follows each step is the caller's.
 */
export function LexorderSetup(props: {
  stage: OnboardingStage; client: LegalworkServerClient | null; ready: boolean; connected: boolean;
  editor: PreferredOfficeEditor; progress: (stage: LexorderSetupStep) => OnboardingProgress;
  onConnect: (providerId?: string) => void;
  /** On after the model or the region step. */
  onNext: (from: "ai" | "region") => void;
  /** Back from a step, where there is a step to go back to. */
  onBack: (from: LexorderSetupStep) => (() => void) | undefined;
  onOfficeDone: (result: "installed" | "skipped" | "unavailable", editor: PreferredOfficeEditor) => void;
  onCancel?: () => void;
}) {
  if (props.stage === "ai" && !lexorderFlags.subscription) return <LexorderModelStep progress={props.progress("ai")} ready={props.ready} connected={props.connected}
    onConnect={props.onConnect} onNext={() => props.onNext("ai")} onCancel={props.onCancel} />;
  if (props.stage === "region") return <LexorderRegionStep key={JSON.stringify([props.client?.baseUrl, props.client?.credentialScope])}
    client={props.client} progress={props.progress("region")} onBack={props.onBack("region")} onNext={() => props.onNext("region")} onCancel={props.onCancel} />;
  if (props.stage === "office" || props.stage === "setup") return <OfficeStep variant="lexorder" preferredEditor={props.editor} progress={props.progress("office")}
    onBack={props.onBack("office")} onCancel={props.onCancel} onDone={(result, editor) => props.onOfficeDone(result, editor ?? null)} />;
  return null;
}

function CancelSetup({ onCancel, disabled }: { onCancel?: () => void; disabled?: boolean }) {
  return onCancel ? <Button variant="ghost" size="sm" disabled={disabled} onClick={onCancel}>{setupText("cancel")}</Button> : null;
}

/** Preparing the practice matter can take about half a minute; say what is happening and, once it runs long, how long it may take. */
function PreparingProgress() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10_000);
    return () => window.clearTimeout(timer);
  }, []);
  return <div role="status" className="space-y-1.5 text-sm text-muted-foreground">
    <div className="h-1 w-full overflow-hidden rounded-full bg-muted"><div className="h-full w-1/3 animate-pulse rounded-full bg-primary motion-reduce:animate-none" /></div>
    <p>{setupText("preparingHint")}</p>
    {slow && <p>{setupText("preparingSlow")}</p>}
  </div>;
}

export function LexorderWelcome(props: {
  busy: boolean; ready: boolean; error: string | null; mode: "first" | "trial" | "setup" | "practice";
  onStart: () => void; onOwnMatter: () => void; onStartPractice?: () => void; onCancel?: () => void; onRetry: () => void;
  /** The usage analytics choice, where the app shares any. */
  analytics?: { enabled: boolean; onChange: (enabled: boolean) => void };
}) {
  return <OnboardingCover footerLeft={<CancelSetup onCancel={props.onCancel} disabled={props.busy} />}>
    <h1 className="text-[32px] font-medium leading-tight tracking-tight">{setupText(props.mode === "practice" ? "practice" : props.mode === "trial" ? "reopen" : props.mode === "setup" ? "setupAgain" : "welcome")}</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{setupText(props.mode === "practice" ? "practiceHint" : props.mode === "trial" ? "reopenHint" : "welcomeHint")}</p>
    <div className="mt-8 flex flex-col gap-3">
      <Button disabled={props.busy || !props.ready} aria-busy={props.busy} onClick={props.onStart}>{setupText(props.busy ? "preparing" : props.mode === "practice" ? "practice" : props.mode === "trial" ? "reopen" : props.mode === "setup" ? "setupAgain" : "start")}</Button>
      {props.busy && <PreparingProgress />}
      {props.mode === "first" && props.onStartPractice && <Button variant="outline" disabled={props.busy || !props.ready} onClick={props.onStartPractice}>{setupText("setupPractice")}</Button>}
      {props.mode === "first" && <Button variant="outline" disabled={props.busy} onClick={props.onOwnMatter}>{setupText("ownMatter")}</Button>}
      {props.error && <p role="alert" className="text-sm text-destructive">{props.error}</p>}
      {!props.ready && <Button variant="outline" disabled={props.busy} onClick={props.onRetry}>{t("common.retry")}</Button>}
    </div>
    {props.analytics && <label className="mt-8 flex cursor-pointer items-start gap-3 text-xs leading-5 text-muted-foreground">
      <Switch aria-label={t("welcome.analytics_aria")} checked={props.analytics.enabled} onCheckedChange={props.analytics.onChange} disabled={props.busy} className="data-checked:border-transparent data-checked:bg-foreground" />
      {t("welcome.analytics_body")}
    </label>}
  </OnboardingCover>;
}

export function LexorderModelStep(props: { progress?: OnboardingProgress; ready: boolean; connected: boolean; onConnect: (providerId?: string) => void; onNext: () => void; onCancel?: () => void }) {
  const [provider, setProvider] = useState("lexorder-deepseek");
  const items = [...cnBrandedProviderTemplates().map(item => ({ value: item.id, label: item.name })), { value: "other", label: setupText("otherProvider") }];
  return <OnboardingCover footerLeft={<CancelSetup onCancel={props.onCancel} />} footerRight={<CoverSkipButton label={setupText(props.connected ? "next" : "later")} onClick={props.onNext} />}>
    {props.progress && <StepDots step={props.progress.step} total={props.progress.total} />}
    <h1 className="text-[32px] font-medium leading-tight tracking-tight">{setupText("model")}</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{setupText("modelHint")}</p>
    <div className="mt-7 space-y-3">
      <Select value={provider} items={items} onValueChange={value => { if (typeof value === "string") setProvider(value); }}>
        <SelectTrigger aria-label={setupText("provider")} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
      </Select>
      <Button className="w-full" disabled={!props.ready} onClick={() => props.onConnect(provider === "other" ? undefined : provider)}>{setupText("connect")}</Button>
      <p role="status" className="text-xs leading-relaxed text-muted-foreground">{setupText(props.connected ? "providerSaved" : "providerNone")}</p>
      {!props.ready && <p className="text-xs leading-relaxed text-muted-foreground">{setupText("providerWaiting")}</p>}
    </div>
  </OnboardingCover>;
}

export function LexorderRegionStep(props: { client: LegalworkServerClient | null; progress?: OnboardingProgress; onBack?: () => void; onNext: () => void; onCancel?: () => void }) {
  const query = usePersonalLegalPreference(props.client);
  const save = useSavePersonalLegalPreference(props.client);
  const [draft, setDraft] = useState<{ forum: LegalJurisdiction | null; expectedRevision: number }>();
  const view = query.data;
  const commit = async () => {
    if (!view || !view.writable || save.isPending) return;
    try { await save.mutateAsync({ forum: draft ? draft.forum : view.forum, hasOwnForum: true, expectedRevision: draft ? draft.expectedRevision : view.revision }); props.onNext(); }
    catch { /* The same form remains available for refresh and retry. */ }
  };
  return <OnboardingCover footerLeft={<div className="flex items-center gap-2">{props.onBack && <CoverBackButton label={setupText("back")} disabled={save.isPending} onClick={props.onBack} />}<CancelSetup onCancel={props.onCancel} disabled={save.isPending} /></div>} footerRight={<CoverSkipButton label={setupText(draft && view && draft.forum !== view.forum ? "discardRegion" : "keepRegion")} disabled={save.isPending} onClick={props.onNext} />}>
    {props.progress && <StepDots step={props.progress.step} total={props.progress.total} />}
    <h1 className="text-[32px] font-medium leading-tight tracking-tight">{setupText("region")}</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{setupText("regionHint")}</p>
    <div className="mt-7 space-y-3">
      {view && <><JurisdictionSelect value={draft ? draft.forum : view.forum}
        onChange={forum => setDraft(previous => ({ forum, expectedRevision: previous ? previous.expectedRevision : view.revision }))}
        label={setupText("region")} disabled={!view.writable || save.isPending} />
        <Button className="w-full" disabled={!view.writable || save.isPending} aria-busy={save.isPending} onClick={() => void commit()}>{setupText("saveRegion")}</Button>
        {view.reason && <p className="text-xs text-muted-foreground">{view.reason}</p>}</>}
      {query.isPending && props.client && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.common_region.loading")}</p>}
      {(!props.client || query.isError) && <p role="alert" className="text-sm text-destructive">{t("lexorder.common_region.unavailable")}</p>}
      {(query.isError || save.isError) && <><p role="alert" className="text-xs text-destructive">{save.error?.message}</p><Button variant="outline" size="sm" disabled={save.isPending}
        onClick={() => { setDraft(undefined); save.reset(); void query.refetch(); }}>{t("common.refresh")}</Button></>}
    </div>
  </OnboardingCover>;
}
