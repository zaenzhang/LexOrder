# LW-P5C 引文核对接入

此提交只新增文件。合并下列片段后，应用里的「引文核对」入口、对话工具和扩充的随包法规索引即可使用。现有 `registerLexorderRoutes`、`lexorder.tools` 插件和 `ensureLexorderSkills` 启动入口已接线，新技能随 `resources/lexorder/skills` 一起安装。

## 共享类型和打包

在 `packages/types/package.json` 的 `exports` 中，接在 `./lexorder-model-source` 后加入以下子路径。

```json
"./lexorder-cite-check": "./src/lexorder-cite-check.ts",
```

如果独立发布 `legalwork-server`，在 `apps/server/package.json` 的 `files` 中加入随包资源。桌面版通过 `apps/desktop/electron-builder.lexorder.yml` 的 `extraResources` 打包同一目录。

```json
"files": [
  "bin",
  "dist",
  "resources/ocr",
  "resources/agent-sandbox",
  "resources/licenses",
  "resources/lexorder",
  "README.md"
],
```

服务端复用现有 `fflate` 写 Excel 和读 DOCX、`@xmldom/xmldom` 读 DOCX XML、`smol-toml` 读法域规则。应用端原有 `xlsx` 保留为工作簿预览依赖。

## HTTP 路由

在 `apps/server/src/routes/lexorder.ts` 的 import 区加入以下导入。

```ts
import { isInternalSession } from "../native-shared-values.js";
import { createEngineClient, getWorkspaceEngineSession } from "../engine-client.js";
import {
  CITE_CHECK_MAX_REQUEST_BYTES, CiteCheckInputSchema, CiteCheckMarkInputSchema,
} from "@legalwork/types/lexorder-cite-check";
import { exportCiteCheck, markCiteCheckRow, readCiteCheck, runCiteCheck } from "../lexorder/cite-check/service.js";
```

在 `registerLexorderRoutes` 内替换 `const input` 定义，以便此路由单独使用 DOCX 请求大小上限。

```ts
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T, maxBytes = 512 * 1024): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, maxBytes));
    if (!parsed.success) throw new ApiError(400, "lexorder_input", parsed.error.issues[0]?.message ?? "Check the form inputs.", { issues: parsed.error.issues });
    return parsed.data;
  };
```

将以下代码接在函数底部的 `statutes/verify` 注册之后。

```ts
  const citeCheckPath = "/lexorder/workspaces/:id/sessions/:sessionId/cite-check";
  const citeCheckRoute = (
    method: "GET" | "POST" | "PUT",
    suffix: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo, sessionId: string) => Promise<unknown>,
  ) => {
    addRoute(routes, method, citeCheckPath + suffix, "client", async ctx => {
      requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") ensureWritable(config);
      const { id, sessionId } = ctx.params;
      if (!sessionId || sessionId.length > 200) {
        throw new ApiError(400, "lexorder_cite_check_session", "请选择有效的对话。");
      }
      if (ctx.agentAccess && (ctx.agentAccess.sessionId !== sessionId || ctx.agentAccess.workspace?.id !== id)) {
        throw new ApiError(403, "lexorder_cite_check_session", "引文核对须使用当前对话和项目。");
      }
      const workspace = await resolveWorkspace(config, id);
      if (workspace.id !== id) throw new ApiError(404, "workspace_not_found", "找不到该项目。");
      const session = await getWorkspaceEngineSession(createEngineClient(config, workspace), workspace, sessionId, ctx.request.signal);
      if (isInternalSession(session)) throw new ApiError(404, "session_not_found", "找不到该对话。");
      const response = jsonResponse(await action(ctx, workspace, sessionId));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  citeCheckRoute("GET", "", (_ctx, workspace, sessionId) => readCiteCheck(workspace.path, sessionId));
  citeCheckRoute("POST", "", async (ctx, workspace, sessionId) => runCiteCheck(
    workspace.path, sessionId, await input(ctx, CiteCheckInputSchema, CITE_CHECK_MAX_REQUEST_BYTES), ctx.request.signal,
  ));
  citeCheckRoute("PUT", "/rows/:rowId", async (ctx, workspace, sessionId) => markCiteCheckRow(
    workspace.path, sessionId, ctx.params.rowId, await input(ctx, CiteCheckMarkInputSchema, 4096),
  ));
  citeCheckRoute("GET", "/export", (ctx, workspace, sessionId) => exportCiteCheck(
    workspace.path, sessionId, ctx.url.searchParams.get("reportId") ?? undefined,
  ));
```

| 请求 | 行为 |
| --- | --- |
| `GET …/cite-check` | 读取对话最新结果。未运行时返回 `unchecked`，运行后返回 `no_references` 或 `checked`。 |
| `POST …/cite-check` | 接收 `kind: "text"` 与 `text`，或 `kind: "docx"` 与 `base64`。两种均支持 `asOf`。成功后保存最新结果。 |
| `PUT …/cite-check/rows/:rowId` | 根据 `reportId` 和 `misidentified` 设置或撤销一行标记。结果更新后，相同旧 `reportId` 的请求返回 409。 |
| `GET …/cite-check/export?reportId=…` | 返回 `fileName`、`mimeType`、`base64`。`reportId` 可用于校验正在查看的结果。 |

项目下的 `.legalwork/lexorder/cite-check/<对话 ID 的 SHA-256>.json` 保存已识别引用、差异和行标记。整份输入文本和 DOCX 只在本次核对请求中处理。GET 和导出使用 `viewer`，运行和标记使用 `collaborator`，并检查只读模式。核对采用北京时间日期，同一对话的写操作串行完成。

## 对话工具 `lexorder_cite_check`

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 的 import 区加入以下导入。

```ts
import { CiteCheckReportSchema, CiteCheckToolInputSchema } from "@legalwork/types/lexorder-cite-check";
```

