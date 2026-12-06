import { LegalContextSchema, type LegalContext, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { withFileWriteLock } from "../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "./json-store.js";

export async function readLegalContext(root: string): Promise<LegalContext> {
  const path = await projectLexorderPath(root, "legal-context.json");
  const saved = await readJson(path);
  return saved === undefined
    ? { version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] }
    : LegalContextSchema.parse(saved);
}

export async function writeLegalContext(root: string, forum: LegalJurisdiction | null): Promise<LegalContext> {
  const path = await projectLexorderPath(root, "legal-context.json");
  return withFileWriteLock(path, async () => {
    const current = await readLegalContext(root);
    if (current.forum === forum) return current;

    const otherLaws = current.governingLaw.filter(law => law !== current.forum && law !== forum);
    const next: LegalContext = {
      ...current,
      forum,
      governingLaw: forum === null ? otherLaws : [forum, ...otherLaws],
      history: [...current.history, { at: new Date().toISOString(), from: current.forum, to: forum }],
    };
    await writeJson(path, next);
    return next;
  });
}
