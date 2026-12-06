# LW-P10W 核引工作屏接入

基线：`zaenzhang/Lexorder-lw main@26dff1d96788849912dd1bc79fd00f64f84d537f`。本包实现工作屏、原文快照、律师标记与修订、Word/Excel 清单及中文手册。除任务单明确授权的 `apps/server/src/lexorder/cite-check/export.ts` 外，所有生产文件均为新增。下列路由、入口、助手工具、类型出口、i18n 和帮助登记仍由集成者接入，不能把文档代码视为已经部署。

提交前已对照随后进入 main 的 `d7a2442db4a46d7859bd143bf464cbe400697ec0`（LW-P3R 接入）及推进至 `9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8` 的共享文件差异；下文保留已有长请求、路由、工具和帮助接点，包括后续追加的脱敏长请求。发布以最新 main 为父节点，只带本任务 13 个路径。

## 一、实现与接入顺序

1. 先完成 LW-P11MJ 的多法域类型出口与 `multi-jurisdiction-schema.ts` 叶 bundle。本工作屏复用其法域覆盖、提取和核对函数，未另写法律规则。
2. 追加本包共享类型出口和 `workbench-schema.ts` 叶 bundle，再接四条会话范围 HTTP 路由。
3. 接「引文核对 → 打开核引工作屏」入口、助手读/标记工具和三语词条。
4. 接中文帮助入口与屏幕清单。已有帮助扫描器会自动包含 `docs/user-guide-zh/16-engine-workbench.md`。

**与 LW-INT2/P11MJ 的交叉点：** 本包 `export.ts` 已保留 P11MJ 的 `MultiJurisdictionCiteCheckReport` 可选覆盖快照、覆盖摘要及无引用文案。集成时保留这些内容和本包的 `CiteCheckExportOptions`、Word 导出，不要用旧版文件覆盖。旧调用 `exportCiteCheckWorkbook(report)` 仍可用。

### 已实现的文件

| 文件 | 职责 |
| --- | --- |
| `packages/types/src/lexorder-cite-workbench.ts` | 输入、文书快照、标记、修订、导出与引擎结果接入位合同。 |
| `apps/server/src/lexorder/cite-check/workbench-schema.ts` | 安装版服务端共享 schema 叶边界。 |
| `apps/server/src/lexorder/cite-check/workbench-document.ts` | DOCX/文本分段与 PDF 逐页文字读取。 |
| `apps/server/src/lexorder/cite-check/workbench-service.ts` | 原文快照、TS 确定性核对、库内完整条文、标记与导出编排。 |
| `apps/server/src/lexorder/cite-check/marks.ts` | 标记与修订原子保存、逐行修订号并发校验。 |
| `apps/server/src/lexorder/cite-check/export.ts` | Excel 和 Word 共用已保存的标记、备注与原文。 |
| `apps/app/src/lexorder/cite-check/workbench.tsx` | 工作屏、来源输入、结果列表、律师判断、备注、修订及导出入口。 |
| `apps/app/src/lexorder/cite-check/workbench-citation.tsx` | 引用详情、库内原文、律师标记和修订记录。 |
| `apps/app/src/lexorder/cite-check/workbench-reader.tsx` | 文书页码/段落与引用精确定位。 |
| `apps/app/src/lexorder/cite-check/workbench-client.ts` | 独立 API 客户端，保持旧面板客户端不变。 |
| `apps/app/src/lexorder/cite-check/workbench-copy.ts` | 中文显示及翻译回退。 |
| `docs/user-guide-zh/16-engine-workbench.md` | 实际使用步骤与「引擎接入中」说明。 |
| `docs/lexorder/integration/INTEGRATION-P10W.md` | 各共享文件的完整接线片段、三语字典、检查记录与后续验收口径。 |

## 二、共享类型与安装版打包

在 `packages/types/package.json` 的 `exports` 中，接在已有 `./lexorder-cite-check` 后追加：

```json
"./lexorder-cite-workbench": "./src/lexorder-cite-workbench.ts",
```

确认 P11MJ 的 `./lexorder-multi-cite-check` 和 `./lexorder-multi-jurisdiction` 出口仍保留。在 `apps/server/package.json` 的 `scripts.build` 中，紧接现有 Lexorder schema bundle 命令追加：

```text
&& bun build src/lexorder/cite-check/workbench-schema.ts --outfile dist/lexorder/cite-check/workbench-schema.js --target node --format esm --external zod
```

运行时 schema 一律通过本地叶模块读取；安装版不应直接加载工作区 TypeScript。复用现有 `fflate`、`@xmldom/xmldom`、PDF 文字提取器和 Zod，没有新增运行依赖或更改锁文件。PDF 底层的 `pdfjs-dist`、`@napi-rs/canvas` 及资源分发继续走现有机制。

### 分段器兼容

当前 main 的 `extract.ts` 尚未公开段落读取器。本包 `workbench-document.ts` 复制同文件的可见文字分段规则，保留空段、表格、脚尾注、可见修订和段内 UTF-16 偏移；核对服务还会逐条校验 `block.text.slice(start, end) === citation.raw`。PDF 页内换页符先替换为换行，仅实际页界使用 `\f`，单页 PDF 也保存 `page: 1`。

LW-P11MJ 已计划导出 `readCitationParagraphs`。它落地后可统一两处段落读取实现；本次接入不要求修改提取器，也不依赖未落地导出。不能用 `corpus.officeText` 或 `trim/filter` 后的行替代，否则段号与偏移会变化。

## 三、HTTP 路由

文件：`apps/server/src/routes/lexorder.ts`。导入区追加：

```ts
import {
  CITE_WORKBENCH_MAX_REQUEST_BYTES, CiteCheckLawyerMarkInputSchema,
  CiteWorkbenchExportQuerySchema, CiteWorkbenchInputSchema,
} from "../lexorder/cite-check/workbench-schema.js";
import {
  exportCiteWorkbench, markCiteWorkbenchRow, readCiteWorkbench, runCiteWorkbench,
} from "../lexorder/cite-check/workbench-service.js";
```

在现有 `registerLexorderRoutes` 中，接在旧 `citeCheckRoute("GET", "/export", ...)` 后、`registerP6Routes(options)` 前追加以下完整代码。沿用已有的 `citeCheckRoute` 与 `input`，不新建访问控制层。

```ts
  citeCheckRoute("GET", "/workbench", (_ctx, workspace, sessionId) =>
    readCiteWorkbench(workspace.path, sessionId));

  citeCheckRoute("POST", "/workbench", async (ctx, workspace, sessionId) => {
    const result = await runCiteWorkbench(workspace.path, sessionId,
      await input(ctx, CiteWorkbenchInputSchema, CITE_WORKBENCH_MAX_REQUEST_BYTES), ctx.request.signal);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return result;
  });

  citeCheckRoute("PUT", "/workbench/rows/:rowId", async (ctx, workspace, sessionId) => {
    const result = await markCiteWorkbenchRow(workspace.path, sessionId, ctx.params.rowId,
      await input(ctx, CiteCheckLawyerMarkInputSchema, 32 * 1024),
      ctx.agentAccess ? "assistant" : "lawyer");
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return result;
  });

  citeCheckRoute("GET", "/workbench/export", (ctx, workspace, sessionId) => {
    const query = CiteWorkbenchExportQuerySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!query.success) throw new ApiError(400, "lexorder_cite_workbench_export_input",
      "请选择当前文书、核对结果和 Word 或 Excel 格式。", { issues: query.error.issues });
    return exportCiteWorkbench(workspace.path, sessionId, query.data);
  });
```

