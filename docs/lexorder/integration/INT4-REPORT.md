# LW-INT4 验收、集成与测试报告

- 任务：`dispatch/batch6/full-INT4.md`；仓库 `zaenzhang/Lexorder-lw`，分支 `main`。
- 开始基线：`067cb3a2d5f4da5dfc681642df6887c3bf46e370`；日期：2026-12-06（Europe/Budapest）。
- 延续 INT3 已完成的 INT2 复核、P8、P9AM、P9AN、P11ARB、P11MJ。每个包/事项完成后追加记录并单独提交 main；不新建分支、worktree 或 PR。
- 本轮获准执行 app/server/desktop 类型检查与相关测试。下表的“待统一检查”不是通过证明；实际命令、结果及运行边界在收尾记录。

## 逐项进度

| 包/事项 | 已接入与结果 | 未接入/原因 | 类型检查 | 测试 |
| --- | --- | --- | --- | --- |
| 接续基线与审查清单 | 已读取任务、AGENTS、INT3 报告及 B3/B4；通过 GitHub 插件取得完整 main 快照，5701 个文件逐一核对 Git blob。确认 B3 引擎/OA 叶修复已到主线，剩余共享接线及 B4-01/B4-02 继续实施。 | 后续包按任务顺序逐项登记。 | 待统一检查。 | 待相关检查。 |

| P10W | 已接入四条工作屏路由、同案同会话访问、读/标记两工具、旧核引入口、长请求、类型出口/schema 叶 bundle、每语 119 个词条与帮助/屏幕登记；保留 TS 结果来源。 | 无共享接线遗漏；真实 Word/Excel 外观留宿主验收。 | 待三端统一检查；静态三语键/占位符及 diff 检查通过。 | docs:generate / docs:check 通过（126 files）；行为回归待相关检查。 |

| P10S | 已核对 62 组合成样本及手工比较脚本；本包无需产品路由/工具/构建接线，保持独立手工比较入口。 | 无；不将样本比较脚本加进自动测试链，不调整预期掩盖差异。 | 无新增接线文件。 | 本包按交接保持人工比较；本轮相关回归用例另列。 |

| P10B | 引擎类型出口、两处连接投影、六路由/三工具、状态面板及插件去重、180 秒等待、三语/帮助登记已接入；同时接通 FIXB3E 所需共用登记/撤销/关闭生命周期。 | 无共享接线遗漏；真实引擎/Goose 与跨平台进程树验收未执行。 | 待三端统一检查；13 个 TS/TSX 语法诊断为 0。 | docs:generate / docs:check 通过（126 files）；运行时/MCP 相关测试在收尾执行。 |

| P9BW（LW-INT5） | 已接入 Word→WPS 构建顺序、独立开发/类型检查命令、WPS 根静态服务与帮助/屏幕登记；同步现第 20 章及帮助副本。 | 无共享接线遗漏；真实 WPS 安装、字体和下载仍待宿主验收。 | 三端类型检查按 INT5 单留给下轮。 | `bun test apps/server/src/office-connection.test.ts apps/server/src/word-addin-shell.test.ts apps/server/src/word-addin-wps.test.ts apps/app/tests/wps-addin-host.test.ts`：17 pass / 0 fail；`pnpm docs:generate`、`pnpm docs:check` 通过（126 files）。 |

| P9BO（LW-INT5） | 已接入类型/schema及映射打包、唯一 OA adapter、10 路由、原分钟回调、案件刷新、数据去向、设置入口、三语标题/描述及第21章帮助；B3-05 四类长操作保留取消信号且不再受10秒默认限制。 | 无共享接线遗漏；真实律所 OA 厂商接口留目标环境联调。 | 三端类型检查按 INT5 单留给下轮。 | `bun test apps/server/src/lexorder/oa/integration.test.ts apps/app/tests/lexorder-oa-client.test.ts`：16 pass / 0 fail；`pnpm --filter legalwork-server build:lexorder-oa` 通过，schema及两份映射核对一致；docs:generate/check 通过（126 files）。 |

