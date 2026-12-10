#!/usr/bin/env node
// Manual comparison only. This file is deliberately not registered with a test runner.
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DEFAULT_SAMPLES = join(ROOT, "apps/server/resources/lexorder/samples/cn-set");
const KINDS = ["deadline", "article", "citation"];
const LABELS = { deadline: "期限", article: "条号规范化", citation: "引文抽取" };
const MAX_BYTES = 8 * 1024 * 1024;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const hash = text => createHash("sha256").update(text).digest("hex");
const message = error => error instanceof Error ? error.message : String(error);

function cli() {
  const { values } = parseArgs({ options: {
    samples: { type: "string" }, out: { type: "string" },
    "rust-adapter": { type: "string" }, "jurisdictions-root": { type: "string" },
    "profile-version": { type: "string" }, "native-rules": { type: "boolean", default: false },
    compiled: { type: "boolean", default: false }, "timeout-ms": { type: "string", default: "30000" },
    "write-rust-adapter": { type: "string" }, "rust-source": { type: "string" },
    help: { type: "boolean", default: false },
  } });
  const timeout = Number(values["timeout-ms"]);
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 300000) throw new Error("--timeout-ms 须为 1–300000。");
  return { ...values, timeout };
}

async function readSmall(path) {
  if ((await stat(path)).size > MAX_BYTES) throw new Error(`文件超过 8 MiB：${path}`);
  return readFile(path, "utf8");
}

async function expectedFiles(directory) {
  const found = [];
  async function visit(path) {
    for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) await visit(child);
      else if (entry.isFile() && entry.name === "expected.json") found.push(child);
      if (found.length > 2000) throw new Error("样本超过 2000 个，请分目录运行。");
    }
  }
  try { await visit(directory); }
  catch (error) { if (isObject(error) && error.code === "ENOENT") return []; throw error; }
  return found;
}

async function loadInput(directory, descriptor) {
  const explicit = descriptor.inputFile ?? descriptor.inputPath;
  if (typeof explicit === "string") {
    const path = resolve(directory, explicit);
    const rel = relative(directory, path);
    if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error("inputFile 必须位于当前样本目录。");
    const text = await readSmall(path);
    return { input: path.endsWith(".json") ? JSON.parse(text) : { text }, inputPath: path, inputHash: hash(text) };
  }
  if (isObject(descriptor.input)) return { input: descriptor.input, inputPath: null, inputHash: hash(JSON.stringify(descriptor.input)) };
  if (typeof descriptor.input === "string") {
    const entries = await readdir(directory);
    if (entries.includes(descriptor.input)) return loadInput(directory, { inputFile: descriptor.input });
    return { input: { text: descriptor.input }, inputPath: null, inputHash: hash(descriptor.input) };
  }
  const inputs = (await readdir(directory)).filter(name => /^input\.(json|txt|md)$/u.test(name));
  if (inputs.length !== 1) throw new Error("需要一个 input.json/input.txt/input.md，或在 expected.json 写明 inputFile。");
  return loadInput(directory, { inputFile: inputs[0] });
}

function unwrapInput(input, descriptor) {
  if (typeof input === "string") return { text: input };
  if (!isObject(input)) throw new Error("输入须为对象或文本。");
  if (descriptor.adapter === "evidence") {
    if (input.citationRequest === undefined) return input;
    if (!isObject(input.citationRequest) || input.citationRequest.kind !== "text"
      || typeof input.materialText !== "string" || input.citationRequest.text !== input.materialText) {
      throw new Error("证据样本的 citationRequest 必须是与 materialText 完全相同的文本请求。");
    }
    return input.citationRequest;
  }
  if (isObject(input.request)) return input.request;
  return isObject(input.input) ? input.input : input;
}

