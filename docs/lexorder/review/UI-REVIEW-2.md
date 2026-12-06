# LW-UIREVIEW2：第二轮界面审查报告

审查日期：2026-12-06。任务依据：`docs/lexorder/dispatch/batch4/full-UIREVIEW2.md`。

本轮逐文件覆盖 **32 个 TSX 界面文件**，其中 **31 个文件有最小界面修复，1 个直接子组件只读检查后保持原样**。已修发现按案件材料与收费、通信与集成、引擎与 WPS 分为 **CF 15 项、I 10 项、EW 11 项，共 36 项**。修复集中于中文与状态反馈、窄窗口与共享组件、键盘焦点与语义；大交互问题和共享接线留有明确交接。

最终定向 TypeScript 检查包含上述 32 个入口及其引用的 **171 份真实仓库源码，0 个类型错误**。三类界面提交已经直接进入 `main`；远端 31 个发布文件及 171 份检查源码的 Git blob SHA 与检查工作树一致。该结论限于源码、差异和定向类型检查，不代表全仓三端检查或真实窗口、辅助技术、WPS、邮箱、OA、IM 的运行验收。

## 1. 基线、范围与并发修改

固定审查基线为 `zaenzhang/Lexorder-lw main@521513a70d9fb7e34072f5b5f0841c7c5eb712c5`。这一基线用于说明原问题，不能用来覆盖后来进入 `main` 的其他任务成果。

提交前已合并并复核 `6b5e8b8c5b1d36c94850187c3b6c1620c83cb105`，其中包含 INT3 截至 `1705d382e138f2674a28052e8ba38d90ec9f2b22` 的接线和 LW-FIX-B2 邮件修复。实际第一笔界面提交的父提交为 `d652db781f3c5737964a38f2bf50192389cae96b`；它相对前述 `6b5e8b8` 增加 CONTENTB 资源和 CODE-REVIEW-B3 报告，没有新的本轮界面或依赖源码变化。

保留了 INT3 在 9 个界面文件中的 `t(...)` 标题与入口翻译修改。保留了 FIX-B2 的邮件时间、附件转换标记、摘要及已保存 EML 重新提取功能；本轮只为其新增 `SavedMailPanel` 补相同的状态、共享 Select、长文本布局和语义，不把该并发功能记成本轮业务实现。

文档提交前，main 又合入 DOCS2 的 `396eb88851d05be1762bf27691a9282d8b5e7adb`。该增量仅涉及中文手册及帮助资源，没有修改本轮 UI 或依赖源码，已完整保留。重新读取相关帮助章节后，将集成说明中的邮件/WPS 增补目标更新为 `17-mail-wechat.md`、`20-wps-addin.md`；原 `16-mail-wechat.md`、`19-wps-addin.md` 已成为重定向页。

本轮实际改动限于任务允许的 31 个 TSX 及两份交付文档。本报告中的界面路径如未另写前缀，均相对于 `apps/app/src/lexorder/`；行号指向合并上述并发修改后的最终界面源码。共享文件仅作为证据读取，具体接线代码、插入位置、依赖和帮助文档建议见 [INTEGRATION-UIREVIEW2.md](../integration/INTEGRATION-UIREVIEW2.md)。

严重度约定：P1 为需要集成者优先处理的接入或依赖缺项，P2 为影响使用或理解的应修问题，P3 为可用性改进。“已修”表示源码修复已提交并经过本报告列出的检查，不表示做过真实设备验收。

## 2. 全部界面覆盖记录

每个文件均核对中文、空/加载/错误/成功状态、窄窗与长文本、共享组件和 `--lw-*`、弹层/下拉动效、键盘/焦点/aria，以及所在功能的入口。没有交互或异步操作的组件按实际职责检查，不人为增加控件。

