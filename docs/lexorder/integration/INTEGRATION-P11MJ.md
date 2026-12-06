# LW-P11-MJ 多法域、组织默认、律所同步与案件卡集成

基线：`zaenzhang/Lexorder-lw main@ae41daef93608c15448f3e1ad0f6661b3e631ecf`。本包只修改任务明确授权的 `legal-context-badge.tsx`、`legal-context-store.ts`；其余实现均为新增 fork 文件。下列共享入口按任务约定交给集成者统一接入，不能把本文中的代码块视为已经部署。所有位置以函数/符号定位，其他并行任务新增的注册保持原样。

## 接入次序和行为约定

1. 先登记共享导出和两个服务端 schema 叶 bundle，再接完整法域 PUT、组织默认与创建流程。
2. 核引接入使用原有安全的文字/DOCX 分段器、大陆抽取器、法规库与报告读写；外法域只识别引注格式，不返回已核实原文或法律适用结论。覆盖范围随报告保存、读取、标记、助手输出和 Excel 导出。
3. 审阅库和检索目录只改变默认顺序，不删除其他法域内容；用户主动筛选仍有效。英国三种上游代码在适配边界转换，不改上游词表。
4. 组织默认只初始化尚无 `legal-context.json` 的新案件。优先级按字段为本案显式值、个人偏好、律所默认、产品默认；显式 `null` 与空数组保留。
5. 同步需要同时接入桌面服务器和同仓数据服务的路径/范围判断。只给客户端放开隐藏路径会被平台拒绝；只给平台放开路径而不分类会走错共享范围。
6. 案件卡通过已有案件访问控制只读生成，查看与下载不写入案件目录；内容修改继续使用案件信息与法域接口。

## 共享类型导出与安装版构建

在 `packages/types/package.json` 的 `exports` 内追加以下三项，保留其余阶段导出：

```json
"./lexorder-multi-jurisdiction": "./src/lexorder-multi-jurisdiction.ts",
"./lexorder-multi-cite-check": "./src/lexorder-multi-cite-check.ts",
"./lexorder-org-defaults": "./src/lexorder-org-defaults.ts"
```

在 `apps/server/package.json` 的 `build` 中，紧接现有 `src/lexorder/schema.ts` 的 Bun bundle 命令追加以下两项；本文后面的组织默认片段提及同一项，登记一次即可。

```text
&& bun build src/lexorder/multi-jurisdiction-schema.ts --outfile dist/lexorder/multi-jurisdiction-schema.js --target node --format esm --external zod
&& bun build src/lexorder/org-defaults-schema.ts --outfile dist/lexorder/org-defaults-schema.js --target node --format esm --external zod
```

新服务端运行时值只经过本地叶模块读取共享 schema，保持安装版不加载工作区 TypeScript 的既有边界。无需新增依赖或更改锁文件。`apps/server/resources/lexorder/citation-profiles.json` 随已注册的 `resources/lexorder` 分发，桌面打包叠加配置也已经复制整个目录。

## 完整法域保存与助手提醒

### `apps/server/src/routes/lexorder.ts`

从旧 `../lexorder/schema.js` 导入中移除仅供旧 PUT 使用的 `LegalContextInputSchema`，增加：

```ts
import { LegalContextUpdateSchema } from "../lexorder/multi-jurisdiction-schema.js";
```

原有 `workspaceRoute("PUT", "legal-context", ...)` 整段替换为以下代码。`announceSyncChange`、`scheduleProjectSync` 在当前文件已经导入，不再重复登记。

```ts
  workspaceRoute("PUT", "legal-context", async (ctx, workspace) => {
    const change = await input(ctx, LegalContextUpdateSchema);
    const context = await writeLegalContext(workspace.path, change);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return legalContextView(config, workspace, context, false);
  });
```

完整输入为 `{forum, governingLaw?, comparative?, asOf?, expectedContext?}`。新界面始终提交四个字段和读取时的完整 `expectedContext`。不传的字段保留；空数组/空日期明确清除；乐观并发冲突返回 `409 lexorder_legal_context_changed`。旧 forum-only 创建调用仅在记录不存在时沿用单法域初值，之后更换法院地不替换准据法。任何字段变更都会追加原有 history 事件，使旧期限计算进入现有“需复核”流程；没有把历史数据重写成新形状。

### `apps/server/src/opencode-plugins/lexorder-tools.ts`

增加导入：

```ts
import { describeLegalContext } from "../lexorder/jurisdiction-map.js";
```

在原有 `registerAppStateReminders` 的 `read` 回调中，从 `if (legal.forum === "cn-hk") ...` 到 `const switchedAt` 之前替换为：

```ts
          const message = describeLegalContext(legal) + (legal.forum === "cn-mainland"
            ? "\n内地程序期限沿用 lexorder_deadline_rules 和 lexorder_deadline_calculate；先核对触发事实，依法院地规则处理，不能从实体准据法自动推算。"
            : "\n未配置的期限规则由律师核对；不要从界面语言推断法域。");
```

保留后面的 history 时间提示、异常处理和既有提醒通道。这仍是每轮案件状态提醒，不将可变数据插入固定 system prompt。`GB-EW`（期限）、`GB-EAW`（研究档案）、`GB`（来源国家）对照在 `jurisdiction-map.ts`；`GB` 只参与来源相关性排序，不启用英格兰和威尔士档案。

## 多法域核引：复用抽取器、报告与导出

### 1. 原分段器的最小公开接点

文件 `apps/server/src/lexorder/cite-check/extract.ts`。在现有 `extractCitations` 前加入：

```ts
export function readCitationParagraphs(input: { text: string } | { docx: Uint8Array }): Paragraph[] {
  return "text" in input ? plainParagraphs(input.text) : docxParagraphs(input.docx);
}
```

把原 `extractCitations` 的函数签名及紧随的 `const paragraphs = ...` 两行替换为：

```ts
export function extractCitations(
  input: { text: string } | { docx: Uint8Array }, lawNames: readonly string[] = [],
  paragraphs: Paragraph[] = readCitationParagraphs(input),
): CiteCheckCitation[] {
```

其余函数体不变。第三个参数供核引服务复用已经安全解析的段落，旧两参数调用完全兼容；ZIP/XML 体积限制、脚注/尾注、修订过滤和定位均沿用原实现，没有另写 DOCX 解析器。

### 2. 服务端核对流程

文件 `apps/server/src/lexorder/cite-check/service.ts`：从现有 `../schema.js` 的导入移除 `CiteCheckReportSchema`、`type CiteCheckReport`；其余项保留。新增：

```ts
import {
  MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema,
  type MultiJurisdictionCiteCheckReport as CiteCheckReport,
  caseJurisdictions,
} from "../multi-jurisdiction-schema.js";
import { readLegalContext } from "../legal-context-store.js";
import {
  extractMultiJurisdictionCitations, loadCitationProfiles, verifyJurisdictionCitation,
  type MultiJurisdictionExtraction,
} from "./multi-jurisdiction.js";
```

把原 `./extract.js`、`./verify.js` 导入替换为：

```ts
import { CiteCheckExtractError, extractCitations, readCitationParagraphs } from "./extract.js";
import { loadCiteCheckLibrary } from "./verify.js";
```

在 `runCiteCheck` 的原报告锁内部，从 `const library = ...` 到 `const report = ...` 的原抽取、循环与建报告部分完整替换为以下块；后面的取消检查、`writeJson(path, report)` 和 return 保留：

```ts
    const [library, context, profiles] = await Promise.all([
      loadCiteCheckLibrary(), readLegalContext(root), loadCitationProfiles(),
    ]);
    let extraction: MultiJurisdictionExtraction;
    try {
      const paragraphs = readCitationParagraphs(source);
      const mainland = caseJurisdictions(context).includes("cn-mainland")
        ? extractCitations(source, library.lawNames, paragraphs) : [];
      extraction = extractMultiJurisdictionCitations(paragraphs, context, mainland, profiles);
    } catch (error) {
      if (!(error instanceof CiteCheckExtractError)) throw error;
      throw new ApiError(400, "lexorder_cite_check_docx", error.message);
    }
    if (extraction.citations.length > MAX_CITATIONS) {
      throw new ApiError(413, "lexorder_cite_check_count", "一次最多核对 1500 处引用，请分段核对。");
    }
    const now = new Date();
    const today = chinaDate.format(now);
    const metadata = {
      id: randomUUID(), asOf: input.asOf ?? context.asOf ?? today,
      checkedAt: now.toISOString(), source: input.kind,
      jurisdictionCoverage: extraction.coverage,
    };
    const rows: CiteCheckRow[] = [];
    for (const citation of extraction.citations) {
      signal?.throwIfAborted();
      const verification = await verifyJurisdictionCitation(citation, library, metadata.asOf, today);
      rows.push({ id: String(rows.length + 1), citation: citation.citation, verification, misidentified: false });
    }
    const report = CiteCheckReportSchema.parse(rows.length
      ? { ...metadata, status: "checked", rows }
      : { ...metadata, status: "no_references", rows: [] });
```

