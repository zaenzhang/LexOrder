# LW-P6 集成

交付状态为 `draft`。P6 的代码、中文指南和技能均为新增文件。以下代码块用于接线，按仓库原有鉴权、案件目录和原生日历运行。服务器路由统一前缀 `/lexorder`。桌面使用已有 `client.lexorder()`，它会自动加前缀。

## 包出口与案件信息

在 `packages/types/package.json` 的 `exports` 中，紧接现有 `./lexorder-matter` 增加：

```json
"./lexorder-service": "./src/lexorder-service.ts",
"./lexorder-matter-ledger": "./src/lexorder-matter-ledger.ts",
```

先应用 [LW-P2 集成说明](./INTEGRATION-P2.md) 的 `./lexorder-dates` 包出口。P6 使用 `createCnDeadlineService(await calendarStore(config))`，其绑定函数接收 `calculateCnDeadline({ workspaceId, ruleId, triggerDate, options? })`。规则 `civil-judgment-appeal-15d`、`civil-defense-15d` 来自已合入 `main` 的 LW-P2 规则表。结果有效且假期日历覆盖时调用 `createDateCandidate`，保存短信原文摘要作为 `sourceId`。登记复用 LW-P2 的 `registerDateCandidate`，按案件、规则和触发日共用原生日历条目。短信保留来源、待核对项和补充通知，即使缺少起算事实也有草稿记录。[最高人民法院知识产权法庭公开的《中华人民共和国民事诉讼法》](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)

在 `packages/types/src/lexorder-matter.ts` 顶部添加导入。在 `MatterFactsFieldsSchema` 的字段对象末尾加展开项，使阶段 1 的读取、写入及 PATCH 校验同样识别新字段。新增收案日期 `receivedDate`、阶段 `stage`、承办人 `assignee`、内部编号 `internalNumber`、归档号 `archiveNumber`。`ledgerImport` 供导入记录来源和待核对原文，所有新增字段均可缺省。原有格式无需迁移。

```ts
import { MatterLedgerFieldsSchema } from "./lexorder-matter-ledger.js";
```

```ts
  ...MatterLedgerFieldsSchema.omit({ ledgerImport: true }).shape,
```

在 `MatterFactsSchema` 的 `.extend()` 中同时保存 `ledgerImport`，普通案件信息 PATCH 只接收五个业务字段。

```ts
export const MatterFactsSchema = MatterFactsFieldsSchema.extend({
  version: z.literal(1),
  ledgerImport: MatterLedgerFieldsSchema.shape.ledgerImport,
});
```

在 `apps/app/src/lexorder/matter/matter-facts-form.tsx`，替换 `FactField` 和 `factFields` 的声明。复用现有表单的逐项变更 PATCH 并保持导入来源字段。日期空值按共享 schema 处理。

```ts
type FactField = Exclude<keyof MatterFacts, "version" | "parties" | "ledgerImport">;
const factFields: FactField[] = [
  "caseNumber", "court", "cause", "instance", "judge", "lawyer",
  "receivedDate", "stage", "assignee", "internalNumber", "archiveNumber",
];
```

在 `<Input value={values[field]} …>` 处用以下输入，其他控件沿用原样。

```tsx
<Input type={field === "receivedDate" ? "date" : "text"}
  value={values[field] ?? ""} maxLength={500} disabled={submit.isPending}
  onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />
```

## HTTP 路由与设置

在 `apps/server/src/routes/lexorder.ts` 添加导入。`addRoute`、`z`、`ApiError` 等沿用该文件已有导入。

```ts
import { ExpressTrackingInputSchema, ServiceRecordInputSchema, ServiceRecordPatchSchema } from "@legalwork/types/lexorder-service";
import { announceSyncChange } from "../app-sync-events.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { trackExpress, type TrackExpressOptions } from "../lexorder/express/track.js";
import { readJson, writeJson } from "../lexorder/json-store.js";
import { exportMatterLedgerXlsx } from "../lexorder/ledger/export-xlsx.js";
import { importMatterLedger, MatterLedgerImportInputSchema, matterLedgerImportMaxBytes } from "../lexorder/ledger/import.js";
import { listMatterLedger } from "../lexorder/ledger/matters.js";
import { listServiceRecords, updateServiceRecord, updateServiceTracking, upsertServiceRecord } from "../lexorder/service-records/store.js";
import { lexorderSettingsPath } from "../lexorder/settings-path.js";
import { createCourtSmsMatterMatcher } from "../lexorder/sms/match.js";
import { parseCourtSms } from "../lexorder/sms/parser.js";
import { assignCourtSms, ingestCourtSms, listUnassignedCourtSms, readCourtSmsInbox, registerCourtSmsCandidate } from "../lexorder/sms/suggestions.js";
import { readLexorderToday, readMatterFeed } from "../lexorder/watch/feed.js";
```

