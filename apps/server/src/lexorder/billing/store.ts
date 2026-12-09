import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { BillingStateSchema, type BillingState } from "./schema.js";

const billingPath = (root: string) => projectLexorderPath(root, "lexorder", "billing.json");
export async function readBillingState(root: string): Promise<BillingState> {
  const saved = await readJson(await billingPath(root));
  return saved === undefined
    ? BillingStateSchema.parse({ version: 1, revision: 0, arrangements: [], receivables: [], fapiao: [], payments: [] })
    : BillingStateSchema.parse(saved);
}

/** Returning false means an identical request was already saved, including after a lost response. */
export async function changeBillingState(root: string, expectedRevision: number, change: (state: BillingState) => boolean): Promise<BillingState> {
  const path = await billingPath(root);
  return withFileWriteLock(path, async () => {
    const state = await readBillingState(root);
    const currentRevision = state.revision;
    if (!change(state)) return state;
    if (currentRevision !== expectedRevision)
      throw new ApiError(409, "billing_revision_conflict", "账务记录已更新，请刷新后保留输入重新保存。", { currentRevision });
    state.revision = currentRevision + 1;
    const saved = BillingStateSchema.parse(state);
    await writeJson(path, saved);
    return saved;
  });
}

export function sameBillingRequest<T extends { expectedRevision: number }>(left: T, right: T): boolean {
  const { expectedRevision: _left, ...a } = left;
  const { expectedRevision: _right, ...b } = right;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function duplicateBillingId(): never {
  throw new ApiError(409, "billing_duplicate_id", "该记录编号已用于其他内容，请刷新或用新编号保存。");
}

