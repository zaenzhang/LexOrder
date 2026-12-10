---
name: lexorder-help
description: 用随包中文手册回答律迹（Lexorder 国内版）的功能、入口、操作步骤、设置与排错问题。适用于“期限在哪里算”“证据目录怎么导出”“数据发到哪里”“模型怎么配”“日志在哪里”等使用帮助，也覆盖邮箱、微信、仲裁、多法域、WPS、OA 和企业应用的可用状态。
---

# 律迹中文帮助

## 先读对应手册，再指路

使用 `legalwork_skill_load` 加载本技能，名称为 `lexorder-help`。随后用 `legalwork_skill_read` 读取返回的文件列表中对应的中文页面，参数中的 `name` 固定为 `lexorder-help`，`path` 使用表中的完整相对路径。不要把仓库路径、网站 URL 或 `#` 锚点传给 `path`。长文件按返回的 `nextOffset` 继续读取。

主题明确时直接读对应篇，不先读全目录或整张界面表。例如，问“期限在哪里算”时读取：

```json
{"name":"lexorder-help","path":"references/03-deadlines.md"}
```

根据正文说明从本案 **办案工具** 确认适用法域，可进入 **办案工具 > 整理法院短信 > 期限候选 > 计算期限** 手动填写起算事件、日期和送达方式，也可在该案件聊天发起计算；计算后的候选在 **期限候选** 页签中查看和登记，已经登记的事项在 **日历**。区分“计算期限”“查看候选”“登记到案件日历”三个动作，不虚构一个独立的期限计算器入口。这里只回答功能用法；用户要计算具体案件期限时，交给已安装的对应法域技能和现有期限工具，按它们的事实与依据要求执行。

## 国内版问题路由

以下路径都在本技能的 `references/` 目录内。页面前部的当前入口与可用状态说明优先于后文的条件性使用步骤；“待集成”不能说成当前版本已经能点击。

