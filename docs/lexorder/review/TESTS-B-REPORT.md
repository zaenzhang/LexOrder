# LW-TESTS-B · 测试补充报告

## 范围与执行约束

- 任务：`docs/lexorder/dispatch/batch7/full-TESTSB.md`；仓库 `zaenzhang/Lexorder-lw`，直接提交 `main`，不新建分支、不建 PR。
- 首次盘点基线：`45945815857fce085b5c1c695ade120b49c7c6bd`（2026-12-07）。各节按写作时 main 的所需源码片段核对，提交时基于最新 main 保留其他执行者的工作。
- 已读根 `AGENTS.md` 与 `registration-points.md` 中 P10W/P10B、生命周期、P9B、CONTENTB/STATUTES 接点；任务的“测试只写不跑”优先于根文件的一般测试要求。
- 仅新增测试及本报告；本报告是本任务新文件，后续仅追加交付/进度。无共享文件、生产源码、依赖、测试配置或真实案件材料修改。
- **未运行任何测试、构建、类型检查或真实引擎/Office/平台请求。** 仅静态核对导入路径、公开类型、输入/输出契约、断言和清理逻辑。后续执行由 Zhang 统一批准。
- 测试提交使用 `[skip ci]`；没有主动触发 Actions、测试或发布。
- 下文覆盖为“已编写/待执行”，不代表运行通过。最终完成状态以文末最新进度为准。

## 1. 已有测试与未覆盖关键路径盘点

| 范围 | 已有测试/观察 | 本轮补充方向 |
| --- | --- | --- |
| P10W 核引工作屏 | `cite-check/statutes.test.ts` 覆盖法条验证；该目录无 workbench/marks 专项；客户端长等待仅被其他接线测试间接覆盖 | 文书定位、持久化与修订并发、导出、错误/取消、跨案件与会话隔离、真实客户端长等待 |
| P10B 引擎运行、案件生命周期 | `lexorder/engine/` 无专门测试；上游 `engine-project*.test.ts`、`engine-client.released.test.ts` 等针对另一引擎层，不能替代本模块 | 绑定与建案恢复、同案幂等/跨案隔离、配置边界、真实查询状态、撤销/关闭/重登记和在途失败 |
| P9BW WPS | `apps/app/tests/wps-addin-host.test.ts`、`apps/server/src/word-addin-wps.test.ts` 已覆盖窗格复用/文档切换/受信 handoff、静态资源接线 | 原生文档坐标、保存与修订状态恢复、路径转换和错误边界 |
| P9BO OA | `lexorder/oa/integration.test.ts` 与 `apps/app/tests/lexorder-oa-client.test.ts` 已覆盖同步/冲突/重试持久化、设置变化取消、分钟回调与客户端 | 传输验证、超时/取消、两个案件的同步与失败隔离 |
| P9BI 企业应用 | `lexorder/notify/apps/integration.test.ts` 与 `apps/app/tests/lexorder-im-apps-client.test.ts` 已覆盖路由/保管库/材料隔离、长等待；integration 中 sync 被 mock | 平台传输、令牌、真实同步回执、错误/取消/超时与跨案件隔离 |
| 期限 cn-rules / CONTENTB / 2027 | `lexorder/deadlines/contentb.test.ts` 已覆盖 56 条合并、补充表缺失/格式损坏/重复 ID、一次 5 日规则顺延 | 跨年/月末/闰年、调休工作日、节假日顺延、到达日/届满日边界、缺年降级、真实服务回执与案件归属 |
| STATUTES 部分废止原款号 | `lexorder/cite-check/statutes.test.ts` 已覆盖原第 2 款、废止记录、无/坏映射、唯一历史匹配与 lookup 元数据 | 多处原款号间隙、款内项号、版本/生效日边界、两个法规库同 ID 隔离与坏版本 |

### 静态核对口径

复用既有 `bun:test` 测试风格及公开接口；合成案件/文档/连接数据；外部传输由测试替身处理。异步测试必须断言可观察结果和资源释放，不能以“调用未抛错”代替业务断言；不为满足断言而修改被测源码。不适用取消/超时的纯函数只覆盖其实际输入边界，取消/超时安排在有对应语义的服务与连接层。

## 分段进度

- 2026-12-07 · 盘点完成：已确认七个范围、既有覆盖与缺口；新增本报告并提交 main。尚未运行任何测试；下一步分段提交引擎、工作屏、Office/应用和期限/STATUTES 测试。

## 2. P9BW · WPS 文档与路径（已编写，待执行）

| 新文件 | 用例数 | 新覆盖 |
| --- | ---: | --- |
| `apps/app/tests/wps-document-adapter.tests-b.test.ts` | 15 | 正文/选区；CRLF、空段、表格/换页坐标；编辑/换案件/正文起点变化后的过期快照；脚注/尾注与无效位置不定位；修订模式在成功/异常后恢复；只读、未保存、保存失败与保存中切换；旧宿主和原生 Open |
| `apps/app/tests/wps-document-path.tests-b.test.ts` | 5 | contentPath 材料根；Windows file URL/扩展路径/UNC；相邻案件与同前缀目录隔离；绝对/相对路径、穿越、空段及控制字符边界 |

