// @ts-check
// LW-P10S: a manually invoked comparison report, never a test runner.
// Authoring this file does not run it. Use Bun to load the existing TS sources.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{law: string, article: string, url: string}} Basis */
/** @typedef {{path: string, expected: unknown, actual: unknown, reason: string}} Difference */
/** @typedef {{schemaVersion: 1, id: string, category: string, title: string, status: "draft", synthetic: true, adapter: string, inputFile: string, basis: Basis[], notes: string[], manualChecks: string[], knownGaps: string[], expected: unknown}} Sample */
/** @typedef {{id: string, category: string, title: string, directory: string, state: "same" | "different" | "error", differences: Difference[], actual?: unknown, error?: string, basis: Basis[], notes: string[], manualChecks: string[], knownGaps: string[]}} Outcome */
/** @typedef {{category?: string, id?: string, out?: string, actual: boolean, help: boolean}} Options */
/** @typedef {{path: string, sha256?: string, error?: string}} Fingerprint */

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const sampleRoot = join(repositoryRoot, "apps/server/resources/lexorder/samples/cn-set");
const modules = {
  deadline: "../../apps/server/src/lexorder/deadlines/service.ts",
  calendarTypes: "../../packages/types/src/calendar.ts",
  citeTypes: "../../packages/types/src/lexorder-cite-check.ts",
  extract: "../../apps/server/src/lexorder/cite-check/extract.ts",
  verify: "../../apps/server/src/lexorder/cite-check/verify.ts",
  smsParser: "../../apps/server/src/lexorder/sms/parser.ts",
  sms: "../../apps/server/src/lexorder/sms/suggestions.ts",
  matterTypes: "../../packages/types/src/lexorder-matter.ts",
  matter: "../../apps/server/src/lexorder/matter/store.ts",
  evidenceTypes: "../../packages/types/src/lexorder-evidence.ts",
  evidence: "../../apps/server/src/lexorder/evidence/sources.ts",
};

/** @returns {Promise<Fingerprint[]>} */
async function fingerprints() {
  const paths = [
    "scripts/lexorder/sample-run.mjs", "apps/server/package.json", "packages/types/package.json",
    ...Object.values(modules).map(path => relative(repositoryRoot, fileURLToPath(new URL(path, import.meta.url))).split(sep).join("/")),
    "apps/server/src/lexorder/deadlines/cn-periods.ts",
    "apps/server/resources/lexorder/law-data/cn-mainland/deadlines/cn-rules.json",
    "apps/server/resources/lexorder/law-data/cn-mainland/calendars/cn-mainland-2025.json",
    "apps/server/resources/lexorder/law-data/cn-mainland/calendars/cn-mainland-2026.json",
    "apps/server/resources/lexorder/law-data/cn-mainland/calendars/cn-mainland-2027.json",
    "apps/server/resources/lexorder/law-data/cn-mainland/profile/profile.toml",
    "apps/server/resources/lexorder/law-data/cn-mainland/profile/citation.toml",
    "apps/server/resources/lexorder/law-data/cn-mainland/profile/case-number.toml",
  ];
  const statutes = "apps/server/resources/lexorder/law-data/cn-mainland/statutes";
  /** @type {Fingerprint[]} */
  const issues = [];
  try {
    const files = await readdir(join(repositoryRoot, statutes), { withFileTypes: true });
    paths.push(...files.filter(file => file.isFile() && file.name.endsWith(".json")).map(file => `${statutes}/${file.name}`));
  } catch (error) {
    issues.push({ path: statutes, error: error instanceof Error ? error.message : String(error) });
  }
  const entries = await Promise.all([...new Set(paths)].sort().map(async path => {
    try { return { path, sha256: createHash("sha256").update(await readFile(join(repositoryRoot, path))).digest("hex") }; }
    catch (error) { return { path, error: error instanceof Error ? error.message : String(error) }; }
  }));
  return [...entries, ...issues];
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} value @param {string} label @returns {Record<string, unknown>} */
function object(value, label) {
  if (!isObject(value)) throw new Error(`${label} 须为对象。`);
  return value;
}

/** @param {unknown} value @param {string} label @returns {unknown[]} */
function array(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} 须为数组。`);
  return value;
}

/** @param {unknown} value @param {string} label @returns {string} */
function string(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} 须为非空字符串。`);
  return value;
}