| 方法及路径（均接在当前会话的 `/cite-check` 后） | 请求与响应 |
| --- | --- |
| `GET /workbench` | 返回 `{result, marks}`；首次为 `{result:null, marks:null}`。 |
| `POST /workbench` | `kind:"text" + text` 或 `kind:"docx"/"pdf" + base64`；还需 `title`、`expectedReportId`（首次为 `null`），可选 `asOf`。返回已保存的文书、报告与空标记快照。 |
| `PUT /workbench/rows/:rowId` | `{documentId,reportId,expectedRevision,status,note}`；`status` 为 `confirmed/needs_change/uncertain/null`，首次 `expectedRevision:0`。返回当前报告全部标记与修订。 |
| `GET /workbench/export` | 必传 `documentId`、`reportId`、`format=docx/xlsx`。返回 `{fileName,mimeType,base64}`。 |

读取与导出沿用 `viewer`，写入沿用 `collaborator` 和既有只读模式。会话/案件绑定、内部会话排除和 `Cache-Control: no-store` 都由现有 `citeCheckRoute` 执行。`actor` 根据认证后的 `ctx.agentAccess` 生成，JSON 输入不能冒充律师点击。不添加审批或确认弹窗。

### 长文书的客户端请求

文件：`apps/app/src/app/lib/legalwork-server.ts`。现有 `requestJson` 默认只有 10 秒，长 PDF 提取和等待同一工作屏写锁可能超过该时间。在 `createLegalworkServerClient` 返回对象中，把 `lexorder` 属性替换为以下完整属性，保留已经接入的台账、大事记、证据导出和脱敏长请求条件；若共享文件继续新增条件，也须保留：

```ts
    lexorder: <T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal } = {}) =>
      requestJson<T>(baseUrl, "/lexorder" + path, {
        token,
        hostToken,
        ...options,
        ...(path === "/ledger/import"
          || /^\/workspaces\/[^/]+\/(?:chronology(?:\/.*)?|evidence\/export|redaction\/(?:preview|apply|restore))$/.test(path)
          || /^\/workspaces\/[^/]+\/sessions\/[^/]+\/cite-check\/workbench(?:\/(?:rows\/[^/]+|export))?(?:\?.*)?$/.test(path)
          ? { timeoutMs: 0 }
          : {}),
      }),
```

该条件仅取消这些已有明确长耗时操作的固定客户端计时器，仍传递调用方的 `signal`。工作屏卸载会中止读取/核对；关闭其内层窗口时保留挂载，允许保存完成。

## 四、助手访问和工具

### 会话案件路径

文件：`apps/server/src/wiki/agent-access.ts`。在 `workspaceToolPath` 内已有 `if (lexorder) { const route = lexorder[2]; ... }` 中，紧接 `const route = lexorder[2];`、原 `const allowed` 之前追加。保留 LW-INT2 的其他路径。

```ts
    const workbench = route.match(/^sessions\/[^/]+\/cite-check\/workbench(?:\/rows\/([^/]+)|\/(export))?$/u);
    if (workbench) {
      const allowed = workbench[1] ? method === "PUT" : workbench[2] ? method === "GET"
        : method === "GET" || method === "POST";
      return allowed ? decodeURIComponent(lexorder[1]) : null;
    }
```

### 工具注册

文件：`apps/server/src/opencode-plugins/lexorder-tools.ts`。导入区追加：

```ts
import {
  CiteCheckLawyerMarkInputSchema, CiteCheckMarksSnapshotSchema, CiteWorkbenchViewSchema,
} from "../lexorder/cite-check/workbench-schema.js";
```

在现有 `casePath` 后追加会话路径函数：

```ts
async function citeWorkbenchToolPath(context: OpenCodeContext) {
  if (!context.sessionID) throw new Error("核引工作屏需要当前案件对话。");
  return `${await casePath(context)}/sessions/${encodeURIComponent(context.sessionID)}/cite-check/workbench`;
}
```

在 `ctx.tool.transform(editor => { ... })` 中，接在已有 `lexorder_cite_check` 后追加两个工具。读取工具按页返回摘要；指定 `rowId` 可只读要修改的一行。保存所需 `expectedRevision` 来自读取结果。工具不把机器结果自动当作律师决定。

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_cite_workbench_read",
        description: "读取当前对话核引工作屏的报告与律师标记。只返回摘要；指定 rowId 读取一条引用，或用 offset/limit 分页。未打开过工作屏时请说明需要先在界面载入文书。",
        schema: z.strictObject({
          rowId: z.string().min(1).optional(),
          offset: z.int().nonnegative().default(0),
          limit: z.int().min(1).max(100).default(30),
        }),
        permission: "domain",
        execute: ({ rowId, offset, limit }, context) => toolResult(async () => {
          const response = await request("GET", await citeWorkbenchToolPath(context), undefined, context, 300_000);
          if (!response.ok) return response;
          const snapshot = CiteWorkbenchViewSchema.parse(response.referenceData);
          if (!snapshot.result || !snapshot.marks) return { ok: true, referenceData: { ready: false } };
          const { result, marks } = snapshot;
          const rows = rowId ? result.report.rows.filter(row => row.id === rowId)
            : result.report.rows.slice(offset, offset + limit);
          const excerpt = (value: string) => value.length > 1200 ? value.slice(0, 1199) + "…" : value;
          return { ok: true, referenceData: {
            ready: true, documentId: result.document.id, reportId: result.report.id,
            title: result.document.title, source: result.source, totalRows: result.report.rows.length,
            jurisdictionCoverage: result.report.jurisdictionCoverage,
            rows: rows.map(row => {
              const mark = marks.marks.find(item => item.rowId === row.id);
              return { rowId: row.id, citation: excerpt(row.citation.raw), location: row.citation.location,
                lawStatus: row.verification.lawStatus, articleStatus: row.verification.articleStatus,
                quoteStatus: row.verification.quote.status, version: row.verification.version,
                original: excerpt(result.originals[row.id] ?? ""),
                notes: row.verification.notes, expectedRevision: mark?.revision ?? 0,
                mark: mark ?? { rowId: row.id, status: null, note: "" } };
            }),
          } };
        }),
      }));

      editor.add(nativeTool(ctx, {
        name: "lexorder_cite_workbench_mark",
        description: "仅按律师明确指示记录当前文书某条引用的确认无误、需修改、存疑或备注。先读取当前工作屏取得 documentId、reportId 和 expectedRevision；保留未要求修改的状态或备注。直接保存并记录为助手按律师指示，不弹审批。",
        schema: CiteCheckLawyerMarkInputSchema.extend({ rowId: z.string().min(1).max(200) }),
        permission: "domain",
        execute: ({ rowId, ...body }, context) => toolResult(async () => {
          const response = await request("PUT", `${await citeWorkbenchToolPath(context)}/rows/${encodeURIComponent(rowId)}`, body, context, 300_000);
          if (!response.ok) return response;
          const saved = CiteCheckMarksSnapshotSchema.parse(response.referenceData);
          return { ok: true, referenceData: { documentId: saved.documentId, reportId: saved.reportId,
            mark: saved.marks.find(item => item.rowId === rowId) ?? null,
            revision: saved.revisions.filter(item => item.rowId === rowId).at(-1) ?? null } };
        }),
      }));