| 文件 | 逐项覆盖的主要路径 | 处理状态 |
| --- | --- | --- |
| `chronology/chronology-file-picker.tsx` | 目录读取、搜索、空/失败、跨目录选择、50 份限制、刷新、返回、Dialog | 已修；CF-01、08、14 |
| `chronology/chronology-panel.tsx` | OCR 设置、提取/停止、未保存草稿、并发修订、过滤、逐条取舍、两种 Word 导出、原文与入口 | 已修；CF-02、07–11、14 |
| `evidence/claim-evidence-panel.tsx` | 主张/证据双视图、增删关系、独立修订、移出/替换证据、缓存身份、重试、未保存提示 | 已修；CF-07、09、12 |
| `redaction/redaction-preview.tsx` | 材料搜索、模型/OCR 去向、预览与逐处选择、统一代称、跨文档/页定位、生成、批次还原、Dialog | 已修；CF-01、03、08、09、11、13、14 |
| `ledger/finance-ledger-page.tsx` | 搜索、币种、截至日期、读取问题、汇总/明细、案件跳转、Excel 导出 | 已修；CF-06、09、11 |
| `billing/billing-panel.tsx` | 四个子页、加载/错误/刷新、连接身份与案件隔离、入口 | 已修布局；未保存草稿问题见 U-01 |
| `billing/fee-arrangement-editor.tsx` | 收费方式、混合组成、阶段/分段、币种、保存与重试标识 | 已修；CF-04、05、09 |
| `billing/fee-assessment-panel.tsx` | 用量、计算与登记、全国参考、作废、更正、Word 账单、宽表 | 已修；CF-04、06、09、11、14 |
| `billing/fapiao-panel.tsx` | 申请、开票回填、红冲、撤销、历史、差异提示、列表到编辑区 | 已修；CF-05、06、09–11 |
| `billing/payments-panel.tsx` | 收款/退款、两轴分配、退款家族共同调整、票款差异 | 已修；CF-04、05、09–11 |
| `billing/settings-section.tsx` | 读取/错误/重试、币种/省份/账户、保存、再次编辑反馈 | 已修；CF-09、15 |
| `billing/ui.tsx` | 标签、Input/Select、错误、说明、分配字段、金额/百分比工具 | 已修显示与焦点；纯函数保持原样；CF-07、09、14 |
| `mail/mail-settings.tsx` | 提供商、账号查询、TLS 端点、秘密处理、增改删与连接检查、编辑回焦 | 已修；I-01、04、06、08、10 |
| `mail/mail-import-dialog.tsx` | 搜索/读取/分页、原信与附件导入、EML、写信/草稿/部分接收回执、已存邮件重新提取 | 已修；I-01、03、06、10；保留 FIX-B2 功能 |
| `wechat/wechat-import.tsx` | 文字/多文件/截图、排序与移除、可选转写、文件限制、保存与错误、去向说明 | 已修；I-03、06、09、10 |
| `notify-section.tsx` | 三种群机器人配置、启停/主题/匿名展示、秘密留空/清除、修订冲突、保存/发送状态 | 已修；I-04、06、10 |
| `notify/apps-section.tsx` | 三种自建应用、凭证检查、案件同步、待核对项、北京时间输入、预览/分页/单页导入 | 已修；I-03、04、06、07、10；入口及结果打开见后文 |
| `oa/oa-settings.tsx` | 连接和鉴权、映射、未保存设置、推拉/冲突/关联/历史、缓存错误生命周期 | 已修；I-03–07 |
| `destinations-section.tsx` | 通道/地域/数据内容/状态、刷新、沙箱、本机探测、保存位置、目录打开 | 已修；I-02、03、06、07、10 |
| `destination-chip.tsx` | 未选模型/加载/失败/未知/本机/域名、完整名称、父容器宽度、Dialog | 已修；I-06 |
| `engine-status.tsx` | 阶段、加载/失败、刷新、开关、案卷重建、版本与摘要、状态标签 | 已修；EW-04、06；入口待接 |
| `cite-check/workbench.tsx` | 文本/Word/PDF、首次读取与刷新、限制、来源、筛选分页、待保存、历史草稿、导出、弹层 | 已修；EW-01、02、06、07、09；入口待接 |
| `cite-check/workbench-citation.tsx` | 法规/案号、缺库/条文、原文与片段、差异、版本来源、标记、备注重试、修订记录 | 已修；EW-06、08、09 |
| `cite-check/workbench-reader.tsx` | 段落/页码/脚尾注、原文精确匹配、定位失败、用户触发定位、减弱动态 | 已修显示与焦点；保留原定位条件；EW-06、08 |
| `cite-check/jurisdiction-coverage.tsx` | 覆盖缺失、法院地/准据法/比较法、档案空态、草稿、备注 | **只读，无需改动**；已有中文和命名 section，无独立异步/交互；长词受父级换行规则覆盖 |
| `wps-addin/index.tsx` | 启动凭据、连接中/失败、连接码、重连、QueryClient 清理、主题入口 | 已修显示和语言语义；EW-06、11 |
| `wps-addin/wps-addin-root.tsx` | 案件/对话三态、刷新、三个保持挂载面板、数据去向、缺宿主提示 | 已修；EW-04、06、11；100 条限制见 U-02 |
| `wps-addin/panels/panel-shared.tsx` | ChoiceField 标签/Select、目录查询范围、错误重试、结果/路径/字体警告/打开失败 | 已修；EW-03、06 |
| `wps-addin/panels/template-panel.tsx` | 模板/版式、预填/必填、稳定 draftId、重试、生成/打开失败、旧产物、后台完成 | 已修；EW-03–05 |
| `wps-addin/panels/style-panel.tsx` | 版式三态、原件保存说明、副本生成/打开、失败和忙碌 | 已修；EW-03、04 |
| `wps-addin/panels/cite-check-panel.tsx` | 当前正文/旧报告、长度/日期、快照一致性、定位、错误标记、导出、分页 | 已修；EW-01、06；保留原快照校验 |
| `wps-addin/panels/draft-fields.tsx` | 各类字段、列表嵌套、必填/说明、增加/移除、序列化 | 已修布局与焦点；类型、序列化和编号规则保持原样；EW-06、10 |

合计：案件材料与收费 12 个、通信与集成 8 个、引擎/工作屏/WPS 12 个；前两组全部修改，第三组 11 个修改、1 个只读。

## 3. 已修发现：36 项

### 3.1 案件材料与收费：CF-01 至 CF-15