在 `RouteOptions` 加入两个回调。`resolveWorkspace` 处理服务器现有的目录、鉴权与案件根路径限制，调用者提供范围过滤。

```ts
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
  onWorkspacesChanged: () => void;
```

在 `registerLexorderRoutes` 定义之前增加设置和新路由函数。保存凭据沿用服务器私有 JSON，读取接口只返回配置状态。设置页未设置值时使用服务器环境变量。快递查询接收临时手机号，保存查询快照时只保留记录已有字段与物流结果。

```ts
const p6SettingValues = z.strictObject({
  kdniaoBusinessId: z.string().trim().max(512).optional(),
  kdniaoApiKey: z.string().trim().max(512).optional(),
  kuaidi100Customer: z.string().trim().max(512).optional(),
  kuaidi100Key: z.string().trim().max(512).optional(),
  yuandianApiKey: z.string().trim().max(512).optional(),
});
const p6SettingsPath = (config: ServerConfig) => lexorderSettingsPath(config, "matter-watch-settings.json");

export async function readP6Settings(config: ServerConfig) {
  return p6SettingValues.parse(await readJson(p6SettingsPath(config)) ?? {});
}

export async function p6ExpressOptions(config: ServerConfig): Promise<Pick<TrackExpressOptions, "kdniao" | "kuaidi100">> {
  const saved = await readP6Settings(config);
  const requestType = process.env.KDNIAO_TRACK_REQUEST_TYPE?.trim();
  return {
    kdniao: saved.kdniaoBusinessId && saved.kdniaoApiKey
      ? { businessId: saved.kdniaoBusinessId, apiKey: saved.kdniaoApiKey,
          requestType: requestType === "1002" || requestType === "8001" ? requestType : "8002",
          jdCustomerCode: process.env.KDNIAO_JD_CUSTOMER_CODE?.trim() }
      : undefined,
    kuaidi100: saved.kuaidi100Customer && saved.kuaidi100Key
      ? { customer: saved.kuaidi100Customer, key: saved.kuaidi100Key }
      : undefined,
  };
}

function p6Account(ctx: RequestContext) {
  if (ctx.actor?.type === "host") return "desktop-host";
  const credential = ctx.actor?.tokenHash;
  if (!credential) throw new ApiError(403, "lexorder_sms_account", "无法确定短信收件箱所属的服务器凭据。");
  return credential;
}

function registerP6Routes(options: RouteOptions) {
  const { config, routes } = options;
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T, limit = 512 * 1024) => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, limit));
    if (!parsed.success) throw new ApiError(400, "lexorder_p6_input", parsed.error.issues[0]?.message ?? "请核对输入。", { issues: parsed.error.issues });
    return parsed.data;
  };
  const register = (method: "GET" | "POST" | "PUT", suffix: string, scope: TokenScope,
    action: (ctx: RequestContext) => Promise<unknown>, flags: { readOnly?: boolean; host?: boolean } = {}) => {
    addRoute(routes, method, "/lexorder" + suffix, flags.host ? "host-token" : "client", async ctx => {
      options.requireClientScope(ctx, scope);
      if (flags.host && (ctx.agentAccess || ctx.actor?.type !== "host")) throw new ApiError(403, "lexorder_host_settings", "请在本机设置中操作。");
      if (method !== "GET" && !flags.readOnly) options.ensureWritable(config);
      const response = options.jsonResponse(await action(ctx));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  const caseList = (ctx: RequestContext) => options.listP6Workspaces(ctx);
  const caseRoute = async (ctx: RequestContext) => {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id)
      throw new ApiError(403, "lexorder_p6_session", "请在当前案件会话中使用工具。");
    const workspace = (await caseList(ctx)).find(item => item.id === ctx.params.id);
    if (!workspace) throw new ApiError(404, "lexorder_p6_case", "找不到可访问的案件。");
    return workspace;
  };
  const smsText = z.string().max(64_000).refine(value => Boolean(value.trim()), "请粘贴法院短信。");
  const workspaceId = z.string().trim().min(1).max(255);
  const sourceId = z.string().regex(/^[0-9a-f]{64}$/);
  const caseById = (workspaces: WorkspaceInfo[], id: string) => {
    const workspace = workspaces.find(item => item.id === id);
    if (!workspace) throw new ApiError(404, "lexorder_p6_case", "找不到可访问的案件。");
    return workspace;
  };
  const p6Changed = () => announceSyncChange(config, "projects");

  register("GET", "/sms/inbox", "viewer", async ctx => {
    const workspaces = await caseList(ctx);
    const id = ctx.url.searchParams.get("workspaceId") ?? undefined;
    if (id) caseById(workspaces, id);
    return readCourtSmsInbox(config, workspaces, p6Account(ctx), id);
  });
  register("POST", "/sms/parse", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ text: smsText, workspaceId: workspaceId.optional() }));
    const workspaces = await caseList(ctx);
    if (input.workspaceId) caseById(workspaces, input.workspaceId);
    const result = await ingestCourtSms(config, workspaces, { ...input, account: p6Account(ctx) });
    p6Changed();
    return result;
  });
  register("POST", "/sms/assign", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ sourceId, workspaceId }));
    const workspaces = await caseList(ctx);
    const result = await assignCourtSms(config, workspaces, caseById(workspaces, input.workspaceId), input.sourceId, p6Account(ctx));
    p6Changed();
    return result;
  });
  register("POST", "/sms/register", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ workspaceId, candidateId: z.uuid() }));
    return registerCourtSmsCandidate(config, caseById(await caseList(ctx), input.workspaceId), input.candidateId);
  });
  register("POST", "/workspaces/:id/sms/parse", "viewer", async ctx => {
    const workspace = await caseRoute(ctx);
    const { text } = await body(ctx, z.strictObject({ text: smsText }));
    const match = await createCourtSmsMatterMatcher([workspace]);
    const messages = parseCourtSms(text).map(sms => ({ sms, match: match(sms, workspace.id) }));
    return { messages };
  }, { readOnly: true });

  register("GET", "/workspaces/:id/service-records", "viewer", async ctx => ({ records: await listServiceRecords((await caseRoute(ctx)).path) }));
  register("POST", "/workspaces/:id/service-records", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = await upsertServiceRecord(workspace.path, await body(ctx, ServiceRecordInputSchema));
    p6Changed();
    return { record };
  });
  register("PUT", "/workspaces/:id/service-records/:recordId", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = await updateServiceRecord(workspace.path, ctx.params.recordId, await body(ctx, ServiceRecordPatchSchema));
    p6Changed();
    return { record };
  });
  register("POST", "/workspaces/:id/service-records/:recordId/track", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = (await listServiceRecords(workspace.path)).find(item => item.id === ctx.params.recordId);
    if (!record || record.method !== "postal" || !record.trackingNumber)
      throw new ApiError(404, "lexorder_service_tracking", "请先登记邮寄送达记录和运单号。");
    const { phoneNumber } = await body(ctx, ExpressTrackingInputSchema.pick({ phoneNumber: true }));
    const request = { trackingNumber: record.trackingNumber, companyCode: record.companyCode, phoneLastFour: record.phoneLastFour, phoneNumber };
    const result = await trackExpress(request, { ...await p6ExpressOptions(config), signal: ctx.request.signal });
    if (result.status === "ok" && (await updateServiceTracking(workspace.path, record.id, result, request))?.changed) p6Changed();
    return result;
  });
  const expressLookup = async (ctx: RequestContext) => trackExpress(await body(ctx, ExpressTrackingInputSchema), {
    ...await p6ExpressOptions(config), signal: ctx.request.signal,
  });
  register("POST", "/express/track", "collaborator", expressLookup, { readOnly: true });
  register("POST", "/workspaces/:id/express/track", "collaborator", async ctx => {
    await caseRoute(ctx);
    return expressLookup(ctx);
  }, { readOnly: true });

  const filters = (ctx: RequestContext) => {
    const get = (key: string) => ctx.url.searchParams.get(key)?.slice(0, 500);
    return { stage: get("stage"), assignee: get("assignee"), query: get("query") };
  };
  const ledger = async (ctx: RequestContext, workspaces = caseList(ctx)) => listMatterLedger(config, await workspaces, filters(ctx));
  register("GET", "/ledger", "viewer", ctx => ledger(ctx));
  register("GET", "/ledger/export", "viewer", async ctx => exportMatterLedgerXlsx((await ledger(ctx)).rows));
  register("POST", "/ledger/import", "owner", async ctx => {
    const input = await body(ctx, MatterLedgerImportInputSchema, 4 * Math.ceil(matterLedgerImportMaxBytes / 3) + 4096);
    const result = await importMatterLedger(config, () => caseList(ctx), input, options.onWorkspacesChanged);
    p6Changed();
    return result;
  });
  register("GET", "/workspaces/:id/ledger", "viewer", async ctx => ledger(ctx, Promise.resolve([await caseRoute(ctx)])));
  register("GET", "/workspaces/:id/watch/feed", "viewer", async ctx => readMatterFeed(config, await caseRoute(ctx)));
  register("GET", "/watch/today", "viewer", async ctx => readLexorderToday(config, await caseList(ctx), Date.now(), {
    unassignedSms: ctx.agentAccess ? [] : await listUnassignedCourtSms(config, p6Account(ctx)),
    includeInboxTasks: !ctx.agentAccess,
  }));

  const settingsView = async () => {
    const saved = await readP6Settings(config);
    return {
      kdniao: Boolean(saved.kdniaoBusinessId && saved.kdniaoApiKey || process.env.KDNIAO_EBUSINESS_ID && process.env.KDNIAO_API_KEY),
      kuaidi100: Boolean(saved.kuaidi100Customer && saved.kuaidi100Key || process.env.KUAIDI100_CUSTOMER && process.env.KUAIDI100_KEY),
      yuandian: Boolean(saved.yuandianApiKey || process.env.YUANDIAN_API_KEY),
    };
  };
  register("GET", "/watch/settings", "owner", settingsView, { host: true });
  register("PUT", "/watch/settings", "owner", async ctx => {
    const patch = await body(ctx, p6SettingValues);
    await withFileWriteLock(p6SettingsPath(config), async () => {
      await writeJson(p6SettingsPath(config), { ...await readP6Settings(config), ...patch });
    });
    return settingsView();
  }, { host: true });
}
```