```

助手读/写使用同一份保存记录。旧 `lexorder_cite_check` 工具和旧面板仍按原行为运行；旧报告没有完整原文，因此不会自动迁入工作屏。

## 五、工作屏入口

文件：`apps/app/src/lexorder/cite-check/cite-check-panel.tsx`。本包未修改它。由集成者在导入区追加：

```tsx
import { CiteCheckWorkbenchButton } from "./workbench";
```

在 `ScopedCiteCheckPanel` 返回的最外层 `<div className="min-w-0 space-y-4">` 内、输入 `<form>` 之前追加：

```tsx
    <div className="flex justify-end">
      <CiteCheckWorkbenchButton
        key={`${scope.client.baseUrl}:${scope.client.credentialScope}:${scope.workspaceId}:${scope.sessionId}`}
        {...scope}
        initialText={kind === "text" ? text : undefined}
      />
    </div>
```

`scope` 是原面板的 `CiteCheckScope`，`kind/text` 是原有输入状态。首次打开工作屏会预填旧面板尚未提交的文本；已保存的工作屏仍优先恢复原文快照。旧面板选择的文件应在工作屏重新选择。本轮不把 `ProjectHome` 强行绑定到任意对话。

工作屏只使用现有 `components/ui` 及 `--lw-*` 变量。标记点击即保存；备注停止输入 650ms、失焦或点击「保存备注」时保存。导出先等待本处编辑保存，再使用全部报告行。保存失败保留本处输入，不能显示为已保存；旧报告和其他会话的草稿不会写入新报告。

刷新在保存失败后仍读取最新记录：同报告保留草稿和冲突提示；换报告则把旧草稿放进「上份结果未保存编辑」供全选复制，再载入新报告。窗口首次打开后 `keepMounted`，关闭不阻塞，失败草稿可在同一外层面板中重开处理。该临时内容不跨外层面板卸载、案件切换或应用退出；界面与手册均明确说明先另存。

## 六、保存、定位及范围决定

- 当前对话的原文快照、完整条文与结果：`.legalwork/lexorder/cite-check-workbench/<sessionId 的 SHA-256>.json`。
- 案件全部标记及修订：`.legalwork/lexorder/cite-check-marks.json`。键为 `documentId + reportId`，每条引用独立 `revision`；修改时当前值与修订记录一次原子落盘。
- 文书 ID 为输入种类和原始内容的 SHA-256；核对结果每次新建 UUID。重开读取已存结果，重新核对不继承旧行号的标记。
- 工作屏与标记文件统一交给既有 `withFileWriteLocks`，按 canonical path 排序后加锁，与 P11MJ 案件元数据同步完全同序；回调内读写标记不再重复取锁。导出在同一双锁内读取一致快照。旧报告、旧文书或旧修订号返回 409，不覆盖其他修改。
- PDF 页码为物理页，空页不移位；扫描页/图片/手写内容不自动 OCR，说明中保留文字覆盖不足。DOCX 只定位可见正文/表格/脚尾注段落，不伪造 Word 排版页码。
- 本次结果为 `result.source:"ts"`；合同预留可选 `source:"ts"|"engine"`。旧 `report.source` 仍表示 `text/docx`，PDF 真实输入种类保存在 `document.kind`。Rust 引擎接入中，本包未调用引擎。
- 法条全文从既有随包法规库按核对选中的版本和条号读取，与 `quote.expected` 的差异片段分开；保留 `draft` 和官方来源链接。未新增或更改法律数据。
- 法域遵循现有 `caseJurisdictions(context)`，全部未设置时不默认选择中国内地；手册给出「案件首页法域摘要 → 编辑案件法域 → 保存法域」的实际入口。改法域后需重新核对，既有快照不自动换用其他法域规则。
- 全文快照与备注发到当前连接的案件服务器；如果已启用 P11MJ 案件元数据同步，这些记录沿既有 `.legalwork/lexorder/` 路径同步。界面和手册仅说明，不增加确认门槛。

## 七、帮助接入

`scripts/help-docs.mjs` 当前的 `helpDocFiles()` 已扫描整个 `docs/user-guide-zh/`，不用再改扫描器。在 `generateHelpScreens()` 返回对象的 `dialogs` 中，紧接 `lexorder-cite-check` 项追加：

```js
{ id: "lexorder-cite-workbench", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/cite-check/workbench.tsx" },
```

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 主题表的法条核对行后追加：

```md
| 核引工作屏、文书原文定位、PDF 页码、律师标记与修订、Word/Excel 核引清单、引擎接入中 | [16-engine-workbench.md](references/16-engine-workbench.md) |
```

在 `docs/user-guide/lexorder-mainland.md` 的工具表中，紧接 Cite check 行追加：

```md
| Project chat → Cite check → 打开核引工作屏 | Read the saved document beside citation results, record lawyer marks and notes, reopen the same session and export a Word or Excel checklist. | [Citation workbench](16-engine-workbench.md) |
```

在 `docs/user-guide-zh/README.md` 的目录表里，接在 `07-cite-check.md` 行之后插入：

```md
| 对照文书原文、记录律师标记并导出核引清单 | [核引工作屏](16-engine-workbench.md) |
```

`docs/user-guide/screens.json` 由集成后的帮助生成流程更新。本任务单只允许类型检查，本轮未运行 `docs:generate`、`docs:check` 或其他验证脚本。

## 八、接入后验收清单（本轮未执行测试）

1. 在虚构案件设定中国内地法域，准备一份含 10 处引用的虚构起诉状，分别用文本、DOCX 和带文字层 PDF 导入。
2. 对 10 条分别设置三种律师标记，并为每条写不同备注；清除其中一条再恢复，查看前后值、时间和发起方式。
3. 不同报告、不同对话的相同行号应互不影响。两处同时改同一条时，旧修订号应提示重新读取且保留草稿。
4. 点击每条引用核对段落及字符高亮；验证 DOCX 表格、脚尾注和空段，PDF 单页、多页、空白页和扫描页提示。
5. 导出 Word 和 Excel，逐行对照「律师标记」「备注」，应包含全部 10 条，筛选不减少导出行；Excel 的 AA/AB 列可读，备注的 `= + - @` 开头按文字处理。
6. 保存成功后关闭，在同一案件、同一对话重开，应恢复原文、标记与修订。改稿后重新核对产生新报告，旧标记不自动套用；另一处已换报告且本处尚有未保存备注时，刷新应加载新报告并提供旧编辑复制区，关闭和重开不应被 409 卡住。
7. 接入助手工具后，按律师要求修改一行，修订发起方式应为「助手按律师指示」。

本包未运行上述验收、任何单元测试、端到端测试、构建或 UI 自动操作；验收清单用于接线后的桌面确认。

## 九、类型检查记录

使用 `main@26dff1d96788849912dd1bc79fd00f64f84d537f` 完整源代码快照及环境中已有的实际依赖，针对本包新增/修改文件建立独立 `strict:true, noEmit:true` 配置，并静态核对随后推进至 `9b9f02b9` 的共享文件差异。`@legalwork/types/*` 定向映射到实际 `packages/types/src/*.ts`，模拟本文待补的出口；未使用接口桩替代本包依赖。Electron 的实际类型声明用于现有 `process.resourcesPath`。

本轮两项均返回退出码 `0`、零诊断；最后一次前端检查包含保存请求字段收敛与过期报告恢复，服务端检查包含写入顺序和与案件同步统一加锁顺序的修正。两轮人工复核另外核对了导入路径、段落/偏移、空页与单页 PDF、逐行修订、锁顺序、长列名和 Word 表格宽度。未运行测试、构建、帮助生成或界面自动化。定向检查不能替代共享路由接线后的全工程检查。

执行目录为仓库父目录；临时配置放在同级 `p10w-typecheck/`，没有提交依赖链接或临时产物。实际执行命令：

```sh
node Lexorder-lw/node_modules/typescript/lib/tsc.js -p p10w-typecheck/tsconfig.server.json --pretty false
node Lexorder-lw/node_modules/typescript/lib/tsc.js -p p10w-typecheck/tsconfig.app.json --pretty false
```

`tsconfig.server.json`：

```json
{
  "compilerOptions": {
    "target": "ES2022", "strict": true, "noEmit": true, "skipLibCheck": true,
    "esModuleInterop": true, "resolveJsonModule": true, "baseUrl": "../Lexorder-lw",
    "paths": { "@legalwork/types/*": ["packages/types/src/*.ts"], "@/*": ["apps/app/src/*"] },
    "module": "NodeNext", "moduleResolution": "NodeNext", "types": ["node", "bun-types", "electron"]
  },
  "include": [
    "../Lexorder-lw/apps/server/src/lexorder/cite-check/workbench-*.ts",
    "../Lexorder-lw/apps/server/src/lexorder/cite-check/marks.ts",
    "../Lexorder-lw/apps/server/src/lexorder/cite-check/export.ts",
    "../Lexorder-lw/packages/types/src/lexorder-cite-workbench.ts",
    "../Lexorder-lw/apps/server/src/document-preparation/pdf-worker.d.ts"
  ]
}
```

`tsconfig.app.json`：

```json
{
  "compilerOptions": {
    "target": "ES2022", "strict": true, "noEmit": true, "skipLibCheck": true,
    "esModuleInterop": true, "resolveJsonModule": true, "baseUrl": "../Lexorder-lw",
    "paths": { "@legalwork/types/*": ["packages/types/src/*.ts"], "@/*": ["apps/app/src/*"] },
    "module": "ESNext", "moduleResolution": "Bundler", "jsx": "react-jsx",
    "lib": ["ES2023", "DOM", "DOM.Iterable"], "types": ["node", "vite/client", "electron"]
  },
  "include": [
    "../Lexorder-lw/apps/app/src/lexorder/cite-check/workbench*.ts",
    "../Lexorder-lw/apps/app/src/lexorder/cite-check/workbench*.tsx",
    "../Lexorder-lw/apps/app/globals.d.ts",
    "../Lexorder-lw/packages/types/src/lexorder-cite-workbench.ts"
  ]
}
```

### 已核对的来源

- 当前仓库的 `AGENTS.md`、本任务单、`registration-points.md` 和 `INTEGRATION-P2/P4/P5/P5C/P6/P11MJ.md`。
- 现有 `cite-check/{service,extract,verify,export,multi-jurisdiction}.ts`、旧面板/客户端、法域 store、JSON store/写锁、PDF 读取器及会话权限路由。
- `apps/server/resources/lexorder/statutes/index.json` 及既有法规库的 `versionId/sourceUrl/status` 合同。只复用已有条文与来源信息，没有新增法律数据或声称重新核验全部法规效力。
- 已通过 GitHub 插件读取老仓库 [LexOrder cn-mainland 0.1.4 citation.toml](https://github.com/zaenzhang/LexOrder/blob/lexorder/electron-main/lexorder/jurisdictions/cn-mainland/versions/0.1.4/citation.toml)，blob `9613f09a7b089a85ddae0f46de1879d1bd9ebdbf`；核对了简称归一与保留原始 UTF-16 位置的设计。本包直接复用 Lexorder-lw 的 TS 提取/核对实现，未搬入 Rust 引擎。

## 十、i18n 静态词条

分别在 `apps/app/src/i18n/locales/zh.ts`、`en.ts` 的 `export default` 对象及 `de.ts` 的 `const de = { ... }` 对象中，接在现有 `lexorder.cite_check.*` 词条后插入下面对应代码。不要在 locale 对象中导入或展开 `workbench-copy.ts`：现有帮助词条解析器只支持既有模板表展开，而且 `workbench-copy.ts` 自身读取 i18n。三个文件都保留静态字符串与同名占位符，每语 119 键。

### zh

```ts
  "lexorder.cite_workbench.open": "打开核引工作屏",
  "lexorder.cite_workbench.title": "核引工作屏",
  "lexorder.cite_workbench.description": "对照文书原文与库内条文，逐条记录律师标记和备注。",
  "lexorder.cite_workbench.close": "关闭",
  "lexorder.cite_workbench.text": "文本",
  "lexorder.cite_workbench.docx": "Word 文档",
  "lexorder.cite_workbench.pdf": "PDF 文档",
  "lexorder.cite_workbench.source": "核对材料",
  "lexorder.cite_workbench.document_title": "文书名称",
  "lexorder.cite_workbench.default_title": "待核对文书",
  "lexorder.cite_workbench.paste": "粘贴文书文字",
  "lexorder.cite_workbench.choose_file": "选择文书",
  "lexorder.cite_workbench.remove_file": "移除所选文书",
  "lexorder.cite_workbench.file_invalid": "请选择与所选类型一致的有效 DOCX 或 PDF 文档。",
  "lexorder.cite_workbench.file_limit": "文件最大 {limit} MiB。",
  "lexorder.cite_workbench.text_limit": "最多核对 {limit} 个字符。",
  "lexorder.cite_workbench.date": "版本核对日期",
  "lexorder.cite_workbench.date_hint": "留空先用案件核对日期，未设置时使用北京时间当天。",
  "lexorder.cite_workbench.start": "核对并打开文书",
  "lexorder.cite_workbench.running": "正在读取并核对…",
  "lexorder.cite_workbench.replace_document": "换一份文书",
  "lexorder.cite_workbench.loading": "正在读取工作屏…",
  "lexorder.cite_workbench.load_error": "无法读取工作屏，请重试。",
  "lexorder.cite_workbench.run_error": "未能完成核对，请检查文书后重试。",
  "lexorder.cite_workbench.mark_error": "标记未保存，请重试。",
  "lexorder.cite_workbench.export_error": "导出未完成，请重试。",
  "lexorder.cite_workbench.refresh": "刷新",
  "lexorder.cite_workbench.empty": "选择文书或粘贴文字后开始核对。",
  "lexorder.cite_workbench.no_references": "所选档案范围内未识别到引用。",
  "lexorder.cite_workbench.progress": "共 {total} 条引用，已标记 {marked} 条，还剩 {remaining} 条。",
  "lexorder.cite_workbench.document": "文书原文",
  "lexorder.cite_workbench.document_extracted": "以下是核对时保存的提取文字。",
  "lexorder.cite_workbench.data_destination": "文书文字和备注保存在当前案件服务器；启用案件元数据同步时随案件同步。当前核对不调用在线模型。",
  "lexorder.cite_workbench.document_unavailable": "尚未保存原文，请重新选择文书或粘贴文字。",
  "lexorder.cite_workbench.references": "引用列表",
  "lexorder.cite_workbench.all": "全部",
  "lexorder.cite_workbench.unmarked": "未标记",
  "lexorder.cite_workbench.confirmed": "确认无误",
  "lexorder.cite_workbench.needs_change": "需修改",
  "lexorder.cite_workbench.uncertain": "存疑",
  "lexorder.cite_workbench.clear_mark": "清除标记",
  "lexorder.cite_workbench.filter": "按律师标记筛选",
  "lexorder.cite_workbench.none_filtered": "当前筛选下没有引用。",
  "lexorder.cite_workbench.choose_reference": "选择一条引用，定位原文并查看核对详情。",
  "lexorder.cite_workbench.reference_number": "第 {number} 条",
  "lexorder.cite_workbench.location": "原文位置",
  "lexorder.cite_workbench.locate": "定位到文书原文",
  "lexorder.cite_workbench.paragraph": "第 {paragraph} 段",
  "lexorder.cite_workbench.page": "第 {page} 页",
  "lexorder.cite_workbench.page_count": "共 {count} 页。",
  "lexorder.cite_workbench.footnotes": "脚注",
  "lexorder.cite_workbench.endnotes": "尾注",
  "lexorder.cite_workbench.location_unavailable": "这条引用的位置无法与保存的原文对应，请对照文书核查。",
  "lexorder.cite_workbench.source_ts": "确定性核对",
  "lexorder.cite_workbench.source_engine": "引擎结果",
  "lexorder.cite_workbench.engine_pending": "引擎接入中",
  "lexorder.cite_workbench.checked_at": "核对时间：{time} · 版本核对日期：{date}",
  "lexorder.cite_workbench.law_found": "法规已入库",
  "lexorder.cite_workbench.law_not_found": "法规未入库",
  "lexorder.cite_workbench.law_unresolved": "法规名称待确认",
  "lexorder.cite_workbench.article_found": "条文存在",
  "lexorder.cite_workbench.article_not_found": "条文未找到",
  "lexorder.cite_workbench.article_unresolved": "条号待确认",
  "lexorder.cite_workbench.not_quoted": "未引用原文",
  "lexorder.cite_workbench.matches": "引文一致",
  "lexorder.cite_workbench.differs": "引文有差异",
  "lexorder.cite_workbench.unavailable": "无法比对原文",
  "lexorder.cite_workbench.not_applicable": "不适用",
  "lexorder.cite_workbench.original": "文稿引文",
  "lexorder.cite_workbench.expected": "库内原文",
  "lexorder.cite_workbench.expected_fragment": "库内原文片段",
  "lexorder.cite_workbench.expected_unavailable": "这条引用暂无可供对照的库内原文。",
  "lexorder.cite_workbench.difference": "差异片段",
  "lexorder.cite_workbench.case_number": "案号",
  "lexorder.cite_workbench.guiding_case": "指导案例",
  "lexorder.cite_workbench.case_unverified": "已识别，待核实",
  "lexorder.cite_workbench.version": "法规版本",
  "lexorder.cite_workbench.version_unknown": "版本待确认",
  "lexorder.cite_workbench.current": "现行有效",
  "lexorder.cite_workbench.historical": "历史版本",
  "lexorder.cite_workbench.not_yet_effective": "尚未施行",
  "lexorder.cite_workbench.unknown": "效力待确认",
  "lexorder.cite_workbench.version_as_of": "核对日状态：{status}",
  "lexorder.cite_workbench.effective_from": "自 {date} 施行",
  "lexorder.cite_workbench.effective_to": "至 {date} 前有效",
  "lexorder.cite_workbench.official_source": "打开官方来源",
  "lexorder.cite_workbench.draft": "法条库数据为草稿",
  "lexorder.cite_workbench.relevance": "论点支持：待律师判断",
  "lexorder.cite_workbench.lawyer_mark": "律师标记",
  "lexorder.cite_workbench.note": "备注",
  "lexorder.cite_workbench.note_placeholder": "记录需修改的内容或存疑原因",
  "lexorder.cite_workbench.note_hint": "备注在停止输入或离开输入框后自动保存。",
  "lexorder.cite_workbench.save_note": "保存备注",
  "lexorder.cite_workbench.saving": "正在保存…",
  "lexorder.cite_workbench.saving_all": "正在保存 {count} 条标记或备注…",
  "lexorder.cite_workbench.unsaved_count": "还有 {count} 条标记或备注尚未保存。",
  "lexorder.cite_workbench.saved": "已保存",
  "lexorder.cite_workbench.dirty": "备注尚未保存",
  "lexorder.cite_workbench.retry": "重试保存",
  "lexorder.cite_workbench.retry_latest": "按最新记录保存本处编辑",
  "lexorder.cite_workbench.revisions": "修订记录（{count}）",
  "lexorder.cite_workbench.no_revisions": "这条引用还没有修订记录。",
  "lexorder.cite_workbench.actor_lawyer": "律师点击",
  "lexorder.cite_workbench.actor_assistant": "助手按律师指示",
  "lexorder.cite_workbench.prior": "修改前",
  "lexorder.cite_workbench.after": "修改后",
  "lexorder.cite_workbench.no_note": "无备注",
  "lexorder.cite_workbench.export_word": "导出 Word",
  "lexorder.cite_workbench.export_excel": "导出 Excel",
  "lexorder.cite_workbench.exporting": "正在导出…",
  "lexorder.cite_workbench.export_saved": "导出的清单包含全部引用及已保存的律师标记、备注。",
  "lexorder.cite_workbench.previous": "上一页",
  "lexorder.cite_workbench.next": "下一页",
  "lexorder.cite_workbench.range": "第 {first}–{last} 条，共 {total} 条",
  "lexorder.cite_workbench.stale": "记录已在另一处更新；本处备注保留，请刷新后重试。",
  "lexorder.cite_workbench.document_changed": "这份文书已在另一处重新核对。本处未保存备注仍保留，请复制备注后重新打开最新工作屏。",
  "lexorder.cite_workbench.detached_title": "上份结果未保存编辑",
  "lexorder.cite_workbench.detached_description": "文书已更新，以下旧标记和备注没有套用到新结果。内容仅在本窗口临时保留；点击文字可全选复制，请在关闭引文核对面板、离开案件或关闭应用前另行保存。",
  "lexorder.cite_workbench.detached_copy": "可复制的旧标记和备注",
```

### en

```ts
  "lexorder.cite_workbench.open": "Open citation workbench",
  "lexorder.cite_workbench.title": "Citation workbench",
  "lexorder.cite_workbench.description": "Compare the document with the statute library and record the lawyer's assessment and notes for each citation.",
  "lexorder.cite_workbench.close": "Close",
  "lexorder.cite_workbench.text": "Text",
  "lexorder.cite_workbench.docx": "Word document",
  "lexorder.cite_workbench.pdf": "PDF document",
  "lexorder.cite_workbench.source": "Document to check",
  "lexorder.cite_workbench.document_title": "Document title",
  "lexorder.cite_workbench.default_title": "Document to review",
  "lexorder.cite_workbench.paste": "Paste document text",
  "lexorder.cite_workbench.choose_file": "Choose document",
  "lexorder.cite_workbench.remove_file": "Remove selected document",
  "lexorder.cite_workbench.file_invalid": "Choose a valid DOCX or PDF document that matches the selected file type.",
  "lexorder.cite_workbench.file_limit": "Maximum file size: {limit} MiB.",
  "lexorder.cite_workbench.text_limit": "Check up to {limit} characters at a time.",
  "lexorder.cite_workbench.date": "Date for checking applicable versions",
  "lexorder.cite_workbench.date_hint": "Leave blank to use the case's review date, or today's date in Beijing if none is set.",
  "lexorder.cite_workbench.start": "Check and open document",
  "lexorder.cite_workbench.running": "Reading and checking…",
  "lexorder.cite_workbench.replace_document": "Choose another document",
  "lexorder.cite_workbench.loading": "Loading workbench…",
  "lexorder.cite_workbench.load_error": "Could not load the workbench. Please try again.",
  "lexorder.cite_workbench.run_error": "The check could not be completed. Review the document and try again.",
  "lexorder.cite_workbench.mark_error": "The assessment was not saved. Please try again.",
  "lexorder.cite_workbench.export_error": "The export did not finish. Please try again.",
  "lexorder.cite_workbench.refresh": "Refresh",
  "lexorder.cite_workbench.empty": "Choose a document or paste text to start checking.",
  "lexorder.cite_workbench.no_references": "No citations were identified within the selected jurisdiction profiles.",
  "lexorder.cite_workbench.progress": "{total} citations in total; {marked} assessed, {remaining} remaining.",
  "lexorder.cite_workbench.document": "Document text",
  "lexorder.cite_workbench.document_extracted": "This is the extracted text saved when the check was run.",
  "lexorder.cite_workbench.data_destination": "Document text and notes are stored on the current case server and are included in case synchronization when metadata sync is enabled. This check does not use online models.",
  "lexorder.cite_workbench.document_unavailable": "No document text has been saved. Choose the document again or paste its text.",
  "lexorder.cite_workbench.references": "Citations",
  "lexorder.cite_workbench.all": "All",
  "lexorder.cite_workbench.unmarked": "Not assessed",
  "lexorder.cite_workbench.confirmed": "Confirmed correct",
  "lexorder.cite_workbench.needs_change": "Needs correction",
  "lexorder.cite_workbench.uncertain": "Uncertain",
  "lexorder.cite_workbench.clear_mark": "Clear assessment",
  "lexorder.cite_workbench.filter": "Filter by lawyer's assessment",
  "lexorder.cite_workbench.none_filtered": "No citations match the current filter.",
  "lexorder.cite_workbench.choose_reference": "Select a citation to locate it in the document and view the check details.",
  "lexorder.cite_workbench.reference_number": "Citation {number}",
  "lexorder.cite_workbench.location": "Location in document",
  "lexorder.cite_workbench.locate": "Locate in document",
  "lexorder.cite_workbench.paragraph": "Paragraph {paragraph}",
  "lexorder.cite_workbench.page": "Page {page}",
  "lexorder.cite_workbench.page_count": "{count} pages in total.",
  "lexorder.cite_workbench.footnotes": "Footnotes",
  "lexorder.cite_workbench.endnotes": "Endnotes",
  "lexorder.cite_workbench.location_unavailable": "This citation's location could not be matched to the saved text. Please check the document.",
  "lexorder.cite_workbench.source_ts": "Deterministic check",
  "lexorder.cite_workbench.source_engine": "Engine result",
  "lexorder.cite_workbench.engine_pending": "Engine integration in progress",
  "lexorder.cite_workbench.checked_at": "Checked: {time} · Version review date: {date}",
  "lexorder.cite_workbench.law_found": "Law found in library",
  "lexorder.cite_workbench.law_not_found": "Law not in library",
  "lexorder.cite_workbench.law_unresolved": "Law name needs confirmation",
  "lexorder.cite_workbench.article_found": "Provision found",
  "lexorder.cite_workbench.article_not_found": "Provision not found",
  "lexorder.cite_workbench.article_unresolved": "Provision number needs confirmation",
  "lexorder.cite_workbench.not_quoted": "No wording quoted",
  "lexorder.cite_workbench.matches": "Quoted wording matches",
  "lexorder.cite_workbench.differs": "Quoted wording differs",
  "lexorder.cite_workbench.unavailable": "Cannot compare the wording",
  "lexorder.cite_workbench.not_applicable": "Not applicable",
  "lexorder.cite_workbench.original": "Quotation in document",
  "lexorder.cite_workbench.expected": "Text in statute library",
  "lexorder.cite_workbench.expected_fragment": "Library text excerpt",
  "lexorder.cite_workbench.expected_unavailable": "No library text is available for comparison with this citation.",
  "lexorder.cite_workbench.difference": "Differing passages",
  "lexorder.cite_workbench.case_number": "Case number",
  "lexorder.cite_workbench.guiding_case": "Guiding case",
  "lexorder.cite_workbench.case_unverified": "Identified; verification pending",
  "lexorder.cite_workbench.version": "Statute version",
  "lexorder.cite_workbench.version_unknown": "Version needs confirmation",
  "lexorder.cite_workbench.current": "Currently in force",
  "lexorder.cite_workbench.historical": "Historical version",
  "lexorder.cite_workbench.not_yet_effective": "Not yet in force",
  "lexorder.cite_workbench.unknown": "Validity needs confirmation",
  "lexorder.cite_workbench.version_as_of": "Status on review date: {status}",
  "lexorder.cite_workbench.effective_from": "Effective from {date}",
  "lexorder.cite_workbench.effective_to": "Effective until, but not including, {date}",
  "lexorder.cite_workbench.official_source": "Open official source",
  "lexorder.cite_workbench.draft": "Statute library data is a draft",
  "lexorder.cite_workbench.relevance": "Support for the argument: for the lawyer to assess",
  "lexorder.cite_workbench.lawyer_mark": "Lawyer's assessment",
  "lexorder.cite_workbench.note": "Notes",
  "lexorder.cite_workbench.note_placeholder": "Describe the required correction or reason for doubt",
  "lexorder.cite_workbench.note_hint": "Notes are saved automatically when you stop typing or leave the field.",
  "lexorder.cite_workbench.save_note": "Save notes",
  "lexorder.cite_workbench.saving": "Saving…",
  "lexorder.cite_workbench.saving_all": "Saving {count} assessments or notes…",
  "lexorder.cite_workbench.unsaved_count": "{count} assessments or notes have not been saved yet.",
  "lexorder.cite_workbench.saved": "Saved",
  "lexorder.cite_workbench.dirty": "Notes not yet saved",
  "lexorder.cite_workbench.retry": "Retry saving",
  "lexorder.cite_workbench.retry_latest": "Save these edits using the latest record",
  "lexorder.cite_workbench.revisions": "Revision history ({count})",
  "lexorder.cite_workbench.no_revisions": "This citation has no revisions yet.",
  "lexorder.cite_workbench.actor_lawyer": "Lawyer click",
  "lexorder.cite_workbench.actor_assistant": "Assistant acting on the lawyer's instructions",
  "lexorder.cite_workbench.prior": "Before change",
  "lexorder.cite_workbench.after": "After change",
  "lexorder.cite_workbench.no_note": "No notes",
  "lexorder.cite_workbench.export_word": "Export Word",
  "lexorder.cite_workbench.export_excel": "Export Excel",
  "lexorder.cite_workbench.exporting": "Exporting…",
  "lexorder.cite_workbench.export_saved": "The exported checklist includes all citations and the saved lawyer assessments and notes.",
  "lexorder.cite_workbench.previous": "Previous page",
  "lexorder.cite_workbench.next": "Next page",
  "lexorder.cite_workbench.range": "Citations {first}–{last} of {total}",
  "lexorder.cite_workbench.stale": "This record was updated elsewhere. Your local notes are preserved; refresh and try again.",
  "lexorder.cite_workbench.document_changed": "This document was checked again elsewhere. Your unsaved notes are preserved here. Copy them before reopening the latest workbench result.",
  "lexorder.cite_workbench.detached_title": "Unsaved edits from the previous result",
  "lexorder.cite_workbench.detached_description": "The document has changed. The previous assessments and notes below were not applied to the new result. They are kept temporarily in this window only. Click the text to select it all for copying, and save it elsewhere before closing the citation check panel, leaving the case or closing the app.",
  "lexorder.cite_workbench.detached_copy": "Previous assessments and notes to copy",
```

### de

```ts
  "lexorder.cite_workbench.open": "Zitierprüfung öffnen",
  "lexorder.cite_workbench.title": "Zitierprüfung",
  "lexorder.cite_workbench.description": "Vergleichen Sie das Dokument mit den Vorschriften in der Gesetzesbibliothek und halten Sie für jede Fundstelle die anwaltliche Bewertung und Anmerkungen fest.",
  "lexorder.cite_workbench.close": "Schließen",
  "lexorder.cite_workbench.text": "Text",
  "lexorder.cite_workbench.docx": "Word-Dokument",
  "lexorder.cite_workbench.pdf": "PDF-Dokument",
  "lexorder.cite_workbench.source": "Zu prüfendes Dokument",
  "lexorder.cite_workbench.document_title": "Dokumentname",
  "lexorder.cite_workbench.default_title": "Zu prüfendes Dokument",
  "lexorder.cite_workbench.paste": "Dokumenttext einfügen",
  "lexorder.cite_workbench.choose_file": "Dokument auswählen",
  "lexorder.cite_workbench.remove_file": "Ausgewähltes Dokument entfernen",
  "lexorder.cite_workbench.file_invalid": "Wählen Sie ein gültiges DOCX- oder PDF-Dokument aus, das dem ausgewählten Dateityp entspricht.",
  "lexorder.cite_workbench.file_limit": "Maximale Dateigröße: {limit} MiB.",
  "lexorder.cite_workbench.text_limit": "Sie können bis zu {limit} Zeichen gleichzeitig prüfen.",
  "lexorder.cite_workbench.date": "Stichtag für die Fassungsprüfung",
  "lexorder.cite_workbench.date_hint": "Lassen Sie das Feld leer, um den Prüfungsstichtag der Akte zu verwenden. Ist keiner festgelegt, wird das heutige Datum in Peking verwendet.",
  "lexorder.cite_workbench.start": "Dokument prüfen und öffnen",
  "lexorder.cite_workbench.running": "Dokument wird gelesen und geprüft…",
  "lexorder.cite_workbench.replace_document": "Anderes Dokument auswählen",
  "lexorder.cite_workbench.loading": "Zitierprüfung wird geladen…",
  "lexorder.cite_workbench.load_error": "Die Zitierprüfung konnte nicht geladen werden. Versuchen Sie es erneut.",
  "lexorder.cite_workbench.run_error": "Die Prüfung konnte nicht abgeschlossen werden. Überprüfen Sie das Dokument und versuchen Sie es erneut.",
  "lexorder.cite_workbench.mark_error": "Die Bewertung wurde nicht gespeichert. Versuchen Sie es erneut.",
  "lexorder.cite_workbench.export_error": "Der Export wurde nicht abgeschlossen. Versuchen Sie es erneut.",
  "lexorder.cite_workbench.refresh": "Aktualisieren",
  "lexorder.cite_workbench.empty": "Wählen Sie ein Dokument aus oder fügen Sie Text ein, um die Prüfung zu starten.",
  "lexorder.cite_workbench.no_references": "Innerhalb der ausgewählten Rechtsordnungsprofile wurden keine Fundstellen erkannt.",
  "lexorder.cite_workbench.progress": "Insgesamt {total} Fundstellen: {marked} bewertet, {remaining} verbleibend.",
  "lexorder.cite_workbench.document": "Dokumenttext",
  "lexorder.cite_workbench.document_extracted": "Dies ist der bei der Prüfung gespeicherte extrahierte Text.",
  "lexorder.cite_workbench.data_destination": "Dokumenttext und Anmerkungen werden auf dem Server der aktuellen Akte gespeichert. Bei aktivierter Metadatensynchronisierung werden sie mit der Akte synchronisiert. Diese Prüfung verwendet keine Online-Modelle.",
  "lexorder.cite_workbench.document_unavailable": "Es wurde noch kein Dokumenttext gespeichert. Wählen Sie das Dokument erneut aus oder fügen Sie den Text ein.",
  "lexorder.cite_workbench.references": "Fundstellen",
  "lexorder.cite_workbench.all": "Alle",
  "lexorder.cite_workbench.unmarked": "Noch nicht bewertet",
  "lexorder.cite_workbench.confirmed": "Als korrekt bestätigt",
  "lexorder.cite_workbench.needs_change": "Korrektur erforderlich",
  "lexorder.cite_workbench.uncertain": "Zweifelhaft",
  "lexorder.cite_workbench.clear_mark": "Bewertung entfernen",
  "lexorder.cite_workbench.filter": "Nach anwaltlicher Bewertung filtern",
  "lexorder.cite_workbench.none_filtered": "Keine Fundstellen entsprechen dem aktuellen Filter.",
  "lexorder.cite_workbench.choose_reference": "Wählen Sie eine Fundstelle aus, um zur Textstelle im Dokument zu springen und die Prüfergebnisse anzuzeigen.",
  "lexorder.cite_workbench.reference_number": "Fundstelle {number}",
  "lexorder.cite_workbench.location": "Position im Dokument",
  "lexorder.cite_workbench.locate": "Im Dokument anzeigen",
  "lexorder.cite_workbench.paragraph": "Absatz {paragraph}",
  "lexorder.cite_workbench.page": "Seite {page}",
  "lexorder.cite_workbench.page_count": "Insgesamt {count} Seiten.",
  "lexorder.cite_workbench.footnotes": "Fußnoten",
  "lexorder.cite_workbench.endnotes": "Endnoten",
  "lexorder.cite_workbench.location_unavailable": "Die Position dieser Fundstelle konnte dem gespeicherten Text nicht zugeordnet werden. Prüfen Sie das Dokument.",
  "lexorder.cite_workbench.source_ts": "Deterministische Prüfung",
  "lexorder.cite_workbench.source_engine": "Ergebnis des Prüfmoduls",
  "lexorder.cite_workbench.engine_pending": "Prüfmodul wird angebunden",
  "lexorder.cite_workbench.checked_at": "Geprüft: {time} · Stichtag der Fassungsprüfung: {date}",
  "lexorder.cite_workbench.law_found": "Gesetz in der Bibliothek vorhanden",
  "lexorder.cite_workbench.law_not_found": "Gesetz nicht in der Bibliothek vorhanden",
  "lexorder.cite_workbench.law_unresolved": "Gesetzesbezeichnung zu klären",
  "lexorder.cite_workbench.article_found": "Vorschrift vorhanden",
  "lexorder.cite_workbench.article_not_found": "Vorschrift nicht gefunden",
  "lexorder.cite_workbench.article_unresolved": "Nummer der Vorschrift zu klären",
  "lexorder.cite_workbench.not_quoted": "Kein Wortlaut zitiert",
  "lexorder.cite_workbench.matches": "Zitierter Wortlaut stimmt überein",
  "lexorder.cite_workbench.differs": "Zitierter Wortlaut weicht ab",
  "lexorder.cite_workbench.unavailable": "Wortlautvergleich nicht möglich",
  "lexorder.cite_workbench.not_applicable": "Nicht anwendbar",
  "lexorder.cite_workbench.original": "Zitat im Dokument",
  "lexorder.cite_workbench.expected": "Wortlaut in der Gesetzesbibliothek",
  "lexorder.cite_workbench.expected_fragment": "Wortlautauszug aus der Gesetzesbibliothek",
  "lexorder.cite_workbench.expected_unavailable": "Für diese Fundstelle steht kein Wortlaut aus der Bibliothek zum Vergleich zur Verfügung.",
  "lexorder.cite_workbench.difference": "Abweichende Textstellen",
  "lexorder.cite_workbench.case_number": "Aktenzeichen",
  "lexorder.cite_workbench.guiding_case": "Leitentscheidung",
  "lexorder.cite_workbench.case_unverified": "Erkannt; Überprüfung ausstehend",
  "lexorder.cite_workbench.version": "Gesetzesfassung",
  "lexorder.cite_workbench.version_unknown": "Fassung zu klären",
  "lexorder.cite_workbench.current": "Derzeit in Kraft",
  "lexorder.cite_workbench.historical": "Historische Fassung",
  "lexorder.cite_workbench.not_yet_effective": "Noch nicht in Kraft",
  "lexorder.cite_workbench.unknown": "Geltung zu klären",
  "lexorder.cite_workbench.version_as_of": "Status am Prüfungsstichtag: {status}",
  "lexorder.cite_workbench.effective_from": "In Kraft ab {date}",
  "lexorder.cite_workbench.effective_to": "Gültig bis vor dem {date}",
  "lexorder.cite_workbench.official_source": "Amtliche Quelle öffnen",
  "lexorder.cite_workbench.draft": "Die Daten der Gesetzesbibliothek sind als Entwurf gekennzeichnet",
  "lexorder.cite_workbench.relevance": "Eignung zur Begründung: anwaltlich zu beurteilen",
  "lexorder.cite_workbench.lawyer_mark": "Anwaltliche Bewertung",
  "lexorder.cite_workbench.note": "Anmerkungen",
  "lexorder.cite_workbench.note_placeholder": "Beschreiben Sie die erforderliche Korrektur oder den Grund für Ihre Zweifel",
  "lexorder.cite_workbench.note_hint": "Anmerkungen werden automatisch gespeichert, sobald Sie nicht mehr tippen oder das Eingabefeld verlassen.",
  "lexorder.cite_workbench.save_note": "Anmerkungen speichern",
  "lexorder.cite_workbench.saving": "Wird gespeichert…",
  "lexorder.cite_workbench.saving_all": "{count} Bewertungen oder Anmerkungen werden gespeichert…",
  "lexorder.cite_workbench.unsaved_count": "{count} Bewertungen oder Anmerkungen sind noch nicht gespeichert.",
  "lexorder.cite_workbench.saved": "Gespeichert",
  "lexorder.cite_workbench.dirty": "Anmerkungen noch nicht gespeichert",
  "lexorder.cite_workbench.retry": "Erneut speichern",
  "lexorder.cite_workbench.retry_latest": "Lokale Änderungen auf Grundlage des neuesten Datensatzes speichern",
  "lexorder.cite_workbench.revisions": "Änderungsverlauf ({count})",
  "lexorder.cite_workbench.no_revisions": "Für diese Fundstelle sind noch keine Änderungen verzeichnet.",
  "lexorder.cite_workbench.actor_lawyer": "Anwaltlicher Klick",
  "lexorder.cite_workbench.actor_assistant": "Assistent gemäß anwaltlicher Anweisung",
  "lexorder.cite_workbench.prior": "Vor der Änderung",
  "lexorder.cite_workbench.after": "Nach der Änderung",
  "lexorder.cite_workbench.no_note": "Keine Anmerkungen",
  "lexorder.cite_workbench.export_word": "Als Word exportieren",
  "lexorder.cite_workbench.export_excel": "Als Excel exportieren",
  "lexorder.cite_workbench.exporting": "Wird exportiert…",
  "lexorder.cite_workbench.export_saved": "Die exportierte Prüfliste enthält sämtliche Fundstellen sowie die gespeicherten anwaltlichen Bewertungen und Anmerkungen.",
  "lexorder.cite_workbench.previous": "Vorherige Seite",
  "lexorder.cite_workbench.next": "Nächste Seite",
  "lexorder.cite_workbench.range": "Fundstellen {first} bis {last} von {total}",
  "lexorder.cite_workbench.stale": "Dieser Datensatz wurde an anderer Stelle aktualisiert. Ihre lokalen Anmerkungen bleiben erhalten. Aktualisieren Sie die Ansicht und versuchen Sie es erneut.",
  "lexorder.cite_workbench.document_changed": "Dieses Dokument wurde an anderer Stelle erneut geprüft. Ihre hier noch nicht gespeicherten Anmerkungen bleiben erhalten. Kopieren Sie diese, bevor Sie das neueste Ergebnis in der Zitierprüfung öffnen.",
  "lexorder.cite_workbench.detached_title": "Ungespeicherte Änderungen am vorherigen Ergebnis",
  "lexorder.cite_workbench.detached_description": "Das Dokument wurde aktualisiert. Die folgenden bisherigen Bewertungen und Anmerkungen wurden nicht auf das neue Ergebnis übertragen. Sie werden nur vorübergehend in diesem Fenster aufbewahrt. Klicken Sie auf den Text, um ihn vollständig zum Kopieren auszuwählen. Speichern Sie ihn an anderer Stelle, bevor Sie das Fenster zur Zitierprüfung schließen, die Akte verlassen oder die Anwendung schließen.",
  "lexorder.cite_workbench.detached_copy": "Bisherige Bewertungen und Anmerkungen zum Kopieren",
```