在 `ctx.tool.transform` 回调中与现有法条工具一同注册。

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_cite_check",
        description: "核对当前对话稿件中的中国内地法条、引文和版本，并定位识别出的案号。请传入原文，asOf 可指定核对日期。法条能否支持论点由律师判断。",
        schema: CiteCheckToolInputSchema,
        permission: "domain",
        execute: (input, context) => toolResult(async () => {
          if (!context.sessionID) throw new Error("引文核对需要当前对话。");
          const path = `${await casePath(context)}/sessions/${encodeURIComponent(context.sessionID)}/cite-check`;
          const result = await request("POST", path, { kind: "text", ...input }, context);
          if (!result.ok) return result;
          const report = CiteCheckReportSchema.parse(result.referenceData);
          const excerpt = (text: string) => text.length > 160 ? text.slice(0, 159) + "…" : text;
          const rows = report.rows.slice(0, 30).map(({ id, citation, verification }) => ({
            id,
            citation: citation.kind === "statute"
              ? { ...citation, raw: excerpt(citation.raw), quote: citation.quote && excerpt(citation.quote) }
              : { ...citation, raw: excerpt(citation.raw) },
            ...verification,
            quote: {
              status: verification.quote.status,
              differences: verification.quote.differences?.slice(0, 3).map(({ expected, actual }) => ({
                expected: excerpt(expected), actual: excerpt(actual),
              })),
            },
          }));
          return { ok: true, referenceData: { ...report, totalRows: report.rows.length, rows } };
        }),
      }));
```

工具返回总行数和前 30 行摘要。对话面板和 Excel 读取完整结果。

在 `apps/server/src/wiki/agent-access.ts` 的 `workspaceToolPath` 内，接在现有 `lexorder` 路由匹配之后接线。此处复用现有原始会话的项目绑定和身份。上面的路由再检查会话是否就是发起工具调用的会话。

```ts
  const citeCheck = method === "POST"
    ? pathname.match(/^\/lexorder\/workspaces\/([^/]+)\/sessions\/[^/]+\/cite-check$/)
    : null;
  if (citeCheck) return decodeURIComponent(citeCheck[1]);
```

## 对话入口和设置页

在 `apps/app/src/react-app/domains/session/surface/session-surface.tsx` 的 import 区加入以下导入。

```tsx
import { CiteCheckButton } from "@/lexorder/cite-check/cite-check-panel";
```

在 `data-assistant-chat` 外层容器内，接在 `<SessionSandbox … />` 后、对话滚动区域前加入。`props` 包含已解析的当前项目服务器客户端和服务器侧项目 ID。

```tsx
      {chatWorkspace === "project" && !props.assistantDate && (
        <div className="flex shrink-0 justify-end px-4 pt-2 md:px-8">
          <CiteCheckButton
            key={`${props.workspaceId}:${props.sessionId}`}
            client={props.client}
            workspaceId={props.workspaceId}
            sessionId={props.sessionId}
            label={t("lexorder.cite_check.open")}
          />
        </div>
      )}
```

在 `apps/app/src/lexorder/statute-library-section.tsx` 的法规目录设置项内，接在现有 `statutes_directory_description` 后加入。现有「设置 → 自定义」已挂载此区块。

```tsx
        <LayoutSectionItemDescription>{t("lexorder.cite_check.library")}</LayoutSectionItemDescription>
```

## i18n

在 `apps/app/src/i18n/locales/zh.ts` 的 `export default` 对象中，将以下键接在现有 `lexorder.statutes_save_error` 后。面板接入翻译表前保留相同的中文文案。

```ts
  "lexorder.cite_check.open": "引文核对",
  "lexorder.cite_check.description": "核对法条、引文和版本，识别案号。",
  "lexorder.cite_check.close": "关闭",
  "lexorder.cite_check.text": "文本",
  "lexorder.cite_check.docx": "Word 文档",
  "lexorder.cite_check.source": "核对材料",
  "lexorder.cite_check.paste": "要核对的文字",
  "lexorder.cite_check.choose_docx": "选择 Word 文档",
  "lexorder.cite_check.clear_docx": "移除文档",
  "lexorder.cite_check.docx_limit": "支持 .docx，最大 {limit} MiB。",
  "lexorder.cite_check.docx_invalid": "请选择有效的 .docx 文档。",
  "lexorder.cite_check.text_limit": "每次最多核对 {limit} 个字符。",
  "lexorder.cite_check.date": "版本核对日期",
  "lexorder.cite_check.date_hint": "留空使用北京时间当天。",
  "lexorder.cite_check.submit": "开始核对",
  "lexorder.cite_check.submitting": "正在核对…",
  "lexorder.cite_check.refresh": "刷新结果",
  "lexorder.cite_check.export": "导出 Excel",
  "lexorder.cite_check.exporting": "正在导出…",
  "lexorder.cite_check.load_error": "无法加载核对结果，请刷新后重试。",
  "lexorder.cite_check.submit_error": "核对失败，请检查材料后重试。",
  "lexorder.cite_check.mark_error": "无法保存标记，请重试。",
  "lexorder.cite_check.export_error": "无法导出核对结果，请重试。",
  "lexorder.cite_check.stale_report": "这份报告已更新，请查看最新结果。",
  "lexorder.cite_check.loading": "正在加载核对结果…",
  "lexorder.cite_check.unchecked": "还没核对",
  "lexorder.cite_check.no_references": "核对过但没找到引用",
  "lexorder.cite_check.checked": "核对过并有结果，共 {count} 条引用",
  "lexorder.cite_check.report_details": "材料为{source} · 核对时间 {checkedAt} · 版本核对日期 {asOf}",
  "lexorder.cite_check.result_range": "第 {first} 至 {last} 条，共 {total} 条",
  "lexorder.cite_check.previous_results": "上一页",
  "lexorder.cite_check.next_results": "下一页",
  "lexorder.cite_check.location": "位置",
  "lexorder.cite_check.reference": "引用",
  "lexorder.cite_check.provision": "法规与条文",
  "lexorder.cite_check.quotation": "引文与差异",
  "lexorder.cite_check.version": "版本",
  "lexorder.cite_check.relevance": "论点支持",
  "lexorder.cite_check.action": "操作",
  "lexorder.cite_check.document_paragraph": "第 {paragraph} 段",
  "lexorder.cite_check.document_page": "第 {page} 页",
  "lexorder.cite_check.footnotes": "脚注",
  "lexorder.cite_check.endnotes": "尾注",
  "lexorder.cite_check.case_number": "案号",
  "lexorder.cite_check.guiding_case": "指导案例",
  "lexorder.cite_check.case_unverified": "已识别案号，待核实",
  "lexorder.cite_check.law_found": "法规已入库",
  "lexorder.cite_check.law_not_found": "法规未入库",
  "lexorder.cite_check.law_unresolved": "法规名称待确认",
  "lexorder.cite_check.article_found": "条文存在",
  "lexorder.cite_check.article_not_found": "条文未找到",
  "lexorder.cite_check.article_unresolved": "条文待确认",
  "lexorder.cite_check.not_quoted": "未引用原文",
  "lexorder.cite_check.matches": "引文一致",
  "lexorder.cite_check.differs": "引文有差异",
  "lexorder.cite_check.unavailable": "无法核对原文",
  "lexorder.cite_check.not_applicable": "不适用",
  "lexorder.cite_check.compare": "查看原文对照",
  "lexorder.cite_check.original": "材料引文",
  "lexorder.cite_check.expected": "库内原文",
  "lexorder.cite_check.expected_fragment": "库内片段",
  "lexorder.cite_check.actual_fragment": "材料片段",
  "lexorder.cite_check.version_source": "法规来源",
  "lexorder.cite_check.version_unknown": "版本待确认",
  "lexorder.cite_check.current": "现行有效",
  "lexorder.cite_check.historical": "历史版本",
  "lexorder.cite_check.not_yet_effective": "尚未施行",
  "lexorder.cite_check.unknown": "效力待确认",
  "lexorder.cite_check.version_as_of": "核对日状态为{status}",
  "lexorder.cite_check.published_on": "于 {date} 公布",
  "lexorder.cite_check.effective_from": "自 {date} 施行",
  "lexorder.cite_check.effective_to": "至 {date} 前有效",
  "lexorder.cite_check.draft": "库内条目为草稿",
  "lexorder.cite_check.misidentified": "识别错了",
  "lexorder.cite_check.marked": "已标为识别错误",
  "lexorder.cite_check.undo": "撤销标记",
  "lexorder.cite_check.library": "引文核对读取随包中国内地法规库及其收录的历史版本。",
