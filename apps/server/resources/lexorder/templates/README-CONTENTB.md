# LW-CONTENT-B 文书补全与期限覆盖

状态：`draft`。法源核对日：2026 年 12 月 6 日。盘点基准为 `zaenzhang/Lexorder-lw@521513a70d9fb7e34072f5b5f0841c7c5eb712c5`。

本包完成任务单要求的 22 类文书覆盖：新增 18 套同名 JSON + DOCX，沿用已有 4 套。所有新增模板均为 `status: draft`，逐套在 `sources` 记录正式依据、条号和官方链接，在 `notes` 说明适用边界。字段示例全部虚构，空白 DOCX 只包含占位符和文书结构。既有资源、生成脚本、运行时代码及共享入口均未修改。

## 一、先盘点后补缺

基准模板目录已有 43 套 JSON + DOCX，包括民事起诉/答辩/上诉、通用及各案由要素式两状、商事仲裁及劳动仲裁、委托代理合同、收费确认书、代理词等。任务要求中的财产保全申请书、授权委托书、律师函和法律意见书已存在，未重复创建、改名或覆盖。新增后本包所依据的目录合计为 61 套；并行任务可能另有增量，应以发布版本实际目录为准。

期限侧已阅读 `deadlines/service.ts`、`cn-periods.ts`、`arbitration-periods.ts`、`packages/types/src/lexorder-dates.ts` 及资源规则表。基准 `deadlines/cn-rules.json` 有 48 条，行政直接起诉、复议后起诉、行政上诉、民事管辖异议、民事再审、执行异议救济、申请执行和诉前保全后起诉已覆盖。本包只新增 8 条确有缺口的规则，见 [期限覆盖盘点](../../../../../docs/lexorder/integration/CONTENTB-DEADLINE-COVERAGE.md)。

## 二、22 类文书登记

下表每个文件前缀均对应本目录中的 `.json` 字段说明和 `.docx` 占位模板。最后一列说明本包的处理，不改变已有文件状态。

| 文书 | 文件前缀 | 内容及适用边界 | 本包处理 |
| --- | --- | --- | --- |
| 行政起诉状 | `administrative-complaint` | 被诉行为、请求、利害关系、管辖、复议前置、起诉期间事实及附带规范审查。 | 新增 |
| 行政答辩状 | `administrative-defense` | 一审机关被告或二审被上诉人逐项回应，分开记录证据、规范依据、程序抗辩和补充情况。 | 新增 |
| 行政上诉状 | `administrative-appeal` | 区分原审裁判、送达、原审案号、上诉法院及各方本次地位，不套用于再审。 | 新增 |
| 行政复议申请书 | `administrative-reconsideration-application` | 单一行政行为、复议请求、机关管辖、既往受理、送达地址、履职/协议及附带请求。 | 新增 |
| 强制执行申请书 | `enforcement-application` | 生效依据、履行期限、剩余义务、已履行抵扣、利息及财产线索，限定民事执行。 | 新增 |
| 执行异议书 | `enforcement-objection` | 明确执行行为异议或案外人标的异议的类型、具体对象、请求及提出阶段。 | 新增 |
| 执行异议之诉起诉状 | `enforcement-objection-complaint` | 案外人排除执行、申请执行人准许执行分别填列，包含异议前置、轮候查封和解除措施。 | 新增 |
| 恢复执行申请书 | `enforcement-resumption-application` | 区分终本后发现财产、中止事由消失、执行和解未履行，核扣已履行款项。 | 新增 |
| 财产保全申请书 | `property-preservation-application` | 已有诉前/诉中、保全限额、财产线索、紧急性和担保字段。 | 沿用 |
| 证据保全申请书 | `evidence-preservation-application` | 证据载体、位置、持有人、证明对象、灭失风险、具体措施及担保。 | 新增 |
| 行为保全申请书 | `conduct-preservation-application` | 所求行为、范围、期间、损害、各方影响与担保；专门程序另核。 | 新增 |
| 担保书 | `preservation-guarantee` | 财产保全用，区分财产担保和第三人保证，明确限额、责任、期间和权限。 | 新增 |
| 管辖权异议申请书 | `jurisdiction-objection-application` | 民事一审的移送请求、管辖连接点及答辩期事实；说明一审无独立请求权第三人不适用。 | 新增 |
| 调查取证申请书 | `evidence-investigation-application` | 请求法院调取特定证据，逐项记保管主体、定位线索、待证事实与自行取得的客观障碍。 | 新增 |
| 鉴定申请书 | `appraisal-application` | 专门性问题、拟送鉴材料及质证情况、机构选择、指定申请期间及预交费用。 | 新增 |
| 延期举证申请书 | `evidence-deadline-extension-application` | 实际举证截止、申请日期、客观困难、未完成材料与拟延期日期。 | 新增 |
| 证人出庭申请书 | `witness-attendance-application` | 证人身份、联系、关系、亲身感知事实及出庭必要性，另记其他作证方式申请。 | 新增 |
| 再审申请书 | `civil-retrial-application` | 民事生效判决、裁定或调解书的再审请求、法定事由、期间和既往救济。 | 新增 |
| 授权委托书 | `power-of-attorney` | 已有民事代理事项、代理人、逐项权限和委托期限，特别权限不预填。 | 沿用 |
| 律师事务所函 | `law-firm-letter` | 律所委派证明、受函机关、事项阶段、律师执业信息及范围，与授权委托书配套。 | 新增 |
| 律师函 | `lawyers-letter` | 已有收件人、委托事项、经核实事实、函告要求、回复方式和出函主体。 | 沿用 |
| 法律意见书 | `legal-opinion` | 已有委托范围、审阅材料、分析、结论和使用限制。 | 沿用 |

