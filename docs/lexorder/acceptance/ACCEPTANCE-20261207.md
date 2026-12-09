# LW-ACCEPT-LOCAL · 本机修复与用户测试准备

<a id="dedicated-tool-workspaces-20261209"></a>

## 2026-12-09 · 七项办案工具独立工作区

用户明确选择 Dedicated workspaces。主代理负责路由、同案工作区生命周期、整合及正式 dev Electron 复验；files_billing 负责证据／脱敏内容复用、作用域与返回回归及说明；settings_integrations 负责起草／短信内容复用、核引隐藏门户和独立 Electron 脚本；release_onboarding 负责工作区身份边界和时间线隐藏门户。基线为 `codex/finish-local-20261208@8c5c2fe4`，不改前轮已验的业务规则、原版出件与存储。

### 入口与保留范围

七张原卡片分别进入独立页面：证据目录、事实时间线、材料脱敏、法律文书、文书核引、法院短信采用本案工具路由；表格审阅沿用现有原生审阅工作区。六个工具页复用现有 PanelHeader，页头固定、正文独立滚动，原件与产物仍使用旁边的原生文件查看器。直接组合原有 EvidenceEditor、Redaction、DraftingPanel、SmsWorkspaceContent、Tauri 时间线／核引，不重新实现业务表单。

首次分歧在工具容器：原实现四项仍用模态弹层，独立页按当前工具／动作键卸载，单一 active 记录也无法恢复原组件实例。现按同案、服务与凭据、会话及明确文件／报告／短信目标保留实例；目录往返、工具切换和浏览器后退不重建同一目标。草稿留在原组件，未复制进 URL 或持久化存储；刷新、关闭窗口或离开案件前仍需保存。生成稿的固定页头保留“核对此份草稿”，核对准确产物，返回同一起草结果。

隐藏工作区不保留可交互的门户，不抢焦点或响应其他页的 Escape。时间线和核引的抽屉、编辑器、材料阅读器、来源绑定、批量核引及内部替换确认在隐藏期间保留状态；原有必要的替换确认仍生效。已发起的写入可完成并留在原范围，隐藏页不自动跳转、打开文件或外发。案件／连接变化、过期动作和不同原件版本仍拒绝串用。短信候选返回曾在宿主重新挂接前尝试聚焦，已把 active 绑定到实际宿主就绪，修前失败／修后原候选通过；显式不同短信文本复用错误身份也由边界测试定位并修复。

### dev Electron 实际交互

主代理仅操控隔离合成案件的真实 Electron renderer（DOM/CDP 与原生键盘输入），没有用浏览器副本或系统鼠标。六个工具路由均实际进入，无主模态遮罩；表格审阅进入原 `/reviews`，显示已有两份文档的合成审阅。1626×869 下六页页头顶端均约 44.63 CSS px、页头约 48 px；证据正文滚动约 499.68 px 后页头位置不变。

冻结源码后在真实受控输入中录入未保存证据名，切至短信及原生表审再返回，仍是同一输入 DOM、原值及 dirty 状态；短信文本跨证据页往返也保留同一 textarea，且确认期间未重载。原件入口实际打开合同 PDF，显示来源版本已核对；关闭“关闭预览面板”后焦点准确回到原证据的“打开原件”。测试输入随后恢复，未保存清单、解析短信、重新登记或生成新业务产物。正式窗口无业务错误或 Vite 错误遮罩；原开发 CSP／stream 警告沿用前轮记录。

正式窗口的 `Page.captureScreenshot` 本轮超时，未交付图片；以上采用真实 DOM、几何及焦点证据，不声称本轮新增截图视检。私有 JSON 仅在本机临时任务目录，未纳入仓库或共享媒体。

### 最终检查

- `node scripts/ci/run-tests.mjs app tests/case-tools.test.tsx tests/case-tool-workspaces.test.tsx tests/case-tool-entries.test.ts tests/file-source-location.test.ts tests/watch-feed-sources.test.tsx tests/sms-project-home.test.ts tests/file-source-ui.test.tsx tests/redaction-workspace.test.tsx tests/fixed-tool-panels.test.tsx tests/deadline-review-interactions.test.tsx tests/sms-assignment-interactions.test.tsx tests/chronology-tauri.test.tsx tests/hidden-case-tool-portals.test.tsx tests/cite-hidden-workspace.test.tsx tests/lexorder-tests-b-workbench-interactions.test.tsx`：**129 pass / 0 fail，1008 assertions，15 files**。
- `node apps/app/tests/sms-dialog-focus.electron.mjs`：settings_integrations 使用独立、隔离且断网的真实 Electron，三轮原日历项往返均保留同一候选 DOM、未保存短信、展开状态与准确焦点；隐藏页 Escape 不抢日历焦点。旧模态脚本已迁为实际 SmsWorkspaceContent／DocumentPane 验证。
- `pnpm --filter @legalwork/app typecheck`、`pnpm docs:generate`、`pnpm docs:check`、`git diff --check`：全部 exit 0，帮助资源 131 份。没有服务端运行时改动，复用前轮真实产物证据，没有重复出件或调用真实模型／OCR／外部服务。

<a id="direct-port-dev-20261209"></a>

## 2026-12-09 · 原版移植、界面修复与真实产物复验

执行者：主代理负责原始来源定位、适配整合、正式 dev Electron、共享来源和窗口修复、收费与实际文档检查；release_onboarding 负责原版时间线及 Word／CSV、真实聚类交互和 28 页出件检查；settings_integrations 负责原版核引和 Windows SyncRoot；files_billing 负责来源、三态、样式副本、收费文案及案件动态。基线为 codex/finish-local-20261208@08b76fb8；保留既有结果，不把旧安装包记为本轮产物。

本轮按用户纠正直接移植 D:/Projects/Lexorder-Goose-Desktop 的 archive/codex/tauri-archive-20261126，源码前缀 desktop/Lexorder-Goose-Desktop/lexorder/workbench。保留原 chronology、fact-chronology 和 cite-check 组件、交互及出件结构，仅适配现有服务、主题、作用域和语言。Gallery 参照实际 support/fact-chronology 的 tipFor/member 交互，不以自行近似重写替代；其它工具按已证明来源及现有范围处理。

### 时间轴悬浮与详情

按最新要求，悬浮卡仅显示简短可点击事件标题与日期／时刻，不列文件路径、哈希、修订、类型、状态或引句。三条同日记录可以逐个选择，通信时刻保留 10:15 UTC+02:00；未记录时区不补时区。正式 CDP 原生键盘与指针均打开准确 chatA，关闭详情返回原聚类。交互浮层使用现有 Base UI 非模态 Popover 及库内焦点管理，浏览器默认 Tab 顺序保留。测试中 Enter 必须发送真实字符回车；缺少 text 的调试按键不作为产品失败。关闭按钮、右留白与保存闪动见同表 GQA-15。

### 案件动态来源

正式首页展开两条来源与依据，显示原短信／开庭及期限候选／日历事项链接，没有旧 basis 技术条目。原短信逐字文本与案号、缺送达日的两条禁用候选均保留；开庭原项 d927816a… 仍是 2026-12-20 09:30 +08:00。关闭各来源后焦点分别返回原链接。新客户端测试 8 项／42 断言、服务端动态／授权／摘要 18 项／82 断言通过；未模拟外部物流或真实送达事实。

### 原件、人工判断与出件

主代理正式保存核引 f150ccd8…：选择留存条文的逐字范围，分别录入身份依据、条号定位、主张支持及处理理由，V2 保留后重开；再保存 V3 向作者核实。Word、CSV、Excel 均由实际按钮生成本案固定文件。第一份 Word aab1df85… 的 SHA e9088baa02aa1adc5557335e826ac007dd6cddb23583403934f8ad53d087e1f5 保持不变，内文仍是 V2，不含第二版理由，主代理检查全部三页。新 PDF 两次报告留存不同输入 SHA，打开各自原件仍逐字节对应当次输入；合成项目文件已恢复原字节。旧 ae0bfe02… 的律师备注仍保留且未补造原件。

正式 dev 模式首次打开暴露 useMemo 适配器被 StrictMode effect 回放永久 dispose 的边界；已修为布局生命周期激活／释放。另修历史路由把工作台报告传给普通报告接口的问题，先确认真实报告归属再打开对应面板。针对两项实际问题的 App 回归 22 项／138 断言通过，包含原历史报告、冲突保留、只重读、会话边界及实际导出控件。

时间线正式 r12–r31 完成多日期候选、计划编辑、争议合并及逐源拆分、无日期手工记录。新已采用 Word 3 事件／5 页、草稿 Word 13 事件／23 页及 CSV 13 唯一事件；多来源和各自日期、通信原件／整理稿摘要、取舍及修订保留。全部七份旧新出件 SHA 与回执吻合，28 页由 release_onboarding 逐页检查，主代理另查正文、跨页表头和末页，未见裁切或覆盖。

收费实际完成同 ID 约定 rev3、200 冲减及净额 800 中文账单整页检查、终止和撤销；最终原应收净额 1000／净收 400／未收 600，EUR 100 保持独立。有效期和净税票边界由相关服务回归覆盖，没有调用真实开票服务。证据原件、未核实状态和同批 Word／Excel／PDF 实际通过，样式副本原批次四份 SHA 不变。

### 后期 Goose 对齐追加验收

用户追加指出当前图表配色、右侧详情及概览条仍来自早期稿。本次明确对照后期 Goose `lexorder/electron-main@70bc32b2a24c30c43454cc6131397810a05dd415`：`features/chronology/chronology-view/panels.tsx:188–316` 的 Group／EventDrawer，及 `timeline.tsx:568–657` 的 Minimap。分组／手势来自 `4097b8286cfcb56b4eac34e494a77858ba1c534a`，直方图优化来自 `1e3cd2b77c31498d43d0254b44bafef39e943323`；settings_integrations 与 release_onboarding 只读取证，主代理完成移植、样式与当前数据适配及正式 Electron 验收。本次没有替换事实、来源、CAS 或出件模型。

#### 悬浮时突出当前事件

`fact-chronology-timeline.tsx` 标记图表上下文，`fact-chronology.css` 绑定真实 hover／focus／Base UI popup-open。原生圆点及三条聚类复验：当前标记 opacity=1，其余=0.4，刻度／泳道／概览等上下文=0.6；移入可点击浮层仍保持，离开并移走焦点后全部恢复 1。120ms 过渡沿用，减少动态效果时使用宿主近零时长。浮层仍只有标题和日期／时刻。

#### 右侧详情和历史

