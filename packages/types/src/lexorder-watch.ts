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
