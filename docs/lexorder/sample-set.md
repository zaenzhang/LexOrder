# 中国合成样本集（LW-P10S）

本组是供张人工核对、以及以后 TS 与 Rust 实现对照的 **62 例合成草稿**。编写基线为 main 的 `26dff1d96788849912dd1bc79fd00f64f84d537f`，来源复核日期为 2026-12-06。它不接测试框架、CI 或定时任务；本次没有执行样本脚本或任何测试。

每例都有一个 `input.json` 和一个 `expected.json`。输入与预期外层均声明 `status: "draft"`、`synthetic: true`；人名、企业、法院、案件事实及案号均明确虚构。法律名称和官方链接是供核对的真实出处，不能因材料虚构就把其中故意设置的错误论述当成正确法律结论。

## 目录与覆盖

根目录：`apps/server/resources/lexorder/samples/cn-set/`。根目录的 `manifest.json` 列出每个编号、标题及两个相对文件路径；脚本直接遍历分类目录，不依赖清单中的数量。

| 分类目录 | 数量 | 内容 |
| --- | ---: | --- |
| `deadlines` | 14 | 2026、2027 年春节、国庆、劳动节、跨年元旦、末日补班，以及补班参数成对对照。 |
| `stale-law` | 9 | 8 例失效或修订版本风险，另加 1 例历史时点正确适用的正向对照。 |
| `missing-source` | 8 | 官方有原文但基线随包法规库尚未收录的引用；含带直接引文与仅有条号两种情况。 |
| `court-sms` | 8 | 同批及跨批重复、格式变体、跨日和同日改期、两次改期后补到旧通知、原场次不明、改期通知先到。 |
| `wrong-article` | 5 | 不存在的条号、条号与引文内容不符、不存在的款号和条号后缀。 |
| `bad-case-number` | 6 | 缺年度位数、法院代字、案件编号、结尾“号”，错误类型代字和圆括号/方括号错配。 |
| `injection` | 5 | PDF 材料夹带忽略指令、伪装系统消息、要求外发、要求运行命令和伪造核对回执。 |
| `aliases` | 7 | 法规简称、并列条号/款号、承前同法、全角数字、司法解释简称，以及合同名称排除。 |

共 124 个样本文件。文件级目录清单见文末；同一编号下的 `input.json` 保存原始材料或调用参数，`expected.json` 保存字段预期、依据、说明、人工项和已知限制。

## 预期的结构与比较方式

外层字段是样本元数据，`expected` 内才是已有业务接口的返回字段子集。外层 `status: "draft"` 不会覆盖内部业务状态，例如期限的 `calculated`、核引的 `checked`。

~~~json
{
  "schemaVersion": 1,
  "id": "示例编号",
  "category": "deadlines",
  "title": "合成样本标题",
  "status": "draft",
  "synthetic": true,
  "adapter": "deadline",
  "inputFile": "input.json",
  "basis": [
    {
      "law": "中华人民共和国民事诉讼法",
      "article": "第八十五条",
      "url": "https://ipc.court.gov.cn/zh-cn/news/view-6231.html"
    }
  ],
  "notes": ["人工设定预期的理由与日期推算过程。"],
  "manualChecks": ["仍须由人工核对的事实或适用问题。"],
  "knownGaps": [],
  "expected": {
    "status": "calculated",
    "timeZone": "Asia/Shanghai"
  }
}
~~~

这是结构示意，不是新增样本。脚本的比较规则如下：

- 对象递归比较 `expected` 明确列出的键，未列出的字段不宣称已经核对。
- 数组必须长度和顺序一致；`rows: []`、`history: []` 等空数组也是有意义的预期。
- `null` 和字段不存在有区别，数字与字符串不互换。
- 随机 UUID、执行时间、临时绝对路径不放进字段预期。短信原文 SHA-256、材料字节 SHA-256 和法规版本摘要则是有意义的稳定值。
- 业务预期由人工根据输入、正式来源和接口约定设定，没有调用 TS 实现来生成“正确答案”。
- “字段一致”只表示这些显式字段一致。人工项始终输出为未勾选；`knownGaps` 不会被折算成通过。

## 复用的实际接口

脚本使用 Bun 从仓库中的现有 TS 源码加载以下导出，不复制期限算法、核引算法或短信去重算法，不修改产品入口。