| 编号 | 严重度 | 最终源码位置 | 原问题、影响与处理 | 状态 |
| --- | --- | --- | --- | --- |
| CF-01 | P2 | `chronology/chronology-file-picker.tsx:45–47`；`redaction/redaction-preview.tsx:105–107` | 搜索无匹配被描述为文件夹没有材料。区分搜索为空与目录为空，提示修改或清空关键词，并补空态播报。 | 已修 |
| CF-02 | P2 | `chronology/chronology-panel.tsx:181–188、203–210` | 初次读取失败后摘要仍像在读取，OCR 设置失败没有呈现。显示尚未载入及独立 OCR 错误/重试，保持原提取条件。 | 已修 |
| CF-03 | P2 | `redaction/redaction-preview.tsx:431–443` | 还原区加载或首次失败时误称没有批次。补加载/失败/空三态；后台刷新失败但已有缓存批次时仍可查看，不新增禁用条件。 | 已修 |
| CF-04 | P2 | `billing/fee-arrangement-editor.tsx:75、81、90、97`；`billing/fee-assessment-panel.tsx:108–113`；`billing/payments-panel.tsx:60` | 非人民币记录仍把金额输入标为“元”。显示该约定或原收款币种；全国人民币参考与人民币发票单位保留，不换汇、不改金额算法。 | 已修 |
| CF-05 | P2 | `billing/fee-arrangement-editor.tsx:119–128`；`billing/fapiao-panel.tsx:159–167`；`billing/payments-panel.tsx:151–156、171–172` | 新建或对账成功后表单 key 重挂载，局部成功提示消失。将已完成操作的反馈放在稳定父面板，用“上次/上一笔”限定含义，不把 refetch 完成当成查询成功。 | 已修 |
| CF-06 | P3 | `billing/fee-assessment-panel.tsx:155–158`；`ledger/finance-ledger-page.tsx:67`；`billing/fapiao-panel.tsx:117、129、138、167` | 无有效应收时只有不可用按钮，导出缺反馈，发票动作只有禁用。补有效应收/票据空态、已请求下载和开票/红冲/作废进度；不声称下载已落盘。 | 已修 |
| CF-07 | P3 | `billing/ui.tsx:65–70`；`evidence/claim-evidence-panel.tsx:45–47`；`chronology/chronology-panel.tsx:244` | 底层英文错误可能独占提示。增加中文操作上下文并保留原详情和重试能力。 | 已修 |
| CF-08 | P2 | `chronology/chronology-file-picker.tsx:31–32、46、49–56`；`chronology/chronology-panel.tsx:269–271`；`redaction/redaction-preview.tsx:456–459` | 材料弹层缺视口限高，长标题挤压关闭按钮。补限高/滚动、标题留位和文件名收缩。 | 已修 |
| CF-09 | P2 | `billing/ui.tsx:62–63、67、81、89、96、123`；`billing/billing-panel.tsx:28–35`；`billing/settings-section.tsx:29`；`evidence/claim-evidence-panel.tsx:78、211、228、233`；`ledger/finance-ledger-page.tsx:49–50、82–88`；`redaction/redaction-preview.tsx:322、355、373–385`；`chronology/chronology-panel.tsx:66、89–92、181、223–234` | fieldset/卡片/网格的最小内容宽度和长来源、金额标题、案号、操作文案可能撑宽或被裁剪。增加 min-w-0、适当长词换行和多行按钮，保留宽表横向滚动。各收费表单的 fieldset 同步收缩。 | 已修 |
| CF-10 | P2 | `chronology/chronology-panel.tsx:73`；`billing/fapiao-panel.tsx:80–81、107、176`；`billing/payments-panel.tsx:85–89、124、150–153、168、173` | 列表进入编辑后键盘仍停在列表，编辑区可能在视口外。聚焦事件输入或编辑区标题，给动作加对象名称；付款焦点意图放在稳定父组件，仅 selectedId 变化触发，避免后台修订重挂载抢焦点。 | 已修 |
| CF-11 | P2 | `chronology/chronology-panel.tsx:82、223`；`redaction/redaction-preview.tsx:377`；`ledger/finance-ledger-page.tsx:26–35、78–92`；`billing/fee-assessment-panel.tsx:50–57、205–216`；`billing/fapiao-panel.tsx:169–179`；`billing/payments-panel.tsx:158–170` | 限高文本和宽表缺键盘阅读入口。增加命名区域和可见焦点；六张财务/计费表聚焦实际 overflow-x-auto 外层，Table 内层改为 overflow-visible，不依赖浏览器隐式向祖先滚动。 | 已修 |
| CF-12 | P2 | `evidence/claim-evidence-panel.tsx:143–145、164–167、215、257–258、275–279` | 删除主张或关系卸载当前焦点按钮，数量变化缺播报。删除后回到当前视图选择按钮，数量与未保存状态可播报。 | 已修 |
| CF-13 | P2 | `redaction/redaction-preview.tsx:197、218–229、266–272、412` | 原文与候选互相定位只滚动而不移动键盘焦点。保留既有筛选/分页，提交新文档/页后一次性聚焦原文标记或候选复选框；同一候选重复定位也生效。 | 已修 |
| CF-14 | P3 | `billing/ui.tsx:104–111`；`billing/fee-assessment-panel.tsx:38、140、177`；`chronology/chronology-file-picker.tsx:45–47`；`redaction/redaction-preview.tsx:107、325、365、381、396、432` | 原生勾选、说明链接、折叠摘要缺统一可见焦点，部分空态缺语义。补现有 ring/半径 token 与状态语义，保留共享弹层和下拉。 | 已修 |
| CF-15 | P2 | `billing/settings-section.tsx:20、30–35、39` | 设置保存后再次输入仍显示“已保存”，容易误认新输入已落盘。各字段变更清除旧 mutation 反馈，保存请求保持原样。 | 已修 |

