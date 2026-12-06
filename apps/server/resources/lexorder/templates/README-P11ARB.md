# LW-P11-ARB 模板增量

本包新增 23 套中文模板，每套均包含同名 `.json` 字段说明与 `.docx` 占位模板，保持阶段 4 的字段、重复列表、条件段落和金额大写接口。所有模板为 `status: draft`，字段示例全部虚构，法律依据与官方链接逐套写入 `sources`，适用边界写入 `notes`。法源核对日为 2026 年 12 月 6 日。

## 仲裁文书

| 文件前缀 | 用途 |
| --- | --- |
| `arbitration-application` | 商事仲裁申请，分列仲裁协议、请求、事实、金额明细、时效事实和证据。 |
| `arbitration-defense` | 商事仲裁答辩，逐项回应请求，并记载收件、规则版本、程序异议与反请求另行提交情况。 |
| `arbitration-set-aside-application` | 对境内非涉外商事仲裁裁决申请撤销，记录法定事由、收件日、期间及既往司法审查。 |
| `arbitration-non-enforcement-application` | 被执行人申请不予执行境内非涉外商事仲裁裁决，独立记录执行通知收件日、执行法院和执行案号。 |
| `labor-arbitration-application` | 劳动仲裁申请，记录劳动关系、管辖、各项请求、时效例外及证据分布。 |

商事撤裁依据现行《中华人民共和国仲裁法》第七十一条、第七十二条，申请期间为收到裁决书之日起三个月。不予执行申请一般依据《最高人民法院关于人民法院办理仲裁裁决执行案件若干问题的规定》第八条，自执行通知书送达之日起十五日内提出；特殊知悉起算、撤裁已受理后的重新起算及既往审查限制需逐案核对。两类模板不套用于劳动仲裁、涉外裁决或案外人救济，也不把申请行为表述为已经中止执行。

劳动仲裁申请按《中华人民共和国劳动争议调解仲裁法》第二十一条、第二十七条、第二十八条等编排，不要求商事仲裁协议。劳动者与用人单位、终局与非终局裁决的救济分别适用第四十八条至第五十条；用人单位请求撤销劳动终局裁决不能使用商事撤裁三个月模板。跨 2026 年 3 月 1 日的历史商事裁决应核对新旧法衔接，模板不自动对历史期间作追溯缩短。

## 九组要素式两状

下表每组均新增 `civil-complaint-<后缀>.json/.docx` 与 `civil-defense-<后缀>.json/.docx`。现有买卖合同、民间借贷和劳动争议模板保持不变。

| 后缀 | 案由 | 特有要素 |
| --- | --- | --- |
| `house-lease` | 房屋租赁合同纠纷 | 出租权、交付、租金费用、维修装修、解除通知、腾退与押金结算。 |
| `house-sale` | 房屋买卖合同纠纷 | 交易类型、权利状态、价款贷款、交付验收、登记、质量面积及救济关系。 |
| `construction` | 建设工程施工合同纠纷 | 主体资质、合同版本、工期、变更签证、验收、结算、质保金及优先受偿。 |
| `divorce` | 离婚纠纷 | 婚姻与分居、特别情形、子女安排、财产债务及补偿帮助。 |
| `traffic-accident` | 机动车交通事故责任纠纷 | 事故责任、驾驶与车辆关系、两类保险、伤情鉴定、损失标准及已付款。 |
| `property-services` | 物业服务合同纠纷 | 缴费主体、合同、收费与服务明细、质量异议、催告及终止交接。 |
| `financial-loan` | 金融借款合同纠纷 | 实际放款、利率费用、抵充余额、提前到期、保证与物保。 |
| `credit-card` | 信用卡纠纷 | 申领与提示说明、交易授权、分项费用、还款催收、盗刷及费用异议。 |
| `finance-lease` | 融资租赁合同纠纷 | 真实租赁物、购买交付、权属登记、租金、通知、收回处置及抵扣。 |

九组按办案常见程度选取，不宣称覆盖最高人民法院发布的全部 67 类。官方通知与法院目录用于核对案由覆盖；各字段按现行法律和本项目既有要素结构重新编排，并非官方表格的逐字、逐页复刻。本次未能直接取得最高人民法院 67 类附件的完整可读下载，故不编写未经核对的页码或逐页一致性结论；使用时以受诉法院提供的当期表格为准。

## 现有接口如何消费

`apps/server/src/lexorder/drafting/service.ts` 的 `listDocumentTemplates` 已扫描模板目录中所有 `.json`，`kind` 和 `id` 使用资源标识符格式而非固定文书枚举。新增资源随目录打包后即可被既有模板入口列出，无需另建路由、工具或固定清单。

