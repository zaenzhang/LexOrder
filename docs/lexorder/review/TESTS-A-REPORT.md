# LW-TESTS-A · 测试补充报告

## 范围与执行约束

- 任务单：`docs/lexorder/dispatch/batch7/full-TESTSA.md`。
- 源码盘点基线：`f6ade821f4c89a04dfc490676a029c0603512550`；提交时以最新 `main` 为父提交，保留并行任务的提交。
- 已读取根 `AGENTS.md` 及 `registration-points.md` 中 P8、P9A-M、P9A-N、P11ARB、P11MJ 与 B2-06 统一 writer 接点。
- 只新增同目录 `*.test.ts` 和本报告；不修改已有源码、测试、共享文件，不建分支、不建 PR。
- **本任务只写测试，不运行任何测试、类型检查或构建。** 导入、类型、输入及断言仅作静态核对。所有运行命令仅供 Zhang 以后统一批准执行，不能据此认定测试通过。
- 测试仅使用合成文本、合成标识和临时目录；外部传输须使用测试替身。提交消息使用 `[skip ci]`，本任务不主动触发 Actions。

## 1. 既有测试盘点与关键缺口

盘点使用 GitHub 插件读取相关目录和必要文件片段，未获取整个仓库快照。

| 模块 | 已有测试及边界 | 本轮需要补充 |
| --- | --- | --- |
| P8 收费账单 | server/app 的 `lexorder/billing` 无同目录测试。`apps/app/tests/billing-review.test.ts` 属于上游工时/账单叙述审核，不覆盖 Lexorder P8 的收费存储。 | 收费累计、发票及红冲、收退款核销；无效金额/状态、重复记录、并发修订冲突与跨案件隔离。 |
| P9AM 邮箱/微信 | `apps/server/tests/lexorder-mail-import.test.ts` 已覆盖 EML、历史保真投影及再提取；`packages/lexorder-mail-mcp/tests/parse-source.test.ts` 已覆盖日历附件转换。server/app 的 `lexorder/mail`、`lexorder/wechat` 无同目录测试。 | 邮箱桥认证/错误/并发容量/案件能力隔离；微信解析边界、入卷幂等、持久化冲突和跨案件隔离。 |
| P9AN 通知 | `lexorder/notify` 的摘要、群机器人设置、传输和三平台适配器无同目录测试；企业自建应用属于 P9BI，已有对应测试，不重复作为 P9AN 覆盖。 | 匿名摘要、主题和时间边界、字节预算；设置修订与凭据迁移；平台异常、取消及不重试。 |
| P11ARB 仲裁 | `lexorder/arbitration` 无同目录测试。 | 机构目录 schema 的重复编号、版本证据、筛选边界；兼容仲裁写入口与统一 writer 的历史/CAS/隔离。 |
| P11MJ 多法域与法律环境 | `legal-context-store.ts`、`cite-check/multi-jurisdiction.ts` 无同目录测试；`cite-check/statutes.test.ts` 主要覆盖大陆法规核验。 | 法域覆盖/歧义与核验边界；完整快照、同值保存、历史、并发冲突、失败恢复、跨案件隔离及 B2-06 统一 writer。 |

## 2. 新增覆盖清单

| 模块 | 新增测试文件 | 编写案例数（参数化展开） |
| --- | ---: | ---: |
| P8 收费账单 | 5 | 35 |
| P9AM 邮箱/微信 | 4 | 46 |
| P9AN 通知 | 4 | 40 |
| P11ARB 仲裁资料目录 | 1 | 8 |
| P11MJ 多法域核引及统一法律环境保存（含仲裁兼容 writer） | 3 | 55 |
| **合计** | **17** | **184** |

另新增本报告，共 18 个新增路径。案例数来自源码静态计数，**不是已运行/通过数量**；运行通过数未测量。

### P8 · 收费约定与应收（10 项）

- 新增 `apps/server/src/lexorder/billing/fee-arrangements.test.ts`，沿用 `bun:test`、真实临时目录及公开业务函数。
- 覆盖空案只读、累计计费差额、条款历史快照、预览不写入、重复 ID/幂等重试、零增量、逆序日期、固定阶段输入、金额/分钟边界、同修订并发冲突、跨案件 ID 隔离、逆序更正及损坏元数据保留。
- 并发测试只断言恰有一笔有效更新或一笔幂等应收，不假定竞态胜者；保存失败后重新读取并核对完整账本。
- 静态核对：导入对齐 `fee-arrangements.ts`、`schema.ts`、`store.ts`；未运行。

### P8 · 发票、收退款核销、分段计费及账单导出（另增 25 项；P8 合计 35 项）