### 3.2 通信、通知、OA 与数据去向：I-01 至 I-10

| 编号 | 严重度 | 最终源码位置 | 原问题、影响与处理 | 状态 |
| --- | --- | --- | --- | --- |
| I-01 | P2 | `mail/mail-settings.tsx:15–30、70–87`；`mail/mail-import-dialog.tsx:125–160、278–283` | 固定枚举和账号使用自定义原生 select，焦点、长选项和动效不一致。邮箱服务商、两种 TLS 方式、使用邮箱以及 FIX-B2 的已存邮件选择统一为现有 Select；有 label/id，保留值、回调、禁用和清空选择能力。 | 已修 |
| I-02 | P2 | `destinations-section.tsx:55–60、107–112` | “刷新”只重读通道，桌面本机探测失败没有恢复入口且状态含混。刷新同时重读已有本机查询，区分等待/失败/尚未确认，不改变网络范围和目录打开条件。 | 已修 |
| I-03 | P3 | `mail/mail-import-dialog.tsx:87–90、141–143`；`wechat/wechat-import.tsx:76`；`notify/apps-section.tsx:413–414`；`oa/oa-settings.tsx:155`；`destinations-section.tsx:65、114` | 空邮箱目录/搜索结果、未选文件、空群消息页、空映射、空通道及保存位置提示不足。补具体中文下一步；已存邮件历史补读取/重提取/成功空态，避免加载或失败时误报为空。 | 已修 |
| I-04 | P3 | `notify/apps-section.tsx:154–159`；`notify-section.tsx:199`；`oa/oa-settings.tsx:51–54`；`mail/mail-settings.tsx:150、162` | 应用凭据只有英文，群机器人 key 缺释义，OA 底层错误缺中文上下文，邮箱再次编辑仍带旧成功提示。补中文主标签并保留平台字段名；进入编辑时清理旧回执。 | 已修 |
| I-05 | P2 | `oa/oa-settings.tsx:296–299、307–311、317–321、331–333、348、361` | 推送失败后成功拉取仍优先显示旧 push.error，查询刷新不会重置 mutation。新同步/关联/冲突动作、刷新或保存新设置时统一 reset 旧操作回执；请求顺序、参数和重试策略不变，查询错误仍独立显示。 | 已修 |
| I-06 | P2 | `mail/mail-settings.tsx:65–100、119–151`；`mail/mail-import-dialog.tsx:64–82、102–117、136、163、225–244、268、298–299`；`wechat/wechat-import.tsx:57–65、111`；`notify-section.tsx:155、252`；`notify/apps-section.tsx:134、229、369、391`；`oa/oa-settings.tsx:33–34、130–190、207、305`；`destinations-section.tsx:52、99、105`；`destination-chip.tsx:17–22` | 长账号/地址/错误/文件名和原生 fieldset 可能撑宽，按钮组不换行，OA 案件选择被挤窄。补必要收缩、长词换行、操作换行、OA basis-56、chip 父宽限制和弹层标题留位；包括新邮件重新提取按钮。 | 已修 |
| I-07 | P2 | `destinations-section.tsx:66–92`；`oa/oa-settings.tsx:222–224、250–264`；`notify/apps-section.tsx:412–421` | 独立滚动的表格、字段值与消息正文缺键盘入口。补命名 region/tabIndex/可见焦点和表头 scope；群消息只播报页数/空态，避免整页原文作为 live region 自动长篇播报。 | 已修 |
| I-08 | P2 | `mail/mail-settings.tsx:83、106–108、122、130–144、160–162` | 进入账号编辑焦点留在禁用触发器，保存/取消卸载表单后无返回点。表单名称自动聚焦，React 提交后回到该账号按钮；新增/移除回到添加按钮，兼容 refetch 后账号行重建。 | 已修 |
| I-09 | P2 | `wechat/wechat-import.tsx:24–32、65、81–85` | 移除文件卸载当前按钮导致焦点落空。记录相邻项并在提交后回焦；无剩余文件时回到文件输入，不改排序和文件内容。 | 已修 |
| I-10 | P3 | `mail/mail-settings.tsx:121–123、163`；`mail/mail-import-dialog.tsx:66、87–90、141–143、227、241、269、284`；`wechat/wechat-import.tsx:59、76`；`notify-section.tsx:163`；`notify/apps-section.tsx:139`；`destinations-section.tsx:118` | 重复动作缺对象名称，邮件模式缺 group 角色，部分忙碌/空态无语义。补具体名称、group、aria-busy/status，保留现有 Button/Checkbox/Switch 的键盘能力。 | 已修 |

### 3.3 引擎、核引工作屏与 WPS：EW-01 至 EW-11

