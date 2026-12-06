# LW-UPSTREAM-SCAN · 上游同步只读分析

## 1. 执行结论

**截至本报告的核查时刻，上游 `eigenweltlabs/legalwork:dev` 仍为 `6169cb9949920ed8fbe9d441b90af26270720027`，与 `zaenzhang/Lexorder-lw:upstream` 完全相同。新增提交 0、上游变动文件 0、现在合并的实际冲突文件 0；当前同步不需要改代码。** 任务单“基线之后又有新提交”的描述，与本次实际读取不一致；本报告据 GitHub 返回结果作结论，没有把基线之前的提交充作待合更新。

fork 分析最终固定在 **main `e88792f9c9172299d571f2263c4a0dd558aaf8cb`**。已吸收扫描期间到达的 P11ARB 接线，并复核随后11个并行提交：这些只改变fork新增业务、资源与文档，190项既有上游文件的blob均未再变化。相对 upstream，main 有 **189 个既有文件修改、1 个删除、1,055 个新增文件**。完整 190 项目的、登记映射与保留要点已写入 [UPSTREAM-DIFF.md](../UPSTREAM-DIFF.md)。这些是本地长期维护范围，并不等于现在的合并冲突。

本任务交付恰为两份新增文档：`docs/lexorder/UPSTREAM-DIFF.md` 与本文件。代码、既有文档、upstream 分支不在写入范围内；未创建分支或 PR，未执行实际 merge。

## 2. 证据、时间和方法

### 2.1 固定分析输入

