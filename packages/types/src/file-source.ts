import { z } from "zod";

const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const index = z.int().nonnegative();
const position = z.int().positive();
/** A saved source location, scoped by the owning project and exact file path. */
export const SourceLocatorSchema = z.strictObject({
  expectedSha256: sha256,
  page: position.nullable().optional(),
  section: position.nullable().optional(),
  paragraph: position.nullable().optional(),
  part: z.string().min(1).max(255).optional(),
  blockId: z.string().min(1).max(512).optional(),
  locationNote: z.string().max(2000).optional(),
  /** UTF-16 offsets into the saved reader section; never offsets into a decoded JSON record. */
  start: index.optional(),
  end: index.optional(),
  quote: z.string().max(64_000).optional(),
  entryIndex: index.optional(),
  lineStart: position.optional(),
  lineEnd: position.optional(),
  transcript: z.strictObject({ path: z.string().min(1).max(8192), sha256 }).optional(),
  /** Resolve archives through their owning report, never arbitrary support-directory paths. */
  archive: z.strictObject({ kind: z.literal("cite-check"), sessionId: z.string().min(1).max(255), reportId: z.uuid(), sourceId: z.uuid().optional() }).optional(),
}).superRefine((value, context) => {
  if ((value.start === undefined) !== (value.end === undefined) || value.start !== undefined && value.end !== undefined && value.end <= value.start)
    context.addIssue({ code: "custom", path: ["start"], message: "Source offsets must be an ordered pair." });
  if (value.lineEnd !== undefined && (value.lineStart === undefined || value.lineEnd < value.lineStart))
    context.addIssue({ code: "custom", path: ["lineStart"], message: "Source lines must be ordered." });
});
export type SourceLocator = z.infer<typeof SourceLocatorSchema>;
export type SourceScope = { workspaceId: string; serverUrl: string; credentialScope?: string };
export const SourcePagePreviewSchema = z.strictObject({
  page: position, pageCount: position, image: z.string().startsWith("data:image/png;base64,"),
  regions: z.array(z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().min(0).max(1), height: z.number().min(0).max(1) })),
  located: z.boolean(),
}).refine(value => value.page <= value.pageCount);
export type SourcePagePreview = z.infer<typeof SourcePagePreviewSchema>;
