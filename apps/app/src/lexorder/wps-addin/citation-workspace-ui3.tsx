import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient, LegalworkWorkspaceInfo } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CiteCheckPanel } from "./panels/cite-check-panel";
import { ChoiceField } from "./panels/panel-shared";
import { isSnapshotCurrent, locateCitation, readDocumentSnapshot } from "./wps";

type Session = Awaited<ReturnType<LegalworkServerClient["listSessions"]>>["items"][number];
type Props = { client: LegalworkServerClient; workspace: LegalworkWorkspaceInfo };
const pageSize = 25;

export function CitationWorkspaceUi3(props: Props) {
  return <CitationWorkspaceScope key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspace.id])} {...props} />;
}

function CitationWorkspaceScope({ client, workspace }: Props) {
  const searchId = useId();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Session | null>(null);
  const sessions = useQuery({
    queryKey: ["lexorder-wps-sessions-ui3", client.baseUrl, client.credentialScope, workspace.id, search],
    // The server consumes every native cursor page when limit is omitted.
    // Its start parameter is an updated-time lower bound, not a page offset.
    queryFn: () => client.listSessions(workspace.id, { roots: true, search }),
    refetchOnWindowFocus: false,
  });
  const items = sessions.data?.items ?? [];
  const lastPage = Math.max(0, Math.ceil(items.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = items.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selectedInPage = selected !== null && visible.some(item => item.id === selected.id);
  const selectedInResults = selected !== null && items.some(item => item.id === selected.id);
  const selectedTitle = selected && (items.find(item => item.id === selected.id)?.title || selected.title || "未命名对话");
  const options = selected && !selectedInPage ? [selected, ...visible] : visible;

  function chooseSession(id: string) {
    const next = options.find(item => item.id === id);
    if (next) setSelected(next);
  }

  return <section className="grid min-w-0 gap-4">
    <p className="text-sm text-muted-foreground">核对结果保存在所选案件的对话中；在律迹中也可查看。</p>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault();
      setPage(0);
      const next = input.trim();
      if (next === search) void sessions.refetch();
      else setSearch(next);
    }}>
      <Label htmlFor={searchId}>按对话标题搜索</Label>
      <Input id={searchId} value={input} onChange={event => setInput(event.target.value)} placeholder="输入标题，留空读取全部对话" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" disabled={sessions.isFetching}>搜索对话</Button>
        <Button type="button" variant="ghost" disabled={!input && !search} onClick={() => {
          setInput(""); setSearch(""); setPage(0);
        }}>清除搜索</Button>
      </div>
    </form>
    {sessions.isPending && <p role="status">正在读取{search ? "匹配" : "全部"}对话…</p>}
    {sessions.isError && <p role="alert" className="text-sm text-destructive">
      {sessions.data ? "对话刷新失败，保留上次读取的列表和当前选择，请重试。" : "无法读取案件对话，请重新加载。"}
    </p>}
    {sessions.data && <p role="status" className="text-sm text-muted-foreground">
      {search ? `标题搜索「${search}」` : "全部根对话"}：已完整读取 {items.length} 条{sessions.isError ? "（上次结果）" : ""}。
      {items.length > 0 && ` 当前第 ${currentPage + 1} / ${lastPage + 1} 页，每页最多 ${pageSize} 条。`}
    </p>}
    {sessions.data && items.length === 0 && <p className="text-sm">
      {search ? "没有匹配的对话，可以更换关键词或清除搜索；当前选择仍保留。" : "该案件还没有对话。请在律迹中为该案件新建对话，然后点击「刷新对话」。"}
    </p>}
    {options.length > 0 && <ChoiceField label="保存核对结果的对话" value={selected?.id ?? null} placeholder="请选择对话"
      options={options.map(item => ({ value: item.id, label: `${item.title || "未命名对话"}${selected?.id === item.id && !selectedInPage ? "（当前已选）" : ""}` }))}
      onChange={chooseSession} />}
    {selected && <p className="text-sm text-muted-foreground">
      当前保存对话：{selectedTitle}。
      {sessions.data && !selectedInPage && (selectedInResults
        ? "此对话不在当前页，翻页不会更换保存对象。"
        : "此对话不在本次读取的结果中，搜索不会更换保存对象。")}
    </p>}
    {lastPage > 0 && <nav aria-label="对话列表分页" className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>上一页</Button>
      <Button type="button" variant="outline" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>下一页</Button>
    </nav>}
    <Button type="button" variant="outline" disabled={sessions.isFetching} onClick={() => void sessions.refetch()}>
      {sessions.isFetching ? "正在刷新对话…" : "刷新对话"}
    </Button>
    {selected && <CiteCheckPanel client={client} workspaceId={workspace.id} sessionId={selected.id}
      onReadSnapshot={readDocumentSnapshot} onIsSnapshotCurrent={isSnapshotCurrent} onLocateCitation={locateCitation} />}
  </section>;
}
