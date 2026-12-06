# LW-P7B-R · 个人信息脱敏接入

本包严格只新增文件。下列接线由集成者统一合入既有入口；本包没有修改路由、工具、设置、i18n、共享出口或应用启动代码。基线为 `main@ae41daef93608c15448f3e1ad0f6661b3e631ecf`，引用均为仓库相对路径。

## 1. 共享类型出口

在 `packages/types/package.json` 的 `exports` 内，紧接现有 `./lexorder-evidence` 加入：

```json
"./lexorder-redaction": "./src/lexorder-redaction.ts"
```

新共享文件只有类型声明。服务端的请求/持久化校验在 `redaction/schema.ts`，不用在现有 `lexorder/schema.ts` 增加运行时导出，也不需要新增 bundle 命令。沿用服务端既有 `pdfjs-dist@6.3.289`、`@napi-rs/canvas`、`pdf-lib`、`fflate`、`@xmldom/xmldom`、`zod` 及 OpenCode client；不改依赖与锁文件。

## 2. 服务端路由

### 2.1 注入现有 OCR 管理器

在 `apps/server/src/routes/lexorder.ts` 的 import 区加入：

```ts
import type { OcrManager } from "../ocr/manager.js";
import { OcrError } from "../ocr/types.js";
import { workspaceEngineLocation } from "../engine-client.js";
import { createRedactionNameModelCatalog } from "../lexorder/redaction/name-model.js";
import {
  applyRedaction, previewRedaction, readRedactionOptions, restoreRedaction,
  type RedactionDependencies,
} from "../lexorder/redaction/service.js";
import {
  REDACTION_MAX_REQUEST_BYTES, RedactionApplyRequestSchema,
  RedactionPreviewRequestSchema, RedactionRestoreRequestSchema,
} from "../lexorder/redaction/schema.js";
```

`createEngineClient`、`getWorkspaceEngineSession`、`isInternalSession`、`ApiError`、`z` 已在本文件导入，不重复导入。`workspaceEngineLocation` 也可合并进现有同源导入。

在现有 `type RouteOptions` 中增加：

```ts
  redactionOcr: OcrManager;
```

在 `apps/server/src/server.ts` 的 `registerLexorderRoutes({ ... })` 调用中，紧接 `routes, config, ...` 增加：

```ts
    redactionOcr: ocr,
```

这里的 `ocr` 是该作用域已存在、也传给 `registerOcrRoutes` 的管理器；不要另建实例或另存 OCR 凭据。

### 2.2 四个案件路由

在 `registerLexorderRoutes` 内，`workspaceRoute` 定义之后、现有案件路由登记区域加入以下完整代码。继续使用现有 viewer/collaborator、只读模式和 no-store 响应。案件和会话权限沿用现有框架，不添加新审批流程。

