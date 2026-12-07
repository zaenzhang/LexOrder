# LW-REVIEW-B5 · 第五轮代码审查

## 1. 审查边界与状态

- 任务：`docs/lexorder/dispatch/batch7/full-REVIEWB5.md`；仓库 `zaenzhang/Lexorder-lw`，分支 `main`。
- 日期：2026-12-07（Europe/Budapest）。
- 起点（不含）：`c686b91421cc3d76a27254e8dd291b8d4369a754`。
- 初始审查快照：`f6ade821f4c89a04dfc490676a029c0603512550`。本报告中的源码证据使用完整提交 SHA 固定；报告自身提交不作为新增功能。
- 当前状态：已完成全部指定范围及期间新增集成补查；最终问题分级、增量截止和验证边界见第 1.2、8、9 节。
- 方法：GitHub 插件读取提交变更和必要的调用链片段；不取得整个仓库快照，不修改应用代码或既有共享文件。只新增本报告并分段追加更新；直接提交到 main，不建分支、不开 PR。
- 规则：已读取 `AGENTS.md` 和 `registration-points.md` 的总则及本范围接入登记。仅使用源码与合成场景进行静态复核，不运行构建、测试套件、真实邮箱/OA/IM 或引擎。原集成报告中的测试结果不算本轮执行结果。

### 1.1 初始提交范围

`c686b91..f6ade82` 共 14 个提交，其中以下 9 项为指定集成/修复（P10S 为独立样例交接复核）。

| 包/事项 | 固定提交 | 本轮核查重点 |
| --- | --- | --- |
| P10W | `6dfdef78091e2cb552b0ce0c8ae00931c99ee702` | 核引工作屏、路由/工具、三语、案件/会话隔离、长请求。 |
| P10S | `6870d02b52293a7ba66a51658a00779548f2ea0f` | 独立样例交接与实际入口边界。 |
| P10B | `165de923e203da9e899216180da6b278c78c93fa` | 引擎连接、生命周期、工具和重建。 |
| P9BW | `7c1828d3b3541177de856becf62351fb0d1fca7a` | WPS 构建/静态托管与宿主调用。 |
| P9BO | `34b75f2e6431105bbea713b6c633ac2ce28c1055` | OA 路由、同步、取消/超时与目的地。 |
| P9BI | `e6394824660f7f0876c32fb8c033fe42c14ab048` | 企业自建应用、案件同步/入卷与数据去向。 |
| 日历草稿、B4-01 | `46c32cae4be190baa9ace855d2048ce98db1cc87` | 草稿状态/写入、两层版本、附件来源与旧派生迁移。 |
| CONTENTB | `05b3ac694ed8773d7e16ba75df532a9d88ec9f77` | 增量期限加载、冲突/错误诊断与帮助接入。 |
| STATUTES | `45d7fc62bd09f49eba1f761c57e72eaafb3f582d` | 原款号、部分废止、历史匹配与元数据传播。 |

其余初始提交为 INT5 续接任务单（`5319b7b`）、两次复验记录（`8a9adb2`、`ea4c924`）及 batch7 任务单（`184d7b3`、`f6ade82`）；它们不改变应用运行代码。后续新增集成/修复将单独记录覆盖。

### 1.2 最终结论

**审查已完成。未解决问题：P0 = 0，P1 = 1，P2 = 1。** 初始九项及期间新到的四项 INT7 集成记录均已覆盖；最终 main 截止为 `a78506b4dea31775f567b91478c1dae07bdac87b`（2026-12-07 05:52:48，Europe/Budapest）。初始快照之后未改变本报告引用的生产运行代码。

| 编号 | 级别 | 归属 | 结论 |
| --- | --- | --- | --- |
| B5-01 | P1 | P10B / 165de923 | 原生 MCP 去重函数被设置列表复用，已安装引擎连接器的配置详情失去入口；详见第 5 节。 |
| B5-02 | P2 | P10B / 165de923 | 长业务调用与状态读取共用单案队列，而状态请求仍为 10 秒预算；最终错误状态丢弃已知状态并禁用开关。 |

B4-01 的原字节误标、旧派生复用触发链已在源码层面关闭。期间新增 `db2455c` 已同步 B4-02 的三组指南/帮助副本，文档矛盾亦完成静态关闭。其他本轮范围未确认新的独立 P0/P1/P2，不代表真实引擎、Office、邮箱或企业平台已通过运行验收。

## 2. 日历草稿与 B4-01 复核

归属提交：`46c32cae4be190baa9ace855d2048ce98db1cc87`。下列源码均固定到初始快照 `f6ade821f4c89a04dfc490676a029c0603512550`。

### 2.1 日历草稿恢复：静态调用链闭合