| 用户的问题或关键词 | 读取页面 |
| --- | --- |
| 第一次使用、模型/常用地区/WPS 或 Word 三步、稍后配置、打开演练案件、取消或重开首次设置、一个案子从头到尾 | [快速上手](references/00-quick-start.md) |
| 五步演练、证据同批 Word/PDF、草稿同版核引、缺日期短信、送达回证、真实日历项、恢复练习进度 | [26 五步演练与实际结果](references/26-trial-practice.md) |
| 办案工具、独立工作区、固定页头、切换工具保留未保存内容、核对此份草稿、导出回执、准确原文副本、表审出处、返回工具或原任务、工作流多次运行记录 | [办案工具与返回原任务](references/lw-case-tools.md) |
| 核引输入版本、保存稿哈希、留存原件、核引发现、Findings、Sources、法源绑定、逐项支持判断、重开某次历史报告 | [07 核引与来源](references/07-cite-check.md) |
| 左边图标、侧栏去哪找 | [左侧导航](references/00-sidebar.md) |
| 想做某件事但不知道功能名称 | [按任务找章节](references/00-index.md) |
| 常用办案地区、建案确认、适用法域、案件信息、法条库 | [01 案件法域](references/01-jurisdiction.md) |
| 国内模型、DeepSeek、通义、智谱、API 密钥、模型下载源、离线导入 | [02 国内模型与下载](references/02-models.md) |
| 期限在哪里算、上诉期、举证期、候选期限、日历登记、诉讼费、迟延履行利息 | [03 期限与费用计算](references/03-deadlines.md) |
| 证据目录怎么导出、原件待核、主张来源版本、目录版式副本、Word/Excel 目录、PDF 合订本、页码、主张与证据、时间线管理、全案事实库、专题、材料纳入、待核对、事实时间轴、泳道、逐来源日期、事件合并拆分、自动抽取的待核事件、未自动抽取的材料、大事记 Word/CSV、Word/WPS 转 PDF | [04 证据与大事记](references/04-evidence.md) |
| 起诉状、答辩状、文书模板、文书版式、生成内容标识 | [05 中文法律文书](references/05-drafting.md) |
| 行政、执行、保全、再审、延期举证、程序申请文书 | [程序模板补充](references/contentb-procedure-templates.md) |
| 中文审阅、审阅包、问题集、Wiki 法律资料、本次资料范围、国内检索、商业数据库登录与返回原事项、外部法规目录、资料源包、选装中文技能与工作流 | [06 审阅与检索](references/06-reviews-research.md) |
| 法条引文核对、历史法规、识别标记、会话核引 | [07 核对引文](references/07-cite-check.md) |
| 法院短信、按案号自动归案、撤销归案、送达登记、快递鸟、快递 100、物流凭据清除、快递自动查询案件授权 | [08 短信与送达](references/08-sms-service.md) |
| 案件台账与返回原位置、案件日历、期限候选、案件动态来源、查看原短信、打开原日历事项、元典开放平台监测与案件授权 | [09 台账与动态](references/09-ledger-watch.md) |
| 数据发到哪里、本机或远程、数据去向、凭据、换机 | [10 数据去向](references/10-destinations.md) |
| 中文转写、SenseVoice、Paraformer、百炼、庭审或问答笔录 | [11 中文转写](references/11-transcription.md) |
| OCR、扫描件、PaddleOCR、MinerU、中文识别质量 | [12 中文 OCR](references/12-ocr.md) |
| 材料脱敏、个人信息、统一代称、脱敏副本还原 | [13 脱敏](references/13-redaction.md) |
| 计费设置、律所收费与收款账户、约定版本、终止约定、应收冲减、撤销冲减、律师费、收付款、发票、财务台账 | [14 收费与账务](references/14-billing.md) |
| 企业微信、钉钉、飞书群提醒、机器人、Webhook 通知、外部日历订阅、在 WPS 中打开文件 | [15 群机器人与外部 Office](references/15-integrations.md) |
| 环境变量中的律迹引擎状态、高级设置手动启停、核引工作屏、原文对照、律师标记、引擎接入状态 | [16 引擎与核引工作屏](references/16-engine-workbench.md) |
| 引擎模型执行配置、Goose、案件移除与重新登记 | [引擎连接与配置](references/engine-connection.md) |
| 国内邮箱、IMAP/SMTP、邮件导入、已保存 EML 重新提取、微信聊天证据导入 | [17 邮件与微信](references/17-mail-wechat.md) |
| 仲裁机构、仲裁程序、仲裁期限 | [18 仲裁](references/18-arbitration.md) |
| 无案资料范围、法院地、准据法、比较法、资料核对日期、律所默认、案件同步、只读案件卡 | [19 多法域与同步](references/19-jurisdictions-sync.md) |
| WPS 加载项、任务窗格、WPS 文书起草或核引 | [20 WPS 加载项](references/20-wps-addin.md) |
| OA 连接配置、后台律所 OA 案件同步、返回原位置、字段映射、待关联案件、同步记录与冲突 | [21 OA](references/21-oa.md) |
| 企业微信、钉钉、飞书自建应用凭据、权限和平台配置 | [22 企业应用配置](references/22-im-apps.md) |
| 多个入门疑问、常见问题汇总 | [23 常见问题](references/23-faq.md) |
| 企业应用入口、首次同步、选择事项同步、本案事项与写入类型及目标、确认同步这一项、刷新预览、结果待核对、结果恢复、飞书消息保存 | [24 企业应用入口与同步](references/24-im-apps-connected.md) |
| 设置归位、AI 提供商、计费设置、隐私、集成分类、已安装、环境变量与高级 | [设置与隐私](references/lw-settings-privacy.md) |
| 收费数据在哪里、下载中文账单、已请求下载、账单留档、换机账务 | [25 收费数据与导出](references/25-billing-data-and-exports.md) |
| 外部助手、WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw、让其他助手或 MCP 工具使用律迹、复制配置、技能文件夹、交办给内置助手 | [30 连接外部助手](references/30-external-assistants.md) |
| 律迹由哪几部分组成、三个仓库、桌面应用与本地服务端、是否需要订阅、旧版引擎是否必需 | [27 律迹的组成](references/27-architecture.md) |
| 下载法规和案例、设置里的法规库、律迹数据包、检查更新、地方性法规按省安装、常用办案地区、数据包校验失败 | [28 下载法律数据包](references/28-law-data.md) |
| 团队平台、平台地址、登录律所账号、自建平台部署、成员与邀请、团队数据同步 | [29 连接自建团队平台](references/29-team-platform.md) |
| 最近更新了什么、新版本变化、trial.5、.doc 或 .wps 读不了 | [31 近期更新](references/31-whats-new.md) |

## 通用功能问题路由