- 静态复核：导入路径、公开文档适配器与 CiteCheckRow/CiteCheckLocation 形状、中文异常和原生字符偏移逐项核对；测试结束恢复 window 描述符。
- 此文档适配层为同步原生接口，无 AbortSignal 或超时参数，未声称覆盖不存在的取消/超时 API；长请求在客户端/传输层补充。
- 未发现本节可确认的源码 bug；未执行测试或连接真实 WPS。
- Zhang 批准后可在仓库根执行：`pnpm exec node scripts/ci/run-tests.mjs app tests/wps-document-adapter.tests-b.test.ts tests/wps-document-path.tests-b.test.ts`（最终命令在收尾节统一核对）。

### 进度追加

- 2026-12-07 · WPS 小节完成：新增 2 文件、20 个用例；静态核对完毕，随本报告推送 main；盘点提交为 `38f86c9bdb23acb9cd446627b9f9c9f6aaba814d`。下一步为引擎/工作屏/OA/企业应用/期限与法条映射。

## 3. 期限 · cn-rules / CONTENTB / 2027（已编写，待执行）

| 新文件 | 展开用例数 | 新覆盖 |
| --- | ---: | --- |
| `apps/server/src/lexorder/deadlines/cn-periods-tests-b.test.ts` | 23 | 公历日跨年、起算日计入/排除、期间内休假、月末/闰年、2027 合成补班周日开关、顺延途中跨入未覆盖年份、无日历、日期/数量/年份溢出 |
| `apps/server/src/lexorder/deadlines/service-tests-b.test.ts` | 23 | 主表与 CONTENTB 各自跨 2026→2027、随包 2027 五个补班日、春节顺延、关闭补班、日历缺失/损坏/日期冲突、缺事实不写回执、电子送达生效日确认、增量 validFrom 边界、法域档案缺失、两案件回执与持久化错误 |

- 静态复核 `cn-periods.ts`、`arbitration-periods.ts`、`service.ts` 的真实导出与结果分支、`CalendarStore.recordCalculation`、共享回执 schema 及所用资源路径。
- 2027 日期断言针对当前随包草案日历；五个补班日期为 01-31、02-14、05-08、09-26、10-09。它们是仓库资源回归约束，本报告不构成对该资料法律正确性的另行认证。
- 到达日/届满日断言同时检查起算步骤、名义到期日、顺延后日期及 `23:59:59+08:00` 回执截止时刻；资源不足保留 `covered=false`，不得静默宣称日历已覆盖。
- 所有案件和计算请求均为合成数据；服务测试只复制随包公共规则、日历与法域档案。测试后还原 `process.resourcesPath` 并清理临时目录。
- 本地纯计算/读取接口不提供取消/超时参数，未伪造此类接口。未发现本节新的确定源码缺陷；既有 VERIFY-DL 的历史内容问题未由本任务修改或认定解决。

### 进度追加

- 2026-12-07 · 期限小节完成：新增 2 文件、46 个展开用例，静态复核后随本报告推送 main；前一 WPS 提交 `81b1c07d0c8813d04b26f41d4e8170a63f60f3af`。所有测试仍未运行。

## 4. STATUTES · 部分废止原款号（已编写，待执行）

- 新增 `apps/server/src/lexorder/cite-check/statutes-tests-b.test.ts`，21 个展开用例。
- 使用完全合成法规及 `example.test` 链接。原第 2/4/7 款与物理第 1/2/3 款采用乱序映射，验证多处废止间隙不会重排原款号；原第 1/3/5/6 款不能借用现存正文。
- 相同项号分别在原第二款/第四款中核对；缺款号时保留歧义。另覆盖不存在的原款、条级引文、废止前一日/生效当日选版、显式版本不得回退历史、多个历史匹配、两个库同版本 ID 的独立缓存、“第七条之一”和非法映射/损坏版本。
- 静态复核 `verify.ts` 的文件 schema、映射、选版和引文比较路径，以及 `CiteCheckCitation` 类型。未运行测试、未更改源码、未发现新的确定实现缺陷。

### 进度追加

- 2026-12-07 · STATUTES 小节完成：新增 1 文件、21 个展开用例，静态复核后推送 main；前一期限提交 `4271da63f262bb3465aef8c85807d119f386f0b6`。所有测试仍未运行。

## 5. P10W · 律师标记存储与事务（已编写，待执行）

- 新增 `apps/server/src/lexorder/cite-check/tests-b-marks.test.ts`，11 个用例。
- 覆盖首次读取不建文件；律师/助手修订重开；无改动保存与清除；同修订并发冲突；旧报告/不同文书/缺失行拒绝；同 rowId 的文书、报告与跨案件隔离。
- 覆盖备注 4000/4001 边界、无效身份、损坏/重复存储不覆盖、事务内串行队列、事务关闭后访问、未 await 操作在释放锁前完成。
- 静态核对 marks 公开类型及 ApiError.status/code、磁盘路径、回执版本和 finally 清理。仅临时合成数据，无测试运行。

### 进度追加

- 2026-12-07 · 核引标记小节完成：新增 1 文件、11 个用例，与报告同步推送 main；继续文书/服务/导出与客户端生命周期补充。

## 6. P9BO · OA 传输与双案件同步（已编写，待执行）