```ts
  function assertRedactionWorkspace(ctx: RequestContext, workspace: WorkspaceInfo) {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== workspace.id) {
      throw new ApiError(403, "lexorder_redaction_workspace", "请在当前案件中使用脱敏工具。");
    }
  }
  const redactionSessionId = z.string().min(1).max(200).optional();
  async function withRedactionServices<T>(
    ctx: RequestContext,
    workspace: WorkspaceInfo,
    requestedSessionId: string | undefined,
    action: (dependencies: RedactionDependencies) => Promise<T>,
  ): Promise<T> {
    assertRedactionWorkspace(ctx, workspace);
    const sessionId = redactionSessionId.parse(requestedSessionId);
    if (ctx.agentAccess && sessionId && sessionId !== ctx.agentAccess.sessionId) {
      throw new ApiError(403, "lexorder_redaction_session", "名称识别须使用当前案件对话。");
    }
    let nameModels: RedactionDependencies["nameModels"];
    if (sessionId) {
      const client = createEngineClient(config, workspace);
      const session = await getWorkspaceEngineSession(client, workspace, sessionId, ctx.request.signal);
      if (isInternalSession(session)) throw new ApiError(404, "session_not_found", "找不到该对话。");
      nameModels = createRedactionNameModelCatalog(client, workspaceEngineLocation(workspace), session);
    } else {
      // 无引擎连接仍可用名单/号码规则。选定模型后的失败不会降级换模型。
      try {
        nameModels = createRedactionNameModelCatalog(createEngineClient(config, workspace), workspaceEngineLocation(workspace));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "opencode_unavailable") throw error;
      }
    }
    const ocrService = await options.redactionOcr.service();
    try {
      const view = await options.redactionOcr.view(config.readOnly);
      const ocrDestinations = ocrService.listEngines().map(engine => {
        const configured = view.engines.find(item => item.id === engine.id);
        let destination = engine.execution === "local" ? "当前服务设备" : engine.label;
        if (configured?.endpoint) {
          try { destination = new URL(configured.endpoint).origin; } catch { destination = engine.label; }
        }
        return { id: engine.id, label: engine.label, execution: engine.execution,
          destination, model: engine.model, regions: engine.regions };
      });
      return await action({ nameModels, ocr: ocrService, ocrDestinations });
    } finally { ocrService.close(); }
  }
  async function redactionResponse<T>(action: () => Promise<T>): Promise<T> {
    try { return await action(); }
    catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof OcrError) throw new ApiError(422, "lexorder_redaction_ocr", "OCR 未完成：" + error.message);
      if (error instanceof z.ZodError) throw new ApiError(400, "lexorder_redaction_input", "脱敏数据格式不正确，请重新识别材料。", { issues: error.issues });
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new ApiError(422, "lexorder_redaction_document", error instanceof Error ? error.message : "材料处理未完成，请核对文件格式后重试。");
    }
  }
  workspaceRoute("GET", "redaction/options", (ctx, workspace) => redactionResponse(() =>
    withRedactionServices(ctx, workspace, ctx.url.searchParams.get("sessionId") || undefined,
      dependencies => readRedactionOptions(workspace, dependencies, ctx.request.signal))));
  workspaceRoute("POST", "redaction/preview", async (ctx, workspace) => redactionResponse(async () => {
    const request = await input(ctx, RedactionPreviewRequestSchema);
    return withRedactionServices(ctx, workspace, request.sessionId,
      dependencies => previewRedaction(workspace, request, dependencies, ctx.request.signal));
  }));
  workspaceRoute("POST", "redaction/apply", async (ctx, workspace) => redactionResponse(async () => {
    assertRedactionWorkspace(ctx, workspace);
    return applyRedaction(workspace, await input(ctx, RedactionApplyRequestSchema, REDACTION_MAX_REQUEST_BYTES), ctx.request.signal);
  }));
  workspaceRoute("POST", "redaction/restore", async (ctx, workspace) => redactionResponse(async () => {
    assertRedactionWorkspace(ctx, workspace);
    return restoreRedaction(workspace, await input(ctx, RedactionRestoreRequestSchema), ctx.request.signal);
  }));
```

GET 只列可选模型和历史批次；不会把材料交给模型。默认名称识别只用案件名单与规则，默认 OCR 仅选本地且支持坐标的引擎。用户可直接选择已配置的远程名称/OCR服务，界面事前显示目的地，不弹确认、不加白名单或审批。某个已选服务失败时不偷偷换供应商。

模型通过现有 OpenCode 连接的 `session.generate` 请求返回文字；不把原对话历史拼进名称识别请求。临时会话禁止工具，并在请求结束删除，原案件对话不追加材料。仅在设置明确提供 loopback `baseURL` 时标为本地；未公开端点的供应商显示名称及「地址由引擎管理」。这里的本地指引擎/服务所在设备，连接远端服务时不等于用户电脑。

在 `packages/types/src/session-visibility.ts` 的 `isInternalSession` 中，将现有 `metadata.legalworkInternal` 比较增加一个分支，避免短暂显示该专用会话：

```ts
    || "legalworkInternal" in metadata && (
      metadata.legalworkInternal === LEGALMEMORY_INTERNAL_SESSION
      || metadata.legalworkInternal === WORKDAY_INTERNAL_SESSION
      || metadata.legalworkInternal === "lexorder-redaction"
    );
```

保留前面的 `legalworkReviewWorker` 条件。这里只控制展示，不替代会话权限检查。

## 3. 工具 `lexorder_redact`

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 的 import 区加入：

```ts
import {
  RedactionApplyRequestSchema, RedactionPreviewRequestSchema, RedactionRestoreRequestSchema,
} from "../lexorder/redaction/schema.js";
```

在 `matterOperation` 等输入定义旁增加：