| P9BI（LW-INT6） | 已接入类型出口、七路由、设置/案件首页、客户端 timeoutMs 公开签名、三语各19词条、自建应用数据去向和帮助/两面板登记；保留既有长请求例外与取消信号。 | 无共享接线遗漏；真实三平台租户接口未联调，路由测试的同步批次及平台 HTTP 使用模拟；凭证保管库、设置、群快照与材料入卷用实际实现。 | 三端类型检查按 INT5 单留给下轮；8个改动 TS/TSX 语法诊断0，三语键/占位符一致。 | `bun test apps/server/src/lexorder/notify/apps/integration.test.ts apps/app/tests/lexorder-im-apps-client.test.ts`：16 pass / 0 fail，116 assertions；`pnpm docs:generate`、`pnpm docs:check` 通过（126 files）。 |

| 日历草稿接口 + B4-01（LW-INT6） | 恢复日历草稿 GET/POST，保留权限、案件/会话范围、文件锁、双版本冲突及中国时区导入；两条邮件解析链统一将日历 MIME 标 converted，派生升 v3，旧 v2 只读提示与 history legacy 已补，重提取保留旧件和人工编辑；更新两篇手册及登记。 | 无该项代码遗漏；未连接真实邮箱/平台。测试隔离外围计算/后台同步和证据登记，实际执行日历 SQLite、草稿文件、固定 PostalMime 4.0.5、EML 导入/重提取。 | 三端类型检查按 INT5 单留给下轮；7个改动/新增 TS 语法诊断0。 | `bun test apps/server/src/calendar/draft-routes.test.ts packages/lexorder-mail-mcp/tests/parse-source.test.ts apps/server/tests/lexorder-mail-import.test.ts`：15 pass / 0 fail（7+8），86 assertions；`pnpm docs:generate`、`pnpm docs:check` 通过（126 files）。 |

| P9BI（LW-INT5 接续复核，2026-12-07） | 接续时确认 `e6394824660f7f0876c32fb8c033fe42c14ab048` 已在 main，逐项核对类型出口、七路由、设置/案件入口、超时/取消、三语、数据去向和帮助登记，无遗漏；相关产品文件及测试与远端 blob 一致，沿用既有接线提交。 | 真实三平台租户接口未联调；模拟与真实实现边界沿用上方 P9BI 记录。 | 依 INT5 范围仍由下一轮执行三端类型检查。 | 本轮重跑 `bun test apps/server/src/lexorder/notify/apps/integration.test.ts apps/app/tests/lexorder-im-apps-client.test.ts`：16 pass / 0 fail，116 assertions；`pnpm docs:check` 通过（126 files）。 |

| 日历草稿接口 + B4-01（LW-INT5 接续复核，2026-12-07） | 接续时确认 `46c32cae4be190baa9ace855d2048ce98db1cc87` 已在 main，核对草稿 GET/POST、权限/案件/会话范围、文件锁和双版本冲突；两条邮件解析链统一日历 MIME converted、v3 派生及 v2 只读提示，重提取保留旧件和人工编辑，提交内 11 个文件与远端 blob 一致。 | 未连接真实邮箱/平台；测试隔离外围计算/后台同步和证据登记，实际执行 SQLite、草稿文件、PostalMime 4.0.5 与 EML 导入/重提取。 | 依 INT5 范围仍由下一轮执行三端类型检查。 | 本轮重跑 `bun test apps/server/src/calendar/draft-routes.test.ts packages/lexorder-mail-mcp/tests/parse-source.test.ts apps/server/tests/lexorder-mail-import.test.ts`：15 pass / 0 fail，86 assertions；复用本轮内容未变的 `pnpm docs:check` 通过结果（126 files）。 |

| CONTENTB（LW-INT4 接续，2026-12-07） | 接入八条增量期限，主表优先、损坏降级和重复诊断；更新程序文书技能、帮助主题及中文正副本。原48条与增量8条合为56条，沿用现有模板扫描与资源打包。 | 无共享接线遗漏；既有VERIFY-DL九条疑点保留，DOCX排版留宿主验收。 | 待本轮三端统一检查。 | `bun test apps/server/src/lexorder/deadlines/contentb.test.ts`：7 pass / 0 fail，43 assertions；实际资源、规则schema、期限计算与回执内容执行，回执存储为合成实现；docs:generate/check通过（126 files）。 |

| STATUTES（LW-INT4 接续，2026-12-07） | 核引按原款号消费部分废止映射，校验完整/唯一/不冲突，历史匹配保留当前汇编的废止说明；通用查询保留 draft、汇编及映射元数据，更新过期数据说明和帮助。 | 无共享接线遗漏；保留法规库 draft，未把历史文字匹配作为现行适用结论。 | 待本轮三端最终检查。 | `bun test apps/server/src/lexorder/cite-check/statutes.test.ts`：17 pass / 0 fail，65 assertions；实际随包劳动解释与合成历史/异常映射目录，含通用lookup；docs:generate/check通过（126 files）。 |

