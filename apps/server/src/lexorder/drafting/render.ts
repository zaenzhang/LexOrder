import { DOMParser, XMLSerializer, type Document, type Element, type Node } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import { assertDraftAmountInput, createDraftAmountOutputBudget } from "./amount-output-budget.js";

const wordNamespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const strictWordNamespace = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const xmlNamespace = "http://www.w3.org/XML/1998/namespace";
const keyPattern = String.raw`[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*`;
const pathPattern = String.raw`(?:@root\.${keyPattern}|@index|\.|${keyPattern})`;
const fieldKey = new RegExp(`^${keyPattern}$`);
const expression = new RegExp(String.raw`\{\{\s*(?:(cnAmount)\s+)?(${pathPattern})\s*\}\}`, "g");
const blockStart = new RegExp(String.raw`^\{\{\s*#(each|if)\s+(${pathPattern})\s*\}\}$`);
const blockEnd = /^\{\{\s*\/(each|if)\s*\}\}$/;
const xmlControl = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;

export type DraftValues = Readonly<Record<string, unknown>>;
type FieldInfo = {
  key: string;
  label: string;
  description: string;
  required: boolean;
  example: unknown;
};
export type DraftField = FieldInfo & (
  | { type: "text" | "multiline" | "amount" }
  | { type: "list"; fields: DraftField[] }
);

const fieldInfoSchema = z.object({
  key: z.string().regex(fieldKey),
  label: z.string().min(1),
  description: z.string().min(1),
  required: z.boolean(),
  example: z.unknown(),
});
export const draftFieldSchema: z.ZodType<DraftField> = z.discriminatedUnion("type", [
  fieldInfoSchema.extend({ type: z.enum(["text", "multiline", "amount"]) }),
  fieldInfoSchema.extend({
    type: z.literal("list"),
    get fields() {
      return z.array(draftFieldSchema).min(1);
    },
  }),
]);

type Scope = { value: unknown; parent?: Scope; index?: number };

type Block = {
  kind: "each" | "if";
  key: string;
  children: Segment[];
};

type Segment =
  | { kind: "node"; node: Node }
  | Block;

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function isWord(node: Node, name: string): node is Element {
  return isElement(node) && (node.namespaceURI === wordNamespace || node.namespaceURI === strictWordNamespace) &&
    node.localName === name;
}

function readOwn(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null || !Object.hasOwn(value, key)) return undefined;
  return Object.getOwnPropertyDescriptor(value, key)?.value;
}

function readPath(value: unknown, path: string): unknown {
  return path === "." ? value : path.split(".").reduce(readOwn, value);
}

function lookup(scope: Scope, path: string): unknown {
  if (path.startsWith("@root.")) {
    let root = scope;
    while (root.parent) root = root.parent;
    return readPath(root.value, path.slice("@root.".length));
  }
  for (let current: Scope | undefined = scope; current; current = current.parent) {
    const value = path === "@index" ? current.index : readPath(current.value, path);
    if (value !== undefined) return value;
  }
  return undefined;
}

function isFilled(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null;
}

export function getMissingRequiredFields(fields: readonly DraftField[], values: DraftValues): string[] {
  function inspect(definitions: readonly DraftField[], value: unknown, prefix: string): string[] {
    return definitions.flatMap((field) => {
      const current = readPath(value, field.key);
      const path = `${prefix}${field.key}`;
      if (field.type === "list") {
        if (!Array.isArray(current) || current.length === 0) return field.required ? [path] : [];
        return current.flatMap((row, index) => inspect(field.fields, row, `${path}[${index + 1}].`));
      }
      if (!field.required) return [];
      const scalar = typeof current === "string" || typeof current === "number" || typeof current === "boolean";
      return scalar && isFilled(current) ? [] : [path];
    });
  }
  return inspect(fields, values, "");
}

function paragraphTextNodes(node: Element): Element[] {
  const nodes: Element[] = [];
  function visit(parent: Element) {
    for (const child of Array.from(parent.childNodes)) {
      if (isWord(child, "t")) nodes.push(child);
      else if (isElement(child) && !isWord(child, "p")) visit(child);
    }
  }
  visit(node);
  return nodes;
}

