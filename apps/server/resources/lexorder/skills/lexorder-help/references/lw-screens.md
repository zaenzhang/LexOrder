# 界面覆盖表：入口、使用条件与手册

不知道某项功能在哪里时，先查下面的入口，再打开对应指南。按办案目标查阅可用[总索引](00-index.md)，常用问题见[常见问题](23-faq.md)。

**核对范围：**本表按 2026-12-06 的 [`main@886cb4f`](https://github.com/zaenzhang/Lexorder-lw/commit/886cb4f9f90be5c51bf53d72c165a7367753ab4b) 静态源码逐项核对，覆盖 `apps/app/src/lexorder/` 的页面与弹窗，以及主导航、项目首页、会话和设置的挂载位置，已纳入收费与发票、邮箱与微信、群机器人及 Windows WPS 外部打开接入。它不是安装包实机验收记录。并行集成、安装版本、平台与组织设置都可能改变可见入口；以当前应用显示和本表注明的条件为准。

最新增量已复核加载与空态、币种字段文字、保存与下载提示及重试操作。INT3 另已接入受理机关、程序类型及完整法律环境保存；INT4 已接入核引工作屏、会话路由、助手读写及独立引擎状态与工具；案件移除和重新登记共用引擎生命周期。新增入口词条已覆盖三语。下表注明其余包的接入状态。

| 标记 | 本表的含义 |
| --- | --- |
| 已开放 | 已找到路由或被用户入口挂载的组件。表示存在入口，不保证当前服务器、外部账号和运行依赖都可用。 |
| 条件开放 | 入口或操作需要桌面环境、案件、会话、连接、组织设置或文件类型等条件。 |
| 待接入 | 已有组件或使用说明，但本次核对的共享入口尚未接上；不能按已有菜单指导用户操作。 |
| 隐藏 / 保留入口 | 默认不在导航列出、被发行开关关闭，或仅保留兼容路由。 |
| 动态界面 | 根据案件、文件、插件、表单定义或运行结果生成，只覆盖通用操作，不能逐个预先列出。 |

“源码依据”编号用于维护者复核，完整路径列在文末。普通使用者只需阅读“入口”和“手册”。

2026-12-07 增量仅复核企业应用的现有设置、案件面板和服务端路由，并更新对应行及来源 I；不代表对整表重新实测。入口已接入，目标平台权限与真实租户运行结果仍需按实际配置核对。

## 一、主导航与项目页面

| 实际界面或入口 | 状态与使用条件 | 手册 | 源码依据 |
| --- | --- | --- | --- |
| 欢迎页 | 条件开放：首次运行或进入欢迎流程；国内版不显示使用统计同意项。 | [快速上手](00-quick-start.md)、[初次使用](lw-getting-started.md) | R、F |
| 主页 / 新对话 | 已开放；主页为 `/home`，发送需要可用模型与服务连接。 | [会话](lw-workspaces-chats.md)、[模型](02-models.md) | R |
| 项目 → 办案工具；首页与空会话卡片 | 条件开放：先确认案件，再进入六项原办案面板；目录三组纵排，首页一排。原任务、运行记录和文件打开后可返回原位置。 | [办案工具与返回](lw-case-tools.md) | R、T |
| 帮助 / 首次上手 → 打开五步演练 | 条件开放：显式打开同一可写演练案，独立查看五项真实文件、报告与回执；不会代勾任务或自动登记。 | [五步演练](26-trial-practice.md) | R、T |
| 助手 | 条件开放：由已注册的助手动作和个人导航设置决定，使用独立助手上下文。 | [助手](lw-assistant.md) | R |
| 项目 / 新建项目 | 已开放；核对本案法院地，准据法独立选择，也可主动采用常用地区。 | [项目](lw-projects-sharing.md)、[法域与案件信息](01-jurisdiction.md) | R、B |
| 项目首页 | 已开放；选中案件后查看案件信息、任务、期限、笔记和录音等。 | [项目](lw-projects-sharing.md)、[大陆案件工具](lw-lexorder-mainland.md) | P |
| 项目文件 | 已开放；本地材料、关联存储与随文件类型变化的预览。 | [文件与文档](lw-files-documents.md)、[关联存储](lw-connected-storage.md) | R、P |
| 本地文件链接菜单 → 打开方式 → WPS | 条件开放：Windows 桌面已接入 WPS 发现与实际启动；仅在发现适合当前文件类型的已安装组件时显示。远程文件需先取得本地可访问副本。这是外部打开入口，独立 WPS 侧边栏见下表的宿主部署说明。 | [用 WPS 打开文件](15-integrations.md)、[文件与文档](lw-files-documents.md) | X |
| 项目会话、会话列表、文档标签页 | 已开放；文件、终端和会话工具在工作区内打开，不是新的案件。 | [会话](lw-workspaces-chats.md)、[文件与文档](lw-files-documents.md) | R、C |
| 任务 / 项目任务 | 已开放；分别提供跨案件及案件内的范围。 | [任务与收件箱](lw-tasks-intake.md) | R、P |
| 日历 / 项目日历 | 已开放；创建订阅链接仍取决于账号服务能力。 | [日历](lw-calendar.md)、[中国期限](03-deadlines.md)、[日历订阅](15-integrations.md) | R |
| 定时任务 | 已开放；运行需要对应服务器在线及任务所需模型、连接可用。 | [定时任务](lw-scheduled-tasks.md) | R、P |
| 工作流 / 提示词 / 技能 | 已开放；资源列表随安装情况变化。 | [工作流与技能](lw-skills-workflows.md) | R、S |
| 项目表格审阅 | 已开放；先进入案件，再选择材料、审阅集或提示词。 | [表格审阅](lw-reviews.md)、[审查包与来源](06-reviews-research.md) | R、B |
| 项目仪表板 | 已开放；具体图表和页面由文件内容生成。 | [仪表板](lw-dashboards.md) | R |
| Wiki / Wiki 会话 | 已开放；知识库列表、源文件和编辑页面随已有 Wiki 变化。 | [Wiki](lw-wiki.md) | R |
| 后台 | 已开放；主导航可进入案件后台，通讯录、对象和记录界面由后台数据模型决定。 | [后台](lw-back-office.md) | R |
| 后台顶部 → 收费台账 | 已开放；按钮进入 `/home?lexorder=finance`，按案件查看应收、发票、收款、账龄及导出 Excel。按钮位于普通后台导航，计时页及嵌入记录页不显示；这与“案件台账”是不同页面。 | [收费台账与账龄](14-billing.md#7-看收费台账与账龄)、[案件台账](09-ledger-watch.md) | R、O、L、A |
| 工时跟踪 | 条件开放：计时配置未停用时显示；这是上游计时功能。 | [时间记录](lw-time-tracking.md) | R、S |
| 录音 / 录音记录 | 条件开放：受桌面运行能力、设备权限、转写模型和组织配置影响。 | [录音](lw-audio.md)、[转写](11-transcription.md) | R、S |
| 评测 | 条件开放：主导航中有入口，可被组织设置关闭，任务和运行报告动态生成。 | [评测](lw-evaluations.md) | R、S |
| 导航栏 → 今日 | 已开放；`/home?lexorder=today`，汇总已登记期限、任务日期和候选事项。 | [台账与今日](09-ledger-watch.md) | R、L |
| 导航栏 → 案件台账 | 已开放；`/home?lexorder=ledger`，筛选案件、导入 CSV / Excel、导出 Excel。 | [案件台账](09-ledger-watch.md) | R、L |
| 导航栏 → 粘贴法院短信 | 已开放；`/home?lexorder=sms`。按钮实际叫“粘贴法院短信”，历史记录在其中查看。 | [短信与送达](08-sms-service.md) | R、L |
| 导航栏底部 → 帮助 | 已开放；可打开帮助会话。联系支持人员等选项另受账号和服务状态影响。 | [故障排除](lw-troubleshooting.md) | R |

主导航可以在自定义布局中调整，项目导航也会随当前案件变化。没有显示某个导航项时，应先区分个人隐藏、组织停用、平台限制和待接入。

## 二、案件工具与会话内入口

| 实际界面或入口 | 状态与当前边界 | 手册 | 源码依据 |
| --- | --- | --- | --- |
| 新建项目 → 本案法院地 / 准据法 | 已开放；字段可分别确认，也可明确采用常用地区。未设置时不会自动把个人地区套入本案。 | [法域与案件信息](01-jurisdiction.md) | B、L |
| 项目 → 办案工具 → 法域摘要 → 编辑案件法域 | 已开放；法院地、准据法、比较法、核对日期和受理机关统一保存，发生并发冲突时保留编辑并提示重读。 | [法域与案件信息](01-jurisdiction.md)、[多法域与同步](19-jurisdictions-sync.md) | T、L、A |
| 项目 → 办案工具 → 案件卡 | 已开放；只读查看、重新读取及下载当前案件 Markdown 快照，不回写案件目录。 | [多法域、同步与案件卡](19-jurisdictions-sync.md) | T、L、A |
| 项目 → 办案工具 → 案件信息 | 已开放；填写当事人、法院、案由及程序类型。仲裁机构在同页的“受理机关”中保存。 | [案件信息](01-jurisdiction.md) | T、L |
| 项目首页 → 受理机关与仲裁规则 | 已开放；独立记录法院或仲裁机构、机构名称及规则版本，保存不改写准据法。 | [仲裁](18-arbitration.md) | P、L、A |
| 项目 → 办案工具 → 起草法律文书 | 已开放；选项由模板目录返回。已随包的委托代理合同、收费确认书、仲裁及行政、执行、程序申请模板可由现有模板列表出现，不以收费或仲裁设置页挂载为前提。 | [文书起草与标识](05-drafting.md)、[收费](14-billing.md)、[仲裁](18-arbitration.md)、[程序模板](contentb-procedure-templates.md) | T、L、A |
| 项目首页 → 收费与发票 → 收费约定 | 已开放；收费区块在首页内容中，向下滚动可见，不是标题栏按钮。可登记和编辑计时、按件、风险或混合收费约定。 | [收费约定](14-billing.md) | P、L、A |
| 收费与发票 → 应收与账单 | 已开放；选择收费约定后预览计算、登记应收、冲销更正及生成中文账单。页签正文标题为“应收与中文账单”。 | [应收与中文账单](14-billing.md) | P、L、A |
| 收费与发票 → 开票登记 | 已开放；记录开票申请、实际开票、红冲和作废。页面维护票据记录，不代替外部开票系统。 | [开票登记](14-billing.md) | P、L、A |
| 收费与发票 → 收款与对账 | 已开放；登记收款、退款及应收和发票分配，核对已保存的分配关系。 | [收款与对账](14-billing.md) | P、L、A |
| 案件对话 → 请助手读取或登记账务 | 已开放；已有收费、票据及收费台账工具。需明确提供实际业务事实，保存后可在上述页面核对。 | [收费、回款与发票](14-billing.md) | A |
| 项目 → 办案工具 → 整理证据目录 → 添加材料 | 已开放；文件选择器只列支持的材料，可进入子文件夹。 | [证据目录与出件](04-evidence.md)、[证据操作详解](lw-evidence-catalog.md) | T、L |
| 证据目录 → 主张与证据 | 已开放；在同一窗口切换视图，保存主张、证据与证明关系。 | [主张与证据](04-evidence.md#主张与证据) | L |
| 证据目录 → Word/WPS 转 PDF | 条件开放：按钮已挂载；实际转换需要本机桌面转换能力和相应 Office/WPS 组件，远程案件不提供本机转换函数。 | [证据与转换](04-evidence.md) | P、L |
| 项目 → 办案工具 → 生成事实时间线 | 已开放；弹窗标题为“案件大事记”，可选材料、提取草稿、逐条取舍并导出。 | [大事记](04-evidence.md) | T、L |
| 项目 → 办案工具 → 邮件 → 查找邮件 | 条件开放：同页“邮件”打开“邮件与案件材料”；查找、阅读及“原信与全部附件存入案件”需要已配置邮箱和可用连接。 | [邮箱与案件材料](17-mail-wechat.md) | T、L、A |
| 邮件 → 导入 .eml 文件 | 已开放；可直接把原始 `.eml` 存入当前案件，不要求先配置邮箱账号。同页“读取已保存的邮件”后可选“从原始 EML 重新提取”。 | [原始邮件导入](17-mail-wechat.md) | P、L、A |
| 邮件 → 写邮件 | 条件开放：需选定已配置邮箱；提供“保存到邮箱草稿箱”和“发送邮件”，分别使用相应邮箱连接。 | [邮件草稿与发送](17-mail-wechat.md) | P、L、A |
| 项目 → 办案工具 → 微信记录 | 已开放；打开“导入微信聊天记录”，支持文字、TXT、JSON/XML 和 PNG/JPEG。截图自动识别沿用当前 OCR 配置；不能读取手机或加密备份。 | [微信聊天记录](17-mail-wechat.md) | T、L、A |
| 邮件 / 微信导入结果 → 整理草稿、来源与加入证据清单 | 条件开放：导入成功后显示；可打开整理稿、原件、来源清单及生成的 PDF，有可用证据候选时可加入证据清单。大事记候选随来源清单保存，仍需核对。 | [通信材料整理](17-mail-wechat.md)、[证据目录](04-evidence.md) | L、A |
| 案件对话 → 请助手导入或读取通信材料 | 已开放；原始 EML、微信、已保存整理结果和追加证据的工具已注册。邮箱收发工具仅为当前服务的本地案件生成，还要求账号及 MCP 运行资源可用；账号变更后重新进入会话刷新。 | [邮箱与微信](17-mail-wechat.md) | A |
| 项目 → 办案工具 → 材料脱敏 | 已开放；打开预览，核对命中、代称和输出副本。 | [材料脱敏](13-redaction.md) | T、L |
| 普通案件会话 → 材料脱敏 | 条件开放：普通项目会话且宿主提供文件打开动作；助手专属会话和 Wiki 不显示同一入口。 | [材料脱敏](13-redaction.md) | C、L |
| 案件对话 → 请助手计算期限；项目首页 → 案件期限 | 已开放；计算从对话请求发起，首页仅展示“候选期限”“已登记期限”、依据和登记操作，没有独立期限计算表单。 | [中国期限计算](03-deadlines.md) | P、L、A |
| 项目 → 办案工具 → 整理法院短信 | 已开放；使用当前案件范围，解析结果和短信历史在弹窗内查看。 | [短信与送达](08-sms-service.md) | T、L |
| 项目首页 → 送达记录 | 已开放；物流查询另需对应服务配置。 | [送达记录](08-sms-service.md) | P、L |
| 项目首页 → 案件动态 | 已开放；按已有检查与案件记录展示，不等于接通所有外部案件查询。 | [案件动态](09-ledger-watch.md) | P、L |
| 办案工具 / 会话工具菜单 → 核对文书引文 | 条件开放：普通项目会话显示；Wiki 和助手专属会话不显示此按钮。 | [引文核对](07-cite-check.md) | C、L |
| 办案工具 / 会话工具菜单 → 核对文书引文 → 打开核引工作屏 | 条件开放：使用当前案件及对话，提供文本、DOCX 或有文字层的 PDF；原文、律师标记与修订按对话保存，可导出 Word / Excel 清单。当前使用确定性核对。 | [核引工作屏](16-engine-workbench.md) | C、L |
| 会话输入区 → 数据去向 | 条件开放：已有服务器客户端和案件标识时显示，展开后读取当前配置。 | [数据去向](10-destinations.md) | C、L |
| 审阅提示词库 → 导入 Lexorder 中文问题集 | 已开放；这是审查包的实际导入按钮，审阅选择器另显示内置内容语言提示。 | [审查包与来源](06-reviews-research.md) | B、L |

## 三、设置页与嵌入区块

| 实际界面或入口 | 状态与使用条件 | 手册 | 源码依据 |
| --- | --- | --- | --- |
| 设置概览 | 已开放；基线仍可能保留不可用的“账户”卡片，见隐藏项说明。 | [设置与隐私](lw-settings-privacy.md) | S、F |
| 权限 | 已开放；针对所选工作区管理授权文件夹。 | [设置与隐私](lw-settings-privacy.md) | S |
| AI 提供商 → 添加提供商 | 已开放；供应商列表包含国内模板及数据处理位置提示，连接和模型可用性需分别核对。 | [模型配置](02-models.md)、[模型与 Fusion](lw-models-fusion.md) | S、B、L |
| AI 提供商 → Fusion、JEV 等模型设置 | 条件开放：随已连接模型、服务配置和组织设置变化。 | [模型与 Fusion](lw-models-fusion.md) | S |
| AI 提供商 → OCR | 设置区块已开放；识别操作需要已配置服务或已安装本地模型。 | [文字识别](12-ocr.md) | S |
| 助手 | 已开放；选择助手使用的项目、资源、行为与浏览器模型。 | [助手](lw-assistant.md) | S |
| 通知 | 已开放；配置应用内任务通知，不是飞书、钉钉、企业微信群机器人设置。 | [任务](lw-tasks-intake.md)、[设置](lw-settings-privacy.md) | S |
| 表格审阅 | 已开放；设置默认模型、推理方式与概率阈值。 | [表格审阅](lw-reviews.md) | S |
| 工时跟踪 / 计费设置 | 已开放；计费设置包含律所收费与收款账户，案件账务在首页“收费与发票”。 | [时间记录](lw-time-tracking.md)、[收费](14-billing.md) | S、L、P |
| 集成 → 连接器、插件、文件与存储 | 已开放；具体卡片和连接表单随目录、已安装插件与环境变化。 | [集成](lw-integrations.md)、[关联存储](lw-connected-storage.md)、[邮件](lw-email.md) | S |
| 工作流中的技能、提示词库 | 已开放；旧技能路径会转到工作流的技能区。 | [技能与工作流](lw-skills-workflows.md)、[审查包](06-reviews-research.md) | S、B |
| 个性化 | 已开放；配置写作指令、语气等个人偏好。 | [设置与隐私](lw-settings-privacy.md) | S |
| 工具权限 | 已开放；沿用应用现有工具与沙箱配置。 | [设置与隐私](lw-settings-privacy.md)、[数据去向](10-destinations.md) | S |
| 自定义 → 主题、语言、项目元数据模板、在新窗口中打开工作区、显示任务建议；模型 → 显示费用、显示模型推理 | 已开放；七项原有设置保留相对顺序和操作，语言与案件法域分别设置。 | [侧栏](00-sidebar.md)、[本地化](lw-localization.md)、[设置](lw-settings-privacy.md) | S、U |
| 自定义 → 常用办案地区 | 已开放；按个人保存的地区推荐无案资料，新案仍需确认法院地和准据法。共享远程令牌不能保存个人覆盖。 | [法域与案件信息](01-jurisdiction.md) | U、L |
| Wiki → 法律资料 → 法规库高级设置 | 条件开放：连接服务器后可设置外部法规目录；只覆盖单条法规查询和短引文核对。案件普通核引和工作屏仍读随包库。 | [法规库](01-jurisdiction.md)、[法律资料](06-reviews-research.md) | S、L |
| AI 提供商 → 下载与离线导入 | 条件开放：连接服务器后设置模型下载源；浏览本地目录按钮仅桌面显示，保存后仍需到模型处下载或导入。 | [模型](02-models.md)、[转写](11-transcription.md)、[OCR](12-ocr.md) | S、L |
| 计费设置 → 律所收费与收款账户 | 条件开放：连接服务器后填写默认币种、律所所在地、开票资料及收款账户，保存需要当前服务的管理权限。 | [律所收费设置](14-billing.md) | S、L、A |
| 隐私 → 数据去向 | 条件开放：连接服务器后显示；“打开所在文件夹”还要求确认连接的是本机服务。 | [数据去向](10-destinations.md) | S、L |
| Wiki → 法律资料；集成 → 法律数据库 | 条件开放：资料目录支持本次范围、查看全部和来源搜索；商业网站两处入口共用同一已保存登录，返回原事项保留资料筛选。 | [资料与商业登录](06-reviews-research.md) | S、L |
| 集成 → 已安装 → 包名称 | 已开放；显示已安装包、连接器及已保存登录的实际记录。安装和保存登录均不证明全文权限或实际查询成功。 | [资料源包](06-reviews-research.md)、[集成](lw-integrations.md) | S、L |
| 环境变量 → 律迹引擎；高级 → 启用律迹引擎 | 条件开放：显示本案安装、配置、连接、查询及缺卷重建状态；手动启停在高级。服务器无偏好时默认启用，已有停用继续保留。实际连接需项目级引擎包和资源目录。 | [律迹引擎](16-engine-workbench.md)、[连接与模型配置](engine-connection.md) | S、L |
| 集成 → 快递查询 → 快递鸟 / 快递 100；涉诉查询 → 元典开放平台 | 条件开放：逐厂商保存和清除凭据；快递鸟与元典自动外查须另选案件并保存本服务授权，快递 100 仅手动查询。元典网站登录另在法律数据库。 | [短信与送达](08-sms-service.md)、[案件动态](09-ledger-watch.md) | S、L |
| 集成 → 通信 → 邮箱账号 → 添加邮箱账号 / 更新设置 / 检查连接 | 条件开放：账号管理需要当前服务的管理权限；与 Gmail、Outlook Email 并列。移除连接后已导入的案件材料保留，离线 EML 导入不需账号。 | [邮箱账号](17-mail-wechat.md) | S、L、A |
| 集成 → 通信 → 飞书 / 钉钉 / 企业微信 → 群提醒 | 条件开放：需要当前服务的管理权限；各平台分别保存消息范围并可向目标群发送测试消息。每日推送需要服务器在线且已启用相应通道。 | [群机器人推送](15-integrations.md) | S、L、A |
| 环境变量 / 浏览器密码 | 已开放；保存与应用配置依赖当前运行环境。 | [设置与隐私](lw-settings-privacy.md)、[集成](lw-integrations.md) | S |
| 隐私 → 在线模型目录更新 | 已开放；使用统计开关在国内版关闭，不与在线目录更新混为一项。 | [设置与隐私](lw-settings-privacy.md) | S、F |
| 更新 | 已开放；版本、渠道、检查和安装能力依运行平台及发布配置而定。 | [故障排除](lw-troubleshooting.md) | S、D |
| 更新 → 详细支持日志 → 导出诊断轨迹 | 条件开放：桌面版提供；可选 1–365 天。导出文件可能含路径和文档摘录，分享前先查看文件。 | [日志与故障排除](lw-troubleshooting.md) | D |
| 录音 → 模型 / 随处听写 / 会议 | 条件开放：设置导航仅桌面显示，并受组织录音设置影响；模型页已接入国内转写来源选择。 | [录音设置](lw-recorder-settings.md)、[国内转写](11-transcription.md) | S、L |
| 集成 → 案件同步 → 律所 OA；后台 → 更多 → 律所 OA 案件同步 | 已接入：集成保存地址、凭据、映射与调度；后台选择案件、手动同步、处理关联和字段冲突、查看最近记录，并可返回原位置。真实 OA 按本所接口配置联调。 | [律所 OA 同步](21-oa.md) | S、L |
| 集成 → 通信 → 飞书 / 钉钉 / 企业微信 → 企业应用；案件首页 → 企业自建应用 | 已接入、依配置可用：各平台表单按实际能力显示；本案选择事项同步后核对一条事项、写入类型和目标，再确认同步这一项。提供结果恢复、飞书按页读取及保存材料，真实租户按本所配置联调。 | [首次操作与结果恢复](24-im-apps-connected.md)、[三平台配置](22-im-apps.md) | I |
| Office 加载项 | 条件开放：设置导航仅桌面显示；这是现有 Office 加载项设置，WPS 新侧边栏另见下表。 | [Office 加载项](lw-office-addins.md) | S |

## 四、已有组件但尚待接入的界面

以下判断来自基线中的实际消费者，而非根据文件名猜测。手册保留这些功能的操作说明供后续版本使用；用户看不到入口时，不能要求其继续寻找不存在的按钮。入口接入后仍要分别核对服务端路由、打包和运行条件。

| 组件或功能 | 基线中缺少的入口 / 接入状态 | 手册 | 源码依据 |
| --- | --- | --- | --- |
| WPS 文字侧边栏：选模板、套版式、核对引文 | 条件开放（LW-INT5）：独立加载项已接入 Word→WPS 构建、本机静态服务和帮助；在 WPS 的「律迹 → 律迹侧边栏」进入。维护者仍需完成目标电脑的 WPS 清单部署，真实宿主验收另行进行。 | [WPS 加载项](20-wps-addin.md) | W |

## 五、隐藏、兼容及条件显示的界面

| 界面 | 为什么不能算默认可用 | 对应说明 | 源码依据 |
| --- | --- | --- | --- |
| 账户、套餐、升级与订阅相关页面 | 国内版 `subscription=false`，账户侧栏和订阅内容不渲染；基线设置概览仍可能显示残留“账户”卡片，点击没有可用账户正文。 | [功能可用性](lw-feature-availability.md)、[设置](lw-settings-privacy.md) | F、S |
| 使用统计同意项与隐私页使用统计开关 | 国内版 `telemetry=false`；在线模型目录更新是独立设置。 | [设置与隐私](lw-settings-privacy.md) | F、S |
| 高级、恢复、独立外观页 | 路由解析仍保留，但默认设置导航不列出；日常外观和语言已在“自定义”。恢复页面不能当作排障第一步。 | [故障排除](lw-troubleshooting.md)、[本地化](lw-localization.md) | S |
| 调试 | 设置导航仅开发者模式显示，调试页本身也在非开发者模式返回空内容；普通用户优先使用“更新 → 详细支持日志”。 | [故障排除](lw-troubleshooting.md) | S、D |
| 独立“评测”设置标签 | 不列在设置侧栏；由主应用评测页使用嵌入设置视图。组织可关闭评测。 | [评测](lw-evaluations.md) | R、S |
| 旧技能与集成技能地址 | 保留为转到工作流技能区的兼容入口；不能据此再列一套独立技能页。 | [工作流与技能](lw-skills-workflows.md) | S |
| 录音、Office、本机目录和外部应用打开 | 受桌面环境、宿主函数、设备权限或安装组件限制；网页端或远程服务不自动具有这些本机能力。 | [录音](lw-audio.md)、[Office](lw-office-addins.md)、[WPS 打开方式](15-integrations.md) | S、P、L |
| 个人隐藏的导航、组织关闭的功能 | 导航配置、计时启用状态及组织录音/评测设置可隐藏现有入口，应核对设置。 | [侧栏](00-sidebar.md)、[功能可用性](lw-feature-availability.md) | R、S |
| Wiki、助手和模板生成的内部工作区 | 有特定用途；项目目录会过滤这些工作区，不能把内部运行数当成普通案件数。 | [项目](lw-projects-sharing.md)、[Wiki](lw-wiki.md)、[助手](lw-assistant.md) | R |
| `*-preview.tsx` 等开发预览 | 开发用途，不是发布版主路由入口，本表不将其视为用户页面。 | 本表仅覆盖用户入口。 | R |

## 六、动态生成的界面单独记录

这些界面的容器和通用动作有手册，具体内容随输入变化。本次没有逐个操作每个插件、每个文档、每个案件或每次模型运行，也不声称覆盖所有动态页面。

| 动态界面 | 本手册已覆盖的部分 | 仍需针对实际内容核对的部分 | 手册 |
| --- | --- | --- | --- |
| 插件、连接器、模型和技能目录 / 详情 / 配置表单 | 查找、添加、连接、查看来源和管理资源。 | 安装资源带来的字段、认证流程、服务能力与外部页面。 | [集成](lw-integrations.md)、[技能](lw-skills-workflows.md)、[模型](02-models.md) |
| 案件自定义字段、后台对象、记录、保存视图和创建表单 | 编辑字段、关联记录、查看历史和切换视图。 | 组织新增的对象、字段含义和每条记录的业务内容。 | [项目](lw-projects-sharing.md)、[后台](lw-back-office.md) |
| 文档预览、源文件标签、终端和仪表板 | 打开、切换、导出、重新载入和保存。 | 文件内容、交互式仪表板、第三方网页及每种排版效果。 | [文件](lw-files-documents.md)、[仪表板](lw-dashboards.md) |
| 文书模板表单、审阅列、提示词集 | 选择模板或提示词、填写输入、生成与复核结果。 | 每个资源版本的字段、法律文本、审阅问题及生成结果。 | [起草](05-drafting.md)、[表格审阅](lw-reviews.md) |
| 核引结果、大事记候选、证据主张、脱敏命中、短信解析 | 查看出处、逐条取舍、保存和导出。 | 未识别内容、识别准确率、材料完整性与法律适用判断。 | [证据与大事记](04-evidence.md)、[核引](07-cite-check.md)、[脱敏](13-redaction.md)、[短信](08-sms-service.md) |
| 收费计算过程、票据与收退款明细、账龄汇总 | 预览计算、登记事实、核对应收与分配、切换币种和导出。 | 每份约定的条款、各次实际开票与收退款事实、当前筛选和读取失败的案件。 | [收费、回款与发票](14-billing.md) |
| 邮箱文件夹、邮件列表、通信整理结果及群推送状态 | 查找与导入、保留原件和出处、人工加入证据、查看保存和发送结果。 | 每封邮件和截图内容、识别结果、原件时区、外部邮箱权限以及当次平台收发状态。 | [邮箱与微信](17-mail-wechat.md)、[群机器人](15-integrations.md) |
| 会话工具卡片、浏览器登录卡片、提问、权限请求与错误 | 解释请求、恢复操作、查连接与日志。 | 工具或服务当次返回的字段、外部登录步骤和错误分支。 | [会话](lw-workspaces-chats.md)、[设置](lw-settings-privacy.md)、[故障排除](lw-troubleshooting.md) |
| 日历、任务、通知、评测运行和 Wiki 结构 | 进入相应视图、筛选、打开详情和维护记录。 | 每条事件、运行报告、生成结构和来源内容。 | [日历](lw-calendar.md)、[任务](lw-tasks-intake.md)、[评测](lw-evaluations.md)、[Wiki](lw-wiki.md) |

`client.ts`、查询钩子、类型、错误文案、共享字段和按钮样式等辅助文件不独立算作页面；其行为归入挂载它们的页面。`billing/ui.tsx`、`p6-ui.tsx`、`jurisdiction-select.tsx`、`correspondence/import-result.tsx`、核引阅读器/引用卡片以及 WPS 子面板均按这个口径归类。

## 源码核对依据

所有路径均相对仓库根目录；基线链接在本文开头。界面是否开放以消费者和路由为准，集成说明中的代码块不是已挂载证据。下表 R、C、S、B、D 内省略前缀的路径均延续同格首个 `apps/app/src/react-app/` 前缀。

| 编号 | 复核文件与定位点 |
| --- | --- |
| T | `apps/app/src/lexorder/case-tool-cards.tsx`、`case-tools-page.tsx`、`case-tools-controller.tsx`、`practice/trial-practice.tsx`；`apps/app/src/react-app/domains/tasks/` 的原生任务组件、`task-session-return.tsx`；`apps/app/src/react-app/domains/session/chat/session-page.tsx` 的本案文件打开队列。 |
| I | `apps/app/src/lexorder/integration-services.tsx` 的平台详情与 `NotifyAppsSection`；`apps/app/src/react-app/domains/workspace/project-home.tsx` 的 `NotifyAppsMatterPanel` 与原 `onOpenFile` 回调；`apps/app/src/lexorder/notify/apps-section-fixui3a.tsx` 和 `notify/single-sync-dialog.tsx` 的单事项选择、确认与材料打开；`apps/server/src/routes/lexorder.ts` 的 `registerLexorderImAppRoutes`。 |
| R | `apps/app/src/react-app/shell/app-root.tsx` 的 `Routes`；`shell/session-route.tsx` 的 `lexorderPage` 分发、项目过滤和主页面分发；`shell/workspace-routes.ts`；`shell/shell-config.tsx`；`domains/session/sidebar/main-action-rail.tsx` 的 `lexorderNavItems`、`firmOff`；`domains/session/sidebar/app-sidebar.tsx` 的导航动作。 |
| P | `apps/app/src/react-app/domains/workspace/project-home.tsx` 的原生任务、即将到期、固定与共享，以及 `DeadlineCandidatesPanel`、`ServiceRecordsPanel`、`MatterFeedPanel`、`BillingPanel`。 |
| O | `apps/app/src/react-app/domains/back-office/back-office-page.tsx` 的 `!timesheet && !embeddedObject` 导航条件，以及链接到 `/home?lexorder=finance` 的“收费台账”按钮。 |
| C | `apps/app/src/react-app/domains/session/surface/session-surface.tsx` 的普通项目会话工具区；`domains/session/surface/composer/composer.tsx` 的 `DestinationChip` 挂载。 |
| S | `apps/app/src/react-app/shell/settings-route.tsx` 的 `parseSettingsPath` 和各页分支；`domains/settings/shell/settings-page.tsx` 的 `getGlobalSettingsTabs`；`domains/settings/pages/general-view.tsx`、`domains/settings/pages/preferences-view.tsx`、`domains/settings/pages/recorder-view.tsx`、`domains/settings/pages/ocr-settings-section.tsx`。 |
| U | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 的 `ShellCustomizationView`，包含七项上游设置与 `DefaultLegalContextSection`；其余律迹设置由 `shell/settings-route.tsx`、Wiki 的 `legal-resources-dialog.tsx` 和集成的 `integration-services.tsx` 归位。 |
| B | `apps/app/src/react-app/domains/workspace/create-project-modal.tsx` 的 `CreateProjectJurisdiction`；`domains/connections/provider-auth/provider-auth-modal.tsx` 的 `ProviderDestinationLabel`；`domains/reviews/review-prompt-library.tsx` 的 `ReviewPackImport`；`domains/reviews/review-library-picker.tsx` 的语言提示。 |
| L | `apps/app/src/lexorder/` 中表内具名组件及其内部调用；重点包括 `legal-context-badge.tsx`、`matter/matter-facts-form.tsx`、`evidence/evidence-panel.tsx`、`cite-check/cite-check-panel.tsx`、`cite-check/workbench.tsx`、`deadlines/deadline-candidates-panel.tsx`、`billing/billing-panel.tsx` 的四页签及子页面、`billing/settings-section.tsx`、`ledger/finance-ledger-page.tsx`、`mail/mail-settings.tsx`、`mail/mail-import-dialog.tsx`、`wechat/wechat-import.tsx`、`correspondence/import-result.tsx`、`notify-section.tsx`。 |
| A | `apps/server/src/routes/lexorder.ts` 的案件 `legal-context` 保存、期限路由及 `registerP8BillingRoutes`、`registerCorrespondenceRoutes`、`registerLexorderNotifyRoutes`；`apps/server/src/opencode-plugins/lexorder-tools.ts` 的期限、账务及通信工具；`apps/server/src/lexorder/billing/routes.ts`、`apps/server/src/lexorder/mail/routes.ts`、`apps/server/src/lexorder/notify/routes.ts` 的实际路由；`apps/server/src/lexorder/mail/runtime-config.ts` 的邮箱 MCP 条件；`apps/server/src/server.ts` 的通信 OCR 注入及 `checkLexorderAndNotify` 调度；`apps/server/src/lexorder/drafting/service.ts` 的模板目录扫描。用于区分界面已挂载与服务端完整接入。 |
| F | `packages/types/src/lexorder-flags.ts` 的 `subscription`、`telemetry`；设置和会话消费者中的对应条件。 |
| W | `apps/app/src/lexorder/wps-addin/` 目录内的 `index.tsx`、`wps-addin-root.tsx`、`server-connection.ts`、`taskpane.html`、`vite.config.ts`、`manifest/` 和 `panels/`。独立加载项资源不等于主应用已有入口。 |
| X | `apps/app/src/components/markdown/link-action-menu.tsx` 的桌面文件条件、应用发现和“打开方式”菜单；`apps/desktop/electron/file-applications.mjs` 的 Windows 分支；`apps/desktop/electron/main.mjs` 的 `__getApplicationsForFile` 与 `__openWithApp`；`apps/desktop/electron/lexorder-wps.mjs` 的文件类型匹配、安装发现与实际启动。 |
| D | `apps/app/src/react-app/domains/settings/pages/updates-view.tsx` 的 `DetailedSupportLogsSection` 及桌面条件；`domains/settings/pages/debug-view.tsx` 的开发者模式条件；`apps/app/src/i18n/locales/zh.ts` 的实际按钮文字。 |

维护本表时，先在最新入口源码中找到调用，再更新相应状态。需要新增共享入口的工作仍由集成任务完成；本页不会把尚未接入的组件写成已经可点击的功能。

[返回手册总索引](00-index.md) · [常见问题](23-faq.md)
