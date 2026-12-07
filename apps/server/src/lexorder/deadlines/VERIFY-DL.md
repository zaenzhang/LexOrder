# LW-VERIFY-DL 计算口径法律依据及代码交接

verifiedAt：`2026-12-06`。状态：`draft`。原静态审阅所据 main 为 `e88792f9c9172299d571f2263c4a0dd558aaf8cb`，已包含 `0ebb4345226245b8ebee5d75cb7a138371e03cd3` 的机构期间接入。2026-12-07完成劳动仲裁答辩工作日累计及三条民事规则补充，证据见下文。

完整规则证据见[规则清单](../../../resources/lexorder/deadlines/VERIFY-DL.md)，日期证据见[106条日历清单](../../../resources/lexorder/calendars/VERIFY-DL.md)，任务结果见[总报告](../../../../../docs/lexorder/review/VERIFY-DL.md)。

## 逐项核对

| 对象／口径 | 结论 | 原文摘句（≤30字） | verifiedAt | verifiedSource |
| --- | --- | --- | --- | --- |
| `cn-periods.ts`：普通法院日数期间不计触发日、期间内休假照计、末日休假顺延 | 正确（限相应法院期间） | 开始的时和日，不计算在期间内 | 2026-12-06 | [民诉法第85条](https://ipc.court.gov.cn/zh-cn/news/view-6231.html)、[民诉解释第125条](https://www.court.gov.cn/zixun/xiangqing/353651.html) |
| `cn-periods.ts`：月、年取对应日，无对应日取月末 | 正确（作为列明口径的公历候选） | 没有对应日的，月末日为期间的最后一日 | 2026-12-06 | [民法典第200—204条](https://tjca.miit.gov.cn/zwgk/zcwj/flfg/art/2020/art_20cf1a2e1b854924b5caa744c8045d1f.html) |
| `cn-periods.ts`／`service.ts`：劳动仲裁答辩十日 | 已修复：十个工作日，计入补班，在日历断点停止 | “三日”、“五日”、“十日”指工作日 | 2026-12-06、2026-12-07 | [办案规则第19、33、58、80条](https://chinajob.mohrss.gov.cn/h5/c/2022-07-15/356204.shtml) |
| `arbitration-periods.ts`：北仲2026，收件次日如休假，移至首个工作日起算；期间内休假照计，末日休假顺延 | 正确，限本轮日单位规则及已确认内地送达地 | 则从其后的第一个工作日开始计算 | 2026-12-06 | [北仲国内规则第7条](https://qrcode.bjac.org.cn/static/file/arbitration_rules_cn.pdf) |
| `arbitration-periods.ts`：上国仲2024，同上 | 正确，限适用版本、送达地已确认 | 则从其后的第一个工作日开始计算 | 2026-12-06 | [上国仲规则第86条](https://www.shiac.org/api/fileOperation/download/2MdTul5IqA27Ji4toK_7zg) |
| `arbitration-periods.ts`：深国仲2025，同上 | 正确，限适用版本、送达地已确认 | 则从其后的第一个工作日开始计算 | 2026-12-06 | [深国仲规则第65条](https://online.scia.com.cn/Common/SciaRule2025) |
| `arbitration-periods.ts`：贸仲2024 `next-day` | 次日起算正确；末日休假顺延依据存疑 | 仲裁文件之日的次日起计算 | 2026-12-06 | [贸仲规则第8条第5款](https://www.cietac.org/articles/25022)、[欧洲中心官方英文全文](https://cietac-eu.org/cietac-arbitration-rules-2024/) |
| `service.ts`：撤裁六个月／三个月按 `awardDate` 自动分流 | 存疑：新旧法衔接未找到充分官方依据 | 自收到裁决书之日起三个月内 | 2026-12-06 | [旧法第59条](https://www.gjxfj.gov.cn/2017-09/01/c_139960585.htm)、[新法第72、96条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html) |
| `service.ts`：无机构参数的商事仲裁补正30日自动附法院民诉期间依据 | 存疑：需核机构规则与送达地 | 可以请求仲裁庭补正 | 2026-12-06 | [新仲裁法第69条](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html)、[各机构规则见清单](../../../resources/lexorder/deadlines/VERIFY-DL.md) |
| `service.ts`：机构 `validFrom` 与触发日比较 | 数据可描述施行日，但不能独立确认个案版本 | 各方当事人协商一致且本会同意的，可以适用本规则 | 2026-12-06 | [北仲国内规则第86条](https://qrcode.bjac.org.cn/static/file/arbitration_rules_cn.pdf)、[深国仲规则第72条](https://online.scia.com.cn/Common/SciaRule2025) |

`candidates.ts` 处理候选查询、登记、去重与撤回，不另设本轮需要联网验证的法定期间。它展示的数据正确性仍依赖上述计算和规则选择。`service.ts` 的业务状态、`schema.ts`、公共类型及页面入口均未在本轮修改。

## 交给代码修复／集成任务

1. **劳动答辩工作日累计（已修复）。** 最早分歧在主表 `unit: "day"`，服务将其传给公历日分支，期间内休息日照计。主表改用 `unit: "workday"`，服务按随包日历从次日起逐日核算，缺年返回 `needs_information` 且不保存回执。原有公历日、月、年和机构期间继续走各自的原计算路径。
2. **撤裁新旧法时间效力。** `calculateCnDeadline` 以裁决作出日和2026-03-01自动选旧／新规则，而已核原文只确认收件日起六个月／三个月及施行日。本次检索未找到足以支持该自动分流的官方过渡规范；不得在无依据时另改为收件日、申请日或受理日硬切换。先由律师确认具体时间效力规则，再实现相应选择与解释。本轮只将算法假设从已确定的法律结论中澄清。
3. **贸仲末日口径。** 已知送达地为内地时，适配器仍无条件复用内核末日顺延；第8条第5款只明确起算。对全部正文、附件及中英文本核对后仍未找到普遍末日休假条款，须另核仲裁程序适用法、有效约定、机构通知。保留next-day，因为它表达的是首日规则，不能据此证明末日顺延或永不顺延。
4. **仲裁补正。** `arbitration-award-correction-30d` 没有institutionalCalendar，因而回落普通计算并自动补民诉第85条。该条向仲裁庭申请，不是法院程序；后续需承载适用机构、版本和送达地，并确认法定期间与机构规定关系。不得不经确认给所有补正请求机械套用同一机构首日规则。
5. **CONTENT-B装载。** 终审快照的 `loadResources()` 仍只读取cn-rules.json，八条CONTENT-B数据虽已核验但尚未进入此计算服务的规则表。按既有[INTEGRATION-CONTENTB](../../../../../docs/lexorder/integration/INTEGRATION-CONTENTB.md)和[覆盖清单](../../../../../docs/lexorder/integration/CONTENTB-DEADLINE-COVERAGE.md)接入，并保持ID去重和草案状态。本轮不越界复制八条到主表，也不修改装载逻辑。
6. **机构个案版本。** 本轮19条日数与触发对象已核实，但规则生效日并非所有案件唯一选版标准。尤其北仲旧案转2026版须当事人一致同意且北仲同意；先确认受理时间、约定、机构同意及程序，保留真实送达事实。已接入的适配器和送达地名义候选逻辑无需重复注册。

内地日历仅覆盖2025—2027年。送达地未知、在境外或日历缺年时的名义候选及提示不代表已核出实际截止日；本轮没有扩大日历范围。补班参数的其他人工取值应由使用者核明依据，年度通知只证明本清单列明的调休安排。

## 复核与边界

2026-12-07 在 `apps/server` 运行 `bun test src/lexorder/deadlines`，60项通过。合成收件日期2026-02-13的劳动答辩期为2026-03-05，计算过程包含两次春节补班，排除春节假期和普通周末。2026-12-24收件跨年至2027-01-08。移除2027日历和首日缺日历时均不生成到期日。北仲国内答辩样例覆盖休假后起算、公历累计。民事定向用例校验二审答辩电子送达确认、普通诉讼时效闰日对应与顺延、最长权利保护期间缺年份时的名义候选、各规则触发及法源。未做桌面界面验证。