| 新文件（相对 `apps/server/src/lexorder/billing/`） | 项数 | 关键路径 |
| --- | ---: | --- |
| `fapiao.test.ts` | 8 | 申请/开票幂等、价税分离、分币边界、数电/纸票号码、部分及全额红冲、业务日期投影、作废与历史号码、跨案件、并发号码唯一性。 |
| `reconciliation.test.ts` | 9 | 双轴核销、收退款日期投影、未分配款、退款家族限制、原子联合核销、跨案件、并发冲突后重试、红冲超配逐步处理、重复记录阻断汇总。 |
| `contingency.test.ts` | 4 | 整数分精度、分段边界与舍入、非法阶梯、未触发基础费、外币不自动换汇。 |
| `service.test.ts` | 4 | 真实 DOCX 输出及 XML 转义、导出只读、跨案/重复/作废选择、币种/客户/收款设置错误、金额精度与明细合计不符。 |

采用仓库现有 DOCX 模板并填入合成资料，不运行模板生成器；`fflate` 是既有依赖。临时案件及设置独立创建并清理。断言使用独立金额预期值，未调用同一函数生成预期；只静态核对，未运行。

### P9AM · 邮箱与微信（46 项）

| 新文件（相对 `apps/server/src/lexorder/`） | 展开后项数 | 关键路径 |
| --- | ---: | --- |
| `mail/bridge.test.ts` | 12 | 回环桥认证转发、禁止缓存、缺失/错误凭据与浏览器 Origin、路由/请求体错误、发送不确定性及错误脱敏、4 个并发与第 5 个限流、容量恢复、跨案件 capability 隔离与独立关闭。 |
| `mail/import.test.ts` | 7 | EML 并发幂等与人工编辑保留、同原信跨案来源隔离、非规范 base64、HTML-only 原文保留、无时区日期待核、同长度原信篡改与丢失错误。 |
| `wechat/parse.test.ts` | 15 | CRLF/行号/多行正文、时间与时区、正文日期不误拆、JSON 别名及秒/毫秒时间戳、未知身份/媒体、无效格式/日期、转发深度 8/9、记录数 10000/10001、XML 外部实体拒绝及来源绑定。 |
| `wechat/import.test.ts` | 12 | 粘贴/UTF-16 原件顺序与字节保留、材料根/支持根分离、并发幂等与人工编辑、跨案件、索引恢复、损坏元数据/manifest 冲突、格式/图片/空输入/文件数边界、文件导入预取消、PDF 渲染失败降级及 HTML 转义。 |

回环桥仅监听临时 `127.0.0.1` 端口并使用合成 handler，不连接 IMAP/SMTP 或真实邮箱；其余写盘数据在临时案件中创建并清理。按源码对照时区契约（无 zone 与 RFC5322 `-0000` 不混同）、异步失败清理及并发校验。两名执行者交叉静态复核，无已确认的阻塞性测试错误；未运行。

### P11ARB / P11MJ · 机构资料与统一法律环境保存（32 项）

- 新增 `apps/server/src/lexorder/arbitration/reference-data.test.ts`（8 项）：全部使用独立临时资源包，覆盖机构别名/区域/类型筛选、严格查询边界、全局重复规则 ID、待核版本说明、坏/缺目录、术语复核追溯、重复/悬空复核及并发读取隔离。
- 新增 `apps/server/src/lexorder/legal-context-store.test.ts`（24 项，含参数化无效输入和损坏文件）：覆盖旧入口默认值、同值不写、明确清空、历史单调、字段保留、法域列表 32/33 边界、初始化竞态、坏文件保留和跨案件隔离。
- B2-06 专门回归：`writeLegalForum` 与 `writeLegalContext` 交替更新保留对方字段；不带快照的独立补丁共用锁；同一 `expectedContext` 的并发保存只能一个成功，过期快照返回 409，重读后可恢复保存。
- 静态核对：writer 基线 blob `69771b6685a4364e1d51cfde1dbb269abba183a2`、仲裁兼容入口 `c71693643b67b360f7e47180f1dbcc790fea5fa4`、目录实现 `e4339eba51c604c5a2bed3f2e3334730ea48b290`。测试恢复资源路径并清理临时数据；未运行。

### P11MJ · 多法域核引及档案加载（另增 31 项；P11MJ 合计 55 项）

- 新增 `apps/server/src/lexorder/cite-check/multi-jurisdiction.test.ts`（18 项）：法域并集和别名、未知与香港占位、美国州沿用联邦引注语法且不改准据法、具名组/精确偏移、跨案件上下文隔离、多档案/同档案歧义、重叠区间延展、10000/10001 候选边界、外法保持待核、大陆现有 verifier 转交以及日期/错误传播。
- 新增 `apps/server/src/lexorder/cite-check/multi-jurisdiction-profiles.test.ts`（13 项，含参数化法域别名）：全合成临时资源、规则溯源、重复法域/规则、不能替代大陆提取器/香港占位、空匹配/坏正则、非法状态/溯源、缺失/坏 JSON；测试后恢复 `process.resourcesPath` 原描述符。
- 核对多法域实现 blob `2a66b401febcd4a307dac12817af7d05732aff8a` 及既有 `verify.ts` 类型与分支；未运行，不把“命中引注格式”表述为已核实法律适用或效力。

