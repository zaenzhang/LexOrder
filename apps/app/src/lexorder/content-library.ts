import { localizedBundledContent } from "./content-catalog-labels";

/** Native readers resolve access and scope; a display title is never an identity. */
export function availableLibrarySkills<T extends { name: string }>(entries: readonly T[]): T[] {
  const seen = new Set<string>();
  return entries.filter(entry => !seen.has(entry.name) && Boolean(seen.add(entry.name)));
}

export function workflowDisplayName(name: string): string {
  return name.replace(/^workflow-(?:tabular|assistant)-/, "").replace(/^workflow-/, "")
    .replace(/-/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

/** Only a reviewed fingerprint earns translated copy; authored headings remain intact. */
export function workflowLibraryLabel(entry: { name: string; title?: string; contentDigest?: string }): string {
  return localizedBundledContent(entry)?.title ?? entry.title ?? workflowDisplayName(entry.name);
}
