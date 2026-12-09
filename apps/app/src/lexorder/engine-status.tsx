import { t } from "@/i18n";
import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { lexorderSettingsCopy } from "./settings-copy";
import type { LexorderEnginePhase } from "@legalwork/types/lexorder-engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  LayoutSection, LayoutSectionHeader, LayoutSectionItem, LayoutSectionItemDescription,
  LayoutSectionItemHeader, LayoutSectionItemHeaderActions, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import {
  engineStatusQueryKey, engineStatusQueryPrefix, getEngineStatus, rebuildEngineCase, saveEngineSettings,
} from "./engine-client";
import { isUnprocessable, MissingForumNotice } from "./missing-forum-notice";

const phaseLabels: Record<LexorderEnginePhase, string> = {
  "not-installed": "未安装",
  installed: "已安装",
  "needs-configuration": "待配置",
  connected: "已连接",
  "query-succeeded": "实际查询成功",
};

/** The workspace is not a matter (for example the Assistant workspace): there is no engine status to read. */
function isNotCase(error: unknown): boolean {
  return error instanceof LegalworkServerError && error.code === "lexorder_engine_case";
}

function displayTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString("zh-CN") : value;
}

/** Mount beside PacksSection's existing package rows; it uses the same server client. */
export function EngineStatusSection({ client, workspaceId, controls = false }: {
  client: LegalworkServerClient; workspaceId: string; controls?: boolean;
}) {
  const switchId = useId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: engineStatusQueryKey(client, workspaceId),
    queryFn: ({ signal }) => getEngineStatus(client, workspaceId, signal),
    refetchInterval: query => isNotCase(query.state.error) ? false : 5_000,
    retry: (count, error) => !isNotCase(error) && count < 3,
  });
  // Keep the last known switch available, but explicitly label stale observations.
  const status = query.data;
  const observedAt = status?.observedAt ?? (query.dataUpdatedAt ? new Date(query.dataUpdatedAt).toISOString() : undefined);
  const save = useMutation({
    mutationFn: (enabled: boolean) => saveEngineSettings(client, enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: engineStatusQueryPrefix(client) }),
  });
  const rebuild = useMutation({
    mutationFn: () => rebuildEngineCase(client, workspaceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: engineStatusQueryKey(client, workspaceId) }),
  });

  if (isNotCase(query.error)) return <p className="text-sm text-muted-foreground">{lexorderSettingsCopy().chooseCase}</p>;

  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.engine.title")}</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      {controls && <LayoutSectionItemHeader>
        <LayoutSectionItemTitle><label htmlFor={switchId}>{t("lexorder.engine.enabled")}</label></LayoutSectionItemTitle>
        <LayoutSectionItemDescription>默认开启。使用引擎工具时，每个案件单独连接。</LayoutSectionItemDescription>
        <LayoutSectionItemHeaderActions>
          <Switch id={switchId} aria-label={t("lexorder.engine.enabled")} checked={status?.enabled ?? true}
            disabled={!status || save.isPending}
            onCheckedChange={enabled => save.mutate(enabled)} />
        </LayoutSectionItemHeaderActions>
      </LayoutSectionItemHeader>}
      {!controls && <p className="text-sm text-muted-foreground">使用引擎工具时按案连接。安装、配置和连接状态以本次读取为准；手动停用在高级设置中。</p>}
      {query.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取引擎状态…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">{observedAt
        ? t("lexorder.engine.status_stale", { time: displayTime(observedAt) })
        : t("lexorder.engine.status_unavailable")}</p>}
      {controls && query.isError && !status?.enabled && <Button type="button" variant="outline" disabled={save.isPending}
        onClick={() => save.mutate(false)}>{t("lexorder.engine.disable")}</Button>}
      {save.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在保存引擎开关…</p>}
      {save.isSuccess && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">引擎开关已保存。</p>}
      {save.isError && <p role="alert" className="text-sm text-destructive">保存引擎开关失败，请重试。</p>}
      {rebuild.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在重建引擎案卷…</p>}
      {rebuild.isSuccess && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">引擎案卷已重建。</p>}
      {rebuild.isError && <p role="alert" className="text-sm text-destructive">重建引擎案卷未完成，请刷新状态后重试。</p>}
      {isUnprocessable(rebuild.error) && <MissingForumNotice client={client} workspaceId={workspaceId} onFilled={() => rebuild.reset()} />}
      {status && <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]" aria-live="polite">
        {observedAt && <p className="text-xs text-[var(--lw-text-secondary)]">{t("lexorder.engine.observed_at", { time: displayTime(observedAt) })}</p>}
        {status.busy && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{t("lexorder.engine.busy")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{phaseLabels[status.phase]}</Badge>
          {!status.enabled && <Badge variant="outline">已关闭</Badge>}
        </div>
        <p className="text-sm text-[var(--lw-text-secondary)]">{status.message}</p>
        {status.installation && <>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-[var(--lw-text-secondary)]">安装</dt><dd>已安装</dd>
            <dt className="text-[var(--lw-text-secondary)]">配置</dt><dd>{status.configured ? "已配置" : "待配置"}</dd>
            <dt className="text-[var(--lw-text-secondary)]">连接</dt><dd>{status.connected ? "已连接" : "未连接"}</dd>
            <dt className="text-[var(--lw-text-secondary)]">查询</dt><dd>{status.querySucceeded ? "实际查询成功" : "尚未完成实际查询"}</dd>
            <dt className="text-[var(--lw-text-secondary)]">版本（包 / 引擎返回）</dt><dd className="break-all">{status.installation.version ?? "未提供"}</dd>
            <dt className="text-[var(--lw-text-secondary)]">SHA-256</dt><dd className="break-all font-mono text-xs">{status.installation.sha256 ?? "未提供"}</dd>
          </dl>
          {status.lastQueryAt && <p className="text-xs text-[var(--lw-text-secondary)]">本次连接最近查询：{displayTime(status.lastQueryAt)}</p>}
          <p className="text-xs text-[var(--lw-text-secondary)]">连接前显示包版本，连接后显示引擎返回的版本。SHA-256 用于查看当前程序信息。</p>
        </>}
        {!query.isError && !status.busy && status.bindingState === "missing-local-case" && status.installation && status.enabled && <div className="space-y-2">
          <p className="text-sm text-[var(--lw-text-secondary)]">将在本机新建引擎案卷，案件原材料保留。</p>
          <Button type="button" variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal" disabled={save.isPending || rebuild.isPending}
            onClick={() => rebuild.mutate()}>{rebuild.isPending ? t("lexorder.engine.rebuilding") : t("lexorder.engine.rebuild")}</Button>
        </div>}
      </div>}
      <div><Button type="button" size="sm" variant="outline" disabled={query.isFetching}
        onClick={() => void query.refetch()}>{query.isFetching ? t("lexorder.engine.refreshing") : t("lexorder.engine.refresh")}</Button></div>
    </LayoutSectionItem>
  </LayoutSection>;
}
