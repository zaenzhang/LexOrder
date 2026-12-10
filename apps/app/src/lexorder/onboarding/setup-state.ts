import type { LocalPreferences } from "@/react-app/kernel/local-provider";

/** Starts setup at its first step; "set up again" remembers where to return when cancelled. */
export function beginSetup(previous: LocalPreferences, review: boolean): LocalPreferences {
  return { ...previous, hasCompletedOnboarding: true, onboardingStage: "ai",
    onboardingReturnStage: review ? previous.onboardingReturnStage ?? previous.onboardingStage : null };
}

export function cancelSetup(previous: LocalPreferences): LocalPreferences {
  if (previous.onboardingReturnStage === null) return previous;
  return { ...previous, onboardingStage: previous.onboardingReturnStage, onboardingReturnStage: null };
}