| 新文件 | 用例数 | 新覆盖 |
| --- | ---: | --- |
| `apps/server/src/lexorder/oa/transport.tests-b.test.ts` | 9 | none/bearer/basic/header/HMAC 鉴权、签名正文及幂等键、HTTP 重试分类与 Retry-After、UTF-8/JSON、10 MiB 输入/声明/流式上限、前置/在途取消、确定性超时及定时器清理 |
| `apps/server/src/lexorder/oa/case-isolation.tests-b.test.ts` | 7 | 两案件绑定和推送字段隔离、甲案冲突不覆盖乙案、同号歧义不发送、跨页重复 ID 整批拒绝、OA 端点切换的绑定命名空间、已绑定案件不可访问、取消后的迟到响应不落盘 |

- 测试调用真实 OA adapter、映射与本地状态存储，仅外部 fetch 为替身；凭据和案件内容均为合成数据，环境变量/spy/定时器在测试结束恢复。
- 静态复核 adapter `a693f5c5b6b73580c1b6e85f719109508ae536e4`、transport `f247f67267223d5ce3f40da83db4507717921ead`、settings `63a4b8f20ae2b8fdef003c7acb488cf3b6e4b857` 的 blob；兼容当前设置已迁入 OAuthVault 的实现，不写旧明文设置格式。
- 未运行测试；截至本节静态核对未发现新的确定源码 bug。

### 进度追加

- 2026-12-07 · OA 小节完成：新增 2 文件、16 个用例，静态复核后推送 main；STATUTES 提交 `5e747af2bdba7c70dc5213f736a3b10de04ec494`，核引标记提交 `fddb4f1e8d8b35d61d963418d0c0ad263254a834`。所有测试仍未运行。

## 7. P10W · 文书定位、服务与导出（已编写，待执行）

- 新增 `apps/server/src/lexorder/cite-check/tests-b-workbench.test.ts`，13 个用例。
- 真实 workbench 服务、标记存储和 Word/Excel OOXML 导出链路；只替换法规库/多法域档案/PDF 提取器为合成输入。
- 十条引用逐条核对字符位置，三种律师标记与备注在重开、Word 单元格和 Excel 单元格保持一致；以 `=` 开头的备注仍为文字单元格，不变成公式。
- 覆盖旧结果 rerun/mark/export、相同会话 ID 跨案件和同案多会话隔离、启动前及提取后取消不覆盖旧快照、标记文件损坏时拒绝替换。
- 覆盖文本空段/换页/UTF-16、DOCX 修订/表格/脚注、PDF 物理页/空页/单页、提取失败与调用方超时原因、空白/坏文件、正文和文件精确上限、1500 条引用上限。
- 静态复核服务返回 schema、导出列位置和文件名使用 `asOf`，不依赖执行当天；所有 spy 及临时目录有清理。当前报告来源明确为 `ts`，不作为 Rust 实机验证。

### 进度追加

- 2026-12-07 · 核引服务小节完成：新增 1 文件、13 个用例，静态复核后推送 main；OA 提交 `0933868eb152eef37cbc9b684e7d4291999ea69e`。继续核引客户端/阅读器、引擎运行时和企业应用。

## 8. P10W · 客户端与阅读器（已编写，待执行）

| 新文件 | 展开用例数 | 新覆盖 |
| --- | ---: | --- |
| `apps/app/tests/lexorder-tests-b-workbench-client.test.ts` | 13 | 真实服务器客户端的文本/文件合同、长等待与取消、相邻端点的普通超时、案件/会话编码和乱序响应隔离、备注修订、伪 actor 输入、错配报告、FileReader 失败/中止、大小、下载内容与 URL 回收 |
| `apps/app/tests/lexorder-tests-b-workbench-reader.test.tsx` | 9 | SSR+DOM 检查 PDF 物理页与 UTF-16 精确高亮；错页/错 part/负偏移/越界/空区间/旧引文拒绝猜测；空段、页界、标题转义及备注；条之/原款号/项号标题 |

- 客户端使用真实 `createLegalworkServerClient` 与 workbench-client，仅替换 fetch/FileReader/时钟；计时器由测试手动推进并清理，不做真实长时间等待。
- 阅读器调用生产组件输出，验证可观察的 mark/状态区/文本；不把 SSR 断言等同于真实桌面滚动、焦点或 WPS 操作验收。
- P10W 本轮合计 4 个新增文件、46 个展开用例；无测试、构建或类型检查执行。

## 已发现源码问题（仅报告，不改源码）

### TESTSB-WPS-01 · 连接超时没有覆盖响应正文读取

- 文件：`apps/app/src/lexorder/wps-addin/server-connection.ts`，blob `91c5a044506b8dcf797c184871d04b4dcd090639`。
- 证据：`localRequest` 第 12–20 行在 fetch 返回 Response 后的 finally 清除 12 秒计时器；`connectionJson` 第 7–9 行随后才执行 response.json，bootstrap 第 39 行和建立会话第 64 行附近都在请求返回后读取正文。
- 触发：本机服务返回成功响应头，正文迟迟不完成。后果：连接任务可能无限等待，无有效 12 秒正文超时。
- 建议集成修复：让同一个超时/AbortSignal 覆盖完整响应体解码，并在所有完成/失败路径统一清理；本任务不改该文件。
- 正在补充明确期望正确超时的有界回归用例；基于静态分析预期当前实现会触发失败，实际结果尚未运行确认。

### 进度追加

