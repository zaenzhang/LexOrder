import type { RedactionFormat, RedactionKind } from "@legalwork/types/lexorder-redaction";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { normalizeIdentifier, normalizeWidth } from "./detectors.js";

export type MappingSeed = { kind: RedactionKind; value: string; subjectKey?: string };
export type MappingEntry = {
  id: string;
  key: string;
  kind: RedactionKind;
  aliases: string[];
  replacement: string;
  subjectKey?: string;
};
export type RedactionBatchReceipt = {
  id: string;
  createdAt: string;
  requestSha256: string;
  files: Array<{ sourcePath: string; path: string; format: RedactionFormat; sha256: string; sourceSha256: string; recoveryPath: string }>;
};
export type RedactionMap = {
  version: 1;
  revision: number;
  updatedAt: string;
  entries: MappingEntry[];
  batches: RedactionBatchReceipt[];
};
export type MappingPlan = {
  entries: MappingEntry[];
  assignments: Array<{ key: string; entryId: string; replacement: string }>;
};

const kindSchema = z.enum(["person", "organization", "resident_id", "mobile", "landline", "bank_card", "credit_code", "passport", "plate", "email", "wechat", "address"]);
const replacementSchema = z.string().min(1).max(1024)
  .refine(value => value.trim().length > 0 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value), "代称不能为空，不能包含换行或不可见控制字符。");
const entrySchema: z.ZodType<MappingEntry> = z.strictObject({
  id: z.string().regex(/^rmap-[a-f0-9]{32}$/),
  key: z.string().min(1).max(128),
  kind: kindSchema,
  aliases: z.array(z.string().min(1).max(10000)).min(1),
  replacement: replacementSchema,
  subjectKey: z.string().min(1).max(1000).optional(),
});
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const relativePath = z.string().min(1).max(4096).refine(value => !value.startsWith("/") && !value.includes("\\") && !value.includes("\0") && !value.split("/").includes("..") && !/^[A-Za-z]:/.test(value));
const receiptSchema: z.ZodType<RedactionBatchReceipt> = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),
  createdAt: z.string().datetime({ offset: true }),
  requestSha256: digest,
  files: z.array(z.strictObject({
    sourcePath: relativePath,
    path: relativePath,
    format: z.enum(["text", "docx", "pdf"]),
    sha256: digest,
    sourceSha256: digest,
    recoveryPath: relativePath,
  })).min(1).max(1000),
}).superRefine((receipt, context) => {
  const outputs = new Set<string>();
  const recovery = new Set<string>();
  for (const [index, file] of receipt.files.entries()) {
    if (!file.recoveryPath.startsWith(`redaction-originals/${receipt.id}/`) || !file.recoveryPath.endsWith(".bin")) {
      context.addIssue({ code: "custom", path: ["files", index, "recoveryPath"], message: "还原副本须位于本批次的私有原件目录。" });
    }
    if (outputs.has(file.path) || recovery.has(file.recoveryPath)) context.addIssue({ code: "custom", path: ["files", index], message: "同批次出件与还原路径不能重复。" });
    outputs.add(file.path);
    recovery.add(file.recoveryPath);
  }
});
const mapSchema: z.ZodType<RedactionMap> = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  updatedAt: z.union([z.literal(""), z.string().datetime({ offset: true })]),
  entries: z.array(entrySchema),
  batches: z.array(receiptSchema),
});

function normalizedValue(seed: MappingSeed): string {
  const value = normalizeWidth(seed.value).trim();
  switch (seed.kind) {
    case "resident_id": case "bank_card": case "credit_code": case "passport": case "plate":
      return normalizeIdentifier(value).replace(/[·.]/g, "");
    case "mobile": return normalizeIdentifier(value).replace(/^\+?86(?=1\d{10}$)/, "");
    case "landline": return normalizeIdentifier(value).replace(/[()]/g, "").replace(/^\+?86(?=0)/, "").replace(/(?:分机|EXT\.?|转)[:：]?/g, "#");
    case "wechat": return value.toLowerCase();
    case "email": {
      const separator = value.lastIndexOf("@");
      return separator < 0 ? value : value.slice(0, separator + 1) + value.slice(separator + 1).toLowerCase();
    }
    case "person": case "organization":
      // Unlike the reference conflict-search normalizer, never drop company
      // suffixes, parenthesized regions, branches or geographic prefixes.
      return value.replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, "").replace(/\s+/gu, " ");
    case "address": return value.replace(/\s+/gu, " ");
  }
}

