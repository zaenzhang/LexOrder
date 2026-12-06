import { lstat, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { ApiError } from "../../errors.js";
import type { ServerConfig } from "../../types.js";
import { isMissingFile } from "../json-store.js";
import { MatterFactsPatchSchema, MatterFactsSchema, type MatterFacts, type MatterFactsPatch } from "../schema.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { OaMappingSchema, type OaMapping, type OaMappingInfo } from "./schema.js";
import { requireOaRemoteId } from "./remote-id.js";
import genericRest from "./mappings/generic-rest.json" with { type: "json" };
import csvLike from "./mappings/csv-like.json" with { type: "json" };

type MappingConfig = Pick<ServerConfig, "configPath">;
type FieldRule = OaMapping["fields"][number];
export type OaDecodedRecord = { remoteId: string; facts: MatterFactsPatch };
export type OaDecodedPage = { records: OaDecodedRecord[]; nextCursor?: string };
export const oaMaxPageRecords = 2000;
const maxMappingBytes = 128 * 1024;
const unsafeKeys = new Set(["__proto__", "prototype", "constructor"]);

function invalid(message: string): never {
  throw new ApiError(400, "lexorder_oa_mapping", message);
}

function invalidResponse(message: string): never {
  throw new ApiError(502, "lexorder_oa_response", message);
}

function object(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Mapping files are data; no JavaScript, expressions, inherited properties or array selectors. */
function inspectMappingData(value: unknown, depth = 0): void {
  if (depth > 20) invalid("OA 映射文件嵌套过深。");
  if (Array.isArray(value)) {
    for (const item of value) inspectMappingData(item, depth + 1);
  } else if (object(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (unsafeKeys.has(key)) invalid("OA 映射文件包含不支持的属性名称。");
      inspectMappingData(child, depth + 1);
    }
  } else if (value !== null && typeof value === "object") {
    invalid("OA 映射文件只能使用 JSON 对象。");
  }
}

function pathParts(path: string): string[] {
  if (!path) return [];
  const parts = path.split(".");
  if (parts.length > 16 || parts.some(part => !part || unsafeKeys.has(part) || /[\u0000-\u001f\u007f\[\]]/.test(part))) {
    invalid("OA 字段路径需使用点分隔的对象字段，最多 16 层。");
  }
  return parts;
}

function overlap(left: string, right: string): boolean {
  return left === right || left.startsWith(right + ".") || right.startsWith(left + ".");
}

function active(rule: FieldRule, direction: "pull" | "push") {
  return rule.direction === "both" || rule.direction === direction;
}

export function validateOaMapping(raw: unknown): OaMapping {
  inspectMappingData(raw);
  const parsed = OaMappingSchema.safeParse(raw);
  if (!parsed.success) invalid("OA 映射文件格式不正确，请核对版本、字段路径和枚举表。");
  const mapping = parsed.data;
  for (const path of [mapping.pullRecordsPath, mapping.pushRecordPath, mapping.idPath,
    ...mapping.fields.map(rule => rule.source), ...(mapping.pagination ? [mapping.pagination.nextCursorPath] : [])]) pathParts(path);
  for (const direction of ["pull", "push"] satisfies ("pull" | "push")[]) {
    const rules = mapping.fields.filter(rule => active(rule, direction));
    if (new Set(rules.map(rule => rule.target)).size !== rules.length) {
      invalid("OA 映射的同一同步方向不能重复指定案件字段。");
    }
    for (let index = 0; index < rules.length; index += 1) {
      if (rules.slice(index + 1).some(other => overlap(rules[index].source, other.source))) {
        invalid("OA 映射的同一同步方向存在重复或互相覆盖的字段路径。");
      }
      if (direction === "push" && overlap(rules[index].source, mapping.idPath)) {
        invalid("OA 推送字段不能覆盖记录编号路径。");
      }
    }
  }
  for (const rule of mapping.fields) {
    if (rule.target === "parties" && (rule.enum || rule.pushEnum)) invalid("当事人字段需使用结构化数组，不能设置枚举转换。");
    for (const [remote, value] of Object.entries(rule.enum ?? {})) {
      const field = MatterFactsPatchSchema.safeParse({ [rule.target]: value });
      if (!field.success || field.data[rule.target] !== value || (remote === "" && value !== "")) {
        invalid("OA 枚举转换的目标值不符合案件字段格式。");
      }
    }
    for (const [value, remote] of Object.entries(rule.pushEnum ?? {})) {
      const field = MatterFactsPatchSchema.safeParse({ [rule.target]: value });
      if (!field.success || field.data[rule.target] !== value || (value === "" && remote !== "")) {
        invalid("OA 推送枚举的案件值不符合字段格式。");
      }
    }
    if (active(rule, "push") && rule.enum) {
      const groups = new Map<string, string[]>();
      for (const [remote, local] of Object.entries(rule.enum)) groups.set(local, [...(groups.get(local) ?? []), remote]);
      for (const [local, remotes] of groups) {
        if (remotes.length > 1 && (!rule.pushEnum || !Object.hasOwn(rule.pushEnum, local))) {
          invalid("OA 枚举存在多个来源值，请用 pushEnum 明确推送值。");
        }
      }
      for (const [local, remote] of Object.entries(rule.pushEnum ?? {})) {
        if (!Object.hasOwn(rule.enum, remote) || rule.enum[remote] !== local) {
          invalid("OA 拉取和推送枚举不能互相矛盾。");
        }
      }
    }
  }
  return mapping;
}

async function mappings(config: MappingConfig): Promise<OaMapping[]> {
  const result = [validateOaMapping(genericRest), validateOaMapping(csvLike)];
  const directory = lexorderSettingsPath(config, "oa-mappings");
  const info = await lstat(directory).catch((error: unknown) => {
    if (isMissingFile(error)) return undefined;
    throw new ApiError(500, "lexorder_oa_mapping_files", "无法读取 OA 映射目录。");
  });
  if (info) {
    if (!info.isDirectory() || info.isSymbolicLink()) invalid("OA 映射目录必须是普通目录。");
    const entries = (await readdir(directory, { withFileTypes: true })).filter(entry => entry.name.endsWith(".json"));
    if (entries.length > 100) invalid("OA 自定义映射文件不能超过 100 份。");
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (!entry.isFile() || entry.isSymbolicLink()) invalid("OA 映射文件必须是普通 JSON 文件。");
      const path = join(directory, entry.name);
      const file = await lstat(path);
      if (!file.isFile() || file.isSymbolicLink() || file.size > maxMappingBytes) invalid("OA 映射文件格式或大小不正确，单份最多 128 KB。");
      let raw: unknown;
      try {
        const content = await readFile(path, "utf8");
        if (Buffer.byteLength(content) > maxMappingBytes) invalid("OA 映射文件超过 128 KB。");
        raw = JSON.parse(content);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        invalid("无法读取 OA 映射文件，请核对 JSON 格式和文件权限。");
      }
      const mapping = validateOaMapping(raw);
      if (entry.name !== mapping.id + ".json") invalid("OA 映射文件名必须是映射 id 加 .json。");
      result.push(mapping);
    }
  }
  if (new Set(result.map(mapping => mapping.id)).size !== result.length) invalid("OA 映射 id 重复，请为自定义映射使用独立名称。");
  return result;
}

export async function listOaMappings(config: MappingConfig): Promise<OaMappingInfo[]> {
  return (await mappings(config)).map(({ id, name, description }) => ({ id, name, description }));
}

export async function readOaMapping(config: MappingConfig, id: string): Promise<OaMapping> {
  const mapping = (await mappings(config)).find(item => item.id === id);
  if (!mapping) throw new ApiError(400, "lexorder_oa_mapping_missing", "找不到所选 OA 映射，请重新选择或安装映射文件。");
  return mapping;
}

function readPath(root: unknown, path: string): unknown {
  let value = root;
  for (const key of pathParts(path)) {
    if (!object(value) || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

function writePath(root: Record<string, unknown>, path: string, value: unknown): void {
  const parts = pathParts(path);
  const last = parts.pop();
  if (!last) invalid("OA 写入字段路径不能为空。");
  let target = root;
  for (const key of parts) {
    const child = target[key];
    if (child === undefined) {
      const next: Record<string, unknown> = {};
      target[key] = next;
      target = next;
    } else if (object(child)) target = child;
    else invalid("OA 推送字段路径互相覆盖。");
  }
  if (Object.hasOwn(target, last)) invalid("OA 推送字段路径重复。");
  target[last] = value;
}

function remoteId(value: unknown): string {
  if (typeof value === "number" && Number.isSafeInteger(value)) return requireOaRemoteId(String(value), 502);
  if (typeof value === "string") return requireOaRemoteId(value, 502);
  return invalidResponse("OA 案件缺少有效的记录编号。");
}

function pullValue(rule: FieldRule, value: unknown): unknown {
  // An explicit empty string is the protocol's clear value, even for an enum.
  if (!rule.enum || value === "") return value;
  const key = typeof value === "string" ? value : typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value)) ? String(value) : undefined;
  if (key === undefined || !Object.hasOwn(rule.enum, key)) invalidResponse("OA 返回了映射未声明的枚举值，请更新映射后重试。");
  return rule.enum[key];
}

function pushValue(rule: FieldRule, value: unknown): unknown {
  if (value === "" || (!rule.enum && !rule.pushEnum)) return value;
  if (typeof value !== "string") invalid("OA 推送枚举只支持字符串案件字段。");
  if (rule.pushEnum && Object.hasOwn(rule.pushEnum, value)) return rule.pushEnum[value];
  const choices = Object.entries(rule.enum ?? {}).filter(([, local]) => local === value);
  if (choices.length !== 1) invalid("案件字段没有唯一的 OA 推送枚举，请补充映射。");
  return choices[0][0];
}

export function decodeOaPage(input: OaMapping, raw: unknown): OaDecodedPage {
  const mapping = validateOaMapping(input);
  const rows = readPath(raw, mapping.pullRecordsPath);
  if (!Array.isArray(rows) || rows.length > oaMaxPageRecords) invalidResponse("OA 案件清单格式不正确，每页最多 2000 条记录。");
  const seen = new Set<string>();
  const records = rows.map((row): OaDecodedRecord => {
    if (!object(row)) invalidResponse("OA 案件清单包含无效记录。");
    const id = remoteId(readPath(row, mapping.idPath));
    if (seen.has(id)) invalidResponse("OA 同一页出现重复记录编号，未合并该页。");
    seen.add(id);
    const fields: Record<string, unknown> = {};
    for (const rule of mapping.fields.filter(item => active(item, "pull"))) {
      const value = readPath(row, rule.source);
      // Missing/null means not supplied, rather than a destructive clear.
      if (value !== undefined && value !== null) fields[rule.target] = pullValue(rule, value);
    }
    const parsed = MatterFactsPatchSchema.safeParse(fields);
    if (!parsed.success || (parsed.data.parties && parsed.data.parties.length > 500)) {
      invalidResponse("OA 案件字段格式不正确，请核对文本、日期、程序类型和当事人结构。");
    }
    return { remoteId: id, facts: parsed.data };
  });
  const cursor = mapping.pagination ? readPath(raw, mapping.pagination.nextCursorPath) : undefined;
  if (cursor === undefined || cursor === null || cursor === "") return { records };
  if (typeof cursor === "string" && cursor.length <= 2048) return { records, nextCursor: cursor };
  if (typeof cursor === "number" && Number.isSafeInteger(cursor)) return { records, nextCursor: String(cursor) };
  return invalidResponse("OA 分页游标格式不正确。");
}

export function encodeOaRecord(input: OaMapping, inputFacts: MatterFacts, id: string): Record<string, unknown> {
  const mapping = validateOaMapping(input);
  const facts = MatterFactsSchema.safeParse(inputFacts);
  if (!facts.success || (facts.data.parties.length > 500)) invalid("案件信息格式不正确，无法推送到 OA。");
  const record: Record<string, unknown> = {};
  writePath(record, mapping.idPath, requireOaRemoteId(id));
  for (const rule of mapping.fields.filter(item => active(item, "push"))) {
    const value = facts.data[rule.target];
    if (value !== undefined) writePath(record, rule.source, pushValue(rule, value));
  }
  if (!mapping.pushRecordPath) return record;
  const payload: Record<string, unknown> = {};
  writePath(payload, mapping.pushRecordPath, record);
  return payload;
}

/** A push acknowledgement may omit an ID; the adapter then keeps its stable outbound ID. */
export function readRemoteId(input: OaMapping, response: unknown): string | undefined {
  const mapping = validateOaMapping(input);
  const value = readPath(readPath(response, mapping.pushRecordPath), mapping.idPath);
  return value === undefined || value === null ? undefined : remoteId(value);
}
