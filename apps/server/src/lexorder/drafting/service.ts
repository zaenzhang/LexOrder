import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { createAigcLabel } from "../aigc-label/contract.js";
import { writeAigcLabelToDocx } from "../aigc-label/docx.js";
import { readAigcLabel } from "../aigc-label/readback.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { readLegalContext } from "../legal-context-store.js";
import { lexorderResources } from "../resources.js";
import { applyDocxStyle, DEFAULT_DOCX_STYLE_ID, docxStyleSchema } from "./apply-style.js";
import { draftFieldSchema, getMissingRequiredFields, renderDocxTemplate, type DraftValues } from "./render.js";

const resourceId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const styleId = z.enum(["court-common", "gbt9704"]).default(DEFAULT_DOCX_STYLE_ID);
const fieldValues = z.record(z.string(), z.json());
const docxByteLimit = 64 * 1024 * 1024;
const documentFolder = "文书";

const templateSchema = z.object({
  id: resourceId,
  title: z.string().min(1),
  kind: resourceId,
  variant: z.string().optional(),
  description: z.string(),
  status: z.literal("draft"),
  sources: z.array(z.object({ title: z.string(), article: z.string().optional(), url: z.url() })),
  notes: z.array(z.string()).optional(),
  fields: z.array(draftFieldSchema),
});

export const documentDraftSchema = z.strictObject({
  draftId: z.uuid().transform(value => value.toLowerCase()),
  templateId: resourceId,
  styleId,
  fields: fieldValues,
  generatedByAi: z.boolean().default(false),
});

export const documentRestyleSchema = z.strictObject({
  sourcePath: z.string().trim().min(1).max(4096),
  styleId,
});

type DocumentDraftInput = z.infer<typeof documentDraftSchema>;
type Template = z.infer<typeof templateSchema>;
type MatterFacts = Awaited<ReturnType<typeof readMatterFacts>>;

const resultSchema = z.object({
  relativePath: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  contentId: z.string().nullable(),
  labelStatus: z.enum(["written", "not-written", "not-applicable"]),
  message: z.string(),
  warnings: z.array(z.string()),
  fonts: z.object({
    source: z.enum(["provided", "server", "unverified"]),
    title: z.string(),
    body: z.string(),
    heading1: z.string(),
    heading2: z.string(),
    letterhead: z.string(),
    signature: z.string(),
    pageNumber: z.string(),
    unverified: z.array(z.string()),
  }),
});

const receiptSchema = z.object({ requestSha256: z.string(), contentSnapshotSha256: z.string(), result: resultSchema });
export type DocumentResult = z.infer<typeof resultSchema>;

/** Read the native receipts rather than inferring a generated draft from its name. */
export async function listDocumentDrafts(workspace: WorkspaceRoots) {
  const folder = await projectLexorderPath(workspace.path, "lexorder", "drafts");
  const files = await readdir(folder).catch((error: unknown) => { if (!isMissingFile(error)) throw error; return []; });
  const drafts = await Promise.all(files.filter(name => /^[a-f0-9-]{36}\.json$/u.test(name)).map(async name => {
    const path = await projectLexorderPath(workspace.path, "lexorder", "drafts", name);
    const receipt = receiptSchema.parse(await readJson(path));
    return { draftId: name.slice(0, -5), result: receipt.result, savedAt: (await stat(path)).mtimeMs };
  }));
  return drafts.sort((a, b) => b.savedAt - a.savedAt);
}

async function loadTemplate(id: string) {
  const name = resourceId.parse(id);
  const template = await readJson(join(lexorderResources(), "templates", name + ".json"));
  if (template === undefined) throw new ApiError(404, "lexorder_template_missing", "没有找到所选文书模板。");
  const parsed = templateSchema.parse(template);
  if (parsed.id !== name) throw new Error("Lexorder template ID does not match its filename.");
  return parsed;
}

async function loadStyle(id: "court-common" | "gbt9704") {
  return docxStyleSchema.parse(await readJson(join(lexorderResources(), "doc-styles", id + ".json")));
}

const partyFieldRoles = {
  plaintiffs: "plaintiff", defendants: "defendant", thirdParties: "third-party",
  appellants: "appellant", appellees: "appellee", applicants: "applicant", respondents: "respondent",
} satisfies Record<string, MatterFacts["parties"][number]["role"]>;