```ts
const redactionOperation = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("options") }),
  z.strictObject({ operation: z.literal("preview"), input: RedactionPreviewRequestSchema }),
  z.strictObject({ operation: z.literal("apply"), input: RedactionApplyRequestSchema }),
  z.strictObject({ operation: z.literal("restore"), input: RedactionRestoreRequestSchema }),
]);
```

在现有 `ctx.tool.transform(editor => { ... })` 回调中添加：

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_redact",
        description: "对本案一份或一批 TXT/Markdown、DOCX、PDF 生成脱敏副本。先用 options 查看名称与OCR目的地，使用远程服务时先把目的地展示给用户；preview返回候选与同主体代称，apply提交全部候选的选择，restore按批次还原为新副本。原件不变；映射表和私有原始快照仍可还原，结果不能称为不可逆匿名化。展示返回的warnings和副本路径。",
        schema: redactionOperation,
        permission: "domain",
        execute: (operation, context) => toolResult(async () => {
          const base = await casePath(context) + "/redaction";
          if (operation.operation === "options") {
            const query = context.sessionID ? "?sessionId=" + encodeURIComponent(context.sessionID) : "";
            return request("GET", base + "/options" + query, undefined, context, 60_000);
          }
          if (operation.operation === "preview") {
            const result = await request("POST", base + "/preview", {
              ...operation.input, sessionId: context.sessionID,
            }, context, 30 * 60_000);
            if (!result.ok) return result;
            const preview = z.object({ previewId: z.string(), mapRevision: z.number(),
              documents: z.array(z.object({ id: z.string(), path: z.string(), format: z.string(), warnings: z.array(z.string()) })),
              candidates: z.array(z.unknown()), destinations: z.array(z.unknown()), warnings: z.array(z.string()),
            }).parse(result.referenceData);
            // 不把整份原文重复送回聊天；候选包含后续apply所需的原文、位置、mappingId和代称。
            return { ok: true, referenceData: preview };
          }
          return request("POST", base + "/" + operation.operation, operation.input, context, 30 * 60_000);
        }),
      }));
```

在 `apps/server/src/wiki/agent-access.ts` 的 `workspaceToolPath` 内，现有 `if (lexorder)` 块、`const allowed` 之前插入：

```ts
    if (route === "redaction/options") return method === "GET" ? decodeURIComponent(lexorder[1]) : null;
    if (["redaction/preview", "redaction/apply", "redaction/restore"].includes(route))
      return method === "POST" ? decodeURIComponent(lexorder[1]) : null;
```

不要改已有其他路由分支，保持既有调用人/工作区绑定。`apply` 对遗漏、重复、未知候选以及同主体不一致代称均返回错误，工具不能用省略候选实现自动全选。

## 4. 前端入口与长请求

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 的 import 区加入：

```tsx
import { RedactionButton } from "@/lexorder/redaction/redaction-preview";
```

在现有 `EvidenceButton` 后、同一案件操作区加入：

```tsx
<RedactionButton key={`redaction:${workspaceId}`} client={client} workspaceId={workspaceId} onOpenFile={props.onOpenFile} />
```

在 `apps/app/src/react-app/domains/session/surface/session-surface.tsx` 同时提供当前对话模型入口，导入同一组件。`resolvePathOpenTarget` 和 `toast` 已有导入；将现有包裹 `CiteCheckButton` 的 `chatWorkspace === "project" && !props.assistantDate` 整块替换为：

```tsx
{chatWorkspace === "project" && !props.assistantDate && (
  <div className="flex shrink-0 justify-end gap-2 px-4 pt-2 md:px-8">
    <CiteCheckButton
      key={`${props.workspaceId}:${props.sessionId}`}
      client={props.client}
      workspaceId={props.workspaceId}
      sessionId={props.sessionId}
      label={t("lexorder.cite_check.open")}
    />
    {props.onOpenTarget && (
      <RedactionButton
        key={`redaction:${props.workspaceId}:${props.sessionId}`}
        client={props.client}
        workspaceId={props.workspaceId}
        sessionId={props.sessionId}
        onOpenFile={entry => {
          const target = resolvePathOpenTarget(entry.path, [], "lexorder-redaction");
          if (!target) {
            toast.error("无法打开该副本，请从案件文件列表打开。");
            return;
          }
          props.onOpenTarget?.(target, undefined, props.sessionId);
        }}
      />
    )}
  </div>
)}
```

这里使用实际存在的 `onOpenTarget` 打开材料；传入空文件候选数组，避免按聊天文件名后缀错误匹配另一份副本。没有文件打开回调时不显示对话入口，案件首页入口保持可用。

在 `apps/app/src/app/lib/legalwork-server.ts` 的 `lexorder` 方法内保留原有长请求条件，并新增脱敏匹配：

```ts
    lexorder: <T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal } = {}) =>
      requestJson<T>(baseUrl, "/lexorder" + path, {
        token, hostToken, ...options,
        ...(path === "/ledger/import" || /^\/workspaces\/[^/]+\/redaction\/(?:preview|apply|restore)$/.test(path)
          ? { timeoutMs: 0 } : {}),
      }),
