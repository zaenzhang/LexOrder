import { randomUUID } from "node:crypto";
import { MatterFactsPatchSchema, MatterFactsSchema, type MatterFacts, type MatterFactsPatch } from "../schema.js";
import { OaMatterFieldSchema, type OaConflict, type OaFieldValue, type OaMatterField } from "./schema.js";
import type { OaBinding } from "./store.js";

export const oaValue = (facts: MatterFactsPatch, field: OaMatterField): OaFieldValue => facts[field] ?? null;
export const sameOaValue = (a: OaFieldValue, b: OaFieldValue) => JSON.stringify(a) === JSON.stringify(b);
const emptyValue = (value: OaFieldValue) => value === null || value === "" || (Array.isArray(value) && value.length === 0);

export function putOaValue(facts: MatterFactsPatch, field: OaMatterField, value: OaFieldValue): MatterFactsPatch {
  return MatterFactsPatchSchema.parse({ ...facts, [field]: value === null ? undefined : value });
}

/** Three-way merge against the last known OA baseline; first sync only supplements empty fields. */
export function mergeOaFacts(
  current: MatterFacts, incoming: MatterFactsPatch, binding: OaBinding, conflicts: OaConflict[],
): { facts: MatterFacts; base: MatterFactsPatch; conflicts: OaConflict[]; changedFields: OaMatterField[] } {
  const now = new Date().toISOString();
  let facts = current;
  let base = binding.base;
  const nextConflicts = [...conflicts];
  const changedFields: OaMatterField[] = [];
  for (const field of OaMatterFieldSchema.options) {
    if (incoming[field] === undefined) continue;
    const local = oaValue(current, field);
    const remote = oaValue(incoming, field);
    const previous = oaValue(base, field);
    const index = nextConflicts.findIndex(item => item.workspaceId === binding.workspaceId &&
      item.remoteId === binding.remoteId && item.field === field && item.state === "open");
    const open = index >= 0 ? nextConflicts[index] : undefined;
    if (sameOaValue(local, remote)) {
      base = putOaValue(base, field, remote);
      if (open) nextConflicts[index] = { ...open, revision: open.revision + 1, state: "resolved", resolution: "equal", updatedAt: now };
      continue;
    }
    if (!open && ((base[field] !== undefined && sameOaValue(local, previous)) ||
      (base[field] === undefined && emptyValue(local)))) {
      facts = MatterFactsSchema.parse({ ...facts, [field]: remote });
      base = putOaValue(base, field, remote);
      changedFields.push(field);
      continue;
    }
    if (!open && base[field] !== undefined && sameOaValue(remote, previous)) continue;
    if (!binding.remoteId) throw new Error("OA merge requires a bound record");
    if (open && sameOaValue(open.local, local) && sameOaValue(open.remote, remote) && sameOaValue(open.base, previous)) continue;
    const conflict: OaConflict = {
      id: open?.id ?? randomUUID(), revision: open ? open.revision + 1 : 0,
      workspaceId: binding.workspaceId, remoteId: binding.remoteId, field,
      local, remote, base: previous, state: "open", createdAt: open?.createdAt ?? now, updatedAt: now,
    };
    if (open) nextConflicts[index] = conflict;
    else nextConflicts.push(conflict);
  }
  return { facts, base, conflicts: nextConflicts, changedFields };
}
