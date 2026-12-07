import { z } from "zod";
import { LegalJurisdictionSchema } from "@legalwork/types/lexorder-legal-context";

const legacyKey = "lexorder.default-legal-context";
const legacyPreference = z.object({ state: z.object({
  forum: LegalJurisdictionSchema.nullable(), hasOwnForum: z.literal(true),
}) });

// The old browser key had no server or owner identity. Offer it for explicit adoption only.
export function readLegacyLegalPreference() {
  try {
    const saved = localStorage.getItem(legacyKey);
    if (!saved) return undefined;
    const parsed = legacyPreference.safeParse(JSON.parse(saved));
    return parsed.success ? parsed.data.state : undefined;
  } catch { return undefined; }
}

export function discardLegacyLegalPreference() {
  localStorage.removeItem(legacyKey);
}