- 2026-12-07 · 核引客户端/阅读器完成：新增 2 文件、22 个展开用例并推送 main；核引服务提交 `e0eec7edf63a1ab34ca5e8ec8fb82d7c46925cf5`。静态确认 WPS 正文超时缺口，只记录问题并编写回归。

## 9. P9BI · 企业应用传输与令牌（已编写，待执行）

- 新增 `apps/server/src/lexorder/notify/apps/transport-token.tests-b.test.ts`，12 个用例。
- 真实 transport/TokenCache：HTTP 与精确 remote_missing 分类、64 KiB 失败分类上限、2 MiB 响应上限、写入无响应的不确定性、前置与在途取消、15 秒确定性超时。
- 令牌覆盖并发单次刷新、平台/应用/完整凭据命名空间、失效刷新迟到不污染新缓存、提前过期的毫秒边界、无效或失败加载后恢复。
- 仅 spyOn fetch、AbortSignal.timeout 与 Date.now，并在结束恢复；所有请求与凭据为合成数据，没有真实平台调用，没有测试运行。

### 进度追加

- 2026-12-07 · 企业应用传输/令牌小节完成：新增 1 文件、12 个用例并推送 main；核引客户端/阅读器提交 `70b98c1399de45051d40f02fbbaa419176080e28`。继续三平台合同、真实同步状态机和 WPS 超时回归。

## 10. P10B · 绑定恢复、状态与宿主配置（已编写，待执行）

| 新文件 | 展开用例数 | 新覆盖 |
| --- | ---: | --- |
| `apps/server/src/lexorder/engine/binding.tests-b.test.ts` | 13 | 无副作用读取、请求先落盘、同案并发只建一次、丢失回复/断连后的原请求恢复、过期 unknown 与 in-flight 的不同续用规则、非空目录保留、损坏/异案绑定或请求拒绝、本机重建归档与历史、重连 case.info 核对 |
| `apps/server/src/lexorder/engine/status-config.tests-b.test.ts` | 16 | 真查询证据的案件/配置/连接/时间边界、握手不算查询、关闭/缺包/坏绑定状态、默认设置不写盘、配置损坏不重置、可选模型组与超时边界、目录身份和重叠、真实 HostConfig/sidecar/指纹 |

- 使用临时目录与受控 EngineConnection，不启动 Rust、Goose 或任意外部进程；测试建案目标与真实案件材料根分离，检查原材料和恢复内容没有被删除。
- 配置测试明确模型、版本与摘要缺失不额外形成使用门槛，遵循现有接口语义。
- 两轮静态复核导入、类型、错误码、请求生命周期与输出；修正了测试候选中依赖中文错误文案的脆弱断言，改为核对稳定错误码。所有测试未运行。
- 对照源码 blob：binding `b581656a4e43c8bc34888f8bea8dd6a8d902820d`、host-config `818c7d0be6031422f846fae3ec0c55448d844f4f`、status `ccab6efd4286d67263bc7feda1cd1dfe7faa96a3`。

### 进度追加

- 2026-12-07 · 引擎绑定/状态/配置小节完成：新增 2 文件、29 个展开用例并推送 main；企业应用传输/令牌提交 `0bd6d429a176cff731123a6098aed94d10943877`。引擎 runtime 生命周期测试正在完成最后静态复核。

## 11. P9BI · 飞书、钉钉、企业微信合同（已编写，待执行）

- 新增 `apps/server/src/lexorder/notify/apps/platform-contracts.tests-b.test.ts`，10 个用例。
- 飞书：待办毫秒截止时间/open_id/稳定请求标识；创建幂等与现有事件 PATCH；事件缺失和日历访问错误区别；群分页、串群拒绝、撤回消息正文不返回。
- 钉钉：待办真实详情链接、UTF-8 按字节分块与受理人去重；主日历 PUT、body.id 与稳定请求头。
- 企业微信：更新前读取现有事件，保留管理员/提醒/未指定参与人；错编号/日历和重复系列不写；只读前置失败不误标为日历写入不确定。
- 平台不支持的能力返回明确 unsupported，不通过替代发送冒充成功；所有 HTTP 完全 mock，不获取真实令牌、不发送真实消息。
- 用例约束仓库当前适配器行为；不将模拟合同检查表述为三方平台实机联调通过。未运行测试。

### 进度追加

- 2026-12-07 · 三平台适配器小节完成：新增 1 文件、10 个用例并推送 main；引擎绑定/状态/配置提交 `da77b04ef6eac806aeda83be01aaa25c3c59cb8f`。剩余 runtime、同步状态机与两个已发现取消/超时缺口的回归。


## 12. P10B · 引擎运行时与案件生命周期（已编写，待执行）