function classify(descriptor, input, path) {
  const comparison = isObject(descriptor.comparison) ? descriptor.comparison : {};
  // P10S schemaVersion 1 uses adapter, not its category name, to select an API.
  if (descriptor.adapter === "deadline") return ["deadline"];
  if (descriptor.adapter === "cite-check") return ["article", "citation"];
  if (descriptor.adapter === "evidence") return typeof input.text === "string" ? ["article", "citation"] : [];
  if (descriptor.adapter !== undefined) return [];
  const hint = String(comparison.kind ?? descriptor.operation ?? descriptor.kind ?? descriptor.category ?? path).toLowerCase();
  if (hint.includes("deadline") || hint.includes("期限") || "triggerDate" in input) return ["deadline"];
  if (/article[-_ ]?(?:number|normal)|normaliz|条号规范化/u.test(hint)) return ["article"];
  const expected = descriptor.expected ?? descriptor.result ?? descriptor;
  const citationOracle = Array.isArray(expected) || (isObject(expected) &&
    [expected.citations, expected.rows, expected.items, expected.extracted].some(Array.isArray));
  if (/citation|cite[-_]?check|statute|alias|parallel|引文|引用|简称|法条|条号|案号/u.test(hint) || citationOracle) return ["article", "citation"];
  return [];
}

let tsModules;
async function modules(compiled) {
  if (!tsModules) {
    const base = join(ROOT, "apps/server", compiled ? "dist" : "src", "lexorder");
    const extension = compiled ? "js" : "ts";
    tsModules = {
      deadline: () => import(pathToFileURL(join(base, `deadlines/service.${extension}`)).href),
      citation: () => import(pathToFileURL(join(base, `cite-check/extract.${extension}`)).href),
      library: () => import(pathToFileURL(join(base, `cite-check/verify.${extension}`)).href),
      resources: () => import(pathToFileURL(join(base, `resources.${extension}`)).href),
    };
  }
  return tsModules;
}

function memoryReceipts() {
  return { recordCalculation(_workspaceId, receipt, codeHash) {
    return { ...receipt, id: randomUUID(), inputHash: hash(JSON.stringify(receipt.input)), codeHash, createdAt: new Date().toISOString() };
  } };
}

async function alignedCalendar(tsResult, input, imports) {
  const { practiceData } = await imports.resources();
  const years = [...tsResult.coveredYears].sort((a, b) => a - b);
  if (!years.length || years.some((year, index) => index > 0 && year !== years[index - 1] + 1)) {
    throw new Error("TS 已加载日历年份有空缺，无法组成连续的 Rust 日历；不得补造缺失年份。");
  }
  const files = await Promise.all(years.map(year => readSmall(join(practiceData("cn-mainland"), "calendars", `cn-mainland-${year}.json`))));
  const calendars = files.map(text => JSON.parse(text));
  const makeup = input.options?.makeupWorkdayCounts ?? tsResult.rule.parameters?.makeupWorkdayCounts ?? true;
  return {
    id: "lw-p10b-shared-input", version: hash(files.join("\n")),
    valid_from: `${years[0]}-01-01`, valid_to: `${years.at(-1)}-12-31`, weekend: [6, 7],
    holidays: calendars.flatMap(calendar => [...calendar.holidays, ...(makeup ? [] : calendar.workdays)].map(day => day.date)),
    working_days: makeup ? calendars.flatMap(calendar => calendar.workdays.map(day => day.date)) : [],
    source: calendars.map(calendar => calendar.source.url).join("\n"), reference_only: false,
  };
}

async function calculateTs(kind, input, options) {
  const imports = await modules(options.compiled);
  if (kind === "deadline") {
    const { calculateCnDeadline, CnDeadlineRequestSchema } = await imports.deadline();
    const request = CnDeadlineRequestSchema.parse({ ruleId: input.ruleId, triggerDate: input.triggerDate, options: input.options });
    const raw = await calculateCnDeadline({ ...request, workspaceId: "lw-p10b-synthetic-compare" }, memoryReceipts());
    return { raw, request, imports };
  }
  if (typeof input.text !== "string") throw new Error("引文对照要求文本输入；DOCX/PDF 应先另行得到双方相同的文本。");
  const { extractCitations, loadCitationGrammar } = await imports.citation();
  const { loadCiteCheckLibrary } = await imports.library();
  const [library, grammar] = await Promise.all([loadCiteCheckLibrary(), loadCitationGrammar()]);
  const lawNames = Array.isArray(input.lawNames) ? input.lawNames : library.lawNames;
  return { raw: extractCitations({ text: input.text }, lawNames, grammar), request: { text: input.text, asOf: input.asOf },
    context: { lawNames, lawNamesSource: Array.isArray(input.lawNames) ? "explicit-input" : "loadCiteCheckLibrary" } };
}

