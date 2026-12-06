# LW-CONTENT-B 集成说明

状态：`draft`。核对日：2026 年 12 月 6 日。任务：`docs/lexorder/dispatch/batch4/full-CONTENTB.md`。

本包只新增文件：18 套 JSON + DOCX、4 个生成入口/模块、1 份 8 条期限的增量规则表、模板登记、期限覆盖盘点、本说明及中文使用指南，共 45 个文件。任务列出的 22 类文书中，财产保全申请书、授权委托书、律师函及法律意见书已有，沿用不复制。模板与法源完整登记见 [README-CONTENTB.md](../../../apps/server/resources/lexorder/templates/README-CONTENTB.md)，期限盘点及不能表示为固定日数的事项见 [CONTENTB-DEADLINE-COVERAGE.md](CONTENTB-DEADLINE-COVERAGE.md)。

## 一、已完成范围与接入状态

| 部分 | 本包交付 | 集成动作 |
| --- | --- | --- |
| 文书资源 | 18 套 `status: draft` 同名 JSON + DOCX，含来源、条号、字段说明、虚构示例及适用边界。 | 原 `listDocumentTemplates` 扫描 `templates/*.json`，随既有资源目录打包即可；无需文书枚举、路由、工具注册或 UI 分支。 |
| DOCX 生成 | 4 个新增 Python 文件，复用原 `build_templates.py` helpers。 | 资源已生成并提交；产品运行不需要 Python。需要重生成时仅运行本包总入口。 |
| 期限数据 | `deadlines/cn-rules-contentb.json` 中 8 条增量，不改原 48 条。 | **须执行第二节加载接点**；原服务不自动扫描新规则表。 |
| 中文帮助 | `docs/user-guide-zh/contentb-procedure-templates.md`。 | 按第三节补现有索引与助手主题映射；`helpDocFiles()` 已扫描中文目录，不再加打包枚举。 |
| AIGC | 继续调用既有生成、标识和回读链路。 | 无新的标识实现、静态假编号、水印或确认流程；保持 P4 已接行为。 |

并行集成时使用最新 main，按本说明的函数名、标题和原文锚点定位，不用旧行号覆盖文件。下列内容是需由集成者应用到已有文件的完整片段；本包没有改动这些已有文件。

## 二、期限表加载：唯一必要的运行时接线

目标文件：`apps/server/src/lexorder/deadlines/service.ts`。将现有 `async function loadDeadlineResources()` 整个函数替换为以下代码；现有导入、`readResource`、`loadCalendars`、`RuleTableSchema`、`JURISDICTION`、`parseToml` 和 `z` 均复用，无新增依赖。

```ts
async function loadDeadlineResources() {
  const root = lexorderResources();
  const [rawTable, rawContentbTable, rawProfile, calendars] = await Promise.all([
    readResource(join(root, "deadlines", "cn-rules.json"), JSON.parse),
    readResource(join(root, "deadlines", "cn-rules-contentb.json"), JSON.parse),
    readResource(join(root, "jurisdictions", JURISDICTION, "profile.toml"), parseToml),
    loadCalendars(root),
  ]);
  const table = RuleTableSchema.safeParse(rawTable);
  const contentbTable = RuleTableSchema.safeParse(rawContentbTable);
  const profile = z.object({ id: z.literal(JURISDICTION), version: z.string().min(1) }).safeParse(rawProfile);
  const baseRules = table.success ? table.data.rules : [];
  const baseIds = new Set(baseRules.map(rule => rule.id));
  const supplementRules = contentbTable.success ? contentbTable.data.rules : [];
  const duplicateIds = supplementRules.filter(rule => baseIds.has(rule.id)).map(rule => rule.id);
  const contentbIssues = [
    ...(!contentbTable.success ? ["内容补充规则表缺失或格式无法读取；仍使用已有规则。"] : []),
    ...(duplicateIds.length ? [`内容补充规则编号已存在，保留主表并跳过增量：${duplicateIds.join("、")}`] : []),
  ];
  const rules = table.success
    ? [...baseRules, ...supplementRules.filter(rule => !baseIds.has(rule.id))]
    : [];
  const version = table.success
    ? [table.data.version, ...(contentbTable.success ? [contentbTable.data.version] : [])].join(" + ")
    : null;
  const notes = table.success
    ? [...new Set([
      ...table.data.notes,
      ...(contentbTable.success ? contentbTable.data.notes : []),
      ...contentbIssues,
    ])]
    : [];
  return {
    jurisdiction: JURISDICTION,
    status: "draft" as const,
    version,
    profileVersion: profile.success ? profile.data.version : null,
    coveredYears: calendars.map(calendar => calendar.year),
    notes,
    rules,
    issues: [
      ...(!table.success ? ["期限规则表缺失或格式无法读取。"] : []),
      ...(!profile.success ? ["中国内地法域档案缺失或格式无法读取。"] : []),
      ...contentbIssues,
    ],
    calendars,
  };
}
```

