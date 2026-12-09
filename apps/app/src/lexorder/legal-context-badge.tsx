import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import type { LegalContext, LegalContextView } from "@legalwork/types/lexorder-legal-context";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { DeadlineJurisdictionReview } from "./deadlines/deadline-candidates-panel";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";
import { getLegalContext } from "./legal-context-client";
import { MissingForumNotice } from "./missing-forum-notice";
import { PracticeRegionNotice } from "./practice-region-notice";
import { MultiJurisdictionEditor } from "./multi-jurisdiction-editor";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };

function legalContextSummary(context: LegalContext): string {
  const forum = context.forum ? jurisdictionLabel(context.forum) : "未设置";
  const governing = context.governingLaw.length ? context.governingLaw.map(jurisdictionLabel).join("、") : "未设置";
  return `法院地：${forum} · 准据法：${governing}`;
}

function ScopedLegalContextBadge({ client, workspaceId }: CaseProps) {
  const [editing, setEditing] = useState<LegalContext | null>(null);
  const queryClient = useQueryClient();
  const queryKey = deadlineLegalContextKey(client, workspaceId);
  const query = useQuery({ queryKey, queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal) });
  const context = query.data?.context;
  const label = context ? legalContextSummary(context) : query.isPending ? "正在加载案件法域…" : "案件法域加载失败";

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="sm" className="min-w-0 max-w-full" title={label} aria-label={label}>
        <span className="truncate">{label}</span><ChevronDown aria-hidden />
      </Button>} />
      <DropdownMenuContent align="start" className="max-w-[calc(100vw-2rem)] sm:min-w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>案件法域</DropdownMenuLabel>
          {context && <dl className="space-y-2 break-words px-3 pb-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">法院地</dt><dd>{context.forum ? jurisdictionLabel(context.forum) : "未设置"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">准据法</dt><dd>{context.governingLaw.length ? context.governingLaw.map(jurisdictionLabel).join("、") : "未设置"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">比较法</dt><dd>{context.comparative.length ? context.comparative.map(jurisdictionLabel).join("、") : "未设置"}</dd></div>
            {context.asOf && <div><dt className="text-xs text-muted-foreground">资料核对日期</dt><dd><time dateTime={context.asOf}>{context.asOf}</time></dd></div>}
          </dl>}
          {query.isError && <p role="alert" className="px-3 pb-2 text-xs text-destructive">{context ? "刷新失败，当前显示上次读取的法域。" : "无法读取案件法域，请重试。"}</p>}
          <DropdownMenuItem disabled={!context} onClick={() => {
            if (context) setEditing(structuredClone(context));
          }}>编辑案件法域</DropdownMenuItem>
          <DropdownMenuItem disabled={query.isFetching} onClick={() => { void query.refetch(); }}>
            {query.isFetching ? "正在刷新…" : "刷新法域"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DeadlineJurisdictionReview client={client} workspaceId={workspaceId} view={query.data} />
      </DropdownMenuContent>
    </DropdownMenu>
    <MissingForumNotice client={client} workspaceId={workspaceId} />
    <PracticeRegionNotice client={client} workspaceId={workspaceId} />
    <Dialog open={editing !== null} onOpenChange={open => { if (!open) setEditing(null); }}>
      <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>案件法域</DialogTitle>
          <DialogDescription>分别设置法院地、准据法和比较法。保存后可在案件标题旁查看。</DialogDescription>
        </DialogHeader>
        {editing && <MultiJurisdictionEditor initial={editing} client={client} workspaceId={workspaceId}
          onCancel={() => setEditing(null)} onSaved={view => {
            void queryClient.cancelQueries({ queryKey }).then(() => {
              queryClient.setQueryData<LegalContextView>(queryKey, current => {
                const currentChange = current?.context.history.at(-1)?.at;
                const savedChange = view.context.history.at(-1)?.at;
                return currentChange && savedChange && Date.parse(currentChange) > Date.parse(savedChange)
                  ? current : view;
              });
              void queryClient.invalidateQueries({ queryKey });
            });
            // An earlier save may finish after a newly opened editor has started.
            setEditing(current => current === editing ? null : current);
            toast.success("案件法域已保存。");
          }} />}
      </DialogContent>
    </Dialog>
  </>;
}

export function LegalContextBadge(props: CaseProps) {
  return <ScopedLegalContextBadge key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} />;
}