授权委托书现有版本为民事诉讼用，行政、复议、仲裁及非诉授权应按各自程序核对和制作；律师事务所函不取代委托人授权。再审申请和担保书分别选择常见的民事再审、财产保全担保场景，不把行政再审、刑事申诉、人身安全保护令、借款保证或执行担保混成通用文书。

## 三、现有接口与 AIGC 标识

`drafting/service.ts` 的 `listDocumentTemplates` 扫描本目录全部 JSON，`id`、`kind` 不是固定文书枚举。新增资源随原目录打包后，由现有 **新建文书** 入口发现，无需增加路由、工具、固定目录或类型出口。字段继续使用 `text`、`multiline`、`amount`、`list`，重复列表、可选段落及 `{{cnAmount amount}}` 沿用现有渲染器与 `toChineseUppercaseAmount`。

行政及执行、保全、再审新程序使用独立的法院/机关、案号和当事人键，避免把原案法院或原被告错误带入新程序。普通民事程序申请可以沿用本案 `court`、`caseNumber`；申请人使用 `applicationParties` 并明确本次地位。上诉、复议、执行与再审的受理机关须按真实材料填写。模板 `example` 仅用于字段说明，既有界面按 `prefill` 初始化，不把示例写成案件事实。

AI 起草或改写时，继续调用 `generateDocumentDraft`，传 `generatedByAi: true`，使用创建时分配的稳定 `draftId`。现有服务在填充和排版后通过 `markGeneratedDocx` 写入并回读隐式标识，再计算交付摘要。手工填表、只排版和确定性编排不新增 AI 标识。空白模板不静态写入假的生成编号，也不加正文水印或新确认流程。

标识字段契约保持既有实现：`Label = "1"`；`ContentProducer`、`ContentPropagator` 使用配置主体；`ProduceID`、`PropagateID` 使用本次稳定内容编号；两个保留字段为空字符串。写入或回读失败时沿用既有“标识未写入”提示并交付文件。此说明不将隐式标识等同于全部发布合规要求，适用的显式标识、协议和日志事项仍依 P4 部署说明及[《人工智能生成合成内容标识办法》](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm)第四、五、九条核对。

## 四、期限增量与需要按事实处理的事项