- 新增 `apps/server/src/lexorder/engine/runtime.tests-b.test.ts`，19 个展开用例；P10B 本轮合计 3 文件、48 个展开用例。
- 调用真实 runtime/binding/host-config/status 与临时磁盘文件，仅替换插件安装记录、宿主运行配置入口和 EngineConnectionFactory；不启动真实 Rust、Goose 或外部进程。
- 覆盖同案复用与队列、两案并行和工具/参数隔离、只读状态不启动引擎、必填 caseId 注入不改调用参数、握手不形成查询成功证据、超时/业务错误后状态清除与连接存活区别。
- 覆盖 case.info 身份错配、Rust CASE_MISMATCH、在途和排队请求撤销、连接创建中撤销、重新登记、禁用后重新启用、closeAll 永久关闭，以及卸载/执行摘要改变/配置缺失/死连接重连/启动失败部分连接清理。
- fixture 保留案件材料与持久绑定；受控 deferred 在关闭时拒绝，等待入口使用操作完成竞争以避免静默挂起。两轮静态复核接口与错误码，未运行任何测试、类型检查或构建。
- 对照 runtime blob `b812c97086916fface9efdc273999ac21a1241c7`。本节没有新确认的源码缺陷；真实 stdio 进程、操作系统进程树和实际引擎性能属于后续集成验证边界。

### 进度追加

- 2026-12-07 · 引擎 runtime 小节完成：新增 1 文件、19 个用例并推送 main；三平台合同提交 `03b91fccc70688d84d92f669389917dc03b56f16`。测试累计 16 文件、219 个展开用例，均未执行。


## 13. P9BW · WPS 本机连接与正文超时回归（已编写，待执行）

- 新增 `apps/app/tests/wps-server-connection.tests-b.test.ts`，12 个用例；P9BW 本轮合计 3 文件、32 个用例。
- 真实 WPS 连接协议；仅替换桌面设置、window 与 fetch。覆盖正常交换、同源 office 凭据复用、失效后重新交换、不同端口/主机/协议隔离、普通 host/client 凭据不复用、启动片段消费、坏码/坏 JSON/HTTP 错误及设置未保存。
- 12 秒响应头超时由手动虚拟时钟触发；bootstrap 和 session 的正文超时各有一条主动回归，均以正确行为（到期拒绝、不得提前持久化凭据）为断言，未使用 skip/todo/failing 标记。
- **TESTSB-WPS-01 的两条正文回归静态预计在当前实现失败，尚未运行确认。** 受控 stream 在 finally 中释放，等待所有 promise 收尾，不真实等待 12 秒、不遗留悬挂正文。
- 精确证据核准：当前 `server-connection.ts` blob `91c5a044506b8dcf797c184871d04b4dcd090639` 的第 7–9 行读取正文，第 12–19 行在响应头完成后清除超时；bootstrap 在第 37 行、session 在第 60 行才读取 JSON。此处行位作为前述问题记录的精确补充。
- WPS 连接协议没有 workspace 参数，本文件检查服务 origin/凭据边界；文档案件归属由前述 adapter/path 测试覆盖。未运行测试或连接真实 WPS。

### 进度追加

- 2026-12-07 · WPS 连接小节完成：新增 1 文件、12 个用例并推送 main；引擎 runtime 提交 `effbcb279e3e8c1cd5683e908d5384d4079ba338`。WPS 已确认问题仅报告，未修改源码。


## 14. P9BI · 真实同步状态机与日历持久化（已编写，待执行）

- 新增 `apps/server/src/lexorder/notify/apps/sync-state.tests-b.test.ts`，9 个用例；P9BI 本轮合计 3 文件、31 个用例。
- 调用真实 sync、settings/OAuthVault、CalendarStore 与 SQLite。只替换平台 connector；openSqlite 包装保留真实数据库行为并登记句柄，逆序关闭后才恢复环境与删除临时目录。
- 覆盖 create→unchanged→update、待办已发送快照不自动重发、上海当地全天事件与截止日、原生日历只读、两案件回执与恢复隔离、uncertain 阻止重发并关联恢复、remote_missing 不自动重建、旧配置修订与密钥轮换、活动事项筛选。
- 前置取消不派发；在途取消/四分钟预算保留第一条写入的不确定回执并停止下个来源。使用手动 AbortController 和 deferred，不等待真实四分钟；finally 释放并 await 完成。
- 两位执行者交叉静态复核 `sync.ts` blob `837aa062a658ae12cfb3695056e7d15b61f79988` 与日历、类型、SQLite/OAuthVault 接口，没有新确认的源码缺陷。fetch 替身会拒绝任何意外联网；未运行测试。

### 进度追加

- 2026-12-07 · 企业应用同步小节完成：新增 1 文件、9 个用例并推送 main；WPS 连接提交 `8553109148c0d9a383d96c745696eca41964bf0d`。累计 18 个测试文件、240 个展开用例，均未运行。


## 15. P10W · 实际组件交互与取消回归（已编写，待执行）

- 新增 `apps/app/tests/lexorder-tests-b-workbench-interactions.test.tsx`，14 个展开用例；P10W 本轮合计 5 文件、60 个展开用例。
- happy-dom/createRoot/React act 挂载真实 CiteCheckWorkbench、引文详情、阅读器与既有 UI；只替换 workbench-client 边界和备注 650ms debounce。
- 覆盖案件/会话/服务器/凭据四类切换的初读取消及迟到成功隔离；迟到错误、卸载、核对运行的切案/卸载取消；备注自动保存边界、保存途中继续输入与串行修订续写。
- 覆盖 503 保存失败保留备注/标记并显式重试、409 修订冲突保稿且停止自动重试、按最新修订提交、换报告后旧失败草稿独立保留且不得套到新行。
- 两条 TESTSB-P10W-02 用例要求刷新/冲突重试读取在切案或卸载时被取消，静态预计在当前实现失败；统一 cleanup 有界完成合成 promise，不等待悬挂请求，不标记 skip/todo/failing。
- 静态复核公开 props、共享类型、控件标签、凭据 scope 身份与响应顺序。未运行测试、构建或类型检查；DOM 模拟不能替代真实桌面滚动/焦点及 Office 验收。