const displayedAlias = (value: string) => normalizeWidth(value).replace(/\p{Cf}/gu, "").trim().toLowerCase();
const privacyComparable = (seed: MappingSeed) => normalizedValue(seed).replace(/\p{Cf}/gu, "").toLowerCase();

export function mappingKey(seed: MappingSeed): string {
  const parsedKind = kindSchema.safeParse(seed.kind);
  if (!parsedKind.success || !seed.value.trim() || seed.value.length > 10000 || seed.subjectKey !== undefined && (!seed.subjectKey.trim() || seed.subjectKey.length > 1000)) {
    throw new ApiError(400, "lexorder_redaction_mapping_seed", "脱敏映射内容不完整，请重新识别材料。");
  }
  if (!privacyComparable(seed)) throw new ApiError(400, "lexorder_redaction_mapping_seed", "脱敏内容归一后为空，请重新识别材料。");
  const identity = seed.subjectKey && (seed.kind === "person" || seed.kind === "organization")
    ? `subject:${seed.subjectKey}` : `value:${normalizedValue(seed)}`;
  return `${seed.kind}:${createHash("sha256").update(identity).digest("hex")}`;
}

function defaultReplacement(seed: MappingSeed, sequence: number): string {
  const value = normalizedValue(seed);
  const mask = (prefix: number, suffix: number) => value.slice(0, prefix) + "*".repeat(Math.max(1, value.length - prefix - suffix)) + value.slice(-suffix);
  switch (seed.kind) {
    case "person": {
      const compound = /^(?:欧阳|司马|上官|诸葛|东方|皇甫|尉迟|公孙|慕容|司徒|司空|夏侯|令狐|长孙|宇文|轩辕|南宫|独孤|南门|呼延|万俟)/u.exec(value);
      return `${compound?.[0] ?? Array.from(value)[0] ?? "人"}某`;
    }
    case "organization": {
      const label = "甲乙丙丁戊己庚辛壬癸".charAt(sequence - 1) || `第${sequence}`;
      return `${label}${/(?:公司|企业|合作社|商行|商店|厂)$/u.test(value) ? "公司" : "机构"}`;
    }
    case "resident_id": return value.length === 18 ? mask(6, 4) : `身份证${sequence}`;
    case "mobile": return value.length === 11 ? mask(3, 4) : `手机${sequence}`;
    case "landline": return value.length > 5 ? mask(3, 2) : `电话${sequence}`;
    case "bank_card": return value.length > 8 ? mask(4, 4) : `银行账户${sequence}`;
    case "credit_code": return value.length === 18 ? mask(6, 4) : `信用代码${sequence}`;
    case "passport": return value.length > 3 ? mask(1, 2) : `护照${sequence}`;
    case "plate": return value.length > 4 ? mask(2, 2) : `车牌${sequence}`;
    case "email": {
      const separator = value.lastIndexOf("@");
      // The domain usually names the employer, so only its ending stays.
      const ending = value.slice(separator).match(/\.[^.]+$/u)?.[0] ?? "";
      return separator > 0 ? `${Array.from(value)[0]}***@***${ending}` : `邮箱${sequence}`;
    }
    case "wechat": return `微信号${sequence}`;
    case "address": return `〔地址${sequence}〕`;
  }
}