- 仲裁申请、仲裁答辩和劳动仲裁申请的机构字段为 `arbitrationInstitution`。集成者可从 `readLegalContext(workspace.path).forumDetails.institutionName` 预填；不从 `MatterFacts.court` 推测机构。
- 两类司法救济使用 `reviewCourt`、`reviewApplicants`、`reviewRespondents`。这些字段故意不复用原案件法院或原仲裁当事人的自动预填键：司法审查的地位可能与原仲裁相反，法院也可能与案件记录中的受理机关不同。
- 司法救济所涉裁决案号使用 `awardNumber`，执行案号使用 `executionCaseNumber`；不得用案件的单一 `caseNumber` 同时填充二者。
- 金额继续用阶段 4 的 `amount` 字段和 `{{cnAmount amount}}`，最终调用既有 `toChineseUppercaseAmount`，不新增金额算法。非金钱请求保留空金额，其他币种在请求正文中注明，不误写成人民币大写。
- 示例仅作为字段说明。既有界面只取案件预填值，不应把元数据 `example` 自动保存为真实事实。

## AIGC 隐式标识约定

复用 `apps/server/src/lexorder/drafting/service.ts` 的 `generateDocumentDraft` 与 `markGeneratedDocx`。AI 撰写或改写时，调用方传 `generatedByAi: true`，创建草稿时分配的 `draftId` 作为稳定内容编号；现有服务在填充、应用版式后写入并回读 AIGC 元数据，再对交付字节算摘要。手工内容套模板、只排版和确定性编排不新增 AI 标识。此处不另加审批、确认弹窗或失败阻断。

现有 `aigc-label/contract.ts` 的字段契约保持不变：`Label` 为 `"1"`，`ContentProducer` 与 `ContentPropagator` 使用配置的制作主体，`ProduceID` 与 `PropagateID` 使用本次稳定内容编号，两个保留字段为空字符串。写入或回读失败时交付可打开文件并返回既有“标识未写入”提示。空白模板不静态写入假的生成编号，也不宣称只写隐式元数据即完成全部发布合规要求；适用的显式标识、协议和日志事项沿用阶段 4 的部署说明。

## 生成与复核边界

新增脚本 `_build/build_p11arb_templates.py` 只生成本包的 23 套资源，导入阶段 4 的 `build_templates.py` 辅助方法，复用 A4、中文字体、表格、占位符和确定性 ZIP 时间戳。它不运行原脚本的 `build()`，也不重写既有模板。生成命令如下：

```bash
PYTHONDONTWRITEBYTECODE=1 "$CODEX_PRIMARY_RUNTIME_PYTHON" apps/server/resources/lexorder/templates/_build/build_p11arb_templates.py
```

本批任务明确不跑测试，只允许新增文件类型检查；本包模板没有新增 TypeScript 运行时代码。已通读字段与生成器并对照既有 schema、占位规则、预填接口和法源两轮复核；执行了资源生成，未执行测试、应用构建、DOCX 渲染验收或桌面操作。Word/WPS 分页与实际案件填充验收交由集成者在接线后完成。

## 核对过的官方来源

- [现行《中华人民共和国仲裁法》全文，济南仲裁委员会办公室](https://zcb.jinan.gov.cn/col/col10350/art/2026/art_5de7a6c6d76342cf9452dea107bd5394.html)：申请及答辩、机构规则、撤销、执行、劳动仲裁分流与施行日期。
- [《中华人民共和国劳动争议调解仲裁法》，人社部中国就业网](https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356212.shtml)：管辖、时效、申请内容、证据与终局救济。
- [《中华人民共和国民事诉讼法》（2023年修正），最高人民法院知识产权法庭](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)：起诉及答辩字段、第二百四十八条执行依据。
- [仲裁裁决执行司法解释，最高人民法院](https://www.court.gov.cn/zixun/xiangqing/81932.html)：不予执行审查法院、期间、重复事由与和解、调解裁决特别规则。
- [《中华人民共和国民法典》，最高人民法院](https://www.court.gov.cn/zixun/xiangqing/233181.html)：九组案由实体法依据，具体条号见各 JSON。
- [民事诉讼法司法解释（2022年修正），最高人民法院知识产权法庭](https://ipc.court.gov.cn/zh-cn/news/view-6228.html)：第二十八条房屋租赁与建设工程等管辖。
- [银行卡民事纠纷司法解释，最高人民法院](https://www.court.gov.cn/zixun/xiangqing/304771.html)：格式条款、费用、交易与盗刷证据。
- [67类两状示范文本发布通知，最高人民法院](https://www.court.gov.cn/fabu/xiangqing/468671.html)；[法院常用案由下载目录](https://www.zscourt.gov.cn/article/view/cateid/18405/id/89087.html)：发布版本与覆盖目录。
- [《人工智能生成合成内容标识办法》，国家网信办](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm)：第五条隐式标识，第四条、第九条的部署边界沿用阶段 4。