### TESTSB-P10W-02 · 刷新与冲突重试遗漏取消信号（仅报告，不改源码）

- 文件：`apps/app/src/lexorder/cite-check/workbench.tsx`，blob `8a154a91dbc29a5a919b6a18cf03fb0b5f1a32b2`。
- 证据：`reload()` 第 282 行及 `retry()` 第 316 行调用 `getCiteWorkbench(scope)`，未创建/传递本次读取的 AbortSignal；第 260–264 行卸载清理只能中止已有 initial-load/run controller。
- 触发：刷新或冲突后重试的读取仍在等待时切换案件、会话、服务器、凭据或卸载组件。后果：旧读取不被生命周期清理中止，可能继续等待；第 42–48 行的 scopeKey 组件重建和 mounted 检查仍能隔离旧结果，因此此处没有确认跨案件显示泄漏。
- 建议集成修复：把 reload/retry 的读取纳入现有取消生命周期并校验取消后的回写。本任务只补正确行为回归，不改生产代码。
- 对应测试名：`regression TESTSB-P10W-02: switching cases aborts an in-flight refresh read`；`regression TESTSB-P10W-02: unmount aborts an in-flight conflict-retry read`。两者当前 signal 为 undefined 的判断来自静态分析，未执行验证。

### 进度追加

- 2026-12-07 · 核引组件小节完成：新增 1 文件、14 个展开用例并推送 main；企业应用同步提交 `d0ea2a0cd422a7b6fe38c8c9af22c34e568186ab`。全部补测已编写：19 个测试文件、254 个展开用例，另有本报告；4 条回归因两项已确认源码缺口静态预计失败，全部测试未执行。


## 16. 最终交付与静态验收（2026-12-07）

**任务 LW-TESTS-B 的补测编写和分段推送完成：19 个新测试文件、254 个展开用例，以及本报告。执行次数为 0；本报告没有测试通过结论。**

| 范围 | 新测试文件 | 展开用例 | 主要补足 |
| --- | ---: | ---: | --- |
| P10W 核引工作屏 | 5 | 60 | 标记事务、正文定位、Word/Excel 导出、真实客户端与组件交互、修订/草稿、取消和 scope 隔离 |
| P10B 引擎运行与案件生命周期 | 3 | 48 | 建案绑定恢复、宿主配置/状态、真实 runtime、撤销/关闭/重登记和双案隔离 |
| P9BW WPS | 3 | 32 | 文档坐标、保存与路径、本机连接/凭据边界、响应头及正文超时 |
| P9BO OA | 2 | 16 | HTTP/HMAC/限额、取消/超时、双案绑定与同步失败隔离 |
| P9BI 企业应用 | 3 | 31 | 传输/令牌、三平台能力合同、真实同步回执与恢复/取消/预算 |
| 期限 cn-rules / CONTENTB / 2027 | 2 | 46 | 跨年、月末/闰年、随包调休、节假日顺延、到达日/届满日和案件回执 |
| STATUTES 部分废止原款号 | 1 | 21 | 多处废止间隙、原款/项定位、版本生效边界、历史歧义和缓存隔离 |
| **合计** | **19** | **254** | **全部已编写，全部未执行** |

### 最终文件清单

以下用例数由源码中的注册语句及参数化集合静态展开统计，不是测试 runner 输出。Git blob 已在 main 快照 `a81dfaf72694c2d5bddf740222b77bd748def311` 逐文件比对，19 项全部与本地候选一致。