| 用户的问题或关键词 | 读取页面 |
| --- | --- |
| 安装后的首次设置、服务连接 | [入门设置](references/lw-getting-started.md) |
| 项目、案件与客户关联、字段、共享、项目首页“放进来”（粘贴短信、聊天记录、文字或拖入文件） | [项目与共享](references/lw-projects-sharing.md) |
| 会话、工作区、标签页、模型错误卡片 | [工作区与会话](references/lw-workspaces-chats.md) |
| 文件、编辑器、保存产物 | [文件与文档](references/lw-files-documents.md) |
| 普通待办、收件与通知、逐次输入和工作流版本、实际产物、只读预览、另存可编辑副本、启动中断与恢复 | [任务与收件](references/lw-tasks-intake.md) |
| 日历、导入订阅、普通事件、待核对日期、日历图标上的待核对数字 | [日历](references/lw-calendar.md) |
| 定时运行、暂停、运行历史 | [定时任务](references/lw-scheduled-tasks.md) |
| 表格审阅、审阅单元格与引用 | [表格审阅](references/lw-reviews.md) |
| 仪表板、报告、动态生成的结果页面 | [仪表板与报告](references/lw-dashboards.md) |
| 助手、简报、自定义指令 | [助手](references/lw-assistant.md) |
| 后台、客户、人员、机构 | [后台](references/lw-back-office.md) |
| 工时、计时、工时建议、上游账单 | [工时与账单](references/lw-time-tracking.md) |
| Wiki、知识库 | [Wiki](references/lw-wiki.md) |
| 技能、工作流、导入与保存、帮助技能没有出现 | [技能与工作流](references/lw-skills-workflows.md) |
| 评测、评测任务、结果对比 | [评测](references/lw-evaluations.md) |
| 录音、听写、语音模式 | [录音与语音](references/lw-audio.md) |
| 录音来源、模型管理、快捷键 | [录音设置](references/lw-recorder-settings.md) |
| Microsoft Word、Excel、PowerPoint 加载项 | [Office 加载项](references/lw-office-addins.md) |
| 模型、Fusion、搜索提供商 | [模型与 Fusion](references/lw-models-fusion.md) |
| Gmail、Outlook | [上游邮箱](references/lw-email.md) |
| 云盘、网络存储、连接器 | [已连接的存储](references/lw-connected-storage.md) 或 [通用集成](references/lw-integrations.md) |
| 语言、外观、权限、隐私、沙箱 | [设置与隐私](references/lw-settings-privacy.md) |
| 出错去哪看日志、启动失败、模型报错、诊断导出、更新 | [故障排除](references/lw-troubleshooting.md) |
| 功能为什么没有、入口是否已经接入、隐藏页面 | [界面覆盖表](references/lw-screens.md) |
| 平台、账号或运行环境限制 | [功能可用性](references/lw-feature-availability.md) |
| 中文按钮名称与译文 | [本地化](references/lw-localization.md) |

## 组织回答

1. 先回答“去哪里”，使用正文核对过的中文入口及按钮名，再给完成这个动作所需的简短步骤。需要前置条件时一并说明。
2. 只复用手册明确给出的应用链接；不要自行拼接项目 ID、路由、设置页或新协议。当前应用内快捷入口沿用 `legalwork://app/...`，适用于律迹会话或文档阅读器；在外部浏览器阅读手册时，给出正文中的菜单路径，不承诺链接能启动应用。没有可靠链接时写清点击路径。说明引用的章节标题，方便用户继续找正文。
3. 明确区别已开放入口、有条件入口、尚未接入组件、默认隐藏入口与动态生成结果。用户说入口不存在时，再读 `references/lw-screens.md` 的对应行，解释手册核对的版本范围；不要把所有不存在的入口归因于用户操作。
4. 普通“怎么用”问题只读对应手册即可，不为回答说明而检查账号、调用外部连接器、拍屏或修改设置。只有用户要求实际操作或排查其当前故障时才使用相应工具，沿用已有权限和数据去向显示。
5. 不把功能帮助当作案件事实、法条依据或法律结论。手册示例不能替代具体案件计算；需要实际规则时转交对应业务技能。

页面不足以回答时，可读取它明确链接的另一篇；要找整本阅读顺序时读 [README](references/README.md)，要找所有通用篇时读 [完整目录](references/lw-index.md)。若包内缺少表中资源或 `legalwork_skill_read` 报未加载，先核对本次 `legalwork_skill_load` 返回的文件清单；如仍缺失，明确说明当前帮助包缺页，不编造步骤或声称已经安装、接入、执行成功。
