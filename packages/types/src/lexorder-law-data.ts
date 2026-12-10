import { z } from "zod";

/** One release asset listed in catalog.json of the lexorder-law-data repository. */
export const LawDataPackSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(["statutes", "cases", "reference", "practice"]),
  /** Every pack of a practice kind names its jurisdiction; library packs do from release 2026.12.10. */
  jurisdiction: z.string().optional(),
  title: z.string(),
  version: z.string().min(1),
  schemaVersion: z.number().int(),
  file: z.string().min(1),
  /** Absolute, or relative to the catalog's address. */
  url: z.string().min(1),
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  rawSize: z.number().int().positive(),
  rawSha256: z.string().regex(/^[a-f0-9]{64}$/),
  counts: z.record(z.string(), z.unknown()).default({}),
  region: z.string().optional(),
  regionCode: z.string().optional(),
  /** Digest of the pack's logical content, the same for two releases whose data did not change. */
  contentSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  /** The release in which the content last changed; older catalogs leave it out and `version` stands for it. */
  updatedIn: z.string().min(1).optional(),
});
export type LawDataPack = z.infer<typeof LawDataPackSchema>;

export const LawDataCatalogSchema = z.object({
  schemaVersion: z.literal(1),
  version: z.string().min(1),
  jurisdiction: z.string().optional(),
  /** Release notes of this version. Only an https address is kept; anything else is dropped. */
  notesUrl: z.url({ protocol: /^https$/ }).optional().catch(undefined),
  sources: z.array(z.object({ id: z.string(), repository: z.string(), license: z.string().optional(), use: z.string().optional() }).loose()).default([]),
  packs: z.array(LawDataPackSchema),
  /** One practice pack per jurisdiction: profile, deadline rules, calendars, templates, directories, curated statutes. */
  practice: z.array(LawDataPackSchema).default([]),
});
export type LawDataCatalog = z.infer<typeof LawDataCatalogSchema>;

export const LawDataInstalledSchema = z.object({
  id: z.string(), kind: LawDataPackSchema.shape.kind, title: z.string(), version: z.string(),
  /** File name inside the law-data folder; each version gets a new name so an open file never blocks an update. */
  file: z.string(),
  size: z.number().int().nonnegative(), sha256: z.string(), installedAt: z.iso.datetime(),
  counts: z.record(z.string(), z.unknown()).default({}),
  region: z.string().optional(), regionCode: z.string().optional(),
  jurisdiction: z.string().optional(),
  /** Came with the installer and cannot be deleted; a newer release can replace it. */
  bundled: z.boolean().optional(),
});
export type LawDataInstalled = z.infer<typeof LawDataInstalledSchema>;

export const LawDataJobSchema = z.object({
  /** `done` stays after a successful install until the pack is installed again or removed. */
  phase: z.enum(["downloading", "verifying", "indexing", "done", "error", "cancelled"]),
  downloadedBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  error: z.string().nullable(),
  /** The version a `done` job installed. */
  version: z.string().optional(),
});
export type LawDataJob = z.infer<typeof LawDataJobSchema>;

/** An installed pack, bundled practice packs included, whose catalog entry has content newer than the installed version. */
export const LawDataUpdateSchema = z.object({
  id: z.string(), kind: LawDataPackSchema.shape.kind, title: z.string(),
  jurisdiction: z.string().optional(), region: z.string().optional(),
  installed: z.string(),
  /** The catalog version an update installs. */
  available: z.string(),
});
export type LawDataUpdate = z.infer<typeof LawDataUpdateSchema>;

/** What the sidebar notice reads: the cached catalog against installed packs, refreshed in the background once a day. */
export const LawDataStatusSchema = z.object({
  catalogVersion: z.string().nullable(),
  notesUrl: z.string().nullable(),
  /** A background catalog download is running; asking again shortly gets its result. */
  refreshing: z.boolean(),
  updates: z.array(LawDataUpdateSchema),
});
export type LawDataStatus = z.infer<typeof LawDataStatusSchema>;

export const LawDataViewSchema = z.object({
  catalogUrl: z.string(),
  catalog: LawDataCatalogSchema.nullable(),
  catalogError: z.string().nullable(),
  installed: z.array(LawDataInstalledSchema),
  jobs: z.record(z.string(), LawDataJobSchema),
  /** Two-digit province codes the user marked as usual practice regions. */
  regions: z.array(z.string().regex(/^\d{2}$/)),
  /** Local packs suggested from those regions and the provinces of matters' forum courts. */
  suggested: z.array(z.string()),
  updates: z.array(LawDataUpdateSchema),
});
export type LawDataView = z.infer<typeof LawDataViewSchema>;

export const LawDataSettingsSchema = z.strictObject({
  catalogUrl: z.url({ protocol: /^https?$/ }).optional(),
  regions: z.array(z.string().regex(/^\d{2}$/)).max(40).optional(),
});