| 新文件 | 展开用例数 | 已核对 Git blob |
| --- | ---: | --- |
| `apps/app/tests/lexorder-tests-b-workbench-client.test.ts` | 13 | `4787c03b5f1339b3c0a633d0af259b26e3493b3f` |
| `apps/app/tests/lexorder-tests-b-workbench-interactions.test.tsx` | 14 | `4c73791789badec53268c124be6c19f52027a92f` |
| `apps/app/tests/lexorder-tests-b-workbench-reader.test.tsx` | 9 | `9635b378b6cbdee59d320ff46c28dac8b62c2ba6` |
| `apps/app/tests/wps-document-adapter.tests-b.test.ts` | 15 | `987ebc26fe30d957e77fce62784a7ce2d89ec232` |
| `apps/app/tests/wps-document-path.tests-b.test.ts` | 5 | `93170fa09041973a2105a48db37739aa09febae8` |
| `apps/app/tests/wps-server-connection.tests-b.test.ts` | 12 | `d1eb7fba143bb207b188bc626564badd8146da6f` |
| `apps/server/src/lexorder/cite-check/statutes-tests-b.test.ts` | 21 | `bbb04b36a981019dd52f03beaa3106c4d478b8fb` |
| `apps/server/src/lexorder/cite-check/tests-b-marks.test.ts` | 11 | `eb0652e12718890582764b749cbdbe9c4f6879f3` |
| `apps/server/src/lexorder/cite-check/tests-b-workbench.test.ts` | 13 | `21b296ea075946cf64d7a04dd5a3ff0beb42ae53` |
| `apps/server/src/lexorder/deadlines/cn-periods-tests-b.test.ts` | 23 | `15160bc612c942d20bc8a30e548cfdfa8d658183` |
| `apps/server/src/lexorder/deadlines/service-tests-b.test.ts` | 23 | `1c7445b632d9c8ba068d3adaca9996c002785cda` |
| `apps/server/src/lexorder/engine/binding.tests-b.test.ts` | 13 | `59789eca428241f66ef5cae820307bc8c4d72f3c` |
| `apps/server/src/lexorder/engine/runtime.tests-b.test.ts` | 19 | `2e418d21340170b44890b019720bf168cf87be68` |
| `apps/server/src/lexorder/engine/status-config.tests-b.test.ts` | 16 | `cc36de07a5fa3b306b7819293e6f34ae472226b8` |
| `apps/server/src/lexorder/notify/apps/platform-contracts.tests-b.test.ts` | 10 | `08a2d030fc3af1acb29dbe88fa6addfb90faac39` |
| `apps/server/src/lexorder/notify/apps/sync-state.tests-b.test.ts` | 9 | `a6000933921ddf81af8c2d6fd613cc4a8d95ca83` |
| `apps/server/src/lexorder/notify/apps/transport-token.tests-b.test.ts` | 12 | `1f7710fb20d438f15c5a23cc292923183bc4cb15` |
| `apps/server/src/lexorder/oa/case-isolation.tests-b.test.ts` | 7 | `e143cd14314eddecb8773bcc5eb6fb9ac4502e64` |
| `apps/server/src/lexorder/oa/transport.tests-b.test.ts` | 9 | `4bb71a8e9b9a77879bd4f30d77dcd7b2be6ff3ac` |

### 源码问题与四条静态预期失败回归

| 问题 | 主动回归 | 当前静态结论 | 处理 |
| --- | --- | --- | --- |
| TESTSB-WPS-01 | `TESTSB-WPS-01: bootstrap JSON must remain within the connection deadline after response headers` | 响应头返回后计时器已清除，正文挂起不会按期拒绝 | 待源码修复；本任务未改生产文件 |
| TESTSB-WPS-01 | `TESTSB-WPS-01: session JSON must remain within the connection deadline after response headers` | 会话响应正文有同样缺口 | 待源码修复；本任务未改生产文件 |
| TESTSB-P10W-02 | `regression TESTSB-P10W-02: switching cases aborts an in-flight refresh read` | reload 未传信号，切案时没有可中止的刷新读取 | 待源码修复；本任务未改生产文件 |
| TESTSB-P10W-02 | `regression TESTSB-P10W-02: unmount aborts an in-flight conflict-retry read` | retry 未传信号，卸载未取消该读取 | 待源码修复；本任务未改生产文件 |

这四条用例表达所需正确行为，当前静态预计失败；其他 250 条同样未执行，没有宣称它们会通过。所有异步缺陷回归都安排有界收尾。最终文本扫描没有 test/it/describe 的 only、skip、todo、failing 注册标记。

### 静态验收范围与保留边界

- 已逐笔审查本任务截至补测完成的 15 次 GitHub 提交：第一笔新增报告；其余仅新增专属 tests-b 文件并追加本任务报告。未更改既有共享文件、生产源码、依赖、规则资源或测试配置。
- 直接在 main 分段提交，未新建分支/PR，未强推。更新引用使用期望父提交；main 并行变更时重新读取最新提交并保留其他执行者内容。
- 各源码审查仅读取相关片段和必要目录元数据，没有下载全仓快照。最终再次比对引擎 runtime/binding/host-config/status、核引服务/文书/标记、OA adapter/transport/settings、企业应用 sync、期限 cn-periods/service 的 13 个被测源码 blob，均与静态审查记录一致。
- 所有用例只使用合成案件、文书、凭据和平台返回；期限服务读取/复制当前随包公共资源。2027 日期回归固定仓库草案资料的语义，不代表另行确认其法律正确性。
- 未执行任何测试、测试集合收集、构建、类型检查、真实引擎、Office 操作或平台请求。提交消息均带 `[skip ci]`，没有手动派发 workflow。
- 后续运行仍须确认实际通过状态；真实 stdio/操作系统进程树、桌面交互、Office 原生宿主、真实 PDF 提取和三方平台联调没有被 mock/DOM 测试替代。

### 留给后续统一执行的命令（本次未运行）

在依赖已就绪的仓库根目录，按任务约定由 Zhang 统一批准后使用既有文件 worker runner。该 runner 隔离各文件的 globals/env/module mocks；server 自动加载既有 preload。命令仅选择本次新增文件：

```bash
pnpm exec node scripts/ci/run-tests.mjs server \
  src/lexorder/cite-check/statutes-tests-b.test.ts \
  src/lexorder/cite-check/tests-b-marks.test.ts \
  src/lexorder/cite-check/tests-b-workbench.test.ts \
  src/lexorder/deadlines/cn-periods-tests-b.test.ts \
  src/lexorder/deadlines/service-tests-b.test.ts \
  src/lexorder/engine/binding.tests-b.test.ts \
  src/lexorder/engine/runtime.tests-b.test.ts \
  src/lexorder/engine/status-config.tests-b.test.ts \
  src/lexorder/notify/apps/platform-contracts.tests-b.test.ts \
  src/lexorder/notify/apps/sync-state.tests-b.test.ts \
  src/lexorder/notify/apps/transport-token.tests-b.test.ts \
  src/lexorder/oa/case-isolation.tests-b.test.ts \
  src/lexorder/oa/transport.tests-b.test.ts
```