| FIXB2（LW-INT7，2026-12-07） | 核对邮件 MCP 工作区依赖、完整 importer 与 PostalMime 4.0.5 锁条目、MCP 先构建及服务端 runtime 内联均已接入；邮件历史/重提取复用唯一注册，通知保险库迁移和 Office 独立实例保护由既有入口消费。补齐现第17章邮件日期状态、附件字节/解析说明及重提取说明，同步帮助副本并保留 INT6 日历转换标记；第04/13/15章对应 FIXB2 文案已接，无重复注册。 | 无该包共享接线遗漏；真实邮箱、加密迁移、Windows/WPS 与安装包未运行验收。 | 本项仅文档补齐及登记；按 INT7 任务单，三端类型检查交下一轮，未声称通过。 | 按用户要求不跑测试；仅静态核对依赖/入口及文档正副本。 |

| FIXB3E（LW-INT7，2026-12-07） | 复核既有 P10B 接入 `165de923`：正常 host 配置选择 lexorder_host，建案仅用 creationTarget；真实插件环境读取可选 target/Goose 完整组。共用 unregisterWorkspace 首步 await revokeCase，registerLocalProject 完成配置发布后 await registerCase，stop 在停止后台回调后 await closeAll；P10B 说明、接线登记及第16章/engine-connection 正副本已同步，沿用既有接线。 | 无该包共享接线遗漏；保留旧仓 Rust `685602e9` 配合修复，未运行引擎、Goose、Windows Job 或双案生命周期实机验收。 | 本项仅追加复核记录，未改产品代码；三端类型检查按 INT7 任务单交下一轮。 | 按用户要求不跑测试；静态核对调用顺序、宿主/执行配置合同及正副本一致性。 |

| FIXB3O（LW-INT7，2026-12-07） | 复核 `34b75f2` 已接 OA push/pull/bind/resolve 四类 timeoutMs:0，保留 AbortSignal、其他长请求及 mutation 不自动重试；现有 OA 路由消费保险库迁移/ID 点段校验，企业应用原 UI/路由消费 failed 日程恢复与 remoteMissing 停止旧 ID 更新。补齐第21/22章凭据、单次超时、取消后核对、三平台日程恢复及正副本，更新 P9BO 接入说明/登记和当前入口。 | 无该包共享接线遗漏；未连接真实 OA、飞书、钉钉、企业微信，取消不等同撤回远端写入。 | 本项仅文档补齐及登记，未改产品代码；三端类型检查按 INT7 任务单交下一轮。 | 按用户要求不跑测试；静态核对取消/恢复调用链及两组正副本。 |

| B4-02（LW-INT7，2026-12-07） | FAQ 改为完整多法域保存已接通，说明保存成功后刷新核对及并发冲突保留/重新加载草稿；将已更新的第01/19章正本同步到滞后的帮助副本，FAQ 同步副本。三组正文与当前界面覆盖表一致，保留 P11MJ 已接律所默认、项目详情同步条件和只读案件卡，未把旧审查建议中的待接状态带回。 | 本项仅同步仓库内正本/随包副本；已安装技能副本更新策略及完整站点导航/帮助转接仍属 DOCS2 后续范围，未宣称用户已有副本自动更新。 | 纯文档及登记，无产品代码修改；三端类型检查按 INT7 任务单交下一轮，PC 命令见下方。 | 按用户要求不跑测试；静态核对完整保存路由、锁内并发校验、实际按钮及三组文档一致性。 |

## 验证与边界

- 使用合成测试材料；不上传真实案件材料，不调用真实邮箱、OA、企业群或模型执行。
- 普通 git clone 缺少非交互凭证；源码及提交通过 GitHub 插件操作。每次提交核对最新 main 与目标路径，保留并行提交。
- 报告持续追加；完成状态以最后一条记录和收尾结论为准。
- LW-INT7（2026-12-07）范围限定为 FIXB2、FIXB3E、FIXB3O、B4-02，逐项提交推送；不运行测试、构建或帮助生成器。当前环境仅按需读取相关文件，未安装仓库依赖，不取全仓快照。三端类型检查依任务单由后续执行者在完整 PC checkout 执行：`pnpm --filter @legalwork/app typecheck`、`pnpm --filter legalwork-server exec tsc -p tsconfig.json --noEmit`、`pnpm --dir apps/server exec tsc -p ../desktop/tsconfig.electron.json --noEmit`；最后一条需已有 browser 类型产物，不能将缺少生成资源误报为通过。帮助生成/校验亦待完整 checkout 按原流程执行 `pnpm docs:generate`、`pnpm docs:check`。