| 编号 | 严重度 | 最终源码位置 | 原问题、影响与处理 | 状态 |
| --- | --- | --- | --- | --- |
| EW-01 | P2 | `cite-check/workbench.tsx:349–352、415–419`；`wps-addin/panels/cite-check-panel.tsx:227–230` | 工作屏首次加载/失败仍显示开始核对空态，无结果或 engine 来源也带“引擎接入中”。只在有结果或成功空响应时显示相应摘要，来源随实际结果显示；WPS 未核对空态与当前操作/失败互斥。刷新失败仍按原行为保留上次内容和错误提示。 | 已修 |
| EW-02 | P2 | `cite-check/workbench.tsx:38–40` | 服务错误直接显示底层 message，403 没有明确访问权限指引。补中文失败说明和原详情，403 提示检查当前连接权限；不改鉴权。 | 已修 |
| EW-03 | P2 | `wps-addin/panels/style-panel.tsx:22–27`；`wps-addin/panels/template-panel.tsx:26–33`；`wps-addin/panels/panel-shared.tsx:53–57` | 模板/版式空目录无法原地重试，查询关闭 focus/reconnect 重取。增加调用现有 refetch 的“重新加载”及忙碌文案，不把内部资源路径作为普通用户步骤。 | 已修 |
| EW-04 | P3 | `engine-status.tsx:61–68、93–94`；`wps-addin/panels/style-panel.tsx:83–86`；`wps-addin/panels/template-panel.tsx:120–124`；`wps-addin/wps-addin-root.tsx:34、99` | 开关、重建、生成/打开、套版式主要依靠禁用或按钮文字反馈。补独立 status 和刷新状态；成功提示基于原 mutation，不声称实际引擎业务查询成功。 | 已修 |
| EW-05 | P2 | `wps-addin/panels/template-panel.tsx:126–128` | 更换模板、版式或字段后保留的旧成功结果容易被理解为包含新输入。复用既有 fingerprint 比较，说明下方是上次生成且当前内容尚未生成；不删除旧产物或改幂等逻辑。 | 已修 |
| EW-06 | P2 | `engine-status.tsx:69、76、89`；`cite-check/workbench.tsx:349、372–375`；`cite-check/workbench-citation.tsx:62`；`cite-check/workbench-reader.tsx:51`；`wps-addin/index.tsx:48`；`wps-addin/wps-addin-root.tsx:85`；`wps-addin/panels/panel-shared.tsx:70`；`wps-addin/panels/cite-check-panel.tsx:50`；`wps-addin/panels/draft-fields.tsx:66、88、100、118` | 长摘要/路径/文书名/错误/字段名可撑宽，两列轨道含隐式 min-content，页签和添加按钮不能换行。改成可收缩轨道、继承长词换行、可变高页签/按钮。 | 已修 |
| EW-07 | P3 | `cite-check/workbench.tsx:444` | 引用条目 transition-colors 缺共享时长、曲线和减弱动态设置。补现有 `--lw-duration-fast`、`--lw-ease-standard`、`motion-reduce:transition-none`，不新造 token。 | 已修 |
| EW-08 | P2 | `cite-check/workbench-citation.tsx:79–82、135–137`；`cite-check/workbench-reader.tsx:60–61` | 库内全文和修订列表限高但不可聚焦，阅读区缺统一可见焦点。补命名区域/列表、Tab 入口和 ring，保留 blockquote/list 语义。 | 已修 |
| EW-09 | P2 | `cite-check/workbench.tsx:381–386、399–402、436、442`；`cite-check/workbench-citation.tsx:109` | Word/PDF 来源为裸 div，文本超长提示未关联输入，筛选/律师标记组仅有 aria-label。补 TabsContent、错误 id/aria-describedby、role=group 和筛选空态 status。 | 已修 |
| EW-10 | P2 | `wps-addin/panels/draft-fields.tsx:75–83、90–106` | 移除项卸载当前按钮，增加项后焦点留在列表底部。局部 ref/effect 在新增项挂载后聚焦首控件，删除回到仍存在的添加按钮；不加计时器、数据结构变更或确认。 | 已修 |
| EW-11 | P3 | `wps-addin/index.tsx:48`；`wps-addin/wps-addin-root.tsx:41、62、66–71、85` | 中文侧栏未标注区域语言，工具按钮与保持挂载面板缺关系。补 lang=zh-CN 和 useId 生成的 aria-controls，保留按钮组及隐藏面板状态。 | 已修 |

## 4. 未修的大交互与共享问题

以下四项不计入 36 项已修。按照任务约定，涉及整体状态、跨文件导航或范围外共用组件的部分只记录并交接，没有增加确认门槛。

| 编号 | 严重度 / 状态 | 精确证据 | 影响与后续处理 |
| --- | --- | --- | --- |
| U-01（CF-U01） | P2 / 未修 | `billing/billing-panel.tsx:32–40`，四个条件渲染分支在 37–40；局部表单状态见 `billing/fee-arrangement-editor.tsx:23–39`、`billing/fapiao-panel.tsx:26–38`、`billing/payments-panel.tsx:27–35` | 收费子页切换卸载旧子树，未保存输入/分配/局部选择会丢失。需按连接身份、案件和记录管理草稿，或保留已访问面板并处理后台活动；同时考虑外部修订与切换约定。本轮没有加离开确认或自动保存。 |
| U-02（EW-U1） | P2 / 未修 | `wps-addin/wps-addin-root.tsx:19–35`，第 23 行固定 `roots:true,limit:100`，31–33 行只列返回项；`apps/app/src/app/lib/legalwork-server.ts:2100–2114` 已有 search/start 参数 | 案件超过 100 条根对话时，返回集合外的旧报告可能不能从 WPS 选择；刷新重复同一查询。需决定搜索或分页和保留当前选择的规则。本结论来自源码，未用真实 101 条对话复现，也没有推断数据丢失。 |
| U-03（I-U2） | P2 / 未修，范围外共用组件 | `correspondence/import-result.tsx:16–28`，第 24 行直接返回普通 Error.message | 邮件和微信共用提示可能只有 `Failed to fetch` 等英文。最小中文上下文方案已在集成说明 §9 给出，需保留 Zod/证据修订专门分支和“发送结果尚不能确定”的原始详情，不能一律提示重发。 |
| U-04（I-U3） | P3 / 未修，导航改进建议 | `notify/apps-section.tsx:434–438、464`，结果只显示 transcriptPath/sourcePath，面板 props 未接 onOpenFile | 企业群消息导入后需手工在案件材料找文件。建议从案件页逐层传已有 onOpenFile，为两条相对路径加共享按钮；不自行拼系统绝对路径。完整传递方向见集成说明 §10。 |