```bash
pnpm exec node scripts/ci/run-tests.mjs app \
  tests/lexorder-tests-b-workbench-client.test.ts \
  tests/lexorder-tests-b-workbench-interactions.test.tsx \
  tests/lexorder-tests-b-workbench-reader.test.tsx \
  tests/wps-document-adapter.tests-b.test.ts \
  tests/wps-document-path.tests-b.test.ts \
  tests/wps-server-connection.tests-b.test.ts
```

执行前应先处理上表两项源码问题，或在执行记录中明确保留这四条已知回归的实际失败结果。不要将它们 skip 或把缺陷行为改写为成功条件。最终验收再补充真实宿主/平台集成记录。

### 分段提交账本

下表记录补测代码完成前的全部 15 次成功 main 提交；本收尾报告提交由当前文件 Git 历史及最终交付回复给出。

| 序号 | 小节 | 提交 SHA |
| --- | --- | --- |
| 1 | 盘点报告 | [`38f86c9bdb23acb9cd446627b9f9c9f6aaba814d`](https://github.com/zaenzhang/Lexorder-lw/commit/38f86c9bdb23acb9cd446627b9f9c9f6aaba814d) |
| 2 | WPS 文档与路径 | [`81b1c07d0c8813d04b26f41d4e8170a63f60f3af`](https://github.com/zaenzhang/Lexorder-lw/commit/81b1c07d0c8813d04b26f41d4e8170a63f60f3af) |
| 3 | 期限 | [`4271da63f262bb3465aef8c85807d119f386f0b6`](https://github.com/zaenzhang/Lexorder-lw/commit/4271da63f262bb3465aef8c85807d119f386f0b6) |
| 4 | STATUTES | [`5e747af2bdba7c70dc5213f736a3b10de04ec494`](https://github.com/zaenzhang/Lexorder-lw/commit/5e747af2bdba7c70dc5213f736a3b10de04ec494) |
| 5 | 核引标记 | [`fddb4f1e8d8b35d61d963418d0c0ad263254a834`](https://github.com/zaenzhang/Lexorder-lw/commit/fddb4f1e8d8b35d61d963418d0c0ad263254a834) |
| 6 | OA | [`0933868eb152eef37cbc9b684e7d4291999ea69e`](https://github.com/zaenzhang/Lexorder-lw/commit/0933868eb152eef37cbc9b684e7d4291999ea69e) |
| 7 | 核引服务 | [`e0eec7edf63a1ab34ca5e8ec8fb82d7c46925cf5`](https://github.com/zaenzhang/Lexorder-lw/commit/e0eec7edf63a1ab34ca5e8ec8fb82d7c46925cf5) |
| 8 | 核引客户端/阅读器 | [`70b98c1399de45051d40f02fbbaa419176080e28`](https://github.com/zaenzhang/Lexorder-lw/commit/70b98c1399de45051d40f02fbbaa419176080e28) |
| 9 | 企业应用传输/令牌 | [`0bd6d429a176cff731123a6098aed94d10943877`](https://github.com/zaenzhang/Lexorder-lw/commit/0bd6d429a176cff731123a6098aed94d10943877) |
| 10 | 引擎绑定/配置 | [`da77b04ef6eac806aeda83be01aaa25c3c59cb8f`](https://github.com/zaenzhang/Lexorder-lw/commit/da77b04ef6eac806aeda83be01aaa25c3c59cb8f) |
| 11 | 三平台合同 | [`03b91fccc70688d84d92f669389917dc03b56f16`](https://github.com/zaenzhang/Lexorder-lw/commit/03b91fccc70688d84d92f669389917dc03b56f16) |
| 12 | 引擎运行时 | [`effbcb279e3e8c1cd5683e908d5384d4079ba338`](https://github.com/zaenzhang/Lexorder-lw/commit/effbcb279e3e8c1cd5683e908d5384d4079ba338) |
| 13 | WPS 连接/正文超时 | [`8553109148c0d9a383d96c745696eca41964bf0d`](https://github.com/zaenzhang/Lexorder-lw/commit/8553109148c0d9a383d96c745696eca41964bf0d) |
| 14 | 企业应用真实同步 | [`d0ea2a0cd422a7b6fe38c8c9af22c34e568186ab`](https://github.com/zaenzhang/Lexorder-lw/commit/d0ea2a0cd422a7b6fe38c8c9af22c34e568186ab) |
| 15 | 核引组件交互 | [`a81dfaf72694c2d5bddf740222b77bd748def311`](https://github.com/zaenzhang/Lexorder-lw/commit/a81dfaf72694c2d5bddf740222b77bd748def311) |

### 最终进度

- 2026-12-07 · 七个任务范围均完成盘点、补测、静态复核和分段推送；代码终点 `a81dfaf72694c2d5bddf740222b77bd748def311`。本次仅追加完整交付清单、缺陷回归说明、待执行命令和提交账本。
- **完成结论：测试补充任务完成；运行验收尚未进行。两项源码问题已报告，生产代码未改。**
