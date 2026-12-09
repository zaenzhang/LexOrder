import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { LegalContextViewSchema, type LegalContext, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { t } from "@/i18n";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";
import { getLegalContext } from "./legal-context-client";
import { usePersonalLegalPreference } from "./personal-preferences-client";

/** Tools that need a forum answer 422; the notice itself checks whether the forum is really empty. */
export function isUnprocessable(error: unknown): boolean {
  return error instanceof LegalworkServerError && error.status === 422;
}

async function fillForum(client: LegalworkServerClient, workspaceId: string, context: LegalContext, forum: LegalJurisdiction) {
  return LegalContextViewSchema.parse(await client.lexorder("/workspaces/" + encodeURIComponent(workspaceId) + "/legal-context", {
    method: "PUT",
    body: { forum, governingLaw: context.governingLaw.length ? context.governingLaw : [forum], expectedContext: context },
  }));
}

/** Old matters may have no forum. Offer the user's practice region in one click. */
export function MissingForumNotice({ client, workspaceId, onFilled }: {
  client: LegalworkServerClient; workspaceId: string; onFilled?: () => void;
}) {
  const queries = useQueryClient();
  const queryKey = deadlineLegalContextKey(client, workspaceId);
  const context = useQuery({ queryKey, queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal) });
  const region = usePersonalLegalPreference(client).data?.forum;
  const save = useMutation({
    mutationFn: ({ current, forum }: { current: LegalContext; forum: LegalJurisdiction }) => fillForum(client, workspaceId, current, forum),
    onSuccess: view => {
      queries.setQueryData(queryKey, view);
      void queries.invalidateQueries({ queryKey });
      onFilled?.();
    },
  });
  const current = context.data?.context;
  if (!current || current.forum) return null;
  return <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
    <span className="text-muted-foreground">{t("lexorder.missing_forum.message")}</span>
    {region && <Button type="button" size="sm" variant="outline" disabled={save.isPending}
      onClick={() => save.mutate({ current, forum: region })}>
      {t("lexorder.missing_forum.apply", { region: t("lexorder.jurisdiction." + region) })}
    </Button>}
    {save.isError && <span role="alert" className="text-destructive">{t("lexorder.missing_forum.failed")}</span>}
  </div>;
}
