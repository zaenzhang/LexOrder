import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import type { RedactionApplyRequest, RedactionCandidate, RedactionDestination, RedactionDocument, RedactionEdit, RedactionFormat,
  RedactionOptions, RedactionPreview, RedactionPreviewRequest, RedactionResult, RedactionRestoreRequest, RedactionSegment } from "@legalwork/types/lexorder-redaction";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, workspaceContentPath, type WorkspaceRoots } from "../../project-storage-paths.js";
import type { OcrService } from "../../ocr/service.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { applyRedactionDocx, readRedactionDocx } from "./apply-docx.js";
import { applyRedactionPdf, readRedactionPdf, type RedactionPdfSnapshot } from "./apply-pdf.js";
import { detectSensitiveValues, type DetectedEntity } from "./detectors.js";
import { mappingKey, prepareMappings, readRedactionMap, updateRedactionMap, validateMappingEntries,
  type RedactionBatchReceipt, type RedactionMap } from "./mapping.js";
import { detectNames, matterNameDictionary, type NameModelCatalog } from "./names.js";
import { REDACTION_MAX_CANDIDATES, REDACTION_MAX_TEXT, RedactionApplyRequestSchema, RedactionPreviewRequestSchema,
  RedactionRestoreRequestSchema, RedactionStoredPlanSchema } from "./schema.js";

const MAX_FILE = 64 * 1024 * 1024;
const MAX_BATCH = 256 * 1024 * 1024;
const MAX_PLAN = 64 * 1024 * 1024;
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const emptySignal = () => new AbortController().signal;
export type RedactionDependencies = {
  nameModels?: NameModelCatalog;
  ocr?: OcrService;
  ocrDestinations?: RedactionOptions["ocrEngines"];
};
type Source = { path: string; format: RedactionFormat; bytes: Buffer; sha256: string };
const commonWarnings = [
  "识别候选可能有误认或漏认；未勾选的文字通常保留。DOCX 图片替代文字、批注及字符串属性会转为副本末尾的附加文字；图片本体、不透明内容和 PDF 批注/属性仍按格式说明清理。请逐页核对副本。",
  "脱敏映射表及私有原始快照可还原材料，不要随脱敏副本对外发送；本功能不作不可还原匿名化承诺。",
];