在 `registerLexorderRoutes(options)` 函数末尾调用：

```ts
  registerP6Routes(options);
```

在 `apps/server/src/server.ts` 的 Lexorder 路由导入处替换为以下语句，并添加定时任务导入：

```ts
import { p6ExpressOptions, readP6Settings, registerLexorderRoutes } from "./routes/lexorder.js";
import { createLexorderDailyCheck } from "./lexorder/watch/daily-check.js";
```

在 `resolveWorkspace` 附近增加案件集合函数。按服务器已有的可见项目检查，排除助手、共享知识库和计时项目。目录暂时脱机的工作区下次读取时重试。

```ts
async function p6MatterWorkspaces(config: ServerConfig, wikiStore: WikiStore, actor?: Actor) {
  const [visible, wikiList] = await Promise.all([visibleTimekeepingProjects(config, actor), wikiStore.list({ registrationsOnly: true })]);
  const wikiIds = new Set(wikiList.map(wiki => wiki.workspaceId));
  const candidates = visible.filter(workspace => !wikiIds.has(workspace.id) && workspace.preset !== "wiki" && workspace.preset !== "main-assistant"
    && !isTimekeepingProject(workspace) && (!config.projectsDirectory || Boolean(workspace.contentPath)));
  const checked = await Promise.allSettled(candidates.map(workspace => resolveWorkspace(config, workspace.id)));
  return checked.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
}
```

