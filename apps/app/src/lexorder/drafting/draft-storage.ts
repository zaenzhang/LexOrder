import { z } from "zod";

export type FormValues = { [key: string]: FieldValue };
export type FieldValue = string | FormRow[];
export type FormRow = { id: string; values: FormValues };

export type DraftStorageScope = { serverUrl: string; credentialScope: string; workspaceId: string };
export type StoredDraft = {
  values: FormValues;
  styleId: string | null;
  templateVersion?: string;
  attempt?: { fingerprint: string; draftId: string };
};
type DraftSelection = { templateId: string | null; styleId: string | null };

const valuesSchema: z.ZodType<FormValues> = z.record(z.string(), z.union([
  z.string(),
  z.array(z.strictObject({ id: z.string(), values: z.lazy(() => valuesSchema) })),
]));
const draftSchema: z.ZodType<StoredDraft> = z.strictObject({
  values: valuesSchema,
  styleId: z.string().nullable(),
  templateVersion: z.string().optional(),
  attempt: z.strictObject({ fingerprint: z.string(), draftId: z.string() }).optional(),
});
const selectionSchema: z.ZodType<DraftSelection> = z.strictObject({
  templateId: z.string().nullable(), styleId: z.string().nullable(),
});

function storageKey(scope: DraftStorageScope, templateId?: string): string {
  // The case alone: the local server's port and the credential scope change at every launch, which orphaned every draft.
  const identity = [scope.workspaceId];
  return templateId === undefined ? `lexorder:drafting:selection:${JSON.stringify(identity)}`
    : `lexorder:drafting:draft:${JSON.stringify([...identity, templateId])}`;
}

export function readDraft(scope: DraftStorageScope, templateId: string): StoredDraft | null {
  try {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(storageKey(scope, templateId));
    if (saved === null) return null;
    const value: unknown = JSON.parse(saved);
    const parsed = draftSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function writeDraft(scope: DraftStorageScope, templateId: string, draft: StoredDraft): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(storageKey(scope, templateId), JSON.stringify(draft));
    return true;
  } catch { return false; }
}

export function removeDraft(scope: DraftStorageScope, templateId: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.removeItem(storageKey(scope, templateId));
    return true;
  } catch { return false; }
}

export function readDraftSelection(scope: DraftStorageScope): DraftSelection | null {
  try {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(storageKey(scope));
    if (saved === null) return null;
    const value: unknown = JSON.parse(saved);
    const parsed = selectionSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function writeDraftSelection(scope: DraftStorageScope, selection: DraftSelection): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(storageKey(scope), JSON.stringify(selection));
    return true;
  } catch { return false; }
}
