import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { link, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";

const help = `导入官方公布或汇编的法规正文。每个历史版本单独运行一次，输出新的法规 JSON，并向标准输出写入索引条目。

node scripts/lexorder-statutes/import-statute.mjs \\
  --input <正文 URL 或本地文件> --output <目标 JSON 文件> \\
  --id <独立版本 ID> --title <全称> --short-name <简称> --publisher <发布机关> \\
  --published-on <YYYY-MM-DD> --effective-from <YYYY-MM-DD> \\
  --validity <current|historical|not_yet_effective> --source-url <官方来源 URL> \\
  --basis <版本、公布与施行的依据> --article-count <正文总条数>

可选：--effective-to <YYYY-MM-DD，不含该日，历史版本须填写>、--alias <别名，可重复>、
--note <复核说明，可重复>、--profile-version <法域规则版本>。

输入支持 UTF-8/GB18030 文本、HTML、DOCX（需要 unzip）及 PDF（需要 pdftotext）。正文中条号起新行，
同一条内分款及分项换行。用 --body-start <原样文本> 从标记行之后开始，用 --body-end <原样文本>
在标记行之前结束。导入后逐条复核条号、段落及来源。PDF 如有自动折行，先校对成文本再导入。`;

const run = promisify(execFile);
const maxBytes = 32 * 1024 * 1024;
const numeral = "0-9０-９零〇一二两三四五六七八九十百千万";
const numeralPattern = `[${numeral}]+(?:\\s+[${numeral}]+)*`;
const articleStart = new RegExp(`^(第\\s*(${numeralPattern})\\s*条(?:\\s*之\\s*(${numeralPattern}))?)(.*)$`, "u");
const heading = new RegExp(`^第\\s*${numeralPattern}\\s*(?:编|章|节|部分)[^。，；：！？]*$`, "u");
const digits = "零一二三四五六七八九";
const units = new Map([["十", 10], ["百", 100], ["千", 1_000], ["万", 10_000]]);
const footer = /^(?:责任编辑|编辑|校对|审核|扫一扫|关闭窗口|打印本页|返回顶部|相关阅读|相关链接|主办单位|网站地图|版权所有|【(?:纠错|打印)】)(?:\s*[:：]|\s*$|[。！])/u;
const entities = new Map(Object.entries({
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ensp: "\u2002", emsp: "\u2003",
  thinsp: "\u2009", ideographic: "\u3000", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…",
  mdash: "—", ndash: "–", middot: "·", bull: "•", copy: "©", reg: "®",
}));

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function httpUrl(value, field) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) {
    throw new Error(`${field} 须为 HTTP(S) URL`);
  }
  return url;
}

function isoDate(value, field) {
  const parsed = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error(`${field} 须为有效的 YYYY-MM-DD 日期`);
  }
  return value;
}

function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/giu, (original, entity) => {
    if (!entity.startsWith("#")) return entities.get(entity.toLowerCase()) ?? original;
    const scalar = entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    if (!scalar || scalar > 0x10ffff || (scalar >= 0xd800 && scalar <= 0xdfff)) return original;
    return String.fromCodePoint(scalar);
  });
}

function htmlToText(html) {
  return decodeEntities(html
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/<(script|style|svg|head|template)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, "")
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre\s*>/giu, block => block.replace(/\r\n?|\n/gu, "&#10;"))
    .replace(/[\r\n\t]+/gu, "")
    .replace(/<\/?(?:p|div|section|article|header|footer|br|hr|pre|li|tr|h[1-6])\b[^>]*>/giu, "\n")
    .replace(/<(?:[^<>"']|"[^"]*"|'[^']*')*>/gu, ""));
}

function docxToText(xml) {
  return [...xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/gu)].map(paragraph =>
    [...paragraph[1].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/gu)]
      .map(token => token[1] === undefined ? (token[2] === "tab" ? "\t" : "\n") : decodeEntities(token[1]))
      .join("")
  ).join("\n");
}