### 4.1 入口与类型出口：已完成项和待集成项

固定基线中的 CF-U02、I-U1 是原包的接线缺项。提交前的 INT3 已完成其中一部分，不能继续把全部入口写成缺失，也不能把并发接线记成本轮界面小修。

| 接点 | 严重度 / 当前状态 | 提交前证据与交接 |
| --- | --- | --- |
| P8 收费设置、案件收费面板、全局台账 | 原 P1 / **INT3 已接入** | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:57`；`apps/app/src/react-app/domains/workspace/project-home.tsx:308`；`apps/app/src/react-app/shell/session-route.tsx:2927–2930`；`apps/app/src/react-app/domains/back-office/back-office-page.tsx:446–453`；`apps/app/src/react-app/kernel/sync-events.ts:70`。 |
| P9AM 邮箱设置、邮件/微信案件按钮 | 原 P1 / **INT3 已接入** | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:67`；`apps/app/src/react-app/domains/workspace/project-home.tsx:202–213`，实际保留 `props.onOpenFile` 和身份/案件 key。 |
| P9AN 群机器人设置 | 原 P1 / **INT3 已接入** | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:66`；保留其路由和 runner 登记，不发送真实群消息验收。 |
| 自建应用 P9BI、OA P9BO | P1 / **待 INT3 接线** | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:57–68` 与 `apps/app/src/react-app/domains/workspace/project-home.tsx:308` 尚无对应设置/案件面板引用；集成说明 §2–3 给出准确组件 props 与位置。 |
| 引擎状态 | P1 / **待 INT3 接线** | `packs-section.tsx:38–69` 仍只有通用包状态；需按真实引擎 pluginId 过滤被专用状态接管的包，再挂 EngineStatusSection。见集成说明 §6。 |
| 核引工作屏 | P1 / **待 INT3 接线** | 旧 `cite-check/cite-check-panel.tsx:317–325` 直接进入原 form，未挂 CiteCheckWorkbenchButton；需在真实案件/对话 scope 中接入，文本初值仅用于 text 模式。见 §5。 |
| WPS 独立加载项 | P1 / **待脚本/发布接线** | `apps/app/package.json:12–15` 仅有 Word 构建和主 app 类型检查；WPS 脚本按 §7 和 INTEGRATION-P9BW 接入，Word 先构建、WPS 后构建。WPS 菜单实际为“律迹 → 律迹侧边栏”；群机器人包中的 WPS 文件发现/打开不等于独立侧栏接线。 |
| 共享类型出口 | P1 / **部分完成，四项仍待补** | `packages/types/package.json:102–104` 已有 billing/correspondence/notify；完整 exports 中仍缺 im-apps、oa、engine、cite-workbench。准确出口在集成说明 §1；本轮检查采用真实类型源码 alias，不能据此称发布出口已接通。 |

### 4.2 依赖声明与锁文件

依赖项统一记为 **U-05：P1 / 待集成**，本轮没有修改 package manifest 或锁文件。

- `apps/app/src/lexorder/mail/client.ts:1`、`oa/client.ts:1` 和 `correspondence/import-result.tsx:2` 直接导入 Zod，而 `apps/app/package.json` 的 dependencies 尚未直接声明。需按集成说明 §1 补 `zod: ^4.3.6` 并同步锁文件；不能依赖传递依赖的安装位置。
- 初始基线邮件包 importer 未入锁的问题已由 INT3 解决。新的并发差异是 `packages/lexorder-mail-mcp/package.json:20` 声明 `postal-mime: 4.0.5`，而 `pnpm-lock.yaml:851–853` 的 specifier/version 仍为 `4.0.1`。需按当前 manifest 重新同步锁文件，不能继续把旧的“邮件包尚未入锁”写成当前问题。本轮没有重新执行安装，没有声称新基线 frozen 安装成功。

共享手册的本轮帮助文字也已在集成说明 §8 给出可直接插入的片段，涉及材料、脱敏、收费、邮箱、核引工作屏和 WPS。尚待入口接线的功能不在帮助中提前标成可用。

## 5. 本轮代为作出的界面决定

