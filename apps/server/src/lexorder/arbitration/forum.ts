import type { LegalContextInput } from "@legalwork/types/lexorder-legal-context";
import { LegalContextInputSchema, LegalContextSchema, type LegalContext } from "../schema.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { readLegalContext } from "../legal-context-store.js";

/** Use the existing legal-context record and lock; no second institution store is created. */
export async function writeLegalForum(root: string, value: LegalContextInput): Promise<LegalContext> {
  const input = LegalContextInputSchema.parse(value);
  const path = await projectLexorderPath(root, "legal-context.json");
  return withFileWriteLock(path, async () => {
    const current = await readLegalContext(root);
    const jurisdictionChanged = current.forum !== input.forum;
    const selected = input.forumDetails === undefined
      ? jurisdictionChanged ? null : current.forumDetails ?? null
      : input.forumDetails;
    // Switching to a court clears an old institution/rule selection, while free text remains supported.
    const forumDetails = selected?.kind === "court" ? { kind: selected.kind } : selected;
    if (!jurisdictionChanged && JSON.stringify(current.forumDetails ?? null) === JSON.stringify(forumDetails)) return current;

    const otherLaws = current.governingLaw.filter(law => law !== current.forum && law !== input.forum);
    const next = LegalContextSchema.parse({
      ...current,
      forum: input.forum,
      forumDetails,
      governingLaw: jurisdictionChanged
        ? input.forum === null ? otherLaws : [input.forum, ...otherLaws]
        : current.governingLaw,
      history: [...current.history, {
        at: new Date().toISOString(), from: current.forum, to: input.forum,
        fromForumDetails: current.forumDetails ?? null, toForumDetails: forumDetails,
      }],
    });
    await writeJson(path, next);
    return next;
  });
}