function markerText(node: Node): string {
  if (isWord(node, "p")) return paragraphTextNodes(node).map((text) => text.textContent ?? "").join("").trim();
  if (isWord(node, "tr")) {
    return Array.from(node.getElementsByTagNameNS(node.namespaceURI, "p"))
      .map((paragraph) => markerText(paragraph)).join(" ").trim();
  }
  return "";
}

function collectSegments(container: Element): Segment[] | undefined {
  const children: Segment[] = [];
  const open: Block[] = [];
  let hasBlocks = false;
  for (const node of Array.from(container.childNodes)) {
    const marker = markerText(node);
    const start = blockStart.exec(marker);
    const end = blockEnd.exec(marker);
    const scope = open.at(-1)?.children ?? children;
    if (start) {
      const block: Block = { kind: start[1] === "each" ? "each" : "if", key: start[2], children: [] };
      scope.push(block);
      open.push(block);
      hasBlocks = true;
    } else if (end) {
      if (open.pop()?.kind !== end[1]) throw new Error(`文书模板段落标记未配对：${marker}`);
    } else {
      scope.push({ kind: "node", node });
    }
  }
  if (open.length > 0) throw new Error(`文书模板缺少 ${open.at(-1)?.key} 的结束标记`);
  return hasBlocks ? children : undefined;
}

function setRunText(node: Element, value: string) {
  if (xmlControl.test(value)) throw new Error("模板字段含有 Word 无法保存的控制字符");
  const tokens = value.split(/(\r\n|\n|\r|\t)/);
  node.textContent = tokens[0];
  node.setAttributeNS(xmlNamespace, "xml:space", "preserve");
  const parent = node.parentNode;
  const document = node.ownerDocument;
  if (!parent || !document || !node.namespaceURI) return;
  const next = node.nextSibling;
  for (let index = 1; index < tokens.length; index += 2) {
    const control = tokens[index] === "\t" ? "tab" : "br";
    parent.insertBefore(document.createElementNS(node.namespaceURI, `w:${control}`), next);
    if (!tokens[index + 1]) continue;
    const text = document.createElementNS(node.namespaceURI, "w:t");
    text.setAttributeNS(xmlNamespace, "xml:space", "preserve");
    text.textContent = tokens[index + 1];
    parent.insertBefore(text, next);
  }
}

type FormatAmount = (value: string | number) => Promise<string>;

async function fillParagraph(paragraph: Element, scope: Scope, formatAmount: FormatAmount, emptyPlaceholder: string) {
  const nodes = paragraphTextNodes(paragraph);
  const text = nodes.map((node) => node.textContent ?? "");
  const joined = text.join("");
  if (!joined.includes("{{") && !joined.includes("}}")) return;
  if (/\{\{|\}\}/.test(joined.replace(expression, ""))) {
    throw new Error("文书模板有未配对的段落标记或不支持的占位符");
  }
  let offset = 0;
  const starts = text.map((value) => {
    const start = offset;
    offset += value.length;
    return start;
  });
  for (const match of Array.from(joined.matchAll(expression)).reverse()) {
    const [token, helper, key] = match;
    const start = match.index;
    const end = start + token.length;
    const value = lookup(scope, key);
    let replacement = emptyPlaceholder;
    if (isFilled(value)) {
      if (helper === "cnAmount") {
        if (typeof value !== "string" && typeof value !== "number") throw new Error(`金额字段 ${key} 须填写数字`);
        replacement = await formatAmount(value);
      } else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        replacement = String(value);
      } else {
        throw new Error(`模板字段 ${key} 须填写单个值`);
      }
    }
    for (let index = 0; index < nodes.length; index++) {
      const left = Math.max(0, start - starts[index]);
      const right = Math.min(nodes[index].textContent?.length ?? 0, end - starts[index]);
      if (left >= right) continue;
      text[index] = text[index].slice(0, left) + (starts[index] <= start ? replacement : "") + text[index].slice(right);
    }
  }
  for (const [index, node] of nodes.entries()) {
    if (text[index] !== node.textContent) setRunText(node, text[index]);
  }
}

