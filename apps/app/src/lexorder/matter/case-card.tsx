import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, RefreshCw } from "lucide-react";
import { z } from "zod";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { MarkdownBlock } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { CaseCardReadingRegion } from "./case-card-reading-region";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

const caseCardView = z.object({
  fileName: z.literal("案件.md"), mimeType: z.literal("text/markdown; charset=utf-8"),
  readOnly: z.literal(true), status: z.literal("draft"), content: z.string(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

type CaseCardProps = { client: LegalworkServerClient; workspaceId: string };

function downloadCard(card: z.infer<typeof caseCardView>): void {
  const url = URL.createObjectURL(new Blob([card.content], { type: card.mimeType }));
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = card.fileName;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function CaseCardContent({ client, workspaceId, onClose }: CaseCardProps & { onClose: () => void }) {
  const [downloadError, setDownloadError] = useState(false);
  const query = useQuery({
    queryKey: ["lexorder-case-card", client.baseUrl, client.credentialScope, workspaceId],
    queryFn: async ({ signal }) => caseCardView.parse(await client.lexorder(
      "/workspaces/" + encodeURIComponent(workspaceId) + "/case-card", { signal },
    )),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const card = !query.isError && !query.isFetching ? query.data : undefined;
  return <>
    <CaseCardReadingRegion busy={query.isFetching}>
      {query.isFetching || query.isPending ? <p role="status" className="text-[var(--lw-text-secondary)]">正在读取案件卡…</p>
        : query.isError ? <p role="alert" className="text-destructive">无法读取案件卡，请重试。</p>
        : card && <article aria-label="只读案件卡内容"><MarkdownBlock text={card.content} /></article>}
    </CaseCardReadingRegion>
    {downloadError && <p role="alert" className="text-sm text-destructive">下载失败，请重试。</p>}
    <p className="text-xs text-[var(--lw-text-secondary)]">下载文件是当前显示内容的快照。编辑下载副本不会回写案件。</p>
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={onClose}>关闭</Button>
      <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => {
        setDownloadError(false);
        void query.refetch();
      }}><RefreshCw aria-hidden />重新读取</Button>
      <Button type="button" disabled={!card} onClick={() => {
        if (!card) return;
        setDownloadError(false);
        try { downloadCard(card); } catch { setDownloadError(true); }
      }}><Download aria-hidden />下载案件.md</Button>
    </DialogFooter>
  </>;
}

export function CaseCardButton({ client, workspaceId }: CaseCardProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0" />}>
      <FileText aria-hidden />案件卡
    </DialogTrigger>
    <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>案件卡 · 只读</DialogTitle>
        <DialogDescription>根据当前案件信息与法域生成。修改资料请使用「案件信息」或案件标题旁的法域设置。</DialogDescription>
      </DialogHeader>
      {open && <CaseCardContent key={JSON.stringify([client.baseUrl, client.credentialScope, workspaceId])}
        client={client} workspaceId={workspaceId} onClose={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