## LW-INT7 收尾（2026-12-07）

FIXB2、FIXB3E、FIXB3O、B4-02 四项均已逐项复核、补齐并各自提交 main，报告随每项提交追加。前三项既有产品接线已在 main，本轮只补齐缺失手册、帮助副本和接线/验收记录，没有重复注册或新增产品逻辑。静态核对无本轮新增路由、工具、依赖或 i18n 键；不运行测试、构建、帮助生成器，不把历史测试结果当成本轮结果。

后续按 `dispatch/batch6/full-INT7.md` 继续 DOCS2、UIREVIEW2、batch7 各 INTEGRATION 及三端类型检查；真实引擎/Windows 进程树、邮箱、OA 和企业租户运行验收保持上表边界。

## LW-INT8 逐项进度（2026-12-07）

| 包/事项 | 已接入与结果 | 未接入/原因 | 类型检查 | 测试 |
| --- | --- | --- | --- | --- |
| B5-01（LW-INT8） | 分离保存配置和原生执行投影，恢复已安装引擎连接器的配置详情；宿主配置优先保存值，显示管理标识，原生生成/热添加/恢复继续去重。更新三语、接线说明和第16章正副本。 | 真实引擎安装与配置表单未运行验收；B5-02 留下一项。 | 仅按需读取文件，环境没有完整 checkout/依赖；未运行类型检查。PC 命令沿上方三端命令，三端统一检查按 INT8 单交下轮。 | 按用户要求不跑测试、构建或帮助生成器；静态核对配置/执行两条调用链、类型和三语键。 |
| B5-02（LW-INT8） | 状态改为不排业务队列的只读快照，核对配置、绑定、连接身份及撤销/关闭代次；业务计数提供忙态和读取时间。刷新失败保留标时快照，忙态/重建仍能关闭，读取失败且旧快照为关闭或没有快照时有独立关闭入口；开关请求等待回收180秒。同步三语、接线、手册正副本。 | 未运行受控长调用或真实引擎/Windows 回收验收；关闭不承诺撤回已发生的写入。 | 未运行类型检查，完整环境/三端检查依任务单交下轮；精确 PC 命令沿上方记录。 | 按用户要求不跑测试、构建或帮助生成器；静态复核长调用与状态独立、身份/代次检查和关闭先中断后回收顺序。 |
| DOCS2（LW-INT8） | VitePress顶部/侧栏读取现有navigation.json（8组、58个侧栏项，62次链接均有目标）；通用帮助保留网站登录优先并转接中文lexorder-help。复核目录自动发现、加载读取及两端资源收录；68组正副本中补齐第15章滞后段落，其余一致。更新接线与登记。 | 未构建/发布站点、未运行真实技能加载；已有安装stamp和用户自定义技能保持原策略，仓库更新不代表既有安装副本已更新。DOCS3增量留下一轮。 | 当前无完整checkout/依赖，未运行类型检查；三端按INT8单交后续。 | 按用户要求不跑测试/构建/帮助生成器；静态核对导航目标、正副本blob、登录优先级、技能name/path合同。后续完整PC可执行 `pnpm docs:generate`、`pnpm docs:check`、`pnpm --dir docs-site build`，本轮未执行。 |
| UIREVIEW2（LW-INT8） | 静态复核§1–7依赖/锁/七项类型出口、设置与案件页、收费导航、核引/引擎和WPS脚本均已接；§9中文通信错误已接且保留发送不确定详情。按当前源码补齐§8六章帮助及同名副本，修正交接单过期锁版本与engine去重片段，登记完成。 | §10按原单保留后续建议；未运行真实Windows/WPS、邮箱、平台和屏幕验收，没有新增业务流程或重复挂载。 | 本项仅文档补齐及复核，未执行类型检查；三端统一检查依INT8单交下一轮，PC命令见下方。 | 按用户要求不跑测试、构建或帮助生成器；六段说明均有当前源码依据，正副本同步。 |

## LW-INT8 收尾（2026-12-07）