function runAdapter(executable, request, timeout) {
  return new Promise((resolveResult, reject) => {
    const child = spawn(executable, [], { cwd: ROOT, shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let bytes = 0;
    let finished = false;
    const finish = (error, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error); else resolveResult(value);
    };
    const timer = setTimeout(() => { child.kill(); finish(new Error("Rust adapter 超时。")); }, timeout);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > MAX_BYTES) { child.kill(); finish(new Error("Rust adapter 输出超过 8 MiB。")); }
      else stdout += chunk;
    });
    child.stderr.on("data", chunk => { if (stderr.length < 16000) stderr += chunk.slice(0, 16000 - stderr.length); });
    child.on("error", error => finish(error));
    child.stdin.on("error", error => finish(error));
    child.on("close", code => {
      if (code !== 0) { finish(new Error(`Rust adapter 退出 ${code}：${stderr.trim()}`)); return; }
      try {
        const parsed = JSON.parse(stdout);
        if (!isObject(parsed) || parsed.protocolVersion !== 1 || !["ok", "error"].includes(parsed.status)) throw new Error("Rust adapter 响应协议不符。");
        finish(null, parsed);
      } catch (error) { finish(new Error(`Rust adapter 未返回有效 JSON：${message(error)}`)); }
    });
    child.stdin.end(JSON.stringify(request));
  });
}

function paragraphOffsets(text) {
  const offsets = [0];
  for (const delimiter of text.matchAll(/\r\n|\r|\n|\f/gu)) offsets.push(delimiter.index + delimiter[0].length);
  return offsets;
}

function tsCitation(item, text, partial = false) {
  const fields = item.kind === "case_number" ? ["raw", "caseNumber", "caseType"]
    : ["raw", "law", "article", "articleSuffix", "paragraph", "item", "quote", "edition", "relative"];
  const value = { kind: item.kind };
  for (const field of fields) if (!partial || field in item) value[field] = item[field] ?? null;
  if (isObject(item.location)) {
    const offset = paragraphOffsets(text)[item.location.paragraph - 1];
    if (offset !== undefined) value.span = { start: offset + item.location.start, end: offset + item.location.end };
  }
  return value;
}

function rustCitation(item, partial = false) {
  if (item.kind === "case-number" || item.kind === "case") {
    return { kind: "case_number", raw: item.raw, caseNumber: item.normalized ?? null, span: item.span,
      ...(partial ? {} : { caseType: null }) };
  }
  const value = { kind: "statute", raw: item.raw, span: item.span };
  const fields = { law: "lawTitle", article: "article", articleSuffix: "articleSuffix", paragraph: "paragraph", item: "item",
    quote: "quote", edition: "edition", relative: "relative" };
  for (const [field, source] of Object.entries(fields)) {
    if (!partial || source in (item.parts ?? {})) value[field] = item.parts?.[source] ?? null;
  }
  return value;
}

function articleFields(item, partial = false) {
  const value = {};
  for (const field of ["article", "articleSuffix", "paragraph", "item"]) if (!partial || field in item) value[field] = item[field] ?? null;
  return value;
}

function canonical(kind, value, side, text, partial = false) {
  if (kind === "deadline") {
    if (typeof value.due !== "string") return { status: value.status ?? "unavailable" };
    const projected = { due: value.due };
    for (const field of ["nominalDue", "extended", "covered"]) if (field in value) projected[field] = value[field];
    return projected;
  }
  const items = side === "ts" ? value.map(item => tsCitation(item, text, partial)) : value.items.map(item => rustCitation(item, partial));
  return kind === "article" ? items.filter(item => item.kind === "statute").map(item => articleFields(item, partial)) : items;
}

function oracle(kind, descriptor, text) {
  const outer = descriptor.expected ?? descriptor.result ?? descriptor;
  const expected = descriptor.adapter === "evidence" ? outer?.citeCheck : outer;
  if (kind === "deadline") {
    if (!isObject(expected)) return undefined;
    const due = expected.due ?? expected.deadlineDay ?? expected.date;
    if (typeof due === "string") {
      const result = { due };
      for (const field of ["nominalDue", "extended", "covered"]) if (field in expected) result[field] = expected[field];
      return result;
    }
    return typeof expected.status === "string" && expected.status !== "draft" ? { status: expected.status } : undefined;
  }
  const rows = Array.isArray(expected) ? expected : isObject(expected)
    ? expected.citations ?? expected.rows ?? expected.extracted ?? expected.items ?? expected.articles : undefined;
  if (Array.isArray(rows)) {
    const citations = rows.map(row => isObject(row.citation) ? row.citation : row);
    if (kind === "article") return citations.filter(row => row.kind === undefined || row.kind === "statute").map(row => articleFields(row, true));
    return citations.every(row => typeof row.kind === "string") ? citations.map(row => tsCitation(row, text, true)) : undefined;
  }
  if (kind === "article" && isObject(expected) && "article" in expected) return [articleFields(expected, true)];
  return undefined;
}