| 对象 | 精确版本／结果 | 可复核来源 |
| --- | --- | --- |
| 任务单 | `full-UPSTREAM.md` | [任务正文](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/docs/lexorder/dispatch/batch5/full-UPSTREAM.md) |
| 最初读取的 main | `af234b4f8eeabb2445509af0aae8d2388a71856d` | [初始提交](https://github.com/zaenzhang/Lexorder-lw/commit/af234b4f8eeabb2445509af0aae8d2388a71856d) |
| 中途增量 main | `0ebb4345226245b8ebee5d75cb7a138371e03cd3` | [P11ARB 接线](https://github.com/zaenzhang/Lexorder-lw/compare/af234b4f8eeabb2445509af0aae8d2388a71856d...0ebb4345226245b8ebee5d75cb7a138371e03cd3) |
| 最终分析的 main（M） | `e88792f9c9172299d571f2263c4a0dd558aaf8cb` | [随后11个并行提交](https://github.com/zaenzhang/Lexorder-lw/compare/0ebb4345226245b8ebee5d75cb7a138371e03cd3...e88792f9c9172299d571f2263c4a0dd558aaf8cb)：法规资源扩充、OA/日历同步及引擎修复，未再改变既有上游文件 |
| private upstream（B） | `6169cb9949920ed8fbe9d441b90af26270720027` | [upstream ref](https://api.github.com/repos/zaenzhang/Lexorder-lw/git/ref/heads/upstream) |
| public dev（U） | `6169cb9949920ed8fbe9d441b90af26270720027` | [dev ref](https://api.github.com/repos/eigenweltlabs/legalwork/git/ref/heads/dev) |
| B → U | `identical`；ahead/behind/total 均为 0；提交和文件数组均为空 | [官方比较](https://api.github.com/repos/eigenweltlabs/legalwork/compare/6169cb9949920ed8fbe9d441b90af26270720027...dev) |
| B → M | B 是 main 的祖先；最终分析快照比 B 多 91 个 fork 提交，behind 0 | [fork 比较](https://api.github.com/repos/zaenzhang/Lexorder-lw/compare/6169cb9949920ed8fbe9d441b90af26270720027...e88792f9c9172299d571f2263c4a0dd558aaf8cb) |
| 基线／main tree | `aada3cc0667958b3e5e1d452dcba59c59e3a70a4`／`318a17030d248fdcd1fdeab1081b3402d4cc97ac`；两次均 `truncated=false` | [基线完整树](https://api.github.com/repos/zaenzhang/Lexorder-lw/git/trees/aada3cc0667958b3e5e1d452dcba59c59e3a70a4?recursive=1)；[main 完整树](https://api.github.com/repos/zaenzhang/Lexorder-lw/git/trees/318a17030d248fdcd1fdeab1081b3402d4cc97ac?recursive=1) |

首次独立交叉核验：**2026-12-06 20:23:17（Europe/Budapest；19:23:17 UTC）**。上游 ref、最新提交列表与 compare 三种读取相互一致。提交前的再次核验记录见第 9 节；所有源码判断固定到 M，移动分支 URL 仅用于核验分支当前指向。

### 2.2 读取与完整性

使用已授权的 GitHub 插件读取私有仓库和上游公开仓库。普通 git clone 因没有 Git HTTP 凭据失败后，采用插件获取完整 Git tree 和任务相关正文的本地快照，并用相对路径分析；没有要求用户补凭据，也没有把下载的部分快照冒称为完整 git clone。

先读 `AGENTS.md`、任务单、[registration-points.md](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/docs/lexorder/registration-points.md)、[P2](../integration/INTEGRATION-P2.md)、[P4](../integration/INTEGRATION-P4.md)、[P5](../integration/INTEGRATION-P5.md)、[P5C](../integration/INTEGRATION-P5C.md)、[P6](../integration/INTEGRATION-P6.md) 及 [INT3 进度](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/docs/lexorder/integration/INT3-REPORT.md)。随后按完整树筛出全部既有改动，并读取两版正文逐项对照，另核对新增的 routes/tools/overlay 与实际复用的法域、案件、期限、金额和日期模块。

完整目录树包含 4,638／5,692 个 blob；差异为 1,245 个路径。GitHub compare 仅返回 300 个文件，不能作为完整清单，部分返回统计为 0 也不说明该文件无文本变化。实际 190 项台账来自树 SHA/mode 对比；379 份两端正文均通过 Git blob SHA 校验。没有运行测试、构建、安装或实际合并；两份 Markdown 没有新增需要 typecheck 的源码。

本分析不宣称把 1,055 个新增业务／资源文件都作了独立功能审计，也不替代运行时或桌面验收；任务要求的“已改上游文件”则已全量覆盖。

## 3. 基线以后的上游提交：按模块归类

官方 compare 的提交集合为空，因此各模块新增均为零，不能生成虚构的待合 commit 列表。

| 任务点名模块 | B 之后的提交／文件增量 | 本次可先合内容 |
| --- | --- | --- |
| routes | 0／0 | 无 |
| opencode-plugins | 0／0 | 无 |
| project-home 与案件导航 | 0／0 | 无 |
| 设置页 | 0／0 | 无 |
| i18n | 0／0 | 无 |
| Electron `main.mjs` | 0／0 | 无 |
| electron-builder 与打包 | 0／0 | 无 |
| back-office | 0／0 | 无 |
| calendar | 0／0 | 无 |
| reviews | 0／0 | 无 |
| OCR | 0／0 | 无 |
| audio／recorder | 0／0 | 无 |
| agent-sandbox | 0／0 | 无 |
| org-policy | 0／0 | 无 |
| 其它模块、依赖、文档、CI | 0／0 | 无 |

为排除“只看见某个模块”造成的误读，另核对 [dev 最近五个提交](https://api.github.com/repos/eigenweltlabs/legalwork/commits?sha=dev&per_page=5)：列表起点就是基线 6169cb99。以下是**基线及更早历史**，不进入同步队列：

| 提交 | 模块／作用 | 与此次范围的关系 |
| --- | --- | --- |
| [6169cb99](https://github.com/eigenweltlabs/legalwork/commit/6169cb9949920ed8fbe9d441b90af26270720027) | CI：DCO 触发事件调整 | 基线自身 |
| [8b6ee701](https://github.com/eigenweltlabs/legalwork/commit/8b6ee701a28470503e8d26c9e903aa2a44812deb) | agent-sandbox：非沙箱命令与 Web Search 权限解耦 | 基线父提交，已经包含 |
| [7993e13a](https://github.com/eigenweltlabs/legalwork/commit/7993e13ae7671014afd4f8a376f5fb066be99b84) | data-service：首次发行及包名整理 | 早于基线，已经包含 |
| [538e1641](https://github.com/eigenweltlabs/legalwork/commit/538e1641a1e41164fef3731eea87411c2f4631e8) | 设置导航：助手入口与返回首页 | 早于基线，已经包含 |
| [685a4c94](https://github.com/eigenweltlabs/legalwork/commit/685a4c94cad0a620040b4c814decd5c6935fc26e) | 聊天：失败重试入口及光标反馈 | 早于基线，已经包含 |

## 4. 当前合并预演与未来冲突性质

### 4.1 当前真实结果

在图关系上，`U = B` 且 `merge-base(M, U) = U`。因此把当前 dev 合入 M 的结果仍是 M，属于已包含／no-op，不会进入三方内容冲突。**当前实际冲突清单为空**。该结论由精确 SHA 与祖先关系直接确定，无需为了演示而移动分支或执行实际 merge。

未来上游 head 变成 U′ 后，才需要把 `diff(B, U′)` 与 `diff(B, M′)` 的路径及文本区域比较。同路径交集只是候选：同一文件不同区域可能自动合并；删除／修改与新增／新增另判；跨文件接口改变可能产生语义不兼容，即使 Git 没有冲突标记。下表给出本地真实触点与条件性处置，所有行当前冲突数均为 0。

### 4.2 逐模块触点、冲突性质与处置

| 模块及真实触点 | 未来可能的冲突性质 | 具体处理方式与登记依据 |
| --- | --- | --- |
| routes：`server.ts`、`routes/calendar.ts`、`routes/files.ts`；新增 `routes/lexorder.ts` | 注册位置／参数重叠；日历旧处理被删；共享路径保护与新上游逻辑交错 | 在上游生命周期中重挂 `registerLexorderRoutes`、中文转写、已有 OCR 实例、skills、每日检查与通知；业务继续放 fork。权限和工作区解析复用原对象。日历保留中国时区接点，草稿删除单独确认；文件真实路径检查联动处理。登记 R06/R08/R09/R10–R18。 |
| opencode-plugins：原有插件未改，新增 `lexorder-tools.ts`；宿主在 build清单、路径helper、runtime config、`wiki/agent-access.ts` | 文本可能无冲突，但新插件不能构建／加载，或会话路径权限漏接 | 把“构建→定位→运行时列表→按方法与案件范围访问”作为同一组；只登记一套工具，保持原 `nativeTool` 和会话上下文。新增插件不表示上游会自动发现。登记 R06/R09/R10/R12/R15/R16/R18。 |
| project-home、`session-page.tsx`、`session-route.tsx`、`session-surface.tsx`、`main-action-rail.tsx` | 多包 JSX／props／导航同时落在少数宿主页，易遗漏入口或重复挂载 | 逐项保留法域／受理机关、案情、证据／Office、大事记、文书、短信／送达、动态、期限、收费、邮件／微信、脱敏与核引；保留现有 workspace key、client、凭据上下文和 SMS 回调。主视图继续沿用 `/home?lexorder=...`。登记 R01/R07/R09/R10/R12/R15/R16/R18。 |
| 设置页：`shell-view.tsx`、`settings-route.tsx`、OCR／录音／偏好／AI／SystemOne／Hub 页 | 入口、账户开关、state与props可能各自被覆盖 | 自定义设置保留法域、法条、来源、收费、数据去向、研究源、资料包、动态、机器人和邮箱；沿用真实 client/workspace/connection。订阅与遥测条件来自统一开关，不删上游底层能力。登记 R04/R07/R08/R09/R11/R13/R15/R16/R17。 |
| i18n：`index.ts`、locale桶、zh/en/de、`i18n-check.ts`及内容调用方 | 大词典同区文本冲突；自动合并也可能造成键丢失／内容语言错误 | 以键为单位合并；保留 zh 界面和 `contentLocale`／`resolveContentLocale` 的内容契约区分，保留三语 Lexorder 与仲裁词条。index及部分调用点缺登记，详见台账；不要把中文界面直接写入仍只接受 en/de 的内容接口。登记 R04/R05/R07/R08/R09/R18 及未登记项。 |
| `main.mjs`、`runtime.mjs`、发行与更新器 | 启动次序、IPC、协议／发行源和密钥生命周期相互依赖 | 发行配置在应用身份读取前生效；Word/WPS 转 PDF IPC、邮箱 MCP、转写 bootstrap、系统密钥和 WPS 打开各只接一次；保留现有 frame／本机案件检查。仓库、协议、Feed、artifact前缀一致，空更新源保持不可用。登记 R02/R03/R04/R10/R11/R16/R17。 |
| electron-builder：原 `electron-builder.yml` 未改，`.lexorder.yml` 新增 | 主要是继承／数组合并和资源布局的语义不兼容；未来同名新增才有 add/add | 保留上游基配置，重审 overlay 的独立 appId、协议、禁自动发布、Lexorder资源、严格限定的合成样例与邮箱 MCP dist。结合构建链和 native-shared-values/schema 输出检查，不整份覆盖。登记 R02/R09/R16。 |
| back-office：4个前端文件、服务端 `import.ts`／`invoice-word.ts` | 共享 Select 与账单入口冲突；默认币种可能影响旧数据 | 保留收费台账入口与共享 Select 交互；只在默认值处使用 `defaultBillingCurrency()`，显式币种数据保持原语义。invoice-word 改的是模板验证样例币种，不是主渲染器。P8 功能登记不足以覆盖这6个具体接点。 |
| calendar：`routes/calendar.ts`；core calendar未改 | 时区入参语义变化；既有草稿接口删除可能与调用方不一致 | 中国案件无显式时区才走 `importCnCalendar`；显式时区与非中国案件继续原链路；候选登记使用同一个 calendar store、修订与通知。基线草稿路由删除需先核实，见 §5.1。登记 R09。 |
| reviews：5个前端文件、资源变更、sync-events；core reviews未改 | 库语言契约、导入后刷新和 schema 打包可能脱节 | 使用原审阅库导入器及 schema；保留 ReviewPackImport、实际内容语言说明与 errors/empty 状态；服务端 runtime 从叶 bundle 导入，保持 reviews 查询失效。两处编辑／列保存的 contentLocale 和进度样式缺独立登记。登记 R09。 |
| OCR：local/models/runtime/settings、共享ocr类型、server实例和设置UI | 枚举／默认值／工厂／install/ready状态不匹配，或下载来源丢失 | 成组保留高精度模型声明与分派、既有配置补入、引擎语言、下载来源错误和摘要校验；继续使用共享 OcrManager。不要只保留UI枚举或另建OCR实例。登记 R08/R13。 |
| audio：5个既有桌面文件、录音store／setup／pane／设置与共享audio | 模型kind、分块回调和bootstrap契约跨进程错位；云分支串入旧总结 | 中文本地模型走现有worker扩展；百炼使用专用分块链路，不误入Gemini说话人识别／会议总结；来源校验复用统一函数。保留Unicode导出名与重名顺延，补登记额外行为。登记 R08/R11。 |
| agent-sandbox：只改 `settings-schema.ts`；service本体未改 | 发行默认与上游新增schema字段／策略层可能不一致 | 共享 `lexorderFlags.sandboxDefaults` 与原配置shape保持一致，保留上游实际执行层和已有组织策略规则；不重复移植已在基线的 #496，也不新添外发审批。登记 R11。 |
| org-policy：本体、guard、共享契约及data-service对应文件均未改 | 主要是调用方合并次序造成的语义回归，不是当前同文件冲突 | 邮箱 MCP 在 `allowedMemberConnectors` 之前加入；继续消费原组织策略。数据去向只展示实际配置，不变成新门槛，也不因展示功能绕过原已有权限。登记 R11/R16。 |
| UI基础／Markdown／通用用量状态 | 分散样式重叠；Select删除/修改；安全净化或stop状态被当成皮肤丢弃 | 统一到现有组件和 `--lw-*`，不恢复两套Select；保留三处Markdown远程媒体／样式处理和通用限额stop注册表。多处未登记，不能只靠registration枚举。 |
| shared exports、服务端构建、引擎wrapper、workspace／lock、帮助生成 | 编译／安装链和依赖图跨文件不一致；摘要绑定变化 | exports取并集，保留type-only与runtime叶bundle边界；wrapper变动联动production-handoff来源校验；先核对manifest与peer版本，再处理lock；帮助来源与screens映射同步。登记 R01/R04/R09–R18，额外缺口见台账。 |

R 编号对应 [台账的登记章节索引](../UPSTREAM-DIFF.md#2-登记章节索引)。每个具体文件的真实差异、登记行与保留要点均在台账第 3 节。

## 5. 同步前应明确的既有差异

### 5.1 日历草稿处理块被删除，登记只说明时区变化

基线 [routes/calendar.ts L116](https://github.com/zaenzhang/Lexorder-lw/blob/6169cb9949920ed8fbe9d441b90af26270720027/apps/server/src/routes/calendar.ts#L116) 开始的 GET/POST `/workspace/:id/calendar/drafts/:draft` 处理块在 [main 的相邻位置](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/server/src/routes/calendar.ts#L114) 已不存在；当前客户端仍暴露 [calendarEventDraftStatus／addCalendarEventDraft](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/app/src/app/lib/legalwork-server.ts#L2977)。[登记 L574](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/docs/lexorder/registration-points.md#L574) 只说明中国时区接线。

这是已存在的接口一致性疑点，不是本次上游新增导致的冲突。静态证据不足以证明运行中不存在任何替代注册，因此不宣称已完成运行复现；但未来集成必须核对调用方、替代入口及移除意图。中国时区需求应保留，旧路由删除不能随整文件“选我们的版本”而自动认可。

### 5.2 P11ARB 到来后锁文件已不只是新增邮件依赖

最初快照的邮件依赖增量，已被后续 `0ebb4345` 的锁文件重新解析改变：前端加入 `zod ^4.3.6`；AI/文档组件的部分 Zod peer 从 4.6.7 改到 4.3.6，`pptx-viewer-mcp` 的解析从 4.4.3 改到 4.6.7；邮件链包含 `postal-mime 4.0.5`。另有 xlsx CDN tarball 的 **integrity 字段删除**。证据见 [app manifest](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/app/package.json)、[lock app依赖](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/pnpm-lock.yaml#L372)、[xlsx条目](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/pnpm-lock.yaml#L10243) 与 [该提交增量](https://github.com/zaenzhang/Lexorder-lw/compare/af234b4f8eeabb2445509af0aae8d2388a71856d...e88792f9c9172299d571f2263c4a0dd558aaf8cb)。

这些变动是否均为集成者有意选择，登记表未说明。本报告不修改依赖或恢复摘要。下轮应分别核对直接依赖、peer解析和摘要来源，不把锁文件变化当作已审阅上游内容；不能以未来合并为理由整份选择任一侧 lock。

### 5.3 登记缺口包含应保留的真实行为

- [jsonc.ts](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/server/src/jsonc.ts) 的原子写与 server 两处调用、[project-storage-paths.ts](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/server/src/project-storage-paths.ts)／[routes/files.ts](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/server/src/routes/files.ts) 的真实路径保护，不可当作未登记噪声丢弃。
- [sanitize-markdown.ts](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/app/src/lib/sanitize-markdown.ts) 与两个 Markdown 渲染器有远程媒体及样式处理，属于行为差异；上游未来相关修复需核对组合语义。
- [recorder-service.mjs](https://github.com/zaenzhang/Lexorder-lw/blob/e88792f9c9172299d571f2263c4a0dd558aaf8cb/apps/desktop/electron/audio/recorder-service.mjs) 除转写接入外还有 Unicode 目录命名及重名顺延；P7A 登记未完整覆盖。
- 前端 **74 个路径没有精确文件路径登记**。其中既有38项主要动效／浮层调整、13项主要Select迁移、3项Markdown处理和8项测试／夹具（分类互为该分析的主要目的分组，不是新增问题数量）。唯一删除的 [select-menu.tsx](https://github.com/zaenzhang/Lexorder-lw/blob/6169cb9949920ed8fbe9d441b90af26270720027/apps/app/src/react-app/design-system/select-menu.tsx) 应标为未来 modify/delete 候选，不能默默漏掉。
- 两个 `multi-*` 共享export、多法域schema bundle、Windows开发启动与目录symlink修复也未完整登记。补登记应注明净变化和实际锚点；历史段落原意保留，不能把它们改写成对所有后续提交的保证。

## 6. 合并方案与预计工作量

### 6.1 现在：无需执行上游代码同步

当前 `U=B`，没有可以“先合”的上游提交。当前代码合并／解冲突工作量是 **0 小时**；没有理由制造空 merge、重复 cherry-pick 基线之前的提交或移动 upstream。本任务只提交两份分析文档。登记缺口和既有行为疑点是后续维护事项，不借本任务顺手修复。

### 6.2 U′ 到来后：在同一次三方合并中分组处理

以下是未来获得代码同步授权后的操作次序，不是本轮已执行动作：

1. **固定证据和祖先关系。** 取得当时 main 的 M′、公开 dev 的 U′ 及共同祖先；保留 upstream 指针由约定的维护者管理。若上游改写历史或共同祖先变了，先重建比较范围。重新用完整tree列出文件集合，避免300文件限制；记录每个新增commit的模块和依赖，确认内容不已包含。
2. **先处理真正独立的上游修复和文档。** 只有在新增commit实际存在、依赖闭合且不触及定制入口时，才列为可先接纳项。保持上游拓扑；默认在同一次merge里分组解决，不为了模块列表随意重排或拆分有依赖的commit。
3. **先稳定共享契约与构建边界。** 处理types exports、schema叶bundle、workspace/manifests、OpenCode包装脚本与生产handoff；审阅Zod与xlsx条目后再处理lock。保持服务端发行包可用的JS出口，避免仅开发环境可导入的TS运行时值。
4. **服务端先恢复最少登记调用。** 保留上游server生命周期、原actor/案件范围/配置读写基础，再接routes、工具构建/路径/config、会话访问、共享OCR、每日runner及邮件关闭。calendar和back-office逐个保留已明确的窄变更，对草稿删除另作决定。
5. **桌面与模型契约成组迁移。** 处理发行身份、runtime/主进程/IPC、邮箱MCP、Word/WPS、OCR、audio模型及bootstrap；统一下载来源与缓存校验。随后核对原builder加overlay的资源结果、固定合成样例、发布源与摘要绑定。
6. **再接UI与语言，逐入口核对。** 在上游新页面结构上重放最少import/props/挂载；沿用现有API客户端和query失效机制。词典按键、Select按共享组件、Markdown按行为合并，不整份选ours或theirs。
7. **最后同步台账与帮助，并检查允许的静态结果。** 用实际改动更新registration及本台账，核对源文件导入、共享契约、菜单/帮助映射和可用的typecheck结果；本任务没有运行或预先宣称这些未来检查通过。单独审阅最终 diff，避免混入并行工作；推送以当时最新main为父提交，遇到推进先读取差异再重放，不能强推覆盖。

保留登记点的原则是“上游宿主最少调用＋fork命名空间实现”，不把旧整文件视为不可变模板，也不重写上游主干。已有订阅／遥测默认、法域／内容语言区分、单实例服务和生命周期都属于重放清单；未登记的额外行为须先解释后决定。

### 6.3 条件性工时

| 情形／工作包 | 预计人工时间 | 估计前提 |
| --- | ---: | --- |
| 本次实际上游代码合并 | **0 小时** | dev与基线一致 |
| 将来仅1–3个独立小修复 | 1–3小时 | 新commit可明确隔离且依赖闭合 |
| 共享类型、构建、依赖图 | 2–4小时 | 没有大版本或包布局迁移；先解释当前lock漂移 |
| 服务端路由、工具、会话范围、calendar/back-office | 3–6小时 | 宿主接口保持同一架构，少量函数移动 |
| Electron生命周期、OCR/audio及分发资源 | 4–8小时 | 没有IPC或录音状态机重构 |
| 前端入口、设置、i18n、Select/Markdown | 4–8小时 | 页面结构小幅演进，词典可逐键处理 |
| 登记、帮助与最终静态复核 | 2–4小时 | 无需返工前述契约 |

若未来一批更新同时触及全部热点，可先预留 **约16–32人工小时（2–4个8小时工作日）**；这只是基于当前190项维护面的规划估计，不是对尚不存在提交的确定报价。各包有交叉，不能简单叠加每行上界再当精确工期。大规模重构、发行依赖变化、需Windows实机确认的事项须在真实U′明确后重新估计；本轮没有安排或执行桌面操作。

## 7. 我替你做的决定

1. 以实测SHA为准：上游新增为空就如实报告，不把更早的DCO、sandbox、导航提交当作新增。
2. 完成完整fork台账，包含未登记的UI、测试夹具、默认行为、构建和锁文件，而非只复述registration已有列表。
3. 把“现在实际冲突”“未来同文件候选”“跨文件语义风险”分开写，并明确新增routes/tools/overlay与未改org-policy本体的区别。
4. 接纳扫描期间P11ARB的main增量，刷新相关正文、登记与依赖分析；又复核后续11个并行提交仅涉及fork新增路径。最初188修改＋1删除的统计已升级为189修改＋1删除。
5. 对日历路由删除、lock变化等现存疑点只记录，不改代码；保持本轮只新增两份文档的边界。
6. git HTTP凭据不可用时使用已授权GitHub插件完成读取和提交；保留精确快照及完整树覆盖证据，不阻塞用户补账号。

## 8. 尚存疑点与集成者要做的事

**已确定的事实**是U=B、当前没有上游增量，以及台账列出的190个净差异。**尚不能确定**的是未来上游改动的具体冲突数量、日历草稿删除的意图／替代、Zod解析与xlsx integrity移除是否都属有意修改；这些不应伪装成已经运行验证的结论。

集成者当前可直接使用台账补齐维护说明，优先追踪§5的日历和锁文件疑点；不需要执行上游合并。公开dev真正前进后，按§6固定新SHA、重新统计交集和语义接口，再按登记点方案合并。并行INT3仍在进行的包，以其真实最新提交与报告为准；本扫描不把尚未进入M的任务包视作已经接线完成。

## 9. 两轮复核与提交前核验

第一轮：逐文件读取两端diff，核对190项集合、379份blob、真实修改目的及registration映射；分别检查全部任务点名模块。第二轮：刷新P11ARB增量，并验证后续11个并行提交未改变190项既有上游文件；重算Git差异行数，复核新／改／删／未改分类、关键疑点证据、两份文档的一致性及引用路径。没有应用测试、构建、安装或typecheck结果可供宣称；本任务只新增Markdown，typecheck不适用。

提交前再次核验：**2026-12-06 20:37:22（Europe/Budapest；19:37:22 UTC）**，公开dev与private upstream仍均为 `6169cb9949920ed8fbe9d441b90af26270720027`；main已前进到本报告固定快照 `e88792f9c9172299d571f2263c4a0dd558aaf8cb`。20:37:54取得该main的完整tree（`truncated=false`）并复核：P11ARB之后11个并行提交没有再次改变190项既有上游文件的任一blob，新增路径统计已更新到1,055；379份既有文件正文仍与最终tree一致。

两个目标文档在该快照tree中均不存在。本次文档提交以该main或经检查的更新main为父提交，保留并行提交；未修改upstream。文档中的路径数量是分析快照、即新增本报告之前的统计，不把报告自身计入fork业务增量。

提交前检查tree只新增两份指定文档，使用当前main父提交并带expected SHA更新main；若并行main推进，先读取变化再处理。upstream从未作为写入目标。实际提交SHA以GitHub commit记录为准，避免把文档自身SHA写成循环引用。