B5-01、B5-02、DOCS2、UIREVIEW2 四项已按顺序完成，每项单独提交推送 main，并随提交追加本表。B5-01 恢复宿主引擎连接器的配置入口；B5-02 使用不排业务队列的标时状态快照并保留关闭入口；DOCS2 接入站点导航和中文帮助转接；UIREVIEW2 沿用已完整接好的代码入口、补齐六章帮助及过期交接说明。每次写入均基于最新 main 核对目标路径，保留并行提交；未建分支/PR，未取全仓快照。

本轮没有运行测试、构建、站点发布、帮助生成器或类型检查，也没有将历史运行结果作为本轮结果。当前环境仅有按需读取的文件片段和变更缓存，没有完整 checkout 或依赖。按任务单三端类型检查交下一轮在完整 PC checkout 执行：

- `pnpm --filter @legalwork/app typecheck`
- `pnpm --filter legalwork-server exec tsc -p tsconfig.json --noEmit`
- `pnpm --dir apps/server exec tsc -p ../desktop/tsconfig.electron.json --noEmit`（需已有 browser 类型产物）

后续从 `INTEGRATION-DOCS3`、`INTEGRATION-BRAND`、`INTEGRATION-UIREVIEW-3` 与三端类型检查接续；UIREVIEW2 §10 的原后续建议保留对应任务边界。本轮范围到此完成。

## LW-INT9 逐项进度（2026-12-07）

| 包/事项 | 已接入与结果 | 未接入/原因 | 类型检查 | 测试 |
| --- | --- | --- | --- | --- |
| FIXSEC01（LW-INT9） | 沿用已接证据/文书预算，补齐共用金额schema及直接转换的原始128字符限制、格式化前绝对分值小于10^130限制；两条计算接口沿用中文400。同步第03/04/05章与帮助副本及登记。 | 取消、超时与隔离执行按交接仍留后续；未宣称整个计算/导出进程具备内存硬限额或完成压力验收。 | 仅按需读取相关文件，未安装完整依赖，未运行类型检查；完整PC三端命令沿上方记录。 | 按用户要求不跑测试；未运行构建/帮助生成器。静态复核边界位置、两条调用链、错误映射及三组文档一致性。 |
| FIXUI3A（LW-INT9） | 设置页接入OA/群机器人修正版，案件页接入收费/企业应用修正版并透传原文件打开回调；覆盖BIL-01–03、OA-01–02、IM-01–03、AN-01。同步第14/15/21/22章与帮助副本，原企业应用设置入口保留。 | 未运行浏览器/键盘交互或真实收费、OA及平台验收；草稿/回执状态按组件既有生命周期范围说明。 | 未运行类型检查；静态核对四组导出、props、叶依赖和原案件文件合同，完整PC命令沿上方。 | 按用户要求不跑测试、构建/帮助生成器；不把静态核对写成运行通过。 |
| FIXUI3B（LW-INT9） | 六处接线覆盖AM-01–05、CW-01、WPS-01/02、ARB-01/02、MJ-01/02；旧邮箱/法域局部组件已移除，保留原保存队列、身份隔离及文件/连接合同。同步第16–20章与帮助副本。 | SH-01按任务顺序留UIREVIEW-3；未运行键盘/辅助技术、真实邮箱或WPS验收，内存恢复不宣称重启持久化。 | 未运行类型检查；按需静态核对新增导出/props、hook位置、实际滚动层、失效imports与原业务逻辑。完整PC命令沿上方。 | 按用户要求不跑测试、构建/帮助生成器；未连接真实平台或发送邮件。 |
| UIREVIEW-3（LW-INT9） | IM-02沿用FIXUI3A的原文件回调；SH-01共享Switch两层补既有fast/standard token，Root收窄过渡属性。静态覆盖22项（FIXUI3A 9项、FIXUI3B 12项、SH-01 1项），未重复挂载/增设接口。 | 未运行普通/减弱动态、明暗主题、键盘或辅助技术实机验收；原全局减弱动态规则保留。 | 未运行类型检查；静态核对共享token、Root/Thumb合同及前两项覆盖。完整PC命令沿上方。 | 按用户要求不跑测试、构建/帮助生成器；不将源码接入当成UI运行验收。 |
| DOCS3（LW-INT9） | 接入24/25总索引、阅读顺序、互链和导航；沿用INT8配置读取，9组60个侧栏项/64次导航链接有目标。两份帮助主题及两个企业屏幕映射同步；11组正文/副本一致。纠正企业应用/机构期间待接描述，保留draft、日历和平台边界。 | 未发布站点或更新用户已安装帮助包；screens.json按现有脚本映射手动同步，未执行生成器。真实平台和备份恢复未验收。 | 无产品TypeScript变更，未运行类型检查；完整PC命令见下方。 | 按用户要求不跑测试；静态核对导航/同目录链接、两份主题路由、映射一致性、实际按钮及保存/下载调用链；未运行构建/帮助生成器。 |

