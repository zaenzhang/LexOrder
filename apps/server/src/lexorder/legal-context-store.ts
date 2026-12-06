import { LegalContextSchema, type LegalContext, type LegalJurisdiction } from "./schema.js";
import { LegalContextUpdateSchema, type LegalContextUpdate } from "./multi-jurisdiction-schema.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "./json-store.js";

function emptyContext(): LegalContext {
  return { version: 1, forum: null, governingLaw: [], comparative: [], asOf: null, history: [] };
}

export async function readLegalContext(root: string): Promise<LegalContext> {
  const path = await projectLexorderPath(root, "legal-context.json");
  const saved = await readJson(path);
  return saved === undefined ? emptyContext() : LegalContextSchema.parse(saved);
}

type ContextFields = Pick<LegalContext, "forum" | "forumDetails" | "governingLaw" | "comparative" | "asOf">;

function sameFields(left: ContextFields, right: ContextFields): boolean {
  return left.forum === right.forum && left.asOf === right.asOf
    && JSON.stringify(left.forumDetails ?? null) === JSON.stringify(right.forumDetails ?? null)
    && JSON.stringify(left.governingLaw) === JSON.stringify(right.governingLaw)
    && JSON.stringify(left.comparative) === JSON.stringify(right.comparative);
}

function changedContext(current: LegalContext, fields: ContextFields): LegalContext {
  // Every context change invalidates earlier calculations, including a law-only change.
  const previous = current.history.at(-1)?.at;
  const at = new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString();
  return LegalContextSchema.parse({ ...current, ...fields, history: [...current.history, {
    at, from: current.forum, to: fields.forum,
    fromForumDetails: current.forumDetails ?? null, toForumDetails: fields.forumDetails ?? null,
  }] });
}

export async function writeLegalContext(
  root: string, value: LegalJurisdiction | null | LegalContextUpdate,
): Promise<LegalContext> {
  const input = LegalContextUpdateSchema.parse(typeof value === "string" || value === null ? { forum: value } : value);
  const path = await projectLexorderPath(root, "legal-context.json");
  return withFileWriteLock(path, async () => {
    const saved = await readJson(path);
    const current = saved === undefined ? emptyContext() : LegalContextSchema.parse(saved);
    if (input.expectedContext && JSON.stringify(input.expectedContext) !== JSON.stringify(current)) {
      throw new ApiError(409, "lexorder_legal_context_changed", "案件法域已更新。请重新加载后保存，当前编辑内容仍保留。");
    }
    const selected = input.forumDetails === undefined
      ? input.forum === current.forum ? current.forumDetails ?? null : null
      : input.forumDetails;
    const forumDetails: LegalContext["forumDetails"] = selected?.kind === "court" ? { kind: "court" } : selected;
    const fields: ContextFields = {
      forum: input.forum,
      forumDetails,
      // Only a new legacy forum-only call gets the old single-law default.
      // Subsequent forum changes never silently replace the chosen governing laws.
      governingLaw: input.governingLaw ?? (saved === undefined && input.forum ? [input.forum] : current.governingLaw),
      comparative: input.comparative ?? current.comparative,
      asOf: input.asOf === undefined ? current.asOf : input.asOf,
    };
    if (saved !== undefined && sameFields(current, fields)) return current;
    const next = changedContext(current, fields);
    await writeJson(path, next);
    return next;
  });
}

/** Apply defaults once, under the same lock as explicit edits. Reading never creates files. */
export async function initializeLegalContext(root: string, defaults: ContextFields): Promise<LegalContext> {
  const input = LegalContextUpdateSchema.parse(defaults);
  const path = await projectLexorderPath(root, "legal-context.json");
  return withFileWriteLock(path, async () => {
    const saved = await readJson(path);
    if (saved !== undefined) return LegalContextSchema.parse(saved);
    const next = changedContext(emptyContext(), {
      forum: input.forum, forumDetails: input.forumDetails ?? null, governingLaw: input.governingLaw ?? [],
      comparative: input.comparative ?? [], asOf: input.asOf ?? null,
    });
    await writeJson(path, next);
    return next;
  });
}