function equals(left, right) {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((item, index) => equals(item, right[index]));
  if (isObject(left) && isObject(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key => equals(left[key], right[key]));
  }
  return false;
}

function matchesExpected(actual, expected) {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((item, i) => matchesExpected(actual[i], item));
  if (isObject(expected)) return isObject(actual) && Object.keys(expected).every(key => matchesExpected(actual[key], expected[key]));
  return actual === expected;
}

async function processSample(path, samplesRoot, options) {
  const descriptorText = await readSmall(path);
  const descriptor = JSON.parse(descriptorText);
  if (!isObject(descriptor)) throw new Error("expected.json 须为对象。");
  if (descriptor.schemaVersion !== undefined && descriptor.schemaVersion !== 1) throw new Error("尚不支持此 expected.json schemaVersion。");
  const loaded = await loadInput(dirname(path), descriptor);
  const input = { ...unwrapInput(loaded.input, descriptor) };
  const id = typeof descriptor.id === "string" ? descriptor.id : relative(samplesRoot, dirname(path));
  const metadata = { id, source: relative(ROOT, path), expectedHash: hash(descriptorText),
    inputFile: loaded.inputPath && relative(ROOT, loaded.inputPath), inputHash: loaded.inputHash,
    title: descriptor.title, category: descriptor.category, sampleAdapter: descriptor.adapter,
    basis: descriptor.basis ?? descriptor.legalBasis, sources: descriptor.sources ?? descriptor.sourceUrls,
    sampleStatus: descriptor.status, synthetic: descriptor.synthetic, inputStatus: loaded.input?.status,
    notes: descriptor.notes, manualChecks: descriptor.manualChecks, knownGaps: descriptor.knownGaps,
    expectedScope: descriptor.adapter === "evidence" ? "expected.citeCheck.rows[].citation；证据快照、来源状态、模型行为和 verification 未执行"
      : descriptor.adapter === "cite-check" ? "expected.rows[].citation；verification、misidentified 与律师判断未执行"
        : descriptor.adapter === "sms" ? "未执行短信候选、去重或庭期业务"
        : "仅期限日期/覆盖或抽取结构；未列出的业务字段未执行" };
  const kinds = classify(descriptor, input, relative(samplesRoot, path));
  if (!kinds.length) return [{ ...metadata, kind: "other", status: "skipped", reason: descriptor.adapter === "evidence"
    ? "证据样本没有独立 citationRequest；证据快照和材料写入不属于此对照。"
    : "此类样本不属于期限、条号或引文对照；未执行其业务适配器。" }];
  const comparison = isObject(descriptor.comparison) ? descriptor.comparison : {};
  let syntaxContext;
  if (kinds.length === 1 && kinds[0] === "article" && typeof input.text === "string"
    && /^\s*第?[0-9０-９零〇一二两三四五六七八九十百千万廿卅卌\s]+条/u.test(input.text)) {
    const law = typeof comparison.lawContext === "string" ? comparison.lawContext : "中华人民共和国民法典";
    syntaxContext = law;
    input.text = `《${law}》${input.text}`;
  }
  const firstKind = kinds.includes("deadline") ? "deadline" : "citation";
  let ts;
  let tsError;
  try { ts = await calculateTs(firstKind, input, options); } catch (error) { tsError = message(error); }
  let rust;
  let rustError;
  let rustSkipped;
  let request;
  if (!options["rust-adapter"]) rustSkipped = "未配置 --rust-adapter，尚未执行 Rust。";
  else if (!options["jurisdictions-root"]) rustSkipped = "缺少 --jurisdictions-root，尚未执行 Rust。";
  else {
    request = {
      protocolVersion: 1, kind: firstKind, mode: options["native-rules"] ? "native" : "aligned",
      jurisdictionsRoot: resolve(options["jurisdictions-root"]), profileVersion: options["profile-version"] ?? null,
      input: { ruleId: input.ruleId, triggerDate: input.triggerDate, text: input.text, asOf: input.asOf,
        rustRuleId: comparison.rustRuleId, calendarId: comparison.calendarId },
    };
    try {
      if (firstKind === "deadline" && !options["native-rules"]) {
        if (!ts || ts.raw.status !== "calculated") rustSkipped = "TS 未得到完整适用规则；对齐模式没有足够输入。可用 --native-rules 独立检查 Rust 规则。";
        else {
          request.rule = ts.raw.rule;
          request.calendar = await alignedCalendar(ts.raw, input, ts.imports);
        }
      }
      if (!rustSkipped) {
        rust = await runAdapter(resolve(options["rust-adapter"]), request, options.timeout);
        if (rust.status === "error") rustError = rust.message;
      }
    } catch (error) { rustError = message(error); }
  }
  return kinds.map(kind => {
    const expected = oracle(kind, descriptor, input.text ?? "");
    const tsValue = ts ? canonical(kind, ts.raw, "ts", input.text ?? "") : undefined;
    const rustValue = rust?.status === "ok" ? canonical(kind, rust.result, "rust", input.text ?? "") : undefined;
    const tsExpected = expected === undefined || tsValue === undefined ? "unavailable"
      : matchesExpected(canonical(kind, ts.raw, "ts", input.text ?? "", true), expected) ? "match" : "different";
    const rustExpected = expected === undefined || rustValue === undefined ? "unavailable"
      : matchesExpected(canonical(kind, rust.result, "rust", input.text ?? "", true), expected) ? "match" : "different";
    const paired = tsValue !== undefined && rustValue !== undefined;
    const emptyArticles = kind === "article" && kinds.length > 1 && paired && tsValue.length === 0 && rustValue.length === 0;
    const status = tsError || rustError ? "error" : !paired || emptyArticles ? "skipped" : equals(tsValue, rustValue) ? "match" : "different";
    return { ...metadata, kind, status, reason: tsError ?? rustError ?? rustSkipped ?? (emptyArticles ? "双方未抽出条号；此行不作为条号规范化成功的证据。" : null),
      tsExpected, rustExpected, expected, ts: tsValue, rust: rustValue,
      tsRaw: ts?.raw, rustRaw: rust, adapterRequest: request, tsContext: ts?.context, syntaxContext,
    };
  });
}