## LW-INT9 收尾（2026-12-07）

本轮仅完成任务单五项，按顺序逐项提交推送main并随提交追加本表：FIXSEC01（`ea71b2eb`）、FIXUI3A（`c9cf3906`）、FIXUI3B（`4a57c21b`）、UIREVIEW-3（`894489a5`）、DOCS3（本节所在提交）。每次写入均基于最新main核对目标路径，并保留期间的并行提交；未建分支/PR/worktree，未取全仓快照。BRAND共享项不在本轮范围。

源码接线覆盖UI-REVIEW-3的22项（FIXUI3A 9项、FIXUI3B 12项、SH-01 1项），静态核对不能替代运行验收。按用户要求，本轮没有运行测试，也未运行构建、类型检查、帮助生成器或实际应用。当前环境只按需读取相关文件，未安装完整checkout依赖；后续在完整PC工作副本执行以下命令，不能将缺依赖或未生成资源误报为通过：

- `pnpm --filter @legalwork/app typecheck`
- `pnpm --filter legalwork-server exec tsc -p tsconfig.json --noEmit`
- `pnpm --dir apps/server exec tsc -p ../desktop/tsconfig.electron.json --noEmit`（需已有browser类型产物）
- `pnpm docs:generate`、`pnpm docs:check`、`pnpm --dir docs-site build`

真实邮箱/OA/企业平台、WPS/Windows宿主、键盘/辅助技术及动效验收继续保留各交接单的范围说明。本轮未发送邮件或消息、未使用真实案件材料，未把关闭页面或前端等待结束写成远端回滚。

## LW-INT10 逐项集成（2026-12-07）

任务基线 `5ddf4a04a5713bb122b1de02fef741e9324492b2`；只做 full-INT10 指定的共享品牌、B6-02、B6-03、B6-04及三端类型检查。每项独立提交推送main并在本表追加；不建分支/PR/worktree，不取全仓快照，不运行测试。

| 包/事项 | 已接入与结果 | 未接入/原因 | 类型检查 | 测试 |
| --- | --- | --- | --- | --- |
| 共享品牌替换（LW-INT10） | INTEGRATION-BRAND-SHARED全部接点：D01发布页直接消费发行配置、D02安装描述/四项权限、D03原生APP_NAME提示、D04原诊断名派生已兼容；中英德各356个静态key覆盖及settings五类接点；本地支持/真实第三方身份和模型目录来源；13对中文正副本逐字一致；H13从本仓库bundle并由三个桌面打包入口携带，正式版随包Node绝对命令，开发源码与discovery环境保留；帮助生成链同时消费静态覆盖，registration已登记。 | 共享源码接线已完成；未执行实际应用、打包、发行、证书操作或帮助生成，不能写成安装产物已验收。真实服务、OAuth注册名、历史目录、内部协议及自定义branding均保留。 | 按任务顺序留第5项统一尝试并记录；此提交只做静态导出/调用/配置/文案/占位符和正副本核对。 | 按用户要求不跑测试；未发送工单/邮件或上传真实案件材料。 |
| B6-02（LW-INT10） | 复用desktop已有yaml解析完整manifest；同版path与全部files[].url必须指向本次所选安装器，核对SHA-512和可选size，两种形式并存时path也必须列于files。拒绝缺失/异产品/目录或远程URL/blockmap引用、坏YAML和缺版本；合法异版仍排除。校验在SHA256SUMS/发行JSON等输出前完成，资产单次读取缓存摘要。 | 未执行真实安装器准备、更新下载或发行；无manifest的既有纯安装器准备路径保留，Windows包装命令未改。 | 留第5项统一尝试；本项JavaScript修改已静态核对。 | 按用户要求不跑测试；不发布或上传发行产物。 |
| B6-03（LW-INT10） | 第14/25章正文及随包同名副本逐字一致。明确区分收费约定/应收计算/既有流水分配的专用“重新载入（替换当前草稿）”与新建开票/票据操作/收退款的顶部“刷新账务”；后者保留输入、处理读取错误、核对最新记录和分配对象后按原按钮继续。网络结果未知/已写入后刷新失败另行核对，不承诺盲目重复登记。 | 只修帮助，不增加按钮、确认步骤或业务写入行为；未执行实际收费或并发冲突操作。 | 文档修改无新增类型；留第5项。 | 按用户要求不跑测试；静态对照现有表单、版本读取与刷新调用链，两对正副本一致。 |
| B6-04（LW-INT10） | 全局及单案日历先筛选有日期、有效且可能在范围内的任务，再按需读取各案法域并缓存成功/失败；tasks关闭或无相关任务不预读法域。失败仅省略该案需要默认时区的任务，正常案件/Inbox/已保存显式时区条目保留，HTTP及Assistant结果携带局部unavailable，日历沿已有提示显示。ICS/订阅无实际任务不查法域；真正需要但失败时明确422/calendar_task_timezone_unavailable，不导出伪完整副本。中英文帮助及中文副本同步。 | 不扩展其他存储/权限错误处理；未执行实际日历、订阅或损坏文件场景。显式时区、全天/绝对时间、UID及德国期限规则未改。 | 留第5项统一尝试；已静态复核服务→路由→客户端→已有局部错误提示和Assistant调用链。 | 按用户要求不跑测试；未使用真实案件或修改用户法域文件。 |
| 三端类型检查（LW-INT10） | app、server、desktop的既有typecheck入口各尝试一次（加--fail-if-no-match防止空匹配假通过），三条命令均exit 1：No projects found。命令、环境原因和PC精确复核步骤见下。 | 当前执行目录只有本轮按需读取/编辑材料，没有挂载完整pnpm工作副本；遵守不取全仓快照约束，没有为了检查获取全仓。tsc、帮助生成器和browser类型产物生成均未启动，不构成三端通过证据。 | 三端均“环境阻塞，未能启动”，不是源码类型检查通过，也不能据此判源码有类型错误。 | 按用户要求不跑测试；未运行构建/产品/外部平台或发行。 |