function formatOf(path: string): RedactionFormat {
  const extension = extname(path).toLowerCase();
  if ([".txt", ".md", ".markdown"].includes(extension)) return "text";
  if (extension === ".docx") return "docx";
  if (extension === ".pdf") return "pdf";
  throw new ApiError(400, "lexorder_redaction_format", "请选择 TXT、Markdown、DOCX 或 PDF 材料。" );
}
function materialFile(workspace: WorkspaceRoots, path: string) {
  if (isAbsolute(path) || path.includes("\\") || path.split("/").some(part => part === ".." || [".legalwork", ".opencode"].includes(part.toLowerCase())))
    throw new ApiError(400, "lexorder_redaction_path", "请选择当前案件材料目录中的相对路径；不能选择支持数据或映射表。" );
  const file = resolveWorkspaceFile(workspace, path);
  if (resolve(file.root) !== resolve(workspaceContentPath(workspace))) throw new ApiError(403, "lexorder_redaction_path", "请从当前案件的材料目录选择文件。" );
  return file;
}
async function boundedRead(path: string, limit: number, signal: AbortSignal): Promise<Buffer> {
  const handle = await open(path, "r");
  try {
    const before = await handle.stat();
    if (!before.isFile() || before.size > limit) throw new ApiError(413, "lexorder_redaction_size", "材料须为普通文件，单份不超过 64 MiB、整批不超过 256 MiB。" );
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      signal.throwIfAborted();
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if ((size += bytes.length) > limit) throw new ApiError(413, "lexorder_redaction_size", "材料超过本次处理容量，请拆分为较小批次。" );
      chunks.push(bytes);
    }
    const after = await handle.stat();
    if (size !== after.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs)
      throw new ApiError(409, "lexorder_redaction_source_busy", "材料在读取时发生变化，请保存完毕后重新识别。" );
    return Buffer.concat(chunks, size);
  } finally { await handle.close(); }
}
async function sources(workspace: WorkspaceRoots, paths: string[], signal: AbortSignal): Promise<Source[]> {
  const result: Source[] = [], seen = new Set<string>(); let remaining = MAX_BATCH;
  for (const path of paths) {
    signal.throwIfAborted();
    const file = materialFile(workspace, path), canonical = await realpath(file.path);
    resolveWorkspaceFile(workspace, canonical);
    const canonicalRoot = await realpath(workspaceContentPath(workspace));
    const suffix = relative(canonicalRoot, canonical);
    if (isAbsolute(suffix) || suffix === ".." || suffix.startsWith(".." + sep)
      || suffix.split(sep).some(part => [".legalwork", ".opencode"].includes(part.toLowerCase())))
      throw new ApiError(403, "lexorder_redaction_linked_metadata", "材料链接不能指向案件支持数据、映射表或材料目录之外。");
    const key = process.platform === "win32" ? canonical.toLowerCase() : canonical;
    if (seen.has(key)) continue;
    seen.add(key);
    const bytes = await boundedRead(canonical, Math.min(MAX_FILE, remaining), signal);
    remaining -= bytes.length;
    result.push({ path: file.relativePath, format: formatOf(file.relativePath), bytes, sha256: hash(bytes) });
  }
  return result;
}
function decodeText(bytes: Buffer): { text: string; encode: (text: string) => Buffer } {
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return {
      text: new TextDecoder("utf-16le", { fatal: true }).decode(bytes.subarray(2)),
      encode: text => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]),
    };
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return {
      text: new TextDecoder("utf-16be", { fatal: true }).decode(bytes.subarray(2)),
      encode: text => Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, "utf16le").swap16()]),
    };
    const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bom ? bytes.subarray(3) : bytes),
      encode: text => Buffer.concat([bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(text, "utf8")]) };
  } catch { throw new ApiError(422, "lexorder_redaction_encoding", "文本编码无法识别，请将材料另存为 UTF-8 或带 BOM 的 UTF-16 后再识别。" ); }
}
function applyText(text: string, edits: RedactionEdit[]) {
  let end = 0, result = "";
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    if (edit.start < end || text.slice(edit.start, edit.end) !== edit.original) throw new ApiError(409, "lexorder_redaction_offsets", "材料位置已变化，请重新识别。" );
    result += text.slice(end, edit.start) + edit.replacement; end = edit.end;
  }
  return result + text.slice(end);
}
function ocrChoices(dependencies: RedactionDependencies): RedactionOptions["ocrEngines"] {
  return dependencies.ocr?.listEngines().map(engine => {
    const disclosed = dependencies.ocrDestinations?.find(item => item.id === engine.id);
    return { id: engine.id, label: engine.label, execution: engine.execution,
      destination: disclosed?.destination ?? (engine.execution === "local" ? "当前设备" : `${engine.label}（已配置的 OCR 服务）`),
      model: engine.model, regions: engine.regions };
  }) ?? [];
}
export async function readRedactionOptions(workspace: WorkspaceRoots, dependencies: RedactionDependencies = {}, signal = emptySignal()): Promise<RedactionOptions> {
  const warnings: string[] = [], ocrEngines = ocrChoices(dependencies);
  let nameModels: RedactionDestination[] = [];
  if (dependencies.nameModels) {
    try { nameModels = await dependencies.nameModels.list(AbortSignal.any([signal, AbortSignal.timeout(15_000)])); }
    catch { signal.throwIfAborted(); warnings.push("暂时无法列出已连接的名称识别模型；仍可使用案件名单与号码规则。" ); }
  }
  const map = await readRedactionMap(workspace.path);
  return { warnings, nameModels, ocrEngines, defaultOcrEngineId: ocrEngines.find(item => item.execution === "local" && item.regions)?.id,
    batches: [...map.batches].reverse().map(batch => ({ id: batch.id, createdAt: batch.createdAt, fileCount: batch.files.length })) };
}

