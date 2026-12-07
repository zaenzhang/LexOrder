# LW-REVIEW-B5 · 第五轮代码审查

## 1. 审查边界与状态

- 任务：`docs/lexorder/dispatch/batch7/full-REVIEWB5.md`；仓库 `zaenzhang/Lexorder-lw`，分支 `main`。
- 日期：2026-12-07（Europe/Budapest）。
- 起点（不含）：`c686b91421cc3d76a27254e8dd291b8d4369a754`。
- 初始审查快照：`f6ade821f4c89a04dfc490676a029c0603512550`。本报告中的源码证据将使用完整提交 SHA 固定；报告自身提交不作为新增功能。
- 当前状态：审查进行中；本节仅完成范围盘点，尚不构成验收结论。最终结论、问题分级与增量截止点将在各小节完成后补充。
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

## 进度（末行供接替者续接）

- 2026-12-07 / 阶段 1：已完成规则读取、固定快照和 14 项提交盘点；接着核查 P10W/P10S/P10B、P9BW/P9BO、P9BI、日历/B4-01、CONTENTB/STATUTES，并在结束前复核 main 增量。未发布最终问题计数。
- 2026-12-07 / 阶段 2：已完成日历草稿与 B4-01 静态复核；B4-01 源码闭合，未确认该小节新增缺陷。下一节继续其余集成包及 main 增量；尚未发布整体结论。
- 2026-12-07 / 阶段 3：P10W/P10S 静态核查完成，未确认新增缺陷；P10B 的设置列表投影问题正在独立复核。下一节落盘 WPS/OA 与 CONTENTB/STATUTES，再整理 P9BI 和新增提交。
