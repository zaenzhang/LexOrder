import { randomUUID } from "node:crypto";
import {
  ExpressTrackingInputSchema, ExpressTrackingSuccessSchema, ServiceRecordInputSchema,
  ServiceRecordPatchSchema, ServiceRecordSchema, type ExpressTrackingInput,
  type ExpressTrackingSuccess, type ServiceRecord, type ServiceRecordInput, type ServiceRecordPatch,
} from "../schema.js";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";

const ServiceRecordsFileSchema = z.object({ version: z.literal(1), records: z.array(ServiceRecordSchema) });
const recordsPath = (root: string) => projectLexorderPath(root, "lexorder", "service-records.json");

async function readRecords(path: string): Promise<ServiceRecord[]> {
  const saved = await readJson(path);
  return saved === undefined ? [] : ServiceRecordsFileSchema.parse(saved).records;
}

export async function listServiceRecords(root: string): Promise<ServiceRecord[]> {
  return (await readRecords(await recordsPath(root))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function patched<T>(previous: T | undefined, value: T | null | undefined): T | undefined {
  return value === undefined ? previous : value ?? undefined;
}

function mergeIds(previous: string[] | undefined, added: string[] | undefined): string[] {
  return [...new Set([...(previous ?? []), ...(added ?? [])])];
}

function mergeRecord(
  previous: ServiceRecord | undefined,
  input: ServiceRecordPatch,
  dedupeKey: string | undefined,
): ServiceRecord {
  const now = new Date().toISOString();
  const method = input.method ?? previous?.method;
  const trackingNumber = method === "postal" ? patched(previous?.trackingNumber, input.trackingNumber) : undefined;
  const previousLookup = previous?.trackingNumber === trackingNumber ? previous : undefined;
  const companyCode = trackingNumber ? patched(previousLookup?.companyCode, input.companyCode) : undefined;
  const phoneLastFour = trackingNumber ? patched(previousLookup?.phoneLastFour, input.phoneLastFour) : undefined;
  const tracking = previousLookup?.companyCode === companyCode && previousLookup?.phoneLastFour === phoneLastFour
    ? previousLookup?.tracking : undefined;
  return ServiceRecordSchema.parse({
    id: previous?.id ?? randomUUID(),
    status: "draft",
    documentName: input.documentName ?? previous?.documentName,
    method,
    serviceDate: patched(previous?.serviceDate, input.serviceDate),
    signedDate: patched(previous?.signedDate, input.signedDate),
    trackingNumber,
    companyCode,
    phoneLastFour,
    deadlineIds: mergeIds(previous?.deadlineIds, input.deadlineIds),
    sourceIds: mergeIds(previous?.sourceIds, input.sourceIds),
    basis: input.basis ?? previous?.basis ?? "律师人工登记，具体送达情况以送达材料为准。",
    sourceUrl: patched(previous?.sourceUrl, input.sourceUrl),
    notes: patched(previous?.notes, input.notes),
    dedupeKey: dedupeKey ?? previous?.dedupeKey,
    tracking,
    createdAt: previous?.createdAt ?? now,
    serviceUpdatedAt: previous?.serviceUpdatedAt ?? now,
    updatedAt: previous?.updatedAt ?? now,
  });
}

async function saveInput(
  root: string,
  input: ServiceRecordPatch,
  id?: string,
  dedupeKey?: string,
): Promise<ServiceRecord> {
  const path = await recordsPath(root);
  return withFileWriteLock(path, async () => {
    const records = await readRecords(await recordsPath(root));
    const byId = id ? records.findIndex(record => record.id === id) : -1;
    const byDedupe = dedupeKey ? records.findIndex(record => record.dedupeKey === dedupeKey) : -1;
    if (id && byId === -1) throw new ApiError(404, "lexorder_service_record_missing", "找不到送达记录。");
    if (id && byDedupe !== -1 && byId !== byDedupe) {
      throw new ApiError(409, "lexorder_service_record_conflict", "该来源已经关联到另一条送达记录。");
    }
    const index = id ? byId : byDedupe;
    const previous = records[index];
    const record = mergeRecord(previous, input, dedupeKey);
    if (previous && JSON.stringify(record) === JSON.stringify(previous)) return previous;

    if (previous) {
      record.updatedAt = new Date().toISOString();
      record.serviceUpdatedAt = record.updatedAt;
    }
    if (index === -1) records.push(record);
    else records[index] = record;
    await writeJson(path, { version: 1, records });
    return record;
  });
}

/** Use the same dedupe key when processing notices about the same delivery. */
export function upsertServiceRecord(root: string, input: ServiceRecordInput): Promise<ServiceRecord> {
  const { id, dedupeKey, ...patch } = ServiceRecordInputSchema.parse(input);
  return saveInput(root, patch, id, dedupeKey);
}

export function updateServiceRecord(root: string, id: string, patch: ServiceRecordPatch): Promise<ServiceRecord> {
  return saveInput(root, ServiceRecordPatchSchema.parse(patch), z.string().trim().min(1).max(200).parse(id));
}

/**
 * Takes a court SMS off the service records. A record is removed only when `created` names it as made by
 * that SMS, it has no other source and no calendar entry, and nothing in `referenced` still uses it.
 */
export async function unlinkServiceRecordSource(root: string, sourceId: string, created: (record: ServiceRecord) => boolean,
  referenced: ReadonlySet<string>): Promise<void> {
  const path = await recordsPath(root);
  await withFileWriteLock(path, async () => {
    const records = await readRecords(path);
    if (!records.some(record => record.sourceIds.includes(sourceId))) return;
    const kept = records.flatMap(record => {
      if (!record.sourceIds.includes(sourceId)) return [record];
      const sourceIds = record.sourceIds.filter(id => id !== sourceId);
      if (!sourceIds.length && !record.deadlineIds.length && created(record) && !referenced.has(record.id)) return [];
      return [{ ...record, sourceIds, updatedAt: new Date().toISOString() }];
    });
    await writeJson(path, { version: 1, records: kept });
  });
}

/** Save a provider snapshot only on the postal record that supplied the lookup inputs. */
export async function updateServiceTracking(
  root: string,
  id: string,
  tracking: ExpressTrackingSuccess,
  queried: ExpressTrackingInput,
): Promise<{ record: ServiceRecord; changed: boolean } | null> {
  const lookup = ExpressTrackingInputSchema.parse(queried);
  const snapshot = ExpressTrackingSuccessSchema.parse(tracking);
  const path = await recordsPath(root);
  return withFileWriteLock(path, async () => {
    const records = await readRecords(await recordsPath(root));
    const record = records.find(item => item.id === id);
    if (!record || record.method !== "postal" || record.signedDate || record.trackingNumber !== lookup.trackingNumber
      || record.companyCode !== lookup.companyCode || record.phoneLastFour !== lookup.phoneLastFour
      || snapshot.trackingNumber !== lookup.trackingNumber) return null;

    const previous = record.tracking;
    if (previous && previous.checkedAt >= snapshot.checkedAt) return { record, changed: false };

    const changed = !previous || previous.companyCode !== snapshot.companyCode
      || previous.deliveryStatus !== snapshot.deliveryStatus
      || JSON.stringify(previous.tracks) !== JSON.stringify(snapshot.tracks);
    record.tracking = snapshot;
    if (changed) record.updatedAt = new Date().toISOString();
    await writeJson(path, { version: 1, records });
    return { record, changed };
  });
}
