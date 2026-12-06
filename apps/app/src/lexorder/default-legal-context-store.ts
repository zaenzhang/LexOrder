import { DEFAULT_LEGAL_JURISDICTION, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type DefaultLegalContext = {
  forum: LegalJurisdiction | null;
  setForum: (forum: LegalJurisdiction | null) => void;
};

export const useDefaultLegalContext = create<DefaultLegalContext>()(
  persist(
    set => ({ forum: DEFAULT_LEGAL_JURISDICTION, setForum: forum => set({ forum }) }),
    { name: "lexorder.default-legal-context", partialize: ({ forum }) => ({ forum }) },
  ),
);
