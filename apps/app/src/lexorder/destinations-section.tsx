import { t } from "@/i18n";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DestinationSandboxSettings, DestinationState } from "@legalwork/types/lexorder-destinations";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import {
  destinationsQuery, isDestinationServiceLocal, openDestinationFolder,
  type DestinationFolderHost, type DestinationSelection, type DestinationsClient,
} from "./destinations-client";

const stateLabels: Record<DestinationState, string> = {
  configured: "已配置", disabled: "已停用", "not-configured": "未配置", unknown: "待核",
};
const networkLabels = { allow: "允许联网", block: "阻止联网", approve: "按原有设置请求网络授权" };

function sandboxDescription(value: DestinationSandboxSettings | null) {
  return value ? (value.enabled ? "沙箱开启" : "沙箱关闭") + " · " + networkLabels[value.networkMode] : "读取失败";
}

export type DestinationsSectionProps = DestinationSelection & {
  client: DestinationsClient;
  folderHost?: DestinationFolderHost;
};

export function DestinationsSection({ client, folderHost, workspaceId, model, modelVariant }: DestinationsSectionProps) {
  const query = useQuery(destinationsQuery(client, { workspaceId, model, modelVariant }));
  const local = useQuery({
    queryKey: ["lexorder-destination-local-service", client.baseUrl],
    queryFn: async () => folderHost ? isDestinationServiceLocal(client.baseUrl, await folderHost.info()) : false,
    enabled: Boolean(folderHost),
    staleTime: 0,
  });
  const [opening, setOpening] = useState<string | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);
  const view = query.isError ? undefined : query.data;
  const canOpenFolders = Boolean(folderHost) && !local.isError && local.data === true;
  const openFolder = async (id: string, path: string) => {
    if (!folderHost) return;
    setOpening(id);
    setFolderError(null);
    try { await openDestinationFolder(folderHost, client, path); }
    catch (error) { setFolderError(error instanceof Error ? error.message : "无法打开所在文件夹。"); }
    finally { setOpening(null); }
  };

  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.destinations.title")}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">查看当前配置会把哪些内容发往哪里，以及本地数据的保存位置。</p>
        <Button type="button" size="sm" variant="outline" disabled={query.isFetching || local.isFetching} onClick={() => {
          void query.refetch();
          if (folderHost) void local.refetch();
        }}>
          {query.isFetching || local.isFetching ? "正在刷新…" : "刷新"}
        </Button>
      </div>
      {query.isPending && <p role="status">正在读取数据去向…</p>}
      {query.isError && <p role="alert" className="wrap-anywhere text-sm text-destructive">数据去向读取失败，请刷新。发送与录音仍沿用当前设置。</p>}
      {view && <>
        {view.destinations.length === 0 && <p role="status" className="text-sm text-muted-foreground">当前没有可显示的外发通道。</p>}
        <div role="region" aria-label="数据去向通道表" tabIndex={0} className="min-w-0 overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">
        <Table containerClassName="overflow-visible">
          <TableHeader><TableRow>
            <TableHead scope="col">通道</TableHead><TableHead scope="col">目的地</TableHead><TableHead scope="col">地域</TableHead>
            <TableHead scope="col">发送内容</TableHead><TableHead scope="col">配置状态</TableHead>
          </TableRow></TableHeader>
          <TableBody>{view.destinations.map(item => <TableRow key={item.id}>
            <TableCell className="min-w-32 whitespace-normal align-top">
              <p>{item.channelLabel}</p><p className="text-xs text-muted-foreground">{item.label}</p>
              {view.currentModel?.id === item.id && <p className="text-xs">当前对话模型</p>}
            </TableCell>
            <TableCell className="min-w-40 whitespace-normal align-top">
              <p className="break-all">{item.domain ?? (item.locality === "local" ? "本机" : "待核")}</p>
              <p className="text-xs text-muted-foreground">{item.locality === "local" ? "服务设备本机" : item.locality === "remote" ? "远程" : "位置未确定"}</p>
            </TableCell>
            <TableCell className="min-w-28 whitespace-normal align-top">
              {item.locality === "local" ? "运行服务的设备" : item.region ?? "待核"}
              {item.regionBasis && <p className="mt-1 break-all text-xs text-muted-foreground">{item.regionBasis}</p>}
            </TableCell>
            <TableCell className="min-w-52 whitespace-normal align-top">
              <p>{item.dataTypes.join("；")}</p>
              {item.note && <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>}
            </TableCell>
            <TableCell className="whitespace-normal align-top">{stateLabels[item.state]}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
        </div>
        <div className="space-y-1 text-xs text-muted-foreground">
          {view.notices.map(notice => <p key={notice}>{notice}</p>)}
          <p>读取时间：{new Date(view.generatedAt).toLocaleString("zh-CN")}。</p>
        </div>
      </>}
    </LayoutSectionItem>
    {view && <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <h4 className="text-sm font-medium">沙箱当前设置</h4>
      <p className="text-sm">当前值：{sandboxDescription(view.sandbox.current)}</p>
      <p className="text-sm text-muted-foreground">发行默认值：{sandboxDescription(view.sandbox.releaseDefault)}</p>
      <p className="text-xs text-muted-foreground">{view.sandbox.note}</p>
    </LayoutSectionItem>}
    {view && <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <h4 className="text-sm font-medium">保存位置与删除办法</h4>
      {!canOpenFolders && <p role={local.isError ? "alert" : "status"} className="text-xs text-muted-foreground">
        {!folderHost ? "请在桌面应用中打开本机文件夹；网页端保留路径供查看。"
          : local.isPending ? "正在确认当前服务是否属于本机桌面…"
          : local.isError ? "本机服务信息读取失败，请点击上方“刷新”重试；保存路径仍可查看。"
          : "尚未确认当前服务属于本机桌面。远程目录需要在运行服务的设备上打开。"}
      </p>}
      {folderError && <p role="alert" className="wrap-anywhere text-sm text-destructive">{folderError}</p>}
      {view.storage.length === 0 && <p role="status" className="text-sm text-muted-foreground">当前没有可显示的保存位置。</p>}
      <div className="divide-y divide-border">{view.storage.map(item => <div key={item.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-sm font-medium">{item.label}</h5>
          <Button type="button" size="sm" variant="outline" aria-label={`${item.label}：打开所在文件夹`} disabled={!canOpenFolders || !item.openPath || opening !== null}
            onClick={() => { if (item.openPath) void openFolder(item.id, item.openPath); }}>
            {opening === item.id ? "正在打开…" : "打开所在文件夹"}
          </Button>
        </div>
        <p className="break-all text-sm">{item.path ?? "尚无可显示的目录；请先选择案件或在对应设备查看。"}</p>
        <p className="text-xs text-muted-foreground">{item.contents}</p>
        <p className="text-xs">删除：{item.deletion}</p>
        {item.note && <p className="text-xs text-muted-foreground">{item.note}</p>}
      </div>)}</div>
    </LayoutSectionItem>}
  </LayoutSection>;
}
