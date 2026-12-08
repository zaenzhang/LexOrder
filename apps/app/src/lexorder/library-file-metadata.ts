import { parseDocument } from "yaml";
import { resolveContentApplicability, type ContentApplicability } from "@legalwork/types/content-applicability";

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export function markdownApplicability(content: string): ContentApplicability {
  const header = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(content)?.[1];
  if (!header) return resolveContentApplicability({});
  try {
    const data: unknown = parseDocument(header).toJS();
    return resolveContentApplicability(record(data) ? { applicability: data.applicability } : {});
  } catch { return resolveContentApplicability({}); }
}
/** Hub list summaries do not declare applicability. Read the actual shared payload. */
export function hubContentMetadata(payload: unknown): { applicability: ContentApplicability; tags: string[] } {
  if (!record(payload)) return { applicability: resolveContentApplicability({}), tags: [] };
  if (record(payload.set)) {
    const tags = Array.isArray(payload.set.tags) ? payload.set.tags.filter((tag): tag is string => typeof tag === "string") : [];
    return { applicability: resolveContentApplicability({ applicability: payload.set.applicability, tags }), tags };
  }
  if (Array.isArray(payload.files)) {
    const launcher = payload.files.find(file => record(file) && (file.path === "SKILL.md" || file.name === "SKILL.md"));
    if (record(launcher) && typeof launcher.contentBase64 === "string") {
      try {
        const content = new TextDecoder().decode(Uint8Array.from(atob(launcher.contentBase64), character => character.charCodeAt(0)));
        return { applicability: markdownApplicability(content), tags: [] };
      } catch { /* Invalid payload stays unclassified. */ }
    }
  }
  return { applicability: resolveContentApplicability({}), tags: [] };
}