1. **反馈描述已知事实。** 核引来源随实际结果显示；保存/重建提示跟随原 mutation；导出提示为“已请求下载”，不声称落盘、收件人已读或真实引擎查询成功。首次失败与后台刷新失败分别处理，已有缓存结果按原逻辑保留。
2. **币种和错误不改业务含义。** 金额标签沿用该记录的币种，不换汇、不重写参考法律或金额计算。中文错误说明保留底层详情和已有待核结果措辞，尤其避免把未知发信结果改成“重试发送”。
3. **共用控件按实际能力复用。** 固定选项改用现有 Select；邮箱文件夹保留 Input+datalist，因为允许手输服务器路径。收费 CheckField 保留原生 checkbox：现有原生 fieldset disabled 能直接禁用它，而共享 Base UI Checkbox 的可交互根不是原生 input；直接替换而不显式传 disabled 会改变忙碌行为。本轮只补可见焦点。
4. **长内容允许阅读和收缩。** 使用现有 Tailwind 布局、组件和 `--lw-*`，不新增样式系统。表格聚焦实际滚动层；段落、字段值、修订记录保留语义。弹层、下拉继续沿用现有 Portal、焦点和减弱动态能力。
5. **焦点变化由用户动作触发。** 新增项挂载后进入字段，删除后返回稳定控件；付款表单不因后台修订重挂载抢焦点。已有 WPS 三个面板保持挂载，未改变其草稿与后台完成逻辑。
6. **范围外的大问题留完整交接。** 收费草稿生命周期、WPS 对话搜索/分页及新增文件打开导航需连同状态边界处理；本轮不以额外确认框、审批、白名单或外发拦截替代设计。
7. **保留并发功能与精确定位。** FIX-B2 邮件重新提取、时间和附件真实性说明完整保留。工作屏原文匹配仍检查段落/part/页码/范围/原片段（`cite-check/workbench-reader.tsx:24–29`）；WPS 定位仍先检查快照新鲜度（`wps-addin/panels/cite-check-panel.tsx:172–181`），宿主定位仍核对文档标识、全文、原片段、偏移映射和 Range.Text（`wps-addin/wps.ts:134–161`）。本轮未修改这些业务校验，也未声称在 WPS 实机定位成功。

## 6. 两轮静态复核与最终验证

### 第一轮：逐文件完整审查

按第 2 节的 32 个文件完整通读显示分支、查询和 mutation、原有重试、状态保留、props 与相关共享类型；对照任务单、AGENTS、上一轮 UI 报告、各包集成文档和现有中文指南。复核实际共享 Button、Input、Textarea、Checkbox、Switch、Select、Tabs、Dialog、Table、Card、Label 与 settings-layout，确认使用当前仓库支持的属性和 token。入口检查同时记录基线缺项与 INT3 的并发接线归属。

### 第二轮：修复差异、交互边界与并发合并复核

逐段复读三组最终 diff 和 JSX，核对 hook 置于条件返回之前、ref 的实际 HTML 类型、挂载/卸载后的焦点目标、aria-controls/aria-describedby 的目标元素、TabsContent 与当前 kind，以及独立滚动层。复查请求 payload、修订号、保存队列、金额/分配、幂等标识、原文定位、发送结果待核、秘密留空/清除和数据去向等原合同，未因本轮 UI 修改改变这些行为。

第二轮中修正了 OA 旧 mutation 错误残留、收费设置再次编辑的旧成功状态、财务表真正滚动层的焦点、付款编辑区在稳定父组件中的焦点意图，以及 WPS 空目录的可执行中文提示。对应改动回归各自分类的累计快照，避免状态问题先进入一笔提交再由另一类提交修正。三组指定路径的 `git diff --check` 均退出 0；这是补丁空白检查，不是测试。

合并 INT3/FIX-B2 后，再按最终文件复核 9 个界面文件中的翻译接线和新增 SavedMailPanel，更新本报告行号。三类界面提交后的远端核对以 `main@1e71c4d28e629b0d55ecb6f3e6f5542605408af5` 为准：相对父 `d652db781f3c5737964a38f2bf50192389cae96b` 仅 31 个获准界面文件变化，**0 个范围外代码文件**；31 个发布文件与定向检查引用的 171 份真实仓库源码的 Git blob SHA 均和已检查工作树一致，**0 个差异**。

### 定向 TypeScript 检查

在仓库根执行的实际命令为：

```sh
NODE_OPTIONS=--max-old-space-size=6144 node apps/app/node_modules/typescript/bin/tsc --noEmit --listFiles -p apps/app/tsconfig.uireview2-temp.json
```

临时配置继承 `apps/app/tsconfig.json`，保留其中 `strict: true`、Bundler 模块解析、DOM/React 设置及既有 `skipLibCheck: true`。它将 `include` 明确列为 `globals.d.ts` 和第 2 节的全部 32 个 TSX，并保留 `@/* → ./src/*`，补 `@legalwork/types/* → ../../packages/types/src/*.ts`。所用合同来自仓库真实源码，没有用占位声明、`any` 或宽松替代类型绕过检查。最终含 SavedMailPanel 的检查 **退出 0，32 个入口、171 份真实仓库源、0 个类型错误**。

检查环境使用锁定 **Zod 4.3.6** 的临时依赖链接。临时 tsconfig 与 node_modules 链接均未提交；主 app 直接依赖未声明和部分 package exports 尚缺仍按第 4 节保留。本检查覆盖真实导入闭包，但不能证明 package 发布出口、依赖可重装性、主 app 全量、server、desktop 或 WPS 发布构建全部成功。

准备检查环境时，固定基线的 `pnpm --filter @legalwork/app... install --frozen-lockfile --ignore-scripts` 曾因当时邮件包 importer 缺项退出。该旧缺项后来已补，新 `postal-mime` 版本差异见 U-05；本轮没有针对新锁文件重新安装，也没有把该准备过程记为成功验收。

