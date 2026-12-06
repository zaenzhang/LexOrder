import { ChevronDown } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { changeJurisdiction, jurisdictionOptions } from "./jurisdiction-select";
import { getLegalContext, putLegalContext } from "./legal-context-client";

export function LegalContextBadge({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-legal-context", client.baseUrl, workspaceId];
  const query = useQuery({ queryKey, queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal) });
  const update = useMutation({
    mutationFn: (forum: LegalJurisdiction | null) => putLegalContext(client, workspaceId, forum),
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: view => {
      queryClient.setQueryData(queryKey, view);
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: () => toast.error(t("lexorder.jurisdiction_save_error")),
  });
  const forum = query.data?.context.forum ?? null;
  const selected = forum ?? "unset";
  const label = query.isPending ? t("lexorder.jurisdiction_loading") :
    query.isError && !query.data ? t("lexorder.jurisdiction_load_error") : t("lexorder.jurisdiction." + selected);
  const review = query.data?.calculationsNeedingReview ?? [];
  const save = (next: LegalJurisdiction | null) => {
    if (!query.data || next !== forum) update.mutate(next);
  };
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0" disabled={update.isPending}>
      {label}<ChevronDown />
    </Button>} />
    <DropdownMenuContent align="start">
      <DropdownMenuRadioGroup value={selected} onValueChange={value => changeJurisdiction(value, save)}>
        {jurisdictionOptions().map(option => <DropdownMenuRadioItem key={option.value} value={option.value}>
          {option.label}
        </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
      {review.length > 0 && <>
        <DropdownMenuSeparator />
        <DropdownMenuLabel title={review.map(item => item.title).join("\n")}>{t("lexorder.calculation_review", { count: review.length })}</DropdownMenuLabel>
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