新增数据位于 `../deadlines/cn-rules-contentb.json`，共 8 条：行政复议申请 60 日、行政一审普通程序被告答辩举证 15 日、行政管辖异议 15 日、行政二审答辩 15 日、行政再审 6 个月、特殊情况下申请延长行政起诉期限 10 日、保全或先予执行裁定复议 5 日、执行异议不予受理或程序驳回申请裁定复议 10 日。每条均含准确触发事实、法源链接、`draft` 和边界说明。

既有 48 条不重写、不复制。特别保留以下区分：

- 现有直接行政起诉六个月条目已引用 2026 年起诉期限解释，不宣称本包才修复该条。
- 法院指定的民事举证期、鉴定申请期不伪装成固定日数；普通一审最低十五日、二审新证据最低十日不是每案统一截止。
- 初次执行异议的阶段限制不同于裁定后复议十日或异议之诉十五日；法院审查期限不当作当事人提出期限。
- 终本后发现财产恢复执行不套用新的两年届满；执行和解后的恢复另核。
- 行政复议法三、五、七、十日期间为工作日，现有公历日核心不能完整表达，本包不私建计算器或加入误算条目。
- 未告知、告知错误、期间扣除、延长及多重最长限制需要多项事实，不能仅凭一个触发日生成完整法律结论。

新模板扫描与期限表加载机制不同。当前服务仅读取 `cn-rules.json`，8 条新规则须由下一轮按 [INTEGRATION-CONTENTB.md](../../../../../docs/lexorder/integration/INTEGRATION-CONTENTB.md) 合并加载；本包已交付完整接点，未改共享加载器。

## 五、核对过的官方来源

各套模板 JSON 中的条号和 URL 为逐套依据，下面登记主要来源与使用方式。