async function renderElement(element: Element, scope: Scope, formatAmount: FormatAmount, budget: { copies: number }, emptyPlaceholder: string) {
  const segments = collectSegments(element);
  if (segments) {
    while (element.firstChild) element.removeChild(element.firstChild);
    async function append(items: readonly Segment[], context: Scope) {
      for (const segment of items) {
        if (segment.kind === "node") {
          if (--budget.copies < 0) throw new Error("文书模板展开后的段落或表格过多");
          const clone = element.appendChild(segment.node.cloneNode(true));
          if (isElement(clone)) await renderElement(clone, context, formatAmount, budget, emptyPlaceholder);
        } else {
          const value = lookup(context, segment.key);
          if (segment.kind === "if") {
            if (value !== false && isFilled(value)) await append(segment.children, context);
          } else if (Array.isArray(value)) {
            for (const [index, entry] of value.entries()) {
              await append(segment.children, { value: entry, parent: context, index: index + 1 });
            }
          } else if (isFilled(value)) {
            throw new Error(`模板循环字段 ${segment.key} 须填写列表`);
          }
        }
      }
    }
    await append(segments, scope);
  } else {
    // Visit nested textboxes before collecting this paragraph's own text runs.
    for (const child of Array.from(element.childNodes)) {
      if (isElement(child)) await renderElement(child, scope, formatAmount, budget, emptyPlaceholder);
    }
  }
  if (isWord(element, "p")) await fillParagraph(element, scope, formatAmount, emptyPlaceholder);
  if (isWord(element, "tc")) {
    // OOXML requires a final paragraph even when an optional cell block is empty.
    const last = Array.from(element.childNodes).filter(isElement).at(-1);
    if ((!last || !isWord(last, "p")) && segments && element.ownerDocument) {
      element.appendChild(element.ownerDocument.createElementNS(element.namespaceURI, "w:p"));
    }
  }
}

function parseParagraphs(bytes: Uint8Array): Document {
  const source = strFromU8(bytes);
  if (/<!DOCTYPE/i.test(source)) throw new Error("文书模板 XML 包含不支持的文档类型声明");
  return new DOMParser({
    onError: (level) => {
      if (level !== "warning") throw new Error("文书模板 Word XML 无法解析");
    },
  }).parseFromString(source, "application/xml");
}

/** Empty values render as `emptyPlaceholder`, so element-style documents show every unanswered element. */
export async function renderDocxTemplate(bytes: Uint8Array, values: DraftValues, emptyPlaceholder = ""): Promise<Uint8Array> {
  // Scoped values, dotted paths and multiline replacement follow LexOrder's template conventions.
  let expanded = 0;
  let count = 0;
  const parts = unzipSync(bytes, {
    filter: (entry) => {
      expanded += entry.originalSize;
      if (++count > 3000 || expanded > 64 * 1024 * 1024 ||
        (/\.(?:xml|rels)$/i.test(entry.name) && entry.originalSize > 24 * 1024 * 1024)) {
        throw new Error("文书模板解压后的部件数或大小超出范围");
      }
      return true;
    },
  });
  if (!parts["word/document.xml"] || !parts["[Content_Types].xml"]) throw new Error("文书模板缺少 Word 文档部件");

  let amountFormatter: FormatAmount | undefined;
  const amountOutputBudget = createDraftAmountOutputBudget();
  const formatAmount: FormatAmount = async (value) => {
    assertDraftAmountInput(value);
    if (!amountFormatter) {
      const module = await import("../calc/cn-amount.js").catch(() => {
        throw new Error("金额大写组件暂不可用");
      });
      amountFormatter = async (amount) => module.toChineseUppercaseAmount(amount);
    }
    const uppercase = await amountFormatter(value);
    amountOutputBudget.consume(uppercase);
    return uppercase;
  };
  const serializer = new XMLSerializer();
  const budget = { copies: 20_000 };
  for (const [path, part] of Object.entries(parts)) {
    if (!/^word\/(?:document|header\d+|footer\d+)\.xml$/i.test(path)) continue;
    const document = parseParagraphs(part);
    if (!document.documentElement) throw new Error("文书模板 Word XML 缺少根节点");
    await renderElement(document.documentElement, { value: values }, formatAmount, budget, emptyPlaceholder);
    parts[path] = strToU8(serializer.serializeToString(document));
  }
  return zipSync(parts, { mtime: new Date(1980, 0, 1) });
}
