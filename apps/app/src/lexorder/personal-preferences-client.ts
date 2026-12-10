import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  PersonalLegalPreferenceViewSchema, PersonalLegalPreferenceUpdateSchema,
  type PersonalLegalPreferenceUpdate,
} from "@legalwork/types/lexorder-personal-preferences";

export function personalLegalPreferenceKey(client: LegalworkServerClient | null) {
  return ["lexorder-personal-preferences", client?.baseUrl, client?.credentialScope];
}

export function usePersonalLegalPreference(client: LegalworkServerClient | null) {
  return useQuery({
    queryKey: personalLegalPreferenceKey(client),
    enabled: client !== null,
    queryFn: async ({ signal }) => {
      if (!client) throw new Error("请先连接案件服务器。");
      return PersonalLegalPreferenceViewSchema.parse(await client.lexorder("/personal-preferences", { signal }));
    },
    staleTime: 0,
    retry: false,
  });
}

export function useSavePersonalLegalPreference(client: LegalworkServerClient | null) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (value: PersonalLegalPreferenceUpdate) => {
      if (!client) throw new Error("请先连接案件服务器。");
      const body = PersonalLegalPreferenceUpdateSchema.parse(value);
      return PersonalLegalPreferenceViewSchema.parse(await client.lexorder("/personal-preferences", { method: "PUT", body }));
    },
    onSuccess: data => {
      queries.setQueryData(personalLegalPreferenceKey(client), data);
      void queries.invalidateQueries({ queryKey: personalLegalPreferenceKey(client) });
      void queries.invalidateQueries({ queryKey: ["lexorder-resource-catalog", client?.baseUrl, client?.credentialScope] });
      void queries.invalidateQueries({ queryKey: ["lexorder-jurisdiction-profile", client?.baseUrl, client?.credentialScope] });
      // A matter without a forum falls back to the practice region for its profile.
      void queries.invalidateQueries({ queryKey: ["lexorder-legal-context"] });
    },
  });
}