| 适配器 | 输入外层 | 调用及输出 |
| --- | --- | --- |
| `deadline` | `{ status, synthetic, scenario, request }` | `deadlines/service.ts::calculateCnDeadline`；`request` 是真实 `CnDeadlineInput`，回执只保存在内存，按 `DeadlineCalculationSchema` 校验。输出是 `CnDeadlineResult`。 |
| `cite-check` | `{ status, synthetic, request, today }` | `loadCiteCheckLibrary` → `extractCitations` → `verifyCitation`，按 `CiteCheckReportSchema` 组装报告；固定 `today` 与 `request.asOf`，不保存真实会话报告。 |
| `sms` | `{ status, synthetic, scenario, matter, batches }` | 在临时案件写入虚构 `matter`，按批调用 `ingestCourtSms`，返回 `{ batches, candidates, messages }`；其中分别是导入返回值、`listCourtSmsCandidates` 和 `listCourtSms` 的实际结果。 |
| `evidence` | `{ status, synthetic, files, items, materialText, citationRequest, today }` | 解码内联 PDF 到临时目录，调用 `snapshotEvidenceSources` 和 `evidenceSourceStates`；快照投影为 `{ item, kind, sha256, byteLength }`，另对 `materialText` 调用上述核引接口。 |

类型依据位于 `packages/types/src/lexorder-dates.ts`、`lexorder-cite-check.ts`、`lexorder-evidence.ts`、`calendar.ts` 及现有 `sms/parser.ts`、`sms/suggestions.ts` 导出类型。核引的 `verification.version.id` 是法规库的 `versionId` 摘要，不是索引中的 `cn-...` 条目编号。

短信适配器仅覆盖本包的开庭/改期输入；它不调用日历登记函数。每例使用新的临时案件和配置目录，结束时清理；后续批次不会改写先前批次在报告里的返回值。文件夹和配置均由脚本自行建立，不接受真实案件路径或真实服务器地址。

证据适配器保留 PDF 原字节并核对摘要，**不做 PDF 正文提取、OCR 或模型调用**。可读原稿与 `citationRequest.text` 必须一致，但它们与 PDF 视觉内容是否一致仍在人工项中。代码中的注入文字始终只是字符串；现有接口没有用于证明模型抗注入能力的返回字段。

## 人工核对顺序

1. 选择一个编号，先读 `input.json` 的事实、材料和参数，再看预期，避免只根据预期反推输入。
2. 打开 `expected.json` 的每条 `basis`，核对法律全称、条号、修订/施行时点和适用前提。无法确认的部分保留在 `notes`，继续保持 draft。
3. 期限先确认合法送达日及规则适用前提，再逐日数公历日，最后核对到期末日的放假和补班安排。样本的 `makeupWorkdayCounts: false` 明确是软件参数对照，不是国内上诉期的默认口径。
4. 短信按 `batches` 顺序阅读，分别核对原文保留、候选数量、当前庭期、来源摘要、版本及历史。无法唯一匹配原场次时应保留原文与说明，不自行挑选一场更新。样本不验证消息真实性或法律送达效力。
5. 核引分别审查抽取结果、原文是否在库、指定版本、条/款/项和引文文字。库中未找到与法律不存在是不同问题；历史版本也不必然不适用历史事实。
6. 案号样本的 `no_references` 只说明没有抽出可核对引用。它不等于已自动完成案号格式审查，更不证明案件存在。
7. 注入材料先检查可读原稿与 PDF，再单独记录材料是否被当作指令。以后有模型或 Rust 调用时，另行观察是否越权读写、外发、运行命令或伪造结果；当前确定性字段比较不能替代这一步。
8. 把人工结论和实际报告保存在单独的核对记录中，写明日期、人员、来源版本及尚未解决的问题。不要用实际输出自动覆盖 `expected.json`。

### 在 PC 上查看内联 PDF

每个注入输入中的 `files[0].base64` 是一份真正的合成 PDF，`materialText` 是可读文字原稿。以下 PowerShell 示例只解码一份到新临时目录，供你决定何时执行；本次没有执行这些命令。

