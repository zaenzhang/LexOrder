import { CalendarValueSchema } from "@legalwork/types/calendar";
import { z } from "zod";
import { DeadlineMatterSnapshotSchema } from "./lexorder-legal-context.js";

export const CN_DEADLINE_TIME_ZONE = "Asia/Shanghai";

export const DeadlineBasisSchema = z.object({
  law: z.string().min(1),
  article: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }),
});
export type DeadlineBasis = z.infer<typeof DeadlineBasisSchema>;

export const DeadlineStepSchema = z.object({
  label: z.string().min(1),
  date: z.iso.date().optional(),
  note: z.string().optional(),
});
export type DeadlineStep = z.infer<typeof DeadlineStepSchema>;

export const DeadlineCandidateDetailsSchema = z.object({
  status: z.literal("draft").optional(),
  basis: z.array(DeadlineBasisSchema),
  steps: z.array(DeadlineStepSchema),
  ruleVersion: z.string().min(1),
  profileVersion: z.string().min(1),
  coveredYears: z.array(z.number().int()),
  covered: z.boolean(),
  nominalDue: z.iso.date(),
  remindDays: z.array(z.number().int().min(0).max(365)).max(20),
});
export type DeadlineCandidateDetails = z.infer<typeof DeadlineCandidateDetailsSchema>;

const CandidateFactsSchema = z.object({
  workspaceId: z.string().min(1),
  ruleId: z.string().trim().min(1),
  amount: z.number().int().positive().optional(),
  triggerDate: z.iso.date(),
  title: z.string().trim().min(1).max(1000),
  due: z.iso.date(),
  sourceKind: z.enum(["calculation", "sms"]),
  sourceId: z.string().min(1).max(4000),
  calculatedAt: z.iso.datetime().optional(),
  details: DeadlineCandidateDetailsSchema.optional(),
  calculationId: z.uuid().optional(),
  matterSnapshot: DeadlineMatterSnapshotSchema.optional(),
});

export const DateCandidateInputSchema = CandidateFactsSchema.refine(
  candidate => candidate.sourceKind !== "calculation" || z.uuid().safeParse(candidate.sourceId).success,
  { path: ["sourceId"], message: "请输入期限计算回执编号。" },
);
export type DateCandidateInput = z.infer<typeof DateCandidateInputSchema>;

export const DateCandidateSchema = DateCandidateInputSchema.safeExtend({
  kind: z.literal("candidate"),
  id: z.uuid(),
  dedupeKey: z.string().min(1),
  timeZone: z.literal(CN_DEADLINE_TIME_ZONE),
  calendarItemId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  reviewRequired: z.boolean().optional(),
  reviewReason: z.string().nullable().optional(),
  reviewHistory: z.array(z.object({
    reviewedAt: z.iso.datetime(), due: z.iso.date(),
    calculationId: z.string().optional(), matterSnapshot: DeadlineMatterSnapshotSchema.optional(),
  })).optional(),
  history: z.array(z.object({
    previousDue: z.iso.date(),
    due: z.iso.date(),
    reason: z.string().min(1).max(4000),
    changedAt: z.iso.datetime(),
  })),
});
export type DateCandidate = z.infer<typeof DateCandidateSchema>;

export const RegisteredDeadlineSchema = z.object({
  kind: z.literal("registered-deadline"),
  calendarItemId: z.uuid(),
  title: z.string(),
  date: CalendarValueSchema,
  timeZone: z.string(),
  revision: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  calculatedAt: z.iso.datetime().nullable(),
  calculation: z.object({
    sourceId: z.uuid(),
    version: z.string(),
    trace: z.array(z.string()),
    sources: z.array(z.string()),
  }).nullable(),
  candidate: DateCandidateSchema.nullable(),
});
export type RegisteredDeadline = z.infer<typeof RegisteredDeadlineSchema>;

/** A regular task due date comes from the task store. */
export type TaskDate = {
  kind: "task-date";
  workspaceId: string | null;
  taskId: string;
  title: string;
  dueDate: string;
};

export type LexorderDate = DateCandidate | RegisteredDeadline | TaskDate;

export const CaseDatesSchema = z.object({
  candidates: z.array(DateCandidateSchema),
  registered: z.array(RegisteredDeadlineSchema),
});
export type CaseDates = z.infer<typeof CaseDatesSchema>;

export const RegisterDeadlineResultSchema = z.object({
  candidate: DateCandidateSchema,
  calendarItemId: z.uuid(),
  registeredDate: CalendarValueSchema,
  timeZone: z.string(),
  reused: z.boolean(),
});
export type RegisterDeadlineResult = z.infer<typeof RegisterDeadlineResultSchema>;

export const RescheduleDateCandidateInputSchema = z.strictObject({
  due: z.iso.date(),
  reason: z.string().trim().min(1).max(4000).optional(),
});
export type RescheduleDateCandidateInput = z.infer<typeof RescheduleDateCandidateInputSchema>;

export const RescheduleDateCandidateResultSchema = z.object({
  candidate: DateCandidateSchema,
  calendarItemId: z.uuid().nullable(),
});
export type RescheduleDateCandidateResult = z.infer<typeof RescheduleDateCandidateResultSchema>;