同一报告的读取、标记和导出都在这个文件内使用替换后的 schema/type，因此覆盖范围不会被旧 Zod schema 丢弃。旧报告没有 `jurisdictionCoverage` 时仍能读取。大陆单档案命中继续调用原 `verifyCitation`；不同档案或不同读法的重叠命中返回“待核”，不自动挑选先命中的档案，不会去大陆法规库核验外法域引用。外法域单档案命中也仅为格式识别，原文、效力与适用性继续待核。

### 3. 客户端报告与范围说明

`apps/app/src/lexorder/cite-check/cite-check-client.ts`：从原 `@legalwork/types/lexorder-cite-check` 导入移除 `CiteCheckReportSchema`、`type CiteCheckReport`（保留 `CiteCheckExportSchema`），改加：

```ts
import {
  MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema,
  type MultiJurisdictionCiteCheckReport as CiteCheckReport,
} from "@legalwork/types/lexorder-multi-cite-check";
```

`apps/app/src/lexorder/cite-check/cite-check-panel.tsx`：从原类型导入中移除 `type CiteCheckReport`，增加：

```tsx
import type { MultiJurisdictionCiteCheckReport as CiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
import { JurisdictionCoverage } from "./jurisdiction-coverage";
```

服务端现在先使用案件中的核对日期，不能继续保留旧提示“留空使用北京时间当天”。将表单中原 `<p id={dateHint} ...>{label("date_hint")}</p>` 整行替换为以下代码；这里使用中文正文，避免现有翻译键覆盖成旧语义：

```tsx
          <p id={dateHint} className="text-xs text-muted-foreground">留空先用案件的资料核对日期；案件未设置时，使用北京时间当天。</p>
```

将结果区域原 `{report && <p className="font-medium">{label(report.status, ...)}</p>}` 整行替换为：

```tsx
          {report && <p className="font-medium">{report.status === "no_references"
            ? report.jurisdictionCoverage?.profiles.length === 0
              ? "没有可用引注档案，尚无法核对"
              : "所选档案范围内未识别到引用"
            : label(report.status, { count: report.rows.length })}</p>}
```

在整个结果区域内、`reportQuery.isError` 的错误提示之前增加：

```tsx
      {completed && <JurisdictionCoverage coverage={completed.jurisdictionCoverage} />}
```

不要通过“没有引用”的绝对文案掩盖无档案、香港占位或尚未支持的法域。覆盖组件显示运行时的法院地/准据法/比较法快照，不拿之后变更的法域替换本次报告范围。

### 4. 助手与 Excel 保留同一范围

`apps/server/src/opencode-plugins/lexorder-tools.ts` 的核引导入只保留原 `CiteCheckToolInputSchema`；新增：

```ts
import { MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema } from "@legalwork/types/lexorder-multi-cite-check";
```

现有插件构建会内联该共享叶模块，工具的报告解析无需其他变化；原返回值中的 `{ ...report, totalRows, rows }` 会保留新 coverage。将 `name: "lexorder_cite_check"` 紧后的 `description` 替换为以下属性，避免工具仍只宣称处理中国内地引用：

```ts
        description: "按当前案件法院地、准据法和比较法的引注档案并集识别稿件引用。中国内地法条沿用原文与版本核对；其他法域仅识别格式，多个档案命中时待核。请传入原文，asOf 可指定核对日期；留空先用案件日期，再用北京时间当天。是否适用及能否支持论点由律师判断。",
```

`apps/server/src/lexorder/cite-check/export.ts` 把原类型导入拆成：

```ts
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type { MultiJurisdictionCiteCheckReport as CiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
```

将 `reportStatus` 的 `no_references` 值改为 `"所选档案范围内未识别到引用"`。在 `exportCiteCheckWorkbook` 中原有 `const summary = ...` 之后加入：

```ts
  const coverage = report.jurisdictionCoverage;
  if (coverage) {
    if (report.status === "no_references" && coverage.profiles.length === 0) {
      summary[1][1] = "没有可用引注档案，尚无法核对";
    }
    summary.push(
      ["法院地", coverage.context.forum ?? "未设置"],
      ["准据法", coverage.context.governingLaw.join("、") || "未设置"],
      ["比较法", coverage.context.comparative.join("、") || "未设置"],
      ["已读取档案", coverage.profiles.map(item => `${item.profileId}@${item.version}`).join("、") || "无"],
      ["尚无档案", coverage.unsupported.join("、") || "无"],
      ["占位法域", coverage.placeholders.join("、") || "无"],
      ["覆盖说明", coverage.notes.join("\n")],
    );
  } else {
    summary.push(["覆盖说明", "旧版报告未记录多法域覆盖范围，重新核对后可查看。"]);
  }
```

原引用行已导出 `verification.notes`，多档案待核原因、各条规则编号和官方格式来源会进入同一 Excel；不重写现有 OOXML 导出器。

## 界面、创建流程与同步的其余必需接点

以下章节是本包对当前真实上游实现逐个读查后的完整片段。共享文件一律未在本包直接修改。相同 import、export、bundle 或路由只登记一次。

## 审阅库与检索来源界面

### 1. 审阅库选择器

文件 `apps/app/src/react-app/domains/reviews/review-library-picker.tsx`：导入区新增：

```tsx
import { jurisdictionCodesFromTags } from "@legalwork/types/lexorder-multi-jurisdiction";
import { useJurisdictionOrder } from "@/lexorder/use-jurisdiction-order";
```

在 `const cache = useQueryClient();` 后新增：

```tsx
  const jurisdictions = useJurisdictionOrder(client, workspaceId);
```

将当前 `const entries`、`const sets`、`const prompts` 三行（原 32–34 行）替换为以下代码。`entries` 保持查询返回的原始顺序，分别排序最终的问题集和提示词列表：

```tsx
  const entries = (query.data?.entries ?? []).filter(entry => source === "all" || entry.source === source);
  const sets = jurisdictions.order(
    entries.filter(entry => reviewLibraryKind(entry) === "set"),
    entry => jurisdictionCodesFromTags(entry.tags),
  );
  const prompts = jurisdictions.order(reviewLibraryPrompts(entries), item =>
    jurisdictionCodesFromTags([...item.entry.tags, ...item.sets.flatMap(set => set.tags)]),
  );
```

`workspaceId` 已由 `project-reviews.tsx:189` 传入实际案件 ID，无需增加父级参数。后续搜索、来源筛选、已选条目 ID、编辑入口全部保留。`reviewLibraryPrompts()` 会把独立提示词排在问题集之前并合并重复提示词；多个问题集中的同一定义，会使用遇到的第一个 entry 生成 ID。因此必须将原顺序的 `entries` 交给它，并且只对该调用的最终输出排序，避免法域异步读入后改变去重代表条目和已选 ID。

### 2. 提示词/问题集完整库

文件 `apps/app/src/react-app/domains/reviews/review-prompt-library.tsx`：同样追加上述两个 import；在 `const queryClient = useQueryClient();` 后加入：

```tsx
  const jurisdictions = useJurisdictionOrder(client, workspaceId);
```

保留原 `const entries = ...filter(...)` 整段（原 48–52 行）及其顺序，内容应仍为：

```tsx
  const entries = (query.data?.entries ?? []).filter(entry => {
    if (!layout) return source === "all" || entry.source === source;
    if (teamLibrary && view === "sets" && entry.source === "firm") return false;
    return !layout.source || layout.source === "all" || (layout.source === "team" ? entry.source === "firm" : entry.source === "personal");
  });
```

保留 `const matches`，将紧接的 `const sets` 和 `const prompts` 两行一起替换为：

