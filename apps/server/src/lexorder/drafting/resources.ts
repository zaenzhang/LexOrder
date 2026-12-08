import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { isMissingFile, readJson } from "../json-store.js";
import { docxStyleSchema, documentResourceId } from "./apply-style.js";
import { draftFieldSchema } from "./render.js";

const templateSchema = z.object({
  id: documentResourceId,
  title: z.string().min(1),
  kind: documentResourceId,
  variant: z.string().optional(),
  description: z.string(),
  status: z.literal("draft"),
  sources: z.array(z.object({ title: z.string(), article: z.string().optional(), url: z.url() })),
  notes: z.array(z.string()).optional(),
  fields: z.array(draftFieldSchema),
});
export type DraftTemplate = z.infer<typeof templateSchema>;

export async function loadTemplate(directory: string, id: string) {
  const name = documentResourceId.parse(id);
  const metadata = await readFile(join(directory, name + ".json")).catch((error: unknown) => {
    if (isMissingFile(error)) throw new ApiError(404, "lexorder_template_missing", "没有找到所选文书模板。");
    throw error;
  });
  const template = templateSchema.parse(JSON.parse(metadata.toString("utf8")));
  if (template.id !== name) throw new Error("Lexorder template ID does not match its filename.");
  const document = await readFile(join(directory, name + ".docx"));
  const version = createHash("sha256").update(metadata).update("\0").update(document).digest("hex");
  return { template: { ...template, version }, document };
}

export async function loadStyle(directory: string, id: string) {
  const name = documentResourceId.parse(id);
  const original = await readJson(join(directory, name + ".json"));
  if (original === undefined) throw new ApiError(404, "lexorder_style_missing", "没有找到所选文书版式。");
  const style = docxStyleSchema.parse(original);
  if (style.id !== name) throw new Error("Lexorder style ID does not match its filename.");
  const version = createHash("sha256").update(JSON.stringify(style)).digest("hex");
  return { ...style, version };
}

async function resourceIds(directory: string, documentTemplates = false) {
  const files = await readdir(directory, { withFileTypes: true });
  const names = new Set(files.filter(file => file.isFile()).map(file => file.name));
  const ids = [...names].filter(name => name.endsWith(".json")).map(name => name.slice(0, -5)).sort();
  if (documentTemplates && ids.some(id => !names.has(id + ".docx"))) {
    throw new ApiError(500, "lexorder_template_document_missing", "已登记的文书模板缺少 DOCX 原件。");
  }
  return ids;
}

async function listTemplates(directory: string, templateId?: string) {
  const ids = await resourceIds(directory, true);
  if (templateId !== undefined && !ids.includes(templateId)) throw new ApiError(404, "lexorder_template_missing", "没有找到所选文书模板。");
  return Promise.all((templateId === undefined ? ids : [templateId]).map(async id => (await loadTemplate(directory, id)).template));
}

async function listStyles(directory: string) {
  const ids = await resourceIds(directory);
  return Promise.all(ids.map(id => loadStyle(directory, id)));
}

/** Template and style coverage can differ in one jurisdiction. */
export async function listDocumentTemplateResources(templateDirectory?: string, styleDirectory?: string, templateId?: string) {
  const [templates, styles] = await Promise.all([
    templateDirectory ? listTemplates(templateDirectory, templateId) : [],
    styleDirectory ? listStyles(styleDirectory) : [],
  ]);
  return { templates, styles: styles.map(({ id, name, version }) => ({ id, name, version })) };
}
