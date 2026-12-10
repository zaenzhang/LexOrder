import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { withCourtTable } from "../court-directory.js";
import { createAigcLabel } from "../aigc-label/contract.js";
import { writeAigcLabelToDocx } from "../aigc-label/docx.js";
import { readAigcLabel } from "../aigc-label/readback.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import { compactLocalDate } from "../local-time.js";
import { JurisdictionResourceSnapshotSchema } from "../resource-catalog-schema.js";
import { assertEvidenceCatalogIdentity } from "../evidence/bundle-map.js";
import { applyDocxStyle, DEFAULT_DOCX_STYLE_ID, documentResourceId } from "./apply-style.js";
import { getMissingRequiredFields, renderDocxTemplate, type DraftValues } from "./render.js";
import { listDocumentTemplateResources, loadStyle, loadTemplate, type DraftTemplate } from "./resources.js";

const styleId = documentResourceId.default(DEFAULT_DOCX_STYLE_ID);
const resourceVersion = z.string().min(1).max(128).optional();
const contentVersion = z.string().regex(/^[a-f0-9]{64}$/).optional();
const fieldValues = z.record(z.string(), z.json());
const docxByteLimit = 64 * 1024 * 1024;
const documentFolder = "文书";

export const documentDraftSchema = z.strictObject({
  draftId: z.uuid().transform(value => value.toLowerCase()),
  templateId: documentResourceId,
  resourceVersion,
  templateVersion: contentVersion,
  styleVersion: contentVersion,
  styleId,
  fields: fieldValues,
  generatedByAi: z.boolean().default(false),
});

export const documentRestyleSchema = z.strictObject({
  sourcePath: z.string().trim().min(1).max(4096),
  expectedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  resourceVersion,
  styleVersion: contentVersion,
  styleId,
  evidenceCatalogExportId: z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u).optional(),
});

type MatterFacts = Awaited<ReturnType<typeof readMatterFacts>>;