| 官方来源 | 核对内容 |
| --- | --- |
| [《中华人民共和国民事诉讼法》（2023 年修正）](https://ipc.court.gov.cn/zh-cn/news/view-6231.html) | 民事代理、证据、保全、管辖异议、执行和再审的现行条号。 |
| [民诉法司法解释（2022 年修正）](https://ipc.court.gov.cn/zh-cn/news/view-6228.html) | 代理证明、证据申请、保全、再审与执行异议之诉的程序要求，结合后续专项解释。 |
| [《中华人民共和国行政诉讼法》](https://ipc.court.gov.cn/zh-cn/news/view-396.html)及[司法解释](https://ipc.court.gov.cn/zh-cn/news/view-397.html) | 主体地位、起诉答辩上诉、管辖、举证及行政再审期限。 |
| [《中华人民共和国行政复议法》](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_70518816df484be18f6b38fa295750bb.html) | 2023 年修订、2024 年 1 月 1 日施行；申请、管辖、前置、附带审查、期间计算。 |
| [2026 年行政起诉期限解释](https://www.court.gov.cn/zixun/xiangqing/498801.html) | 法释〔2026〕3 号，自 2026 年 5 月 1 日施行；内容与主体知悉、复议后起诉、扣除和延长。 |
| [2025 年执行异议之诉解释](https://www.court.gov.cn/fabu/xiangqing/471731.html) | 法释〔2025〕10 号，自 2025 年 7 月 24 日施行；管辖、当事人、轮候查封、确权及解除措施。 |
| [2020 年执行类解释修改决定及所附全文](https://www.court.gov.cn/fabu/xiangqing/282661.html) | 执行工作、执行异议复议、财产保全、执行和解规定。 |
| [终结本次执行程序规定](https://www.court.gov.cn/fabu/xiangqing/30111.html) | 终本后恢复执行与执行时效边界。 |
| [民事诉讼证据规定（2019 年修正）](https://www.court.gov.cn/fabu/xiangqing/212721.html) | 调查取证、保全、鉴定、延期举证、证人出庭的申请内容和期间。 |
| [知识产权纠纷行为保全规定](https://www.court.gov.cn/fabu/xiangqing/135341.html) | 仅在相应专门争议中适用，不泛化为所有案件的法定条件。 |
| [《中华人民共和国律师法》（2026 年修正）](https://sfj.beijing.gov.cn/sfj/zwgk/2024zcwj/744120751/fl91/744123073/index.html)及[施行公告](https://www.court.gov.cn/zixun/xiangqing/510011.html) | 2026 年 9 月 1 日起的第二十八条、第三十一条、第三十三条，作为律所函的委托、业务及权限依据。 |
| 最高法民事样式：[管辖异议](https://www.court.gov.cn/susongyangshi/xiangqing/6.html)、[调查取证](https://www.court.gov.cn/susongyangshi/xiangqing/76.html)、[鉴定](https://www.court.gov.cn/susongyangshi/xiangqing/87.html)、[延期举证](https://www.court.gov.cn/susongyangshi/xiangqing/74.html)、[证人出庭](https://www.court.gov.cn/susongyangshi/xiangqing/82.html) | 参考文书结构，说明中的旧民诉法条号按现行法核对，不复制过时的固定申请天数。 |
| 最高法执行与再审样式：[申请执行](https://www.court.gov.cn/susongyangshi/xiangqing/639.html)、[行为异议](https://www.court.gov.cn/susongyangshi/xiangqing/642.html)、[案外人异议](https://www.court.gov.cn/susongyangshi/xiangqing/651.html)、[民事再审](https://www.court.gov.cn/susongyangshi/xiangqing/613.html) | 请求、事实、主体、文书依据等必要要素。 |
| 最高法行政样式：[起诉](https://www.court.gov.cn/susongyangshi/xiangqing/752.html)、[答辩](https://www.court.gov.cn/susongyangshi/xiangqing/753.html)、[上诉](https://www.court.gov.cn/susongyangshi/xiangqing/754.html) | 行政程序文书结构，与 2023 年复议法和 2026 年起诉期限解释共同核对。 |
| [司法部复议文书指导手册](https://xzfy.moj.gov.cn/c/2024-04-29/502305.shtml)、[2025 年复议示范文本官方公开页](https://www.cqyc.gov.cn/zwgk_204/zfxxgk/zfxxgkml/qtfdzdgknr/xzfy/202512/t20251202_15203037.html) | 申请书必要要素。后者搜索结果提供文本 1—3 的可读内容，直接打开未成功，未声称完成附件逐页核对。 |

## 六、生成、两轮复核及交付边界

唯一总入口 `_build/build_contentb_templates.py` 顺序调用行政、执行保全再审、常用程序三个新增模块。所有模块导入既有 `_build/build_templates.py` 辅助方法，复用 A4、中文字体、段落样式、列表、条件块、金额占位符和固定 ZIP 时间戳，既不调用原 `build()`，也不重写原有 43 套模板。

```bash
PYTHONDONTWRITEBYTECODE=1 "$CODEX_PRIMARY_RUNTIME_PYTHON" apps/server/resources/lexorder/templates/_build/build_contentb_templates.py
```

普通开发环境可将解释器替换为已装 `python-docx` 的 `python3`。安装后的产品直接读取随包 JSON 与 DOCX，不需要 Python。

第一轮逐套核对法律版本、请求分流、触发事实和法源；第二轮对照 `templateSchema`、`draftFieldSchema`、`matterPrefill` 和渲染器静态核对字段键、必填性、重复列表、条件块及导入。另作跨模块静态复核，补全复议维持时两机关共同举证的说明，修正证人其他作证方式的适用提示、一审无独立请求权第三人的管辖异议资格提示，并统一执行子包示例落款与事实日期。

按任务约定，只执行本包资源生成，未运行任何测试、期限计算、应用构建、DOCX 渲染或桌面操作；没有新增 TypeScript 运行时代码，因此无新增 TS 文件可做 typecheck，不将静态核对表述为运行通过。Word/WPS 分页、实际字段填充和最终提交版 PDF 仍应由集成后的产品验收核对。

中文使用说明为 [行政、执行与程序申请文书](../../../../../docs/user-guide-zh/contentb-procedure-templates.md)。入口接线、帮助索引和期限表完整合并片段统一见 [INTEGRATION-CONTENTB.md](../../../../../docs/lexorder/integration/INTEGRATION-CONTENTB.md)。