## LW-INT10 类型检查与收尾（2026-12-07）

前四项各自独立推送：共享品牌 `bd89d4236beb546761497058bb30da182df50aaf`；B6-02 `59bc8b3d791ecf9311813eceee9b16c91873ee62`；B6-03 `b3d54734dec9b7a815dbfae53c864df30f7b7e99`；B6-04 `e50af1aac65eec9508a0210dedfd5740c8609c37`。本节及上方第五行作为第五项单独提交。每次更新使用最新main的预期SHA，未强推或覆盖并行改动。

### 实际尝试

当前工具环境：Node `v24.22.3`，pnpm `11.25.0`。GitHub插件可按路径读写仓库，但执行目录未挂载 `Lexorder-lw` 的pnpm工作副本，没有根 `package.json`、`pnpm-workspace.yaml` 或项目依赖安装。以下命令在当前执行目录各执行一次，均在项目选择阶段停止；没有安装失败或网络故障的实测证据，因此不把原因写成依赖下载失败。

| 端 | 实际命令 | 退出码及输出 | 判定 |
| --- | --- | --- | --- |
| app | `pnpm --filter @legalwork/app --fail-if-no-match run typecheck` | `1`；`No projects found in "/workspace/scratch/04422e699b88"` | 未启动tsc，环境阻塞。 |
| server | `pnpm --filter legalwork-server --fail-if-no-match run typecheck` | `1`；同上 | 未启动帮助生成检查或tsc，环境阻塞。 |
| desktop | `pnpm --filter @legalwork/desktop --fail-if-no-match run typecheck:electron` | `1`；同上 | 未启动browser类型产物生成或tsc，环境阻塞。 |

### 完整PC工作副本的精确命令

在已同步到本轮main的仓库根目录执行，使用仓库 `packageManager` 所指定的pnpm及现有Bun环境。这里只列必要依赖/帮助资源准备与三端类型检查，不包含测试命令：

```sh
pnpm install --frozen-lockfile
pnpm docs:generate
pnpm docs:check
pnpm --filter @legalwork/app --fail-if-no-match run typecheck
pnpm --filter legalwork-server --fail-if-no-match run typecheck
pnpm --filter @legalwork/desktop --fail-if-no-match run typecheck:electron
```

