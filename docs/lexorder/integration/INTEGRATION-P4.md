# LW-P4 集成 · 中文法律文书与生成合成标识

本阶段交付新增文件。下列接线以 `main` 的项目首页、Lexorder 路由和原生工具接口为基准。

## 服务端路由

在 `apps/server/src/routes/lexorder.ts` 的 Lexorder 导入区加入下面的导入。

```ts
import {
  documentDraftSchema, documentRestyleSchema, generateDocumentDraft,
  listDocumentTemplates, readDraftingLookups, restyleDocument,
} from "../lexorder/drafting/service.js";
```

在 `registerLexorderRoutes` 内，给 `workspaceRoute` 的方法参数加入 `"POST"`，将写入检查改为 `if (method !== "GET") ensureWritable(config);`。原有的项目解析、GET 的 viewer 权限、写入的 collaborator 权限及响应的 `no-store` 继续覆盖这些路由。紧接现有 `matter-facts` 路由加入以下代码。

```ts
  workspaceRoute("GET", "document-templates", async (ctx, workspace) => listDocumentTemplates(workspace, {
    templateId: ctx.url.searchParams.get("template") || undefined,
    summary: ctx.url.searchParams.get("summary") === "1",
  }));
  workspaceRoute("POST", "document-draft", async (ctx, workspace) =>
    generateDocumentDraft(workspace, await input(ctx, documentDraftSchema)));
  workspaceRoute("POST", "document-restyle", async (ctx, workspace) =>
    restyleDocument(workspace, await input(ctx, documentRestyleSchema)));
  workspaceRoute("GET", "drafting-lookups", async () => readDraftingLookups());
```

- `document-templates` 返回 `{ templates, styles }`。模板的 `prefill` 取自现有 MatterFacts，其他字段以模板清单为准。`?summary=1` 返回目录摘要，`?template=<id>` 返回指定模板的完整字段。
- `document-draft` 接收 `{ draftId, templateId, styleId?, fields, generatedByAi? }`。缺少必填项时，422 响应的 `details.missingFields` 提供字段路径。款项、事实和法院需要由调用方核实。输入改变后用新的 UUID。
- `document-restyle` 接收 `{ sourcePath, styleId? }`，`sourcePath` 使用项目文件引用。返回案件目录内新副本，保留源文档已有元数据。
- 两个 POST 返回 `{ relativePath, sha256, contentId, labelStatus, fonts, message, warnings }`。`contentId` 是本次 AI 起草的内容编号，`not-applicable` 表示本次导出未写新标识。`fonts` 是写入 OOXML 的字体名及服务端可用性，`unverified` 列出无法确认的字体角色。Word/WPS 按打开文件的设备解析字体。
- 文件写入案件内容目录的 `文书/`。同一请求的本地导出记录位于案件支持目录的 `.legalwork/lexorder/drafts/`，记录输入摘要和产物信息。成功后的相同请求返回已有产物。原产物已被编辑，或恢复丢失的产物时发现预填信息、模板已变更，返回 409。
- AI 内容的 UUID 在生成前分配。导出标识先回读比对，再对交付字节算 SHA-256。失败时仍交付可打开的文件，`warnings` 包含「标识未写入」。
- `drafting-lookups` 返回三份标为 draft 的资源，供案件表单输入提示。

### 原生工具的会话权限

`apps/server/src/wiki/agent-access.ts` 中的 `workspaceToolPath` 负责将请求绑定到已有登录会话的案件。用以下代码替换该函数起始处定义 `lexorder` 和随后的 `if (lexorder)` 两行。沿用原有的会话、案件归属和调用人权限校验。

```ts
  const lexorder = pathname.match(
    /^\/lexorder\/workspaces\/([^/]+)\/(legal-context|matter-facts|document-templates|document-draft|document-restyle)$/,
  );
  if (lexorder) {
    const operation = lexorder[2];
    const allowed = operation === "legal-context" || operation === "matter-facts"
      ? method === "GET" || method === "PUT"
      : operation === "document-templates" ? method === "GET" : method === "POST";
    if (allowed) return decodeURIComponent(lexorder[1]!);
  }
```

## 原生工具

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 顶部加入 `import { randomUUID } from "node:crypto";`。在现有 `matterOperation` 后加入这些工具输入定义。路由会再次执行服务端校验。