`FactDrawerGroup`／`FactDetail` 按后期 Group／EventDrawer 移植紧凑页头、480 CSS px 面板，以及事实、提示、材料、核对、历史折叠组；第一来源默认展开，历史默认收起，已取舍记录重新打开时核对默认收起。保留当前逐事件生命周期、固定底栏、CAS、未保存草稿和来源定位；保存时保留当前核对展开状态，避免操作区突然收起。正式采用后恢复待取舍（r32→r33）采样 15 帧，详情及来源节点相同，核对始终展开、scrollTop 恒为 0。原材料往返恢复同一来源按钮；编辑自动展开核对并聚焦字段。1626×869 与 1180×821 检查关闭按钮及底栏均在边界内。

按用户后续截图，历史正文去掉修订号、SHA、原始 ISO 和 `client / owner`，保留可读操作／本地时间、前后内容、备注及简短出处链接。正式打开原合同记录的历史：显示“修改与取舍 · 2026年12月9日 05:09”（Europe/Budapest）；点击出处准确激活 `chronology-quality.txt`，关闭恢复同一个历史出处按钮。内部仍传原 SHA 与定位核验，不把隐藏字段当成取消版本检查。

#### 分类配色

直接采用后期 `model.ts:146–155` → Understudy Graphite 的语义配色，替换早期 Gallery 色值；例如履行由 `#008300` 改为 `#277a7c`。`gallery-palette.css` 对泳道、事件标记、图例和未定日期项共用同一类别映射；未知类型仍未知，不重新推断事件分类。实际元素确认青绿色，明暗 CSS 渲染逐项核对九类颜色；没有改变用户保存的主题偏好。

#### 概览控制条

原 Minimap 适配到 `timeline-minimap.tsx`，使用全部 dated 事件，单条只按起点计一次；36px 轨道、约10px连续分箱、线性3–29px蓝柱、仅缩放时出现的边框与两侧7×18px手柄、最长空白斜线和独立日期行已落实。统一概览／图表 domain 并在边界内裁限，保留当前两天缩放下限、半开日期区间及 Home／End；没有套入旧引擎的记录或日期模型。正式 CDP 实拖空白选区、框内平移、左右手柄缩放，右方向键平移及 Home／End，双击全览全部通过；DOM pointercancel 检查取消拖选不改变范围。七条有日期事件对应直方图总数7。无框架遮罩或相关控制台异常。

集中 App 四文件（chronology-tauri、case-tool-workspaces、file-source-ui、panel-navigation-history-react）35 项／276 断言通过，覆盖三语、单／多来源、保存后保留节点、历史隐藏技术字段但仍传准确版本，以及边界裁限。`pnpm --filter @legalwork/app typecheck`、`pnpm docs:generate`／`pnpm docs:check`（131项）及差异检查通过。实视中右边年份被裁切也已按边缘对齐修正，2026／2027 标签均在绘图区内。帮助已同步到用户手册与内置引用；私有截图和 JSON 仅在本机任务目录，不随代码入库。

### 本次收尾状态

证据目录历史批次套用样式的跨页行策略已通过正式重导和整篇两页检查；原批次四文件未变。另修历史出件打开后被旧标签覆盖：首次分歧是同一路由重新显示查看器时恢复旧导航快照，覆盖了刚明确打开的文件；现在只在实际导航时恢复历史。正式 Electron 关闭查看器后，从两份回执往返三轮、共六次打开，页签 UUID 与实际正文分别保持 3／13 条事件，没有手动补点页签。首个 Word 出处与“返回事件”也实点完成往返，路由未变。

Windows SyncRoot 已定位为先枚举了其他用户不可读注册项，修复后正式项目同步返回 204；相关测试夹具的路径和自有数据库释放单独修复，不放宽生产策略；集中 61 项通过、4 条既有平台条件跳过，263 断言。最终 Server 构建 6852 退出 0，依赖镜像和帮助生成／检查（131 项）通过。最终 App 集中回归使用 `node scripts/ci/run-tests.mjs app`，覆盖 panel-navigation-history-react、panel-navigation-history、docx-workspace-lifetime、document-control-sessions、assistant-panel-tab、file-source-ui、case-tool-workspaces、lexorder-tests-b-workbench-interactions、chronology-tauri、watch-feed-sources 十文件，71 项／450 断言全部通过；`pnpm --filter @legalwork/app typecheck` 与 `git diff --check` 退出 0。私有原件／旧出件基线 41 项最终摘要复核为 0 变化。

正式交互只用隔离合成案件及真实 dev Electron DOM/CDP，没有用业务写 API 代替按钮，也没有另开浏览器冒充桌面。截图及检查 JSON 均在本机私有任务目录；本轮不提交或分享媒体。真实模型、外部 Office／OCR／税票服务及新机器安装仍按各自验收范围处理。

<a id="local-completion-dev-20261208"></a>

## 2026-12-08 · 本地收尾与开发版真实交互验收

执行者：本对话主代理整合、WPS、路由、帮助与最终回归；`files_billing` 负责材料与收费；`settings_integrations` 负责单事项同步及 Windows 存储；`release_onboarding` 负责本地发行与旧版来源核对。基线为 `306bc808` 上既有工作树，新工作分支 `codex/finish-local-20261208`。开工前已在本机私有目录备份全部 450 项改动，未覆盖原稿。原 `main` 与远端文档分支各有六项提交；已保存本地整合提交 `b4004f47`，并将 `origin/main@acfcf575` 的文档站和双语首页更改合入当前分支。七篇手册的冲突按当前功能入口逐块处理，保留周围远端链接与发布配置；文档站 `pnpm build` 通过。未发布、未推送、未真实外发，未改 Rust 或 D 的 CRM 联动。

本轮收束：按用户纠正改为直接操作 dev Electron，对照旧项目及 Gallery 原稿，实际核对出件和版本。下方 GQA 条目区分已修、当前最小能力和仍未迁入的设计，**不签收 Gallery 全量迁移完成**。本轮新增修复已在开发源码和正式窗口复验；此前 trial.3 安装包未重打。

### 修复与已执行检查

| 现象、首次分歧 | 处理与证据 | 当前状态 |
| --- | --- | --- |
| TESTSB-WPS-01：收到响应头后即清除计时器，JSON 正文可无限等待 | `wps-addin/server-connection.ts` 在同一个请求期限内消费正文，再释放计时器。原 10 通过／2 失败复现，修后 12 通过／74 断言；未写入半成品凭据 | 已修，真实 WPS 宿主仍单列 |
| Windows 表审并发读取时，原子替换报 EPERM；完成格可能因此转成错误／需复核 | `reviews/storage.ts` 使用既有队列，按文件独立协调读取与原子替换，不降级为非原子保存、不增加重试；失败清理本次临时文件。存储与表审目录复验通过，原完整结果断言未放宽 | 已修 |
| Wiki 团队测试结束删除目录时报 EBUSY | 仅测试夹具关闭其确切持有的 SQLite 与缓存句柄并恢复环境；生产权限与鉴权未改变。夹具各消费者 26 通过、1 条既有条件跳过；显式原生 worker 验证另修复同类句柄清理并通过 1 项／77 断言 | 已修，测试基础设施 |
| 出包检查仍读取旧叠加资源位置、旧十文件清单及 MERGE_HEAD／旧临时报告 | 验证继承的实际资源，固定十二份合成样例；显式接受 `--version 0.1.0-trial.3`，支持已完成合并及干净树，保留 trial.2 历史。发行与封包检查增至 8 项通过，生产输入和 sandbox 摘要检查通过。首次实际出包拦截了三个混入运行目录的编译测试文件；构建过滤现排除 Electron／Server 的 `*.test.*`，检查仍拒绝残留测试和开发类型引用。1,014 个实际运行模块无这些测试的依赖 | 封包与隔离新配置启动通过，未发布 |
| 通信时间缺时区时自动推定 +08:00，配置 OCR 后找不到原导入 | 未给时区则保留原始时间和待核说明；明确偏移沿用原值。文件页统一导入、按需历史及 OCR 语言／显式重识别复用同一原件，只加转录版本，保留旧整理稿和已核文字 | 服务端相关 50 项通过，待下表真实点击 |
| 首页混入收费及企业配置，跨案财务下钻丢失返回筛选，单事项同步无真实日历入口 | 收费移到首页下方同级项目页；页签与财务返回参数可重开。消息导入归文件页，只显示可读消息源。已保存日历项发起同步，在原项内配置，重读修订、预览目标后明确确认；未保存修改不可同步 | 定向组件通过，待下表真实点击 |

集中回归：App 32 文件 **214 通过／1 条原生引擎条件跳过／0 失败**，1579 断言；Server 85 文件 **835 通过／1 条原生引擎条件跳过／0 失败**，15449 断言。App、Server、WPS 类型检查通过；开发启动器完成正式 Server 构建并启动 Electron 43.8.8 与 Vite。桌面服务端依赖镜像检查通过。`pnpm docs:generate`、`pnpm docs:check` 覆盖 131 项资源；全树 `git diff --check` 通过。Node 发行源、架构及更新回归按显式合成配置核对，54 通过、1 条仅 macOS 条件跳过；另外修复分页链接须先核对原 host/path 再规范化的问题。桌面类型检查通过，自动更新与发布保持关闭。

随后用完整摘要验证的 OpenCode `2.1.4-legalwork.http-policy.7` 显式执行前述条件项：可选时间线／核引的真实安装、选择、任务及原生会话合同 **1 项通过**，模型为本机受控合成响应；原生审阅 worker **1 项通过／77 断言**。这些是真实引擎和 API 证据，仍不替代下表的正式 Electron 交互或真实模型业务验收。

此前本地封包产物为 **0.1.0-trial.3 / Windows x64 / 未签名**，安装器 `732,211,665` 字节，SHA-256 `d1b5aa5ffe935403c83cc9b7ca550cae0ab1567c88c981c76c09af5de99cee5b`。完整构建退出 0，静态检查实际得到 `packagedTests=[]`、`sharedTypesRuntimeImports=[]`、40 个工具无缺项、12 份样例摘要一致。旧 Office 产物的来源记录不满足复用条件时，检查如实拒绝；随后走完整构建，没有改写或放宽缓存身份。此安装器早于下方 GQA 交互修复，不能宣称包含本轮最新改动。

`node apps/desktop/scripts/packaged-startup-regression.mjs <本次win-unpacked/Lexorder.exe>` 退出 0：实际包、渲染器和 `2.1.4-legalwork.http-policy.7` 引擎启动，自动更新关闭，案件元数据没有引擎凭据，测试自己的进程和配置清理通过。日志与 `packaged-startup.json` 在本版本 `source-review/`。该项覆盖解包后的隔离新配置启动；操作系统安装、升级及下表业务鼠标走查仍分别待验。交付目录为 `apps/desktop/dist-electron/lexorder-trial-0.1.0-trial.3/delivery/`，旧 trial.2 保留。

### 真实开发窗口与原始逻辑对照