function matterPrefill(template: Template, matter: MatterFacts, arbitrationInstitution = "") {
  const candidates: DraftValues = {
    cause: matter.cause,
    caseNumber: matter.caseNumber,
    court: template.kind === "civil-appeal" ? "" : matter.court,
    lawyer: matter.lawyer,
    arbitrationInstitution,
    ...Object.fromEntries(Object.entries(partyFieldRoles).map(([field, role]) => [
      field, matter.parties.filter(party => party.role === role)
        .map(party => ({ name: party.type === "person" ? party.name : party.organizationName })),
    ])),
  };
  return Object.fromEntries(template.fields.flatMap(({ key }) => {
    const value = Object.hasOwn(candidates, key) ? candidates[key] : undefined;
    return (typeof value === "string" || Array.isArray(value)) && value.length ? [[key, value]] : [];
  }));
}

/** The resource catalogue and matter picker consume the same validated originals. */
export async function listDocumentTemplateResources(templateId?: string) {
  const directory = join(lexorderResources(), "templates");
  const [files, court, gbt] = await Promise.all([
    readdir(directory, { withFileTypes: true }), loadStyle("court-common"), loadStyle("gbt9704"),
  ]);
  const ids = files.filter(item => item.isFile() && item.name.endsWith(".json"))
    .map(item => item.name.slice(0, -5)).sort();
  if (templateId && !ids.includes(templateId)) {
    throw new ApiError(404, "lexorder_template_missing", "没有找到所选文书模板。");
  }
  const templates = await Promise.all((templateId ? [templateId] : ids).map(loadTemplate));
  const styles = [court, gbt].map(({ id, name }) => ({ id, name }));
  return { templates, styles };
}

export async function listDocumentTemplates(workspace: WorkspaceRoots, options?: { templateId?: string; summary?: boolean }) {
  const { templates, styles } = await listDocumentTemplateResources(options?.templateId);
  if (options?.summary) {
    return { templates: templates.map(({ id, title, kind, variant }) => ({ id, title, kind, variant })), styles };
  }
  const [matter, legal] = await Promise.all([
    readMatterFacts(workspace.path),
    readLegalContext(workspace.path),
  ]);
  const institutionName = legal.forumDetails?.kind === "arbitration-institution"
    ? legal.forumDetails.institutionName ?? "" : "";
  return {
    templates: templates.map(template => ({ ...template, prefill: matterPrefill(template, matter, institutionName) })),
    styles,
  };
}

export async function readDraftingLookups() {
  const root = lexorderResources();
  const [courts, causes, regions] = await Promise.all(
    ["courts", "causes", "regions"].map(name => readJson(join(root, name + ".json"))),
  );
  return { courts, causes, regions };
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// JSON object member order has no effect on a retry.
function canonicalJson(input: DocumentDraftInput | DraftValues): string {
  return JSON.stringify(input, (_key, value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, Reflect.get(value, key)]));
  });
}

async function readDocx(path: string) {
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new ApiError(400, "lexorder_docx_file", "请选择一个 DOCX 文件。");
    if (info.size > docxByteLimit) throw new ApiError(413, "lexorder_docx_too_large", "DOCX 文件超过 64 MiB。");
    return await readFile(path);
  } catch (error) {
    if (isMissingFile(error)) return undefined;
    throw error;
  }
}