### P9AN · 群摘要（10 项）

- 新增 `apps/server/src/lexorder/notify/digest.test.ts`：覆盖空摘要、匿名汇总不含案件文本、按通道主题过滤、北京时间/全天日期、24 小时默认窗口、30 天上限、截止点开区间/当前时刻闭区间、未来动态排除、换行与 mention 文本处理、中文/emoji 1800 字节预算及未读案件提示。
- 采集测试替换案件 feed 读取器，核对仅访问传入案件集合、同根去重、不误取配置中的其他案件、单案失败不吞掉其他案件以及取消向上传递；每项测试恢复替身。
- 静态核对 `digest.ts`、`watch/feed.ts` 的公开类型与实际筛选分支；未运行。

### P9AN · 群机器人传输与设置存储（另增 23 项）

- 新增 `apps/server/src/lexorder/notify/transport.test.ts`（14 项）：HTTPS Webhook 输入、2048 字节文本及 mention 替换后预算、严格整数返回码、单次 POST/禁止重定向、预取消、网络/HTTP/坏响应错误脱敏、不重试、响应 64 KiB 边界及流式上限、飞书新旧响应、钉钉旧签名清理和企业微信独立错误分支。所有 fetch 均替换并在每项结束恢复。
- 新增 `apps/server/src/lexorder/notify/store.test.ts`（9 项）：使用真实临时 OAuthVault 核对密文/公开视图、并发 revision 单胜和重试、清空地址自动禁用、旧明文迁移及相同崩溃残留、差异备份/坏 JSON/异版本保留、错误密钥不覆盖、通道及服务器配置状态隔离、错误输入不增加修订。
- vault 测试先隔离 `LEGALWORK_STORAGE_STORE` / `LEGALWORK_ENCRYPTION_KEY`，并在每项结束恢复；不读取用户凭据。对照 store/transport/三平台发送器源码及仓库现有 `spyOn` 写法完成静态核对；未运行。

### P9AN · 发送状态与每日去重（另增 7 项；P9AN 合计 40 项）

- 新增 `apps/server/src/lexorder/notify/index.test.ts`：自动通知关闭时仍可手工测试、合成无案件消息及状态落盘、未配置/旧修订/已取消不发送、pending 并发去重、迟到回包不能覆盖新 attempt、网络失败一次落盘及异常脱敏、空日报的当天持久化跳过、非空日报在两个独立 notifier 同时启动时只发送一次且重建后不重发、北京时间 09:00/只读/迁移/取消/无主题边界。
- 使用真实 store/Vault/锁、合成摘要及 fetch 替身；无 sleep，阻塞请求在 `finally` 释放并等待结束，时钟/读取器/传输替身及凭据环境变量均恢复。仅静态核对，未运行。

## 3. 以后统一运行的命令

以下命令使用仓库现有 server runner 的独立文件 worker，避免既有邮件测试的模块替身污染其他文件。本任务没有执行这些命令，也未准备或安装运行依赖。

邮件运行时经 `@lexorder/mail-mcp` 的 `dist/runtime.mjs` 导出。统一运行时先按现有工作区流程准备依赖和生成资源，并执行以下前置构建（本任务未执行）：

```bash
pnpm --filter @lexorder/mail-mcp build
```

从仓库根目录，在 Zhang 批准后执行：

```bash
pnpm --filter legalwork-server test src/lexorder/billing/fee-arrangements.test.ts src/lexorder/billing/fapiao.test.ts src/lexorder/billing/reconciliation.test.ts src/lexorder/billing/contingency.test.ts src/lexorder/billing/service.test.ts
pnpm --filter legalwork-server test src/lexorder/mail/bridge.test.ts src/lexorder/mail/import.test.ts src/lexorder/wechat/parse.test.ts src/lexorder/wechat/import.test.ts
pnpm --filter legalwork-server test src/lexorder/arbitration/reference-data.test.ts src/lexorder/legal-context-store.test.ts src/lexorder/cite-check/multi-jurisdiction.test.ts src/lexorder/cite-check/multi-jurisdiction-profiles.test.ts
pnpm --filter legalwork-server test src/lexorder/notify/digest.test.ts src/lexorder/notify/transport.test.ts src/lexorder/notify/store.test.ts src/lexorder/notify/index.test.ts
```

## 4. 静态核对发现与边界

### TESTS-A-01 · 微信纯粘贴导入忽略预先取消的信号（静态疑点）