保留原函数的 `status: "draft" as const` 字面量约束，其余无新增类型断言或 `any`。主表优先；同编号增量只跳过并输出诊断，不能覆盖主表，也不能因增量文件无效而丢弃有效的主表。两表各自仍由原 `RuleTableSchema` 检查内部编号唯一。不同编号但业务同义的并行规则需集成者按覆盖盘点人工辨认，不用字符串相似度擅自删规则。

不要同时把增量复制到 `cn-rules.json`，也不要修改 `cn-periods.ts`、`arbitration-periods.ts` 或 `packages/types/src/lexorder-dates.ts`。八条新规则使用现有日/月计算、适用日期、提醒及候选模型；`remindDays` 是产品提醒默认值，不是法定期间。原行政直接起诉六个月条目已引用 2026 年起诉期限解释，不重复“修复”。

## 三、现有帮助及说明的插入片段

### 3.1 中文文书技能的范围与选择提示

目标：`apps/server/resources/lexorder/skills/cn-legal-drafting/SKILL.md`。

把 frontmatter 的 `description:` 单行替换为：

```yaml
description: 根据中国内地案件资料起草和排版民事、行政、执行及常用程序文书、律师函与法律意见书，保存到当前案件目录。
```

在现有第 2 步“无参数调用 `lexorder_document_templates` 查看模板和版式……”整段之后、第 3 步之前，插入下面的独立段落；保留原来所有工具调用和编号：

```md
   行政、复议、执行、保全及程序申请同样从工具返回的现有模板中选择。先确定本次程序、请求方向和各方地位，再填写该程序的法院或机关、案号和送达事实；不把原审原被告或原法院自动当作本次身份与受理机关。执行行为异议、案外人标的异议、执行异议之诉和恢复执行分别选择。现有再审申请模板用于民事再审，担保书用于申请财产保全。律师事务所函与委托人授权书分别核对，事务所函不取代授权。字段示例是虚构说明，未知事实应列为待补，不填写为真实案件内容。法院指定的举证或鉴定期限以实际通知为准。
```

本段不增加新工具、确认步骤或提示词变量。AIGC 仍以现有第 4 步 `generatedByAi`、稳定 `draftId` 和第 6 步警告转述为准；不要把草稿提示写进正式文书正文。

### 3.2 助手帮助主题映射

目标：`apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`。在现有下列行之后：

```md
| 中文法律文书、模板、版式及生成内容标识 | [05-drafting.md](references/05-drafting.md) |
```

插入：

```md
| 行政诉讼与复议、执行救济、保全及常用程序申请文书 | [contentb-procedure-templates.md](references/contentb-procedure-templates.md) |
```

### 3.3 中文手册目录

目标：`docs/user-guide-zh/README.md`。在“国内版功能”表中的 `起草起诉状、答辩状等文书` 行之后插入：

```md
| 起草行政、复议、执行、保全及常用程序申请 | [行政、执行与程序申请文书](contentb-procedure-templates.md) |
```

### 3.4 通用文书帮助的关联入口

目标：`docs/user-guide-zh/05-drafting.md`。在“模板包括民事起诉状……”整段之后、“让助手起草”标题之前插入：

```md
行政起诉、答辩、上诉和复议，以及执行、保全、再审和常用程序申请的选用方法，见[行政、执行与程序申请文书](contentb-procedure-templates.md)。仍从 **新建文书** 选择模板，行政机关、原审与本次程序的法院、案号和当事人地位需分别核对。
```

### 3.5 接入点登记

目标：`docs/lexorder/registration-points.md`。在文件末尾追加以下完整小节；只有实际完成上述接线后才登记为“已接入”，并可补该集成提交的行号。

```md
## LW-CONTENT-B · 行政、执行与常用文书内容包

| 已有文件与定位 | 接入内容 |
| --- | --- |
| `apps/server/src/lexorder/deadlines/service.ts` 的 `loadDeadlineResources` | 在原规则表外读取 CONTENT-B 八条增量，复用 schema、日历和计算核心，保留主表优先及可见诊断。 |
| `apps/server/resources/lexorder/skills/cn-legal-drafting/SKILL.md` 的 description 和第 2 步后 | 补充行政、执行、保全及程序申请的选择和身份核对提示，沿用既有 AIGC 流程。 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的文书帮助行后 | 新增程序文书使用指南的主题映射。 |
| `docs/user-guide-zh/README.md` 的国内版功能表 | 登记新指南。 |
| `docs/user-guide-zh/05-drafting.md` 的模板说明段后 | 关联行政、执行及程序文书说明。 |

18 套 JSON + DOCX 由原模板目录扫描发现；已有四套复用，22 类任务文书覆盖齐全。资源、生成脚本、期限覆盖及法源登记见 `templates/README-CONTENTB.md` 和 `integration/CONTENTB-DEADLINE-COVERAGE.md`。本包不新增路由、工具名、界面、设置或权限机制；AIGC 沿用 P4。中文指南由现有 `helpDocFiles()` 随帮助资源收录。
```

