import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  JurisdictionActivationToggleSchema, JurisdictionActivationViewSchema, JurisdictionProfileViewSchema,
  type JurisdictionActivationToggle,
} from "@legalwork/types/lexorder-jurisdiction-profile";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";

/** The server decides the effective jurisdiction: matter forum, then practice region, firm default, cn-mainland. */
export function useJurisdictionProfile(
  client: LegalworkServerClient | null, scope: { workspaceId?: string | null; jurisdiction?: string | null } = {},
) {
  const { workspaceId, jurisdiction } = scope;
  return useQuery({
    // A matter's profile follows its forum, so it is kept under the matter's legal context key and reloads when the forum changes.
    queryKey: client && workspaceId ? [...deadlineLegalContextKey(client, workspaceId), "jurisdiction-profile"]
      : ["lexorder-jurisdiction-profile", client?.baseUrl, client?.credentialScope, jurisdiction ?? null],
    enabled: client !== null,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!client) throw new Error("No server connection");
      const path = workspaceId ? "/workspaces/" + encodeURIComponent(workspaceId) + "/jurisdiction-profile"
        : "/jurisdiction-profile" + (jurisdiction ? "?jurisdiction=" + encodeURIComponent(jurisdiction) : "");
      return JurisdictionProfileViewSchema.parse(await client.lexorder(path, { signal }));
    },
  });
}

const activationKey = (client: LegalworkServerClient | null) =>
  ["lexorder-jurisdiction-profile", client?.baseUrl, client?.credentialScope, "activation"];

/** What alignment actually installed or hid for the desktop owner's region. */
export function useJurisdictionActivation(client: LegalworkServerClient | null) {
  return useQuery({
    queryKey: activationKey(client),
    enabled: client !== null,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!client) throw new Error("No server connection");
      return JurisdictionActivationViewSchema.parse(await client.lexorder("/jurisdiction-activation", { signal }));
    },
  });
}

export function useSetJurisdictionActivation(client: LegalworkServerClient | null) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (value: JurisdictionActivationToggle) => {
      if (!client) throw new Error("No server connection");
      const body = JurisdictionActivationToggleSchema.parse(value);
      return JurisdictionActivationViewSchema.parse(await client.lexorder("/jurisdiction-activation", { method: "PUT", body }));
    },
    onSuccess: data => queries.setQueryData(activationKey(client), data),
  });
}