async function saveDocx(workspace: WorkspaceRoots, relativePath: string, bytes: Uint8Array) {
  const { path } = resolveWorkspaceFile(workspace, relativePath);
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    await rename(temporary, resolveWorkspaceFile(workspace, relativePath).path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function markGeneratedDocx(bytes: Uint8Array, contentId: string | null) {
  if (contentId === null) return { bytes, labelStatus: "not-applicable" };
  try {
    const label = createAigcLabel(contentId, process.env.LEXORDER_AIGC_PRODUCER_ID?.trim() || "LexOrder");
    const labeled = writeAigcLabelToDocx(bytes, label);
    const recovered = readAigcLabel(labeled);
    if (recovered && Object.entries(label).every(([key, value]) => Reflect.get(recovered, key) === value)) {
      return { bytes: labeled, labelStatus: "written" };
    }
  } catch {
    // Keep the readable, styled file when metadata cannot be verified.
  }
  return { bytes, labelStatus: "not-written" };
}

export async function generateDocumentDraft(workspace: WorkspaceRoots, request: unknown): Promise<DocumentResult> {
  const input = documentDraftSchema.parse(request);
  const requestSha256 = sha256(canonicalJson(input));
  const receiptPath = await projectLexorderPath(workspace.path, "lexorder", "drafts", input.draftId + ".json");
  return withFileWriteLock(receiptPath, async () => {
    const saved = await readJson(receiptPath);
    const receipt = saved === undefined ? undefined : receiptSchema.parse(saved);
    if (receipt && receipt.requestSha256 !== requestSha256) {
      throw new ApiError(409, "lexorder_draft_id_reused", "这份草稿的输入已经变更，请为新草稿分配编号。");
    }

    const relativePath = documentFolder + "/" + input.templateId + "-" + input.draftId + ".docx";
    const current = await readDocx(resolveWorkspaceFile(workspace, relativePath).path);
    if (current) {
      if (receipt?.result.relativePath === relativePath && receipt.result.sha256 === sha256(current)) return receipt.result;
      throw new ApiError(409, "lexorder_draft_exists", "案件中已有同名文件或草稿已被修改，请为新草稿分配编号。");
    }

    const [template, style, matter, legal] = await Promise.all([
      loadTemplate(input.templateId),
      loadStyle(input.styleId),
      readMatterFacts(workspace.path),
      readLegalContext(workspace.path),
    ]);
    const institutionName = legal.forumDetails?.kind === "arbitration-institution"
      ? legal.forumDetails.institutionName ?? "" : "";
    const values = { ...matterPrefill(template, matter, institutionName), ...input.fields };
    const missingFields = getMissingRequiredFields(template.fields, values);
    if (missingFields.length) {
      throw new ApiError(422, "lexorder_draft_missing_fields", "请补齐文书必填字段。", { missingFields });
    }

    const templateBytes = await readFile(join(lexorderResources(), "templates", template.id + ".docx"));
    const contentSnapshotSha256 = sha256(sha256(templateBytes) + canonicalJson(values));
    if (receipt && receipt.contentSnapshotSha256 !== contentSnapshotSha256) {
      throw new ApiError(409, "lexorder_draft_inputs_changed", "案件预填信息或模板已经变更，请为新草稿分配编号。");
    }
    let rendered: Uint8Array;
    try {
      rendered = await renderDocxTemplate(templateBytes, values);
    } catch (error) {
      throw new ApiError(422, "lexorder_draft_render_failed", error instanceof Error ? error.message : "无法填充文书模板。");
    }
    const styled = await applyDocxStyle(rendered, style);
    // The draft ID is allocated before rendering and remains stable across export retries.
    const contentId = input.generatedByAi ? input.draftId : null;
    const { bytes, labelStatus } = markGeneratedDocx(styled.bytes, contentId);
    const result = resultSchema.parse({
      relativePath, sha256: sha256(bytes), contentId, labelStatus, fonts: styled.fonts,
      message: input.generatedByAi ? "草稿，待律师复核" : "文书已生成",
      warnings: labelStatus === "not-written" ? ["标识未写入"] : [],
    });
    // Record the digest before publishing so a retry can recognize a completed write.
    await writeJson(receiptPath, { requestSha256, contentSnapshotSha256, result });
    await saveDocx(workspace, relativePath, bytes);
    return result;
  });
}

export async function restyleDocument(workspace: WorkspaceRoots, request: unknown): Promise<DocumentResult> {
  const { sourcePath, styleId: selectedStyle } = documentRestyleSchema.parse(request);
  if (extname(sourcePath).toLowerCase() !== ".docx") {
    throw new ApiError(400, "lexorder_docx_type", "请选择扩展名为 .docx 的文书。");
  }
  const source = resolveWorkspaceFile(workspace, sourcePath);
  const [original, style] = await Promise.all([readDocx(source.path), loadStyle(selectedStyle)]);
  if (!original) throw new ApiError(404, "lexorder_docx_missing", "在案件文件夹中找不到这份文书。");

  let styled: Awaited<ReturnType<typeof applyDocxStyle>>;
  try {
    styled = await applyDocxStyle(original, style);
  } catch {
    throw new ApiError(422, "lexorder_docx_unreadable", "无法读取这份 DOCX，请先用 Word 或 WPS 将它另存为 DOCX 后重试。");
  }
  const relativePath = documentFolder + "/重新排版-" + randomUUID() + ".docx";
  const result = resultSchema.parse({
    relativePath, sha256: sha256(styled.bytes), contentId: null, labelStatus: "not-applicable",
    message: "版式已应用", warnings: [], fonts: styled.fonts,
  });
  await saveDocx(workspace, relativePath, styled.bytes);
  return result;
}