没有执行任何单元、集成、单测文件、端到端测试，没有执行构建或 GUI/浏览器/截图检查，没有安装和运行 WPS 宿主，也没有发送真实邮件、群消息、OA 同步或其他外部业务数据。所有窗口、焦点和可读性判断均明确来自源码，真实宿主和辅助技术验收仍需在接线后完成。

## 7. 实际引用的仓库来源

本轮没有新增法律数据、修改收费法律参考或作新的法律结论。证据使用真实仓库来源，没有套用外部项目 API 或旧仓库代码。

| 来源 | 本轮用途 |
| --- | --- |
| `AGENTS.md`；`docs/lexorder/dispatch/batch4/full-UIREVIEW2.md`；`docs/lexorder/review/UI-REVIEW-20261206.md` | 范围、共同约定、上一轮修复、只做小 UI 修复和不跑测试要求 |
| `docs/lexorder/registration-points.md`；`docs/lexorder/integration/INTEGRATION-P2.md`、`INTEGRATION-P4.md`、`INTEGRATION-P5.md`、`INTEGRATION-P5C.md`、`INTEGRATION-P6.md` | 注册点与既有 P2/P4/P5/P5C/P6 的界面、入口和共享接线约定 |
| `docs/lexorder/integration/INTEGRATION-P3R.md`、`INTEGRATION-P7BR.md`、`INTEGRATION-P8.md` | 材料/脱敏/收费合同、刷新根、入口和计费流程 |
| `docs/lexorder/integration/INTEGRATION-P7A.md`、`INTEGRATION-P9AM.md`、`INTEGRATION-P9AN.md`、`INTEGRATION-P9BI.md`、`INTEGRATION-P9BO.md` | 数据去向、邮箱/微信、群机器人、自建应用、OA 的组件 props、能力和接线 |
| `docs/lexorder/integration/INTEGRATION-P10W.md`、`INTEGRATION-P10B.md`、`INTEGRATION-P9BW.md` | 工作屏的来源/存储/草稿合同，引擎状态过滤，WPS 构建顺序、菜单和宿主边界 |
| 本报告第 2 节的 32 个 TSX；各自 client；`apps/app/src/app/lib/legalwork-server.ts`；WPS `wps.ts` 与 manifest | 显示与操作分支、真实参数、入口、对话上限和定位证据 |
| `packages/types/src/lexorder-{billing,correspondence,notify,im-apps,oa,destinations,cite-workbench,engine,cite-check}.ts`；材料相关共享类型；`packages/lexorder-mail-mcp/src/schemas.ts`、`providers.ts` | 真实币种、状态、消息结构、参数与共享合同 |
| `apps/app/src/components/ui/` 的 Button/Input/Label/Select/Dialog/Tabs/Table/Card/Checkbox/Switch；settings-layout；已安装 Base UI Checkbox 实现 | 共用控件属性、原生 fieldset 禁用差异、焦点/动画/token |
| `docs/user-guide-zh/04-evidence.md`、`13-redaction.md`、`14-billing.md`、`16-engine-workbench.md`；基线 `16-mail-wechat.md`、`19-wps-addin.md`，以及 DOCS2 新正文 `17-mail-wechat.md`、`20-wps-addin.md` | 操作步骤、现有术语、帮助建议与真实 WPS 菜单名称；按最新章节目标交接，保留旧链接重定向 |
| `apps/app/package.json`、`packages/types/package.json`、`packages/lexorder-mail-mcp/package.json`、`pnpm-lock.yaml`、app/WPS tsconfig | 直接依赖、出口、锁文件与检查边界 |

共享接线的最终增量和完整代码以 [INTEGRATION-UIREVIEW2.md](../integration/INTEGRATION-UIREVIEW2.md) 为本轮交接入口；该说明区分了 INT3 已接项和仍需处理的缺项。

## 8. 提交登记与交付

私有远端的标准 Git 认证不可用，仓库内容通过 GitHub 插件读取，提交通过 GitHub API 使用**显式文件列表、当前 base-tree 和 expected_sha** 更新 `main`。每次更新使用非 force 的并发检查；并发 `main` 的内容先合并核对，再作为下一笔提交父节点。没有创建分支或 PR，没有整树覆盖其他任务文件。

| 分类 | 提交 | 本笔文件数与内容 |
| --- | --- | --- |
| 中文与状态反馈 | `886cb4f9f90be5c51bf53d72c165a7367753ab4b` | 25 个界面文件；空/加载/错误/成功、币种、旧结果和状态说明 |
| 布局与共享组件 | `3584920b982377a5bcdd8f24691356f5f4391ced` | 29 个界面文件；窄窗、长文本、弹层、共享 Select 和现有动效 token |
| 键盘、焦点与语义 | `1e71c4d28e629b0d55ecb6f3e6f5542605408af5` | 22 个界面文件；滚动区域、回焦、动态列表、关联标签和 aria |
| 审查与接线文档 | **本报告所在提交** | `docs/lexorder/review/UI-REVIEW-2.md` 与 `docs/lexorder/integration/INTEGRATION-UIREVIEW2.md` |

各笔文件数有交集，三类代码合计改动 31 个唯一 TSX。未修的大项、依赖和接线全部在第 4 节登记，并附实际源码证据；没有把部分包尚未集成包装成全功能运行通过。