- 位置：`apps/server/src/lexorder/wechat/import.ts:43–75`，基线 blob `9e70d914767cf15daada29418ce9c67b67a38f1c`。
- 条件：`files: []`、存在非空 `text`，传入已 `abort()` 的 `options.signal`。
- 静态依据：入口在进入 `persistCorrespondenceImport` 前没有检查 signal；粘贴分支也没有检查；当前 `throwIfAborted()` 位于 files 循环，空数组会绕过该检查。相邻文件导入路径会检查预取消。
- 影响：纯粘贴导入可能在取消后仍发布原件、整理稿及案件索引。两次独立源码阅读确认该控制流；**没有运行复现，不能宣称动态复现通过**。
- 交集成者：评估在进入持久化构建及发布前检查取消信号。本任务未改源码，未把错误行为写成应当成功的测试，也未加入跳过/待办测试掩盖问题。

### TESTS-A-02 · 通知设置保存成功后仍可能返回失败（静态疑点）

- 位置：`apps/server/src/lexorder/notify/store.ts:179–187`，基线 blob `46945560bca85846aa4ab264632142656b837c97`。
- 条件：当前通知投递状态文件损坏，设置输入和 `expectedRevision` 有效。
- 静态依据：先递增设置修订并 `await vault.setEntry(...)`，随后才 `await readNotifyState(config)` 生成返回视图；后者失败会抛 `500 / lexorder_notify_state`，但先前设置已写入。
- 影响：界面可能显示保存失败，用户携旧修订重试又收到 409，无法从失败响应判断新配置已生效。**没有运行复现**。
- 交集成者：评估在提交前读取所需状态，或使投递状态读取失败不抹去明确的设置保存结果。本任务未改源码，未把该部分提交行为写成成功契约。

### 静态复核与运行边界

- 导入路径、公开类型、schema 输入、错误码、并发校验先后、断言和被测分支逐项静态核对；邮件/微信及根代理的仲裁/摘要/传输文件额外作交叉阅读。
- 对 37 个直接引用的源码和共享类型仅重新读取必要片段并比较 Git blob，核对期间未见相对于盘点基线的源码漂移。
- 文本扫描未见新增 `test.skip` / `test.todo` / `test.only`、`any` 类型或不必要的类型断言；未以跳过测试处理疑点。
- 逐提交检查新增路径与变更状态：除本任务新建报告的进度更新外，仅新增同目录测试；不含共享源码、现有测试、依赖或锁文件变更。
- 本任务没有执行测试、类型检查、构建、资源生成、应用启动或真实平台请求。浏览器/桌面交互、真实邮箱/机器人及安装包验证不在这次静态编写的运行证据内。

P8 与 P11MJ 的定向静态检查未发现另有充分证据的问题；这不是全仓审查结论。未执行的测试均不视为已通过。

## 5. 分段进度

- 阶段 1：完成五模块现有测试盘点及覆盖缺口清单；先提交本报告。测试、类型检查、构建均未运行。下一步新增各模块测试。
- 阶段 2：新增 P8 收费约定与应收 10 项测试，随本报告分段提交。测试、类型检查、构建均未运行；下一步继续票据/核销及其他模块。
- 阶段 3：新增 P11ARB 资料目录 8 项及统一 writer 24 项测试，覆盖 B2-06 双入口并发与案件隔离，随报告提交。未运行；下一步继续多法域核引、通知、邮件/微信及收费余项。
- 阶段 4：新增 P9AN 摘要 10 项测试，覆盖匿名、字节/时间边界及采集案件范围，随报告提交。未运行；下一步通知设置/传输以及其余模块。
- 阶段 5：补齐 P8 票据、收退款、分段计费和账单导出 4 文件/25 项，P8 合计 5 文件/35 项，随报告提交。未运行；P8 测试编写完成。
- 阶段 6：补齐 P11MJ 核引和档案加载 2 文件/31 项，P11MJ 合计 3 文件/55 项，随报告提交。未运行；P11ARB/P11MJ 测试编写完成。
- 阶段 7：新增 P9AM 4 文件/46 项并记录 TESTS-A-01，完成交叉静态核对，随报告提交。未运行；邮箱/微信测试编写完成。后续只剩通知余项及最终提交复核。
- 阶段 8：新增 P9AN 传输 14 项与真实 vault 设置存储 9 项，随报告提交。未运行；后续只剩发送状态/每日去重测试及最终提交复核。
- 阶段 9：补齐通知发送状态及空/非空日报去重 7 项，追加 TESTS-A-02，并汇总精确运行命令和静态复核边界。全部 17 个测试文件、184 个编写案例及本报告已分段交付；没有剩余编写小节。**测试、类型检查、构建均未运行**，后续由 Zhang 批准后统一运行。