server现有typecheck脚本先检查帮助生成资源，再执行 `tsc -p tsconfig.json --noEmit`；desktop现有typecheck:electron先生成browser类型产物，再从server工作区执行 `tsc -p ../desktop/tsconfig.electron.json --noEmit`。这些前置步骤不能被省略后把缺资源当成类型通过。本轮没有执行帮助生成器，`screens.json`的路由/屏幕映射未变，生成的翻译/核心技能产物仍待完整环境生成。

本轮对源代码、显式翻译键/占位符、资产引用/摘要校验位置、局部日历错误调用链，以及全部16对改动中文正文/随包副本做了静态核对。没有运行测试、打包、发行、证书操作、真实案件/UI/平台验收或消息发送；源码接线完成不等于已安装产品的运行验收。统一全量测试继续等待Zhang授权，本轮不启动。

## LW-INT11 PC 类型错误修复（2026-12-07）

任务基线 `edcce910b269c9c1e7f6c1b29c875469d34b7cad`；仅按 full-INT11 修复列出的类型问题及 Windows 类型检查调用。逐项提交推送 main，不建分支、不取全仓快照、不运行测试；缺包引起的 TS2307 不通过改源码、锁文件、依赖声明或编译选项规避。当前没有完整 pnpm 工作副本及 TypeScript 编译器，以下静态核对不等于 PC 三端类型检查通过。

| 包/事项 | 已接入与结果 | 未接入/原因 | 类型检查 | 测试 |
| --- | --- | --- | --- | --- |
| 邮件账号类型（LW-INT11，第1项） | 在 mail/accounts.ts 复用运行时模块已有 MailAccountSummary，为 list() 明确 Promise<MailAccountSummary[]> 返回合同，由数据源约束 destinations.ts 的 account 与 IMAP/SMTP 投影；保持既有 schema 校验与列表逻辑，无新增断言或 any。任务单的 mail/destinations.ts 实际为 lexorder/destinations.ts。 | 不处理 ai、zod、@lexorder/mail-mcp 等缺包 TS2307，也未改包安装/锁文件。 | 静态核对 package exports、schema 类型、accountSummary 返回及消费字段；未运行完整类型检查，PC 依赖恢复后复核。 | 按用户要求不运行测试。 |
| 模型来源返回类型（LW-INT11，第2项） | readModelSource 在原 schema.parse 后显式返回 mode/mirror/directory 三个必填字段，默认来源分支提前返回；保留原校验、镜像 URL 规范化与默认设置，无断言/any/新增回退值。任务单的 desktop/src 路径实际为 server/src/lexorder/model-mirrors.ts。 | 不放宽 ModelSourceSettings、Zod schema 或 Electron 编译选项，不处理缺包 TS2307。 | 静态核对必填公共类型、schema 转换及 Electron 配置；未运行完整类型检查，PC 依赖恢复后复核。 | 按用户要求不运行测试。 |
| 测试文件严格类型（LW-INT11，第3项） | 仅改5份测试：两份期限测试用 Reflect.deleteProperty 清理临时 resourcesPath；status-config 的无效环境样本显式采用 Readonly<Record<string,string>>[]；notify 的3处 fetch mock 保留原 preconnect；OA 的 setTimeout mock 以原函数 Proxy 保留调用签名及自有属性。场景、断言和被测生产代码保持不变。 | binding.tests-b.test.ts 已按 EngineConnection 调用合同独立静态复核两次，未确认需改的真实类型错误，保持原样；不为缺包派生报错做推测修改。 | 5份测试及前两项共7份改动 TS 文件只做语法解析，0错误、0模块执行；静态核对原接口/补丁，未运行语义类型检查，不将语法解析写成三端通过。 | 按用户要求不运行测试，也未调用测试 runner。 |
| Windows Electron 类型检查入口（LW-INT11，第4项） | apps/desktop/package.json 的 typecheck:electron 保留 pnpm run build:browser，随后由 node ../server/node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit 调用 server 已声明的 TypeScript，避开 tsc Windows shim/PATH 查找；项目路径按保留的 desktop 工作目录指向同一 tsconfig。 | 没有新增依赖、改锁文件或关闭检查；仍要求 PC 正常安装 server 的 TypeScript 及其他依赖，缺包 TS2307 不在本轮处理。 | package.json 解析通过且确认只有该脚本变化；静态核对依赖声明、工作目录和配置路径，未在 Windows 或完整工作副本执行。PC 复核：pnpm --filter @legalwork/desktop --fail-if-no-match run typecheck:electron。 | 按用户要求不运行测试。 |