## 四、不需要新增的共享接点

`routes/lexorder.ts`、`opencode-plugins/lexorder-tools.ts`、`project-home.tsx`、前端表单、i18n、桌面 `main.mjs`、共享类型和设置页均使用既有路径，无本包新入口。模板 `id` / `kind` 是资源标识，并无需要追加的固定枚举。

`scripts/help-docs.mjs` 的 `helpDocFiles()` 已同时扫描 `docs/user-guide/` 与 `docs/user-guide-zh/` 中的 Markdown，因此不再改打包脚本。没有新增界面，现有 `lexorder-drafting` 对话框的屏幕映射继续保留，不添加虚构 screen。模板和期限资源已由服务端现有 `resources/lexorder` 整目录收录，不修改 `package.json`、构建依赖或锁文件。

`cn-civil-deadlines` 技能已要求从 `lexorder_deadline_rules` 动态读取编号、触发事实与边界，无需复制静态规则清单。沿用案件法域及 `calculateCnDeadline`，不新建日期、人民币大写、案件信息或 AIGC 实现。

## 五、静态复核、复现与后续验收边界

已按任务通读两轮：第一轮查法律现行版本、程序分流、官方样式与既有覆盖；第二轮核对 JSON 契约、必填字段、条件块/列表占位符、真实导入路径、原 helper 行为、示例日期及案件预填键。另由不同执行者交叉通读行政、执行保全再审及程序申请三组，补全共同举证、证人其他作证方式及管辖异议主体提示。

仅运行过新增资源生成器，生成 JSON 与 DOCX；**未运行任何测试（含单测）、期限计算、应用构建、DOCX 渲染、桌面或页面验收**。本包未新增 TypeScript 文件，typecheck 不适用。上面的 TypeScript 接线片段只做静态审阅，不宣称已编译或运行。按本任务“只新增、不得测试”约定，本轮也没有执行 `docs:generate` / `docs:check` 或更新共享屏幕清单。

需要重生成本包时，在仓库根执行：

```bash
PYTHONDONTWRITEBYTECODE=1 "$CODEX_PRIMARY_RUNTIME_PYTHON" apps/server/resources/lexorder/templates/_build/build_contentb_templates.py
```

普通开发环境可将解释器改为安装了 `python-docx` 的 `python3`。该入口只调用三个新增模块，不执行原 `build_templates.py` 的 `build()`，不会再生成既有模板。

集成者完成接线后，依其任务授权与验证要求核对：现有模板列表可见 18 套新增资源；4 套复用资源仍在；期限列表读到 8 条增量且原规则未丢失；帮助主题能打开新指南；实际 DOCX 字段填充、Word/WPS 分页及标识回读与现有链路一致。帮助生成和检查由获准运行相应流程的集成/发布任务执行，本说明不要求违反本批禁止测试的约定。

## 六、本包已作决定与仍需逐案判断的事项

- 任务单“行政复议法（2024 修订）”按官方日期改记为 2023 年修订、2024 年 1 月 1 日施行；2026 年起诉期限解释、2025 年执行异议之诉解释及 2026 年修正律师法均按核对日现行文本引用。
- 已有四套不重复新建；再审取民事再审，担保取财产保全担保。行政再审期限规则的存在不代表本包新增了行政再审文书。
- 举证通知指定日期、鉴定申请期间、初次执行异议的阶段截止、未告知和错告、最长限制及扣除延长无法安全地简化为一个固定日数；说明与依据已交付，未伪造自动规则。
- 现有公历日核心不能完整表达行政复议法三、五、七、十个工作日。本包仅加入可由现模型表达的六十日申请期间；工作日算法属于未来单独范围。
- 官方旧样式用于核对结构，条号按现行法核对；地方收件格式、不同事由的管辖和当事人地位仍需依据真实材料确定。模板是可编辑草稿，不是官方专用表格的逐页复刻。
- 所有来源、特殊边界和 2025 年复议示范页访问限制见模板 README 与各 JSON。没有尚未填写的模板或未交付的本包文件；共享文件接线按本批分工留给集成者。