在 `createRoutes` 中替换现有 `registerLexorderRoutes` 调用：

```ts
  registerLexorderRoutes({
    routes, config, jsonResponse, readJsonBodyLimited, ensureWritable, requireClientScope, resolveWorkspace, onWorkspacesChanged,
    listP6Workspaces: async ctx => {
      const visible = await p6MatterWorkspaces(config, wikiStore, ctx.actor);
      return ctx.agentAccess ? visible.filter(workspace => workspace.id === ctx.agentAccess?.workspace?.id) : visible;
    },
  });
```

## 每日定时任务

在 `server.ts` 的 `scheduledRunner` 初始化之后创建每日检查回调：

```ts
  const checkLexorder = createLexorderDailyCheck(config, {
    listWorkspaces: () => p6MatterWorkspaces(config, wikiStore, { type: "host", scope: "owner" }),
    yuandianApiKey: async () => (await readP6Settings(config)).yuandianApiKey || process.env.YUANDIAN_API_KEY,
    expressOptions: () => p6ExpressOptions(config),
  });
```

在原来的 `backgroundStops.push(scheduledRunner.start(…))` 处合并分钟回调，保留原生工作日任务和相同的停止信号：

```ts
    if (!config.readOnly) backgroundStops.push(scheduledRunner.start(async signal => {
      await Promise.allSettled([
        checkScheduledWorkday(config, { signal, startChat: assistantRuntime.startTimeReview }),
        checkLexorder(signal),
      ]);
    }));
```

