import type { LocalPreferences } from "@/react-app/kernel/local-provider";
import type { PreferredOfficeEditor } from "./copy";

export function beginSetup(previous: LocalPreferences, review: boolean): LocalPreferences {
  return { ...previous, hasCompletedOnboarding: true, onboardingStage: "ai",
    onboardingReturnStage: review ? previous.onboardingReturnStage ?? previous.onboardingStage : null };
}

export function cancelSetup(previous: LocalPreferences): LocalPreferences {
  if (previous.onboardingReturnStage === null) return previous;
  return { ...previous, onboardingStage: previous.onboardingReturnStage, onboardingReturnStage: null };
}

export function finishOfficeSetup(previous: LocalPreferences, editor: PreferredOfficeEditor): LocalPreferences {
  return { ...previous, preferredOfficeEditor: editor,
    onboardingStage: previous.onboardingReturnStage ?? "permissions", onboardingReturnStage: null };
}