```tsx
  const sets = jurisdictions.order(
    entries.filter(entry => reviewLibraryKind(entry) === "set"),
    entry => jurisdictionCodesFromTags(entry.tags),
  );
  const prompts = jurisdictions.order(reviewLibraryPrompts(entries), item =>
    jurisdictionCodesFromTags([...item.entry.tags, ...item.sets.flatMap(set => set.tags)]),
  );
```

实际父级为 `settings/pages/workflows-view.tsx:248`，其 `reviewWorkspaceId` 来自 `settings-route.tsx:2140` 的 `hubWorkspaceId`，已是当前服务器工作区 ID。排序 hook 本身允许没有工作区并保留原顺序；现有 `ReviewPromptLibrary` 的 `workspaceId: string` 参数和其他案件 API 调用仍保留，不在此处改成可选。不要把界面语言或内置英文内容转换成法域；上游内置条目只有主题标签，没有明确法域，继续作为未标注条目保留。P5 导入条目已带 `cn-mainland` 标签。不要在服务端先排序该列表的 `entries`，否则也会改变提示词去重的代表条目。

### 3. 常用连接/检索来源目录

文件 `apps/app/src/react-app/domains/settings/pages/connector-browser.tsx`：导入区新增：

```tsx
import { useJurisdictionOrder } from "@/lexorder/use-jurisdiction-order";
```

在 `const { client, storageWorkspaceId: workspaceId } = props;` 后加入：

```tsx
  const jurisdictions = useJurisdictionOrder(client, workspaceId);
```

将原 `for (const provider of legalResearchProviders) catalog.push(...)`（原 179 行）替换为：

```tsx
  for (const provider of jurisdictions.order(legalResearchProviders, item => item.countries)) {
    catalog.push({
      id: `research:${provider.id}`, name: provider.name,
      description: t("catalog.browser_login_website", { website: new URL(provider.researchUrl).hostname }),
      category: "legal", popular: popularConnector(provider.id),
      icon: <Brand name={provider.name} />,
      target: { kind: "research", provider }, installed: false,
    });
  }
```

后面的 `sections.map`（原 345 行）仍可保留原 research-first 稳定排序：两个 research 条目的比较值是 0，因此相互间沿用法域排序。`slice(0, 6)` 的摘要和原「查看全部」入口一起保留，完整目录不隐藏其他来源。不要只改上游数组本身；它也给已有凭据匹配提供元数据。

`storageWorkspaceId` 现由 `settings-route.tsx:2273` 从 `runtimeWorkspaceId || selectedWorkspaceId || null` 传入；使用与该 ID 对应的 `client`。无工作区时 hook 禁用请求而不伪造默认法域。来源 `countries` 使用国家代码；英国来源的 `GB` 只作为宽范围相关来源参与排序，不改变案件保存的 `GB-EW/GB-SCT/GB-NIR`。

### 4. 首次设置的国家筛选

文件 `apps/app/src/react-app/domains/onboarding/research-databases.tsx`。它已有 `client` 和 `workspaceId` 参数，实际由 `session-route.tsx:2677` 的 `selectedWorkspaceEndpoint` 传入。保留用户主动选择国家后的筛选，但默认列出全部来源并按本案法域排序。不能将法院地或准据法写入上游 `country` 字段：该字段只接受已登记国家代码或 `OTHER`。

导入区新增：

```tsx
import { useJurisdictionOrder } from "@/lexorder/use-jurisdiction-order";
```

在 `const [country, setCountry] = useState(props.initialCountry);` 后新增：

```tsx
  const [filterByCountry, setFilterByCountry] = useState(false);
```

在 `const { client, workspaceId } = props;` 后新增：

```tsx
  const jurisdictions = useJurisdictionOrder(client, workspaceId);
```

将 `const providers` 当前三行（原 51–53 行）替换为：

```tsx
  const providers = jurisdictions.order(legalResearchProviders.filter(provider =>
    (!filterByCountry || provider.countries.includes(country)) &&
    (!query || [provider.name, ...provider.aliases].some(value => value.toLocaleLowerCase().includes(query))),
  ), provider => provider.countries);
```

将国家 Select 的整个块替换为以下块；用户选择国家时 `filterByCountry` 才开启，选择「全部来源」时清除。

```tsx
        <Select value={filterByCountry ? country : ""}
          items={[{ value: "", label: "全部来源（案件法域优先）" }, ...countries.map(value => ({ value, label: names.of(value) ?? value })), { value: "OTHER", label: t("research.other_country") }]}
          onValueChange={value => {
            if (value === null) return;
            setCountry(value); setFilterByCountry(Boolean(value)); props.onCountryChange(value);
            setSearch(""); setSelected([]); setCustom(false); setError("");
          }}>
          <SelectTrigger id={`${id}-country`} className="h-11 w-full data-[size=default]:h-11"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">全部来源（案件法域优先）</SelectItem>
            {countries.map(value => <SelectItem key={value} value={value}>{names.of(value)}</SelectItem>)}
            <SelectItem value="OTHER">{t("research.other_country")}</SelectItem>
          </SelectContent>
        </Select>
```

将原 `{country && available ? <>` 改为 `{available ? <>`，否则未选国家时无法查看默认排序。`country === "MT" && !query` 的说明条件改为 `filterByCountry && country === "MT" && !query`。

为了使「全部来源」下的配置请求仍使用上游合法 country，在 `configure()` 的 `try` 内，将原 `const result = await client.configureResearchDatabase(...)` 三行（原 61–63 行）整体替换为：

```tsx
      const provider = current.providerId ? legalResearchProviders.find(item => item.id === current.providerId) : undefined;
      const setupCountry = filterByCountry && country ? country
        : provider?.countries.length === 1 ? provider.countries[0] : "OTHER";
      const result = await client.configureResearchDatabase(workspaceId, current.providerId
        ? { providerId: current.providerId, country: setupCountry, passwordId, ...(current.needsLoginUrl ? { loginUrl: current.loginUrl } : {}) }
        : { name: current.name, researchUrl: current.researchUrl, loginUrl: current.loginUrl, country: setupCountry, passwordId });
```

选择 `OTHER` 后没有内置匹配项属用户主动筛选，已有「添加其他网站」入口仍可用。国家筛选和网站配置不改变案件法域。配置后保存凭据、队列及状态逻辑全部保留。

### 5. 其他设备更新后的缓存失效

文件 `apps/app/src/react-app/kernel/sync-events.ts` 不需要新增导入。其 `useSyncEvents()` 已有 `getReactQueryClient` 和 `SyncPoke`，在事件回调内 `const roots = [` 紧接原 calendar 分支（原 64 行）后新增：

```tsx
              ...(poke.projects || poke.resync ? ["lexorder-legal-context"] : []),
```

保留原 74 行 `for (const root of roots) void getReactQueryClient().invalidateQueries({ queryKey: [root] });`。这样服务端发出 `projects` 通知或重新连接后的 `resync` 会刷新徽标、期限复核使用的同一法域查询，以及上述审阅库和来源排序。服务端法域 PUT 成功及同步引擎应用法域文件后，应沿用现有 `projects` 事件通知；只增加客户端失效规则不能代替服务端发事件。

### 核查所得边界

- `apps/app/src/lexorder/research-sources-section.tsx` 的 `/lexorder/research-sources` 仅返回中国内地登记表；服务端 `registry.jurisdiction` 固定为 `cn-mainland`。仅对这份清单排序不会体现多法域来源。真正的跨国家来源入口是上面的 connector-browser 和首次设置。
- `ResearchConnectionDialog` 只是已选来源的凭据编辑表单，不负责来源排序，也不能从表单语言推法域。
- 关联法域排序只调整先后；现有搜索、用户主动国家/来源分类筛选保持各自语义。未标注法域的自定义来源与内置提示词全部保留。
- 本部分已逐块对照实际源码完成两轮复查；定向 typecheck 的统一结果与范围见文末。未执行测试。

## 组织默认与案件卡

### 组织策略注册

`packages/types/src/org-policy.ts`，紧接 Zod import 添加：

```ts
import { LexorderOrgDefaultsSchema } from "./lexorder-org-defaults.js";
```

`orgPolicyDefinitions` 的 `language` 原行替换为以下两行（法域默认不新增 enforced 模式）：

