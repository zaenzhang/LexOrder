import { expect, test } from "bun:test";
import { lexorderFlags } from "@legalwork/types/lexorder-flags";
import { isOnboardingStage, nextOnboardingStage, onboardingProgress, onboardingSteps, previousOnboardingStage } from "../src/react-app/domains/onboarding/onboarding-steps";

const desktop = { desktop: true, recorder: true };
const noRecorder = { desktop: true, recorder: false };
const web = { desktop: false, recorder: true };

test("Lexorder sets up a model and practice region before permissions, and leaves Recorder setup for later", () => {
  expect(onboardingSteps(desktop)).toEqual(["welcome", "ai", "region", "permissions", "sidebar", "office", "research", "project"]);
  expect(onboardingSteps(noRecorder)).toEqual(onboardingSteps(desktop));
  // The document editor is a choice on the web too.
  expect(onboardingSteps(web)).toEqual(onboardingSteps(desktop));
  expect(onboardingSteps({ desktop: false, recorder: false })).toEqual(onboardingSteps(web));
});

test("setup in an existing project does not ask the member to make another one", () => {
  for (const flow of [desktop, noRecorder, web]) {
    const existingProject = { ...flow, project: false };
    expect(onboardingSteps(existingProject)).toEqual(["welcome", "ai", "region", "permissions", "sidebar", "office", "research"]);
    expect(onboardingProgress("research", existingProject)).toEqual({ step: 7, total: 7 });
    expect(nextOnboardingStage("research", existingProject)).toBe("done");
  }
});

test("each step knows where it stands among this member's steps", () => {
  expect(onboardingProgress("welcome", desktop)).toEqual({ step: 1, total: 8 });
  expect(onboardingProgress("ai", desktop)).toEqual({ step: 2, total: 8 });
  expect(onboardingProgress("region", desktop)).toEqual({ step: 3, total: 8 });
  expect(onboardingProgress("permissions", desktop)).toEqual({ step: 4, total: 8 });
  expect(onboardingProgress("sidebar", desktop)).toEqual({ step: 5, total: 8 });
  expect(onboardingProgress("project", desktop)).toEqual({ step: 8, total: 8 });
  expect(onboardingProgress("office", noRecorder)).toEqual({ step: 6, total: 8 });
  expect(onboardingProgress("project", web)).toEqual({ step: 8, total: 8 });
});

test("the practice region precedes permissions, and the app choice leads to the document editor", () => {
  expect(nextOnboardingStage("ai", desktop)).toBe("region");
  expect(nextOnboardingStage("region", desktop)).toBe("permissions");
  expect(nextOnboardingStage("sidebar", desktop)).toBe("office");
  expect(nextOnboardingStage("sidebar", noRecorder)).toBe("office");
  expect(nextOnboardingStage("sidebar", web)).toBe("office");
  expect(nextOnboardingStage("research", desktop)).toBe("project");
  expect(nextOnboardingStage("project", desktop)).toBe("done");
});

test("Back can revisit Lexorder's model and region choices but never the welcome screen", () => {
  expect(previousOnboardingStage("ai", desktop)).toBeNull();
  expect(previousOnboardingStage("region", desktop)).toBe("ai");
  expect(previousOnboardingStage("permissions", desktop)).toBe("region");
  expect(previousOnboardingStage("sidebar", desktop)).toBe("permissions");
  expect(previousOnboardingStage("office", noRecorder)).toBe("sidebar");
  expect(previousOnboardingStage("project", web)).toBe("research");
});

test("the subscription plan screen cannot be revisited when subscription features are enabled", () => {
  const previous = lexorderFlags.subscription;
  lexorderFlags.subscription = true;
  try {
    expect(previousOnboardingStage("region", desktop)).toBeNull();
    expect(previousOnboardingStage("permissions", desktop)).toBe("region");
  } finally { lexorderFlags.subscription = previous; }
});

test("stored Recorder stages remain recognizable and finish instead of re-entering the setup sequence", () => {
  for (const stage of ["audio", "dictation"]) {
    if (!isOnboardingStage(stage)) throw new Error("Stored Recorder stage was rejected");
    expect(nextOnboardingStage(stage, desktop)).toBe("done");
    expect(previousOnboardingStage(stage, desktop)).toBeNull();
  }
});

test("a stored stage is read only when it is one of the steps", () => {
  expect(isOnboardingStage("project")).toBe(true);
  expect(isOnboardingStage("region")).toBe(true);
  expect(isOnboardingStage("welcome")).toBe(false);
  expect(isOnboardingStage("done")).toBe(false);
  expect(isOnboardingStage(null)).toBe(false);
});
