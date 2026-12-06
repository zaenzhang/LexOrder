import type { LegalContext } from "../schema.js";
import type { LegalContextUpdate } from "../multi-jurisdiction-schema.js";
import { writeLegalContext } from "../legal-context-store.js";

/** Compatibility entry point; all legal-context edits share one schema, lock and writer. */
export function writeLegalForum(root: string, value: LegalContextUpdate): Promise<LegalContext> {
  return writeLegalContext(root, value);
}