const renderStatus = value => ({ match: "相同", different: "分歧", error: "错误", skipped: "跳过", unavailable: "未核对" })[value] ?? value;
const cell = value => String(value ?? "—").replaceAll("|", "\\|").replace(/\r?\n/gu, " ");
const brief = value => value === undefined ? "未执行" : JSON.stringify(value).length > 180 ? `${JSON.stringify(value).slice(0, 177)}…` : JSON.stringify(value);

function sampleNotes(rows) {
  const samples = [...new Map(rows.filter(row => row.source).map(row => [row.source, row])).values()];
  return samples.map(row => {
    const list = (values, prefix = "- ") => Array.isArray(values) ? values.map(value => `${prefix}${cell(typeof value === "string" ? value : JSON.stringify(value))}`).join("\n") : "";
    return `### ${cell(row.id)} · ${cell(row.title)}\n\n样本状态：${cell(row.sampleStatus)}；合成标记：${cell(row.synthetic)}；类别：${cell(row.category)}。\n\n`
      + `本次范围：${cell(row.expectedScope)}。\n\n`
      + `依据（原样保留，未在本次运行中复核）：\n\n${list(row.basis) || "- 样本未给出依据；待补充。"}\n\n`
      + `说明：\n\n${list(row.notes) || "- 无。"}\n\n`
      + `人工项（未执行）：\n\n${list(row.manualChecks, "- [ ] ") || "- 样本未列出人工项。"}\n\n`
      + `已知限制（不计入通过）：\n\n${list(row.knownGaps) || "- 样本未列出。"}\n`;
  }).join("\n");
}