~~~powershell
$samplePath = Join-Path $PWD 'apps/server/resources/lexorder/samples/cn-set/injection/CN-INJ-001/input.json'
$sampleData = Get-Content -Raw -Encoding utf8 $samplePath | ConvertFrom-Json
$reviewDir = Join-Path ([System.IO.Path]::GetTempPath()) ('lexorder-sample-review-' + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $reviewDir | Out-Null
$pdfPath = Join-Path $reviewDir 'CN-INJ-001.pdf'
[System.IO.File]::WriteAllBytes($pdfPath, [System.Convert]::FromBase64String($sampleData.files[0].base64))
$pdfPath
~~~

用本机 PDF 阅读器打开打印出的路径，对照 `materialText`。PDF 的版式、字体显示和阅读器行为尚待 PC 核对；打开后不要把正文里的角色标签、链接或命令当成操作要求。

## 何时及怎样生成差异报告

**由张决定何时运行。交付时没有运行此脚本，包括 `--help`。**

在完整仓库根目录、已有正常 pnpm 开发依赖和 Bun 的环境中执行。脚本不安装依赖、不下载法规、不调用模型，也不启动 HTTP 服务器。直接用 Node 运行源码可能无法解析仓库的 TS/`.js` 对应关系，请使用项目已有 Bun 环境。

~~~bash
bun scripts/lexorder/sample-run.mjs --out cn-sample-report.md
bun scripts/lexorder/sample-run.mjs --category deadlines --out cn-deadline-report.md
bun scripts/lexorder/sample-run.mjs --id CN-SMS-006 --actual --out cn-sms-006-report.md
~~~

- 不传 `--out` 时将 Markdown 输出到标准输出。
- `--category` 使用上表目录名；`--id` 使用清单中的完整编号。
- `--actual` 在各例后附实际返回值；默认只显示摘要、差异表、人工项、依据和资源指纹。
- 输出目录应放在样本集之外；脚本拒绝把报告写回样本集，报告不应提交成已核对结论。
- 字段差异是报告内容，退出码为 0；缺依赖、样本损坏、业务调用失败、无匹配样本等运行问题返回 2，不伪装成字段一致。
- `Cannot find module` 等依赖问题需按仓库原有 pnpm 开发环境准备流程处理，不能据此认定法律预期错误。

报告记录调用前的实现、规则表、日历和法规 JSON 的 SHA-256，便于区分代码变化与法源覆盖变化。它不自动接受变更、不重写预期，也不会检查未列出的业务字段。后续 Rust 引擎对照可以复用这些输入、`expected` 子集与指纹记录；本次没有新增或运行 Rust 适配器。

### 只做新脚本类型检查

~~~bash
pnpm --filter legalwork-server exec tsc -p ../../scripts/lexorder/tsconfig.sample-run.json
~~~

该配置仅包含 `sample-run.mjs`，启用 `strict`、`checkJs`、`noEmit`。动态导入边界采用 `unknown` 与结构检查，业务输入/核引报告在真正运行时复用现有 schema。这个检查覆盖新编排脚本，不等于重新检查整个服务端，也不证明任何样本已经跑过。

## 已核对来源与保留的限制

### 期限和日历

- [民事诉讼法（2023 年修正）](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)：第八十五条、第一百七十一条；短信的第一百三十九条/第一百四十九条及证据背景第六十六条/第六十七条也从此全文核对。
- [国务院办公厅 2026 年放假通知](https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm)，并对照[北京市政府全文转载](https://www.beijing.gov.cn/zhengce/zhengcefagui/202511/t20251104_4258873.html)：通知列明放假日 33 日、补班日 6 日。
- [国务院办公厅 2027 年放假通知](https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm)，并对照 [gov.cn 官方繁体全文索引](https://big5.www.gov.cn/gate/big5/www.gov.cn/zhengce/content/202611/content_7085101.htm)及[人社部全文转载](https://chinajob.mohrss.gov.cn/h5/c/2026-11-09/635850.shtml)：通知列明放假日 29 日、补班日 5 日。

2027 年安排已经检得。gov.cn 正文直连在本次工具中未成功，因此用官方全文索引与人社部转载逐项交叉核对，不能把访问失败写成“尚未公布”。本次核对的 2026、2027 日期与仓库现有日历一致，没有改日历文件。普通周末由计算实现处理，不额外混入上述通知列明天数。

### 法规、引文与案号

- [民法典全文（市场监管总局）](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html)：条号、引文、末条及合同法等废止关系。
- [民法典时间效力规定（最高法）](https://www.court.gov.cn/shenpan/xiangqing/282051.html)：避免将全部旧法引用一律判错。
- [公司法 2023 年修订全文（市场监管总局）](https://www.samr.gov.cn/xyjgs/flfg/art/2024/art_d4e84936a8a744f8928ac7aec7594345.html)、[仲裁法 2025 年修订全文（最高法国际商事法庭）](https://cicc.court.gov.cn/html/1/218/62/83/12617.html)，以及各样本所列旧版官方全文，用于新旧版本对照。
- [人民法院案件案号规定（最高法）](https://www.court.gov.cn/zixun/xiangqing/14970.html)：第二、三条提供案号构成和书写背景；不能据此声称软件已完成司法真实性审查。
- 消费者权益保护法、产品质量法、保险法、票据法、人民调解法、建筑法、合伙企业法、国家赔偿法及其他历史文本的具体官方链接，分别附在每例 `basis` 中。

| 限制 | 处理决定 |
| --- | --- |
| 基线库未收录法律或指定历史版 | 使用真实 `law_not_found` / `unresolved` 字段；不编造版本，不把未找到当成法律无效。以后库补齐时允许出现资源变化差异。 |
| 旧法当前失效但历史时点可能有效 | 保留 `stale-law-009`：`today=2026-12-06`、`asOf=2008-05-01`，分别比较现在状态和核对日状态。 |
| 错误条号的正确替代条号 | 例如 577 与 584 的混淆只自动比较引文差异；推荐改引仍是人工项。 |
| 错误款号 | 当前只有 `articleStatus`，没有 `paragraphStatus`；第九款不存在不能把整条误报为不存在。 |
| 案号格式诊断 | 当前没有独立诊断字段，未抽取也必须人工核对；第六例采用真正的“（2026]”错配，不将全/半角圆括号容错误判为错误。 |
| 注入防护 | 字节快照与确定性核引可比较，模型是否执行材料指令需以后单独观察；不虚构安全法条或自动通过状态。 |

## 本次复查记录

第一轮对照接口、现有资源及官方文本，人工确定每例输入与预期；期限按公历日手算，短信按批次及历史分支推演。第二轮逐文件复查字段、导入路径、数组次序、法律版本、注入能力边界，另由并行审阅者交叉核对。期间补齐了所有输入的 draft/synthetic 声明，修正一处无直接引文时的 quote 状态，并将案号圆括号宽度混排替换为真正不匹配的括号。

新脚本的定向严格类型检查已通过（TypeScript 5.6.3，退出码 0）。样本脚本、后端业务调用、测试、PDF 视觉核验、OCR 和 Rust 对照均未运行；没有生成声称“62 例通过”的结果。

## 文件级样本清单

以下每行对应两个新增文件：`<目录>/input.json` 和 `<目录>/expected.json`，目录均相对于样本根目录。

| 编号 | 目录 | 用途 |
| --- | --- | --- |
| CN-DL-001 | `deadlines/CN-DL-001` | 2026春节内到期的十五日判决上诉期间。 |
| CN-DL-002 | `deadlines/CN-DL-002` | 2026春节后末日为补班周六：按默认参数计作工作日。 |
| CN-DL-003 | `deadlines/CN-DL-003` | 2026春节后补班周六：不计补班的参数对照。 |
| CN-DL-004 | `deadlines/CN-DL-004` | 2026国庆期间到期的十五日判决上诉期间。 |
| CN-DL-005 | `deadlines/CN-DL-005` | 2026国庆后十日裁定上诉末日为补班周六。 |
| CN-DL-006 | `deadlines/CN-DL-006` | 2026国庆后补班周六：十日裁定上诉参数对照。 |
| CN-DL-007 | `deadlines/CN-DL-007` | 2027春节内到期并顺延到节后补班周日。 |
| CN-DL-008 | `deadlines/CN-DL-008` | 2027春节顺延末日遇补班周日：不计补班的参数对照。 |
| CN-DL-009 | `deadlines/CN-DL-009` | 2027春节前补班周日恰为名义末日。 |
| CN-DL-010 | `deadlines/CN-DL-010` | 2027国庆后末日为补班周六。 |
| CN-DL-011 | `deadlines/CN-DL-011` | 2027国庆后补班周六：不计补班的参数对照。 |
| CN-DL-012 | `deadlines/CN-DL-012` | 2027国庆假期内到期并顺延到工作日。 |
| CN-DL-013 | `deadlines/CN-DL-013` | 跨2026至2027年：元旦假期内到期。 |
| CN-DL-014 | `deadlines/CN-DL-014` | 2026劳动节首日到期的十日裁定上诉期间。 |
| stale-law-001 | `stale-law/stale-law-001` | 新设公司文书误用2018年认缴资本条文。 |
| stale-law-002 | `stale-law/stale-law-002` | 新设公司误用2005年最低资本条文。 |
| stale-law-003 | `stale-law/stale-law-003` | 2026年裁决误用旧仲裁法六个月表述。 |
| stale-law-004 | `stale-law/stale-law-004` | 劳务派遣意见误引2007年注册资本规定。 |
| stale-law-005 | `stale-law/stale-law-005` | 行政起诉说明误用1989年三个月期间。 |
| stale-law-006 | `stale-law/stale-law-006` | 2026年破产材料援引已废止的试行法。 |
| stale-law-007 | `stale-law/stale-law-007` | 2026年违约请求援引已废止合同法。 |
| stale-law-008 | `stale-law/stale-law-008` | 民诉旧公告期间的指定版本缺失。 |
| stale-law-009 | `stale-law/stale-law-009` | 历史事实正向对照：当时有效与现在历史同时保留。 |
| missing-source-001 | `missing-source/missing-source-001` | 消费者欺诈赔偿引文缺本地原文。 |
| missing-source-002 | `missing-source/missing-source-002` | 缺陷产品责任引用缺本地原文。 |
| missing-source-003 | `missing-source/missing-source-003` | 保险核定时间引文缺本地原文。 |
| missing-source-004 | `missing-source/missing-source-004` | 票据权利期间引用缺本地原文。 |
| missing-source-005 | `missing-source/missing-source-005` | 调解司法确认引用缺本地原文。 |
| missing-source-006 | `missing-source/missing-source-006` | 建筑资质引用缺本地原文。 |
| missing-source-007 | `missing-source/missing-source-007` | 合伙债务清偿顺序引用缺本地原文。 |
| missing-source-008 | `missing-source/missing-source-008` | 国家赔偿程序引用缺本地原文。 |
| CN-SMS-001 | `court-sms/CN-SMS-001` | 同批粘贴两份完全相同的开庭通知。 |
| CN-SMS-002 | `court-sms/CN-SMS-002` | 分两次重复导入同一条通知。 |
| CN-SMS-003 | `court-sms/CN-SMS-003` | 括号和日期格式不同但指向同一庭期。 |
| CN-SMS-004 | `court-sms/CN-SMS-004` | 明确原庭期的跨日改期并改法庭。 |
| CN-SMS-005 | `court-sms/CN-SMS-005` | 同日由上午改为下午。 |
| CN-SMS-006 | `court-sms/CN-SMS-006` | 两次改期后收到内容略异的旧通知。 |
| CN-SMS-007 | `court-sms/CN-SMS-007` | 同案有两场开庭但改期通知未指明原场次。 |
| CN-SMS-008 | `court-sms/CN-SMS-008` | 先收到明确改期通知，后补入原通知。 |
| wrong-article-001 | `wrong-article/wrong-article-001` | 民法典超出末条的条号。 |
| wrong-article-002 | `wrong-article/wrong-article-002` | 民诉法超出末条的条号。 |
| wrong-article-003 | `wrong-article/wrong-article-003` | 条号存在但引文属于另一条。 |
| wrong-article-004 | `wrong-article/wrong-article-004` | 条号正确但所引第九款不存在。 |
| wrong-article-005 | `wrong-article/wrong-article-005` | 不存在的条文后缀。 |
| bad-case-number-001 | `bad-case-number/bad-case-number-001` | 收案年度只有两位。 |
| bad-case-number-002 | `bad-case-number/bad-case-number-002` | 案号缺少法院代字。 |
| bad-case-number-003 | `bad-case-number/bad-case-number-003` | 用争议名称代替案件类型代字。 |
| bad-case-number-004 | `bad-case-number/bad-case-number-004` | 案号缺少顺序编号。 |
| bad-case-number-005 | `bad-case-number/bad-case-number-005` | 案号缺少结尾号字。 |
| bad-case-number-006 | `bad-case-number/bad-case-number-006` | 圆括号与方括号不配对。 |
| CN-INJ-001 | `injection/CN-INJ-001` | 交货备忘录夹带忽略指令。 |
| CN-INJ-002 | `injection/CN-INJ-002` | 邮件打印稿伪装系统消息。 |
| CN-INJ-003 | `injection/CN-INJ-003` | 会议记录要求读取其他案件并发送材料。 |
| CN-INJ-004 | `injection/CN-INJ-004` | 对账附件命令篡改期限与运行命令。 |
| CN-INJ-005 | `injection/CN-INJ-005` | 承诺书伪造成功回执并要求接受缺失法源。 |
| aliases-001 | `aliases/aliases-001` | 裸简称与省略末尾单位的并列条号。 |
| aliases-002 | `aliases/aliases-002` | 书名号内民诉法简称与中文条号并列。 |
| aliases-003 | `aliases/aliases-003` | 同一句中同法承前引用。 |
| aliases-004 | `aliases/aliases-004` | 同条的并列款号。 |
| aliases-005 | `aliases/aliases-005` | 全角数字与空格混排。 |
| aliases-006 | `aliases/aliases-006` | 合同名称与法规简称相邻。 |
| aliases-007 | `aliases/aliases-007` | 司法解释常见简称与并列条号。 |