每天北京时间 09:00 后首次在线检查。期限临近提示记录进案件动态，原生日历继续负责日历提醒。快递鸟定时通道需在途监控即时查询权限，快递 100 实时查询供律师点击时使用。元典启用后会向开放平台传案件案号或当事人名称，按账号的 API 用量计费。[快递鸟在途监控](https://www.kdniao.com/api-monitor) [快递 100 实时查询](https://api.kuaidi100.com/document/shishichaxunchanpinjieshao) [元典类案检索](https://open.chineselaw.com/api-docs/rh_ptal_search.html)

## OpenCode 工具与技能

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 顶部添加：

```ts
import { ExpressTrackingInputSchema, ServiceRecordInputSchema } from "@legalwork/types/lexorder-service";
```

在已有 `ctx.tool.transform(editor => { … })` 内添加以下四个工具。短信工具只做预览，律师动作通过界面登记。台账工具返回当前案件行，所有案件的查询由桌面台账提供。

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_sms_parse",
        description: "Preview extraction of pasted court SMS in the current case. Items with needsAssistant require human review. This tool does not register reminders.",
        schema: z.strictObject({ text: z.string().min(1).max(64_000) }),
        permission: "domain",
        execute: (input, context) => toolResult(async () => request("POST", await casePath(context) + "/sms/parse", input, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_service_record",
        description: "Read or record service of a document in the current case. Save only dates or details the user provided.",
        schema: z.strictObject({ record: ServiceRecordInputSchema.optional() }),
        permission: "domain",
        execute: ({ record }, context) => toolResult(async () =>
          request(record ? "POST" : "GET", await casePath(context) + "/service-records", record, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_express_track",
        description: "Request shipment tracking for a user-provided waybill with configured express providers.",
        schema: ExpressTrackingInputSchema,
        permission: "domain",
        execute: (input, context) => toolResult(async () => request("POST", await casePath(context) + "/express/track", input, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_ledger",
        description: "Read the current case's ledger row and nearest deadline.",
        schema: z.strictObject({}),
        permission: "domain",
        execute: (_input, context) => toolResult(async () => request("GET", await casePath(context) + "/ledger", undefined, context)),
      }));
```

在 `apps/server/src/wiki/agent-access.ts` 的 `workspaceToolPath` 里替换原来读取 `lexorder` 的两行。其余 `toolWorkspaceId`、会话目录和成员权限判断沿用。

```ts
  const lexorder = pathname.match(/^\/lexorder\/workspaces\/([^/]+)\/(legal-context|matter-facts|sms\/parse|service-records|express\/track|ledger)$/);
  if (lexorder) {
    const route = lexorder[2];
    const allowed = route === "legal-context" || route === "matter-facts" ? method === "GET" || method === "PUT"
      : route === "service-records" ? method === "GET" || method === "POST"
      : route === "ledger" ? method === "GET" : method === "POST";
    return allowed ? decodeURIComponent(lexorder[1]) : null;
  }
```

当前阶段 1 的 `lexorder.tools` 插件已在 `legalwork-runtime-config.ts` 注册。新工具由相同插件和现有 `nativeTool` 权限机制加载。保留 LW-P2 对同一工具与会话路由模块的新增工具和路由分支。

现有 `ensureLexorderSkills()` 会扫描 `apps/server/resources/lexorder/skills/cn-court-sms/SKILL.md`，Lexorder 的 Electron 打包叠加配置已复制整个资源目录。发布独立 npm 服务时，在 `apps/server/package.json` 的 `files` 数组追加：

```json
"resources/lexorder",
```

## 桌面侧栏、案件页与助手

沿用原有 `/home` 路由。查询参数 `lexorder=today`、`lexorder=ledger`、`lexorder=sms` 供侧栏进入三个全局面板。原有 `workspaceProjectRoute` 打开案件。案件内使用现有 `ProjectHome`，界面组件和 `client.lexorder()` 已接好。

在 `apps/app/src/react-app/domains/session/sidebar/main-action-rail.tsx`，为现有 `lucide-react` 导入补上 `CalendarDays`、`ClipboardList`、`Table2`，另导入：

```tsx
import { p6Text } from "@/lexorder/p6-ui";
```

在现有 `config.navOrder.map(...)` 后、设置与帮助按钮的容器前加入。三项可在收窄侧栏时通过图标和提示文字访问。

```tsx
      {([
        { page: "today", key: "lexorder.p6.watch.today", Icon: CalendarDays },
        { page: "ledger", key: "lexorder.p6.ledger.title", Icon: Table2 },
        { page: "sms", key: "lexorder.p6.sms.title", Icon: ClipboardList },
      ] as const).map(({ page, key, Icon }) => {
        const active = location.pathname === "/home" && new URLSearchParams(location.search).get("lexorder") === page;
        return <Tooltip key={page}>
          <TooltipTrigger render={<Button type="button" variant="ghost" size="icon"
            className={cn(RAIL_BUTTON_CLASS, active && RAIL_BUTTON_ACTIVE_CLASS)}
            aria-label={p6Text(key)} aria-current={active ? "page" : undefined}
            onClick={() => navigate(`/home?lexorder=${page}`)} />}>
            <Icon className="size-[18px]" strokeWidth={1.6} />
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={10}>{p6Text(key)}</TooltipContent>
        </Tooltip>;
      })}
```

在 `apps/app/src/react-app/shell/session-route.tsx` 的导入区补充：

```tsx
import { LedgerPage } from "@/lexorder/ledger/ledger-page";
import { SmsInbox } from "@/lexorder/sms/sms-inbox";
import { TodayPage } from "@/lexorder/watch/today-page";
import { p6Text } from "@/lexorder/p6-ui";
```

在 `const homePage = …` 后加入以下代码。`handleCreateChatInWorkspace` 沿用已有建会话逻辑，写入用户可编辑的草稿，并等待用户发送。

```tsx
  const lexorderPage = location.pathname === "/home" ? new URLSearchParams(location.search).get("lexorder") : null;
  const openLexorderMatter = (workspaceId: string) => {
    const workspace = workspaces.find(item => workspaceServerId(item) === workspaceId || item.id === workspaceId);
    if (workspace) navigate(workspaceProjectRoute(workspace.id));
  };
  const askSmsAssistant = async ({ rawText, workspaceId }: { rawText: string; workspaceId?: string }) => {
    const workspace = projectPickerWorkspaces.find(item => item.preset !== "wiki" && item.preset !== "main-assistant" &&
      (workspaceId ? workspaceServerId(item) === workspaceId || item.id === workspaceId : item.id === selectedWorkspaceId));
    if (!workspace) {
      toast.error(t("lexorder.p6.sms.choose_case_first"));
      return;
    }
    const id = await handleCreateChatInWorkspace(workspace.id);
    if (id) useComposerStateStore.getState().setDraft(id,
      `请按 cn-court-sms 技能识别以下法院短信，给出供我核对的字段和依据。短信原文如下。\n\n${rawText}`);
  };
```

在主面板的 `) : homePage ? (` 分支之前加入三项，同一位置保持 `<AppHome>` 分支：

```tsx
        ) : lexorderPage === "ledger" || lexorderPage === "today" || lexorderPage === "sms" ? (
          client ? lexorderPage === "ledger" ? <LedgerPage client={client} onOpenMatter={openLexorderMatter} />
            : lexorderPage === "today" ? <TodayPage client={client} onOpenMatter={openLexorderMatter} />
            : <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
                <div className="mx-auto max-w-3xl space-y-4">
                  <h1 className="font-heading text-2xl font-semibold">{p6Text("lexorder.p6.sms.title")}</h1>
                  <SmsInbox client={client} onAskAssistant={input => void askSmsAssistant(input)} />
                </div>
              </main>
          : <PageLoading><PageLoadingSpinner /></PageLoading>
```

在 `SessionRoute` 创建 `<SessionPage …>` 的属性中增加：

```tsx
      onAskSmsAssistant={input => void askSmsAssistant(input)}
```

在 `apps/app/src/react-app/domains/session/chat/session-page.tsx` 的 `SessionPageProps` 中加入此属性，并在已有 `<ProjectHome>` 的属性中传入。

```tsx
  onAskSmsAssistant?: (input: { sourceId: string; rawText: string; workspaceId?: string }) => void;
```

```tsx
      onAskSmsAssistant={props.onAskSmsAssistant}
```

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 添加三个导入、一个属性，并在 `MatterFactsButton` 后挂短信入口。标题区往下，在 `ProjectScheduledTasks` 所在的项目内容区域后挂送达和动态，可放在两个已有卡片之间。

```tsx
import { SmsInboxButton } from "@/lexorder/sms/sms-inbox";
import { ServiceRecordsPanel } from "@/lexorder/sms/service-records-panel";
import { MatterFeedPanel } from "@/lexorder/watch/feed-panel";
```

```tsx
  onAskSmsAssistant?: (input: { sourceId: string; rawText: string; workspaceId?: string }) => void;
```

```tsx
            <SmsInboxButton client={client} workspaceId={workspaceId}
              onAskAssistant={props.onAskSmsAssistant && (input => props.onAskSmsAssistant?.({ ...input, workspaceId }))} />
```

```tsx
        <ServiceRecordsPanel client={client} workspaceId={workspaceId} />
        <MatterFeedPanel client={client} workspaceId={workspaceId} />
```

在 `apps/app/src/app/lib/legalwork-server.ts` 替换现有 `lexorder` 方法，给批量创建工作区保留足够请求时间，其他路径沿用已有默认值。

```ts
    lexorder: <T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal } = {}) =>
      requestJson<T>(baseUrl, "/lexorder" + path, { token, hostToken, ...options, ...(path === "/ledger/import" ? { timeoutMs: 0 } : {}) }),
```

## 桌面设置页

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 加入导入，在 `ModelSourceSection` 下方挂组件。设置页保留环境变量和私有服务器存储两种配置方式。选择“清除”仅清除设置页写入的值。

```tsx
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
```

```tsx
      {client && <MatterWatchSettings client={client} />}
```

在同文件末尾增加：

```tsx
function MatterWatchSettings({ client }: { client: LegalworkServerClient }) {
  const fields = [
    { key: "kdniaoBusinessId", label: "快递鸟商户 ID" },
    { key: "kdniaoApiKey", label: "快递鸟 API 密钥" },
    { key: "kuaidi100Customer", label: "快递 100 Customer" },
    { key: "kuaidi100Key", label: "快递 100 Key" },
    { key: "yuandianApiKey", label: "元典 API 密钥" },
  ];
  const [values, setValues] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: ["lexorder-p6-settings", client.baseUrl, client.credentialScope],
    queryFn: ({ signal }) => client.lexorder<{ kdniao: boolean; kuaidi100: boolean; yuandian: boolean }>("/watch/settings", { signal }),
  });
  const save = useMutation({
    mutationFn: (body: Record<string, string>) => client.lexorder("/watch/settings", { method: "PUT", body }),
    onSuccess: async () => { setValues({}); await query.refetch(); },
  });
  const services = query.data && [query.data.kdniao && "快递鸟", query.data.kuaidi100 && "快递 100", query.data.yuandian && "元典"].filter(Boolean).join("、");
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>案件动态与物流服务</LayoutSectionTitle></LayoutSectionHeader>
    <LayoutSectionItem>
      {query.isPending ? <p role="status">正在加载服务设置…</p> : query.isError ? <p role="alert">无法读取服务设置。</p> :
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          const patch = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim()));
          if (Object.keys(patch).length) save.mutate(patch);
        }}>
          <p>已配置 {services || "无"}。元典启用后会查询案件案号或当事人名称，按账号计费。</p>
          {fields.map(({ key, label }) => <Label className="grid gap-1" key={key}>{label}
            <Input type="password" autoComplete="off" value={values[key] ?? ""} disabled={save.isPending}
              onChange={event => setValues(old => ({ ...old, [key]: event.target.value }))} />
          </Label>)}
          {save.isError && <p role="alert">保存服务设置失败，请重试。</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>保存服务设置</Button>
            <Button type="button" variant="outline" disabled={save.isPending}
              onClick={() => save.mutate(Object.fromEntries(fields.map(({ key }) => [key, ""]))) }>清除已保存的密钥</Button>
          </div>
        </form>}
    </LayoutSectionItem>
  </LayoutSection>;
}
```

## 中文键、帮助与回查

P6 组件使用独立的简体中文词表 `apps/app/src/lexorder/p6-copy.ts`，包含侧栏和新页面的完整 `lexorder.p6.*` 键。组件通过 `p6Text` 查翻译并回退到该词表。为沿用上游三语覆盖检查，把 P6 自有组件键保留在独立词表。在中文语言包的同一位置加入以下现有表单和助手入口的键：

```ts
  "lexorder.facts.receivedDate": "收案日期",
  "lexorder.facts.stage": "阶段",
  "lexorder.facts.assignee": "承办人",
  "lexorder.facts.internalNumber": "内部编号",
  "lexorder.facts.archiveNumber": "归档号",
  "lexorder.p6.sms.choose_case_first": "请先选择短信所属案件，再交给助手识别。",