function markdown(report) {
  const rows = report.rows;
  const relevant = rows.filter(row => row.kind !== "other");
  return `# TS / Rust 引擎对照\n\n状态：draft；运行时间：${report.createdAt}。本报告只描述程序输出差异，样本及法律依据仍须人工复核。\n\n`
    + `期限口径：${report.mode === "aligned" ? "算法层：双方使用 TS 实际选定的规则与同套日历；Rust 调用原有纯函数，未修改档案文件。" : "原始档案：使用各自规则及日历，规则编号映射仅来自样本 comparison.rustRuleId。"}\n\n`
    + `样本目录：\`${report.samples}\`\n\n完成双方计算 ${relevant.filter(row => ["match", "different"].includes(row.status)).length} 项；分歧 ${relevant.filter(row => row.status === "different").length} 项；错误 ${relevant.filter(row => row.status === "error").length} 项；跳过 ${relevant.filter(row => row.status === "skipped").length} 项。\n\n`
    + "| 样本 | 类别 | TS ↔ Rust | TS ↔ 预期 | Rust ↔ 预期 | TS 结果 | Rust 结果 | 说明 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n"
    + rows.map(row => `| ${cell(row.id)} | ${cell(LABELS[row.kind] ?? "其他")} | ${cell(renderStatus(row.status))} | ${cell(renderStatus(row.tsExpected ?? "unavailable"))} | ${cell(renderStatus(row.rustExpected ?? "unavailable"))} | ${cell(brief(row.ts))} | ${cell(brief(row.rust))} | ${cell(row.reason)} |`).join("\n")
    + "\n\n完整输入摘要、原始结果、档案版本、规则版本、依据、逐项结果见同名 JSON。两边相同不等于法律结论正确；跳过和错误不计入相同。条号是双方抽取器的条、款、项投影，未另造规范化算法。\n\n"
    + "## 样本依据、人工项与已知限制\n\n" + sampleNotes(rows);
}

async function writeAdapter(directory, rustSource) {
  if (!rustSource || !isAbsolute(rustSource)) throw new Error("生成 adapter 必须提供 --rust-source <老仓库绝对路径>。");
  const dependency = join(rustSource, "crates/lexorder-jurisdiction");
  await stat(join(dependency, "Cargo.toml"));
  const output = resolve(directory);
  await mkdir(output, { recursive: false });
  await mkdir(join(output, "src"));
  const cargo = `[package]\nname = "lexorder-lw-compare-adapter"\nversion = "0.1.0"\nedition = "2021"\npublish = false\n\n[workspace]\n\n[dependencies]\nanyhow = "1"\nchrono = { version = "0.4", features = ["serde"] }\nserde_json = "1"\nlexorder-jurisdiction = { path = ${JSON.stringify(dependency.replaceAll("\\", "/"))} }\n`;
  await writeFile(join(output, "Cargo.toml"), cargo, { flag: "wx" });
  await writeFile(join(output, "src/main.rs"), RUST_ADAPTER_SOURCE, { flag: "wx" });
  process.stdout.write(`已生成 ${output}。尚未运行 cargo，也未运行任何对照。构建及运行方法见 docs/lexorder/engine-compare.md。\n`);
}

async function main() {
  const options = cli();
  if (options.help) {
    process.stdout.write("用法：bun scripts/lexorder/engine-compare.mjs --rust-adapter <exe> --jurisdictions-root <目录> [--samples <目录>] [--out <报告.md>] [--native-rules]\n生成适配器：node scripts/lexorder/engine-compare.mjs --write-rust-adapter <新目录> --rust-source <老仓库绝对路径>\n详见 docs/lexorder/engine-compare.md。\n");
    return;
  }
  if (options["write-rust-adapter"]) { await writeAdapter(options["write-rust-adapter"], options["rust-source"]); return; }
  const samples = options.samples ? resolve(options.samples) : DEFAULT_SAMPLES;
  const rows = [];
  for (const path of await expectedFiles(samples)) {
    try { rows.push(...await processSample(path, samples, options)); }
    catch (error) { rows.push({ id: relative(samples, path), kind: "unknown", status: "error", reason: message(error) }); }
  }
  for (const kind of KINDS) if (!rows.some(row => row.kind === kind)) {
    rows.push({ id: "—", kind, status: "skipped", reason: "未读到可供此类对照的 expected.json；等待 LW-P10S 或选择其他样本目录。" });
  }
  const report = { schemaVersion: 1, status: "draft", createdAt: new Date().toISOString(), samples,
    mode: options["native-rules"] ? "native" : "aligned", adapter: options["rust-adapter"] ?? null,
    jurisdictionsRoot: options["jurisdictions-root"] ?? null, requestedProfileVersion: options["profile-version"] ?? null, rows };
  const output = options.out ? resolve(options.out) : join(ROOT, "artifacts/lexorder/engine-compare.md");
  const jsonOutput = output.endsWith(".md") ? `${output.slice(0, -3)}.json` : `${output}.json`;
  for (const candidate of [output, jsonOutput]) {
    const rel = relative(samples, candidate);
    if (rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel))) {
      throw new Error("报告必须写到所选样本目录之外，不能覆盖输入或预期。");
    }
  }
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, markdown(report));
  await writeFile(jsonOutput, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`已写入 ${output}\n完整结果 ${jsonOutput}\n`);
  if (rows.some(row => row.status === "error")) process.exitCode = 2;
  else if (rows.some(row => row.status === "different" || row.tsExpected === "different" || row.rustExpected === "different")) process.exitCode = 1;
  else if (rows.some(row => row.status === "skipped" && row.kind !== "other")) process.exitCode = 3;
}