开发入口为 `pnpm --filter @legalwork/desktop dev:electron -- --engine-mode production`，窗口 **Lexorder - Dev QA**，Vite `http://localhost:5187/`。用户数据、服务配置、环境变量存储、运行库、引擎及项目均指定到私有合成测试目录；Office 自动侧载关闭。使用正常 Electron 桥、实际 Node 服务与当前源码，不以预览或组件测试代替桌面结果。下表每项须实际执行后才可改为通过。

| 律师动作／状态 | 原始依据与当前归属 | 本次实际观察与状态 |
| --- | --- | --- |
| 首次打开可写演练，明确稍后配置模型与 Office | `onboarding/setup-steps.tsx`、`welcome-route.tsx`、`26-trial-practice.md` | 用户完成权限步骤后继续，沿用同一可写演练。帮助 → 打开五步演练 → 打开演练再次进入同案，显示真实已保存批次。权限与沙箱选择由用户完成，代理只操作继续导航 |
| 证据排序、同批 Word／Excel／PDF 及历史 | 当前 v3 451–489；旧目录流程未证明完整出件见 v3:498。当前 `apps/server/src/lexorder/evidence/bundle.ts:122`、`bundle-map.ts:23`、`catalog-export.ts:40` 共用页码映射 | 已实操编辑标题、保存重开、第五份移到第二位并再出件。修订 2 页段 1–2／3–5／6／7／8；修订 3 为 1–2／3／4–6／7／8，三格式与实际八页图像一致，旧批次四份文件摘要未变。Word 实际整页及 PDF 第 1、3 页已看；八页源图像由独立代理逐页像素比对。演练入口开 Word 的关闭竞态已复现、修复并通过真实 Electron 重演。来源替换、隔页和主张关系尚未用本轮 UI 签收 |
| 时间线日期精度、逐条取舍、旧导出重开 | 旧归档 `archive/codex/electron-vault-extraction-20261126` 的 `src/lib/evidence/event-date.ts:6`；旧 `crates/lexorder-chronology/src/export_write.rs:25`；当前 `apps/server/src/lexorder/chronology/extract.ts:40`、`store.ts:94`／`:168`、`export-history.ts:35` | 正式 UI 导入合成文本提取 6 条，月份保持 2026-10、未锚定“次日”保持时间待核；改写并排除计划项、采用签收项后再次提取 0 新增，保留 1 已采用／1 已排除／4 待取舍。两份 r4 Word 及回执为已采用 1 条／草稿 5 条，独立读取实际文件核对。发现整句按多个日期重复、无计划／发生结构，不能据此签收 Gallery 完整事件质量；另发现横向页 XML 误标 portrait，见下方 |
| 同一保存稿的核引版本与历史 | 旧 `lexorder/workbench/features/casework/cite-engine/new-check.tsx:89` 与 `crates/lexorder-core/src/citation_sources.rs:1` 的版本绑定；当前 `apps/server/src/lexorder/cite-check/input.ts:22`／`:73`、`input-archive.ts:37`、`service.ts:38` | 正式 UI 新建本案真实会话，无模型调用。工作台对故意错引 509 和不存在的 9999 条分别提示引文不同／条文未找到；人工“需修改”和备注保存，1 已判断／1 剩余。普通保存稿 v1 报告 ce9b5a05-42a0-4ba4-9b40-da848cebe281 为 1 条，SHA-256 652c21e95c9af4a9043ba5993fd5d0d97c170743608d7dc1c7d14f231ae45a65。外部保存 v2 后旧摘要核对被拦；重新选择生成 f76d546d-07e3-41e8-8593-04b9738c1d5d，为 2 条，摘要 047ddc2a6737330e139fc7e8f025d51c53e97d1f279fb5b13c88e9ce2ffe73ef。历史选择重开 v1，显示旧摘要；打开核对时原文实际是 v1，编辑器只读。未把外部写测试文件记为内嵌编辑器保存验收 |
| 短信事实、登记去重与双案时区 | 旧 `crates/lexorder-procedure/src/calculation.rs:251` 缺失起算事实边界；当前 `apps/server/src/lexorder/deadlines/candidates.ts:184`／`:216`、`matter-service.ts:61` | 正式 UI 粘贴合成开庭及答辩短信、确认归案；2026-12-20 09:30 开庭能登记，缺实际送达日的两条文书期限保持 Date needed、登记按钮禁用。真实日历项 d927816a-c617-8ff8-8c7e-b7ba7313e8f0，保存日期 2026-12-20T09:30:00+08:00。登记后缺原项入口见 GQA-10；去重、双案时区及事实修改的本轮完整 UI 签收仍单列 |
| 收费、退款与跨案返回 | 旧归档 `src/lib/finance/invoice-reconciliation.ts:14`、`contracts.ts:25`；当前 `apps/server/src/lexorder/billing/reconciliation.ts:61`、`ledger/finance.ts:30`／`:73` 与客户端 `ledger/finance-navigation.ts:5` | 正式 UI 保存 CNY 1000／EUR 100 两份约定并登记各自应收；相同累计值重试明确拒绝新增，仍只有两条应收。CNY 收款 600 并分配，原收款退款 200 并冲回，实际净收 400、未收 600；EUR 未收 100 独立汇总，无到期日不伪称逾期。后台收费台账按“合成”／EUR／2026-12-08 筛选下钻原案，返回恢复全部条件且焦点在原 EUR 行。开票／红票、完整账户下的中文账单出件和只读账号本轮未重做，不以算术通过代替 |
| 文件、聊天与截图导入／恢复 | 未在所查旧版范围发现可证明同等能力的微信导入；采用本轮计划⑤与 `apps/server/src/lexorder/wechat/import.ts:45`、`parse.ts:13`、`mail/materials.ts:198`／`:327` 的明确契约 | 正式 UI 导入 JSON 加两份无文字 PNG，显示 3 原件／4 记录／2 大事记候选。+02:00 原样保留，无时区记录保持原值待核，两张图保留且转录待补。原断点为只从整理稿提取 4 条技术时间。修后从既有导入点击加入时间线待核，实际加入两条发言、重复点击不增加，打开事实时间线进入原案；来源保留原文件第 1／2 条、原件摘要、批次／记录和整理稿摘要。旧四条错误候选保留，由本轮 UI 逐条排除；旧导出未覆盖。没有把消息时间当作交付事实日期 |

实际测试输入保留在本机私有 `qa-materials` 与 `inputs` 目录，含虚构通信、无身份的空白 PNG、原始 EML 和文稿。图片、录屏和真实内容均未加入仓库。商业授权、专业法律内容签收、真实 Word/WPS/OCR 服务、全新机器安装升级继续单列，不将本地类型检查或合成适配器记为已签收。

### 本轮测试方式与设计对照（用户纠正后）

用户明确要求直接操控开发 Electron，并重点核对旧项目、Gallery 原设计及实际产物。本轮后半改用应用已有 `LEGALWORK_ELECTRON_REMOTE_DEBUG_PORT=9823`，通过 CDP 直接操作正式渲染器的 DOM、表单、文件输入、原生键盘事件和导出按钮；保持真实 Electron 桥、Node 服务、引擎会话及持久化。没有另开浏览器冒充桌面，没有调用业务写入 API 来替代界面动作。测试文件从应用文件输入导入；仅保存稿 v2 边界显式在测试目录修改合成原稿，模拟外部编辑保存。只读读取实际导出响应及磁盘文件核对结果；本机调试接口只监听回环地址。鼠标点通不再作为设计兑现的判据。

参考为 `D:/Projects/Lexorder/research/claude-artifacts-2026-11-19/gallery-native-html/` 原始 HTML、伴随说明和配置，以及旧桌面 R10 交互流与 `D:/Projects/Lexorder-Gallery-QA/README.md` 的四案产物索引。`settings_integrations` 本次另起隔离隐藏 Electron，将原时间线与核引分别按 1440×960、1920×1080 重新渲染并检查；内嵌虚构样例正常，不依赖外部请求或模型。四张参考图及当前开发截图仅存本机私有 `design-audit/`，不加入仓库或共享。当前画面与参考的输入量不同，视觉结构与操作关系可对照，不据此宣称逐像素或全部样例等价。

本段实际分工：主代理控制正式开发窗口、核对版本及逐页检查最终 Word，并整合原账本；`release_onboarding` 负责通信候选来源链和窄屏事件表；`settings_integrations` 负责原稿对照渲染、会话标题及短信日历交接；`files_billing` 负责跨格式实件核对、Word 分页、收费保存及未配置模型状态。独立只读整合审查未发现新增来源身份或版式整合缺陷。定向工作流和产物审计不等于已逐行审完全部 Gallery HTML／脚本，也不把尚未迁移的所有原稿扩成这轮已完成范围。