```

在 `apps/app/src/i18n/locales/en.ts` 的同一位置加入以下键。

```ts
  "lexorder.cite_check.open": "Citation check",
  "lexorder.cite_check.description": "Check legal provisions, quotations, and editions, and identify case numbers.",
  "lexorder.cite_check.close": "Close",
  "lexorder.cite_check.text": "Text",
  "lexorder.cite_check.docx": "Word document",
  "lexorder.cite_check.source": "Material to check",
  "lexorder.cite_check.paste": "Text to check",
  "lexorder.cite_check.choose_docx": "Choose Word document",
  "lexorder.cite_check.clear_docx": "Remove document",
  "lexorder.cite_check.docx_limit": "Choose a .docx file up to {limit} MiB.",
  "lexorder.cite_check.docx_invalid": "Choose a valid .docx file.",
  "lexorder.cite_check.text_limit": "Check up to {limit} characters at a time.",
  "lexorder.cite_check.date": "Edition check date",
  "lexorder.cite_check.date_hint": "Leave blank to use today's date in Beijing.",
  "lexorder.cite_check.submit": "Check citations",
  "lexorder.cite_check.submitting": "Checking citations…",
  "lexorder.cite_check.refresh": "Refresh results",
  "lexorder.cite_check.export": "Export to Excel",
  "lexorder.cite_check.exporting": "Exporting…",
  "lexorder.cite_check.load_error": "Could not load the results. Refresh to try again.",
  "lexorder.cite_check.submit_error": "Could not check the citations. Check the input and try again.",
  "lexorder.cite_check.mark_error": "Could not save the mark. Try again.",
  "lexorder.cite_check.export_error": "Could not export the results. Try again.",
  "lexorder.cite_check.stale_report": "The report has changed. Check the latest results.",
  "lexorder.cite_check.loading": "Loading results…",
  "lexorder.cite_check.unchecked": "Not yet checked",
  "lexorder.cite_check.no_references": "Checked with no citations found",
  "lexorder.cite_check.checked": "Check completed with {count} citations",
  "lexorder.cite_check.report_details": "Source {source} · Checked {checkedAt} · Edition check date {asOf}",
  "lexorder.cite_check.result_range": "Results {first} to {last} of {total}",
  "lexorder.cite_check.previous_results": "Previous page",
  "lexorder.cite_check.next_results": "Next page",
  "lexorder.cite_check.location": "Location",
  "lexorder.cite_check.reference": "Citation",
  "lexorder.cite_check.provision": "Law and provision",
  "lexorder.cite_check.quotation": "Quotation and differences",
  "lexorder.cite_check.version": "Edition",
  "lexorder.cite_check.relevance": "Support for argument",
  "lexorder.cite_check.action": "Action",
  "lexorder.cite_check.document_paragraph": "Paragraph {paragraph}",
  "lexorder.cite_check.document_page": "Page {page}",
  "lexorder.cite_check.footnotes": "Footnotes",
  "lexorder.cite_check.endnotes": "Endnotes",
  "lexorder.cite_check.case_number": "Case number",
  "lexorder.cite_check.guiding_case": "Guiding case",
  "lexorder.cite_check.case_unverified": "Case number identified, pending verification",
  "lexorder.cite_check.law_found": "Law in library",
  "lexorder.cite_check.law_not_found": "Law missing from library",
  "lexorder.cite_check.law_unresolved": "Law title unresolved",
  "lexorder.cite_check.article_found": "Provision found",
  "lexorder.cite_check.article_not_found": "Provision missing",
  "lexorder.cite_check.article_unresolved": "Provision unresolved",
  "lexorder.cite_check.not_quoted": "No quotation found",
  "lexorder.cite_check.matches": "Quotation matches",
  "lexorder.cite_check.differs": "Quotation differs",
  "lexorder.cite_check.unavailable": "Source text unavailable for comparison",
  "lexorder.cite_check.not_applicable": "Not applicable",
  "lexorder.cite_check.compare": "Compare text",
  "lexorder.cite_check.original": "Quoted text",
  "lexorder.cite_check.expected": "Library text",
  "lexorder.cite_check.expected_fragment": "Excerpt from library",
  "lexorder.cite_check.actual_fragment": "Excerpt from material",
  "lexorder.cite_check.version_source": "Official source",
  "lexorder.cite_check.version_unknown": "Edition unresolved",
  "lexorder.cite_check.current": "In force",
  "lexorder.cite_check.historical": "Historical edition",
  "lexorder.cite_check.not_yet_effective": "Not yet in force",
  "lexorder.cite_check.unknown": "Validity unresolved",
  "lexorder.cite_check.version_as_of": "Status on check date is {status}",
  "lexorder.cite_check.published_on": "Published on {date}",
  "lexorder.cite_check.effective_from": "In force from {date}",
  "lexorder.cite_check.effective_to": "In force until {date} (exclusive)",
  "lexorder.cite_check.draft": "Draft library entry",
  "lexorder.cite_check.misidentified": "Mark misidentified",
  "lexorder.cite_check.marked": "Marked misidentified",
  "lexorder.cite_check.undo": "Remove mark",
  "lexorder.cite_check.library": "Citation checking uses the bundled mainland Chinese statute library and its historical editions.",