```ts
const draftingStyle = z.enum(["court-common", "gbt9704"]);
const documentDraftOperation = z.strictObject({
  draftId: z.uuid().describe("从 lexorder_document_templates 获取。相同输入重试时复用。"),
  templateId: z.string().describe("模板目录中选定的 ID。"),
  styleId: draftingStyle.optional(),
  fields: z.record(z.string(), z.json()).describe("按模板字段传值。重复字段传对象数组。"),
  generatedByAi: z.boolean().describe("由助手撰写或改写内容填 true。手工内容套模板和确定性证据目录填 false。"),
});
const documentRestyleOperation = z.strictObject({
  sourcePath: z.string().min(1).describe("案件中的 DOCX 文件引用。"),
  styleId: draftingStyle.optional(),
});
```

在 `ctx.tool.transform` 的现有工具后面加入以下三段。

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_document_templates",
        description: "列出中文法律文书模板和版式。指定 templateId 时返回该模板的字段、案件预填值和起草用 draftId。",
        schema: z.strictObject({ templateId: z.string().optional() }),
        permission: "domain",
        execute: ({ templateId }, context) => toolResult(async () => {
          const query = templateId ? "?template=" + encodeURIComponent(templateId) : "?summary=1";
          const result = await request("GET", await casePath(context) + "/document-templates" + query, undefined, context);
          return result.ok
            ? { ok: true, referenceData: { ...z.record(z.string(), z.unknown()).parse(result.referenceData), draftId: randomUUID() } }
            : result;
        }),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_document_draft",
        description: "按案件资料起草 DOCX，在案件中交付。向用户展示返回的文件路径、message 和 warnings。",
        schema: documentDraftOperation,
        permission: "domain",
        execute: (input, context) => toolResult(async () =>
          request("POST", await casePath(context) + "/document-draft", input, context)),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_document_restyle",
        description: "应用中文法律文书版式并保存 DOCX 副本，返回文件路径和字体。",
        schema: documentRestyleOperation,
        permission: "domain",
        execute: (input, context) => toolResult(async () =>
          request("POST", await casePath(context) + "/document-restyle", input, context)),
      }));
```

`apps/server/scripts/build-opencode-plugins.ts` 已列出 `lexorder-tools`。`apps/server/src/lexorder/skills-install.ts` 会遍历 Lexorder 技能目录并安装 `cn-legal-drafting`。

## 项目首页两行入口

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 中，分别在 `MatterFactsButton` 的导入旁及其 JSX 旁加入以下一行。

```tsx
import { DraftingTemplatePicker } from "@/lexorder/drafting/template-picker";
```

```tsx
<DraftingTemplatePicker key={workspaceId} client={client} workspaceId={workspaceId} onOpenFile={props.onOpenFile} />
```

生成后复用案件文件打开入口。桌面用户可在文件面板选择使用关联的 Word 或 WPS 打开。

## 案件信息下拉

将以下类型和选项转换函数放在 `apps/app/src/lexorder/matter/matter-facts-form.tsx` 的 `factFields` 后。案件保存结构继续使用阶段 1 的 `court`、`cause` 字符串，地区用于筛选法院。数据加载失败时仍可输入，旧值也可直接编辑。

```tsx
type CauseOption = { id: string; name: string; children: CauseOption[] };
type DraftingLookups = {
  courts: { courts: { id: string; name: string; regionCode: string | null }[] };
  causes: { causes: CauseOption[] };
  regions: { regions: { code: string; name: string }[] };
};
function causeOptions(nodes: readonly CauseOption[], parent = ""): { id: string; name: string; label: string }[] {
  return nodes.flatMap(node => {
    const label = parent ? parent + " / " + node.name : node.name;
    return [
      { id: node.id, name: node.name, label },
      ...causeOptions(node.children, label),
    ];
  });
}
```

在 `MatterFactsEditor` 的 `useState(initial)` 后加入请求和选项。将 React 导入中的 `useId` 一并加入。

```tsx
  const lookupId = useId();
  const [region, setRegion] = useState("");
  const [lookups, setLookups] = useState<DraftingLookups | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLookups(null);
    const path = "/workspaces/" + encodeURIComponent(workspaceId) + "/drafting-lookups";
    void client.lexorder<DraftingLookups>(path, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setLookups(value);
    }).catch(() => {});
    return () => controller.abort();
  }, [client, workspaceId]);
  const courts = (lookups?.courts.courts ?? []).filter(court =>
    !region || court.regionCode === null || court.regionCode.startsWith(region.slice(0, 2)));
  const causes = causeOptions(lookups?.causes.causes ?? []);