| 问题／设计要求 | 原始依据、当前证据与影响 | 处理状态 |
| --- | --- | --- |
| GQA-01 · 候选不等于独立事实 | 原时间线 `support/fact-chronology/notes-for-claude.txt:49–52` 要求计划／发生、多来源及日期分歧。当前 `chronology/extract.ts` 按日期命中复制整句，schema 单一 source。正式 UI 的 1 月 10 日签约与 2 月 1 日付款计划显示同一句，争议金额未结构化。原稿泳道、人物筛选、多来源比较和决定历史也未承接 | 2026-12-09 已直接移植原 Tauri 图表、筛选、事件清单和详情，未继续自写替代。正式 UI 完成 r12–r31 的材料提取、计划编辑、双方分歧合并、逐来源拆分和无日期手工记录；同句多个日期保留为一条待核候选与多份断言，计划、陈述不自动变成发生事实，原记录和决定历史保留。 |
| GQA-02 · 打开原件没有定位出处 | 旧 R10 `chronology.md:35` 要求引语定位。当前面板只传 path/name；文本源打开后为 Ln 1, Col 1，未携带第 5 段／引文范围。固定摘录及源摘要可查，但并非旧版原件归档 | 2026-12-09 已接入共用版本及位置契约。正式 UI 文本按真实段落／引句定位，变化原件拒绝替换且保留旧摘录；证据原件打开正确 PDF 第 1 页／2 页并核对摘要。核引两份 PDF 留存字节分别与原版本一致。权限、跨案、页框、DOCX 与文本位置的定向回归通过；外部 Office 宿主未冒称验收。 |
| GQA-03 · 通信整理稿产生技术时间事件 | 计划⑤要求进入时间线后回正本／对应版本。实际 batch `wechat-cb2631606cea9d519c66a671148f5e429d1e2bf5cc41dbf5b279538f3f3c0d82` 的整理稿提取新增生成时间、原文时间及解析时间，共 4 条；正文发言没有进入本案事件。来源全绑定生成稿，缺原件及记录定位 | 已修并经正式 Electron 重启复验；索引识别自身整理稿后消费逐条记录，原件及整理稿分别校验摘要；失败不回退扫描技术字段。实际两条发言加入待核，重复保留取舍；12 条总记录最终为 6 待核／1 采用／5 排除。修复不清除旧数据，旧错误行经 UI 明确排除 |
| GQA-04 · 工作台清单缺输入版本身份 | 正式工作台报告 `ae0bfe02-7828-4ee9-b9e2-0e61a1a74327` 导出 Word／Excel；实际 Word 有标题和错引，没有输入 SHA，也没有“未记录输入版本”提示。普通保存稿报告已有字节归档，二者不可混称同版历史 | 2026-12-09 原工作台已保留每报告原件和输入身份，历史 ae0bfe02… 的旧备注仍可读，仍如实显示未记录原件字节。正式 UI 新 PDF 报告 38182961…／a08796ff… 留存两个不同 SHA 的精确字节；旧报告重开没有使用已修改的本案文件。文本报告 f150ccd8… 保存并重开 V2/V3 判断，各次 Word/CSV/Excel 有独立输入、法源、修订与文件 SHA 回执。 |
| GQA-05 · 大事记方向及跨页归属 | 实际 r4 Word 横向宽高误标 portrait，首次分歧为 `drafting/apply-style.ts:452` 固定方向。修后 r11 实际五页又发现长备注跨页成为其它列空白的续行，元数据被正文两端对齐拉散 | 2026-12-09 按原 Tauri chronology-word.ts 移植横向五列、重复表头及固定引文附录、双向书签、黄色引句与页脚。正式 r31 已采用 3 事件 Word c64ecbd1… 共 5 页，草稿 13 事件 ac6b408e… 共 23 页；release_onboarding 逐页检查，主代理另查正文、跨页表头与末页，未见裁切／覆盖。CSV 13 行对应 13 个事件，多来源仍同一行；新旧七份出件摘要均符合回执。原四份旧文件未覆盖，外部 Word/WPS 仍单列。 |
| GQA-06 · 演练出件被旧弹窗关闭回调取消 | 演练 → 证据目录 → 打开 Word 后仍留原窗，Escape 回首页。旧关闭回调只校验 action ID，会在文件交接后清掉队列并返回 | 已加当前 open 状态校验，25 项／163 断言通过；正式 CDP 重演成功开 Word，显示返回证据目录／返回五步演练 |
| GQA-07 · 核引界面保留了人工边界，但原设计研究能力没有迁入 | 原稿为实际 PDF、Findings／Sources、问题类别与决定；当前为提取文字、规则结果、三种律师标记。实测能定位引注、提示错引和不存在条文，并明确论点支持待律师判断。工作台每会话当前结果与普通历史为两条存储 | 2026-12-09 已直接移植原 Tauri 核引历史、原件／核引发现／法源、详情与编辑器，以及其核引和出件规则。正式 UI 实读 PDF 页面、重开旧备注、固定库内真实留存条文并分别保存查源、引文、条号定位、主张支持与处理理由；V2 保留后 V3 向作者核实，各次决定和旧导出独立。主代理检查首版 Word 全三页；未接入兼容研究模型时明确未调用，不以查源或字面吻合代替实质支持判断。 |
| GQA-08 · 有效复核空间和双语标签 | 真实核引首屏说明和覆盖文字占据结果上方，文稿／引文对照从下半屏才开始；原导入结果在长表单下方。正式切换中英德及明暗主题，德语壳层的工具页、覆盖、导入及收费表单多处仍中文。Electron 视口模拟 1440／736／390／320：页面宽度没有明显溢出，但原 390 日期列按字符换行、320 首屏看不到任何事件 | 2026-12-09 已恢复原版紧凑页头、图表优先和双栏核引，三语控件接当前 locale，法律原文与用户备注不改写。正式 1180×821 开发窗口检验详情、来源分栏和日历弹窗边界；旧窄屏事件列与方向键证据沿用。新控件三语定向组件通过；完整原生各语言／主题全流程未在本轮重跑。 |
| GQA-09 · 证据编辑与原件核对脱节 | 当前证据目录为长条目表单；条目仅列路径，无就近打开原件按钮。未知原件状态默认 false 后输出“否”；本轮固定合成副本没有暴露未知边界。v3:468 还承诺阶段 4 后套用版式，当前 XML 固定排版、无入口 | 2026-12-09 原件就近入口与三态已实际完成；r4 新批次的第二条 isOriginal=null，Word／Excel 均显示未核实，八页映射保持一致。套用版式另存副本后原批次四份 SHA 不变。全篇检查发现的行 5 跨页／重复表头重叠已修：新目录整行保留，旧目录按真实批次 map 验证后启用同一行策略。正式旧 r4 批次重套样式生成 2a5f4028…，主代理检查全部两页，行 5 完整移到第二页，6/6 行有 cantSplit，原四文件摘要仍相同，普通文书表格策略不变。 |
| GQA-10 · 短信登记后的原项跳转 | 设计 `jurisdiction-switch-20261207.md:200、380` 要求登记后打开本案日历项。原回调丢弃 calendarItemId，客户端类型也漏字段。正式 UI 登记后只有状态，没有打开动作；首次修复后真实返回又发现 Base UI 默认焦点覆盖原候选定位 | 已修并实际往返原项：原案日历打开 d927816a-c617-8ff8-8c7e-b7ba7313e8f0，日期 2026-12-20、标题和来源正确，时间属性保留；返回展开同条历史，两条缺日期候选仍禁用。焦点改由 DialogContent.initialFocus 交给库自身打开阶段：独立真实 Electron 修前 TEXTAREA／修后 LI；主代理正式窗口也实际确认 activeElement 是同一候选 LI。没有固定延时补丁、审批门禁或外发 |
| GQA-11 · 收费不是 Gallery 账单审查的等价替代 | 旧 Outside counsel spend 原稿审核外部账单、费率／预算及减记；当前收费页登记本律所约定、应收、票款。旧合同版本／终止冲减、开票后减免闭环及缺收款账户的就近设置返回未完整承接；主体表单还硬编码中文 | 2026-12-09 已完成本律所收费约定版本／终止、应收冲减与撤销，以及缺账户的就近设置。正式 UI 同一 CNY 约定保存为 rev3，原应收仍关联 rev2；700 冲减被净收款边界拒绝，200 后净额800/净收400/未收400，实际中文账单整页通过。终止禁止后续计费，撤销冲减恢复原净额1000／未收600，EUR100独立。原付款／税票与历史保留，外部账单审查仍不是本页替代能力。 |
| GQA-12 · 既有核引会话选项为空 | 正式会话列表只有原生 id，实际响应没有 title；SDK 允许缺省，映射投影为空字符串。选择器直接显示 session.title，而侧栏已有统一的默认标题处理 | 已复用 getDisplaySessionTitle，两处显示一致；中英德真实 Select 组件回归先失败后通过。正式 Electron 重新展开看到 New session，选择后仍为原 native 会话，没有另建报告会话 |
| GQA-13 · 收费保存后跳回空白新建记录 | 计划③／⑤明确“保存后留在原页签和记录”。正式 UI 保存首笔合成按件约定 CNY 1000 后字段清空、选择器回新建，底部只提示可继续下一份；首次分歧在 saved 回调保留空 id 并增加 generation | 已修并经冻结源码后的新 Electron 实测：新建 EUR 100 后仍显示本条和金额 100.00，再次保存只把同 ID 9bb08cbd-309e-4c6d-9f1f-ef8fbeffb1ac 更新为修订 2，没有新增第三条。显式新建才清空；正常及后续读取失败的组件回归均通过 |
| GQA-14 · 未选模型却持续请求无效目的地 | 正式原生会话无模型，界面显示“目的地读取失败”。实际请求含 providerId=&modelId=&variantId=，服务端返回 400 lexorder_destinations_query。首次分歧在 destinationsQuery 和 Chip 只判断 model 对象存在，空 ID 占位也被当成已选择 | 已修并正式重载验证：标签为“尚未选择模型”，未自动请求；打开完整详情只带 workspaceId、实际返回 200、无错误提示。共用完整模型判断，空占位／缺 ID／空白均不携带模型或变体参数；服务端校验未放宽，不发推理或借其它通道冒充当前目的地 |
| GQA-15 · 事实详情关闭按钮、右侧留白及取舍闪动 | 2026-12-09 用户连续提供开发窗口截图。首次关闭按钮侵入原生标题栏；初修又把弹层贴到有 max-width 的正文边界，右侧留约 80.66 CSS px 空白。人工取舍开始时清除页顶回执，背景 scrollTop 实测 193.65 → 153.65 → 193.65，弹层本身未卸载 | 已由主代理修复并通过真实 dev Electron DOM/CDP 复验。`tauri-workbench/understudy.tsx` 按原生标题栏和实际工具 viewport 定位，右边界误差约 0.04 CSS px，来源阅读区开／关后仍贴合、关闭按钮在边界内；`chronology-panel.tsx` 保留前次回执，原版 `chronology-workbench.tsx` 固定反馈行最小高度。采用、排除、恢复待取舍、关键事件及计划按钮六次实际保存共采样 676 帧：背景和详情 scrollTop 不变，详情 DOM 保持同一节点、opacity 始终为 1；计划最终恢复待取舍和原计划性质。证据仅存本机私有目录，无媒体入库 |

