import { z } from "zod";

export const WatchServiceSchema = z.enum(["kdniao", "kuaidi100", "yuandian"]);
export type WatchService = z.infer<typeof WatchServiceSchema>;
export const WatchGrantsSchema = z.strictObject({
  kdniao: z.array(z.string()), kuaidi100: z.array(z.string()), yuandian: z.array(z.string()),
});
export const WatchAuthorizationUpdateSchema = z.strictObject({
  service: WatchServiceSchema,
  workspaceIds: z.array(z.string().trim().min(1).max(255)).max(1000).transform(ids => [...new Set(ids)]),
  expectedRevision: z.number().int().nonnegative().safe(),
});
export type WatchAuthorizationUpdate = z.infer<typeof WatchAuthorizationUpdateSchema>;
export const WatchAuthorizationViewSchema = z.object({
  revision: z.number().int().nonnegative().safe(), grants: WatchGrantsSchema,
  workspaces: z.array(z.object({ id: z.string(), name: z.string() })), writable: z.boolean(),
});
export type WatchAuthorizationView = z.infer<typeof WatchAuthorizationViewSchema>;

const workspaceId = z.string().min(1);
export const MatterFeedSourceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("sms"), workspaceId, sourceId: z.string().min(1),
    candidates: z.array(z.strictObject({ id: z.uuid(), kind: z.enum(["hearing", "deadline"]) })) }),
  z.strictObject({ kind: z.literal("calendar"), workspaceId, calendarItemId: z.uuid(),
    start: z.string().nullable(), previousStart: z.string().nullable().optional(), timeZone: z.string().min(1) }),
  z.strictObject({ kind: z.literal("service"), workspaceId, recordId: z.string().min(1) }),
  z.strictObject({ kind: z.literal("legal-context"), workspaceId }),
]);
export type MatterFeedSource = z.infer<typeof MatterFeedSourceSchema>;
export const MatterFeedEventSchema = z.object({
  id: z.string(), workspaceId: workspaceId.nullable(),
  kind: z.enum(["deadline", "sms", "service", "calendar", "external", "legal-context"]),
  title: z.string(), occurredAt: z.iso.datetime({ offset: true }), detail: z.string().optional(),
  status: z.literal("draft"), basis: z.array(z.string()), sourceLinks: z.array(z.string()), notes: z.array(z.string()),
  // Old saved events have no verified record locator. Do not infer one from labels or event IDs.
  source: MatterFeedSourceSchema.optional(),
});
export type MatterFeedEvent = z.infer<typeof MatterFeedEventSchema>;
export const MatterFeedResponseSchema = z.object({ events: z.array(MatterFeedEventSchema),
  lastCheckedAt: z.string().nullable(), notes: z.array(z.string()), timeZone: z.string().nullable().optional() });
export type MatterFeedResponse = z.infer<typeof MatterFeedResponseSchema>;
