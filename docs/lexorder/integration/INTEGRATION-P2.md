# LW-P2 中国内地期限接线

本阶段交付期限计算、日期候选、日历导入、两个金额计算器和案件面板。以下代码按文件加入现有入口。接线后的期限仍由原生日历保存，计算过程和改期记录可从案件数据追溯。

## 共享类型和随包资源

在 `packages/types/package.json` 的 `exports` 中，在 `./lexorder-matter` 后加入。

```json
"./lexorder-dates": "./src/lexorder-dates.ts",
```

`apps/server/src/lexorder/skills-install.ts` 已遍历随包技能目录，启动时会安装 `cn-civil-deadlines`。`apps/desktop/electron-builder.lexorder.yml` 已拷贝整个 Lexorder 资源目录。发布独立服务端包时，在 `apps/server/package.json` 的 `files` 数组中紧接 `resources/licenses` 加入。

```json
"resources/lexorder",
```

## 服务端路由

在 `apps/server/src/routes/lexorder.ts` 的导入区加入。

```ts
import { RescheduleDateCandidateInputSchema } from "@legalwork/types/lexorder-dates";
import { announceSyncChange } from "../app-sync-events.js";
import { calendarVisible } from "../calendar/service.js";
import { calculateCourtFee, CourtFeeInputSchema } from "../lexorder/calc/court-fee.js";
import { calculateLateInterest, LateInterestInputSchema } from "../lexorder/calc/late-interest.js";
import {
  createDateCandidate, listCaseDates, registerDateCandidate, rescheduleDateCandidate,
} from "../lexorder/deadlines/candidates.js";
import {
  calculateCnDeadline, CnDeadlineRequestSchema, listCnDeadlineRules,
} from "../lexorder/deadlines/service.js";
import { scheduleProjectSync } from "../project-sync.js";
```

将现有的 `legalContextView` 整段替换为以下代码。原生期限标题继承案件日历的可见范围。面板将原生结果和候选的计算时间合并展示。

```ts
async function legalContextView(
  config: ServerConfig, workspace: WorkspaceInfo, context: LegalContext, includeCalculations: boolean,
): Promise<LegalContextView> {
  const switchedAt = context.history.at(-1)?.at;
  const calculationsNeedingReview = includeCalculations && switchedAt && await calendarVisible(config, workspace)
    ? (await calendarStore(config)).list(workspace.id)
      .filter(item => item.kind === "deadline" && item.provenance.kind === "calculated"
        && item.provenance.calculation.createdAt <= switchedAt)
      .map(({ id, title }) => ({ id, title }))
    : [];
  return { context, calculationsNeedingReview };
}
```

将 `registerLexorderRoutes` 里原有的两处法域路由替换为以下代码。

```ts
  workspaceRoute("GET", "legal-context", async (ctx, workspace) => legalContextView(
    config, workspace, await readLegalContext(workspace.path), ctx.url.searchParams.get("include") === "calculations",
  ));
  workspaceRoute("PUT", "legal-context", async (ctx, workspace) => {
    const { forum } = await input(ctx, LegalContextInputSchema);
    return legalContextView(config, workspace, await writeLegalContext(workspace.path, forum), false);
  });
```

在同一函数结尾、`statutes/verify` 路由之后加入以下代码。计算请求保存回执和候选。登记和改期使用案件可见的原生日历并通知同步。纯金额计算只读。

