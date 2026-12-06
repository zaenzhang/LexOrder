import { Document, isMap, parseDocument } from "yaml";
import { AIGC_PROPERTY_NAME, aigcLabelSchema, type AigcLabel } from "./contract.js";

const frontmatterPattern = /^(\uFEFF?---[\t ]*\r?\n)([\s\S]*?)^((?:---|\.\.\.)[\t ]*)(\r?\n|$)/m;

function parseFrontmatter(text: string) {
  const header = frontmatterPattern.exec(text);
  if (header?.index !== 0) return null;

  const document = parseDocument(header[2]);
  if (document.errors.length) throw new Error("Markdown 文件头元数据无法读取");
  // An opening thematic break can be followed by regular Markdown and another break.
  if (document.contents && !isMap(document.contents)) return null;
  return { header, document };
}

/**
 * TC260-PG-20258A 6.5：文件头的 AIGC YAML 映射。
 * @see https://www.tc260.org.cn/tc260/sjzn/202508/f0a84ada0c11458e9cb6da56c1cb2426/files/760387fb30e94c058c31b8c2b2230020.pdf
 */
export function writeAigcLabelToMarkdown(text: string, label: AigcLabel): string {
  const data = aigcLabelSchema.parse(label);
  const frontmatter = parseFrontmatter(text);
  const newline = (frontmatter?.header[1] ?? text).includes("\r\n") ? "\r\n" : "\n";
  const document = frontmatter?.document ?? new Document();
  document.set(AIGC_PROPERTY_NAME, data);
  const metadata = document.toString({ lineWidth: 0 }).replace(/\n/g, newline);
  if (frontmatter) {
    const [whole, opening, , closing, closingNewline] = frontmatter.header;
    return opening + metadata + closing + closingNewline + text.slice(whole.length);
  }

  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  return `${bom}---${newline}${metadata}---${newline}${newline}${text.slice(bom.length)}`;
}

export function readAigcLabelFromMarkdown(text: string): AigcLabel | null {
  const label = parseFrontmatter(text)?.document.get(AIGC_PROPERTY_NAME, true);
  if (!isMap(label)) return null;

  const fields = Object.fromEntries(
    Object.keys(aigcLabelSchema.shape).map((field) => [field, label.get(field)]),
  );
  return aigcLabelSchema.safeParse(fields).data ?? null;
}