```ts
  "language": { section: "language", scope: "app", modes: both, schema: z.enum(["en", "de", "zh"]) },
  "lexorder.defaults": { section: "customization", scope: "app", modes: ["default"], schema: LexorderOrgDefaultsSchema },
```

已有 `apps/app/src/react-app/domains/connections/org-policy-ui.tsx` 的 `OrgPolicyRoot` 会把 language 值交给 `apps/app/src/i18n/index.ts` 的 `setFirmLanguage`；该函数已经支持 zh，`apps/app/src/react-app/domains/settings/appearance/language-section.tsx` 也已经通过 `LANGUAGE_OPTIONS` 列出简体中文，无需增加语言界面或弹窗。

#### 独立数据服务镜像

仓库内的 `data-service/core/src/contract/org-policy.ts` 是独立发布契约，不能在运行时 import `@legalwork/types`，也不能用 `sync-contract.mjs` 覆盖整个文件（其 SIDES 有意兼容旧客户端）。在其 `const enforced` 前插入同范围校验器：

```ts
const lexorderLawCode = z.string().trim().min(1).max(120)
  .refine(value => !/[\u0000-\u001f\u007f]/u.test(value), "法域名称不能包含换行或控制字符。");
const lexorderLawList = z.array(lexorderLawCode).max(32);
const LexorderOrgDefaultsSchema = z.strictObject({
  forum: z.enum(["cn-mainland", "cn-hk"]).nullable().optional(),
  governingLaw: lexorderLawList.optional(),
  comparative: lexorderLawList.optional(),
}).refine(value => Object.values(value).some(item => item !== undefined), "请至少设置一项默认法域。");
```

随后其 `orgPolicyDefinitions` 的 language 行同样替换为上面的两行。数据服务校验可接受原法域代码，桌面共享 schema 在消费时归一化（如 GB-EAW → GB-EW）；GB 保留英国未细分。

管理员仍沿用现有 `PUT /api/org-policy`（先 GET 取最新 revision 和已有 entries，合并后提交，勿覆盖其余组织设置）：

```json
{
  "revision": 0,
  "entries": {
    "language": { "mode": "default", "value": "zh" },
    "lexorder.defaults": {
      "mode": "default",
      "value": { "forum": "cn-mainland", "governingLaw": ["GB-EW"], "comparative": ["cn-mainland"] }
    }
  }
}
```

上面 revision 是示例。此项目不含外部 model-api 管理门户源码；若使用外部平台，需同步该平台对应策略枚举/注册，不能声称已部署平台变更。

### Lexorder 路由

`apps/server/src/routes/lexorder.ts` 导入区追加：

```ts
import { readLexorderOrgDefaults, initializeMatterLegalContext } from "../lexorder/org-defaults.js";
import { NewMatterLegalContextInitializationSchema } from "../lexorder/org-defaults-schema.js";
import { readCaseCard } from "../lexorder/matter/case-card.js";
```

在 `registerLexorderRoutes` 中、已有 `workspaceRoute` 定义之后追加：

```ts
  addRoute(routes, "GET", "/lexorder/org-defaults", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const response = jsonResponse(await readLexorderOrgDefaults(config));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  workspaceRoute("POST", "legal-context/initialize", async (ctx, workspace) => {
    const defaults = await input(ctx, NewMatterLegalContextInitializationSchema);
    const context = await initializeMatterLegalContext(config, workspace.path, defaults);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return legalContextView(config, workspace, context, false);
  });
  workspaceRoute("GET", "case-card", async (_ctx, workspace) => readCaseCard(workspace));
```

初始化只在 `.legalwork/legal-context.json` 不存在时生效，与显式保存共用文件锁；既有空法域也不会被组织覆盖。GET 案件卡沿用案件访问范围与 viewer 权限，并在只读服务器中可用。接口没有 PUT/POST 案件卡，任何编辑仍指向已有 matter-facts/legal-context 接口。返回 `content`、`fileName: "案件.md"`、`mimeType`、`readOnly: true`、`status: "draft"`、内容摘要和正本来源路径。

为助手登记案件卡读工具时，在 `apps/server/src/wiki/agent-access.ts` 的 `workspaceToolPath` 函数体开头、现有 `const lexorder = pathname.match(...)` 之前插入：

```ts
  const caseCard = method === "GET" ? pathname.match(/^\/lexorder\/workspaces\/([^/]+)\/case-card$/) : null;
  if (caseCard) return decodeURIComponent(caseCard[1]);
```

在 `apps/server/src/opencode-plugins/lexorder-tools.ts` 的 `await ctx.tool.transform(editor => { ... })` 回调内、现有 `lexorder_matter_facts` 的完整 `editor.add(...)` 块之后插入以下块；复用本文件现有的 `nativeTool`、`z`、`casePath`、`request` 和 `toolResult`，无需额外导入：

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_case_card",
        description: "读取当前案件的只读案件卡；更正资料请使用案件信息接口，案件卡不回写。",
        schema: z.strictObject({}),
        permission: "domain",
        execute: (_input, context) => toolResult(async () => request("GET", await casePath(context) + "/case-card", undefined, context)),
      }));
```

### 新案件默认的完整接线

新增 `apps/app/src/lexorder/org-defaults-client.ts` 已实现目标服务器查询、预填优先级、个人偏好快照和初始化请求。以下片段在共享包出口和路由接好后一起合入；不能只改创建表单或只改保存函数。

#### A. 个人默认存储

将 `apps/app/src/lexorder/default-legal-context-store.ts` **全文替换**为：

```ts
import { z } from "zod";
import { DEFAULT_LEGAL_JURISDICTION, LegalContextInputSchema, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type SavedDefaultLegalContext = {
  forum: LegalJurisdiction | null;
  hasOwnForum: boolean;
};
type DefaultLegalContext = SavedDefaultLegalContext & {
  setForum: (forum: LegalJurisdiction | null) => void;
  useOrganizationDefault: () => void;
};

const savedPreference = LegalContextInputSchema.extend({ hasOwnForum: z.boolean().optional() });
function restoreDefaultLegalContext(value: unknown): SavedDefaultLegalContext | undefined {
  const parsed = savedPreference.safeParse(value);
  return parsed.success ? { forum: parsed.data.forum, hasOwnForum: parsed.data.hasOwnForum ?? true } : undefined;
}

export const useDefaultLegalContext = create<DefaultLegalContext>()(
  persist(
    set => ({
      forum: DEFAULT_LEGAL_JURISDICTION,
      hasOwnForum: false,
      setForum: forum => set({ forum, hasOwnForum: true }),
      useOrganizationDefault: () => set({ forum: DEFAULT_LEGAL_JURISDICTION, hasOwnForum: false }),
    }),
    {
      name: "lexorder.default-legal-context",
      version: 1,
      partialize: ({ forum, hasOwnForum }) => ({ forum, hasOwnForum }),
      migrate: persisted => restoreDefaultLegalContext(persisted)
        ?? { forum: DEFAULT_LEGAL_JURISDICTION, hasOwnForum: false },
      merge: (persisted, current) => ({ ...current, ...restoreDefaultLegalContext(persisted) }),
    },
  ),
);
```

旧版本实际持久化过的合法 forum 迁移为个人偏好；新安装的产品初始值不是个人覆盖项。显式 `null` 保留。失效存储不会覆盖当前合法状态。恢复组织默认时不要求审批或弹窗。

#### B. 个人默认设置中的恢复入口

在 `apps/app/src/lexorder/default-legal-context-section.tsx` 的 import 区追加：

```tsx
import { Button } from "@/components/ui/button";
```

把 `const { forum, setForum } = useDefaultLegalContext();` 替换为：

```tsx
  const { forum, hasOwnForum, setForum, useOrganizationDefault } = useDefaultLegalContext();
```

把原来的 `<div className="w-64 max-w-full"><JurisdictionSelect ... /></div>` **整段替换**为：

```tsx
          <div className="w-64 max-w-full space-y-2">
            {hasOwnForum ? <>
              <JurisdictionSelect value={forum} onChange={setForum} label={title} />
              <Button type="button" variant="ghost" size="sm" onClick={useOrganizationDefault}>使用律所默认</Button>
            </> : <>
              <p className="text-xs text-[var(--lw-text-secondary)]">
                新建案件时使用对应服务器的律所默认；律所未设置时使用产品默认。
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setForum(forum)}>设置个人默认</Button>
            </>}
          </div>