```

用下段代码替换原来展示 `factFields` 的 `sm:grid-cols-2` 容器。法院和案由的下拉允许输入关键词，也可保留尚未收录的名称。

```tsx
    <div className="grid gap-4 sm:grid-cols-2">
      {lookups && <Label className="grid gap-2 sm:col-span-2">法院所在省级地区
        <Select value={region || "all"} disabled={submit.isPending} onValueChange={value => setRegion(value && value !== "all" ? value : "")}
          items={[{ value: "all", label: "全部地区" }, ...lookups.regions.regions.map(item => ({ value: item.code, label: item.name }))]}>
          <SelectTrigger aria-label="法院所在省级地区" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部地区</SelectItem>
            {lookups.regions.regions.map(item => <SelectItem key={item.code} value={item.code}>{item.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </Label>}
      {factFields.map(field => <Label className="grid gap-2" key={field}>{t("lexorder.facts." + field)}
        <Input value={values[field]} maxLength={500} disabled={submit.isPending}
          list={lookups && (field === "court" || field === "cause") ? lookupId + "-" + field : undefined}
          onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />
      </Label>)}
      <datalist id={lookupId + "-court"}>
        {courts.map(item => <option key={item.id} value={item.name} />)}
      </datalist>
      <datalist id={lookupId + "-cause"}>
        {causes.map(item => <option key={item.id} value={item.name} label={item.label} />)}
      </datalist>
    </div>
```

## 证据目录导出

在 LW 证据导出的 `apps/server/src/lexorder/evidence/catalog-export.ts` 中，如果提供 AI 撰写说明的导出，导入 `markGeneratedDocx` 自 `../drafting/service.js`，并在组装 DOCX 完毕、算摘要和落盘之前加入一行。

```ts
const { bytes: finalBytes, labelStatus } = markGeneratedDocx(docxBytes, aiNarrativeContentId ?? null);
```

`aiNarrativeContentId` 来自说明生成时分配的稳定编号。通常的证据目录按证据字段确定性导出，此时传 `null`。证据合订本、源证据、律师原稿、只套版式和确定性计算不进入标识写入器。交付 `finalBytes`，用其计算摘要，`labelStatus === "not-written"` 时返回「标识未写入」。需要写 Markdown 时，调用 `writeAigcLabelToMarkdown(text, label)`，用 `readAigcLabel` 回读，再计算摘要。

## 依赖、打包和部署

- 复用 `apps/server/package.json` 中已有的 `fflate`、`@xmldom/xmldom`、`yaml`、`zod`，运行依赖和锁文件无变更。已核对 `docx-edit` 的 DOCX 文件工具，填充和排版在服务端直接处理 OOXML。模板重建使用 Python 3 与 `python-docx` 1.2，执行 `python3 apps/server/resources/lexorder/templates/_build/build_templates.py`。安装后的服务直接读取随包提供的模板文件。
- LW-P2 的 `apps/server/src/lexorder/calc/cn-amount.ts` 需导出 `toChineseUppercaseAmount(yuan: string | number)`。金额模板在实际填入金额时才加载该接口。
- Lexorder Electron 打包已从 `apps/server/resources/lexorder` 复制资源到 `lexorder`。若一并分发独立 `legalwork-server` npm 包，在其 `apps/server/package.json` 的 `files` 数组里 `resources/ocr` 附近加入 `"resources/lexorder",`。
- 部署方可用 `LEXORDER_AIGC_PRODUCER_ID` 设置服务主体的名称或编码，默认写 `LexOrder`。样例使用示例身份和编号。正式发布前请按部署服务的适用情形核对《人工智能生成合成内容标识办法》第四、五、九条规定的显式标识、协议和日志要求。本阶段在聊天中注明「草稿，待律师复核」，交付文件写隐式元数据。聊天用语和文件元数据属于不同的交付位置。 [办法原文](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm)
- 标识字段见 GB 45438-2025 附录 E，DOCX 与 Markdown 的封装方式分别见 TC260 实践指南第 6.1、6.5 节。 [国标原文](https://www.tc260.org.cn/zgwabwtzggfile/1742009439794081593/1742009439794081593.pdf) · [实践指南原文](https://www.tc260.org.cn/tc260/sjzn/202508/f0a84ada0c11458e9cb6da56c1cb2426/files/760387fb30e94c058c31b8c2b2230020.pdf)
- 合入接线后按 [Word、WPS 和 PDF 对照检查清单](../wps-render-checklist.md) 做桌面验收。把 [中文用户手册](../../user-guide-zh/05-drafting.md) 接入项目的中文手册索引。