- [apps/server/src/routes/calendar.ts:50–59](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/calendar.ts#L50-L59) 的公共包装对 GET/POST 分别校验 viewer/collaborator、写权限、案件解析和日历可见性；新路由沿用包装，写入成功后沿用变更通知。
- [apps/server/src/routes/calendar.ts:126–137](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/calendar.ts#L126-L137) 校验提交的会话归属，在草稿 metadata/artifact 两把有序锁内读取草稿、核对 workspaceId 和 draftRevision，再调用既有日历存储。
- [apps/server/src/email-drafts/store.ts:18–36](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/email-drafts/store.ts#L18-L36) 将草稿路径限制在当前案件；[apps/server/src/email-drafts/store.ts:135–148](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/email-drafts/store.ts#L135-L148) 的草稿编辑使用同一对文件锁。[apps/server/src/file-write-lock.ts:17–37](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/file-write-lock.ts#L17-L37) 按规范路径排序串行化；readDraft 本身不再次取锁，因此该恢复没有新增锁重入。
- [apps/server/src/calendar/store.ts:48–73](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/calendar/store.ts#L48-L73) 按当前案件和草稿 UID 找已有事件，校验 calendarRevision、拒绝更新已删除事件，并沿用 SQLite 写入时的版本校验。新接口不是另起一份日历存储。
- [apps/app/src/components/chat/calendar-event-draft-card.tsx:37–108](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/components/chat/calendar-event-draft-card.tsx#L37-L108) 的卡片先保存待编辑草稿，再提交该草稿修订及已读取的日历修订；返回的 item/savedRevision 与新路由吻合。日历 409 会触发重新读取，未见新增的无条件覆盖或跨案写入路径。

已阅读新增 `calendar/draft-routes.test.ts` 的保存、两层版本冲突、权限/可见性/案件/会话边界、并发首次保存、删除状态及中国时区场景。**本轮没有执行这些测试；没有把测试源码当作运行通过证据。** 本小节未确认新的 P0/P1/P2。

### 2.2 B4-01：源码层面关闭

原问题是 PostalMime 已规范化日历 MIME 内容，但二进制返回值仍被声明为原附件字节，且同一 v2 派生结果会被继续复用。本次修改覆盖了生成、显示、历史提示和重新提取四段路径：

| 核查点 | 固定源码证据 | 判定 |
| --- | --- | --- |
| MIME 分类与二进制返回 | [packages/lexorder-mail-mcp/src/parse-source.ts:35–56](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/parse-source.ts#L35-L56) | 按 MIME（忽略大小写及参数）识别 text/calendar、application/ics；ArrayBuffer/Uint8Array 也标 converted，不再只依赖 string 类型。普通 application/octet-stream 不因 .ics 文件名被误标。 |
| IMAP/MCP 与 EML 共用实现 | [packages/lexorder-mail-mcp/src/client.ts:112–127](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/client.ts#L112-L127)；[apps/server/src/lexorder/mail/import.ts:74–102](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/import.ts#L74-L102) | 两条解析链均调用 attachmentBytes；返回状态/名称和解析说明指向实际转换副本。runtime 的叶导出继续覆盖此 helper。 |
| 派生版本升级 | [packages/lexorder-mail-mcp/src/parse-source.ts:6–7](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/parse-source.ts#L6-L7)；[apps/server/src/lexorder/mail/materials.ts:200–218](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/materials.ts#L200-L218) | v3 进入 importId 哈希，新派生目录不会命中旧 v2 结果；相同 v3 重提取仍复用现有目录，不覆盖人工编辑。 |
| 旧 v2 日历来源提示 | [apps/server/src/lexorder/mail/materials.ts:142–181](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/materials.ts#L142-L181) | 旧版本 importId 与附件 MIME 同时识别；历史列表标 legacy，读取投影删除笼统原字节声明、标明待核并引导重提取，不改历史文件和摘要。 |
| 原信和历史材料保护 | [apps/server/src/lexorder/mail/import.ts:112–147](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/import.ts#L112-L147) | 仅从本案已保存 EML 重提取，校验路径、大小、SHA-256 与原 sourceHash；旧 importId 传入新版本来源链。 |

新增解析测试包含两种日历 MIME、CRLF/末尾换行、非 UTF-8 字符、普通二进制附件、参数/大小写及 string 回退；导入测试包含旧 v2 投影、两代目录与人工编辑不变、重复重提取。测试文件已静态阅读，未运行。

**关闭口径：B4-01 的原触发链已在源码层面处理，可从本轮待修清单移除；本报告不替代真实邮箱、实际 EML 样本或发行包运行验收。** 旧目录中的历史解析说明按保留历史字节的设计不被原地改写，界面投影与新 v3 说明负责明确区分。

## 3. P10W 与 P10S

### 3.1 P10W 核引工作屏：接线闭合，未确认新增缺陷

归属：`6dfdef78091e2cb552b0ce0c8ae00931c99ee702`。已对照 `INTEGRATION-P10W.md`、提交 diff 及必要叶模块；以下证据固定到 `f6ade821f4c89a04dfc490676a029c0603512550`。

- [apps/server/src/routes/lexorder.ts:598–665](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/lexorder.ts#L598-L665) 复用同案件、同会话校验，接入读取/运行/逐行标记/导出；标记来源由认证上下文决定，运行和标记成功后发出同步通知。
- [apps/server/src/lexorder/cite-check/workbench-service.ts:28–47](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/workbench-service.ts#L28-L47)、[apps/server/src/lexorder/cite-check/workbench-service.ts:89–187](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/workbench-service.ts#L89-L187) 与 [apps/server/src/lexorder/cite-check/marks.ts:151–184](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/marks.ts#L151-L184) 对会话路径、当前 documentId/reportId、行修订及有序文件锁做一致核对；导出不绕过当前文书和标记身份。
- [apps/server/src/opencode-plugins/lexorder-tools.ts:479–527](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/opencode-plugins/lexorder-tools.ts#L479-L527) 接入读取和标记两个工具：读取支持摘要/分页，标记传入 expectedRevision，均使用当前工具上下文定位案件和会话。
- [apps/app/src/lexorder/cite-check/workbench.tsx:41–46](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/cite-check/workbench.tsx#L41-L46) 的界面 scope 包含服务器、凭据、案件和会话；workbench-client 与共享请求器保留取消信号，运行/导出不被通用 10 秒预算提前终止。
- 类型出口、workbench-schema 运行时 bundle、119 个键的 zh/en/de 注册和占位符对应；[apps/server/src/lexorder/sync.ts:15–26](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/sync.ts#L15-L26)、[apps/server/src/lexorder/sync.ts:67–102](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/sync.ts#L67-L102) 的 metadata 范围包括工作屏和标记文件。

P10W 结果继续明确为 `source: ts`。P10B 可选引擎连接不会把这些结果自动升级成 Rust 结果；本轮未将二者混同。只阅读既有相关测试断言，没有运行核引、导出或 UI。

### 3.2 P10S 独立样例交接：无产品接点漏接

归属：`6870d02b52293a7ba66a51658a00779548f2ea0f`。该提交只给 INT4 报告增加两行验收记录，没有修改样本、预期或脚本。[docs/lexorder/integration/INTEGRATION-P10S.md:3–31](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/docs/lexorder/integration/INTEGRATION-P10S.md#L3-L31) 明确该包没有产品路由、工具和构建接点，脚本由维护人员手工运行。因此不把“没有自动注册样本脚本”作为产品漏接，也不把已有报告中的样本核对数量解释为本轮已执行样本。本节未确认新增 P0/P1/P2。

## 4. P9BW 与 P9BO

### 4.1 P9BW：WPS 接点与交接契约一致

归属：`7c1828d3b3541177de856becf62351fb0d1fca7a`。已对照 INTEGRATION-P9BW 与实际 build/托管/宿主调用路径，未确认新增 P0/P1/P2。

- `apps/app/package.json` 先构建 Word 再构建 WPS，WPS 独立 build/dev/typecheck 脚本存在。[apps/app/src/lexorder/wps-addin/vite.config.ts:24–44](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/vite.config.ts#L24-L44) 把 WPS 输出放在 `dist-word-addin/wps`，清单复制与输出目录相符，不清空 Word 根产物。
- [apps/server/src/word-addin.ts:508–529](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/word-addin.ts#L508-L529) 保留 Word 原行为；WPS 根使用 308 补斜杠并映射自己的 index，WPS 缺失路径不再落入 Word SPA 回退。
- [apps/app/src/lexorder/wps-addin/server-connection.ts:32–73](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/server-connection.ts#L32-L73) 复用既有 bootstrap/session 协议，连接码不持久保存，启动 fragment 被消费移除。
- [apps/app/src/lexorder/wps-addin/document-path.ts:21–52](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/document-path.ts#L21-L52) 优先使用内容根并校验所选案件；面板 scope 与生命周期防止旧案件/卸载后的结果继续操作当前宿主。[apps/app/src/lexorder/wps-addin/wps.ts:123–169](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/wps.ts#L123-L169) 定位前复核文档身份、正文快照和原生 Range 文本。
- 本包约定叶面板中文文案，不新增公共三语词条；共享入口、帮助和屏幕登记与合同相符。

上述为静态接线和调用链结论；未运行真实 WPS、部署清单、字体或原生 API 兼容性验收，也未运行新增测试。

### 4.2 P9BO：OA 实例、同步与取消链闭合

归属：`34b75f2e6431105bbea713b6c633ac2ce28c1055`。已对照 INTEGRATION-P9BO，未确认新增 P0/P1/P2。

- [apps/server/src/server.ts:1028–1052](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1028-L1052) 创建一个 adapter，路由与原分钟回调共享实例；[apps/server/src/lexorder/oa/routes.ts:23–51](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/routes.ts#L23-L51) 覆盖 settings GET/PUT、mappings、history、conflicts、unmatched、push、pull、bind、resolve。它沿用 host/owner 边界，契约没有要求助手凭据或全所自动同步工具。
- [apps/server/src/lexorder/oa/adapter.ts:66–140](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/adapter.ts#L66-L140) 以 operation 锁、配置 generation、活动 AbortController 与 revision/connection-key 使旧队列失效。合并/冲突解决使用与 matter store 一致的事实文件锁，并在锁内重读案件和工作区路径；已关联编号冲突不会静默改绑他案。
- [apps/server/src/lexorder/oa/adapter.ts:313–374](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/adapter.ts#L313-L374) 先规划整批匹配，重复目标进入待关联；单案失败及部分成功有显式结果。
- [apps/server/src/lexorder/oa/scheduler.ts:115–145](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/scheduler.ts#L115-L145) 的后台任务有 running/finally 防重入；[apps/server/src/scheduled-tasks/runner.ts:41–61](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/scheduled-tasks/runner.ts#L41-L61) 提供的是整个 runner 的停止信号，回调返回不会立即取消 OA，同一 stop 能中止在途请求。
- [apps/app/src/app/lib/legalwork-server.ts:1769–1788](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/app/lib/legalwork-server.ts#L1769-L1788) 对 push/pull/bind/resolve 四类操作使用无限制客户端等待并保留调用方 AbortSignal；[apps/server/src/lexorder/oa/transport.ts:76–107](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/transport.ts#L76-L107) 的单次请求预算仍覆盖响应体读取。设置页实际提供取消，提示也说明远端已执行的操作不会因此回滚。
- 类型出口、运行时 schema bundle、两份映射资源复制、设置入口和 OA 目的地投影均存在；读取目的地失败展示 unknown。标题/说明各有 zh/en/de 注册，未用缺省“未配置”吞掉错误。

已排除：第二个 timer/adapter、bind/resolve 漏设长请求、scheduler 回调返回即取消、映射 JSON 只留在源码等疑点。通用 OA 没有服务端条件写入时的 GET→write 窗口是已说明的能力边界，本轮没有把它误报为新集成缺陷。已阅读相关测试源码，未运行 OA 或测试。

## 5. P10B：已确认的两项问题

本节归属提交均为 `165de923e203da9e899216180da6b278c78c93fa`（P10B 集成，包含所采用交接片段的调用方影响）。证据固定到 `f6ade821f4c89a04dfc490676a029c0603512550`。以下是静态调用链可确定的问题，未声称运行现场复现。

### B5-01 / P1：引擎去重投影同时移除了设置界面的连接器

**问题位置：** [apps/server/src/mcp.ts:65–70](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/mcp.ts#L65-L70)。

| 证据位置 | 代码事实 |
| --- | --- |
| [apps/server/src/mcp.ts:65–70](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/mcp.ts#L65-L70) | runtimeMcpMapForWorkspace 改为返回引擎连接器过滤后的投影。 |
| [apps/server/src/lexorder/engine/runtime.ts:501–511](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/runtime.ts#L501-L511) | projectConnectors 从返回映射中删除已识别的 state.names；持久化记录仍在。 |
| [apps/server/src/mcp.ts:173–210](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/mcp.ts#L173-L210) | listMcp 也用该已过滤映射生成托管连接器配置行，引擎行由此消失。 |
| [apps/server/src/mcp.ts:218–249](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/mcp.ts#L218-L249) | listMcpDisplay 的 stored/owned 都来自过滤后的集合，原生旧投影及末尾补齐逻辑都不能恢复该配置行。 |
| [apps/app/src/react-app/domains/connections/native-mcp.ts:27–33](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/react-app/domains/connections/native-mcp.ts#L27-L33) | 常规 LegalWork 配置列表消费 server.listMcp 返回值。 |
| [apps/app/src/react-app/domains/settings/pages/plugin-details-dialog.tsx:74–76](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/react-app/domains/settings/pages/plugin-details-dialog.tsx#L74-L76)；[apps/app/src/react-app/shell/settings-route.tsx:2297–2300](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/react-app/shell/settings-route.tsx#L2297-L2300) | 已安装插件的连接器详情复用 McpView 的 detailsOnly 模式。 |
| [apps/app/src/react-app/domains/settings/pages/mcp-view.tsx:433–438](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/react-app/domains/settings/pages/mcp-view.tsx#L433-L438) | 详情从 mcpServers 查找安装名称；找不到即显示 plugin_details.unavailable，没有配置表单。 |

**触发步骤与影响：**

1. 在一个合成案件中导入可被宿主识别的项目引擎包（绝对 lexorder/lexorder.exe 程序路径与绝对 PLUGIN_ROOT 已存在），资源目录或可选执行配置仍待维护。
2. 刷新连接器配置列表，再从已安装插件详情打开该 MCP 组件。
3. 本应能维护的连接器被过滤，详情显示不可用；用户无法沿既有界面补齐四个资源目录或维护 Goose/模型执行组。

已完整配置的引擎仍可能运行；本问题不等于数据库记录被删除，也不等于所有引擎启动都失败。P1 的依据是首次配置和后续维护的正常产品入口被阻断。

**建议修法：** 将“持久化配置列表”与“原生 OpenCode 执行投影”分开。listMcp/listMcpDisplay 保留宿主管理的引擎配置行，并展示其宿主状态；原生配置生成、热添加和恢复继续过滤同一个引擎，避免双启。INTEGRATION-P10B 的 4.2 节虽然给出了同一替换语句，也承诺设置保持上游行为，应一并修正这份交接片段的调用范围。

**建议回归：** 使用已安装引擎包的合成记录验证配置列表与插件详情仍含该连接器，同时验证原生 OpenCode 配置/恢复映射不含该连接器；再验证通过配置表单更新资源目录后宿主读取到新配置。现有“过滤能防双启”断言不能替代这组双向覆盖。

### B5-02 / P2：长引擎调用阻塞状态轮询，忙碌被显示为读取失败

**问题位置：** [apps/app/src/app/lib/legalwork-server.ts:1773–1775](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/app/lib/legalwork-server.ts#L1773-L1775) 的超时接线与 [apps/app/src/lexorder/engine-status.tsx:33–40](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/engine-status.tsx#L33-L40) 的状态处理。

| 证据位置 | 代码事实 |
| --- | --- |
| [apps/server/src/lexorder/engine/runtime.ts:107–137](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/runtime.ts#L107-L137) | 单案件队列的锁覆盖完整异步 operation。 |
| [apps/server/src/lexorder/engine/runtime.ts:365–387](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/runtime.ts#L365-L387) | readStatus 与 callTool 都进入该队列；业务请求等待引擎返回期间一直持有队列位置。 |
| [apps/app/src/lexorder/engine-client.ts:13–14](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/engine-client.ts#L13-L14) | 状态请求没有单独设置 timeoutMs。 |
| [apps/app/src/app/lib/legalwork-server.ts:1414–1414](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/app/lib/legalwork-server.ts#L1414-L1414)；[apps/app/src/app/lib/legalwork-server.ts:1523–1536](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/app/lib/legalwork-server.ts#L1523-L1536) | 状态请求因此使用通用 10 秒预算。 |
| [apps/app/src/app/lib/legalwork-server.ts:1773–1775](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/app/lib/legalwork-server.ts#L1773-L1775) | 本次只给 case/call/rebuild 180 秒预算，不包括 status。 |
| [apps/app/src/lexorder/engine-status.tsx:33–63](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/engine-status.tsx#L33-L63) | 每 5 秒轮询，查询进入错误状态后舍弃旧 status；无 status 时禁用开启/关闭开关并显示读取失败。 |

**触发与影响：** 同案合法业务调用执行 60–120 秒时，状态读取排在业务调用后面，单次等待超过 10 秒就被客户端中止。持续长操作使状态请求进入最终错误状态后（可能先经历查询重试），正常运行显示“读取引擎状态失败”，且用户此时不能从该开关关闭引擎。不是每次请求刚超过 10 秒就立即显示最终错误；问题发生于持续长任务和最终错误状态。

**建议修法：** 状态应读取一致的只读快照，避免排在业务执行队列后，并让忙态仍可关闭引擎。若先做最小修复，应统一状态请求的等待策略，保留明确标识时间的已知开关状态/忙态，避免把排队等同于连接故障。仅拉长业务 call 预算不足以修复状态轮询。

**建议回归：** 用受控 Promise 阻塞合成 callTool，再发状态读取并模拟轮询重试；确认状态可呈现忙碌、没有假故障，关闭仍可调用并回收连接。无需真实模型或案件材料。

### 5.3 其余 P10B 接点与边界

已核查六路由、三个工具、当前案件限制、正常 stdio 唯一持有、配置生成及热恢复投影、移除前 revokeCase、登记成功后 registerCase、退出 closeAll、案卷身份绑定、错误传播及六个引擎入口词条；除上述两项外未确认独立新增缺陷。真正引擎协议、Windows Job、模型执行仍需独立运行验收。本报告没有新增门禁、确认弹窗或业务白名单。

## 6. CONTENTB 与 STATUTES

### 6.1 CONTENTB：期限增量加载与帮助接入完成

归属：`05b3ac694ed8773d7e16ba75df532a9d88ec9f77`。已对照 INTEGRATION-CONTENTB 的加载契约及本次提交的全部改动，未确认新增 P0/P1/P2。

- [apps/server/src/lexorder/deadlines/service.ts:33–49](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/deadlines/service.ts#L33-L49) 复用原规则 schema 并校验每张表内部编号唯一；[apps/server/src/lexorder/deadlines/service.ts:124–174](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/deadlines/service.ts#L124-L174) 读取原表与八条增量，原表优先，跨表重复编号跳过并输出诊断。
- [apps/server/src/lexorder/deadlines/service.ts:105–113](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/deadlines/service.ts#L105-L113) 对缺文件/非法 JSON 提供可见降级；增量无效不丢弃有效原表，原表无效也不会借增量伪装成完整资源。版本串、notes、issues 和日历沿原返回接口传播。
- [apps/server/src/lexorder/deadlines/service.ts:187–214](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/deadlines/service.ts#L187-L214) 从合并后 rules 选规则；[apps/server/src/lexorder/deadlines/service.ts:256–304](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/deadlines/service.ts#L256-L304) 沿用原计算、适用说明、版本/日历来源与回执路径。未新增路由、计算核心或暗中改写法律期间。
- 实际增量数据仍为 draft，使用既有日/月计算与参数形状。新增测试源码覆盖 48+8、增量可计算、缺失/非法降级、重复优先级及主表不可用；本轮仅阅读这些断言，没有运行，也未重认证期限实体法律适用。
- cn-legal-drafting 的程序和身份核对提示、legalwork-help 主题以及中文起草指南/帮助副本相互对应。交接单曾引用 README 入口，实际仓库使用既有 00-index；该索引已登记程序文书指南，本轮没有把文件名的历史差异报成漏接。模板继续由原目录扫描，无新硬编码枚举要求。

### 6.2 STATUTES：原款号、废止与历史匹配语义闭合

归属：`45d7fc62bd09f49eba1f761c57e72eaafb3f582d`。已对照 INTEGRATION-STATUTES，未确认新增 P0/P1/P2。

| 核查点 | 固定源码证据与结论 |
| --- | --- |
| 映射不被 schema 剥离 | [apps/server/src/lexorder/cite-check/verify.ts:39–48](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/verify.ts#L39-L48) 显式声明款号映射和废止记录，并用于 Article/statuteSchema。 |
| 映射完整性 | [apps/server/src/lexorder/cite-check/verify.ts:258–301](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/verify.ts#L258-L301) 结合正整数 schema，检查双向唯一、完整覆盖、位置越界和废止冲突；按原款号查现存位置，未映射时不退回数组下标。 |
| 实际资源 | [apps/server/resources/lexorder/statutes/劳动争议解释（一）.json:308–339](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/resources/lexorder/statutes/劳动争议解释（一）.json#L308-L339) 的一个现存正文款映射到原第二款，原第一款单独列在废止元数据中。代码不把现存位置误称第一款。 |
| 已废止款与无引文 | [apps/server/src/lexorder/cite-check/verify.ts:278–287](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/verify.ts#L278-L287) 返回明确废止说明和不可比较范围；[apps/server/src/lexorder/cite-check/verify.ts:490–492](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/verify.ts#L490-L492) 无引文时也会运行款级定位，保留 not_quoted 与整条 found 的既有契约。 |
| 历史引文 | [apps/server/src/lexorder/cite-check/verify.ts:508–533](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/verify.ts#L508-L533) 合并历史回退前的 scopeNotes，并按真正匹配到的版本计算 status/asOfStatus；文字匹配不被等同为所选日期有效。 |
| 通用法条查询 | [apps/server/src/lexorder/statute-library.ts:21–55](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/statute-library.ts#L21-L55) 保留 draft、汇编来源/日期、notes、款映射与废止字段；[apps/server/src/lexorder/statute-library.ts:125–145](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/statute-library.ts#L125-L145) 的查询返回携带这些字段，既有路由与工具原样传递。 |

已阅读相关测试源码：实际随包数据、旧款/错款/无引文、历史回退、普通款项、映射异常、重复废止及通用查询。未运行测试。通用库仍是整条查询接口，没有宣称新增款号 API；未收录的完整旧版也不会由本次修复自动生成。本节核查代码与数据合同，不代替法源现行性或案件适用性核验。

## 7. P9BI 与三语注册

### 7.1 P9BI：七路由、案件边界与请求预算闭合

归属：`e6394824660f7f0876c32fb8c033fe42c14ab048`。已对照 INTEGRATION-P9BI、完整接线 diff 和相关调用链，未确认新增 P0/P1/P2。

- [apps/server/src/lexorder/notify/apps/routes.ts:25–77](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/routes.ts#L25-L77) 注册七条端点，沿用 host-token/owner/host actor、32 KiB 请求限制、只读模式和可见案件解析；不接收客户端目录。[apps/server/src/server.ts:1257–1278](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1257-L1278) 的真实认证路径与这些 handler 条件相符。路由聚合、设置和案件首页、类型出口均已挂载；未加助手工具符合本包合同。
- [apps/server/src/lexorder/notify/apps/store.ts:27–85](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/store.ts#L27-L85) 将配置保存在既有 vault 独立条目，公开投影剔除 Secret；设置锁内核对 revision，损坏配置报错而非当新配置覆盖。vault 自身的锁保留其他条目。
- [apps/server/src/lexorder/notify/apps/sync.ts:106–201](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/sync.ts#L106-L201) 在同案锁内记录 pending→sent/uncertain，外发前再核配置 revision；不确定状态不自动重发。[apps/server/src/lexorder/notify/apps/sync.ts:209–237](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/sync.ts#L209-L237) 的恢复使用相同案件/目标身份。源身份包含案件和原始事项，目标身份区分应用、操作及接收目标。
- [apps/server/src/lexorder/notify/apps/materials.ts:75–82](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/materials.ts#L75-L82)、[apps/server/src/lexorder/notify/apps/materials.ts:197–310](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/materials.ts#L197-L310) 将群快照绑定到配置位置、案件 ID、两个根目录、平台和设置修订；导入再次验证绑定/时效，复用前校验来源摘要和整理稿，完整暂存后原子发布。浏览器回传快照 ID，不能回传正文替代平台内容。
- [apps/app/src/lexorder/notify/apps-section.tsx:258–259](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/notify/apps-section.tsx#L258-L259)、[apps/app/src/lexorder/notify/apps-section.tsx:462–469](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/notify/apps-section.tsx#L462-L469) 的组件 scope 包含服务器/凭据/案件；卸载取消且异步回写检查 signal，设置冲突保留编辑。
- [apps/app/src/lexorder/notify/apps-client.ts:65–96](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/notify/apps-client.ts#L65-L96) 给同步 300 秒、预览/导入 45 秒并传 signal；共享 wrapper 公开 timeoutMs 后没有被其他长请求分支覆盖。服务端批次 240 秒、单平台请求 15 秒，响应体和重试有既有边界。
- 只读目的地投影返回三平台的认证/API 六个稳定目标；不取令牌、不联络平台，也不展示 Secret。配置读取失败保留 unknown，未伪装成未配置。

排除的疑点：日历来源提供本案完整 items，不只是 deadlines；主服务器的 120 秒设置在 Bun 对在途请求关闭超时，Node 仅用于 keep-alive，不能据此认定 240 秒同步被截断。平台不支持的动作返回 unsupported，没有假成功。上述线程锁均指仓库现有单进程串行化，不宣称跨进程事务。

已阅读服务端集成测试和客户端请求测试；其 mock 范围包括平台/批次边界，不能当作三个真实租户的端到端验收。本轮未运行测试或真实平台请求。

### 7.2 本范围新增共享词条

对初始比较中的全部新增词条做键集合和占位符对照，每种语言共 **146 个唯一新键**；zh/en/de 的键集合和参数集合一致。

| 前缀 | zh | en | de |
| --- | ---: | ---: | ---: |
| lexorder.cite_workbench.* | 119 | 119 | 119 |
| lexorder.engine.* | 6 | 6 | 6 |
| lexorder.oa.* | 2 | 2 | 2 |
| lexorder.im_apps.* | 19 | 19 | 19 |
| 合计 | 146 | 146 | 146 |

证据为固定快照的 `apps/app/src/i18n/locales/{zh,en,de}.ts` 与 `c686b91..f6ade82` 变更。P10W 另与 workbench-copy 的 119 键对照；P9BI 的 {platform} 参数一致。此结论只说明本批交接要求的共享词条齐全，不代表所有叶面板已翻译；WPS 和企业应用的既有中文说明保留其交付边界，未被计为新漏键。

## 8. 审查期间新增提交的补查

本节先固定到 `61210a9820e963170874f81ee478fda059e46722`（main，包含本报告阶段 7）。已比对初始快照之后的全部新增路径，并对新到的两项 INT7 集成记录逐提交补查。

| 新到集成提交 | 实际变动与复核结论 |
| --- | --- |
| [4e9f1d0e03949b988c86484216f290172d5a5af0](https://github.com/zaenzhang/Lexorder-lw/commit/4e9f1d0e03949b988c86484216f290172d5a5af0) / FIXB2 | 只修改邮件指南、对应帮助副本、接入点和 INT4 记录。已读取完整提交 diff 及第 17 章相关段落：日期不补时区、一般附件来源、日历转换、v2 提示和重新提取说明与本报告第 2 节核过的实际路径一致；未修改运行代码。没有新增问题，B4-01 的源码关闭结论不变。 |
| [1086b54f61d0ce9845d5d3946085f6831b87f892](https://github.com/zaenzhang/Lexorder-lw/commit/1086b54f61d0ce9845d5d3946085f6831b87f892) / FIXB3E | 只给 INT4 报告增加复核记录。revokeCase/registerCase/closeAll 的顺序与原集成一致；补读 host-config 的 host 角色、creationTarget 及成组可选执行配置后，未见新增陈述矛盾。该提交没有修复 B5-01/B5-02，“无该包共享接线遗漏”限于 FIXB3E 的生命周期接点。 |

该截点其他并行新增为 INT7 任务单、B5/SEC/UI/DOCS/BRAND 及测试报告和测试文件。新增产品测试涵盖 P8 收费、WPS 文档边界、仲裁引用及统一法域 writer；它们不改变生产调用链。本轮已按提交路径识别，未运行，也不借其他任务报告中的结论替代本轮代码证据。截止该点未出现新的生产 TypeScript/桌面运行时修改。

最后一段 main 增量已核对，见第 8.1 节。

### 8.1 最终追加覆盖与截止点

| 追加集成提交 | 核查结果 |
| --- | --- |
| [9f9b70b44bc84a1bd470b7cdd71ac7375adabea3](https://github.com/zaenzhang/Lexorder-lw/commit/9f9b70b44bc84a1bd470b7cdd71ac7375adabea3) / FIXB3O | 7 个变更文件均为文档。OA 的凭据迁移、单次超时/整批等待、四类长请求和取消后核对说明与实现一致；两组正本/帮助副本 patch 相同。另对照 notify/apps/sync.ts 的 pending/uncertain、remoteMissing、failedExistingEvent 和关联/解除逻辑，确认企业应用文案没有承诺自动重建或取消即撤回。未改变 B5 问题证据。 |
| [db2455c7b8b5dd828cb8b5465502504441300626](https://github.com/zaenzhang/Lexorder-lw/commit/db2455c7b8b5dd828cb8b5465502504441300626) / B4-02 | 只改文档/登记。已核对完整保存路由、锁内 expectedContext、编辑器保留草稿和显式重新加载，FAQ 与实际行为一致；01、19、23 三组正本/帮助副本的 Git blob SHA 分别完全相同。旧“完整保存尚未接通”矛盾已消除。已有安装技能副本的升级策略没有被冒称完成。 |

最终已核对至 **`a78506b4dea31775f567b91478c1dae07bdac87b`**。初始快照之后的新增路径为文档/帮助和测试，不含新的生产运行代码修改；因此本报告主证据仍固定在 `f6ade821f4c89a04dfc490676a029c0603512550`。期间另有测试补充、UI/安全/品牌审查及 DOCS3 导航交接，它们作为并行工作识别，没有被本报告宣称已执行或已完成代码接入。

## 9. 自审、验证与交付

- B5-01/B5-02 经第二条独立只读审查链反证：连接器管理 store 直接整体采用 listMcp 返回值，未发现从插件默认值补回配置；独立状态区也没有参数编辑替代入口。状态请求没有额外 timeout 覆盖或即时状态旁路。保留“数据库记录仍在、预配置引擎仍可运行”和“最终错误状态可能先经历查询重试”的准确边界。
- 已检查本报告固定证据链接的 SHA 与行号范围；两项问题均包含归属、触发路径、影响、建议修法及合成回归方案。
- 已逐提交核验前八次写入：每个提交只涉及本轮新建的 `docs/lexorder/review/CODE-REVIEW-B5.md`。后续只更新同一本轮新建报告；未修改任何任务开始前已有的共享文件，未创建分支或 PR。
- 本轮未运行测试、构建、三端类型检查、帮助生成器、样本脚本或真实平台请求。阅读了相关测试的断言和 mock 边界；其他任务的测试数量不作为本轮运行证据。
- 修复建议已完整写在第 5 节，留给集成执行；本轮交付是只读审查报告，没有把待修项写成已修复。

## 进度（末行供接替者续接）

- 2026-12-07 / 阶段 1：已完成规则读取、固定快照和 14 项提交盘点；接着核查 P10W/P10S/P10B、P9BW/P9BO、P9BI、日历/B4-01、CONTENTB/STATUTES，并在结束前复核 main 增量。未发布最终问题计数。
- 2026-12-07 / 阶段 2：已完成日历草稿与 B4-01 静态复核；B4-01 源码闭合，未确认该小节新增缺陷。下一节继续其余集成包及 main 增量；尚未发布整体结论。
- 2026-12-07 / 阶段 3：P10W/P10S 静态核查完成，未确认新增缺陷；P10B 的设置列表投影问题正在独立复核。下一节落盘 WPS/OA 与 CONTENTB/STATUTES，再整理 P9BI 和新增提交。
- 2026-12-07 / 阶段 4：WPS/OA 接线、锁、调度与取消链静态审查完成，未确认新增缺陷。下一节继续 CONTENTB/STATUTES、P9BI、P10B 问题复核及 main 增量。
- 2026-12-07 / 阶段 5：P10B 已完成二次源码复核，确认 B5-01/P1（配置入口丢失）、B5-02/P2（长调用阻塞状态轮询）。已给出固定行号、触发链、修法和合成回归建议；下一节落盘其余包并做最终增量核对。
- 2026-12-07 / 阶段 6：CONTENTB/STATUTES 静态核查完成，未确认新增缺陷；待补 P9BI 完整记录、全量新增词条核对和最终 main 增量截止点。
- 2026-12-07 / 阶段 7：P9BI 及 146×3 新增共享词条核对完成，未确认新增缺陷。全部指定九项已覆盖；接下来只做 main 新到集成/修复差异与最终报告/写入范围核验。
- 2026-12-07 / 阶段 8：已补审新到 FIXB2 4e9f1d0 与 FIXB3E 1086b54；两者只改文档，B5 两项问题保持待修。已逐提交核验本任务前七次写入均仅涉及本次新建报告；最后进行独立反证和 main 增量收尾。
- 2026-12-07 / 阶段 9（完成）：已补审 FIXB3O 9f9b70b、B4-02 db2455c，并核对 main 至 a78506b4dea31775f567b91478c1dae07bdac87b；完成独立反证和报告自审。结论 P0 0 / P1 1 / P2 1，B4-01 源码闭合、B4-02 文档闭合。本任务完成；后续修复从 B5-01、B5-02 接续，不重复此前已完成小节。