```

#### C. 创建案件表单

在 `apps/app/src/react-app/domains/workspace/create-project-modal.tsx` import 区，保留原来的 `useDefaultLegalContext` 导入，并追加：

```tsx
import type { LexorderOrgDefaults } from "@legalwork/types/lexorder-org-defaults";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { memberLegalContextDefaults, newMatterForumPreview, useLexorderOrgDefaults } from "@/lexorder/org-defaults-client";
```

在 `CreateProjectInput` 的 `legalJurisdiction` 后新增一个仅用于创建界面的属性（由下面两个调用者剥离，不传入上游建文件夹接口）：

```ts
  legalContextDefaults?: LexorderOrgDefaults;
```

将从 `const defaultForum = useDefaultLegalContext(state => state.forum);` 到紧随其后的 `const forum = ...;` 三行替换为：

```tsx
  const personalLegalContext = useDefaultLegalContext();
  const orgDefaults = useLexorderOrgDefaults(props.client, props.open);
  const [jurisdiction, setJurisdiction] = useState<LegalJurisdiction | null | undefined>();
  const forum = newMatterForumPreview(jurisdiction, personalLegalContext, orgDefaults.data?.context);
  const memberDefaults = memberLegalContextDefaults(personalLegalContext);
  const governingLawPreview = orgDefaults.data?.context?.governingLaw ?? (forum === null ? [] : [forum]);
  const comparativePreview = orgDefaults.data?.context?.comparative ?? [];
```

保留下面的 `interfaceLanguage` 和 `resolveContentLocale`，后者继续传这里的 `forum`。保留现有 `props.open` effect 内 `setJurisdiction(undefined)`；每次重新打开清空本次选择，不修改个人偏好。

在 `props.onConfirm({ ... })` 中，将 **唯一**一行 `legalJurisdiction: forum,` 替换为：

```tsx
              legalJurisdiction: jurisdiction,
              legalContextDefaults: memberDefaults,
```

在现有 `<CreateProjectJurisdiction value={forum} onChange={setJurisdiction} disabled={props.submitting} />` 之后插入：

```tsx
          <div className="space-y-1 text-xs text-[var(--lw-text-secondary)]" aria-live="polite">
            {orgDefaults.isFetching ? <p>正在读取律所默认法域…</p>
              : orgDefaults.isError ? <p>暂无法读取律所默认。创建时将使用服务器当前策略，也可现在选择本次案件的法院地。</p>
              : orgDefaults.data?.context && <p>
                律所默认来自{orgDefaults.data.orgName || "当前服务器所属律所"}；本次选择和个人偏好优先。
              </p>}
            <p>新案准据法：{governingLawPreview.length ? governingLawPreview.map(jurisdictionLabel).join("、") : "未设置"}；
              比较法域：{comparativePreview.length ? comparativePreview.map(jurisdictionLabel).join("、") : "未设置"}。
              创建后可在案件法域设置中修改。</p>
          </div>
```

此查询只用于说明和预填，不新增创建门槛。未动过的预填值不冒充本次显式选择；个人偏好以表单提交时的快照传给创建后的初始化请求。服务器仍使用本次实际读取到的组织默认，并保留组织的 `governingLaw` / `comparative`。

#### D. 创建后初始化客户端

在 `apps/app/src/lexorder/legal-context-client.ts` 中，删除 `useDefaultLegalContext` 导入，追加：

```ts
import type { LexorderOrgDefaults } from "@legalwork/types/lexorder-org-defaults";
import { initializeCreatedMatterLegalContext } from "./org-defaults-client";
```

仅将现有 `saveCreatedProjectJurisdiction` 函数全文替换为以下代码；`getLegalContext`、`putLegalContext`、`getMatterFacts`、`putMatterFacts` 保留原实现：

```ts
export async function saveCreatedProjectJurisdiction(
  client: LegalworkServerClient,
  workspaceId: string,
  forum?: LegalJurisdiction | null,
  member?: LexorderOrgDefaults,
) {
  try {
    await initializeCreatedMatterLegalContext(client, workspaceId, {
      ...(forum === undefined ? {} : { explicit: { forum } }),
      ...(member === undefined ? {} : { member }),
    });
  } catch {
    // The project already exists. Surface the initialization failure without creating it twice.
    toast.error(t("lexorder.created_jurisdiction_error"));
  }
}
```

#### E. 普通创建与首次欢迎创建的两个调用者

`apps/app/src/react-app/shell/session-route.tsx` 的 `handleCreateProject` 内，把从 `const { legalJurisdiction, ...createInput } = input;` 到 `await saveCreatedProjectJurisdiction(...)` 的连续六行替换为：

```ts
      const { legalJurisdiction, legalContextDefaults, ...createInput } = input;
      const list = await client.createLocalWorkspace({ ...createInput, preset: "starter" });
      const id = resolveWorkspaceListSelectedId(list);
      const created = list.workspaces.find(workspace => workspace.id === id);
      if (!created || !id) throw new Error(t("session_route.create_server_unavailable"));
      await saveCreatedProjectJurisdiction(client, id, legalJurisdiction, legalContextDefaults);
```

`apps/app/src/react-app/shell/welcome-route.tsx` 的 `handleCreateProject` 内，把从相同解构语句到 `await saveCreatedProjectJurisdiction(...)` 的连续六行替换为：

```ts
      const { legalJurisdiction, legalContextDefaults, ...createInput } = input;
      const list = await client.createLocalWorkspace({ ...createInput, preset: "starter" });
      const createdId = resolveWorkspaceListSelectedId(list);
      const workspace = list.workspaces.find((item) => item.id === createdId);
      if (!createdId || !workspace) throw new Error("Created project missing from server response");
      await saveCreatedProjectJurisdiction(client, createdId, legalJurisdiction, legalContextDefaults);
```

两个分支后面的导航、欢迎状态、桌面激活、目录初始化保持原顺序。`legalJurisdiction` 和 `legalContextDefaults` 都已经剥离，不污染上游创建请求。

#### F. 助手新建入口

在 `apps/server/src/routes/workspaces.ts` 的 import 区加入：

```ts
import { initializeMatterLegalContext } from "../lexorder/org-defaults.js";
```

在 `createLocalWorkspace` 内，紧接现有 `const { workspace, persisted } = await registerLocalProject(config, ...);` 这一行加入：

```ts
    if (newProjectOnly) await initializeMatterLegalContext(config, workspace.path);