```

在 `en.ts` 和 `de.ts` 的 `export default` 对象加入同一组公共键，供现有表单与会话壳翻译：

```ts
  "lexorder.facts.receivedDate": "Date received",
  "lexorder.facts.stage": "Stage",
  "lexorder.facts.assignee": "Responsible lawyer",
  "lexorder.facts.internalNumber": "Internal reference",
  "lexorder.facts.archiveNumber": "Archive reference",
  "lexorder.p6.sms.choose_case_first": "Select the case for this message before asking the assistant to read it.",
```

```ts
  "lexorder.facts.receivedDate": "Eingangsdatum",
  "lexorder.facts.stage": "Verfahrensstand",
  "lexorder.facts.assignee": "Zuständige Person",
  "lexorder.facts.internalNumber": "Internes Aktenzeichen",
  "lexorder.facts.archiveNumber": "Archivnummer",
  "lexorder.p6.sms.choose_case_first": "Wählen Sie zuerst die zugehörige Akte für diese Nachricht aus.",
```

在 `scripts/help-docs.mjs` 替换 `helpDocFiles()`，把两个中文指南加入随应用发布的帮助引用。原 `/home` 和案件路由的帮助覆盖映射保持沿用。

```js
export function helpDocFiles() {
  const guides = readdirSync(join(repoRoot, "docs/user-guide"))
    .filter(file => file.endsWith(".md"))
    .sort()
    .map(file => ({ file, folder: "user-guide" }));
  guides.push(...["08-sms-service.md", "09-ledger-watch.md"].map(file => ({ file, folder: "user-guide-zh" })));
  return guides.map(({ file, folder }) => ({
    path: `.opencode/skills/legalwork-help/references/${file}`,
    content: readNormalizedText(join(repoRoot, "docs", folder, file)),
  }));
}
```

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的主题索引补充对应指南条目。如果该资源在上游移动，按 `scripts/gen-core-skills.mjs` 中的实际源位置接线。

```md
- 法院短信、送达、快递 → `references/08-sms-service.md`
- 案件台账、今日、案件动态 → `references/09-ledger-watch.md`
```

接线后可用指南中的虚构数据回查。同一原文粘贴两次，短信来源数量和日历条目数均保持一致。粘贴同场改期通知，再登记，日历 ID、候选 ID 不变，候选历史包含旧时间，来源包含两条短信。未填写送达事实时保留无日期候选。检查同一案号两条案件记录时的手动归案、无凭据物流响应、台账筛选和 Excel 往返、「今日」三栏与三种请求状态。确认新的日期候选和已登记事项与 LW-P2 的公开类型一致。
