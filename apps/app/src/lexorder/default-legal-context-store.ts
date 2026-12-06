import { z } from "zod";
import { DEFAULT_LEGAL_JURISDICTION, LegalContextInputSchema, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type SavedDefaultLegalContext = {
  forum: LegalJurisdiction | null;
  hasOwnForum: boolean;
};
type DefaultLegalContext = SavedDefaultLegalContext & {
  setForum: (forum: LegalJurisdiction | null) => void;
  useOrganizationDefault: () => void;
};

const savedPreference = LegalContextInputSchema.extend({ hasOwnForum: z.boolean().optional() });
function restoreDefaultLegalContext(value: unknown): SavedDefaultLegalContext | undefined {
  const parsed = savedPreference.safeParse(value);
  return parsed.success ? { forum: parsed.data.forum, hasOwnForum: parsed.data.hasOwnForum ?? true } : undefined;
}

export const useDefaultLegalContext = create<DefaultLegalContext>()(
  persist(
    set => ({
      forum: DEFAULT_LEGAL_JURISDICTION,
      hasOwnForum: false,
      setForum: forum => set({ forum, hasOwnForum: true }),
      useOrganizationDefault: () => set({ forum: DEFAULT_LEGAL_JURISDICTION, hasOwnForum: false }),
    }),
    {
      name: "lexorder.default-legal-context",
      version: 1,
      partialize: ({ forum, hasOwnForum }) => ({ forum, hasOwnForum }),
      migrate: persisted => restoreDefaultLegalContext(persisted)
        ?? { forum: DEFAULT_LEGAL_JURISDICTION, hasOwnForum: false },
      merge: (persisted, current) => ({ ...current, ...restoreDefaultLegalContext(persisted) }),
    },
  ),
);