const resultSchema = z.object({
  relativePath: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  contentId: z.string().nullable(),
  labelStatus: z.enum(["written", "not-written", "not-applicable"]),
  resourceSnapshot: JurisdictionResourceSnapshotSchema.optional(),
  templateVersion: contentVersion,
  styleVersion: contentVersion,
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

const partyFieldRoles = {
  plaintiffs: "plaintiff", defendants: "defendant", thirdParties: "third-party",
  appellants: "appellant", appellees: "appellee", applicants: "applicant", respondents: "respondent",
} satisfies Record<string, MatterFacts["parties"][number]["role"]>;

function matterPrefill(template: DraftTemplate, matter: MatterFacts, arbitrationInstitution = "") {
  // A court's case number is not an arbitration case number, and court documents write the year in full-width brackets.
  const arbitral = arbitrationInstitution !== "" || matter.procedureType?.endsWith("-arbitration") === true;
  const candidates: DraftValues = {
    cause: matter.cause,
    caseNumber: template.id.startsWith("arbitration-") ? arbitral ? matter.caseNumber : ""
      : matter.caseNumber.replace(/^\((\d{4})\)/u, "（$1）"),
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

export async function listDocumentTemplates(workspace: WorkspaceRoots, options?: { templateId?: string; summary?: boolean }) {
  const scope = await jurisdictionProvider.forWorkspace(workspace, "procedure");
  const selection = { resourceVersion: scope.revision, jurisdictions: scope.jurisdictions };
  const templateDirectory = options?.templateId ? jurisdictionProvider.resourcePath(scope, "templates")
    : jurisdictionProvider.resources(scope, "templates")[0]?.path;
  const { templates, styles } = await listDocumentTemplateResources(
    templateDirectory, jurisdictionProvider.resources(scope, "styles")[0]?.path, options?.templateId,
  );
  if (options?.summary || !templates.length) {
    return { ...selection, templates: templates.map(({ id, title, kind, variant, version }) => ({ id, title, kind, variant, version })), styles };
  }
  const matter = await readMatterFacts(workspace.path);
  const forum = scope.context?.forumDetails;
  const institutionName = forum?.kind === "arbitration-institution" ? forum.institutionName ?? "" : "";
  return {
    ...selection,
    templates: templates.map(template => ({ ...template, prefill: matterPrefill(template, matter, institutionName) })),
    styles,
  };
}

export async function readDraftingLookups(workspace?: WorkspaceRoots) {
  const scope = workspace ? await jurisdictionProvider.forWorkspace(workspace, "procedure")
    : await jurisdictionProvider.forSelection([], true);
  async function lookup(kind: "courts" | "causes" | "regions") {
    const [resource] = jurisdictionProvider.resources(scope, kind);
    if (!resource) return { [kind]: [] };
    const data = await readJson(resource.path);
    if (data === undefined) throw new ApiError(500, "lexorder_lookup_missing", "已登记的案件参考资料缺失。", { kind });
    return kind === "courts" ? withCourtTable(data, resource.path) : data;
  }
  const [courts, causes, regions] = await Promise.all(
    [lookup("courts"), lookup("causes"), lookup("regions")],
  );
  return { courts, causes, regions };
}

async function procedureScope(workspace: WorkspaceRoots, expectedVersion?: string) {
  const scope = await jurisdictionProvider.forWorkspace(workspace, "procedure");
  requireVersion(expectedVersion, scope.revision);
  return scope;
}

function requireVersion(expected: string | undefined, actual: string) {
  if (expected !== undefined && expected !== actual) {
    throw new ApiError(409, "lexorder_drafting_scope_changed", "本案程序法域、模板或版式已更新，请刷新文书目录后确认。");
  }
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// JSON object member order has no effect on a retry.
function canonicalJson(input: unknown): string {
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

/** "文书/民事答辩状（买卖合同纠纷）-澄川食品-20261209.docx"; a taken name gets "-2", "-3" and so on. */
async function readableDraftPath(workspace: WorkspaceRoots, templateTitle: string, matter: MatterFacts) {
  const party = matter.parties[0];
  const partyName = party ? party.type === "person" ? party.name : party.organizationName : "";
  const base = [templateTitle, partyName.slice(0, 20), compactLocalDate(new Date())]
    .map(part => part.replace(/[\u0000-\u001f<>:"/\\|?*]/g, "").trim()).filter(Boolean).join("-");
  for (let number = 1; ; number++) {
    const relativePath = documentFolder + "/" + base + (number > 1 ? "-" + number : "") + ".docx";
    if (!await readDocx(resolveWorkspaceFile(workspace, relativePath).path)) return relativePath;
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

    // A retry reuses the saved path; a new draft is named after its template, matter and date.
    let relativePath = receipt?.result.relativePath;
    const current = relativePath ? await readDocx(resolveWorkspaceFile(workspace, relativePath).path) : undefined;
    if (current) {
      if (receipt?.result.sha256 === sha256(current)) return receipt.result;
      throw new ApiError(409, "lexorder_draft_exists", "案件中已有同名文件或草稿已被修改，请为新草稿分配编号。");
    }

    const scope = await procedureScope(workspace, input.resourceVersion);
    const templateDirectory = jurisdictionProvider.resourcePath(scope, "templates");
    const styleDirectory = jurisdictionProvider.resourcePath(scope, "styles");
    const [{ template, document }, style, matter] = await Promise.all([
      loadTemplate(templateDirectory, input.templateId), loadStyle(styleDirectory, input.styleId), readMatterFacts(workspace.path),
    ]);
    requireVersion(input.templateVersion, template.version);
    requireVersion(input.styleVersion, style.version);
    const forum = scope.context?.forumDetails;
    const institutionName = forum?.kind === "arbitration-institution" ? forum.institutionName ?? "" : "";
    const values = { ...matterPrefill(template, matter, institutionName), ...input.fields };
    const missingFields = getMissingRequiredFields(template.fields, values);
    if (missingFields.length) {
      throw new ApiError(422, "lexorder_draft_missing_fields", "请补齐文书必填字段。", { missingFields });
    }

    relativePath ??= await readableDraftPath(workspace, template.title, matter);
    const contentSnapshotSha256 = sha256(canonicalJson({ template: template.version, style: style.version, values, resourceVersion: scope.revision }));
    if (receipt && receipt.contentSnapshotSha256 !== contentSnapshotSha256) {
      throw new ApiError(409, "lexorder_draft_inputs_changed", "案件预填信息或模板已经变更，请为新草稿分配编号。");
    }
    let rendered: Uint8Array;
    try {
      rendered = await renderDocxTemplate(document, values, template.variant ? "【待补】" : "");
    } catch (error) {
      throw new ApiError(422, "lexorder_draft_render_failed", error instanceof Error ? error.message : "无法填充文书模板。");
    }
    const styled = await applyDocxStyle(rendered, style);
    // The draft ID is allocated before rendering and remains stable across export retries.
    const contentId = input.generatedByAi ? input.draftId : null;
    const { bytes, labelStatus } = markGeneratedDocx(styled.bytes, contentId);
    const result = resultSchema.parse({
      relativePath, sha256: sha256(bytes), contentId, labelStatus, fonts: styled.fonts, resourceSnapshot: jurisdictionProvider.snapshot(scope),
      templateVersion: template.version, styleVersion: style.version,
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
  const { sourcePath, expectedSha256, styleId: selectedStyle, resourceVersion, styleVersion, evidenceCatalogExportId } = documentRestyleSchema.parse(request);
  if (extname(sourcePath).toLowerCase() !== ".docx") {
    throw new ApiError(400, "lexorder_docx_type", "请选择扩展名为 .docx 的文书。");
  }
  const source = resolveWorkspaceFile(workspace, sourcePath);
  const scope = await procedureScope(workspace, resourceVersion);
  const [original, style] = await Promise.all([readDocx(source.path), loadStyle(jurisdictionProvider.resourcePath(scope, "styles"), selectedStyle)]);
  requireVersion(styleVersion, style.version);
  if (!original) throw new ApiError(404, "lexorder_docx_missing", "在案件文件夹中找不到这份文书。");
  if (expectedSha256 !== undefined && sha256(original) !== expectedSha256) throw new ApiError(409, "source_changed", "The source version changed. No styled copy was created.");
  if (evidenceCatalogExportId !== undefined) await assertEvidenceCatalogIdentity(workspace, evidenceCatalogExportId, source.path);

  let styled: Awaited<ReturnType<typeof applyDocxStyle>>;
  try {
    styled = await applyDocxStyle(original, style, { keepTableRowsTogether: evidenceCatalogExportId !== undefined });
  } catch {
    throw new ApiError(422, "lexorder_docx_unreadable", "无法读取这份 DOCX，请先用 Word 或 WPS 将它另存为 DOCX 后重试。");
  }
  const relativePath = documentFolder + "/重新排版-" + randomUUID() + ".docx";
  const result = resultSchema.parse({
    relativePath, sha256: sha256(styled.bytes), contentId: null, labelStatus: "not-applicable", resourceSnapshot: jurisdictionProvider.snapshot(scope),
    styleVersion: style.version,
    message: "版式已应用", warnings: [], fonts: styled.fonts,
  });
  await saveDocx(workspace, relativePath, styled.bytes);
  return result;
}
