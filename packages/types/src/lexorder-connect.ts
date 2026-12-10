import { z } from "zod";

/** Settings → 外部助手: whether other assistant tools on this computer may use LexOrder, and how far. */
export const ConnectSettingsSchema = z.strictObject({
  enabled: z.boolean().default(false),
  /** "read" exposes look-ups only; "write" also saves drafts, lists and candidates, and may start tasks. */
  access: z.enum(["write", "read"]).default("write"),
  /** "all" or the ids of the cases an outside assistant may see. */
  cases: z.union([z.literal("all"), z.array(z.string().min(1).max(200)).max(1000)]).default("all"),
  /** Model for tasks handed to the built-in assistant; null uses the app default. */
  taskModel: z.strictObject({
    providerID: z.string().min(1).max(200), modelID: z.string().min(1).max(200),
  }).nullable().default(null),
});
export type ConnectSettings = z.infer<typeof ConnectSettingsSchema>;

export const ConnectPlatformIdSchema = z.enum(["workbuddy", "deepseek-harness", "autoclaw", "openclaw", "generic"]);
export type ConnectPlatformId = z.infer<typeof ConnectPlatformIdSchema>;

export const ConnectActivitySchema = z.object({
  at: z.string(),
  client: z.string(),
  tool: z.string(),
  caseName: z.string().nullable(),
  ok: z.boolean(),
});
export type ConnectActivity = z.infer<typeof ConnectActivitySchema>;

export const ConnectViewSchema = z.object({
  settings: ConnectSettingsSchema,
  /** Cases the scope picker can offer. */
  cases: z.array(z.object({ id: z.string(), name: z.string() })),
  /** False when this build carries no connector program (for example a browser-only run). */
  available: z.boolean(),
  /** Ready-to-paste configuration per platform. Never contains the access token. */
  platforms: z.array(z.object({ id: ConnectPlatformIdSchema, config: z.string() })),
  /** Folder holding the skill pack to upload to a platform. */
  skillsPath: z.string().nullable(),
  /** The most recent calls, newest first. Tool and case names only. */
  activity: z.array(ConnectActivitySchema),
});
export type ConnectView = z.infer<typeof ConnectViewSchema>;

/** What the connector program reads to find the running app. */
export const ConnectDiscoverySchema = z.object({
  version: z.literal(1),
  baseUrl: z.string(),
  token: z.string().min(20),
  pid: z.number().int().positive(),
});
export type ConnectDiscovery = z.infer<typeof ConnectDiscoverySchema>;

export const ConnectCatalogSchema = z.object({
  tools: z.array(z.object({
    name: z.string(),
    description: z.string(),
    inputSchema: z.record(z.string(), z.unknown()),
  })),
});
export type ConnectCatalog = z.infer<typeof ConnectCatalogSchema>;

export const ConnectCallSchema = z.object({
  tool: z.string().min(1).max(100),
  arguments: z.unknown().optional(),
  /** The calling program's own name, shown in the recent-calls list. */
  client: z.string().max(200).optional(),
});