```ts
  const noStore = (body: unknown) => {
    const response = jsonResponse(body);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  const deadlineRoute = (
    method: "GET" | "POST" | "PUT", path: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo, store: Awaited<ReturnType<typeof calendarStore>>) => Promise<unknown>,
  ) => {
    addRoute(routes, method, "/lexorder/workspace/:id/deadline/" + path, "client", async ctx => {
      requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") ensureWritable(config);
      const workspace = await resolveWorkspace(config, ctx.params.id);
      if (!(await calendarVisible(config, workspace))) {
        throw new ApiError(403, "calendar_not_shared", "此项目未共享案件日历。");
      }
      return noStore(await action(ctx, workspace, await calendarStore(config)));
    });
  };
  const notifyCalendarChange = () => {
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
  };
  const candidateId = (ctx: RequestContext) => {
    const id = z.uuid().safeParse(ctx.params.candidateId);
    if (!id.success) throw new ApiError(400, "lexorder_candidate_id", "候选编号无效。");
    return id.data;
  };
  addRoute(routes, "GET", "/lexorder/deadline/rules", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    return noStore(await listCnDeadlineRules());
  });
  deadlineRoute("POST", "calculate", async (ctx, workspace, store) => {
    const facts = await input(ctx, CnDeadlineRequestSchema);
    const result = await calculateCnDeadline({ workspaceId: workspace.id, ...facts }, store);
    if (result.status !== "calculated") return result;
    const candidate = await createDateCandidate(workspace.path, {
      workspaceId: workspace.id, ruleId: result.rule.id, triggerDate: result.triggerDate,
      title: result.rule.name, due: result.due, sourceKind: "calculation",
      sourceId: result.receipt.id, calculatedAt: result.receipt.createdAt, details: result.details,
    });
    return { ...result, candidate };
  });
  deadlineRoute("GET", "candidates", async (_ctx, workspace, store) => listCaseDates(workspace.path, workspace.id, store));
  deadlineRoute("POST", "candidates/:candidateId/register", async (ctx, workspace, store) => {
    const result = await registerDateCandidate(workspace.path, workspace.id, candidateId(ctx), store);
    notifyCalendarChange();
    return result;
  });
  deadlineRoute("PUT", "candidates/:candidateId", async (ctx, workspace, store) => {
    const change = await input(ctx, RescheduleDateCandidateInputSchema);
    const result = await rescheduleDateCandidate(workspace.path, workspace.id, candidateId(ctx), change, store);
    if (result.calendarItemId) notifyCalendarChange();
    return result;
  });
  const calculatorRoute = <T extends z.ZodType>(
    path: string, schema: T, calculate: (value: z.output<T>) => unknown,
  ) => {
    addRoute(routes, "POST", "/lexorder/calc/" + path, "client", async ctx => {
      requireClientScope(ctx, "viewer");
      const value = await input(ctx, schema);
      try {
        return noStore(calculate(value));
      } catch (error) {
        if (error instanceof RangeError) throw new ApiError(400, "lexorder_calculator_input", error.message);
        throw error;
      }
    });
  };
  calculatorRoute("court-fee", CourtFeeInputSchema, calculateCourtFee);
  calculatorRoute("late-interest", LateInterestInputSchema, calculateLateInterest);
```

阶段 6 在已有运行时服务中可通过 `createCnDeadlineService(await calendarStore(config))` 得到接收 `{ workspaceId, ruleId, triggerDate, options? }` 的函数。来自短信的候选调用 `createDateCandidate`，传入 `sourceKind: "sms"` 和短信原文摘要作为 `sourceId`。短信提醒如缺法定送达事实，保留其来源并按适用规则请律师补充事实。

登记响应提供 `calendarItemId`、`registeredDate`、`timeZone` 和 `reused`。重复登记时，以原生条目的 `registeredDate` 为准。

## 助手会话访问

在 `apps/server/src/wiki/agent-access.ts` 的 `narrowWikiPath` 开头、现有助手路由判断之前加入三个无案件数据的查询入口。

```ts
  if (method === "GET" && pathname === "/lexorder/deadline/rules") return true;
  if (method === "POST" && /^\/lexorder\/calc\/(?:court-fee|late-interest)$/.test(pathname)) return true;
```

在同文件 `workspaceToolPath` 的 `if (lexorder) return …` 后加入下面几行。现有会话凭据逻辑会把计算和登记绑定到来源案件。

```ts
  const deadline = method === "POST"
    ? pathname.match(/^\/lexorder\/workspace\/([^/]+)\/deadline\/(?:calculate|candidates\/[^/]+\/register)$/)
    : null;
  if (deadline) return decodeURIComponent(deadline[1]);
```