/** A preview freezes source hashes, detection offsets, actual destinations and mapping revision. */
export async function previewRedaction(workspace: WorkspaceRoots, raw: RedactionPreviewRequest, dependencies: RedactionDependencies = {}, signal = emptySignal()): Promise<RedactionPreview> {
  const input = RedactionPreviewRequestSchema.parse(raw), previewId = randomUUID();
  const map = await readRedactionMap(workspace.path), facts = await readMatterFacts(workspace.path);
  const inputSources = await sources(workspace, input.paths, signal), documents: RedactionDocument[] = [], pdf: RedactionPdfSnapshot[] = [];
  const destinations: RedactionDestination[] = [];
  const ocrEngines = ocrChoices(dependencies);
  const selectedOcr = input.ocrEngineId ? ocrEngines.find(item => item.id === input.ocrEngineId)
    : ocrEngines.find(item => item.execution === "local" && item.regions);
  if (input.ocrEngineId && !selectedOcr) throw new ApiError(400, "lexorder_redaction_ocr", "所选 OCR 引擎已不可用，请重新选择。" );
  let totalText = 0;
  for (const [index, source] of inputSources.entries()) {
    signal.throwIfAborted();
    const id = `document-${index + 1}`;
    let segments: RedactionSegment[], warnings: string[];
    if (source.format === "docx") ({ segments, warnings } = readRedactionDocx(source.bytes, id));
    else if (source.format === "pdf") {
      const snapshot = await readRedactionPdf(source.bytes, id, {
        ocr: selectedOcr ? dependencies.ocr : undefined, ocrEngineId: selectedOcr?.id, signal,
      });
      segments = snapshot.segments; warnings = snapshot.warnings; pdf.push(snapshot);
      if (segments.some(segment => segment.source === "ocr") && selectedOcr && !destinations.some(item => item.id === selectedOcr.id)) destinations.push(selectedOcr);
    } else {
      const { text } = decodeText(source.bytes);
      if (text.includes("\0")) throw new ApiError(422, "lexorder_redaction_text", "材料包含二进制字符，请另存为普通文本。" );
      segments = [{ id: `${id}:text`, documentId: id, text, label: "正文", source: "text" }]; warnings = [];
    }
    for (const segment of segments) totalText += segment.text.length;
    if (totalText > REDACTION_MAX_TEXT) throw new ApiError(413, "lexorder_redaction_text_size", "本批识别文字超过 200 万字符，请拆分后重试。" );
    documents.push({ id, path: source.path, format: source.format, sha256: source.sha256, segments, warnings });
  }
  const recognizer = input.nameModelId ? await dependencies.nameModels?.resolve(input.nameModelId, signal) : undefined;
  if (input.nameModelId && !recognizer) throw new ApiError(503, "lexorder_redaction_model", "当前名称识别模型未接通，请选择已连接模型或仅用案件名单。" );
  if (recognizer) destinations.push(recognizer.destination);
  const allSegments = documents.flatMap(document => document.segments);
  const { names, warnings } = await detectNames(allSegments, matterNameDictionary(facts), recognizer, signal);
  const detected: Array<DetectedEntity & { segment: RedactionSegment }> = [];
  for (const segment of allSegments) {
    const protectedCourt: Array<{ start: number; end: number }> = [];
    if (facts.court) for (let at = segment.text.indexOf(facts.court); at >= 0; at = segment.text.indexOf(facts.court, at + facts.court.length)) protectedCourt.push({ start: at, end: at + facts.court.length });
    const choices = [...detectSensitiveValues(segment.text), ...names.filter(name => name.segmentId === segment.id)]
      .filter(item => !protectedCourt.some(range => item.start < range.end && item.end > range.start))
      .sort((a, b) => a.start - b.start || b.end - a.end || Number(b.source === "dictionary") - Number(a.source === "dictionary"));
    let previousEnd = -1;
    for (const item of choices) {
      // A longer identifier/address owns overlaps. Never feed overlapping edits to a document writer.
      if (item.start < previousEnd) continue;
      if (item.end <= item.start || segment.text.slice(item.start, item.end) !== item.value) throw new ApiError(500, "lexorder_redaction_detector", "识别器返回了不一致的位置，请联系维护人员。" );
      detected.push({ ...item, segment }); previousEnd = item.end;
      if (detected.length > REDACTION_MAX_CANDIDATES) throw new ApiError(413, "lexorder_redaction_candidates", "本批候选超过 20000 处，请拆分材料后再识别。" );
    }
  }
  const planned = prepareMappings(map, detected);
  const assignments = new Map(planned.assignments.map(item => [item.key, item]));
  const candidates: RedactionCandidate[] = detected.map((item, index) => {
    const assignment = assignments.get(mappingKey(item));
    if (!assignment) throw new ApiError(500, "lexorder_redaction_mapping", "脱敏映射未能生成。" );
    return { id: `candidate-${index + 1}`, documentId: item.segment.documentId, segmentId: item.segment.id,
      start: item.start, end: item.end, kind: item.kind, original: item.value, mappingId: assignment.entryId,
      replacement: assignment.replacement, confidence: item.confidence, source: item.source, notes: item.notes };
  });
  const preview: RedactionPreview = { previewId, createdAt: new Date().toISOString(), mapRevision: map.revision, documents, candidates,
    destinations, warnings: [...commonWarnings, ...warnings] };
  const plan = RedactionStoredPlanSchema.parse({ version: 1, preview, pdf });
  if (Buffer.byteLength(JSON.stringify(plan)) > MAX_PLAN) throw new ApiError(413, "lexorder_redaction_plan", "本批预览信息过大，请减少材料数量。" );
  signal.throwIfAborted();
  await writeJson(await projectLexorderPath(workspace.path, "lexorder", "redaction-previews", previewId + ".json"), plan);
  return preview;
}