```

只覆盖已有的 `POST /workspaces/projects` 助手新建入口（该入口强制 starter、全新默认目录）。UI 的 `POST /workspaces/local` 由 D/E 在成功后初始化，不能在这里给它提前写默认。不要在 `registerLocalProject` 通用底层挂接，因为它也会注册旧项目和同步到达的项目。

### 案件卡前端入口

新增 `apps/app/src/lexorder/matter/case-card.tsx` 已实现只读对话框、中文加载/错误/重读状态、既有 Markdown 组件显示与 `案件.md` 下载；只有 GET 请求，没有保存或写案件目录操作。

在 `apps/app/src/react-app/domains/workspace/project-home.tsx`，于 `MatterFactsButton` 的导入旁追加：

```tsx
import { CaseCardButton } from "@/lexorder/matter/case-card";
```

在项目标题旁的 `<MatterFactsButton client={client} workspaceId={workspaceId} />` 后追加：

```tsx
<CaseCardButton key={workspaceId} client={client} workspaceId={workspaceId} />
```

查询键包含服务器 URL、凭据作用域和案件 ID；关闭对话框后清理查询，重开时从正本重新读取。下载的是当前显示文本，浏览器下载不生成服务器项目文件，编辑下载副本不会回写。

## 律所项目同步接点（LW-P11-MJ）

`apps/server/src/lexorder/sync.ts` 沿用上游文件同步引擎。普通材料继续由 `scope.documents/notes/recordings/reviews/calendar` 决定；`.legalwork/lexorder/**`、`.legalwork/legal-context.json` 及同步引擎产生的冲突副本由既有 `scope.metadata` 决定。全局设置、凭据、项目身份文件、同步临时文件与回收目录不进入新增范围。案件支持目录取 `workspace.path`，材料目录取 `workspaceContentPath(workspace)`。

任务预计的 1–2 行注册不足以覆盖当前上游：`project-file-sync.ts` 与 `eigenwelt-project-storage.ts` 都过滤隐藏路径，撤销共享前还会自行计算脏文件。因此必须把以下接点一并合入，防止远端条目被误判删除、未上传记录被清理、或冲突恢复写错材料目录。这里不改上游同步协议，也不修改任何既有文件。

### A. 远端索引保留案件记录

文件：`apps/server/src/eigenwelt-project-storage.ts`。导入区新增一行：

```ts
import { lexorderSyncPath } from "./lexorder/sync.js";
```

将现有 `const listing = ...` 的整个两行定义替换为：

```ts
  const listing = async (): Promise<RemoteProjectFile[]> =>
    (await (fresh ??= current())).filter((file) =>
      safeRemotePath(file.path) || reviewSyncPath(file.path) || lexorderSyncPath(file.path));
```

### B. 同一轮里执行普通材料和案件记录同步

文件：`apps/server/src/project-sync.ts`。把现有第一行 `file-write-lock.js` 导入和 `project-file-sync.js` 导入分别替换为以下两行：

```ts
import { canonicalFilePath, withFileWriteLocks } from "./file-write-lock.js";
import { fileKey, hashFile, moveToSyncTrash, syncExcluded } from "./project-file-sync.js";
```

新增导入：

```ts
import {
  documentFileBase, lexorderSyncFileRoot, lexorderSyncPath, pendingLexorderChanges,
  resolveLexorderSyncFile, syncLexorderProjectFiles,
} from "./lexorder/sync.js";
import { projectLexorderPath } from "./lexorder/json-store.js";
```

在实际函数 `syncDocuments` 中，所有文件功能关闭时的提前返回条件加入 `!scope.metadata`：

```ts
  if (!scope.documents && !scope.notes && !scope.recordings && !scope.reviews && scope.calendar === false && !scope.metadata) {
    store.updateLink(link.workspaceId, { lastSyncAt: Date.now(), lastError: null, report: null });
    return;
  }
```

同函数的 `const files = await syncProjectFiles({ ... })` 改为以下完整调用，其后的冲突、变更通知、报告与调度保持现有逻辑：

```ts
    const files = await syncLexorderProjectFiles({
      enabled: !cloud || scope.notes || scope.recordings,
      metadata: scope.metadata,
      root: resolve(workspaceContentPath(workspace)),
      stateRoot: workspace.path,
      remote,
      base: store.fileBase(link.projectId),
      includes: (path) => scopeIncludes(scope, path, reviewed, attached),
      reconcile,
      signal: client.signal,
      allowDeletions: link.allowDeletions,
      label,
      maxFileBytes: PROJECT_MAX_FILE_BYTES,
    });
```

`enabled: false` 只关闭原有普通材料通道；`metadata: false` 关闭案件记录通道。开启案件记录不会重新开启云盘材料复制。

还必须在接收或保存 metadata 范围变化时遗忘旧比较基线。否则“仅共享 metadata → 全部关闭”会走上述提前返回，wrapper 没有机会清理基线；以后重新开启时，平台因关闭范围而删除的副本可能被误当作真正的远端删除。

将以下同一代码块分别插入两处：

- `applyRemote`：`const settings = pending.some(...) ? link.settings : ...;` 定义之后、`const tasks = await taskStore(config);` 之前。
- `saveProjectSyncSettings`：已有 link 的 `else` 分支内，`store.updateLink(workspace.id, { settings, lastError: null });` 之前。

```ts
  if (!settings.scope.metadata || settings.scope.metadata !== link.settings.scope.metadata) {
    const metadataBase = store.fileBase(link.projectId);
    for (const [key, entry] of metadataBase.entries()) {
      if (lexorderSyncPath(entry.path)) metadataBase.drop(key);
    }
  }
```

只清 metadata 比较基线，文件原件保留；普通材料、review 与任务基线继续由原逻辑管理。插入 `else` 分支时跟随所在层级缩进。

### C. 撤销共享或登出前计入未上传案件记录

在同文件 `localChanges` 中，`pending` 定义替换为：

```ts
  const pending = store.pendingOps(link.projectId).length + (await calendarStore(config)).pending(link.workspaceId).length
    + (supportAvailable && link.settings.scope.reviews ? await pendingReviewChanges(stateRoot, store.reviewBase(link.projectId)) : 0)
    + (supportAvailable ? await pendingLexorderChanges(stateRoot, store.fileBase(link.projectId)) : 0);
```

该计数不依赖本轮 metadata 开关：关闭共享范围后仍在本地编写的案件资料属于未上传工作，下载副本在撤销共享时应按既有逻辑保留。没有新增确认步骤或授权机制。

随后原有 `const base = store.fileBase(link.projectId).entries();` 改为：

```ts
  const base = documentFileBase(store.fileBase(link.projectId)).entries();
```

普通材料扫描不会把隐藏的案件记录全部计作被删除。

### D. 案件记录变化触发已有同步调度

同文件 `refreshWatchers` 的文件变动回调里，将现有 `const parts = ...` 至紧随其后的两个判断整体替换为以下代码：

```ts
        const parts = String(name ?? "").split(/[\\/]/);
        if (parts[0] && !syncExcluded(parts[0])) scheduleProjectSync(config);
        else if (lexorderSyncPath(parts.join("/")) || parts.join("/") === ".legalwork/lexorder") scheduleProjectSync(config);
        else if (parts.slice(0, 3).join("/") === ".opencode/legalwork/reviews") scheduleProjectSync(config, REVIEW_DEBOUNCE_MS);
```

支持目录已有 watcher，案件记录文件变化以及 `lexorder` 目录本身的创建、删除或重命名均触发原调度；沿用上游定时重试、登出 flush 和连接中断处理。

### E. 恢复删除与冲突处理使用正确目录

同文件 `case "restore_files"` 中，保留 `const base = store.fileBase(link.projectId);`，将其后的整个 `for (const [key, entry] of base.entries()) { ... }` 循环替换为：

```ts
      for (const [key, entry] of base.entries()) {
        const target = await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), entry.path);
        await withFileWriteLocks([target], async () => {
          await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), entry.path);
          const present = await stat(target).catch(() => null);
          if (!present) base.drop(key);
        });
      }
```

同文件 `case "use_theirs"` / `case "keep_mine"` 共享分支，在找到 `conflict` 之后，将 `const root = ...` 至 `store.dismissConflict(...)` 的代码替换为：

```ts
      const root = lexorderSyncFileRoot(workspace.path, workspaceContentPath(workspace), conflict.copyPath);
      const copy = await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), conflict.copyPath);
      const target = await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), conflict.path);
      await withFileWriteLocks([copy, target], async () => {
        await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), conflict.copyPath);
        await resolveLexorderSyncFile(workspace.path, workspaceContentPath(workspace), conflict.path);
        const present = await stat(copy).catch(() => null);
        if (input.action === "keep_mine") {
          if (!present) throw new ApiError(409, "project_conflict_copy_missing", "Your version is no longer there.");
          await copyFile(copy, target);
        }
        if (present) {
          const at = new Date();
          if (lexorderSyncPath(conflict.copyPath)) {
            await projectLexorderPath(workspace.path, "sync-trash", at.toISOString().replace(/[:.]/g, "-"),
              ...conflict.copyPath.split("/"));
          }
          await moveToSyncTrash(root, conflict.copyPath, at, workspace.path);
        }
      });
      store.dismissConflict(link.projectId, conflict.copyPath);
```

路径来自已保存的冲突记录；新增解析函数对案件记录逐级沿用 `projectLexorderPath` 的链接检查，元数据冲突副本的回收目标也按同一个时间戳逐级检查。恢复删除时对正本加锁，冲突操作同时锁定正本和副本，并在取得锁后再次检查路径。同步副本保留原引擎生成的名字，`matter/store.ts` 和法域 store 仍只读取固定正本；不会把冲突副本导入成另一份案件资料。

### F. 同仓平台接收、分类与 scope 过滤（必接）

已只读核对同仓 `data-service/core/src/projects/wire.ts` 和 `projects/http/resource-files.ts`。当前平台 `normalizeProjectPath` 只豁免隐藏的 reviews 路径；新增案件记录上传会明确返回 `400 invalid_request / invalid path`。即使只放宽路径，现有 `fileCategory` 仍会把它们归入 documents，因此必须把下面三处同时接入。该处沿用既有项目文件 API，不新建同步协议，也不扩大 wiki 的文件范围。

文件：`data-service/core/src/projects/wire.ts`。把 `ProjectFileCategory` 替换为：

```ts
export type ProjectFileCategory = "documents" | "notes" | "recordings" | "reviews" | "metadata";
```

在 `const REVIEW_DATA_PATH = ...` 后、`normalizeProjectPath` 前插入以下完整路径判断。仅豁免第一段 `.legalwork`；其后仍拒绝隐藏路径、遍历、控制字符、反斜线、Windows 盘符、临时文件与系统杂项，并沿用平台的长度和深度上限。`legal-context (…).json` 用于上游引擎保留的冲突副本，不会扩展为整个 `.legalwork` 目录。

```ts
function lexorderMetadataPath(path: string): boolean {
  const prefix = ".legalwork/";
  if (!path.startsWith(prefix) || path.length > 1024 || /[\\:\x00-\x1f\x7f]/.test(path)) return false;
  const relative = path.slice(prefix.length);
  if (!(relative.startsWith("lexorder/") || relative === "legal-context.json"
    || /^legal-context \([^/]+\)\.json$/.test(relative))) return false;
  const parts = relative.split("/");
  if (parts.length > 31) return false;
  return parts.every(part => part.length > 0 && part.length <= 255 && !part.startsWith(".")
    && !part.startsWith("~$") && !/\.(tmp|crdownload|part|partial)$/i.test(part)
    && !/^(thumbs\.db|desktop\.ini)$/i.test(part));
}
```

把 `fileCategory` 完整替换为：

```ts
export function fileCategory(path: string): ProjectFileCategory {
  if (REVIEW_DATA_PATH.test(path)) return "reviews";
  if (lexorderMetadataPath(path)) return "metadata";
  const top = path.split("/")[0].toLowerCase();
  if (top === "notes") return "notes";
  if (top === "recordings") return "recordings";
  return "documents";
}
```

把 `scopeAllows` 完整替换为下段。metadata 的判断必须位于 calendar 附件捷径之前，确保仅打开 calendar 或 documents 不会带出案件记录。

```ts
export function scopeAllows(scope: ProjectScope, path: string, reviewed: ReadonlySet<string> = new Set(), attached: ReadonlySet<string> = new Set()): boolean {
  const category = fileCategory(path);
  if (category === "metadata") return scope.metadata;
  if (scope.calendar && attached.has(pathKey(path))) return true;
  if (category === "documents") return scope.documents || (scope.reviews && reviewed.has(pathKey(path)));
  return scope[category];
}
```

把 `normalizeProjectPath` 中 `if (REVIEW_DATA_PATH.test(path)) return path;` 一行替换为：

```ts
  if (REVIEW_DATA_PATH.test(path) || lexorderMetadataPath(path)) return path;
```

`projects/http/resource-files.ts` 不需要新授权分支：`normalizeResourcePath` 对 wiki 继续拒绝所有隐藏路径，而 project 经上述标准化后使用 `scopeAllows`。`projects/http/file-routes.ts` 的列表、增量列表、上传和删除，以及 `content-route.ts` 的下载，都复用该范围判断；写入和删除继续在事务内复查 scope 并遵循条件版本语义，无需另建端点。`dropUnreviewedDocuments` 会因新增 metadata 分类而保留仍在 metadata 范围内的案件记录。

### G. 关闭 metadata 时按上游语义清理平台副本（必接）

文件：`data-service/core/src/routes/projects/[id]/route.ts`。现有 `const dropped = ...` 一行替换为：

```ts
    const dropped = (["notes", "recordings", "reviews", "metadata"] as const).filter((kind) => before[kind] && !scope[kind]);
```

其后的 `dropProjectFiles`、`nextFileSeq(..., true)` 与范围变更流程保持原样。这样关闭 metadata 后平台副本按既有策略移除，各机器本地副本保留；增量索引被要求重新列全量，避免陈旧条目仍被当成远端现存文件。只改客户端会持续上传失败；只改路径豁免会发生错误的 scope 分类，不能分开部署。

### 集成联调待办与现有边界

- 只有开启律所项目同步并启用“项目详情”（`metadata`）范围时，案件记录才传至已有律所服务；显示外发范围即可，不新增门槛。现有中文文案来自 `apps/app/src/i18n/locales/zh.ts` 的 `project_sync.scope_metadata`，开关由 `apps/app/src/react-app/domains/workspace/project-sync.tsx` 的 `SCOPE_ROWS` 渲染，位于“共享内容”区。
- 元数据独立通道仍用上游条件写、批量删除保护、重试、内容摘要与冲突显示；结构化记录不做行级自动合并。
- 元数据通道的临时文件和回收副本位于案件支持目录 `.legalwork/lexorder-sync/.legalwork/` 下，不在新增同步范围。手动解决冲突时的副本仍进入原有 `.legalwork/sync-trash/`。
- 上游原生同步引擎要求适配器实现带版本的扁平 `listFiles`；案件记录通道也保持该要求。`metadataStorage.list` 已保留 `lexorder/` 子目录并正确映射请求目录，供目录浏览使用；它不伪造缺失的 `listFiles` 能力。全量核对缺少该能力时会明确返回原有 `storage_listing_unsupported` 类型错误。
- 同仓平台当前明确拒绝新增隐藏路径；F/G 是完整必需接线。此批按任务约定只新增 fork 文件和提供集成代码块，没有直接修改或部署上游平台文件；不能将这些片段视作已经上线。
- 保留 `syncDocuments` 原有材料文件夹可用性检查：材料目录不可用时，这轮文件同步等待既有重试；支持目录和材料目录可用时分别按各自路径读写，不把支持目录当材料根使用。
- 本批禁止测试，因此未作双客户端联网联调。集成者应核对：只同步 metadata；材料目录与支持目录分离；同字段双端修改保留两份；关闭 metadata 不上传；撤销共享保留尚未上传的案件记录；法域及案件信息修改会触发刷新。

## 帮助索引、旧指南与注册账

本包新增 `docs/user-guide-zh/18-jurisdictions-sync.md`。`scripts/help-docs.mjs` 的 `helpDocFiles()` 已扫描整个 `docs/user-guide-zh/*.md`，无需再写文件名白名单；下列修改负责主题可发现性和旧页面文案一致性。

### 帮助技能主题

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的 Question / Read 表内，紧接“中国内地案件期限、改期与计算依据”一行添加：

```md
| 多法域、法院地与准据法、律所默认法域、中文界面策略、项目详情同步或只读案件卡 | [18-jurisdictions-sync.md](references/18-jurisdictions-sync.md) |
```

### 普通指南目录

在 `docs/user-guide/lexorder-mainland.md` 的 Entry / Operation / Detailed Chinese guide 表末尾添加：

```md
| Project Home → jurisdiction badge / Case card; project sharing → Project details | Set separate forum, multiple governing laws and comparison jurisdictions; use firm defaults for new matters; synchronize case metadata and download a read-only case card. | [Jurisdictions and sync](18-jurisdictions-sync.md) |
```

这里与原表一致使用帮助包中的同级文件名；帮助生成器将中英文手册放入同一 references 目录。

### 第一章法域说明

在 `docs/user-guide-zh/01-jurisdiction.md` 中，完整替换从 `## 设置案件法域` 到 `## 记录案件信息` 之前的段落，后续案件信息与法规库说明保留：

```md
## 设置案件法域

在 **设置 → 自定义 → 默认适用法域** 设置个人偏好；选择 **使用律所默认** 后，新案件采用对应服务器下发的默认值，律所未设置时使用产品默认。界面语言与案件法域分别保存。

打开 **创建项目** 表单，核对本次法院地、准据法和比较法的预填说明。创建时的明确选择优先于个人偏好和律所默认。组织默认只初始化新案件，不改写已有案件。

在案件标题旁点击法域摘要，再点击 **编辑案件法域**，可以独立设置法院地、多个准据法、比较法和资料核对日期。变更法院地不会替换已经选择的准据法；比较法只作研究参考。已有案件尚未设置时，会明确显示未设置。

中国香港目前仅为占位，未启用香港规则。法域或核对日期变更后，原日历计算和来源仍保留，请按现有需复核提示重新核对。

完整操作、引注档案覆盖范围、项目详情同步及案件卡下载，见 [多法域、律所默认、案件同步与案件卡](18-jurisdictions-sync.md)。

```

### 弹窗与帮助页对应

在 `scripts/help-docs.mjs` 的 `generateHelpScreens()` 返回值 `dialogs` 数组末尾追加以下两个对象，保留其余条目：

```js
{ id: "lexorder-multi-jurisdiction", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/multi-jurisdiction-editor.tsx" },
{ id: "lexorder-case-card", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/matter/case-card.tsx" },
```

发布集成时使用仓库既有 `docs:generate` / `docs:check` 更新和核对生成的帮助资源；本任务按任务单只做源码复查和自己的 typecheck，没有运行生成器、构建或测试。

### 接入账

在 `docs/lexorder/registration-points.md` 末尾追加以下完整小节。具体代码和符号位置均在本文前文；行号会随着其他并行任务变化，因此登记符号而非易失效的绝对行号。

```md
## LW-P11-MJ · 多法域、组织默认、律所同步与案件卡

详细接入代码见 [INTEGRATION-P11MJ.md](integration/INTEGRATION-P11MJ.md)。本包直接修改的已有文件仅为法域徽标和法域 store；以下共享入口由本次集成登记。

| 文件或入口 | 用途 |
| --- | --- |
| packages/types/package.json；apps/server/package.json | 三个共享子路径、两个服务端 schema 叶 bundle。 |
| routes/lexorder.ts；opencode-plugins/lexorder-tools.ts；wiki/agent-access.ts | 完整法域保存、组织默认、原子初始化、案件卡只读路由与工具、每轮法域提醒。 |
| lexorder/cite-check/{extract,service,export}.ts；前端 cite-check-client.ts / cite-check-panel.tsx | 复用原安全分段器，按法域取档案并集，并保留报告、标记、助手输出和 Excel 的覆盖快照。 |
| packages/types/src/org-policy.ts；data-service/core/src/contract/org-policy.ts | language 增加 zh、登记仅 default 模式的 lexorder.defaults。 |
| default-legal-context-store.ts；default-legal-context-section.tsx；create-project-modal.tsx；legal-context-client.ts；session-route.tsx；welcome-route.tsx；routes/workspaces.ts | 个人偏好迁移、恢复律所默认、目标服务器预填、仅新案件初始化。 |
| review-library-picker.tsx；review-prompt-library.tsx；connector-browser.tsx；onboarding/research-databases.tsx；sync-events.ts | 保持提示词身份的相关性排序、主动国家筛选和案件法域缓存刷新。 |
| eigenwelt-project-storage.ts；project-sync.ts | 同步记录索引、metadata 通道、范围变化基线、未上传计数、watcher、正确根目录的冲突恢复。 |
| data-service/core/src/projects/wire.ts；routes/projects/[id]/route.ts | 案件隐藏路径分类、metadata 范围约束及关闭范围后的平台副本清理。 |
| project-home.tsx | 标题旁挂载只读案件卡。 |
| scripts/help-docs.mjs；legalwork-help/SKILL.md；两份既有用户指南 | 新弹窗、帮助主题和第一章法域说明；第十八章自动进入帮助资源。 |
```

## 已作出的实现决定

1. **法院地与准据法独立。** 延续现有法院地枚举（内地、香港占位、未设置），多个外国准据法与比较法使用可扩展代码；未知保存值不删除。旧 forum-only 调用只在首次创建时取得单法域初值。
2. **英国代码在边界映射。** `GB-EW` 与上游研究用 `GB-EAW` 对应英格兰和威尔士；研究来源国家代码 `GB` 保留英国未细分含义，不冒充具体法律体系。香港继续占位。
3. **引注命中保守保留。** 并集包括法院地、准据法、比较法；多个档案或多个重叠读法都列待核。美国州档案按参考仓库继承联邦引注语法，不继承实体法适用结论。大陆沿用原核验器；所有外法域格式命中继续待核。
4. **排序只改变先后。** 优先级为准据法、法院地、比较法、其余；同类中精确法域优先于仅国家关联，同分保持原顺序。先用原序列完成提示词去重，再排序最终显示条目，保持条目 ID 稳定。
5. **默认按字段应用一次。** 本案显式值 > 个人偏好 > 组织默认 > 产品默认；`null` 与空数组不丢失。界面语言走原组织策略，不从中文语言推断案件法域，不把组织默认强制到已有案件。
6. **同步沿用已有 metadata 范围。** 中文标签为“项目详情”；不开新的共享开关。目录与支持数据可分离，脏数据、冲突恢复、范围开关和平台分类一起接入。结构化记录保留整文件冲突，不逐行合并。
7. **案件卡按需只读生成。** 同锁读取两份正本，生成确定性 Markdown 与摘要；查看/下载不落盘覆盖文件、不提供反向导入，更改继续走原案件接口。

## 核对过的来源与法律数据范围

- 本仓任务单 `docs/lexorder/dispatch/batch2/full-P11MJ.md`、根 `AGENTS.md`、`registration-points.md`、`INTEGRATION-P2/P4/P5/P5C/P6.md`，以及本文涉及的实际类型、store、路由、前端入口、同步引擎和同仓 data-service 源码。
- 旧参考仓库可读，固定于 [`zaenzhang/LexOrder@70bc32b2a24c30c43454cc6131397810a05dd415`](https://github.com/zaenzhang/LexOrder/tree/70bc32b2a24c30c43454cc6131397810a05dd415)。读取 10 个法域的 `profile.toml`、`citation.toml`、`sources.toml`；迁移 21 条引注正则与规范化模板，保留每份 `citation.toml` 的 blob SHA，另外两份 SHA 写入 notes。
- [英国国家档案馆中立引注示例](https://caselaw.nationalarchives.gov.uk/uksc/2024/1)、[新加坡司法机构中立引注示例](https://www.elitigation.sg/gd/s/2024_SGCA_28)、[欧洲电子司法门户 ECLI 组成说明](https://e-justice.europa.eu/topics/legislation-and-case-law/european-case-law-identifier-ecli_en?init=true)、[特拉华州法典 Title 1 § 101(b)](https://delcode.delaware.gov/title1/c001/index.html) 已核对官方格式依据。
- 各条规则的 `basis.officialUrls` 还保留对应官方法规页、法院裁判或公布材料，包括 Gesetze im Internet、Légifrance、e-Gov、日本最高裁、GovInfo 和纽约州法院等。访问或格式覆盖限制写入各自 notes；没有把搜索摘要当作实体法规正文导入。
- 资源、档案、每条规则均标 `status: draft`，不加入实体法规则。引注语法的来源通常是官方发布格式而非立法命令，因此 `basis.article` 明确写“不适用（引注格式，不是实体法规则）”；只有真正提供引注规定的 Delaware § 101(b) 写实际条号，不虚构其他法条依据。
- 参考档案的识别正则不是穷尽清单。例如 ECLI 序号可能含句点，日本案号、全角字符和罗马字样式也有覆盖限制；原规则保持可追溯，限制留在 notes。档案载入不代表相关法规已入库或仍有效。

## 复查、typecheck 与尚存边界

已完成两轮源码复查：第一轮关注类型、真实导入路径、旧调用兼容、法域角色、默认优先级与只读数据流；第二轮交叉检查并发锁、编辑保留、缓存作用域、提示词去重身份、同步根目录/范围变化/平台分类、核引报告覆盖信息在读取/标记/导出中的保留及本文件每个接入片段。

使用真实仓库源码与可用真实依赖，对本任务 18 个 TypeScript/TSX 文件执行 `strict: true`、`noEmit: true` 的定向类型检查：服务端/共享 11 个入口、前端 7 个入口，**本任务文件诊断均为 0**。服务端采用 NodeNext，前端采用 Bundler/React JSX；没有为缺少依赖伪造类型声明。

这不是全仓 typecheck 通过的声明。传递依赖仍有环境/基线诊断（本轮服务端 33 条、前端 37 条），包括未生成的 `core-skills.js`、OpenUI 依赖及既有库类型差异；没有越界修复，也没有运行构建来生成文件。本批任务明确禁止测试，未执行单元测试、集成测试、界面运行、双机同步联调或打包。

共享注册、平台接点和帮助生成尚需统一集成对话按本文合入。平台实际部署版本、跨设备冲突/撤销共享行为、安装版 schema bundle 及各法域识别覆盖率，必须在接入后的相应发布环节验证。本包不声称这些尚未运行的场景已经通过。