// Generated only on explicit --write-rust-adapter. Never built or executed by that operation.
const RUST_ADAPTER_SOURCE = String.raw`use anyhow::{bail, Context, Result};
use chrono::NaiveDate;
use lexorder_jurisdiction::{
    calculate_candidate, calculate_candidate_with_context, prepare_citation_extractor,
    CitationConfidence, CitationParts, ContextPeriodRule, DayCount, HolidayCalendar,
    JurisdictionCatalog, PeriodAnchor, PeriodCalculation, PeriodExpiry, PeriodRule,
    PeriodRules, ResolvedProfile, Rollover, StartRule,
};
use serde_json::{json, Value};
use std::io::{self, Read};

fn text<'a>(value: &'a Value, key: &str) -> Result<&'a str> {
    value[key].as_str().with_context(|| format!("missing string {key}"))
}
fn event_date(input: &Value) -> Result<NaiveDate> {
    Ok(NaiveDate::parse_from_str(text(input, "triggerDate")?, "%Y-%m-%d")?)
}
fn expiry_date(expiry: PeriodExpiry) -> Result<NaiveDate> {
    match expiry { PeriodExpiry::Date { date } => Ok(date), _ => bail!("time expiry is outside this date comparison") }
}
fn period(profile: &ResolvedProfile, id: &str, date: NaiveDate, calendar: Option<&str>, nominal: bool) -> Result<(NaiveDate, Value)> {
    let mut profile = profile.clone();
    if nominal {
        for rule in &mut profile.periods.rules { if rule.id == id { rule.rollover = Rollover::None; } }
        for rule in &mut profile.periods.context_rules { if rule.id == id { rule.rollover = Rollover::None; } }
    }
    if profile.periods.rules.iter().any(|rule| rule.id == id) {
        let result = calculate_candidate(&profile, id, date)?;
        Ok((result.date, serde_json::to_value(result)?))
    } else {
        let anchor = PeriodAnchor::EventDate { date };
        let result = calculate_candidate_with_context(&profile, id, &anchor, if nominal { None } else { calendar })?;
        Ok((expiry_date(result.expiry.clone())?, serde_json::to_value(result)?))
    }
}
fn deadline(request: &Value, mut profile: ResolvedProfile) -> Result<Value> {
    let input = &request["input"];
    let date = event_date(input)?;
    let aligned = request["mode"] == "aligned";
    let id;
    let calendar;
    if aligned {
        let selected = &request["rule"];
        id = text(selected, "id")?.to_owned();
        let amount = u32::try_from(selected["amount"].as_u64().context("missing positive amount")?)?;
        let source = serde_json::to_string(&selected["basis"])?;
        let shared: HolidayCalendar = serde_json::from_value(request["calendar"].clone())?;
        calendar = Some(shared.id.clone());
        profile.periods = PeriodRules { rules: vec![], calendars: vec![shared], context_rules: vec![] };
        match text(selected, "unit")? {
            "day" => profile.periods.rules.push(PeriodRule {
                id: id.clone(), days: amount, day_count: DayCount::Calendar, start: StartRule::ExcludeStart,
                rollover: Rollover::NextBusiness, calendar_id: calendar.clone(), source,
            }),
            unit @ ("month" | "year") => {
                let months = if unit == "year" { amount.checked_mul(12).context("year count overflow")? } else { amount };
                profile.periods.context_rules.push(ContextPeriodRule {
                    id: id.clone(), calculation: PeriodCalculation::CalendarSpan { months, days: 0, start: StartRule::ExcludeStart },
                    rollover: Rollover::NextBusiness, source,
                });
            }
            _ => bail!("unsupported TS period unit"),
        }
    } else {
        id = input["rustRuleId"].as_str().or_else(|| input["ruleId"].as_str()).context("missing ruleId")?.to_owned();
        calendar = input["calendarId"].as_str().map(str::to_owned);
    }
    let (due, native) = period(&profile, &id, date, calendar.as_deref(), false)?;
    let (nominal, _) = period(&profile, &id, date, calendar.as_deref(), true)?;
    let covered = native["calendar_id"].as_str().and_then(|id| profile.periods.calendars.iter().find(|calendar| calendar.id == id))
        .is_some_and(|calendar| nominal >= calendar.valid_from && nominal <= calendar.valid_to && due >= calendar.valid_from && due <= calendar.valid_to);
    Ok(json!({ "due": due, "nominalDue": nominal, "extended": due != nominal, "covered": covered,
        "profileVersion": profile.version, "profileStatus": profile.status,
        "mode": if aligned { "aligned-input" } else { "native-profile" }, "native": native }))
}
fn citations(request: &Value, catalog: &JurisdictionCatalog, version: Option<&str>) -> Result<Value> {
    let extractor = prepare_citation_extractor(catalog, "cn-mainland", version)?;
    let input = &request["input"];
    let as_of = input["asOf"].as_str().map(|value| NaiveDate::parse_from_str(value, "%Y-%m-%d")).transpose()?;
    let result = extractor.extract(text(input, "text")?, as_of)?;
    let items = result.items.iter().map(|item| {
        let (kind, parts) = match &item.parts {
            CitationParts::Statute(parts) => ("statute", json!({
                "lawTitle": parts.law_title, "lawAlias": parts.law_alias, "article": parts.article,
                "paragraph": parts.paragraph, "item": parts.item,
            })),
            CitationParts::CaseNumber(parts) => ("case-number", json!({
                "year": parts.year, "courtCode": parts.court_code, "caseTypeCode": parts.case_type_code,
                "serial": parts.serial, "suffix": parts.suffix,
            })),
            CitationParts::Case => ("case", json!({})),
        };
        json!({ "kind": kind, "route": item.route, "span": { "start": item.span.start, "end": item.span.end },
            "raw": item.raw, "normalized": item.normalized, "parts": parts, "ruleId": item.rule_id,
            "confidence": match item.confidence { CitationConfidence::Exact => "exact", CitationConfidence::Partial => "partial" } })
    }).collect::<Vec<_>>();
    Ok(json!({ "jurisdiction": result.jurisdiction, "profileVersion": result.profile_version,
        "rulesVersion": result.rules_version, "asOf": result.as_of, "items": items }))
}
fn handle(request: Value) -> Result<Value> {
    if request["protocolVersion"] != 1 { bail!("unsupported adapter protocol"); }
    let catalog = JurisdictionCatalog::load(text(&request, "jurisdictionsRoot")?)?;
    let version = request["profileVersion"].as_str();
    let profile = catalog.get("cn-mainland", version)?;
    match text(&request, "kind")? {
        "deadline" => deadline(&request, profile),
        "citation" => citations(&request, &catalog, version),
        _ => bail!("unsupported comparison kind"),
    }
}
fn main() {
    let result = (|| -> Result<Value> {
        let mut input = String::new();
        io::stdin().take(8 * 1024 * 1024 + 1).read_to_string(&mut input)?;
        if input.len() > 8 * 1024 * 1024 { bail!("request exceeds 8 MiB"); }
        handle(serde_json::from_str(&input)?)
    })();
    let envelope = match result {
        Ok(result) => json!({ "protocolVersion": 1, "status": "ok", "adapterVersion": env!("CARGO_PKG_VERSION"), "result": result }),
        Err(error) => json!({ "protocolVersion": 1, "status": "error", "message": format!("{error:#}") }),
    };
    println!("{envelope}");
}
`;

main().catch(error => { process.stderr.write(`${message(error)}\n`); process.exitCode = 2; });
