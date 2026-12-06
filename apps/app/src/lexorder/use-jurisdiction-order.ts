import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { prioritizeByJurisdiction } from "@legalwork/types/lexorder-multi-jurisdiction";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";
import { getLegalContext } from "./legal-context-client";

/** Share the badge's case/credential-scoped query; an absent case keeps original order. */
export function useJurisdictionOrder(
  client: LegalworkServerClient | null | undefined,
  workspaceId: string | null | undefined,
) {
  const available = Boolean(client && workspaceId);
  const query = useQuery({
    queryKey: client && workspaceId ? deadlineLegalContextKey(client, workspaceId)
      : ["lexorder-legal-context", "no-case", client?.baseUrl, client?.credentialScope],
    enabled: available,
    queryFn: ({ signal }) => {
      if (!client || !workspaceId) throw new Error("请先选择案件。");
      return getLegalContext(client, workspaceId, signal);
    },
  });
  const context = available ? query.data?.context : undefined;
  function order<T>(items: readonly T[], codes: (item: T) => readonly string[]): T[] {
    return context ? prioritizeByJurisdiction(items, context, codes) : [...items];
  }
  return { context, order, isPending: available && query.isPending, error: available ? query.error : null };
}
