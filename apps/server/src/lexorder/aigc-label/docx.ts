import { posix } from "node:path";
import { DOMParser, XMLSerializer, type Element } from "@xmldom/xmldom";
import { strToU8, unzipSync, zipSync } from "fflate";
import { AIGC_PROPERTY_NAME, aigcLabelSchema, type AigcLabel } from "./contract.js";

const CUSTOM_PART = "docProps/custom.xml";
const RELATIONSHIPS_PART = "_rels/.rels";
const TYPES_PART = "[Content_Types].xml";
const RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
const CUSTOM_MIME = "application/vnd.openxmlformats-officedocument.custom-properties+xml";
const DOCX_MAIN_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const PROPERTY_FORMAT_ID = "{D5CDD505-2E9C-101B-9397-08002B2CF9AE}";
const OFFICE_NAMESPACES = [
  {
    relationships: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/",
    custom: "http://schemas.openxmlformats.org/officeDocument/2006/custom-properties",
    value: "http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes",
  },
  {
    relationships: "http://purl.oclc.org/ooxml/officeDocument/relationships/",
    custom: "http://purl.oclc.org/ooxml/officeDocument/customProperties",
    value: "http://purl.oclc.org/ooxml/officeDocument/docPropsVTypes",
  },
];

type PackageParts = Record<string, Uint8Array>;

function parseRoot(bytes: Uint8Array | undefined, namespace: string, name: string): Element {
  if (!bytes) throw new Error(`DOCX 缺少 ${name}`);
  const [first, second] = bytes;
  let encoding = "utf-8";
  if ((first === 0xff && second === 0xfe) || (first === 0x3c && second === 0)) encoding = "utf-16le";
  if ((first === 0xfe && second === 0xff) || (first === 0 && second === 0x3c)) encoding = "utf-16be";
  const xml = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/<!DOCTYPE/i.test(xml)) throw new Error("DOCX 属性 XML 包含文档类型声明");
  const root = new DOMParser({
    onError(severity) {
      if (severity !== "warning") throw new Error("DOCX 属性 XML 无效");
    },
  }).parseFromString(xml, "application/xml").documentElement;
  if (root?.namespaceURI !== namespace || root.localName !== name) {
    throw new Error(`DOCX 元素 ${name} 无效`);
  }
  return root;
}

function childElements(parent: Element, namespace: string, name: string): Element[] {
  return Array.from(parent.getElementsByTagNameNS(namespace, name)).filter((element) => element.parentNode === parent);
}

function appendElement(parent: Element, namespace: string, name: string): Element {
  const qualifiedName = parent.prefix && parent.namespaceURI === namespace ? `${parent.prefix}:${name}` : name;
  const document = parent.ownerDocument;
  if (!document) throw new Error("DOCX 属性 XML 缺少所属文档");
  const element = document.createElementNS(namespace, qualifiedName);
  parent.appendChild(element);
  return element;
}

