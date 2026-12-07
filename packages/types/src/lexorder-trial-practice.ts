export type TrialPracticeStepId = "evidence" | "draft" | "cite" | "sms" | "deadline";
export type TrialPracticeStatus = "not-started" | "done" | "needs-review" | "unavailable";

export type TrialPracticeReference =
  | { kind: "file"; label: string; path: string; sha256?: string; exportId?: string }
  | { kind: "cite-report"; label: string; sessionId: string; reportId: string; documentPath?: string; inputSha256: string }
  | { kind: "sms"; label: string; smsId: string; candidateId?: string }
  | { kind: "calendar"; label: string; itemId: string; smsId: string; candidateId: string; date: string; timeZone: string };

export type TrialPracticeStep = {
  id: TrialPracticeStepId;
  status: TrialPracticeStatus;
  message: string;
  sourceFiles: { path: string; label: string; available: boolean }[];
  results: TrialPracticeReference[];
  smsText?: string;
};

export type TrialPracticeProgress = {
  workspaceId: string;
  name: string;
  synthetic: true;
  checkedAt: string;
  steps: TrialPracticeStep[];
  notes: string[];
};