/** @param {unknown} value @param {string} label @returns {string[]} */
function strings(value, label) {
  return array(value, label).map((entry, index) => string(entry, `${label}[${index}]`));
}

/** @param {unknown} value @param {string} label */
function date(value, label) {
  const text = string(value, label);
  const parsed = new Date(`${text}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new Error(`${label} 须为有效的 YYYY-MM-DD。`);
  }
  return text;
}

/** @param {string} root @param {string} candidate */
function isWithin(root, candidate) {
  const suffix = relative(root, candidate);
  return suffix !== ".." && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix);
}

/** @param {string} root @param {unknown} value */
function materialPath(root, value) {
  const path = string(value, "材料相对路径");
  if (isAbsolute(path) || /[\\:\0]/.test(path) || path.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("样本材料须使用普通相对路径。");
  }
  const target = resolve(root, path);
  if (!isWithin(root, target)) throw new Error("样本材料路径超出临时目录。");
  return target;
}

/** @param {string} path @param {string} root @returns {Promise<unknown>} */
async function json(path, root) {
  const [actualRoot, actualPath] = await Promise.all([realpath(root), realpath(path)]);
  if (!isWithin(actualRoot, actualPath)) throw new Error("样本文件链接超出样本集目录。");
  return JSON.parse(await readFile(actualPath, "utf8"));
}

/**
 * This narrow dynamic bridge loads real production functions without copying
 * their domain types or business rules. It keeps typecheck scoped to this new
 * orchestration file; existing schemas validate requests at runtime. Import
 * failures remain visible as errors in the report, never empty success values.
 * @param {string} path @returns {Promise<Record<string, unknown>>}
 */
async function load(path) {
  const namespace = await import(new URL(path, import.meta.url).href);
  return object(namespace, `模块 ${path}`);
}

/** @param {Record<string, unknown>} namespace @param {string} name @param {unknown[]} args @returns {Promise<unknown>} */
async function call(namespace, name, args) {
  const method = namespace[name];
  if (typeof method !== "function") throw new Error(`现有实现缺少导出函数 ${name}。`);
  return Reflect.apply(method, undefined, args);
}

/** @param {unknown} schema @param {unknown} value @returns {unknown} */
function parse(schema, value) {
  const definition = object(schema, "现有 schema");
  const method = definition.parse;
  if (typeof method !== "function") throw new Error("现有 schema 缺少 parse 方法。");
  return Reflect.apply(method, schema, [value]);
}

/** @param {unknown} raw @param {string} category @returns {Sample} */
function sample(raw, category) {
  const value = object(raw, "expected.json");
  if (value.schemaVersion !== 1 || value.status !== "draft" || value.synthetic !== true) {
    throw new Error("样本必须声明 schemaVersion:1、status:draft、synthetic:true。");
  }
  if (value.category !== category) throw new Error("样本 category 与目录不一致。");
  if (value.inputFile !== "input.json") throw new Error("本样本集 inputFile 固定为 input.json。");
  if (!Object.hasOwn(value, "expected")) throw new Error("样本缺少 expected，不能比较。");
  if (!Object.keys(object(value.expected, "expected")).length) throw new Error("expected 不能是空对象。");
  const adapter = string(value.adapter, "adapter");
  if (!["deadline", "cite-check", "sms", "evidence"].includes(adapter)) throw new Error(`不支持的样本适配器：${adapter}`);
  const basis = array(value.basis, "basis").map(entry => {
    const item = object(entry, "basis 条目");
    const url = new URL(string(item.url, "依据链接"));
    if (!["https:", "http:"].includes(url.protocol)) throw new Error("依据链接须为 HTTP(S) URL。");
    return { law: string(item.law, "法规全称"), article: string(item.article, "依据条号"), url: url.href };
  });
  if (!basis.length) throw new Error("每个草稿样本须提供依据与来源链接。");
  return {
    schemaVersion: 1, id: string(value.id, "id"), category, title: string(value.title, "title"),
    status: "draft", synthetic: true, adapter, inputFile: "input.json", basis,
    notes: strings(value.notes, "notes"), manualChecks: strings(value.manualChecks, "manualChecks"),
    knownGaps: strings(value.knownGaps, "knownGaps"), expected: value.expected,
  };
}

/** @param {Record<string, unknown>} input */
async function deadline(input) {
  const service = await load(modules.deadline);
  const types = await load(modules.calendarTypes);
  const raw = object(input.request, "request");
  const { workspaceId, ...facts } = raw;
  const request = object(parse(service.CnDeadlineRequestSchema, facts), "期限输入");
  const workspace = string(workspaceId, "request.workspaceId");
  /** @param {unknown} _workspaceId @param {unknown} result @param {unknown} codeHash */
  function recordCalculation(_workspaceId, result, codeHash) {
    const calculation = object(result, "计算回执");
    // This is the only persistence adapter: the calculation receipt lives in
    // memory, with the existing receipt schema; no calendar database is opened.
    return parse(types.DeadlineCalculationSchema, {
      ...calculation, id: randomUUID(),
      inputHash: createHash("sha256").update(JSON.stringify(calculation.input)).digest("hex"),
      codeHash, createdAt: new Date().toISOString(),
    });
  }
  return call(service, "calculateCnDeadline", [{ workspaceId: workspace, ...request }, { recordCalculation }]);
}

/** @param {unknown} rawRequest @param {unknown} rawToday */
async function citeCheck(rawRequest, rawToday) {
  const types = await load(modules.citeTypes);
  const request = object(parse(types.CiteCheckInputSchema, rawRequest), "核引请求");
  if (request.kind !== "text") throw new Error("本样本集只比较文本核引请求。");
  const asOf = date(request.asOf, "request.asOf");
  const today = date(rawToday, "today");
  const extractor = await load(modules.extract);
  const verifier = await load(modules.verify);
  const library = object(await call(verifier, "loadCiteCheckLibrary", []), "核引资料库");
  const citations = array(await call(extractor, "extractCitations", [{ text: request.text }, library.lawNames]), "引文抽取结果");
  const rows = [];
  for (const citation of citations) {
    const verification = await call(verifier, "verifyCitation", [citation, library, asOf, today]);
    rows.push({ id: String(rows.length + 1), citation, verification, misidentified: false });
  }
  // Only service metadata is assembled here; extraction and verification are
  // the existing TS functions. No persisted report or session is touched.
  return parse(types.CiteCheckReportSchema, {
    id: randomUUID(), checkedAt: `${today}T00:00:00.000Z`, asOf, source: "text",
    status: rows.length ? "checked" : "no_references", rows,
  });
}

/** @template T @param {(root: string) => Promise<T>} action @returns {Promise<T>} */
async function temporary(action) {
  const root = await mkdtemp(join(tmpdir(), "lexorder-cn-sample-"));
  try { return await action(root); }
  finally { await rm(root, { recursive: true, force: true }); }
}

/** @param {Record<string, unknown>} input */
async function sms(input) {
  const parser = await load(modules.smsParser);
  const batches = array(input.batches, "batches").map((batch, index) => ({
    text: string(object(batch, `batches[${index}]`).text, `batches[${index}].text`),
  }));
  if (!batches.length) throw new Error("短信样本至少包含一批短信。");
  for (const batch of batches) {
    const parsed = array(await call(parser, "parseCourtSms", [batch.text]), "短信解析结果");
    if (!parsed.length || parsed.some(message => {
      const value = object(message, "解析短信");
      return value.kind !== "hearing" || value.delivery !== undefined;
    })) throw new Error("本包短信适配器只接收开庭/改期样本，不进入送达期限或日历登记流程。");
  }
  return temporary(async root => {
    const types = await load(modules.matterTypes);
    const facts = parse(types.MatterFactsPatchSchema, input.matter);
    const matter = await load(modules.matter);
    const service = await load(modules.sms);
    const workspace = {
      id: "lw-p10s-synthetic", name: "虚构样本案件", displayName: "虚构样本案件",
      path: join(root, "case"), preset: "", workspaceType: "local",
    };
    await mkdir(workspace.path);
    await call(matter, "writeMatterFacts", [workspace.path, facts]);
    // Complete required ServerConfig fields, without reading a real config,
    // credentials, workspace list, home directory or running server endpoint.
    const config = {
      host: "127.0.0.1", port: 0, token: "synthetic-unused", hostToken: "synthetic-unused",
      configPath: join(root, "config.json"), approval: { mode: "manual", timeoutMs: 0 },
      corsOrigins: [], workspaces: [workspace], authorizedRoots: [root], readOnly: false,
      startedAt: 0, tokenSource: "generated", hostTokenSource: "generated", logFormat: "json", logRequests: false,
      autoDownloadOcr: false,
    };
    const outcomes = [];
    for (const batch of batches) {
      outcomes.push(structuredClone(await call(service, "ingestCourtSms", [config, [workspace], {
        text: batch.text, workspaceId: workspace.id, account: "lw-p10s-synthetic",
      }])));
    }
    return {
      batches: outcomes,
      candidates: await call(service, "listCourtSmsCandidates", [workspace]),
      messages: await call(service, "listCourtSms", [workspace]),
    };
  });
}

/** @param {Record<string, unknown>} input */
async function evidence(input) {
  return temporary(async root => {
    const files = array(input.files, "files");
    if (!files.length) throw new Error("证据样本至少包含一份内联材料。");
    for (const raw of files) {
      const file = object(raw, "材料文件");
      const path = materialPath(root, file.path);
      const base64 = string(file.base64, "材料 base64");
      if (base64.length > 12 * 1024 * 1024 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
        throw new Error("内联合成材料不是有效或适量的 base64 数据。");
      }
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, Buffer.from(base64, "base64"), { flag: "wx" });
    }
    const types = await load(modules.evidenceTypes);
    const items = array(input.items, "items").map(raw => {
      const item = object(parse(types.EvidenceItemSchema, raw), "证据项");
      materialPath(root, item.path);
      return item;
    });
    const service = await load(modules.evidence);
    const rawSnapshots = array(await call(service, "snapshotEvidenceSources", [{ path: root }, items]), "证据来源快照");
    // Stable projection of EvidenceSourceSnapshot: bytes are represented by
    // byteLength and the production sha256, not copied into a Markdown table.
    const snapshots = rawSnapshots.map(raw => {
      const snapshot = object(raw, "证据来源快照");
      if (!(snapshot.bytes instanceof Uint8Array)) throw new Error("证据来源快照未返回材料字节。");
      return { item: snapshot.item, kind: snapshot.kind, sha256: snapshot.sha256, byteLength: snapshot.bytes.byteLength };
    });
    const sources = await call(service, "evidenceSourceStates", [{ path: root }, items, null]);
    const result = { snapshots, sources };
    if (input.citationRequest === undefined) return result;
    const materialText = string(input.materialText, "materialText");
    if (object(input.citationRequest, "citationRequest").text !== materialText) {
      throw new Error("citationRequest.text 须与可读材料原稿 materialText 相同；PDF正文仍需人工核对。");
    }
    return { ...result, citeCheck: await citeCheck(input.citationRequest, input.today) };
  });
}

/** @param {string} adapter @param {unknown} raw */
async function run(adapter, raw) {
  const input = object(raw, "input.json");
  if (input.status !== "draft" || input.synthetic !== true) throw new Error("输入文件须声明 status:draft、synthetic:true。");
  switch (adapter) {
    case "deadline": return deadline(input);
    case "cite-check": return citeCheck(input.request, input.today);
    case "sms": return sms(input);
    case "evidence": return evidence(input);
    default: throw new Error(`不支持的适配器：${adapter}`);
  }
}

/** @param {unknown} expected @param {unknown} actual @param {string} path @param {Difference[]} differences */
function compare(expected, actual, path, differences) {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      differences.push({ path, expected, actual, reason: "实际值不是数组" }); return;
    }
    if (expected.length !== actual.length) {
      differences.push({ path: `${path}.length`, expected: expected.length, actual: actual.length, reason: "数组长度不同" });
    }
    expected.forEach((value, index) => compare(value, actual[index], `${path}[${index}]`, differences));
    return;
  }
  if (expected !== null && typeof expected === "object") {
    if (actual === null || typeof actual !== "object" || Array.isArray(actual)) {
      differences.push({ path, expected, actual, reason: "实际值不是对象" }); return;
    }
    const actualObject = object(actual, path);
    for (const [key, value] of Object.entries(expected)) {
      const field = `${path}[${JSON.stringify(key)}]`;
      if (!Object.hasOwn(actualObject, key)) differences.push({ path: field, expected: value, actual: undefined, reason: "缺少字段" });
      else compare(value, actualObject[key], field, differences);
    }
    return;
  }
  if (!Object.is(expected, actual)) differences.push({ path, expected, actual, reason: "字段值不同" });
}

/** @param {string[]} args @returns {Options} */
function options(args) {
  /** @type {Options} */
  const parsed = { actual: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--help" || flag === "-h") { parsed.help = true; continue; }
    if (flag === "--actual") { parsed.actual = true; continue; }
    const value = args[index + 1];
    if (!["--category", "--id", "--out"].includes(flag) || !value || value.startsWith("--")) {
      throw new Error(`未知参数或缺少参数值：${flag}`);
    }
    if (flag === "--category") parsed.category = value;
    else if (flag === "--id") parsed.id = value;
    else parsed.out = resolve(value);
    index += 1;
  }
  return parsed;
}

/** @param {Options} selected @returns {Promise<Outcome[]>} */
async function collect(selected) {
  /** @type {Outcome[]} */
  const outcomes = [];
  const categories = (await readdir(sampleRoot, { withFileTypes: true })).filter(entry => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name, "en"));
  const identifiers = new Set();
  for (const category of categories) {
    if (selected.category && selected.category !== category.name) continue;
    const categoryPath = join(sampleRoot, category.name);
    const directories = (await readdir(categoryPath, { withFileTypes: true })).filter(entry => entry.isDirectory())
      .sort((left, right) => left.name.localeCompare(right.name, "en"));
    for (const directory of directories) {
      const path = join(categoryPath, directory.name);
      /** @type {Outcome} */
      const outcome = {
        id: directory.name, category: category.name, title: directory.name,
        directory: relative(repositoryRoot, path).split(sep).join("/"), state: "error", differences: [],
        basis: [], notes: [], manualChecks: [], knownGaps: [],
      };
      try {
        const definition = sample(await json(join(path, "expected.json"), sampleRoot), category.name);
        if (selected.id && selected.id !== definition.id) continue;
        Object.assign(outcome, {
          id: definition.id, title: definition.title, basis: definition.basis,
          notes: definition.notes, manualChecks: definition.manualChecks, knownGaps: definition.knownGaps,
        });
        if (identifiers.has(definition.id)) throw new Error(`样本 id 重复：${definition.id}`);
        identifiers.add(definition.id);
        const input = await json(join(path, definition.inputFile), sampleRoot);
        outcome.actual = await run(definition.adapter, input);
        compare(definition.expected, outcome.actual, "$", outcome.differences);
        outcome.state = outcome.differences.length ? "different" : "same";
      } catch (error) {
        outcome.error = error instanceof Error ? error.message : String(error);
      }
      outcomes.push(outcome);
    }
  }
  if (!outcomes.length) throw new Error("没有匹配的样本；请核对 --category / --id，不生成空的“一致”报告。");
  return outcomes;
}

/** @param {unknown} value */
function display(value) {
  return value === undefined ? "（字段不存在）" : JSON.stringify(value);
}

/** @param {string} text */
function cell(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll("|", "\\|").replace(/\r?\n/g, " ↵ ").replaceAll("`", "&#96;");
}

/** @param {unknown} value */
function code(value) {
  const content = JSON.stringify(value, null, 2);
  const longest = Math.max(2, ...Array.from(content.matchAll(/`+/g), match => match[0].length));
  const fence = "`".repeat(longest + 1);
  return `${fence}json\n${content}\n${fence}`;
}

/** @param {Outcome[]} outcomes @param {Options} selected @param {Fingerprint[]} files */
function markdown(outcomes, selected, files) {
  const counts = { same: 0, different: 0, error: 0 };
  for (const outcome of outcomes) counts[outcome.state] += 1;
  const labels = { same: "字段一致", different: "存在差异", error: "运行错误" };
  const lines = [
    "# 中国合成样本字段对照", "",
    `生成时间：${new Date().toISOString()}。所有法律数据和预期均为 draft；本报告不是法律结论，也不是测试套件。`, "",
    `运行环境：${cell(process.version)}；${cell(process.platform)} / ${cell(process.arch)}${process.versions.bun ? `；Bun ${cell(process.versions.bun)}` : ""}。`, "",
    "比较规则：对象只比较 expected 中显式列出的字段；数组比较长度和顺序。省略的字段未核对，null 与缺失字段不等价。", "",
    "核引的 today / asOf 来自输入。期限回执编号、时间与短信记录时间不应写入 expected。人工核对项和已知缺口始终保持未核对。", "",
    `共 ${outcomes.length} 例：字段一致 ${counts.same}；存在差异 ${counts.different}；运行错误 ${counts.error}。`, "",
    "| 编号 | 类别 | 标题 | 字段对照 | 差异数 | 人工项（未核对） | 已知缺口 |",
    "| --- | --- | --- | --- | ---: | ---: | ---: |",
    ...outcomes.map(outcome => `| ${cell(outcome.id)} | ${cell(outcome.category)} | ${cell(outcome.title)} | ${labels[outcome.state]} | ${outcome.differences.length} | ${outcome.manualChecks.length} | ${outcome.knownGaps.length} |`),
  ];
  for (const outcome of outcomes) {
    lines.push("", `## ${cell(outcome.id)} · ${cell(outcome.title)}`, "", `目录：${cell(outcome.directory)}`, "");
    if (outcome.error) lines.push(`运行错误：${cell(outcome.error)}`, "");
    if (outcome.differences.length) {
      lines.push("| 字段 | 预期 | 实际 | 说明 |", "| --- | --- | --- | --- |");
      for (const difference of outcome.differences) {
        lines.push(`| ${cell(difference.path)} | ${cell(display(difference.expected))} | ${cell(display(difference.actual))} | ${cell(difference.reason)} |`);
      }
      lines.push("");
    }
    /** @type {[string, string[]][]} */
    const sections = [["人工核对（未执行）", outcome.manualChecks], ["已知缺口", outcome.knownGaps], ["说明", outcome.notes]];
    for (const [title, entries] of sections) {
      if (entries.length) lines.push(`### ${title}`, "", ...entries.map(entry => `${title === "人工核对（未执行）" ? "- [ ]" : "-"} ${cell(entry)}`), "");
    }
    if (outcome.basis.length) lines.push("### 依据（草稿）", "", ...outcome.basis.map(basis =>
      `- ${cell(basis.law)} ${cell(basis.article)}：${cell(basis.url)}`), "");
    if (selected.actual && outcome.actual !== undefined) lines.push("### 实际返回值", "", code(outcome.actual), "");
  }
  lines.push("", "## 现有实现和资源指纹", "",
    "以下 SHA-256 在调用前读取，便于以后对照 TS 与 Rust 使用的实现、规则、日历和法规版本。文件读取失败只记录缺失信息，实际调用仍逐例给出结果或错误。", "",
    "| 文件 | SHA-256 / 读取说明 |", "| --- | --- |");
  for (const file of files) lines.push(`| ${cell(file.path)} | ${cell(file.sha256 ?? `无法读取：${file.error}`)} |`);
  lines.push("", "差异不会被自动改写为新的预期；请逐例核对原文、法条版本、输入事实和运行环境。字段一致仅覆盖本报告列出的机器可比较部分。", "");
  return lines.join("\n");
}

async function main() {
  const selected = options(process.argv.slice(2));
  if (selected.help) {
    process.stdout.write("用法：bun scripts/lexorder/sample-run.mjs [--category 类别] [--id 编号] [--out 报告.md] [--actual]\n仅生成草稿差异报告，不运行任何测试框架。详情见 docs/lexorder/sample-set.md。\n");
    return;
  }
  const files = await fingerprints();
  const outcomes = await collect(selected);
  const report = markdown(outcomes, selected, files);
  if (selected.out) {
    if (isWithin(sampleRoot, selected.out)) throw new Error("报告请写到样本集之外，以保留原始输入和预期。");
    await mkdir(dirname(selected.out), { recursive: true });
    await writeFile(selected.out, report, "utf8");
    process.stderr.write(`已写入 ${selected.out}\n`);
  } else process.stdout.write(report);
  // A comparison difference is report data, not a failing test. Operational
  // errors (including missing dependencies) still make automation notice them.
  if (outcomes.some(outcome => outcome.state === "error")) process.exitCode = 2;
}

main().catch(error => {
  process.stderr.write(`样本报告未完成：${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
});