function decodeText(bytes, contentType) {
  const header = bytes.subarray(0, 4096).toString("latin1");
  const encoding = /charset\s*=\s*["']?([\w-]+)/iu.exec(contentType)?.[1] ??
    /<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/iu.exec(header)?.[1];
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
  if (encoding) {
    return new TextDecoder(/^(gb2312|gbk|gb18030)$/i.test(encoding) ? "gb18030" : encoding, { fatal: true }).decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
  }
}

async function readInput(input) {
  const remote = /^https?:\/\//i.test(input);
  if (remote) http.setGlobalProxyFromEnv?.();
  const response = remote ? await fetch(httpUrl(input, "--input"), { signal: AbortSignal.timeout(45_000) }) : undefined;
  if (response && !response.ok) throw new Error(`下载正文失败，HTTP ${response.status}`);
  let bytes;
  if (response?.body) {
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxBytes) throw new Error("正文文件大于 32 MiB");
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks, size);
  } else if (response) {
    throw new Error("官方来源返回空正文");
  } else {
    bytes = await readFile(input);
    if (bytes.length > maxBytes) throw new Error("正文文件大于 32 MiB");
  }
  const contentType = response?.headers.get("content-type") ?? "";
  const pdf = bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const docx = bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (pdf || docx) {
    const directory = await mkdtemp(join(tmpdir(), "lexorder-statute-"));
    try {
      const file = join(directory, pdf ? "body.pdf" : "body.docx");
      await writeFile(file, bytes);
      if (pdf) {
        const { stdout } = await run("pdftotext", ["-enc", "UTF-8", "-nopgbrk", file, "-"], { maxBuffer: maxBytes });
        return stdout;
      }
      const { stdout } = await run("unzip", ["-p", file, "word/document.xml"], { maxBuffer: maxBytes });
      return docxToText(stdout);
    } catch (error) {
      throw new Error(`正文转换失败，请检查 ${pdf ? "pdftotext 和 PDF" : "unzip 和 DOCX"} 是否可用`, { cause: error });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
  const decoded = decodeText(bytes, contentType);
  if (decoded.includes("\0")) throw new Error("无法识别正文文件格式");
  return /text\/html/i.test(contentType) || /<\/?(?:html|div|p)\b|<!doctype\s+html\b/iu.test(decoded)
    ? htmlToText(decoded)
    : decoded;
}

function articleNumber(text) {
  const compact = text.normalize("NFKC").replace(/\s/gu, "").replace(/[〇两]/gu, char => char === "〇" ? "零" : "二");
  if (/^\d+$/u.test(compact)) return Number(compact);
  if (/^[零一二三四五六七八九]+$/u.test(compact)) return Number([...compact].map(char => digits.indexOf(char)).join(""));
  let total = 0;
  let group = 0;
  let digit = 0;
  for (const char of compact) {
    const nextDigit = digits.indexOf(char);
    if (nextDigit !== -1) {
      digit = nextDigit;
      continue;
    }
    const unit = units.get(char);
    if (!unit) return NaN;
    if (unit === 10_000) {
      total += (group + digit || 1) * unit;
      group = 0;
    } else {
      group += (digit || 1) * unit;
    }
    digit = 0;
  }
  return total + group + digit;
}

function splitArticles(text, expected, startMarker, endMarker) {
  const lines = text.split(/\r\n?|\n|\u2028|\u2029/u).map(line => line.trim());
  const start = startMarker ? lines.findIndex(line => line.includes(startMarker)) : -1;
  const end = endMarker ? lines.findIndex((line, index) => index > start && line.includes(endMarker)) : lines.length;
  if (startMarker && start === -1) throw new Error(`未找到正文起始标记：${startMarker}`);
  if (end === -1) throw new Error(`未找到正文结束标记：${endMarker}`);

  const articles = [];
  let current;
  for (let index = start + 1; index < end; index++) {
    const line = lines[index];
    if (!line || heading.test(line)) continue;
    if (current && !endMarker && footer.test(line)) break;
    const match = articleStart.exec(line);
    const looksLikeCrossReference = match && /^(?:[、，,；;]|第[一二三四五六七八九十\d]+[款项]|规定|所称)/u.test(match[4]);
    if (match && !looksLikeCrossReference) {
      const number = articleNumber(match[2]);
      const suffix = match[3] ? articleNumber(match[3]) : 0;
      const label = match[1].normalize("NFKC").replace(/\s/gu, "");
      const previousNumber = current?.number ?? 0;
      const inOrder = suffix > 0
        ? number === previousNumber && suffix === (current?.suffix ?? 0) + 1
        : number === previousNumber + 1;
      if (!inOrder || (match[3] && !(suffix > 0))) throw new Error(`第 ${index + 1} 行条号重复或不连续：${label}`);
      current = { number, suffix, label, lines: [line] };
      articles.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (articles.length !== expected) throw new Error(`分得 ${articles.length} 条，预期 ${expected} 条，请检查官方版本与正文范围`);
  return articles.map(({ number, label, lines }) => {
    if (lines.join("").normalize("NFKC").replace(/\s/gu, "") === label) throw new Error(`${label} 缺少正文`);
    const text = lines.join("\n") + "\n";
    return { number, label, text, versionId: sha256(text) };
  });
}

const requiredArguments = [
  "input", "output", "id", "title", "short-name", "publisher", "published-on", "effective-from", "validity",
  "source-url", "basis", "article-count",
];
const optionalArguments = ["effective-to", "profile-version", "body-start", "body-end"];

async function main() {
  const { values } = parseArgs({ options: {
    ...Object.fromEntries([...requiredArguments, ...optionalArguments].map(name => [name, { type: "string" }])),
    alias: { type: "string", multiple: true },
    note: { type: "string", multiple: true },
    help: { type: "boolean", short: "h" },
  } });
  if (values.help) {
    process.stdout.write(`${help}\n`);
    return;
  }
  for (const name of requiredArguments) {
    if (!values[name]?.trim()) throw new Error(`缺少 --${name}，用 --help 查看用法`);
  }
  const publishedOn = isoDate(values["published-on"], "--published-on");
  const effectiveFrom = isoDate(values["effective-from"], "--effective-from");
  const effectiveTo = values["effective-to"] && isoDate(values["effective-to"], "--effective-to");
  const validity = values.validity;
  if (!["current", "historical", "not_yet_effective"].includes(validity)) throw new Error("--validity 取值无效");
  if (validity === "historical" && !effectiveTo) throw new Error("历史版本需要 --effective-to");
  if (effectiveTo && effectiveTo <= effectiveFrom) throw new Error("--effective-to 须晚于 --effective-from");
  const articleCount = Number(values["article-count"]);
  if (!/^\d+$/u.test(values["article-count"]) || !Number.isSafeInteger(articleCount) || articleCount <= 0) {
    throw new Error("--article-count 须为正整数");
  }
  const sourceUrl = httpUrl(values["source-url"], "--source-url").href;
  const output = resolve(values.output);
  const file = basename(output);
  if (!/^[^\\/:*?"<>|]+\.json$/u.test(file) || file === "index.json") throw new Error("--output 须为独立的法规 JSON 文件");
  const profile = new URL("../../apps/server/resources/lexorder/law-data/cn-mainland/profile/profile.toml", import.meta.url);
  const profileVersion = values["profile-version"]?.trim() || /^version\s*=\s*"([^"]+)"/mu.exec(await readFile(profile, "utf8"))?.[1];
  if (!profileVersion) throw new Error("无法读取法域规则版本，请指定 --profile-version");
  const aliases = [...new Set((values.alias ?? []).map(alias => alias.trim()).filter(Boolean))];
  const notes = (values.note ?? []).map(note => note.trim()).filter(Boolean);
  const articles = splitArticles(await readInput(values.input), articleCount, values["body-start"], values["body-end"]);
  const title = values.title.trim();
  const id = values.id.trim();
  const metadata = {
    id,
    title,
    shortName: values["short-name"].trim(),
    citationTitle: `《${title.replaceAll("《", "〈").replaceAll("》", "〉")}》`,
    publisher: values.publisher.trim(),
    publishedOn,
    effectiveFrom,
    ...(effectiveTo ? { effectiveTo } : {}),
    versionId: sha256(JSON.stringify([id, articles.map(article => article.versionId)])),
    profileVersion,
    sourceUrl,
    status: "draft",
    validity,
    basis: values.basis.trim(),
    ...(aliases.length ? { aliases } : {}),
    ...(notes.length ? { notes } : {}),
  };
  const staging = await mkdtemp(join(dirname(output), ".statute-import-"));
  try {
    const staged = join(staging, "statute.json");
    await writeFile(staged, `${JSON.stringify({ schemaVersion: 1, ...metadata, articles }, null, 2)}\n`);
    await link(staged, output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  process.stdout.write(`${JSON.stringify({ ...metadata, file, articleCount }, null, 2)}\n`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
