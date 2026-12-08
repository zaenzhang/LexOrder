import matter from "gray-matter";
import { createHash } from "node:crypto";

/** Same canonical payload as content-applicability.skillContentFingerprintText. */
export function skillContentDigest(description, body) {
  const normalized = body.replace(/<!-- legalwork:resources:start -->[\s\S]*?<!-- legalwork:resources:end -->/gu, "").replace(/\r\n/gu, "\n").trim();
  return createHash("sha256").update(`${description}\n${normalized}`).digest("hex");
}

// Match OpenCode's ConfigMarkdown.sanitize for unquoted colons in YAML values.
function sanitize(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return content;
  const frontmatter = match[1];
  const result = frontmatter.split(/\r?\n/).flatMap((line) => {
    if (line.trim().startsWith("#") || line.trim() === "" || /^\s+/.test(line)) return [line];
    const entry = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.*)$/);
    if (!entry) return [line];
    const value = entry[2].trim();
    if (value === "" || value === ">" || value === "|" || value.startsWith('"') || value.startsWith("'")) return [line];
    if (!value.includes(":")) return [line];
    return [`${entry[1]}: |-`, `  ${value}`];
  });
  return content.replace(frontmatter, () => result.join("\n"));
}

export function parseSkillFrontmatter(content) {
  try {
    return matter(content);
  } catch {
    return matter(sanitize(content));
  }
}