```

取消仍由 `AbortSignal` 传递，其他 API 保持现有默认超时。没有新 i18n 修改需求：本包全部界面文字为中文，使用既有 Base UI 组件与 `--lw-*` 变量。

## 5. 中文帮助接入

新手册为 `docs/user-guide-zh/13-redaction.md`。主线 `scripts/help-docs.mjs` 的 `helpDocFiles()` 已自动扫描该目录的所有 Markdown，无须再追加文件名。在同文件 `generateHelpScreens()` 返回对象的 `dialogs` 数组中，紧接现有 `lexorder-evidence` 条目加入：

```js
{ id: "lexorder-redaction", guide: "13-redaction.md", source: "apps/app/src/lexorder/redaction/redaction-preview.tsx" },
```

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的主题索引表格中，紧接「案件台账、今日事项与案件动态」一行加入：

```md
| 材料脱敏、个人信息隐藏、统一代称与脱敏副本还原 | [13-redaction.md](references/13-redaction.md) |
```

在 `docs/user-guide/index.md` 的表格中，紧接 evidence catalog 一行加入：

```md
| 如何批量脱敏材料、统一代称并还原副本？ | [材料脱敏与还原](13-redaction.md) |
```

在 `docs/user-guide/screens.md` 的表格中，紧接 Project Home > Evidence catalog 一行加入：

```md
| 案件首页 / 案件对话 > 材料脱敏 | 批量选择材料，左右核对，逐处勾选并统一代称，生成或还原副本 | [材料脱敏与还原](13-redaction.md) |
```

帮助生成器将两个手册目录扁平放入 `references`；上述链接沿用现有同级文件名约定，不添加失效的 `../user-guide-zh/` 前缀。

本任务明确只许 typecheck，因此本包未运行 docs:generate/docs:check、测试或 build；由集成者在后续允许检查的阶段统一处理派生产物。

## 6. 存储、身份一致性与恢复

- 预览：`.legalwork/lexorder/redaction-previews/<previewId>.json`，包含原文片段、源文件 SHA-256、逐项位置、实际处理目的地与映射修订号。完成生成后删除该预览；未完成的预览保留在本地，关闭窗口不会自动删除它。
- 映射：`.legalwork/lexorder/redaction-map.json`。姓名/公司以精确归一名称为键；不会删除公司后缀把分支合成同一法人。资料本身没有稳定主体ID时无法判断两名同名自然人是否同一人，律师须核对。
- 同一主体在批量文件中与后续批次中复用代称。不同主体默认代称冲突追加数字；手工相同代称或代称含完整原文会被拒绝，避免把个人信息当作已替换内容。身份证前6后4等部分掩码是产品策略，不是法定匿名化规则。
- 副本：`脱敏副本/<previewId>/材料-001-脱敏.<ext>`。文件名使用中性序号，避免从源文件名重新泄露姓名；不覆盖原件或旧副本。
- 恢复快照：`.legalwork/lexorder/redaction-originals/<previewId>/001.bin`。原件完整字节以私有权限保留，映射内记录路径与 SHA-256；快照与映射一起妥善保管，不随副本发送。仅拿代称不能重建被栅格化的原PDF或清理过的DOCX，所以明确保留该恢复资料。
- 还原：校验原始快照哈希后写入 `还原副本/<batchId>-<新UUID>/材料-001-还原.<ext>`，完整恢复该批次原始字节；不依赖原件当前版本，也不对“张某”等字样做猜测性反向替换。
- 映射写入按既有 `withFileWriteLock` 串行，使用 revision CAS。源文件在预览后变化时不生成；其它请求更新映射时要求重新识别。相同预览+选择的网络重试返回已有产物，选择不同或旧产物变化时返回409。
- 应用失败且确认映射尚未提交时清理本次新目录。磁盘错误后若无法确认映射提交状态，会保留副本和恢复资料并返回说明，避免误删已提交记录所指文件；恢复访问后先重试，若无记录则重新识别生成新批次，并保留未知批次供核查。与仓库现有写锁一样，进程级锁用于单服务实例；不支持两个独立服务进程同时写同一案件目录。进程被强制终止的极端情况下可能留下未登记的副本/恢复目录，原件不受影响。

## 7. 本轮决定与运行边界

1. PDF重新渲染为图像后固化黑块，再新建PDF，不保留原文字层、批注、表单、附件、文档属性或增量历史。失去文字搜索/复制和原数字签名。整run/整OCR区域遮盖可能包含邻近文字；右侧预览是文字核对视图，实际黑块应打开生成副本逐页核对。
2. 带图像、矢量绘制内容或缺文字层的PDF页使用带坐标OCR；OCR缺坐标、截断或全文与坐标文字不一致时不交付假成功。没有自动远程降级。
3. DOCX跨run替换正文、表格、页眉、页脚、脚注、尾注、文本框、公式文字、自动编号显示值及AIGC文本属性；清除旧修订/隐藏内容、批注、原属性及不透明附件。图片/嵌入对象移除，复杂版面请先转PDF。保留有效AIGC隐式标识，不能静默移除无效旧标识。
4. 本轮处理TXT/Markdown（UTF-8、带BOM UTF-16LE/BE）、DOCX、PDF；不把DOC、WPS、图片、XLSX伪称为已支持。
5. 整批最多50文件，单份源64MiB、整批源/产物各256MiB，文字200万字符、候选20000处；单份PDF最多300页、页面1600万像素、图像累计192MiB。超限返回具体错误，原件不变。
6. 案号与法院默认保留。姓名先取现有案件信息的 parties；模型只补充原文确有的姓名机构，不能合并模型猜测的简称。同名、别名、OCR错字、非标准地址与罕见证件格式仍需律师核对。

## 8. 来源与检查记录

已读取参考仓 `zaenzhang/LexOrder` 的 `main`：`src/lib/identity-documents/index.ts` 与 `src/lib/conflicts/name-normalize.ts`。身份证日期/顺序码/校验位采用参考纯函数思路；组织名去后缀规则不适合本包的身份键，未直接使用。

官方法律条文与链接逐条列在中文手册和 `apps/server/resources/lexorder/redaction/legal-basis.json`，状态均为 `draft`。核对了个人信息保护法第4/28/73条、裁判文书公开规定第8–11条。GB32100的校验字符集和权重来自标准正文，不代表主体登记有效性。法律规则只提供草稿说明，不将律师自用材料脱敏等同于法院公开流程。

2026-12-06 已完成两轮静态复查，以及仅针对本包11个新TS/TSX入口、解析其真实依赖的限定范围类型检查。检查使用 TypeScript 5.9.3、`strict: true`、`noEmit: true`、`skipLibCheck: true`；依赖安装与临时配置均在仓库外，未修改包清单或锁文件。服务端按 `NodeNext`，前端按 `ESNext`/`Bundler` 与 `react-jsx` 解析：

| 范围 | 结果 |
| --- | --- |
| 新增服务端8个模块和共享类型 | 退出码0，0个类型诊断 |
| 新增前端client、TSX组件和共享类型 | 退出码0，0个类型诊断 |

复查已修正案号保护范围过宽、名称跨汉字空白匹配、短段落模型请求合批、真实路径指向内部资料、映射提交状态不确定时误删副本，以及实际页面回调和帮助生成器接线问题。

本包未运行任何测试、build或运行时/真机验收；类型检查通过不等于文件转换已经过实际材料验收。集成后需要在允许运行的阶段，用合成材料检查跨run姓名、同人多文档、校验位异常、扫描页坐标、PDF文字/批注/元信息不可恢复、DOCX旧修订不残留、来源变更冲突、网络重试与完整恢复。