function serializeRoot(root: Element) {
  return strToU8('<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(root));
}

function internalTarget(relationship: Element): string | null {
  const target = relationship.getAttribute("Target");
  if (!target || relationship.getAttribute("TargetMode") === "External") return null;
  return posix.resolve("/", target);
}

function openRegistration(parts: PackageParts) {
  const types = parseRoot(parts[TYPES_PART], TYPES_NS, "Types");
  const relationships = parseRoot(parts[RELATIONSHIPS_PART], RELATIONSHIPS_NS, "Relationships");
  const overrides = childElements(types, TYPES_NS, "Override");
  const relations = childElements(relationships, RELATIONSHIPS_NS, "Relationship");
  const mainRelation = relations.find((relation) => OFFICE_NAMESPACES.some((namespace) =>
    relation.getAttribute("Type") === `${namespace.relationships}officeDocument`,
  ));
  const format = OFFICE_NAMESPACES.find((namespace) =>
    mainRelation?.getAttribute("Type") === `${namespace.relationships}officeDocument`,
  );
  const mainTarget = mainRelation && internalTarget(mainRelation);
  if (!format || !mainTarget || !overrides.some((override) =>
    override.getAttribute("PartName") === mainTarget && override.getAttribute("ContentType") === DOCX_MAIN_MIME,
  )) throw new Error("DOCX 缺少正文部件声明");

  const customOverrides = overrides.filter((override) => override.getAttribute("PartName") === `/${CUSTOM_PART}`);
  const customRelations = relations.filter((relation) => OFFICE_NAMESPACES.some((namespace) =>
    relation.getAttribute("Type") === `${namespace.relationships}customProperties`,
  ));
  if (customOverrides.length > 1 || customRelations.length > 1 ||
    (customOverrides.length === 1 && customOverrides[0].getAttribute("ContentType") !== CUSTOM_MIME) ||
    (customRelations.length === 1 && (internalTarget(customRelations[0]) !== `/${CUSTOM_PART}` ||
      customRelations[0].getAttribute("Type") !== `${format.relationships}customProperties`))) {
    throw new Error("DOCX 自定义属性部件声明冲突");
  }

  return {
    types,
    relationships,
    relations,
    format,
    mainPart: mainTarget.slice(1),
    hasOverride: customOverrides.length === 1,
    hasRelation: customRelations.length === 1,
  };
}

/**
 * TC260-PG-20258A 6.1：docProps/custom.xml 的 AIGC 属性保存 JSON 字符串。
 * @see https://www.tc260.org.cn/tc260/sjzn/202508/f0a84ada0c11458e9cb6da56c1cb2426/files/760387fb30e94c058c31b8c2b2230020.pdf
 */
export function writeAigcLabelToDocx(bytes: Uint8Array, label: AigcLabel): Uint8Array {
  const data = aigcLabelSchema.parse(label);
  let expandedSize = 0;
  const partNames = new Set<string>();
  const parts = unzipSync(bytes, { filter(entry) {
    expandedSize += entry.originalSize;
    if (expandedSize > 256 * 1024 * 1024 || partNames.has(entry.name)) {
      throw new Error("DOCX 部件重复或解压后过大");
    }
    partNames.add(entry.name);
    return true;
  } });
  const registration = openRegistration(parts);
  const { types, relationships, relations, format } = registration;
  if (!partNames.has(registration.mainPart)) throw new Error("DOCX 缺少正文部件");
  const custom = parts[CUSTOM_PART]
    ? parseRoot(parts[CUSTOM_PART], format.custom, "Properties")
    : parseRoot(strToU8(`<Properties xmlns="${format.custom}" xmlns:vt="${format.value}"/>`), format.custom, "Properties");

  const properties = childElements(custom, format.custom, "property");
  const matching = properties.filter((property) => property.getAttribute("name") === AIGC_PROPERTY_NAME);
  const usedIds = new Set(properties.filter((property) => property.getAttribute("name") !== AIGC_PROPERTY_NAME)
    .map((property) => Number(property.getAttribute("pid"))));
  const first = matching[0] ?? appendElement(custom, format.custom, "property");
  let id = Number(first.getAttribute("pid"));
  if (!Number.isInteger(id) || id < 2 || id > 2_147_483_647 || usedIds.has(id)) {
    id = 2;
    while (usedIds.has(id)) id += 1;
  }
  first.setAttribute("fmtid", PROPERTY_FORMAT_ID);
  first.setAttribute("pid", String(id));
  first.setAttribute("name", AIGC_PROPERTY_NAME);
  first.textContent = "";
  const value = appendElement(first, format.value, "vt:lpwstr");
  value.textContent = JSON.stringify(data);
  for (const duplicate of matching.slice(1)) custom.removeChild(duplicate);
  parts[CUSTOM_PART] = serializeRoot(custom);

  if (!registration.hasOverride) {
    const override = appendElement(types, TYPES_NS, "Override");
    override.setAttribute("PartName", `/${CUSTOM_PART}`);
    override.setAttribute("ContentType", CUSTOM_MIME);
    parts[TYPES_PART] = serializeRoot(types);
  }
  if (!registration.hasRelation) {
    const ids = new Set(relations.map((relation) => relation.getAttribute("Id")));
    let number = 1;
    while (ids.has(`rId${number}`)) number += 1;
    const relation = appendElement(relationships, RELATIONSHIPS_NS, "Relationship");
    relation.setAttribute("Id", `rId${number}`);
    relation.setAttribute("Type", `${format.relationships}customProperties`);
    relation.setAttribute("Target", CUSTOM_PART);
    parts[RELATIONSHIPS_PART] = serializeRoot(relationships);
  }
  return zipSync(parts, { mtime: new Date(1980, 0, 1) });
}

export function readAigcLabelFromDocx(bytes: Uint8Array): AigcLabel | null {
  const metadataNames = new Set([CUSTOM_PART, TYPES_PART, RELATIONSHIPS_PART]);
  const seen = new Set<string>();
  const parts = unzipSync(bytes, { filter(entry) {
    if (!metadataNames.has(entry.name)) return false;
    if (entry.originalSize > 16 * 1024 * 1024 || seen.has(entry.name)) {
      throw new Error("DOCX 元数据部件重复或过大");
    }
    seen.add(entry.name);
    return true;
  } });
  if (!parts[CUSTOM_PART]) return null;
  const { format, hasOverride, hasRelation } = openRegistration(parts);
  if (!hasOverride || !hasRelation) return null;

  const custom = parseRoot(parts[CUSTOM_PART], format.custom, "Properties");
  const matching = childElements(custom, format.custom, "property")
    .filter((property) => property.getAttribute("name") === AIGC_PROPERTY_NAME);
  if (matching.length !== 1) return null;
  const values = childElements(matching[0], format.value, "lpwstr");
  if (values.length !== 1 || !values[0].textContent) return null;
  const data: unknown = JSON.parse(values[0].textContent);
  return aigcLabelSchema.safeParse(data).data ?? null;
}