function requestDigest(input: RedactionApplyRequest) {
  return hash(JSON.stringify({ previewId: input.previewId, mapRevision: input.mapRevision,
    selections: [...input.selections].sort((a, b) => a.candidateId.localeCompare(b.candidateId)) }));
}
function resultOf(batch: RedactionBatchReceipt, map: RedactionMap, warnings: string[] = commonWarnings): RedactionResult {
  return { batchId: batch.id, mapRevision: map.revision, files: batch.files.map(({ sourcePath, path, format, sha256 }) => ({ sourcePath, path, format, sha256 })), warnings };
}
async function replay(workspace: WorkspaceRoots, batch: RedactionBatchReceipt, map: RedactionMap, digest: string, signal: AbortSignal) {
  if (batch.requestSha256 !== digest) throw new ApiError(409, "lexorder_redaction_already_applied", "该预览已生成副本；修改选择后请重新识别，已有副本不会被覆盖。" );
  for (const file of batch.files) if (hash(await boundedRead(materialFile(workspace, file.path).path, 256 * 1024 * 1024, signal)) !== file.sha256)
    throw new ApiError(409, "lexorder_redaction_output_changed", "已生成的副本被修改，请重新识别生成另一份副本。" );
  return resultOf(batch, map, [...commonWarnings, "已返回该预览之前生成的副本，未重复写入。"]);
}
async function privateSnapshotPath(root: string, reference: string) {
  if (!/^redaction-originals\/[0-9a-f-]{36}\/[0-9]{3}\.bin$/.test(reference)) throw new ApiError(400, "lexorder_redaction_recovery_path", "还原资料路径不正确。" );
  return projectLexorderPath(root, "lexorder", ...reference.split("/"));
}
/** A folder the lawyer can read, named by Beijing date and time; a second batch in the same second gets a suffix. */
async function createDatedOutputDirectory(workspace: WorkspaceRoots) {
  const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium" })
    .format(new Date()).replace(/[-:]/gu, "").replace(" ", "-");
  for (let attempt = 1; ; attempt++) {
    const outputDirectory = `脱敏副本/${stamp}${attempt > 1 ? "-" + attempt : ""}`;
    try { return { outputDirectory, path: await createOutputDirectory(workspace, outputDirectory) }; }
    catch (error) { if (!(error instanceof Error && "code" in error && error.code === "EEXIST") || attempt > 20) throw error; }
  }
}
async function createOutputDirectory(workspace: WorkspaceRoots, relativePath: string) {
  const target = resolveWorkspaceFile(workspace, relativePath);
  await mkdir(dirname(target.path), { recursive: true });
  resolveWorkspaceFile(workspace, relativePath);
  await mkdir(target.path, { mode: 0o700 });
  return target.path;
}

