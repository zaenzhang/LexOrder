import { lexorderFlags } from "@legalwork/types/lexorder-flags";

/**
 * The order of the setup a new member goes through, in one place so every
 * step draws the same progress. Lexorder's welcome screen opens the practice
 * matter or makes the member's own and starts it; the model comes first, then
 * the usual practice region and the permission choices, with the firm's
 * policies applied; the sidebar, the document editor and the research sources
 * follow. Setup that began in a project of the member's own makes no first
 * project at the end.
 */

/** A step shown in the session window; the welcome screen comes before them. */
export type OnboardingStage = "ai" | "region" | "permissions" | "sidebar" | "audio" | "dictation" | "office" | "research" | "project";

export type OnboardingProgress = { step: number; total: number };

/** Whose setup it is: on the desktop or not, with the Recorder or not, and whether the first project is still to be made (by default it is). */
export type OnboardingFlow = { desktop: boolean; recorder: boolean; project?: boolean };

const STAGES: readonly string[] = ["ai", "region", "permissions", "sidebar", "audio", "dictation", "office", "research", "project"] satisfies OnboardingStage[];

export function isOnboardingStage(value: unknown): value is OnboardingStage {
  return typeof value === "string" && STAGES.includes(value);
}

/**
 * Every step for this member, the welcome screen first. Lexorder's document
 * editor step is a choice on the web too; the Recorder's setup is not part of
 * it and stays in Settings, so a saved audio or dictation step ends setup.
 */
export function onboardingSteps({ project = true }: OnboardingFlow): Array<"welcome" | OnboardingStage> {
  return ["welcome", "ai", "region", "permissions", "sidebar", "office", "research", ...(project ? ["project"] as const : [])];
}

/** Where a step stands among this member's steps. */
export function onboardingProgress(stage: "welcome" | OnboardingStage, options: OnboardingFlow): OnboardingProgress {
  const steps = onboardingSteps(options);
  return { step: steps.indexOf(stage) + 1, total: steps.length };
}

/** The step after `stage` for this member, or "done" after the last. */
export function nextOnboardingStage(stage: OnboardingStage, options: OnboardingFlow): OnboardingStage | "done" {
  const steps = onboardingSteps(options);
  const next = steps[steps.indexOf(stage) + 1];
  return next === undefined || next === "welcome" ? "done" : next;
}

/**
 * The step before `stage`, where going back makes sense: not to the welcome
 * screen, nor to the plan screen, which moves on by itself once a model works.
 * Lexorder's own model step waits for Continue, so it can be gone back to.
 */
export function previousOnboardingStage(stage: OnboardingStage, options: OnboardingFlow): OnboardingStage | null {
  const steps = onboardingSteps(options);
  const previous = steps[steps.indexOf(stage) - 1];
  return previous === undefined || previous === "welcome" || (previous === "ai" && lexorderFlags.subscription) ? null : previous;
}