| GQA-16 · 时间轴悬浮内容与交互 | 用户要求圆形和其他图表区域恢复悬浮反馈，随后明确只保留简短可点击标题及日期／时刻，去掉技术字段；追加要求突出当前圆形，其余图表略微淡出 | 已按原 Gallery tipFor/member 交互适配并按最新要求收简。浮层只有标题和来源原有日期／时刻；选择标题打开准确事件，来源与引句放在详情。真实 dev Electron 的 Tab 遍历三个标题、Shift+Tab、Escape、Enter 及指针移入后点击均通过，详情关闭返回原聚类。追加淡化复验：当前 opacity=1，其余标记0.4、上下文0.6，进入浮层保持，移开指针及焦点后恢复1；120ms反馈及减少动态效果通过。 |
| GQA-17 · 案件动态的来源与依据不可点且暴露技术字段 | 用户截图包含短信来源哈希、修订号及原 ISO 时间，要求改为可打开的简短出处 | 已使用同案真实短信／候选／日历／送达／法域定位，不解析技术文案伪造链接。展开来源与依据仅列原记录链接；日期按案件及事项原时区可读显示。正式 UI 打开原短信、已登记开庭候选及准确日历项，并逐次关闭返回原来源按钮；跨案、缺失定位与只读边界回归通过。 |
| GQA-18 · 另一份历史出件打开后仍激活旧文档 | 正式回执已读取准确文件且创建页签，但同一路由重新显示查看器后约 83ms，导航历史恢复旧页签，正文仍为前一份 3 事件版本 | 已修复历史恢复时机，显式打开文件不会被同路由旧快照覆盖，真正路由导航仍恢复原历史。StrictMode 新增三项回归通过；真实 Electron 两份 r31 Word 三轮往返共六次精确命中页签及实际 3／13 条事件正文，全部请求 200／204，无异常或错误遮罩。 |
| GQA-19 · 右侧详情没有采用后期 Goose 优化 | 早期线性日期／细节／来源堆叠，人工取舍挤到视口下；后期 panels.tsx 已有折叠层级和紧凑间距 | 已直接适配后期 Group／EventDrawer，480px 详情和首条来源展开；真实保存往返保持节点与滚动，原件往返、编辑聚焦及 1180×821 边界通过，见本页追加验收。 |
| GQA-20 · 分类颜色与后期 Goose 不同 | 当前色值确为早期 Tauri/Gallery，后期 Graphite 已改为另一套语义颜色 | 已按原 laneColor 与明暗 tokens 逐项映射，履行恢复青绿；类别未记录状态不改为猜测类别，实际元素与九类 CSS 配色核对通过。 |
| GQA-21 · 概览条缺少后期控制行为 | 原44px条带内嵌日期、灰柱和始终出现的框，只能重居中；缺拖选、手柄和双击复位 | 已直接移植原 Minimap 手势及直方图，统一 domain 并保留当前日期契约；真实拖选／平移／两侧缩放／键盘／双击通过，取消拖选不改范围，36px轨道计数7符合七条日期事件。 |
| GQA-22 · 历史暴露内部字段 | 用户截图含 r17、原始 ISO、client / owner 和两份完整 SHA | 已移除这些可见字段，历史保留可读时间和前后变化，出处为简短可点击标题；真实准确打开历史来源并返回原按钮，固定版本仍由内部定位校验。 |
| GQA-23 · 七项工具缺少一致独立工作区，切换丢失草稿 | 用户明确选择独立工作区。原四项为模态弹层，工具／动作变化卸载内容，单一 active 不能恢复组件；短信返回还早于宿主重新挂接 | 已复用原组件接入六个独立工具页及既有原生表审。固定页头、独立滚动、同案同目标实例保留、隐藏门户及过期范围保护通过 129 项／1008 断言；正式 Electron 六页及表审均实际进入，证据／短信未保存输入跨工具保留同一 DOM，PDF 原件关闭准确回焦，见本页七项工作区验收。 |

本轮明确承诺的 Gallery 工作关系是时间线、核引、上游表格审阅；逐项答复台账仍在迁移清单，旧目录其余九项也不是已运行事实。保持 `TRIAL-UX-REPAIR-20261208.md:129` 的后续范围，不把全部 32 个原稿一并扩为本轮必须开发，也不以五步演练通过替代已纳入工作页的设计验收。

### 本轮冻结源码后的检查

App **59 项／342 断言／8 文件通过**，Server **50 项／459 断言／7 文件通过**。复现命令（仓库根目录）：

```powershell
node scripts/ci/run-tests.mjs app tests/sms-assignment-interactions.test.tsx tests/case-tool-workspaces.test.tsx tests/case-tools.test.tsx tests/fee-arrangement-save.test.tsx tests/files-billing-navigation.test.tsx tests/correspondence-chronology.test.tsx tests/trial-practice.test.tsx tests/destinations-selection.test.tsx
node scripts/ci/run-tests.mjs server src/content-applicability.test.ts src/lexorder/chronology/correspondence.test.ts src/lexorder/chronology/export-history.test.ts src/lexorder/cite-check/tests-b-workbench.test.ts src/lexorder/cite-check/service-input.test.ts src/lexorder/drafting/page-orientation.test.ts src/lexorder/drafting/closing-pagination.test.ts
```

真实弹窗焦点另外由 `settings_integrations` 执行 `node apps/app/tests/sms-dialog-focus.electron.mjs`：独立隐藏 Electron、隔离用户配置、仅合成响应且外网关闭。修前实际焦点 TEXTAREA，修后目标 LI 且历史展开；主代理另在正式服务窗口完成原日历项往返复验。该脚本不替代正式界面证据。

`pnpm --filter @legalwork/app typecheck`、`pnpm --filter legalwork-server typecheck` 均通过；最后一次服务重启完成正式 Server 构建。`pnpm docs:generate`、`pnpm docs:check` 核对 131 项资源，通过；中文自定义帮助引用与源稿同步。`git diff --check` 通过。当前可写演练的上游表审已通过 UI 建立两份 PDF／一道带来源问题的草稿，未配置模型时正确报告所选模型不可用，本轮没有据此产生或签收模型答案。

正式窗口保留中文、浅色、1440×960 的时间线页，服务仍运行；本轮截图、原始导出和核对摘要只在本机私有任务目录，没有把媒体加入仓库。真实模型、外部 Word/WPS、OCR、开票服务及新机器安装升级继续沿原条目单列。


<a id="trial-batch-one"></a>

## 2026-12-08 · 第一批三条入口复验