```

## 法规库索引

在 `apps/server/resources/lexorder/statutes/index.json` 内，将下面数组中的 25 个对象依次追加到 `statutes` 末尾。保留现有四部法规。本组先登记现行版，使已有的 `lexorder_statute_get` 按普通全称或简称查询时优先取得现行版。核引会按施行区间选择版本，`effectiveTo` 为不含当天的右边界。原《企业破产法（试行）》单列法规全称和简称。

```json
[
  {
    "id": "cn-company-law-2023",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2023-12-29",
    "effectiveFrom": "2024-07-01",
    "versionId": "2ed8bfec0844d9ce2c75fe6684e3c70a9c742814338bf5dd49c1e21faa182d11",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=ff8081818c9108eb018cb6922f750c07",
    "status": "draft",
    "validity": "current",
    "basis": "中华人民共和国主席令第十五号公布修订后的公司法，自2024年7月1日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "新华社受权发布全文：https://paper.people.com.cn/rmrb/html/2024-01/02/nw.D110000renmrb_20240102_1-14.htm"
    ],
    "file": "公司法.json",
    "articleCount": 266
  },
  {
    "id": "cn-labor-law-2018",
    "title": "中华人民共和国劳动法",
    "shortName": "劳动法",
    "citationTitle": "《中华人民共和国劳动法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2018-12-29",
    "effectiveFrom": "2018-12-29",
    "versionId": "a9f7eb5f819ff82d203f97573d0332fdf994bcde3ae832183b4598bf4d09a61f",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=ff8080816f135f46016f20f16ee11737",
    "status": "draft",
    "validity": "current",
    "basis": "中华人民共和国主席令第二十四号公布《关于修改〈中华人民共和国劳动法〉等七部法律的决定》，自公布之日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "修改决定：https://www.caac.gov.cn/XXGK/XXGK/FLFG/201901/t20190110_193990.html"
    ],
    "file": "劳动法.json",
    "articleCount": 107
  },
  {
    "id": "cn-labor-contract-law-2012",
    "title": "中华人民共和国劳动合同法",
    "shortName": "劳动合同法",
    "citationTitle": "《中华人民共和国劳动合同法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2012-12-28",
    "effectiveFrom": "2013-07-01",
    "versionId": "70aa2cd2d0f1515f9af203eaf8a4d4901c5938271d503c64d50bec1abc5044ee",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf74d7106b3",
    "status": "draft",
    "validity": "current",
    "basis": "中华人民共和国主席令第七十三号公布《关于修改〈中华人民共和国劳动合同法〉的决定》，自2013年7月1日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "主席令：https://www.xinhuanet.com/politics/2012-12/28/c_114197934.htm"
    ],
    "file": "劳动合同法.json",
    "articleCount": 98
  },
  {
    "id": "cn-labor-dispute-mediation-arbitration-law-2007",
    "title": "中华人民共和国劳动争议调解仲裁法",
    "shortName": "劳动争议调解仲裁法",
    "citationTitle": "《中华人民共和国劳动争议调解仲裁法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2007-12-29",
    "effectiveFrom": "2008-05-01",
    "versionId": "6334670862caf3b61199f730da51c90e4e7b30ebfcf45331bed29eec2c1437ab",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf64f28039d",
    "status": "draft",
    "validity": "current",
    "basis": "中华人民共和国主席令第八十号公布，第五十四条规定自2008年5月1日起施行。",
    "aliases": [
      "劳动仲裁法",
      "劳动争议仲裁法"
    ],
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "主席令及全文：https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356212.shtml"
    ],
    "file": "劳动争议调解仲裁法.json",
    "articleCount": 54
  },
  {
    "id": "cn-personal-information-protection-law-2021",
    "title": "中华人民共和国个人信息保护法",
    "shortName": "个人信息保护法",
    "citationTitle": "《中华人民共和国个人信息保护法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2021-08-20",
    "effectiveFrom": "2021-11-01",
    "versionId": "52a5cfc9e2ab0836be389bde774624f820c20efc776f851261827a6fb4b2de38",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=ff8081817b6472a3017b656cc2040044",
    "status": "draft",
    "validity": "current",
    "basis": "中华人民共和国主席令第九十一号公布，第七十四条规定自2021年11月1日起施行。",
    "aliases": [
      "个保法"
    ],
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "主席令：https://www.cac.gov.cn/2021-08/20/c_1631050018956556.htm"
    ],
    "file": "个人信息保护法.json",
    "articleCount": 74
  },
  {
    "id": "cn-data-security-law-2021",
    "title": "中华人民共和国数据安全法",
    "shortName": "数据安全法",
    "citationTitle": "《中华人民共和国数据安全法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2021-06-10",
    "effectiveFrom": "2021-09-01",
    "versionId": "8ec133c41e7dfcdc417427b4e7aa4e7a0dca6a468c02f81c4002fbff621cece1",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.beijing.gov.cn/zhengce/zhengcefagui/202106/t20210611_2411285.html",
    "status": "draft",
    "validity": "current",
    "basis": "2021年6月10日通过并由主席令第八十四号公布；第五十五条规定自2021年9月1日起施行。",
    "notes": [
      "公布依据见中央网信办转载主席令：https://www.cac.gov.cn/2021-06/11/c_1624994109921955.htm"
    ],
    "file": "数据安全法.json",
    "articleCount": 55
  },
  {
    "id": "cn-arbitration-law-2025",
    "title": "中华人民共和国仲裁法",
    "shortName": "仲裁法",
    "citationTitle": "《中华人民共和国仲裁法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2025-09-12",
    "effectiveFrom": "2026-03-01",
    "versionId": "88eee2cf22fae578c900b89a6339c11c527f0bea394a9f658c876ef78e423867",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://sft.ln.gov.cn/sft/ywgz/ggflfw/2025092616072059457/index.shtml",
    "status": "draft",
    "validity": "current",
    "basis": "2025年9月12日修订通过并由主席令第五十四号公布；第九十六条规定自2026年3月1日起施行。",
    "notes": [
      "公布依据见教育部转载主席令：https://www.moe.gov.cn/jyb_xwfb/s6052/moe_838/202509/t20250915_1413498.html"
    ],
    "file": "仲裁法.json",
    "articleCount": 96
  },
  {
    "id": "cn-enterprise-bankruptcy-law-2006",
    "title": "中华人民共和国企业破产法",
    "shortName": "企业破产法",
    "citationTitle": "《中华人民共和国企业破产法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2006-08-27",
    "effectiveFrom": "2007-06-01",
    "versionId": "f81db10147937cc1185e64cd4e3db91ca4b03679306e4d5071da2c67515c0d4a",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://fgk.chinatax.gov.cn/zcfgk/c100009/c5193017/content.html",
    "status": "draft",
    "validity": "current",
    "basis": "2006年8月27日通过并由主席令第五十四号公布；第一百三十六条规定自2007年6月1日起施行，企业破产法（试行）同时废止。",
    "aliases": [
      "破产法"
    ],
    "notes": [
      "2026年修订草案二次审议稿属于立法过程材料。草案审议报道：https://www1.xinhuanet.com/legal/20260825/2f0aba01239a4ef0a40359d5360b74b1/c.html"
    ],
    "file": "企业破产法.json",
    "articleCount": 136
  },
  {
    "id": "cn-administrative-litigation-law-2017",
    "title": "中华人民共和国行政诉讼法",
    "shortName": "行政诉讼法",
    "citationTitle": "《中华人民共和国行政诉讼法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2017-06-27",
    "effectiveFrom": "2017-07-01",
    "versionId": "6ef48bd7af310e8ed9ec76eb392c29adaaef458bcc13e2808e4ba548799fc0b5",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.gjxfj.gov.cn/2017-06/27/c_139960266.htm",
    "status": "draft",
    "validity": "current",
    "basis": "2017年6月27日全国人大常委会关于修改民事诉讼法和行政诉讼法的决定第二次修正，主席令第七十一号公布，自2017年7月1日起施行。",
    "aliases": [
      "行诉法"
    ],
    "notes": [
      "第一百零三条仍载原法施行日，本版施行以修法决定为准：https://www.xinhuanet.com/politics/2017-06/28/c_1121222434.htm"
    ],
    "file": "行政诉讼法.json",
    "articleCount": 103
  },
  {
    "id": "cn-litigation-costs-payment-measures-2006",
    "title": "诉讼费用交纳办法",
    "shortName": "诉讼费用交纳办法",
    "citationTitle": "《诉讼费用交纳办法》",
    "publisher": "国务院",
    "publishedOn": "2006-12-19",
    "effectiveFrom": "2007-04-01",
    "versionId": "496212dbb26067b7bf55be4c4d171fc7bb4fa22b35334c861606a912429eb026",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.shanghai.gov.cn/sfzcgj/20250923/ae5655cee80948d49ebe4f468ab46669.html",
    "status": "draft",
    "validity": "current",
    "basis": "2006年12月8日通过，12月19日国务院令第481号公布；第五十六条规定自2007年4月1日起施行。",
    "aliases": [
      "诉讼费交纳办法"
    ],
    "notes": [
      "与最高人民法院转载文本交叉核对：https://www.court.gov.cn/zixun/xiangqing/5092.html"
    ],
    "file": "诉讼费用交纳办法.json",
    "articleCount": 56
  },
  {
    "id": "cn-company-law-2018",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2018-10-26",
    "effectiveFrom": "2018-10-26",
    "effectiveTo": "2024-07-01",
    "versionId": "6dd4b405f69a1fa60765ca877e24cca90b868a17ffbd0fbe0f4580364d55b8bc",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=ff8080816f135f46016f1cc98ad81134",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第十五号公布《关于修改〈中华人民共和国公司法〉的决定》，自公布之日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "主席令：https://www.12371.cn/2018/10/26/ARTI1540564671855531.shtml"
    ],
    "file": "公司法-2018.json",
    "articleCount": 218
  },
  {
    "id": "cn-company-law-2013",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2013-12-28",
    "effectiveFrom": "2014-03-01",
    "effectiveTo": "2018-10-26",
    "versionId": "7a4d47d133264338cd4b1ffcd376476c2b675d430adf5b08666e182a29159d4f",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf76abb070d",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第八号公布《关于修改〈中华人民共和国海洋环境保护法〉等七部法律的决定》，其中公司法修改自2014年3月1日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "修改决定及主席令：https://www.sz.gov.cn/cn/xxgk/zfxxgj/zcfg/content/post_8979464.html"
    ],
    "file": "公司法-2013.json",
    "articleCount": 218
  },
  {
    "id": "cn-company-law-2005",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2005-10-27",
    "effectiveFrom": "2006-01-01",
    "effectiveTo": "2014-03-01",
    "versionId": "d663948bcbc52f96bce5d8cc9ad5115b6918079ecb0e1eb2e37fabe08e77c65b",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://zjt.ln.gov.cn/zjt/tftz/50B32ADCBBB24A04A3522C338A6854C1/index.shtml",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第四十二号公布修订后的公司法，自2006年1月1日起施行。",
    "file": "公司法-2005.json",
    "articleCount": 219
  },
  {
    "id": "cn-company-law-2004",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2004-08-28",
    "effectiveFrom": "2004-08-28",
    "effectiveTo": "2006-01-01",
    "versionId": "e564e0b10595e9c51260fa955eca08a66c4e6d67817f9beda4ce7b0895a06b38",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://jjjcz.mee.gov.cn/djfg/gjflfg/fl/200408/t20040828_444324.html",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第二十号公布修改决定，自公布之日起施行。",
    "notes": [
      "2004年修正决定仅删除第一百三十一条第二款；第八十九条、第九十条的转载标点以1999年公布文本交叉核对。"
    ],
    "file": "公司法-2004.json",
    "articleCount": 230
  },
  {
    "id": "cn-company-law-1999",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "1999-12-25",
    "effectiveFrom": "1999-12-25",
    "effectiveTo": "2004-08-28",
    "versionId": "f253a724c712a65d75a7c40ee35b1e52e96ebf16a8d3626ff880df25857d32aa",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://quwei.bjtzh.gov.cn/jjw/djfg/gjflfg/2026052914075682535/index.shtml",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第二十九号公布修改决定，修改后的公司法和该决定自公布之日起施行。",
    "notes": [
      "修改决定：https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=6450"
    ],
    "file": "公司法-1999.json",
    "articleCount": 230
  },
  {
    "id": "cn-company-law-1993",
    "title": "中华人民共和国公司法",
    "shortName": "公司法",
    "citationTitle": "《中华人民共和国公司法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "1993-12-29",
    "effectiveFrom": "1994-07-01",
    "effectiveTo": "1999-12-25",
    "versionId": "62f5bbf9ffbbe9b5ad699bd9d3a14395623e130f2ff62ffbcf957907434ab512",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://zjdy.zjdafw.gov.cn/zjzb/ZJZB-1994-04-04.pdf",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第十六号公布，原法第二百三十条规定自1994年7月1日起施行。",
    "notes": [
      "以《浙江政报》影印原文及《人民日报》1993年12月31日第2版所载新华社全文交叉核对。电子转录的第一百四十八条“法津”据原刊校为“法律”：https://cn.govopendata.com/renminribao/1993/12/31/2/"
    ],
    "file": "公司法-1993.json",
    "articleCount": 230
  },
  {
    "id": "cn-labor-law-2009",
    "title": "中华人民共和国劳动法",
    "shortName": "劳动法",
    "citationTitle": "《中华人民共和国劳动法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2009-08-27",
    "effectiveFrom": "2009-08-27",
    "effectiveTo": "2018-12-29",
    "versionId": "dbe89a13de9996e620314859b7838dacab9d2c760034a6e357a1a9f93cb55870",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf6e3c00505",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第十八号公布《关于修改部分法律的决定》，自公布之日起施行。",
    "notes": [
      "正文导自国家法律法规数据库对应版本的官方 Word 文件。",
      "修改决定及主席令：https://www.caac.gov.cn/PHONE/XXGK_17/XXGK/FLFG/201601/t20160112_26500.html"
    ],
    "file": "劳动法-2009.json",
    "articleCount": 107
  },
  {
    "id": "cn-labor-law-1994",
    "title": "中华人民共和国劳动法",
    "shortName": "劳动法",
    "citationTitle": "《中华人民共和国劳动法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "1994-07-05",
    "effectiveFrom": "1995-01-01",
    "effectiveTo": "2009-08-27",
    "versionId": "90637186ca2dc32ae54b6e7649a37cca2565ef6ec756659108ededb3de986540",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://jjjcz.mee.gov.cn/djfg/gjflfg/fl/199407/t19940701_444147.html",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第二十八号公布，原法第一百零七条规定自1995年1月1日起施行。",
    "notes": [
      "以国家法律法规数据库2009年修正本为底本，依2009年修正决定及原公布文本还原第九十二条。与《人民日报》1994年7月6日第2版的全文转录逐条对照：https://cn.govopendata.com/renminribao/1994/7/6/2/"
    ],
    "file": "劳动法-1994.json",
    "articleCount": 107
  },
  {
    "id": "cn-labor-contract-law-2007",
    "title": "中华人民共和国劳动合同法",
    "shortName": "劳动合同法",
    "citationTitle": "《中华人民共和国劳动合同法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2007-06-29",
    "effectiveFrom": "2008-01-01",
    "effectiveTo": "2013-07-01",
    "versionId": "72e9313d4f75c45b368b0223bfde8583038a84c4e81cc80c36afc2ec18f2d7ad",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.gjxfj.gov.cn/gjxfj/fgwj/flfg/webinfo/2014/05/1601761496781782.htm",
    "status": "draft",
    "validity": "historical",
    "basis": "中华人民共和国主席令第六十五号公布，原法第九十八条规定自2008年1月1日起施行。",
    "file": "劳动合同法-2007.json",
    "articleCount": 98
  },
  {
    "id": "cn-arbitration-law-2017",
    "title": "中华人民共和国仲裁法",
    "shortName": "仲裁法",
    "citationTitle": "《中华人民共和国仲裁法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2017-09-01",
    "effectiveFrom": "2018-01-01",
    "effectiveTo": "2026-03-01",
    "versionId": "818f182fac0a76c363fff2b876ecec142691b10476fbad5fbf709d827d17176a",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.gjxfj.gov.cn/2017-09/01/c_139960585.htm",
    "status": "draft",
    "validity": "historical",
    "basis": "2017年9月1日全国人大常委会修法决定第二次修正，主席令第七十六号公布，修正自2018年1月1日起施行；2025年修订文本自2026年3月1日起施行。",
    "notes": [
      "旧文第八十条仍载原法施行日，修正施行日以修法决定为准。公布依据：https://news.12371.cn/2017/09/01/ARTI1504280865213125.shtml"
    ],
    "file": "仲裁法-2017.json",
    "articleCount": 80
  },
  {
    "id": "cn-arbitration-law-2009",
    "title": "中华人民共和国仲裁法",
    "shortName": "仲裁法",
    "citationTitle": "《中华人民共和国仲裁法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2009-08-27",
    "effectiveFrom": "2009-08-27",
    "effectiveTo": "2018-01-01",
    "versionId": "bfa20e5c31504016a5b6e07a3ef105f9cea6c8b801ca3d89097b94fca69d69f0",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.audit.gov.cn/n7/n34/n58/c109684/content.html",
    "status": "draft",
    "validity": "historical",
    "basis": "2009年8月27日全国人大常委会《关于修改部分法律的决定》第一次修正，主席令第十八号公布，决定自公布之日起施行；2017年第二次修正自2018年1月1日起施行。",
    "notes": [
      "旧文第八十条仍载原法施行日。公布及施行依据：https://www.caac.gov.cn/XXGK/XXGK/FLFG/201601/t20160112_26500.html"
    ],
    "file": "仲裁法-2009.json",
    "articleCount": 80
  },
  {
    "id": "cn-arbitration-law-1994",
    "title": "中华人民共和国仲裁法",
    "shortName": "仲裁法",
    "citationTitle": "《中华人民共和国仲裁法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "1994-08-31",
    "effectiveFrom": "1995-09-01",
    "effectiveTo": "2009-08-27",
    "versionId": "93ba60b1a07f17792538aa3eff99a3b87ec43e25dcd9fcb2e2c05a13a004ab8f",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://jjjcz.mee.gov.cn/djfg/gjflfg/fl/199408/t19940801_444148.html",
    "status": "draft",
    "validity": "historical",
    "basis": "1994年8月31日通过并由主席令第三十一号公布；第八十条规定自1995年9月1日起施行，第一次修正自2009年8月27日起施行。",
    "notes": [
      "正文保留原法的民事诉讼法条号，来源页面所附2009年修法注及附录未收入正文。第九条、第七十四条以浙江省人民政府公报扫描件核订：https://zjdy.zjdafw.gov.cn/zjzb/ZJZB-1994-19-04.pdf"
    ],
    "file": "仲裁法-1994.json",
    "articleCount": 80
  },
  {
    "id": "cn-enterprise-bankruptcy-trial-law-1986",
    "title": "中华人民共和国企业破产法（试行）",
    "shortName": "企业破产法（试行）",
    "citationTitle": "《中华人民共和国企业破产法（试行）》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "1986-12-02",
    "effectiveFrom": "1988-11-01",
    "effectiveTo": "2007-06-01",
    "versionId": "94b412b65560673518a1f5ccb1228b5165d202a0a8eaca63d58477b0820238ea",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://sthj.ln.gov.cn/sthj/zfxxgk/fdzdgknr/czzj/hbzxzjxm/F8D267A41B2048139742D4BFE9A8B18E/index.shtml",
    "status": "draft",
    "validity": "historical",
    "basis": "1986年12月2日通过并由主席令第四十五号公布；第四十三条规定自全民所有制工业企业法实施满三个月之日起试行，2006年企业破产法第一百三十六条规定2007年6月1日废止。",
    "aliases": [
      "破产法（试行）"
    ],
    "notes": [
      "全民所有制工业企业法自1988年8月1日起施行，试行法自1988年11月1日起施行。施行日依据：https://scjgj.beijing.gov.cn/cxfw/flfgcxfw/qyjgl/202006/t20200621_1929580.html",
      "正文来源页面仍标有效。废止以现行企业破产法第一百三十六条为准：https://fgk.chinatax.gov.cn/zcfgk/c100009/c5193017/content.html"
    ],
    "file": "企业破产法-试行-1986.json",
    "articleCount": 43
  },
  {
    "id": "cn-administrative-litigation-law-2014",
    "title": "中华人民共和国行政诉讼法",
    "shortName": "行政诉讼法",
    "citationTitle": "《中华人民共和国行政诉讼法》",
    "publisher": "全国人民代表大会常务委员会",
    "publishedOn": "2014-11-01",
    "effectiveFrom": "2015-05-01",
    "effectiveTo": "2017-07-01",
    "versionId": "8bc64f261dff959dcef1b2be27ac61c7f33ff6f4deed463aa06f31b9e2d38dd7",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.audit.gov.cn/n7/n34/n58/c109687/content.html",
    "status": "draft",
    "validity": "historical",
    "basis": "2014年11月1日全国人大常委会关于修改行政诉讼法的决定第一次修正，主席令第十五号公布，自2015年5月1日起施行；2017年第二次修正自2017年7月1日起施行。",
    "aliases": [
      "行诉法"
    ],
    "notes": [
      "第一百零三条仍载原法施行日，本版施行以修法决定为准：https://www.court.gov.cn/zixun/xiangqing/13093.html"
    ],
    "file": "行政诉讼法-2014.json",
    "articleCount": 103
  },
  {
    "id": "cn-administrative-litigation-law-1989",
    "title": "中华人民共和国行政诉讼法",
    "shortName": "行政诉讼法",
    "citationTitle": "《中华人民共和国行政诉讼法》",
    "publisher": "全国人民代表大会",
    "publishedOn": "1989-04-04",
    "effectiveFrom": "1990-10-01",
    "effectiveTo": "2015-05-01",
    "versionId": "1ec05e249eddb6570ae831d3fac5ffa18eb013aa3fd940ad13e2bf638fd7037a",
    "profileVersion": "0.1.4",
    "sourceUrl": "https://www.gjxfj.gov.cn/gjxfj/fgwj/flfg/webinfo/2014/05/1601761496800194.htm",
    "status": "draft",
    "validity": "historical",
    "basis": "1989年4月4日通过并由主席令第十六号公布；第七十五条规定自1990年10月1日起施行，第一次修正自2015年5月1日起施行。",
    "aliases": [
      "行诉法"
    ],
    "file": "行政诉讼法-1989.json",
    "articleCount": 75
  }
]
```

### 来源与复核记录

25 个版本合计 3,163 条，10 部法规的现行版本齐备。每个数据文件的 `publishedOn`、`effectiveFrom`、`validity`、`basis` 和 `sourceUrl` 随官方正文登记，历史版本另存 `effectiveTo`。转录疑点、校订和交叉核对记录在相应文件的 `notes` 中。

| 法规 | 已收录版本（公布或修正年份） | 现行正文 |
| --- | --- | --- |
| 公司法 | 1993、1999、2004、2005、2013、2018、2023 | [官方正文](https://flk.npc.gov.cn/detail?id=ff8081818c9108eb018cb6922f750c07) |
| 劳动法 | 1994、2009、2018 | [官方正文](https://flk.npc.gov.cn/detail?id=ff8080816f135f46016f20f16ee11737) |
| 劳动合同法 | 2007、2012 | [官方正文](https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf74d7106b3) |
| 劳动争议调解仲裁法 | 2007 | [官方正文](https://flk.npc.gov.cn/detail?id=2c909fdd678bf17901678bf64f28039d) |
| 个人信息保护法 | 2021 | [官方正文](https://flk.npc.gov.cn/detail?id=ff8081817b6472a3017b656cc2040044) |
| 数据安全法 | 2021 | [官方正文](https://www.beijing.gov.cn/zhengce/zhengcefagui/202106/t20210611_2411285.html) |
| 仲裁法 | 1994、2009、2017、2025 | [官方正文](https://sft.ln.gov.cn/sft/ywgz/ggflfw/2025092616072059457/index.shtml) |
| 企业破产法 | 1986（试行）、2006 | [官方正文](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5193017/content.html) |
| 行政诉讼法 | 1989、2014、2017 | [官方正文](https://www.gjxfj.gov.cn/2017-06/27/c_139960266.htm) |
| 诉讼费用交纳办法 | 2006 | [官方正文](https://www.shanghai.gov.cn/sfzcgj/20250923/ae5655cee80948d49ebe4f468ab46669.html) |

- 国家法律法规数据库用于获取正文和查验现行状态。有些正文下载端点在本环境返回网页外壳，相应版本采用可下载的官方转载或政府公报。 [国家法律法规数据库](https://flk.npc.gov.cn/)
- 初版《公司法》以《浙江政报》影印正式正文核对，电子转录以同日授权公布稿复核。初版《仲裁法》使用主管机关转载及政府公报校对，2025 年修订版自 2026 年 3 月 1 日起施行。 [1993 年公司法公报正文](https://zjdy.zjdafw.gov.cn/zjzb/ZJZB-1994-04-04.pdf) · [2025 年修订的仲裁法正文](https://sft.ln.gov.cn/sft/ywgz/ggflfw/2025092616072059457/index.shtml)
- 当前主仓库已随包带有 `citation.toml` 和 `case-number.toml`，源自本仓库的案件与法条查引提交 `44a65c8f`。本次的补充识别对照了公开项目的案号样例、并列条号和简称，以及人民法院案号标准。 [公开样例代码](https://github.com/wesky820/rmfy-case-reader/blob/cd89999960bbde44e9ef7584b4feccefe03c196c/windows/src/citations.js) · [最高人民法院案号规定](https://www.court.gov.cn/zixun/xiangqing/16415.html) · [案件类型及其代字标准](https://www.court.gov.cn/zixun/xiangqing/16420.html)
- GitHub HTTPS 克隆旧仓库 `zaenzhang/LexOrder` 时要求访问凭据，两个参考分支的源文件和 `quote-difference.ts` 未能直接读取。差异比对按随包原文独立实现。

### 再导入

执行 `node scripts/lexorder-statutes/import-statute.mjs --help` 获取参数。命令接收官方直链或下载后的本地文件，校验条号和预期条数，生成一个新 JSON，并向标准输出写出对应索引对象。带自动折行的 PDF 建议先与官方正文逐条校对后再输入本地文本。历史版本的施行截止日按下一版本施行日或废止日登记，过渡条款仍需按个案阅读。

## 接入后的核对顺序

1. 按上述位置合入共享导出、路由、原始会话路由匹配、工具、入口、设置说明和翻译键。
2. 合并随包索引后，用同一案件对话核对文本和 DOCX。检查首次打开、无引用、有引用三种状态，检查一处差异和一处历史版本。
3. 标记一行并导出 Excel，检查工作表保留段号、版本、官方链接和标记。重新打开对话，检查最新结果可读取。使用当前对话调用工具后，在面板刷新并确认读到同一份结果。