export async function applyRedaction(workspace: WorkspaceRoots, raw: RedactionApplyRequest, signal = emptySignal()): Promise<RedactionResult> {
  const input = RedactionApplyRequestSchema.parse(raw), digest = requestDigest(input);
  const path = await projectLexorderPath(workspace.path, "lexorder", "redaction-previews", input.previewId + ".json");
  return withFileWriteLock(path, async () => {
    const initialMap = await readRedactionMap(workspace.path), previous = initialMap.batches.find(batch => batch.id === input.previewId);
    if (previous) return replay(workspace, previous, initialMap, digest, signal);
    const plan = RedactionStoredPlanSchema.parse(JSON.parse((await boundedRead(path, MAX_PLAN, signal)).toString("utf8")));
    const preview = plan.preview;
    if (preview.previewId !== input.previewId || preview.mapRevision !== input.mapRevision) throw new ApiError(409, "lexorder_redaction_preview", "预览已变化，请重新识别材料。" );
    const selections = new Map(input.selections.map(item => [item.candidateId, item]));
    if (selections.size !== input.selections.length || selections.size !== preview.candidates.length || preview.candidates.some(item => !selections.has(item.id)))
      throw new ApiError(400, "lexorder_redaction_selection", "请提交当前预览每一处候选的选择，不能遗漏或重复条目。" );
    const selected = preview.candidates.filter(item => selections.get(item.id)?.selected), overrides = new Map<string, string>();
    for (const candidate of preview.candidates) {
      const selection = selections.get(candidate.id);
      if (!selection) throw new ApiError(400, "lexorder_redaction_selection", "候选选择不完整。" );
      const current = overrides.get(candidate.mappingId);
      if (current !== undefined && current !== selection.replacement) throw new ApiError(400, "lexorder_redaction_alias", "同一主体的代称不一致，请同步修改后重试。" );
      overrides.set(candidate.mappingId, selection.replacement);
    }
    const originals = await sources(workspace, preview.documents.map(document => document.path), signal);
    for (const document of preview.documents) if (originals.find(source => source.path === document.path)?.sha256 !== document.sha256)
      throw new ApiError(409, "lexorder_redaction_source_changed", "原材料已在预览后改变，请重新识别；尚未生成副本。" );
    const outputBytes: Array<{ document: RedactionDocument; source: Source; bytes: Uint8Array }> = [];
    const warnings = [...preview.warnings]; let outputSize = 0;
    for (const document of preview.documents) {
      signal.throwIfAborted();
      const source = originals.find(item => item.path === document.path);
      if (!source) throw new ApiError(409, "lexorder_redaction_source", "原材料已不存在，请重新识别。" );
      const edits = selected.filter(item => item.documentId === document.id).map(item => ({ segmentId: item.segmentId, start: item.start, end: item.end,
        original: item.original, replacement: overrides.get(item.mappingId) ?? item.replacement }));
      let bytes: Uint8Array;
      if (document.format === "docx") {
        const applied = applyRedactionDocx(source.bytes, edits, { documentId: document.id, segments: document.segments });
        bytes = applied.bytes; warnings.push(...applied.warnings);
      }
      else if (document.format === "pdf") {
        const snapshot = plan.pdf.find(item => item.documentId === document.id);
        if (!snapshot) throw new ApiError(409, "lexorder_redaction_pdf", "PDF 预览数据不完整，请重新识别。" );
        const applied = await applyRedactionPdf(source.bytes, snapshot, edits, signal); bytes = applied.bytes; warnings.push(...applied.warnings);
      } else {
        const decoded = decodeText(source.bytes); bytes = decoded.encode(applyText(decoded.text, edits));
      }
      if ((outputSize += bytes.byteLength) > MAX_BATCH) throw new ApiError(413, "lexorder_redaction_output_size", "副本总量超过 256 MiB，请拆分材料后重试。" );
      outputBytes.push({ document, source, bytes });
    }
    const writtenDirectories: string[] = [];
    try {
      const updated = await updateRedactionMap(workspace.path, input.mapRevision, async current => {
        const proposed = prepareMappings(current, preview.candidates.map(item => ({ kind: item.kind, value: item.original })));
        const keep = new Set([...current.entries.map(item => item.id), ...selected.map(item => item.mappingId)]);
        const changed = new Set(selected.map(item => item.mappingId));
        const entries = validateMappingEntries(proposed.entries.filter(item => keep.has(item.id)).map(item => ({ ...item,
          replacement: changed.has(item.id) ? overrides.get(item.id) ?? item.replacement : item.replacement })));
        signal.throwIfAborted();
        const { outputDirectory, path: createdDirectory } = await createDatedOutputDirectory(workspace);
        writtenDirectories.push(createdDirectory);
        const privateDirectory = await projectLexorderPath(workspace.path, "lexorder", "redaction-originals", input.previewId);
        await mkdir(dirname(privateDirectory), { recursive: true, mode: 0o700 });
        await projectLexorderPath(workspace.path, "lexorder", "redaction-originals", input.previewId);
        await mkdir(privateDirectory, { mode: 0o700 }); writtenDirectories.push(privateDirectory);
        const files: RedactionBatchReceipt["files"] = [];
        for (const [index, output] of outputBytes.entries()) {
          signal.throwIfAborted();
          const number = String(index + 1).padStart(3, "0"), recoveryPath = `redaction-originals/${input.previewId}/${number}.bin`;
          const path = `${outputDirectory}/材料-${number}-脱敏${extname(output.document.path).toLowerCase()}`;
          await writeFile(await privateSnapshotPath(workspace.path, recoveryPath), output.source.bytes, { flag: "wx", mode: 0o600 });
          await writeFile(materialFile(workspace, path).path, output.bytes, { flag: "wx", mode: 0o600 });
          files.push({ sourcePath: output.document.path, path, format: output.document.format, sha256: hash(output.bytes), sourceSha256: output.source.sha256, recoveryPath });
        }
        const receipt: RedactionBatchReceipt = { id: input.previewId, createdAt: new Date().toISOString(), requestSha256: digest, files };
        return { entries, receipt, value: receipt };
      });
      // Map has committed; cleanup failures must never delete valid delivered copies.
      await rm(path, { force: true }).catch(() => undefined);
      return resultOf(updated.value, updated.map, [...new Set(warnings)]);
    } catch (error) {
      // An uncertain map commit may already reference these files. Keep both
      // the delivered copies and recovery snapshots until it can be inspected.
      const preserveOutputs = error instanceof ApiError && typeof error.details === "object" && error.details !== null
        && "preserveOutputs" in error.details && error.details.preserveOutputs === true;
      if (!preserveOutputs) for (const directory of writtenDirectories.reverse()) await rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
  });
}

/** Restore this exact batch into new files, including original layout/images; never reverse ambiguous aliases. */
export async function restoreRedaction(workspace: WorkspaceRoots, raw: RedactionRestoreRequest, signal = emptySignal()): Promise<RedactionResult> {
  const input = RedactionRestoreRequestSchema.parse(raw), map = await readRedactionMap(workspace.path);
  const batch = map.batches.find(item => item.id === input.batchId);
  if (!batch) throw new ApiError(404, "lexorder_redaction_batch", "找不到该脱敏批次的还原记录。" );
  const restored: Array<{ file: RedactionBatchReceipt["files"][number]; bytes: Buffer }> = []; let size = 0;
  for (const file of batch.files) {
    const bytes = await boundedRead(await privateSnapshotPath(workspace.path, file.recoveryPath), MAX_FILE, signal);
    if (hash(bytes) !== file.sourceSha256) throw new ApiError(409, "lexorder_redaction_recovery_changed", "原始快照已变化，不能保证完整还原；未生成还原副本。" );
    if ((size += bytes.length) > MAX_BATCH) throw new ApiError(413, "lexorder_redaction_recovery_size", "本批还原资料超过容量。" );
    restored.push({ file, bytes });
  }
  const directoryReference = `还原副本/${input.batchId}-${randomUUID()}`, directory = await createOutputDirectory(workspace, directoryReference);
  try {
    const files: RedactionResult["files"] = [];
    for (const [index, { file, bytes }] of restored.entries()) {
      signal.throwIfAborted();
      const path = `${directoryReference}/材料-${String(index + 1).padStart(3, "0")}-还原${extname(file.sourcePath).toLowerCase()}`;
      await writeFile(materialFile(workspace, path).path, bytes, { flag: "wx", mode: 0o600 });
      files.push({ sourcePath: file.sourcePath, path, format: file.format, sha256: file.sourceSha256 });
    }
    return { batchId: batch.id, mapRevision: map.revision, files, warnings: ["已从该批次私有原始快照完整还原为新副本，含原始个人信息。原件及脱敏副本均未改变。"] };
  } catch (error) { await rm(directory, { recursive: true, force: true }).catch(() => undefined); throw error; }
}