对应[第一批实施计划 ①–④](../plan/TRIAL-UX-REPAIR-20261208.md#first-delivery)。实施在本地 `main@306bc808` 之上的工作树。Sol 6.1 Max 分别负责可用内容、项目工具和任务运行。集成人负责逐格来源、报告组装，以及以下三条路的实际点击。使用真实渲染器、独立 Node 服务、托管 OpenCode 和虚构材料。预览只用于比对入口、布局和返回关系。

| 路径 | 输入与实际观察 |
| --- | --- |
| 首页 → 整理证据目录 | 上游三张填词卡在前。选虚构合同和签收单，保存第 1 版并同时导出 Word、Excel 和 PDF。重启服务后从同案首页卡重开，显示同一批次 `20261208T045824242Z-98d7bc7c-9bee-4c27-ae30-c9efdb76dfc0`。打开 Word，正文两行分别对应合订本第 1、2 页。回工具再打开 PDF，关闭后经原工具返回 `/home?project=ws_f7901ff873db`，键盘焦点回到「整理证据目录」。 |
| 项目 → 办案工具 → 生成事实时间线 | 从两份 PDF 提取 3 条，打开 10 月 16 日事件出处，核对为签收单，关闭后回原事件并采用。走查首次发现上次导出只保存在页面内存。修后分别导出 1 条已采用和含待取舍的 3 条，刷新后逐个重开实际 Word。两份文件 SHA-256 分别为 `9422b6b60d0ac56025c25bb0bdf1f9a10cf07d8b56926e69b4162a52961b24da` 和 `35e22668a61c225fd163ec8d5b353ef4f20032cd1ef796b3c2c543da4f909e91`。退出回本项目工具目录的「生成事实时间线」卡。 |
| 项目 → 任务 → 启动工作流 → 尽职调查 | 同一任务运行两次，两份同名签收单分别记录 23 台和 27 台。桌面从第一轮打开 6 页正式报告，关闭回第一轮会话，再点「返回原任务」看到两轮历史。第二轮只要求回复，产物数为 0。下文记录原件、报告与引用的核验方法。 |

**地区与内容。** 在内地测试案创建候选后把个人默认改为德国，从该案「粘贴法院短信 → 案件期限」登记，日历保存 2026-09-28、Asia/Shanghai，回执 `9a9eec03-7982-8120-81d9-64fd73183181`。另一案法院地为德国、准据法为中国内地，助手按指定 NW 日历计算并写入该案 2026-10-12、Europe/Berlin，回执 `dffdfb36-96cc-4d4b-a9ae-8e3085194a18`。从两个案件各自的日历导出接口打开实际 ICS，两份均为 `text/calendar`，都包含本案事件及对应日期。以上日期只记录合成输入下的软件结果。六套草稿的 63 题、151 次引据和 19 个法域标签的元数据核验及专业签收边界见[逐题证据](../research/workflow-task-tools-review-handoff-20261208.md#content-question-source-check-20261208)。

**同名材料的两次尽调。** 在全新的合成项目 `ws_7b8a588843ab43a199a100d726ae930b` 中，通过原任务详情「启动工作流 → 尽职调查」使用 GPT-5.4 mini。第一次运行 `209eb1cc-7c52-4ffe-9133-594282aa68bb` 读取合同和第一次签收单，原生表审完成 2 份 × 2 题。报告展示合同约定 31 台、签收 23 台、尚有 8 台缺交付证明。第二次通过「再次运行 → 启动工作流」执行 `2936ed88-0428-4dad-95c4-11dce925cd1a`。此次只需在会话回复，模型读到更正的签收单，报告已收 27 台、余 4 台，产物数为 0。

替换任务附件并重启后，从「逐次运行与产物」分别点击两份同名 `02-Delivery-Receipt.pdf`，真实读取端点返回的文件摘要依次为 `2f191e248f49e1527b32f845b3bfea681f2a3735046651dae4bc3c076f1e2bba`（23 台）与 `cedd4900368dfad36ecc3bcd6b17720caf5088ceba40bb2fab590e1d1716ef2c`（27 台）。第一版 `NX17-Delivery.docx` 有 1,230,789 字节，SHA-256 为 `bfecbd70b52ebd2c02be06b7363c73f3336a5ad45ff85cbf2806d372136055bb`。原任务已移除这份附件，第一轮存档仍可打开。在运行会话内打开再关闭，返回同一个会话；点「返回原任务」打开原任务。从任务历史进入，预览以只读显示，「返回任务」回到该案任务详情。实测曾发现产物按钮被侧栏遮挡、同一文稿通过两种方式登记后计为两份，这两项均已定位到运行条和产物记录。

**审阅来源。** 同表四格覆盖德国/v1、内地/v2、版本已知但法域未记录、待执行。实际 ReviewGrid、详情和来源面板在只读合成运输中逐格点击，分页读取 22 页、43 条记录。首格进入原件第 1 页、相关段落第 2 页后返回引文。4 万格导出及 Word 原生范围和问题版本另有服务与文稿回归。上文两轮尽调走实际服务和实际模型。

**入口复现方式。** 用空白测试配置建案，导入两份可区分的 PDF。从首页先点「开始表格审阅」，确认提示词进入输入框且焦点仍在输入框。清空后点「整理证据目录」，保存并导出，依次开 Word、PDF，经同一工具返回。从本案「办案工具 → 生成事实时间线」打开同一来源材料，选一条采用，分别导出已采用和含待取舍版本；刷新，分两次点「打开此版 Word」。本轮两次关文件均实际测得焦点等于各自那一行的按钮，退出后焦点等于原工具卡。首页在 1440、736、390、320 像素实测页面宽度分别等于窗口宽度。上述证据 PDF 逐页读取，第 1 页为合同、第 2 页为签收单，文件摘要为 `a840ca9a85db03a09ced622ce731240b0ea5dde5edc42c0cbc7117d734712cb6`。

验证任务时，在任务详情点击「启动工作流 → 尽职调查」。完成后先从会话展开本次产物来回一次，再换同名签收单，从「再次运行」打开工作流。对照两条历史分别开报告和签收单。更改当前附件、重新载入和用只读账号查看作为独立断言。媒体留在隔离环境，仓库仅保存文字结果。

**GPT 小案的正式报告。** 首次走查发现，只配置 GPT 时已经能完成表审，但报告准备要求先有批量分类的证据索引，模型曾自行拼装数据包。修后用同一真实尽调会话、同一表审 `450e85b9-fd5c-5b67-bdcc-789ce63d6079` 第 28 版补出正式件。原生 `legalwork_review_report_prepare` 从两个冻结原件核实逐格页码与引文，生成包 `e02b5215778d7aa508fb39ee998d4f983eed07210e6b2770240389d5501b5375`，报告组装器读取本项目内容目录与冻结原件目录，保存 `reports/NX17-Verified.docx`。共 6 页，2 个发现、3 条报告引文，实际校验 3/3。Word 含两道实际问题、执行时法域及未确认项，完整 SHA-256 为 `036d7db7ebe5bb03d907ff29893bfd4f730aab89e81aa0d69487c7e03edd6189`。真实鼠标命中运行条的产物按钮，应用内打开的是当次只读 Word。第二轮仍为零产物。

**项目权限与只读存档。** 走查时曾发现，在另一个已登记项目使用原任务 ID，单个文件返回 404，运行列表却给出了原案历史。修后在重启的 Node 服务上用同一请求复测，两者均返回 404。全局任务使用单独的运行列表入口，按已授权项目筛选；另有账号切换、角色撤回、同任务重关联和私有工作区的回归。在 Windows Electron 的原任务详情内，实际打开两轮同名签收单并校验所得字节。正式报告在只读编辑器中展示 6 页，回到原会话后点「返回原任务」，在同案任务详情看到逐次产物。

**Windows 桌面复验。** 在独立用户配置中启动仓库的 Electron 43.8.8、原生桌面桥和本轮编译的内嵌服务。桌面配置使用虚构项目、已有材料和运行记录的隔离数据库副本。打开首页原有「开始表格审阅」，焦点进入已填入提示词的输入框。桌面使用 `/#/` 路由，首次复验发现证据 Word 在空白工作区缺返回栏，时间线退出误回全局首页。修复入口记录、焦点恢复和空白工作区的返回栏后重载应用，逐项复验：

1. 从首页的同案卡先开原批次 Word，返回工具，再开其 PDF。关闭工具后地址为 `/#/home?project=ws_f7901ff873db`，焦点在原证据卡。
2. 真正点项目侧栏「办案工具」，进入「生成事实时间线」。依次打开同一修订的两份 Word，关闭时焦点分别等于对应回执行的按钮。点「返回原位置」后地址为 `/#/workspace/ws_f7901ff873db/tools`，焦点回该案时间线卡。
3. 从任务历史打开两轮同名签收单，分别读到 23 和 27 台。进入第一次运行，点击正式 Word，六页只读文稿显示两份材料间的差额。另在桌面测试配置中清空运行来路缓存，仅凭服务端历史重开。首次点击「返回原任务」，详情曾一闪而过，随后只剩列表。修后等任务页稳定 2.4 秒，两轮历史仍在；从详情再打开第一轮的报告，读取字节的 SHA-256 与上文一致。返回并再等 1.7 秒，原任务详情仍可操作。

Windows 开发桌面、应用内文稿查看器和实际使用 API 的助手属于本次验证范围。安装包升级和外部 Microsoft Word／WPS 宿主单列在计划⑦。

**内容库与选择器。** 首次复验时，新用户已经看到四项，当前随包尽调仍显示英文，适用法域显示未标注。实际读取的新原件与已登记旧版正文摘要不同。补登记经核对的随包版本后，从原生任务详情的「再次运行 → 启动工作流」展开列表，实际看到「尽职调查、整理工时建议、整理知识库、设置账单模板」。选尽调后说明为中文，显示「适用法域：通用」。自建同名或自行改写的内容保留作者声明。时间线与核引的固定工作页从项目工具进入；另用隔离测试分别选装其助手流程，验证安装、选择、冻结输入与原生执行器派发。

**集中回归。** 客户端 10 个测试文件共 57 项、625 个断言通过，包含桌面与浏览器路由、冷启动和已有运行、双回执、选装范围及旧案刷新取消。服务端 14 个测试文件共 180 项、3,097 个断言通过，包含 Windows 上启动完整服务的任务附件与审阅 HTTP 测试。报告生成及证据检查脚本分别通过 19 和 7 项。前后端类型检查、服务端生产构建、桌面依赖镜像检查及 131 个捆绑资源的生成与校验均通过。各子包计数与上述测试存在重叠。

## 2026-12-07 · 本机修复基线

核对起点为 `main@350eca217afef56e83397216c64ed0afcede7992`。

## 总结论

本轮处理 7 组已确认的非 Rust 实现或启动问题；集中回归 **158 项 Bun 定向测试、31 项 Node 桌面运行时测试通过**，三端类型检查及服务端开发构建通过。开发版实际打开并创建了虚构案件。**完整业务验收尚待用户，不能据此把整个大计划标为 100% 完成。**

初次只读验收被依赖及准备模式阻断后，用户授权先修问题、启动开发版供本人测试，并要求改动提交 main；Rust 暂缓。没有分支/worktree、全量测试、应用打包或 Rust 构建，未使用真实案件或连接真实邮箱/OA/企业平台。Codex 主代理负责集成、权限接线、动态与桌面操作；GPT 子代理完成期限、证据、法规与 Markdown 模块，主代理复核后集中回归。

## 修复核对表

| 问题 | 修复及证据 | 状态 |
| --- | --- | --- |
| 开发版启动 | pnpm 11.4.0 冻结安装的 xlsx integrity 错误仍按原规则保留锁文件；本机以 corepack pnpm@11.3.0 --pm-on-fail=warn install --frozen-lockfile 恢复锁定依赖。Bun 1.4.4 通过 recipe 的归档和编译器摘要核验；既有生产 OpenCode 通过原完整准备检查。electron-dev.mjs 接受显式 --engine-mode production，仍校验产物，窗口及数据继续使用开发模式。 | 实际启动 |
| 期限 | 劳动仲裁答辩从次日起累计十个工作日，计补班，缺任一扫描年份的日历时提示人工核算，不写伪精确候选。补民事二审答辩、三年普通时效、二十年最长保护期间，规则共 59 条。旧登记不自动改写。见原 VERIFY-DL 及 deadlines/service.ts、cn-periods.ts。 | 60 项定向测试通过 |
| 合订隔页与后台 | 隔页默认关；启用后计入连续页码，separatorPage 单独保存，Word/Excel 范围和书签指向正文。POST evidence/export 建立有界 worker 任务，GET 同路径及 /:jobId 读进度；助手和面板消费同一状态。线程内处理，原子发布，历史输出保留。 | 12 项定向测试及编译后 Node 冒烟通过 |
| AI 输出标识 | AI 起草证据名称/证明目的以 generatedByAi 记录；Word 目录在摘要前标识并回读。机械目录、源证据及合订 PDF 不新增标识；XLSX 沿计划明确延后。lexorder_markdown_draft → document-markdown → drafting/markdown.ts 接通备忘录，保留 YAML、换行和稳定编号；改输入/手改文件不覆盖；标识失败仍交付并提示。 | Word 字节检查及 Markdown 5 项测试通过 |
| 法规内容 | 增补 13 部司法解释、21 个版本、500 条；当前 75 版本、8,305 条。包含公司法解释一至五/时间效力、民法典缺编解释、劳动争议解释二及历史版；原条号、部分废止、施行区间和 draft 保留。详见 ../review/STATUTES-ADDED.md。 | 38 项定向测试、75 版可读性及新增版本末条/日期边界核查通过 |
| 法域变更动态 | 从原 legal-context.history 只读投影近 30 天变更，进入案件动态/今日；读取失败只给该来源提示，保留其他动态。通知增加法域变更标签，匿名聚合策略保留，避免 undefined。 | 通知及假连接测试共 24 项通过 |
| Windows 选择目录 | 实际点击 Add folder 复现隔离 home/Desktop 缺失。runtime.ensureDevModePaths 在 Windows 上创建该隔离子目录，不回落真实用户目录。当前进程按同一规则补建后，原生选择器成功选择合成材料并建案。 | 31 项 Node 测试及原生操作通过 |

## 大计划逐阶段核对

计划首页“未开始”为旧编写快照。下表区分实现和本轮尚未执行的业务验收，不将代码入口视为运行通过。

| 阶段 | 当前实现/本轮证据 | 尚待 |
| --- | --- | --- |
| 0A | 独立配置、隔离 profile、Lexorder - Dev 窗口实际启动 | 旧四目录不变等完整安装/重启矩阵 |
| 0B | 订阅/遥测默认关闭，发行配置及准备链已有 | 自家更新发布与安装版更新；本轮不发布 |
| 1 | 法域/案件/查引接点已有；虚构案件创建后保留原合成记录 | 助手查引和完整持久化走查 |
| 1B | 八家预设、镜像和离线导入已有代码 | 部分预设元数据、模型对话/下载实测 |
| 2 | 工作日和缺失规则已补，2025—2027 日历及候选通路保留 | UI 登记/改期/法域复核；原法律适用疑点见 VERIFY-DL |
| 3 | 隔页、后台、共用映射和 AI Word 标识已接，7 页合成输出已核 | 面板排序、编辑、生成和下载操作 |
| 4 | 61 对模板、两套版式、DOCX/Markdown 标识已接 | Word/WPS/PDF 逐模板实际渲染 |
| 5 | 审阅包、来源及核引已接，法规补至 75 版本 | 实际审阅、工作屏点选、包导入和原文适用性 |
| 6 | 短信、送达、台账、今日入口已有，补法域动态/通知 | 短信改期和台账导入导出的 UI 流程 |
| 7A | 去向、国内转写和保管库接点存在 | 普通话转写与重启密钥；未连真实服务 |
| 7B | 脱敏、40 页样张及对比脚本存在 | OCR 仍 not-run，扫描 PDF 脱敏和准确率表 |
| 8 | 收费、发票、对账和财务台账有入口 | 合成账单/收款和导出的 UI 核对 |
| 9A | 邮件、微信、群摘要和 WPS 打开接点存在 | 真实服务不连；飞书/钉钉任意 ICS URL 直订仍未核实 |
| 9B | 企业应用、OA 通用适配、WPS 静态宿主已接 | 指定 OA/平台联调与 WPS 宿主操作 |
| 10 | 核引工作屏及 TS 宿主存在 | 按用户指令暂缓 Rust 样机和 TS/Rust 对照 |
| 11 | 中文手册、多法域、仲裁、同步和品牌入口已接 | 第二机同步、获准后的全量测试、安装版复验；本轮不打包 |

## 实际走查与测试场景

1. Vite 启动于 http://127.0.0.1:5184；先构建 Actaport/邮件 MCP、准备原有 Node/OpenCode 及 Electron 原生依赖，以 LEGALWORK_ELECTRON_SKIP_SHARED_PREPARE=1、LEGALWORK_WORD_ADDIN=0、--engine-mode production 启动。生产 OpenCode 是基础运行时，与暂缓的律迹 Rust 插件不同。
2. 真实桌面窗口标题为 Lexorder - Dev。通过普通 Add folder 和 Create 按钮建立“澄川设备买卖纠纷（合成验收）”；材料目录 D:\Projects\Lexorder-demo-cases\LW-ACCEPT-LOCAL-20261207\澄川设备买卖纠纷（合成验收），全部案件、法院、案号和人物为虚构。
3. 编译后的 Node worker 实际生成 7 页 PDF：正文范围 2–3、5、7，隔页 1、4、6；核对实际页数、映射、Word AI 属性和 Markdown 文件头/摘要/重复请求。普通建案保留上述记录；从登记后的工作区重新读取，确认案件事实、三条清单和 7 页映射仍在。
4. 首案创建后 OpenCode 会话接口返回 200。首案前研究工作区预取会话短暂返回 opencode_unavailable，是当前引导时序，不把该时刻当成引擎已就绪。
5. 最后停在首次引导第 6 步“Decide what needs your approval.”。权限/沙箱选项由用户自行确认；模型供应商尚未配置。后续完整业务走查与截图由用户测试推进。本次不提交含真实系统目录列表的原生对话框截图。

## 检查结果

| 命令/范围 | 实际结果 |
| --- | --- |
| bun test：deadlines 目录，以及 cite-check/statutes 两文件、engine/binding.tests-b、notify/digest、evidence/export-budget、drafting/markdown、wiki/agent-access 定向文件 | 集中一次运行，158 pass / 0 fail，784 assertions，10 files |
| 在 apps/desktop 运行 node --test electron/runtime.test.mjs | 31 pass / 0 fail；合成 profile，不启动 Rust |
| pnpm --filter @legalwork/app typecheck | exit 0 |
| pnpm --filter legalwork-server build | exit 0，包含服务端语义检查及当前原生插件/共享 schema 构建 |
| pnpm --filter @legalwork/desktop typecheck:electron | exit 0 |
| node apps/desktop/scripts/check-server-deps.mjs | 通过 |
| pnpm docs:generate / pnpm docs:check | 通过，128 files |
| 编译后 Node worker/Markdown/注册案件记录检查 | 通过；材料与状态目录分开后，原合成记录仍可读 |
| git diff --check | 通过 |

## 用户接手

完成当前权限页的个人选择后，进入左侧虚构案件的 Home。先测试证据目录的“每份证据前插入隔页”、保存/后台生成/进度/下载，再看期限、文书和核引。三份合成 PDF、Word/Excel/PDF 输出与合成 Markdown 备忘已备好。中文界面可在 Settings 中选择。Word/WPS 排版、OCR 评测、真实服务配置和第二机同步仍各自验收，Rust 暂缓。

## ABC 本机实施追加验收（2026-12-07）

本条追加记录 A→B→C，不改写上文旧轮次的已验和待验结论。A1/A2/A3 分别为 `e3e5819d`、`5d7fd73f`、`15878fc0`；B 为 `0b3395f5`。按本机共享执行单实施，规划方原评审正文与开工已有修改按块保留。D 留下一轮，未推送、打包或改 Rust。

主代理以 `node scripts/lexorder/accept-practice.mjs --out <新的绝对临时目录> --serve` 执行隔离验收；先运行 `pnpm --filter legalwork-server build`。测试进程的默认路径全部限制在该新目录，fetch 只允许 loopback。合成引擎只提供会话归属，不执行模型。实际 HTTP 建案保留德国个人偏好，再由编译后的 Node worker 输出八页合订本及同批 Word/Excel 目录，实际保存起诉稿、以原路径及完整哈希核引、补送达日期并复核后登记，五项状态都读到对应真实结果。

首轮证据：导出 ID `20261207T194338457Z-4ea17b83-25e2-4cc4-a531-6fd595478e6e`，PDF 971214 字节，SHA256 `fe3c76e208f442d12acff446d8cec7fda30009268e211018a163911039e247ce`。PDF 子代理使用随运行时 Poppler 150 dpi 逐页视检 8/8 页，连续页码 1–8，目录页段 1–2/3–5/6/7/8、五个书签及正文顺序一致，没有可见重叠、缺字或裁剪。同批目录由主代理用实际 `ArtifactDocxEditor` 打开，一页完整；源判决和回证各一页也已渲染视检。所有图片只在本机私有临时目录，未纳入仓库或共享媒体。

| 冒烟项 | 现象与证据 | 处理状态 |
| --- | --- | --- |
| C-DOCX-01 | 实际要素式起诉稿在原生编辑器中为两页，长签名段在页底显示不完整，日期独占第二页。原签名/日期段缺 `keepLines` / `keepNext`；原生分页已有对应支持。 | 已修复两套文书版式：签名段防拆、相邻签名/日期连续，链在普通段落、空段、表格或单元格边界终止。字体字号/行距/完整措辞未变。正式构建后在全新隔离案件再跑五步，原生编辑器逐页复核 2/2 页：完整签名和日期同在第二页，无截断或日期孤页；旧产物保留。15 项真实模板/边界与相关文书回归（70 断言）通过。 |

第二轮由主代理用真实卡片/原 EvidencePanel 操作：把第五项现场示意移至第二，保存、Escape 回原卡焦点，再重开、导出、打开 Word、返回原工具、打开 PDF、再次返回及 Escape。实际批次 `20261207T200205029Z-776984fb-6b6c-4fa7-b643-be38349e72e4` 的目录页段为 1–2/3/4–6/7/8，原生编辑器一页完整。子代理重新渲染并视检这个新 PDF 的 8/8 页，书签目标 1/3/4/7/8，未见缺字、重叠或裁剪；PDF 为 971219 字节，SHA256 `51856607f895f95690cbc4bb604a98fdcc1e3cbe2956608b77edbbc54a24b3c2`。脚本和子代理分别读取第 2 修订与实际文件，核对五份源文件和上次 Word/PDF/Excel、原草稿 SHA256 全部保留，五项状态仍有对应真实结果。普通核引原面板也从实际练习结果重开了指定历史报告，显示对应案件、会话、原路径和完整输入哈希。此开发组件组合使用真实服务端与原生文件组件，独立于已安装桌面包；开发构建有既存 `stream` 浏览器外置提示，未发生该流程业务错误。

| 命令/范围 | 最终结果 |
| --- | --- |
| `node scripts/ci/run-tests.mjs server src/lexorder/trial-practice.test.ts src/lexorder/trial-case.test.ts src/lexorder/cite-check` | 113 pass / 581 assertions，10 files |
| `node scripts/ci/run-tests.mjs server src/lexorder/drafting/closing-pagination.test.ts src/lexorder/drafting/amount-output-budget.test.ts src/lexorder/drafting/markdown.test.ts` | 15 pass / 70 assertions，3 files；服务端两组共 128 pass / 651 assertions |
| `node scripts/ci/run-tests.mjs app tests/cite-check-input.test.tsx tests/word-cite-check-snapshot.test.ts tests/wps-document-adapter.tests-b.test.ts tests/trial-practice.test.tsx tests/lexorder-onboarding.test.tsx tests/lexorder-onboarding-links.test.ts tests/app-link.test.ts tests/onboarding-transitions.test.tsx tests/onboarding-permissions-policy.test.ts` | 65 pass / 393 assertions，9 files |
| `node scripts/ci/run-tests.mjs app tests/case-tools.test.tsx tests/task-reference.test.ts tests/task-draft-cache.test.ts tests/task-format.test.ts tests/calendar-format.test.ts` | 工具子代理执行，47 pass / 160 assertions，5 files；App 两组共 112 pass / 553 assertions |
| `pnpm --filter @legalwork/app typecheck`、`pnpm --filter legalwork-server typecheck`、`pnpm --filter @legalwork/app typecheck:wps-addin` | exit 0；版式修复后正式服务端 build 内的 tsc 也通过 |
| `pnpm --filter legalwork-server build`、`node apps/desktop/scripts/check-server-deps.mjs` | exit 0；编译后的 Node 路径实际出件成功 |
| `pnpm docs:generate`、`pnpm docs:check`、`git diff --check` | 131 files / exit 0；按最终源文档集中生成、校验 |

提交前按索引再做 App 语义检查，使用索引中的九个保留源码覆盖工作区差异，诊断 0；确认本轮提交自身仍可编译。共享手册中短信和工具新入口由 C 接管重写，邻接的既有“今日”撤除等修改仍留未暂存；评审文档只暂存本机实施状态块。

不把 API fixture 的短用时换算成安装版十分钟验收。验收进程与渲染图仅保存在本机私有临时目录；仓库只保存可复现脚本、合成原件及文本记录。

真实模型/OCR、Word/WPS 宿主排版和连接、外部账号与投递、实包干净机器首启及升级仍未执行；原系统权限页仍由用户明确选择。原生任务与多次会话的恢复按独立合成组件证据验收，未声称实际模型工作流已运行。

## 中文试用截图反馈追加（2026-12-08）

本轮在原 main 工作区实施，保留他人既有差异；该批源码大部分尚未提交，首页合并另已提交 `306bc808`，无推送、打包和真实外发。catalogs/content/preferences 三位子代理分别实施分类/审阅/模板图标，主代理整合官方 MCP、WPS 设置、说明及集中回归。

| 试用问题 | 处理与可复核证据 | 状态 |
| --- | --- | --- |
| 工作流、审阅提示词、Skills 的法域分类 | 用户进一步澄清：按正文实际法律依赖区分通用/中国大陆/其他具体法域，拒绝新增业务分组与中文专属区；后续明确分类不得隐藏。此前“业务分组已修”的验收不再作为完成依据。 | 已撤除新增分组与诊断统计，全部法域选项保留，空项显示0；选择与空状态组件回归2测15断言通过。源码复核确认6工作流通用、13内置问题集/96问题通用、6套带大陆法引用原件共63列为内地专用；修正证据整理误分及DE/GB-EW/US-FED期限漏项。 |
| 中文审阅原件与执行条目混淆 | 六份只读原件保留草稿，原库中显式添加后选个人副本；HTTP/Agent 保留版本、编辑/删除和旧引用，拒绝直接运行未安装原件。 | 已修；集中 Server 与 DOM 回归通过。 |
| 法律库只有浏览器登录 | 五个官方 MCP 预设复用原 Token/OAuth 链；所指四库的网站登录在集成、首次上手和聊天选择中撤下，法律资料跳转 MCP 并保留返回范围。 | 已修；合成浏览器实际提交令牌后收到失败仍保留弹窗。记录只含端点、身份、oauth/凭据是否存在，无密钥值；真实账号检索未验。 |
| 项目模板英文与法域混用 | 中文系统名称/字段及创建 API/Agent 已通；语言往返、删除、自定义和明确默认保留。通用模板不伪造法域适用声明。 | 已修；真实隔离 HTTP/Agent 场景及组件回归通过。 |
| L 图标与“界面控制”名称 | 显示为“本应用操作”，本应用归研究与效率；原蓝花恢复到侧栏、内置能力、HTML favicon 与 Office manifest，保留自定义 logo 和 Lexorder 名称。钉钉等使用官方原资源。 | 已修；源资源与 HTML/manifest/sidebar 定向检查通过。 |
| SystemOne 用途不明 | 三语名称与说明区分结构化判定、聊天模型、服务区域和连接状态，手册提供具体使用例。 | 已修；未改模型配置、默认或真实订阅。 |
| 审查执行缺法域依据 | 普通native会话有本案提醒；隔离表格式审阅worker被提醒链主动排除。原LLM/JEV输入只有问题/页段，结果和导出也无本案法域。关键词/合同所选法不能代替本案适用法，文稿需说明实际审查范围。 | 执行、逐结果保存与导出已接每run只读快照；旧无记录不回填当前值，不改固定system、不默认内地、不自动重算。默认Word正文已追加原生范围，helper 18/18与合成正文结构通过，排版未验。综合复核新发现标准results查询和格子详情未投影该格法域，仍未修，不能记整条完全验收。普通提醒的未知基准日、原文缺项与通用“法院”名称已修。 |
| WPS 没有设置入口 | Office / WPS 设置中独立显示 WPS；只把完整本地资源称为已部署，服务运行状态独立；安装、当前文档继续显示需在 WPS 内核验。 | 已修；native 缺文件/直引资源、bridge失败重试与非桌面边界通过；1366/390 px 实际弹窗已视检，无横溢。实机 WPS 未验。 |
| 开发版实际启动模块解析 | 正式 server build 后，Electron bootstrap 读取 types 源 TS 的 `content-applicability.ts`，其中相对 `.js` 导入没有对应文件，报 `ERR_MODULE_NOT_FOUND`；Bun 与 tsc 检查未暴露这个 Node 路径。 | 已修：按既有 schema 约定增加 server 本地 Bun 打包入口，三个 runtime 消费者改走本地模块。真实 Node 加载完整 dist/index.js，通过零联网/零监听/临时配置零写入检查。原 launcher 完整重建后 Electron 已进入中文主页，工作流/设置入口存在，无启动错误。 |

集中命令结果：

- `node scripts/ci/run-tests.mjs app tests/legal-research-mcp.test.tsx tests/connector-browser.test.tsx tests/research-databases.test.tsx tests/resource-catalog-scope.test.tsx tests/composer-integration-selection.test.ts tests/library-applicability.test.tsx tests/review-library-applicability.test.tsx tests/project-template-localization.test.tsx tests/mcp-connector-url.test.ts tests/mcp-connect-state.test.ts`：91 pass / 560 assertions / 10 files。
- `node scripts/ci/run-tests.mjs server src/content-applicability.test.ts src/lexorder/content-catalog.test.ts src/lexorder/review-packs.test.ts src/opencode-plugins/legalwork-review-tools.test.ts src/reviews/library.test.ts src/project-templates.e2e.test.ts`：52 pass / 6918 assertions / 6 files。
- App 与 Server typecheck、Desktop typecheck:electron：exit 0；bridge 覆盖120 renderer methods；WPS status 与 office manager native 12/12 pass。
- `pnpm --filter legalwork-server build`、`node --test apps/server/scripts/content-applicability-node.test.mjs`、`node apps/desktop/scripts/check-server-deps.mjs`：exit 0；新增 Node 1/1 smoke 已纳入 `test:dev-node`。桌面实际启动用原 `electron-dev.mjs --engine-mode production`，5184 Vite 与新 Electron 主进程存活；使用原开发数据目录，无重置。
- catalogs 原工作流与编辑器扩展组：59 pass / 189 assertions；preferences 旧模板与图标定向组已通过，未重复整套。
- `pnpm docs:generate` / `pnpm docs:check`：131 files，exit 0；`git diff --check`：exit 0。

扩测发生的旧失败单独保留：global-skills 的 Windows rename EPERM / CRLF 迁移断言，旧 Word 组合的 navigator fixture、Windows SQLite rm EBUSY、旧品牌文字断言与 OpenSSL 环境。未将这些组合记为通过，也未为本轮扩改无关生产逻辑。新项目模板与审阅库用独立进程释放 SQLite 后清理，真实新增场景已通过。

图片与浏览器记录仅在本机私有临时目录，未纳入仓库或共享媒体。真实 MCP 凭据/配额/全文查询、WPS 安装和文档宿主、真实模型执行、安装包和干净机器仍留条件验收；合成分类与连接失败证据不替代这些结果。

截至本轮交接，全部法域及空项的最新 App 定向回归为8测74断言，原件声明与普通提醒为7测123断言；正常开发版已重启，最新真实 Node smoke 1/1。任务／工作流／Skills／提示词／工具集的综合定位审查尚未完成，待审选型、实质缺口与复核边界见[未结事项审查交接](../research/workflow-task-tools-review-handoff-20261208.md)。工具集删除尚未实施。

<a id="jurisdiction-provider"></a>

## 2026-12-08 · 法域 Provider 实施与复核

用户授权多轮审查后实施。主代理负责 Provider、资源清单与 API、Agent、任务和审阅快照、打包和整体验证；`dropdown_families` 负责文书原件读取、桌面与 WPS 选择版本；`scope_skill_resources` 负责核引；`dd_lang` 独立审查并修正时区及期限接点。基线为 `main@306bc808` 加已有未提交工作树，按文件与差异块接着修改。没有把整棵工作树的差异作为此次实施成果。

| 发现与处理 | 实际证据及状态 |
| --- | --- |
| 德国案件目录为 0 份，实际文书入口列出 61 份内地模板 | 新 Provider 按程序／实体／参考用途解析。目录、桌面、Agent 与 WPS 按同一案件选择模板和样式。编译后原生 Node 服务复现为德国目录 0、项目选择器 0。 |
| 源文件变化与历史重开 | 实际 DOCX、模板元数据、样式各有内容版本。保持 registry 不动替换这三类原件，旧请求分别在写入前返回 409；没有额外文稿。刷新可出新副本，原完成回执优先核对已有文件。原生 Node 成功生成实际 DOCX，再把案件切到德国，相同请求仍重开原结果，文件 SHA-256 相同。 |
| 德国核引依赖内地原文目录 | 两入口按同一 Provider 读取。仅有 manifest 与外区引注文件的安装目录，仍可识别德国格式；没有声称查到外国法条全文。跨境案读取独立的德国／法国文件，仅在错误来源文件出现的日本规则保持未覆盖，共享文件读取一次，重复声明被拒绝。 |
| Agent 路径和权限 | 查法条、核法条与来源走当前工作区；新路由已纳入会话授权。旧全局三条路径对 Agent 已撤权。已有 Agent 测试验证本案可用、跨案及错误 method 被拒绝。只读服务器允许原文查询，继续拒绝文书写入。 |
| 期限、时区和引擎 | 档案决定选中的期限技能、日历缺省时区和引擎 ID，原计算器校验继续生效。替换注册表停用内地／德国规则时，原回执可读，新计算或登记会复核；手动事项采用档案时区，明确写出的时区沿用原值。 |
| 工作流与技能 | 新运行保存案件法域及目录版本，与原工作流模板附件一起冻结，历史证据按当次运行重开。隔离安装仅登记德国技能目录，无内地目录，验证新工作流可发现、可明确安装。个人改稿、删除、并发安装保护仍通过原回归。 |
| 发行目录 | 基础 Electron 打包配置纳入版本化资源，律迹发行继承同一份资源并保留自己的样例白名单。交付检查加入 manifest 和引用路径存在性及越界检查。资源装在包内时，缺失 registry 会明确报错，避免读取开发源目录。 |

### 最终验证

- 服务端集中运行 Provider、路由、目录、文书、核引、期限、时区、引擎绑定、Agent 权限、任务、审阅、原件安装及个人偏好，共 26 个文件 **338 pass / 0 fail**、1634 断言。随后新增德国独立技能目录用例，该文件重验 **8 pass / 0 fail**，其中新增 1 项，其他被测实现未变。
- 客户端按项目 runner 运行 `tests/case-tools.test.tsx tests/resource-catalog-scope.test.tsx tests/wps-document-scope.test.tsx tests/task-return-routing.test.tsx`，**16 pass / 0 fail**、121 断言，包含作用域查询、同案文件版本、原任务返回和实际 WPS 面板保存后重开。
- `pnpm --dir apps/server run build`、App TypeScript、WPS TypeScript、`pnpm docs:generate`、`pnpm docs:check`、`node apps/desktop/scripts/check-server-deps.mjs` 均通过。编译后完整 Node 入口导入测试 **1 pass / 0 fail**，确认导入时零网络、零监听及零用户数据写入。
- 本次改动文件的 `git diff --check` 通过。全工作树检查另有既存 `chronology-panel.tsx` 和 `cite-check-panel.tsx` 的文件尾空行，未计入本次修复。
- 扩展 WPS 连接测试中，`wps-server-connection.tests-b.test.ts` 的两项已有 TESTSB-WPS-01 JSON 正文超时仍失败；此次主路径及版本传递用例通过。本地收尾已在同一 TESTSB-WPS-01 条目修复并复验，见本页上方本轮记录。

构建初次因新增测试缺少两项 ServerConfig 字段中断，补齐后完整构建通过。中断时的未完成 dist 导致一次 Node 导入失败，重新构建后导入和原生业务检查均通过。以上仅作为这次验证的经过，最终状态见上文。

本轮验收覆盖合成案件的 API、原生 Node、实际 DOCX 文件及组件／宿主适配器。完整新安装包、原生 WPS 运行、Rust 进程执行和真实外部检索未在本轮签收。当前外国地区的真实资源覆盖沿用目录声明，未补造外区法规或当地语言尽调模板。Provider 与三个入口的方案依据见[架构审查](../research/workflow-task-tools-review-handoff-20261208.md#10-法域-provider-的架构定位)。