/** Assign stable aliases without mutating persisted entries or the caller's list. */
export function prepareMappings(current: RedactionMap, seeds: readonly MappingSeed[]): MappingPlan {
  const entries = current.entries.map(entry => ({ ...entry, aliases: [...entry.aliases] }));
  const byKey = new Map(entries.map(entry => [entry.key, entry]));
  const used = new Set(entries.map(entry => displayedAlias(entry.replacement)));
  const counts = new Map<RedactionKind, number>();
  for (const entry of entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  const assignments: MappingPlan["assignments"] = [];
  for (const seed of seeds) {
    const key = mappingKey(seed);
    let entry = byKey.get(key);
    if (!entry) {
      const count = (counts.get(seed.kind) ?? 0) + 1;
      counts.set(seed.kind, count);
      let base = defaultReplacement(seed, count);
      const original = privacyComparable(seed);
      const revealsOriginal = (replacement: string) => privacyComparable({ ...seed, value: replacement }).includes(original);
      if (revealsOriginal(base)) base = "〔已隐藏〕";
      if (revealsOriginal(base)) base = "●";
      if (revealsOriginal(base)) base = "◆";
      let replacement = base;
      let collision = 1;
      while (used.has(displayedAlias(replacement)) || revealsOriginal(replacement)) replacement = `${base}${++collision}`;
      entry = {
        id: `rmap-${createHash("sha256").update(key).digest("hex").slice(0, 32)}`,
        key, kind: seed.kind, aliases: [seed.value], replacement,
        ...(seed.subjectKey === undefined ? {} : { subjectKey: seed.subjectKey }),
      };
      entries.push(entry);
      byKey.set(key, entry);
      used.add(displayedAlias(replacement));
    } else if (!entry.aliases.includes(seed.value)) entry.aliases.push(seed.value);
    assignments.push({ key, entryId: entry.id, replacement: entry.replacement });
  }
  return { entries: validateMappingEntries(entries), assignments };
}

/** UI overrides are validated verbatim; conflicting user edits are never silently renamed. */
export function validateMappingEntries(input: readonly MappingEntry[]): MappingEntry[] {
  const parsed = z.array(entrySchema).safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_redaction_mapping_input", "请检查代称内容；代称不能为空或包含换行、控制字符。", { issues: parsed.error.issues });
  const ids = new Set<string>();
  const keys = new Set<string>();
  const replacements = new Map<string, string>();
  for (const entry of parsed.data) {
    if (ids.has(entry.id) || keys.has(entry.key)) throw new ApiError(400, "lexorder_redaction_mapping_duplicate", "脱敏主体标识重复，请重新识别材料。");
    const expectedId = `rmap-${createHash("sha256").update(entry.key).digest("hex").slice(0, 32)}`;
    if (entry.id !== expectedId || entry.aliases.some(value => mappingKey({ kind: entry.kind, value, subjectKey: entry.subjectKey }) !== entry.key)) {
      throw new ApiError(400, "lexorder_redaction_mapping_identity", "脱敏主体与原文不对应，请重新识别材料。");
    }
    const normalizedReplacement = displayedAlias(entry.replacement);
    if (!normalizedReplacement) throw new ApiError(400, "lexorder_redaction_mapping_input", "代称不能仅包含空白或不可见字符。");
    if (entry.aliases.some(value => privacyComparable({ kind: entry.kind, value: entry.replacement }).includes(privacyComparable({ kind: entry.kind, value })))) {
      throw new ApiError(400, "lexorder_redaction_unchanged", "代称仍含完整原文；请更换代称，或取消勾选该项。");
    }
    if (replacements.has(normalizedReplacement)) {
      throw new ApiError(400, "lexorder_redaction_mapping_collision", "两个不同主体使用了相同代称；请增加数字或改用不同代称。", { mappingIds: [replacements.get(normalizedReplacement), entry.id] });
    }
    ids.add(entry.id);
    keys.add(entry.key);
    replacements.set(normalizedReplacement, entry.id);
  }
  return parsed.data;
}

export async function readRedactionMap(root: string): Promise<RedactionMap> {
  const path = await projectLexorderPath(root, "lexorder", "redaction-map.json");
  try {
    const raw = await readJson(path);
    if (raw === undefined) return { version: 1, revision: 0, updatedAt: "", entries: [], batches: [] };
    const saved = mapSchema.parse(raw);
    validateMappingEntries(saved.entries);
    const ids = new Set<string>();
    for (const receipt of saved.batches) {
      if (ids.has(receipt.id)) throw new Error("duplicate_batch");
      ids.add(receipt.id);
    }
    return saved;
  } catch {
    throw new ApiError(503, "lexorder_redaction_map_unreadable", "脱敏映射表无法读取。原件和已有副本保留，请恢复 redaction-map.json 后重试。");
  }
}

/** Serialize preview/application races and publish the map atomically after copies exist. */
export async function updateRedactionMap<T>(
  root: string,
  expectedRevision: number,
  action: (current: RedactionMap) => Promise<{ entries: MappingEntry[]; receipt?: RedactionBatchReceipt; value: T }>,
): Promise<{ map: RedactionMap; value: T }> {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new ApiError(400, "lexorder_redaction_revision", "请使用当前脱敏预览的修订号。");
  const path = await projectLexorderPath(root, "lexorder", "redaction-map.json");
  return withFileWriteLock(path, async () => {
    const current = await readRedactionMap(root);
    if (current.revision !== expectedRevision) throw new ApiError(409, "lexorder_redaction_revision", "另一处已更新脱敏映射，请重新识别材料后再生成副本。", { expectedRevision, currentRevision: current.revision });
    if (current.revision >= Number.MAX_SAFE_INTEGER) throw new ApiError(422, "lexorder_redaction_revision_limit", "映射修订号已达到可记录范围，请联系维护人员。");
    const result = await action(structuredClone(current));
    const entries = validateMappingEntries(result.entries);
    const nextById = new Map(entries.map(entry => [entry.id, entry]));
    for (const previous of current.entries) {
      const next = nextById.get(previous.id);
      if (!next || next.key !== previous.key || next.kind !== previous.kind || previous.aliases.some(alias => !next.aliases.includes(alias))) {
        throw new ApiError(409, "lexorder_redaction_mapping_history", "已有主体或原文别名被移除，请重新识别材料后再生成副本。");
      }
    }
    const parsedReceipt = result.receipt === undefined ? undefined : receiptSchema.safeParse(result.receipt);
    if (parsedReceipt && !parsedReceipt.success) throw new ApiError(400, "lexorder_redaction_receipt", "脱敏批次的出件和还原记录不完整，未保存映射表。");
    const receipt = parsedReceipt?.data;
    if (receipt && current.batches.some(batch => batch.id === receipt.id)) throw new ApiError(409, "lexorder_redaction_batch_duplicate", "该批次已生成，不能覆盖已有副本。");
    const map: RedactionMap = {
      version: 1, revision: current.revision + 1, updatedAt: new Date().toISOString(), entries,
      batches: receipt === undefined ? current.batches : [...current.batches, receipt],
    };
    try { await projectLexorderPath(root, "lexorder", "redaction-map.json"); await writeJson(path, map); }
    catch {
      // atomicPrivateFile can reject during temporary-file cleanup *after*
      // rename committed. Never let a caller delete copies referenced by a map
      // that may already be durable. Re-read under this same write lock.
      const uncertain = () => new ApiError(503, "lexorder_redaction_map_uncertain",
        "无法确认脱敏映射是否已保存；本批副本和还原资料已保留。请恢复案件文件夹访问后重试；若无该批次记录，请重新识别生成新批次，并保留本批资料供核查。",
        { preserveOutputs: true, batchId: receipt?.id });
      let observed: unknown;
      try { await projectLexorderPath(root, "lexorder", "redaction-map.json"); observed = await readJson(path); }
      catch { throw uncertain(); }
      if (JSON.stringify(observed) === JSON.stringify(map)) return { map, value: result.value };
      if (observed !== undefined && JSON.stringify(observed) !== JSON.stringify(current)) throw uncertain();
      throw new ApiError(503, "lexorder_redaction_map_write", "脱敏映射表未能保存，请检查案件文件夹权限与可用空间后重试。");
    }
    return { map, value: result.value };
  });
}