## OpenCode 助手工具

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 的导入区加入。

```ts
import { CourtFeeInputSchema } from "../lexorder/calc/court-fee.js";
import { LateInterestInputSchema } from "../lexorder/calc/late-interest.js";
import { CnDeadlineRequestSchema } from "../lexorder/deadlines/service.js";
```

在现有 `casePath` 函数之后加入。

```ts
async function caseDeadlinePath(context: OpenCodeContext) {
  const id = await resolveWorkspaceId(context, { requireDirectory: true });
  return "workspace/" + encodeURIComponent(id) + "/deadline/";
}

const deadlineOperation = CnDeadlineRequestSchema.extend({
  register: z.boolean().optional().describe("律师明确要求写进案件日历时设为 true。"),
  candidateId: z.uuid().optional().describe("登记已存在的候选时，提供其候选编号。"),
});
const deadlineCandidate = z.object({ candidate: z.object({ id: z.uuid() }) });
```

在法域提醒中，将内地分支的字符串替换为下面的值，保留现有香港、未设置和变更时间分支。

```ts
"本案适用中国内地法。内地案件用 lexorder_deadline_rules 确定期限规则，用 lexorder_deadline_calculate 计算并按律师明确要求登记。"
```

在 `ctx.tool.transform` 的回调结尾、`lexorder_matter_facts` 注册之后加入。

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_deadline_rules",
        description: "查看中国内地期限规则、适用日期、触发事实、条文依据和版本。",
        schema: z.strictObject({}),
        permission: "domain",
        execute: (_input, context) => toolResult(() => request("GET", "deadline/rules", undefined, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_deadline_calculate",
        description: "按已确认的触发事实计算中国内地期限并保存候选。律师明确要求时登记到案件日历。",
        schema: deadlineOperation,
        permission: "domain",
        execute: ({ register, candidateId, ...facts }, context) => toolResult(async () => {
          if (candidateId && register !== true) {
            return { ok: false, referenceData: { message: "登记已有候选时，请在律师明确要求登记后传 register: true。" } };
          }
          const path = await caseDeadlinePath(context);
          if (candidateId) {
            return request("POST", path + "candidates/" + encodeURIComponent(candidateId) + "/register", {}, context);
          }
          const calculation = await request("POST", path + "calculate", facts, context);
          if (register !== true || !calculation.ok) return calculation;
          const parsed = deadlineCandidate.safeParse(calculation.referenceData);
          if (!parsed.success) return calculation;
          const registration = await request(
            "POST", path + "candidates/" + encodeURIComponent(parsed.data.candidate.id) + "/register", {}, context,
          );
          return { ok: registration.ok, referenceData: {
            calculation: calculation.referenceData, registration: registration.referenceData,
          } };
        }),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_court_fee",
        description: "按中国内地诉讼费用交纳办法计算案件受理、保全和执行申请等费用。",
        schema: CourtFeeInputSchema,
        permission: "domain",
        execute: (value, context) => toolResult(() => request("POST", "calc/court-fee", value, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_late_interest",
        description: "按已确定的计息区间计算迟延履行加倍部分债务利息和一般债务利息。",
        schema: LateInterestInputSchema,
        permission: "domain",
        execute: (value, context) => toolResult(() => request("POST", "calc/late-interest", value, context)),
      }));
```

现有插件构建入口和运行时插件配置已加载 `lexorder-tools`，这四个工具随同该插件注册。

## 日历导入

在 `apps/server/src/routes/calendar.ts` 的导入区加入。

```ts
import { importCnCalendar } from "../lexorder/calendar-import.js";
import { readLegalContext } from "../lexorder/legal-context-store.js";
```

把 `route("POST", "/import", …)` 段替换为下面代码。中国内地案件省略时区时用上海时区，导入者显式传入的时区继续生效。

```ts
  route("POST", "/import", async (ctx, workspace) => {
    const input = z.strictObject({
      ical: z.string(), source: z.string().max(4000).default(""),
      timeZone: z.string().optional(), revisions: z.record(z.string(), z.number().int()).default({}),
    }).parse(await body(ctx));
    const store = await calendarStore(config);
    if (input.timeZone === undefined && (await readLegalContext(workspace.path)).forum === "cn-mainland") {
      return { items: importCnCalendar(store, workspace.id, input) };
    }
    return { items: store.import(workspace.id, input.ical, input.source, input.revisions, input.timeZone) };
  });
```

## 案件首页与法域菜单

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 的导入区加入。

```ts
import { DeadlineCandidatesPanel } from "@/lexorder/deadlines/deadline-candidates-panel";
```

在待办和 `UpcomingDeadlines` 的网格结束后、笔记区之前加入。

```tsx
        <DeadlineCandidatesPanel key={workspaceId} client={client} workspaceId={workspaceId} active={props.active} />
```

在 `apps/app/src/lexorder/legal-context-badge.tsx`，从现有下拉菜单导入中移除 `DropdownMenuLabel` 和 `DropdownMenuSeparator`，并加入。

```ts
import { DeadlineJurisdictionReview } from "./deadlines/deadline-candidates-panel";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";
```

把 `LegalContextBadge` 里现有的 `queryKey` 换为以下内容。现有保存成功后的查询失效机制会重新读取法域历史。

```ts
  const queryKey = deadlineLegalContextKey(client, workspaceId);
```

删除组件内的 `const review = …`，将 `DropdownMenuRadioGroup` 下方的 `review.length > 0` 条件内容换为以下组件。菜单显示切换前计算的期限标题，并逐条加上「需复核」。

```tsx
      <DeadlineJurisdictionReview client={client} workspaceId={workspaceId} view={query.data} />
```

## 界面文案

在 `apps/app/src/i18n/locales/zh.ts` 的 `lexorder.calculation_review` 后加入。

```ts
  "lexorder.deadline.title": "案件期限",
  "lexorder.deadline.loading": "正在加载案件期限…",
  "lexorder.deadline.load_failed": "案件期限加载失败。",
  "lexorder.deadline.candidates": "候选期限",
  "lexorder.deadline.registered": "已登记期限",
  "lexorder.deadline.no_candidates": "暂无期限候选。",
  "lexorder.deadline.no_registered": "暂无已登记期限。",
  "lexorder.deadline.register": "登记到案件日历",
  "lexorder.deadline.registering": "正在登记…",
  "lexorder.deadline.registered_success": "已登记到案件日历。",
  "lexorder.deadline.register_failed": "期限登记失败，请重试。",
  "lexorder.deadline.review": "需复核",
  "lexorder.deadline.calculation": "查看计算依据和过程",
  "lexorder.deadline.draft": "草案",
  "lexorder.deadline.due": "到期日",
  "lexorder.deadline.nominal_due": "名义到期日",
  "lexorder.deadline.trigger_date": "触发日",
  "lexorder.deadline.rule_version": "规则版本",
  "lexorder.deadline.profile_version": "法域档案版本",
  "lexorder.deadline.covered_years": "日历覆盖年份",
  "lexorder.deadline.uncovered": "日历未覆盖，请人工核对。",
  "lexorder.deadline.basis": "条文依据",
  "lexorder.deadline.steps": "计算过程",
```

在 `apps/app/src/i18n/locales/en.ts` 的同一键后加入。

```ts
  "lexorder.deadline.title": "Case deadlines",
  "lexorder.deadline.loading": "Loading case deadlines…",
  "lexorder.deadline.load_failed": "Could not load case deadlines.",
  "lexorder.deadline.candidates": "Candidate deadlines",
  "lexorder.deadline.registered": "Registered deadlines",
  "lexorder.deadline.no_candidates": "No candidate deadlines yet.",
  "lexorder.deadline.no_registered": "No registered deadlines yet.",
  "lexorder.deadline.register": "Register in case calendar",
  "lexorder.deadline.registering": "Registering…",
  "lexorder.deadline.registered_success": "Registered in the case calendar.",
  "lexorder.deadline.register_failed": "Could not register the deadline. Try again.",
  "lexorder.deadline.review": "Review required",
  "lexorder.deadline.calculation": "View basis and calculation steps",
  "lexorder.deadline.draft": "Draft",
  "lexorder.deadline.due": "Due date",
  "lexorder.deadline.nominal_due": "Nominal due date",
  "lexorder.deadline.trigger_date": "Trigger date",
  "lexorder.deadline.rule_version": "Rule version",
  "lexorder.deadline.profile_version": "Jurisdiction profile version",
  "lexorder.deadline.covered_years": "Calendar coverage years",
  "lexorder.deadline.uncovered": "The calendar does not cover this date. Check it manually.",
  "lexorder.deadline.basis": "Legal basis",
  "lexorder.deadline.steps": "Calculation steps",
```

在 `apps/app/src/i18n/locales/de.ts` 的 `const de = {` 后加入。

```ts
  "lexorder.calculation_review": "{count} Kalenderberechnungen zur Prüfung",
  "lexorder.deadline.title": "Fallfristen",
  "lexorder.deadline.loading": "Fallfristen werden geladen…",
  "lexorder.deadline.load_failed": "Die Fallfristen konnten nicht geladen werden.",
  "lexorder.deadline.candidates": "Vorgeschlagene Fristen",
  "lexorder.deadline.registered": "Eingetragene Fristen",
  "lexorder.deadline.no_candidates": "Es liegen keine Fristvorschläge vor.",
  "lexorder.deadline.no_registered": "Es sind noch keine Fristen eingetragen.",
  "lexorder.deadline.register": "In den Fallkalender eintragen",
  "lexorder.deadline.registering": "Wird eingetragen…",
  "lexorder.deadline.registered_success": "Die Frist wurde in den Fallkalender eingetragen.",
  "lexorder.deadline.register_failed": "Die Frist konnte nicht eingetragen werden. Bitte versuchen Sie es erneut.",
  "lexorder.deadline.review": "Prüfung erforderlich",
  "lexorder.deadline.calculation": "Rechtsgrundlagen und Berechnungsschritte anzeigen",
  "lexorder.deadline.draft": "Entwurf",
  "lexorder.deadline.due": "Fälligkeitsdatum",
  "lexorder.deadline.nominal_due": "Rechnerisches Fristende",
  "lexorder.deadline.trigger_date": "Datum des auslösenden Ereignisses",
  "lexorder.deadline.rule_version": "Regelversion",
  "lexorder.deadline.profile_version": "Version des Rechtsordnungsprofils",
  "lexorder.deadline.covered_years": "Abgedeckte Kalenderjahre",
  "lexorder.deadline.uncovered": "Das Datum liegt außerhalb des Kalenderzeitraums. Bitte prüfen Sie es manuell.",
  "lexorder.deadline.basis": "Rechtsgrundlagen",
  "lexorder.deadline.steps": "Berechnungsschritte",
```

## 接线后核对

1. 在内地案件会话提供民事一审判决有效送达日 `2026-02-04`，助手选用 `civil-judgment-appeal-15d`。确认候选展示 2 月 19 日名义到期和 2 月 24 日实际到期，并能展开条文、过程及版本。
2. 点「登记到案件日历」。再对同一个规则、同一个触发日登记一次，确认返回原生日历的同一条目编号。用改期接口确认候选和原生日历保留旧日期。
3. 切换案件法域，展开法域菜单，确认切换前的候选和已登记计算出现「需复核」。
4. 将名义到期日移到超出日历覆盖的年份，确认显示「日历未覆盖，请人工核对」。另给法院明确指定日期或普通待办日期，按各自入口保存。
5. 导入含浮动时间的日历条目，确认内地案件省略时区时为 `Asia/Shanghai`。检查诉讼费用的分段、迟延履行利息两部分的小计和金额格式。
