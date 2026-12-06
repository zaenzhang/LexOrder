# LW-REVIEW-B3 第三批代码审查报告

## 结论

**确认 7 项：P0 0 项，P1 3 项，P2 4 项。** P1 涉及 P10B 与 P10E 的宿主接口选择、模型执行配置，以及 OA 凭证落盘；P2 涉及案件移除后的连接清理、OA 请求超时和路径构造、企业应用日历的失败恢复。

本次只新增本报告，不修改产品代码、法律数据、集成文件或共享入口。所有发现均来自固定版本的静态调用链；没有运行测试、构建、样本脚本、引擎、模型、WPS 或真实企业接口，也没有把原作者记录的 typecheck 结果当成本次检查结果。

| 编号 | 级别 | 包 | 问题与影响 |
| --- | --- | --- | --- |
| B3-01 | P1 | P10B × P10E | 生成案卷配置遗漏宿主模式，带 initiator 的新动作落入旧 schema；部分旧通路重新要求 HUMAN_ACTION_REQUIRED。 |
| B3-02 | P1 | P10B × P10E | 模型 target 被当作完整配置，没有 Goose 配置来源与序列化，真实模型运行到执行阶段失败；纯读连接也被不必要的模型必填项挡住。 |
| B3-03 | P1 | P9B-OA | OA 密码、令牌、签名秘密直接保存在普通 JSON，没有复用现有加密保管库。 |
| B3-04 | P2 | P10B | 案件移除没有主动回收该案引擎连接；后续请求先被路由拒绝，不能触发文档承诺的惰性清理。 |
| B3-05 | P2 | P9B-OA | 手动推拉等操作继承客户端 10 秒超时，短于服务端允许的单次请求及分页处理时间。 |
| B3-06 | P2 | P9B-OA | 远端 ID 为点段时，URL 归一化改变实际写入路径，同 origin 检查不能发现。 |
| B3-07 | P2 | P9B-IM | 远端日程删除后，failed 记录保留旧 ID，重试继续更新不存在的记录，现有恢复入口又不接受 failed。 |

P0 指已证实的严重、直接破坏性问题；P1 指主要功能无法按约定使用或敏感凭证存储缺陷；P2 指特定场景下的功能、恢复或资源生命周期缺陷。没有为了每个包都有问题而降低证据标准。P10W、P10S、P9B-W 以及 P10E 单独实现未确认额外 P0/P1/P2；这不是运行通过证明。

## 1. 审查版本、范围与方法

### 1.1 固定版本

- 新仓库：[zaenzhang/Lexorder-lw](https://github.com/zaenzhang/Lexorder-lw)，main 审查基线为 [521513a70d9fb7e34072f5b5f0841c7c5eb712c5](https://github.com/zaenzhang/Lexorder-lw/commit/521513a70d9fb7e34072f5b5f0841c7c5eb712c5)。
- 旧仓库：[zaenzhang/LexOrder](https://github.com/zaenzhang/LexOrder)，分支 lexorder/electron-main，审查的是任务指定的完整提交 [76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469](https://github.com/zaenzhang/LexOrder/commit/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469)，不是默认分支或随时间移动的分支头。
- 审查日期：2026-12-06，Europe/Budapest。
- 以下新仓库源码行号默认对应 521513a；标为“旧仓库”的行号对应 76f0d4b4。关键证据链接固定提交，避免并发集成造成行号歧义。

| 包 | 任务提交 | 已审查变更文件数 | 范围 |
| --- | --- | ---: | --- |
| P10W | [06d183c2](https://github.com/zaenzhang/Lexorder-lw/commit/06d183c2a8a689bdd93aedf83a80d43627155c64) | 13 | 工作屏、原文快照、标记、导出、共享类型、手册及 INTEGRATION-P10W。包括已有 export.ts 的修改。 |
| P10S | [3cea28ef](https://github.com/zaenzhang/Lexorder-lw/commit/3cea28ef2784a700779c4615d11222bc575868bb) | 129 | 62 组 input/expected、manifest、sample-run、类型配置、样本说明及 INTEGRATION-P10S。 |
| P10B | [f4125d98](https://github.com/zaenzhang/Lexorder-lw/commit/f4125d98cdffc54839767837a2d891f4b0a3c98e) | 14 | 引擎 binding/config/runtime/stdio/routes/status、前端、类型、比较脚本及三个说明文档、INTEGRATION-P10B。 |
| P9B-W | [3150281f](https://github.com/zaenzhang/Lexorder-lw/commit/3150281f956cd9ed26d9da61e0755d07c69faba5) | 23 | WPS taskpane、正文/路径适配、三个面板、manifest/构建配置、手册及 INTEGRATION-P9BW。 |
| P9B-OA | [f41695a4](https://github.com/zaenzhang/Lexorder-lw/commit/f41695a42f4addb5a3e4958eee2c88bb9c311e5b) | 19 | OA 映射、传输、合并、调度、状态、路由、前端、类型、手册及 INTEGRATION-P9BO。 |
| P9B-IM | [8f2c1814](https://github.com/zaenzhang/Lexorder-lw/commit/8f2c1814aa81ec3fc8434c6597d095cd4cdb6005) | 19 | 三个平台适配、凭证、同步、材料、路由、前端、类型、手册及 INTEGRATION-P9BI。 |
| P10E（旧仓库） | [76f0d4b4](https://github.com/zaenzhang/LexOrder/commit/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469) | 28 | 五个 Rust crate 的宿主动作、提引、档案、程序降级、schema/README 及变更测试源码；测试仅阅读。 |

新仓库合计 217 个变更文件，其中新增 216 个；旧仓库 28 个。除此以外读取了下列接口与公共约定：

- 根 AGENTS.md、任务单、registration-points.md、INTEGRATION-P2/P4/P5/P5C/P6，以及 INT3 调度单与相关 P11MJ 接口。
- cite-check 的 service/extract/verify/export/multi-jurisdiction，PDF 读取器、文书排版服务、Word 连接与文件解析接口。
- matter/store、deadlines/service、cn-periods、SMS、evidence、notify、ledger/matters、calendar、destinations。
- project-storage-paths、json-store、写锁、OAuthVault、desktop 密钥接点、路由与会话权限、客户端请求包装、插件导入与 runtime 配置、workspace 删除与项目同步回调。
- 旧引擎的 HostConfig、tool schema/dispatch、worker/Goose 生命周期、真实 cn-mainland 0.1.4 档案与直接调用方。

### 1.2 方法与检查边界

Git clone 没有可用的非交互凭证，因此按任务允许的替代方式，使用 GitHub 插件读取私有仓库的提交、固定 Git 树和文件，建立本地只读审查快照；新增文本按 Git blob SHA 对照。没有借用其他分支代码补齐被审查版本。

完成两轮人工复核：第一轮按包通读实现、数据与集成说明；第二轮交叉检查类型/调用合同、输入到落盘或外发的路径、并发与错误恢复，并逐项排除不能成立的候选问题。对新增 TS/TSX/JS/MJS 文件的 **197 处相对导入声明**逐一对照固定 Git 树，未发现目标不存在。包出口、打包叶模块与共享入口按 INTEGRATION 计划核查，不将任务明确留给 INT3 的未接入项直接报成缺陷。

**本审查未执行 typecheck。** 已静态核对类型、schema 和实际接口，但不宣称完整工程严格编译通过；共享入口合入后的类型检查仍由集成任务处理。未运行单个测试、测试集、sample-run、engine-compare、帮助生成、构建或 UI 自动操作；未发起真实 OA/企业应用写请求。

### 1.3 main 并发增量

截至收尾增量检查，main 已到 [baaacfbd239126aadc545d613f13c6eff613c93a](https://github.com/zaenzhang/Lexorder-lw/commit/baaacfbd239126aadc545d613f13c6eff613c93a)。先检查了 32c4c32c（INT2 交接检查点）、45212200（P8 接入）相对基线的 24 个变更路径；随后检查 e7524fe3（P9AM）、1705d382（P9AN）、f7bbe9e3/6b5e8b8c（FIX-B2 及记录）和 baaacfbd（CONTENT-B）的变更范围与相关接点。

增量中的 legalwork-server.ts 只增加 mail/wechat/correspondence 的长请求例外，OA 仍未覆盖；server.ts 没有新增引擎单案移除回收；FIX-B2 将旧 webhook 凭证迁入保管库，没有修改本批 OA 的 settings.ts。七项发现仍成立。新模板与期限资源不属于本次七包完整审查范围，未宣称额外完成 CONTENT-B 审查。所有共享文件与并发新增内容均由本报告提交保留，本报告的完整源码行号仍以 1.1 的固定版本为准。

## 2. P1 发现

### B3-01 — 案卷 host.json 未选择 lexorder_host，P10E 宿主动作落回旧合同

**位置：** [apps/server/src/lexorder/engine/host-config.ts:172–177](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/engine/host-config.ts#L172-L177)。

**证据与触发：** 按 P10B 集成说明建立正常案卷连接时，这里写入 casePath、roots、actor、target 和 browserOrigin，却没有 roles。旧仓库 config.rs:105–109 对遗漏 roles 使用空集合；[plugin.rs:50–52](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/plugin.rs#L50-L52) 只在集合含 lexorder_host 时启用宿主模式。server.rs:325–330 因而不会选择 host_definition。

P10E 的 [plugin.rs:138–166](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/plugin.rs#L138-L166) 才向 run.create/start/decide/export、cite_check.decide/release_export 的输入加入 initiator。带新字段的请求落入旧 schema 后会触发额外属性拒绝（tools.rs:485–496、server.rs:752–759）。若调用方去掉 initiator 迎合旧 schema，旧 cite-check run.export 又会在 [app.rs:1199–1206](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/app.rs#L1199-L1206) 返回 HUMAN_ACTION_REQUIRED，cite_check.decide 也会走 server.rs:513–522 的旧 human-action 绑定。

这直接影响宿主首批操作及其 initiator 归因。不能扩大为“所有标记和导出都被阻断”：旧 run.decide 和 cite_check.release_export 尚有各自旧通路，但它们不能代替任务要求的新宿主合同。

**建议代码：** 在生成正常案卷配置时明确选择宿主模式；创建引导连接保留 creationTarget 模式。

~~~ts
const config = {
  ...(mode.kind === "case"
    ? { casePath, roles: ["lexorder_host"], target }
    : { creationTarget: { selectionId: mode.selectionId, root: casePath } }),
  appRoot, toolsRoot, jurisdictionsRoot, libraryRoot, importRoot, actor,
  browserOrigin: "lexorder://workbench",
};
~~~

本片段与 B3-02 的可选执行配置一起调整。**不要把 roles 无条件加入创建配置**：旧 plugin.rs:58–73 明确拒绝 host/plugin 与 creationTarget 并存。不要为绕开旧通路添加 humanAction、policyApproval 或个人律师角色；initiator 应保留真实操作来源。

**修复判据：** 正常连接的 plugin.status.mode 为 lexorder，tools/list 给出包含 initiator 的新 schema；符合 P10E 合同的标记/导出进入 host_action，并保留来源记录。创建连接仍能以 creationTarget 独立完成建案。本次没有执行这些操作。

### B3-02 — 缺少 Goose 执行配置；强制 target 又阻断不使用模型的宿主功能

**位置：** [apps/server/src/lexorder/engine/runtime.ts:188–201](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/engine/runtime.ts#L188-L201)，host-config.ts:34–40、131–135、172–177。

**证据与触发：** EngineConfiguration 只有 target，没有 goose；resolvePackage 仅解析 LEXORDER_ENGINE_TARGET_JSON，prepareEngineHostConfig 也没有写入 goose 的路径。target 的 provider/model/local/crossesBorder 描述模型目标，不是进程执行配置。旧 [config.rs:17–24、115–117](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/config.rs#L17-L24) 要求独立的 GooseSettings，缺失时为 None。

修复 B3-01 后，有模型候选的 run.start 可以先在旧 app.rs:954–970 建立运行状态并安排 worker；当执行进入 judge 分支，[app.rs:1672](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/app.rs#L1672) 会因 goose=None 返回 Unsupported。仅填写 TARGET_JSON 无法解决。返回“已受理”不能视为模型任务完成。

反向问题也存在：P10B 在任何案卷连接前都要求完整 target，而 P10E [config.rs:409–417](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/config.rs#L409-L417) 已允许无 Goose 的 host 执行纯读、提引、标记或既有结果导出，不需要伪造模型目标。

**建议代码：** 将“案卷连接可用”和“模型执行已配置”分开。为实际执行配置建立可选且完整的输入合同，并从受信任的已安装包/宿主设置取得真实值；以下是结构示意，需同时修改 runtime 的读取与校验。

~~~ts
const EngineGooseSettingsSchema = z.object({
  executable: z.string().min(1),
  expectedVersionOutput: z.string().min(1),
  workingDirectory: z.string().min(1),
  timeoutSeconds: z.number().int().positive(),
  extractionConcurrency: z.number().int().min(1).max(8).default(4),
}).strict();

type EngineExecution = {
  target: EngineModelTarget;
  goose: z.infer<typeof EngineGooseSettingsSchema>;
};
// EngineConfiguration: execution?: EngineExecution;
// 省略整组时允许无需模型的 host 连接；提供时两项均须完整。

const caseConfig = mode.kind === "case"
  ? {
      casePath,
      roles: ["lexorder_host"],
      ...(configuration.execution ?? {}),
    }
  : { creationTarget: { selectionId: mode.selectionId, root: casePath } };
~~~

Goose 可执行文件和工作目录还应复用绝对路径、真实目录、非链接及案卷根不重叠校验，保留 expectedVersionOutput 的真实固定值；不要填模拟程序、虚构版本或空白模型。可新增明确的宿主配置来源，例如独立 Goose JSON 配置，但这不是当前已经存在的环境变量。模型任务开始前返回可理解的缺配置状态；普通 host 连接不再无条件要求 TARGET_JSON。同步更新 INTEGRATION-P10B 的配置表和状态说明。

**修复判据：** 无模型设置时可连接并完成无需模型的操作；配置真实 target+Goose 后，模型运行不再因为宿主遗漏 Goose 失败。B3-01 与本项必须分别修复，二者互不替代。

### B3-03 — OA 长期凭证以明文 JSON 保存，绕开既有保管库

**位置：** [apps/server/src/lexorder/oa/settings.ts:14–19、96–107](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/oa/settings.ts#L96-L107)。

**证据与影响：** StoredSettingsSchema 将 auth.secret 保存为完整字符串；saveOaSettings 把它直接交给 writeJson(oa-settings.json)。json-store.ts:17–18 只是 JSON.stringify，connectors/storage-state.ts:20–24 以 0600 临时文件后 rename，没有加密。Bearer token、Basic 密码、自定义认证头和 HMAC 秘密都因此可从该文件的副本直接恢复。

oaSettingsView 已在 settings.ts:43–46 排除 secret，传输错误也没有回显秘密；本项不是“接口直接泄露凭证”。问题是配置文件备份、目录复制或支持资料收集一旦带走该文件，就带走可用凭证，和应用已有的加密存储边界不一致。文件权限不能保护已复制出的内容。本项也不声称加密能抵抗已控制整个应用进程与密钥的攻击者。

相邻 P9B-IM [notify/apps/store.ts:26–33、58–72](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/notify/apps/store.ts#L26-L33) 已使用 OAuthVault；file-storage/oauth/vault.ts:109–125 有命名空间条目、AES-GCM、原子保存和既有密钥机制，桌面已有对应密钥接点。无需新增解锁/审批 UI。

**建议代码：** 最小一致方案是把整个 OA 设置对象作为独立条目放入同一保管库，保留现有 schema、修订锁、空 secret 的保留语义与脱敏响应。

~~~ts
import { OAuthVault, oauthVaultPath } from "../../file-storage/oauth/vault.js";

const oaEntryId = "lexorder:oa:settings:v1";

// readOaSettings 的正常读取来源：
const vault = new OAuthVault(oauthVaultPath(config));
const saved = await vault.getEntry(oaEntryId, StoredSettingsSchema);

// saveOaSettings 在现有锁和 expectedRevision 检查内保存：
await new OAuthVault(oauthVaultPath(config))
  .setEntry(oaEntryId, StoredSettingsSchema, next);
// 删除原来的 writeJson(oaSettingsPath(config), next)。
~~~

实现一次性兼容迁移时，先读取并验证旧 JSON，再成功写入保管库，最后移除旧明文；迁移与保存使用同一设置锁。保管库损坏或密钥不可读必须报明确错误并保留原件，不能当作空设置覆盖。不要破坏其他 OAuth/IM 条目；不要把解密秘密写入日志、destinations 或公开响应。旧备份中已存在的明文不会因新版本迁移而自动消失，应在维护说明中准确交代。

**修复判据：** 保存、更新、保留或清除凭证均使用保管库；普通 JSON 与公开响应不含长期秘密；迁移失败不会丢失唯一凭证副本。

## 3. P2 发现

### B3-04 — 移除案件后没有单案连接清理，后续请求也无法触发

**位置：** [apps/server/src/lexorder/engine/runtime.ts:385–412](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/engine/runtime.ts#L385-L412)；[INTEGRATION-P10B.md:100–106](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/docs/lexorder/integration/INTEGRATION-P10B.md#L100-L106)。

**证据与触发：** runtime 持有每案 state/owned 连接，只有全局开关停机和 closeAll，没有 closeWorkspace。集成说明只在 server.stop 调用 closeAll，却称案件移除会由后续状态读取/调用处理。

实际删除链是 routes/workspaces.ts:450–460 的 unregisterWorkspace → onProjectRemoved；server.ts:2337 将后者绑定到 noteProjectRemoved。project-sync.ts:1361–1368 只移除同步关联和 outbox，不处理引擎。移除后，engine/routes.ts:31–32 在访问 runtime 前就因为 listP6Workspaces 找不到案件而返回 404。projectConnectors 只针对被投影的 workspace 执行，不能清扫已经不在清单中的旧 state。

因此，打开 A、B 两案引擎后移除 A，A 的已持有连接没有该动作对应的回收触发器，可保留到全局关闭；B 应继续运行。重复打开、移除案件会累积不再可从案件 UI 管理的连接。此结论是关闭根本未被调用，与第 7 节的“调用关闭后是否回收完整进程树”不同。

**建议代码：** 新增可等待的单案撤销/关闭方法，并接入实际移除回调；下面是共享入口建议，closeWorkspace 实现要求紧随其后。

~~~ts
onProjectRemoved: async workspaceId => {
  await Promise.all([
    noteProjectRemoved(config, workspaceId),
    getLexorderEngineRuntime(config).closeWorkspace(workspaceId),
  ]);
},
~~~

closeWorkspace 必须先同步标记该 workspace 已撤销、递增其连接代次，再中断 owned 连接、等待 opening/该案队列并完成 release。activeCase 起点、真正 spawn 前、opening 完成后都应检查单案撤销状态/代次；失败保留连接所有权以便重试。标记不能随 states.delete 丢失，否则已排队的请求又可创建新 state。若允许相同 workspaceId 重新注册，应由明确的新登记生命周期解除撤销并使用新代次。

不要简单调用 closeAll，也不要递增全局 stopRevision 来关闭 A，否则会干扰 B；仅把 release 放到该案锁后也不够，旧请求可能长期占锁或排队后重新打开连接。单案关闭不删除绑定、案卷或材料。

**修复判据：** A 的删除响应完成时，其连接不再被 runtime 持有，旧并发请求不能重新发布 A 的连接；B 不受影响。共享入口变更由 INT3/后续修复任务完成。

### B3-05 — OA 手动同步的客户端 10 秒超时与服务端合同不一致

**位置：** [apps/app/src/lexorder/oa/client.ts:49–69](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/app/src/lexorder/oa/client.ts#L49-L69)；apps/app/src/app/lib/legalwork-server.ts:1414、1527、1768–1775。

**证据与触发：** push、pull、bind、conflict resolve 均直接调用 client.lexorder，没有长操作选项。现有包装默认 10,000ms，路径例外只有其他已接入模块；INTEGRATION-P9BO 没有补充 OA 超时接线。OA 默认单次请求为 30 秒（settings.ts:34），上限为 120 秒（packages/types/src/lexorder-oa.ts:42），transport.ts:82 使用这一配置；adapter 支持串行拉取最多 50 页，推送前也会拉取远端快照。

只要合法 OA 请求在第 10 秒之后、第 30 秒之前返回，或者多页累计超过 10 秒，客户端就会先报超时，无法收到服务端的正常结果。不能声称“服务器必定继续后台写入”：oa/routes.ts:42–51 已传递 ctx.request.signal，取消若传播到服务器会中断；但已经到达 OA 的写入不能靠客户端断开回滚，现有持久任务/历史需继续准确表达不确定结果。

**建议代码：** 在既有 lexorder 包装中合并 OA 的长操作路径，不覆盖 P10W/P10B/P9BI/P7BO 等并发包的例外。最小修复沿用项目已有长操作的 timeoutMs:0，取消默认 10 秒限制，同时由 OA client/UI 传入可取消 signal，服务端保留逐次 HTTP 超时和最多 50 页限制。也可在公开类型补齐 timeoutMs 后由 OA client 显式传入。

~~~ts
// requestJson 选项中追加，保留已有各包选项：
...(/^\/oa\/(?:push|pull|bind|conflicts\/[^/]+\/resolve)$/.test(path)
  ? { timeoutMs: 0 }
  : {}),
~~~

若产品要求有整批总时限，可改为例如服务端 4 分钟、客户端 5 分钟，但必须一起实现可取消的锁等待或在请求层竞争 abort，并在迟到的锁回调内再次检查 signal。现有 withFileWriteLock 等待 previous 不监听 signal，单纯加入 AbortSignal.timeout 再在入锁后检查，不能保证排队请求按预算结束。整个预算应涵盖等待锁、分页和最终响应，超时后保留持久进度并分批恢复。当前代码只有每次 HTTP 的 timeout。

取消或超时后读取现有历史/任务状态，沿用幂等请求标识，不能盲目另建重复推送；网络请求已成功产生的远端效果不能当作已回滚。

**修复判据：** 默认允许的 10–30 秒 OA 请求不会被客户端提前截断；分页、排队、用户取消和总预算结束的状态一致且可恢复。

### B3-06 — 点段远端 ID 会把案件写入路径归一化到上级

**位置：** [apps/server/src/lexorder/oa/settings.ts:53–60](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/oa/settings.ts#L53-L60)；oa/mapping.ts:190–193；oa/adapter.ts:200–201。

**证据与触发：** remoteId 接受任意非空且长度合规的字符串。oaEndpoint 将 encodeURIComponent(remoteId) 替换进模板后交给 new URL。encodeURIComponent 不改变 "." 或 ".."，URL 会把它们按路径点段处理。

静态示例：baseUrl 为 https://oa.example，pushPath 为 /api/cases/{id}，被绑定的远端 ID 为 ".." 时，目标规范化为 https://oa.example/api/；ID 为 "." 时变成 /api/cases/。origin 保持不变，因此现有 origin 检查通过，案件 payload 与认证头被发送到错误资源路由。这里不是跨 origin SSRF，也不需要假设主机名可被外部记录控制。

**建议代码：** 在构造含 ID 的端点前拒绝这两个不能安全作为独立路径段表示的值；把同样规则用于已有绑定/远端响应的验证，给出明确记录错误，不用主机白名单。

~~~ts
const path = direction === "push" ? settings.pushPath : settings.pullPath;
if (path.includes("{id}") && (remoteId === "." || remoteId === "..")) {
  throw new ApiError(
    400,
    "lexorder_oa_remote_id",
    "OA 记录编号不能作为接口路径中的点段，请检查远端编号或接口映射。",
  );
}
const url = new URL(
  path.replaceAll("{id}", encodeURIComponent(remoteId ?? "case-id")),
  base.href.replace(/\/?$/, "/"),
);
~~~

该检查可放在现有 try 外；若保留在 try 内，还需将 catch 改为 catch(error)，首先执行 if (error instanceof ApiError) throw error，再保留原来的通用 endpoint 错误，否则专用记录错误会被吞掉。

保留其他 opaque ID 的编码支持，不把 ID 限制成自造业务白名单。单纯把点替换为 %2E 不是可靠修复，URL 点段归一化也处理该形式。若需要支持所有任意值，应采用 OA 合同明确支持的 query/body ID 形式，不由客户端自行猜测服务端路由。

**修复判据：** "."/".." 不会触发对父级资源的写请求；普通中文、空格和含斜线的 opaque ID 继续作为数据编码，不改变 origin 或模板层级。本次没有向任何地址发出该示例请求。

### B3-07 — 已同步日程远端删除后进入无法恢复的旧 ID 重试循环

**位置：** [apps/server/src/lexorder/notify/apps/sync.ts:145–172、198–215](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/notify/apps/sync.ts#L145-L172)；notify/apps/transport.ts:49–54；apps/app/src/lexorder/notify/apps-section.tsx:271–280。

**证据与触发：** 先成功同步日程，随后在平台删除该日程，再修改本地时间触发更新。sync.ts:164 把保存的 remoteId 交给 syncEvent，平台适配器会走更新路径；明确 404 在 transport.ts:54 作为非 uncertain 错误返回。catch 把状态写为 failed，却不清除 remoteId。

下次同步仍携带同一个不存在的 ID 更新。现有 resolveAppSync 在 sync.ts:205 只允许 uncertain/pending；UI 也只对 uncertain 展示关联或“平台无此记录”恢复操作。因此用户无法利用已有流程修复该绑定，只能持续失败或手工改存储文件。平台业务错误形式与 HTTP 404 可能不同，但只要被适配器归为明确失败，状态机缺口相同。

**建议代码：** 复用已有显式恢复能力，允许 failed 且保留 remoteId 的 event 进入关联/清空流程，同时保持 revision、targetKey 和文件锁检查；不要把所有失败自动视为远端未写入。

~~~ts
const failedExistingEvent = record?.status === "failed"
  && input.operation === "event"
  && Boolean(record.remoteId);

if (!record || (
  record.status !== "uncertain"
  && record.status !== "pending"
  && !failedExistingEvent
)) {
  throw new ApiError(
    409, "lexorder_im_sync_resolution",
    "当前事项没有可恢复的同步记录，请重新读取状态。",
  );
}
// 复用现有 remoteId 关联/清除、重置 requestId、保存 resolvedAt 的分支。
~~~

~~~tsx
const canResolve = item.status === "uncertain"
  || (item.status === "failed"
    && item.operation === "event"
    && Boolean(item.remoteId));
// 原有恢复区域改为由 canResolve 控制，复用现有按钮，不增加确认弹窗。
~~~

用户在平台核对后清空旧关联，下次同步才能安全创建；若关联已有记录，保留当前实现的 payloadHash 清空以重放本地事件内容。网络不确定、权限失败与实际不存在不能未经判断自动转换为新建。

**修复判据：** 上述删除场景可通过现有恢复操作重新绑定/创建；超时但实际成功的写入仍受到 pending/uncertain 去重保护。

## 4. 逐包正确性与集成复核

| 范围 | 已核查内容与结论 |
| --- | --- |
| P10W / cite-check | 原文快照与抽取段落顺序一致，含表格、脚尾注和空段；引用位置按保存文本的 UTF-16 偏移复核。PDF 保留物理页与空页，不虚构 DOCX 排版页码。标记以 documentId+reportId+行修订隔离，文件锁、revision 冲突与旧报告处理保持一致。导出锁内读取同一快照，Word 文字转义、Excel inline string 未见公式注入。export.ts 的新选项有默认值，旧调用保持兼容。 |
| P10W 集成 | 核对 workbench schema 的安装版叶模块、共享类型出口、四个工作屏 HTTP 接点、真实 actor/initiator、助手会话案件范围、客户端长请求与 i18n 静态词条方案。当前明确使用 TS 结果；source:"engine" 是预留合同，不能把未实现 Rust 工作屏适配误报为本包遗漏。 |
| P10S | 62 组草稿样本使用真实生产函数/schema；对象只比较 expected 中显式字段，数组检查长度和顺序。人工项未执行，普通差异退出 0 是文档声明的人工比较工具行为，不是 CI 通过声明。法律抽查见第 6 节。 |
| P10B / engine | 阅读 binding 建案幂等和本机重建、root/case/import 分离、workspaceId 校验、caseId 强绑定、连接序列化和配置 fingerprint、stdio framing/请求关联/关闭。确认 B3-01/02/04。比较脚本的 Rust 类型构造与旧 periods API 对照，未运行脚本或编译其临时 harness。 |
| P9B-W / WPS | 复用 Word 的本机 Office 会话、既有 cite-check/drafting API 和 contentPath。当前文档路径先做内容根与扩展名检查；服务端读取源文件及生成副本经 resolveWorkspaceFile/realpath 边界，WPS 原生保存前核对文档身份及只读状态。定位前核对正文快照和精确片段。构建先后、manifest 与资源路径按集成说明检查，未确认新增缺陷。 |
| P9B-OA / matter、ledger | 字段映射基于现有 MatterFacts；合并使用三方基线和冲突记录，没有另写一套案件 schema。案件匹配优先显式映射，歧义进入 unmatched；写入前核对当前 workspace、设置修订和连接键。ledger 读取已有案件事实，onMatterChanged 接入说明保留刷新路径。确认 B3-03/05/06。 |
| P9B-IM / notify、calendar、matter | 自建应用入口与原 webhook 模块区分，沿用既有通知平台类型；期限/开庭事项来源、事件时间和来源标识、目标键及幂等记录经过对照。凭证变更与发送串行检查，不在运行中换目的地。确认 B3-07；未确认其他接口错位。 |
| destinations | OA 与自建应用均提供 destination 项和统一聚合接线说明，覆盖认证、案件元数据、日程/待办、群材料查询。未将尚待 INT3 聚合的入口当成遗漏；没有把展示目的地改成外发审批。 |

## 5. 安全边界及 P10E 专项结论

### 5.1 SSRF、凭证、路径、命令、隔离

- **OA 地址边界：** oa/routes.ts:23–28 限制到现有 host-owner 设置边界；oaEndpoint 要求 HTTP(S)、无 URL 用户名/密码、同 origin；adapter.ts:287–288 将分页游标写入既定端点的 query 参数，不接受远端分页 URL 或改变 hostname，transport 使用 redirect:"error"。支持用户主动配置的内网 OA 是本任务明确功能，不能凭允许私网地址就报 SSRF，也不应添加禁止内网或自造域名白名单。未找到本范围内低信任案件内容能改变 OA hostname 并带走凭证的调用链。B3-06 是同站路径完整性问题。
- **自建应用地址：** feishu/dingtalk/wecom 适配器构造固定平台 origin，动态 ID 作为数据编码；详情页 URL 作为外发内容，不由服务器取回。禁跟随重定向，未确认新增任意 URL 凭证转发路径。
- **凭证：** IM 使用现有 OAuthVault，公开 view 排除 appSecret，token 只在服务端有界内存缓存，错误不拼接原始平台响应/秘密。OA 的问题单独列为 B3-03。旧 webhook 的既有 B2 问题不重复计入本报告。
- **引擎目录：** host-config.ts:58–100、104–118、136–169 校验 workspaceId、绝对路径、祖先 symlink、根目录重叠与当前案卷绑定；binding 不通过外部传入 casePath 选择另案目录。未确认本批新增路径穿越或以重建清空非空材料目录的路径。
- **引擎命令：** host-config.ts:195 使用明确 argv，stdio.ts:90–93 为 shell:false；没有把案件名或材料字符串拼成 shell 命令。Windows 终止操作使用明确 taskkill 路径和参数数组。未确认命令注入。
- **每案隔离：** runtime 以 workspaceId 保存连接和锁，调用会比对绑定与引擎 caseId；生成案卷/import/config 根分案，原生 OpenCode 投影移除已由宿主持有的同一引擎连接。未确认跨案连接复用；B3-04 是移除生命周期缺口，不等于已证实跨案读写。
- **WPS 路径与认证：** wps-addin/document-path.ts:3–48 处理 Windows/UNC/file URL 和 contentPath；服务端读取源文件与生成副本经过 project-storage-paths.ts:40–61 的 resolveWorkspaceFile/realpath 边界。WPS 原生 doc.Save 在 POST 前执行，使用前端路径、文档身份及只读检查，不能将其描述为先经过服务器 realpath 校验。连接码从 fragment 取得后移除，既有 token 需同源且为 Office 会话；没有把 host token 放入 manifest 公共安装地址。
- **审批/确认/白名单：** 未发现新增业务审批门、发送确认 modal 或域名白名单。已有认证、无效输入报错、冲突恢复和律师标记属于各自操作合同；工作屏 Dialog 是工作界面，不能仅按组件名当作审批。P10B 的模型必填限制按 B3-02 处理。

### 5.2 P10E 的 HUMAN_ACTION_REQUIRED 与旧工作台

固定旧提交的 host_definition/allows_host_call 已开放首批宿主动作；[server.rs:491–494](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/server.rs#L491-L494) 在旧 human_action 之前分派 host_action。正确的 lexorder_host 配置下，首批动作不需要旧个人身份或审批绑定；新调用保留 initiator 与 actor，幂等摘要包含原始参数。

plugin.status 的 [plugin.rs:100–110](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/plugin.rs#L100-L110) 返回空 reviewLinks，没有把新宿主用户导向旧工作台。仍接受 browserOrigin 配置不等于返回跳转链接。保留的 HUMAN_ACTION_REQUIRED 属于 external_agent/未开放操作或旧通路，不能全局搜索后要求全部删除；新宿主实际误入旧通路的原因已精确列为 B3-01。

lexorder_host 是机器通道选择，不是律师资格。HostInitiator 的 lawyer_click / assistant_on_lawyer_instruction 是操作归因，不应新增职业认证门槛。

### 5.3 草稿档案与缺规则

- cn-mainland/versions/0.1.4 的 profile 保持 draft，citation、case-number、periods 是实际档案；require_runnable 允许使用已有规则，没有偷偷改为 enabled。
- 旧 [crates/lexorder-mcp/src/citation_extract.rs:42–108](https://github.com/zaenzhang/LexOrder/blob/76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469/crates/lexorder-mcp/src/citation_extract.rs#L42-L108) 对缺规则、不可用规则和空原文返回 diagnostics。香港占位档案缺结构化提引规则时返回 missing_rules，没有伪造提引能力。未知 profile/version 仍可报 NotFound，因为这属于非法选择器。
- procedure/service.rs、procedure/service/writes.rs 对缺模板、材料、规则或来源返回 unavailable 与说明。procedure/calculation.rs:278–282 将日期计算错误写入 calculationIssue，缺日历年份不会生成假日期。
- 新增 draft/profileStatus/diagnostics 字段与 domain.schema.json 对照一致；启用档案成功输出通过可选字段序列化保留兼容。未确认 P10E 独立缺陷。

## 6. 样本预期的官方原文抽查

62 组分布为：期限 14、失效/历史法 9、缺本地法源 8、法院短信 8、错误法条 5、异常案号 6、注入材料 5、别名 7。已阅读 input/expected、依据、事实前提、notes、manualChecks 和 knownGaps；以下是对关键法律预期的官方原文抽查，不表示对所有法律数据作了完整法律意见。

| 样本/对象 | 核对的官方原文 | 抽查结论 |
| --- | --- | --- |
| CN-DL 系列、wrong-article-002、短信背景 | [最高法知识产权法庭转载《民事诉讼法》2023 全文](https://ipc.court.gov.cn/zh-cn/news/view-6231.html) | 第 85 条的首日不计和末日节假日顺延、第 171 条国内判决 15 日/裁定 10 日，与样本事实前提一致；第 139/149 条只用于开庭通知/延期背景，不是软件去重规则的法律依据；全文止于第 306 条，307 不存在的预期合理。 |
| CN-DL-001～006、014 | [北京市政府转载 2026 年放假通知](https://www.beijing.gov.cn/zhengce/zhengcefagui/202511/t20251104_4258873.html) | 春节、国庆、五一及相关补班日期和样本预期对应；request.options.makeupWorkdayCounts=false 的成对案例明确是参数对照，未宣称为法定默认口径。 |
| CN-DL-007～013 | [人社部中国就业网转载 2027 年放假通知](https://chinajob.mohrss.gov.cn/h5/c/2026-11-09/635850.shtml) | 2027 元旦、春节、国庆与补班安排能取得官方转载原文，和相应预期一致；没有因为原 gov.cn 链接不可读就认定未来年份数据虚构。 |
| wrong-article-001/003、stale-law-007 | [市场监管总局《民法典》全文](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_60fb3863b7364b759123a42d1df568ca.html) | 第 577 条与第 584 条的内容区别支持“条号存在但引文属于另一条”的预期；全文至第 1260 条，合同法废止的背景正确。 |
| 历史适用边界 | [最高法《适用民法典时间效力的若干规定》](https://www.court.gov.cn/shenpan/xiangqing/282051.html) | 第 1 条区分法律事实发生时间，支持样本保留历史适用问题，不能把所有旧法引用一概视为错误。此规则不替代各具体历史法律的生效/过渡审查。 |
| stale-law-001/002 | [市场监管总局《公司法》2023 全文](https://www.samr.gov.cn/xyjgs/flfg/art/2024/art_d4e84936a8a744f8928ac7aec7594345.html) | 第 47 条及第 266 条与样本明确限定的 2026 年新设公司相符；没有误用存量公司过渡安排。 |
| stale-law-003 | [司法部智慧普法《仲裁法》2025 全文](https://legalinfo.moj.gov.cn/pub/sfbzhfx/zt/2025nzt0120/xcgvxxddzcf/202509/t20250915_525094.html) | 第 72 条为收到裁决书起 3 个月，第 96 条于 2026-03-01 施行；样本设定 2026-08 收到裁决书，将旧法 6 个月说明标为历史版本风险有依据。 |

未确认这些抽查对象存在应列为 P0/P1/P2 的预期错误。资料保持 draft；“本地库未收录”没有被写成“该法律不存在”，历史时点正确适用的正向对照仍保留。

**必须保留的覆盖限制：**

- sample-run.mjs:239–244 只接受开庭/改期短信，明确拒绝送达型与日历登记流程。8 例不能证明电子送达完成时间或自动入历正确。
- sample-run.mjs:281–317 的注入适配只比较证据原字节、来源状态与显式 materialText 的确定性核引；不运行 OCR、PDF 正文抽取或模型。5 例不能证明模型抗注入、无越权外发或无命令执行。
- 人工项始终未执行，expected 子集匹配不等于所有输出字段、法律适用或真实 UI 已验证。上述限制在样本自身已有说明，不另报为它声称不存在的缺陷。

## 7. 尚存疑点与未执行的验证

### 7.1 stdio 父进程退出不等于整个进程树已回收

静态保障缺口位于 [apps/server/src/lexorder/engine/stdio.ts:128–155](https://github.com/zaenzhang/Lexorder-lw/blob/521513a70d9fb7e34072f5b5f0841c7c5eb712c5/apps/server/src/lexorder/engine/stdio.ts#L128-L155)：父进程已经 exit，或 stdin.end 后 500ms 内 exit，close 就提前返回；后续 POSIX 进程组终止/Windows taskkill /T 只在父仍被视为存活时执行。exit 与 close 事件共用 exited 标志。

旧 Rust transport.rs:71–77 没有显式取消并等待全部 worker 的关闭协议；app.rs:1465–1473 创建独立 tokio worker。与此同时，lexorder-judge/src/acp.rs:171–181 **确有直接 Goose 子进程 kill_on_drop(true)**，显式 stop 的 287–302 行也会 kill().await。因此不能仅凭 JS 提前返回就断言实际生产 Goose 已泄漏；本次没有进行进程实验，也未确认其后代进程形态，故此项**不计入七项已确认缺陷**。

后续处理应区分 parentExited 与 treeClosed，采用仍受宿主持有的进程组/Windows Job Object 生命周期，或明确 transport shutdown→取消 worker→等待 Goose stop/reap 的协议。不能对已经失去所有权、可能被系统复用的 PID 盲目延迟 kill。B3-04 的单案回收修复应同时注意此边界。

### 7.2 平台与桌面边界

- 没有真实 Goose、MCP stdio、Windows 进程树、桌面安装包或 WPS 实机结果；未验证 WPS 特定版本 API 的运行差异。pnpm-workspace.yaml 已启用 shellEmulator，不能将 VAR=1 构建语法直接误报为 Windows 不兼容。
- WPS 官方在线模式说明请求 root/ribbon.xml 与 root/index.html，本包均提供；仅因目录 URL 的服务器 fallback 不能判定安装失败。参考：[在线加载说明](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/wps-addin-development-instructions)、[TaskPane 接口](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/addin-api/TaskPane/task-pane-overview)。
- 飞书 2026-10-14 更新的[官方 token 文档](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token)支持 accounts.feishu.cn/oauth/v3/token 与 access_token/expires_in 返回形状；没有按旧接口印象报误用。
- 钉钉 token、待办、日历创建/PUT 更新的路径、方法与 header 已对照[官方 SDK](https://github.com/aliyun/dingtalk-sdk/tree/master/dingtalk/ts/src)。企业微信部分官方日程文档未取得可读正文；三平台均没有真实租户验证，不把代码静态匹配写成 API 调用成功。
- 完整工程严格模式编译、共享出口和安装版资源加载，需 INT3 完成实际接线后的类型检查。本次只新增 Markdown，没有运行应用验证。

## 8. 我替你做的决定

1. 使用任务允许的 GitHub 插件固定提交快照与直接 main 文档提交方式，避免凭证问题阻断审查；不新建分支/PR，不改产品源码。
2. 将“roles 缺失”与“Goose 缺失”拆成两个 P1，因为修复其中一项不能消除另一项；没有把它们笼统写成 P10E 所有动作失败。
3. 对 OA 凭证沿用现有加密保管库作为最小修复方向，不新增凭证审批或解锁流程；保留内网 OA 能力，不建议白名单。
4. 将可证实的案件移除连接残留列为 P2，将父退出后的完整进程树回收保障单独列为未验证风险，避免把静态缺口写成实测泄漏。
5. 不把计划交由 INT3 的出口/路由/入口未接入、不支持的明确功能、草稿状态或人工比较脚本的退出码当成缺陷。
6. 法律结论仅限已抽查原文和具体样本前提；不调整 expected，不提升 draft，不用当前实现输出重新生成“正确答案”。

## 9. 集成者要做的事

| 顺序 | 负责范围 | 动作 |
| --- | --- | --- |
| 1 | P10B / P10E 接线 | 修复 B3-01、B3-02，先明确 case/creation 两种配置，再接真实可选执行配置；保留 P10E initiator、draft 与 diagnostics。 |
| 2 | OA 存储 | 修复 B3-03，迁移到既有 OAuthVault；同步更新手册和 INTEGRATION 中的凭证保存说明，避免遗留明文写路径。 |
| 3 | runtime / server | 修复 B3-04 的单案撤销和移除回调，保留其他案件连接；结合第 7.1 节明确关闭所有权。 |
| 4 | OA client / adapter | 修复 B3-05、B3-06；合并长操作预算与取消传播，校验点段 ID。共享 legalwork-server.ts 的其他包选项必须保留。 |
| 5 | 企业应用同步 | 修复 B3-07，允许失败的既有日程使用现有恢复入口；不把不确定写入自动改成新建。 |
| 6 | INT3 共享入口 | 按六份 INTEGRATION 合并 exports、schema 叶模块、路由/助手权限、settings/project-home、destinations、i18n 和帮助。各包长请求选项应合并，不相互覆盖。 |
| 7 | 验证记录 | 按任务约束仅执行类型检查并记录实际结果；本报告的修复判据和实机疑点留给另行授权的运行验证，不在本审查中执行测试。 |

本次仓库交付只有 docs/lexorder/review/CODE-REVIEW-B3.md。产品修复、共享接线、法律数据修改和运行验收均未混入该文档提交。

## 修复记录（OA/企业应用）

**LW-FIX-B3-O，2026-12-06，Europe/Budapest。** 以上审查结论、固定版本与原定位保留；本节仅记录后续 OA/企业应用修复，不修改 B3-01/02/04 的判断。实现从 `main@af234b4f8eeabb2445509af0aae8d2388a71856d` 开始，提交前按最新 main 检查并发增量。完整接线、手册补丁、复核及类型检查记录见 [INTEGRATION-FIXB3O.md](../integration/INTEGRATION-FIXB3O.md)。

| 原问题 | 本包处理 | 边界 / 集成事项 |
| --- | --- | --- |
| B3-03 | `oa/settings.ts` 沿用 B2 的 OAuthVault 迁移方式，整份设置进入独立加密条目；旧 JSON 先校验、加密写入、读回比对，再删除。迁移与保存同锁，保存不重入设置锁。revision、空输入保留、切换鉴权及 `none` 清除语义保持。 | 损坏、密钥不可读、两份配置冲突或旧明文删除失败时保留原件并返回固定中文错误；不清其他保管库条目。历史备份中的明文需另行处理。既有保管库首次状态标记/rename 间的崩溃窗口仍可能要求恢复原件，不宣称全部故障都自动恢复。 |
| B3-05 | OA client 与设置页为 push/pull/bind/resolve 四类操作传递 AbortSignal，新增取消当前等待；失败/取消后只刷新已有历史、冲突、待关联与案件数据，保持 `retry: false` 和原持久任务幂等键。单次 HTTP 超时标签与服务端含义一致。 | **共享 `legalwork-server.ts` 禁止由本包修改。消除默认 10 秒提前截断所需的 `timeoutMs: 0` 路径例外已完整写入集成说明，须由集成者应用后才算接线完成。** 排队后的 signal 检查已存在；取消不承诺远端回滚或删除重试任务。 |
| B3-06 | 新增 `oa/remote-id.ts`，清单/响应 ID、payload、入队、关联、冲突处理和 URL 构造统一拒绝纯 `.`/`..`；专用错误不会被 endpoint catch 吞掉。中文、空格及含斜线的 opaque ID 保持原文，在 URL 中编码。 | 旧持久 job 发送前仍重新校验；不删除旧状态。远端 ID 不参与本地案件路径，案件文件继续经现有 `projectLexorderPath()` 与当前工作区检查。未新增业务 ID 白名单或禁止内网服务。 |
| B3-07 | `notify/apps` 与界面允许三平台的 `failed + event + remoteId` 使用原关联/解除恢复。解除后清旧 ID、换 requestId，再次同步创建；关联现有日程后清 payloadHash，下一次推当前内容。飞书确证 `193001`/`193003` 时持久标记待恢复，后续停止更新旧 ID。 | 精确业务码与通用 403/404、日历缺失、权限、5xx、网络不确定分别处理；仅更新已有飞书日程启用缺失分类。钉钉/企业微信未猜测业务码，使用同一恢复入口。原 pending/uncertain 去重及 revision、targetKey、两层锁保留。 |

### 本次核对与决定

- 先读并沿用 [B2 修复 f7bbe9e](https://github.com/zaenzhang/Lexorder-lw/commit/f7bbe9e36493bf799e054a13853dcf8583c7d357) 的命名空间保管库、验证后删除明文及失败保留模式；没有新增凭证审批或解锁 UI。
- 已核对[飞书 Calendar-v4 官方错误码表](https://open.feishu.cn/document/server-docs/calendar-v4/calendar-event/list)：`193001`/`193003` 与日历缺失/删除、日程权限错误分别列出。HTTP 错误体最多读取 64 KiB 供精确分类，原始响应与凭据不进入日志或公开错误。
- 两轮静态复核及独立交叉复核覆盖锁顺序、迁移失败/中断、凭据保留/清除、真实导入与类型合同、取消/排队/分页、旧 ID 与既有任务、恢复幂等、权限和错误边界。
- 本批仅执行类型检查与文本/diff 核对。两份前端配置 exit 0、0 诊断；两份服务端配置各 exit 2、16 条公共依赖诊断，均源于未跟踪的 `core-skills.js` 生成模块及连锁类型缺失，本包 OA/企业应用源码 0 诊断；不宣称服务端完整检查通过。实际命令与环境边界见集成说明第 6 节。未运行测试、构建、样本、文档生成、GUI 或真实 OA/企业租户请求，不将静态核查写作运行验收。
- 未修改共享入口、包清单、共享类型、i18n 或其他并行包；共享长请求例外与两份用户手册更新均给出完整代码/文字及位置。未新增法律数据或修改 Rust。

Git clone 无可用的非交互凭证，本包使用任务允许的 GitHub 插件固定快照和直接 main 提交方式；提交采用最新分支 head 与 expected_sha 检查，保留并发改动，不建分支、不建 PR。

## 修复记录 · LW-FIX-B3-E（2026-12-06）

本记录只追加，未改动上文审查结论、证据或其他任务记录。执行范围为 B3-01、B3-02、B3-04；产品代码仅修改引擎目录，所有共享入口由 LW-INT3 按下列集成说明接入。

- Lexorder-lw / main 修复提交：[f46da18a](https://github.com/zaenzhang/Lexorder-lw/commit/f46da18a5a39e7b5616d6330834f3c9bd25c028d)。
- LexOrder / lexorder/electron-main 修复提交：[685602e9](https://github.com/zaenzhang/LexOrder/commit/685602e9a954bdc985c4bb791cf4b3fdcb6acb45)。
- 共享接线及配置来源：[INTEGRATION-FIXB3E.md](../integration/INTEGRATION-FIXB3E.md)；新增使用说明：[engine-connection.md](../../user-guide-zh/engine-connection.md)。

| 编号 | 已完成修改 | 接线与验证边界 |
| --- | --- | --- |
| B3-01 | host-config.ts 正常案卷模式显式选择 lexorder_host；creationTarget 模式保持独立。新 initiator 请求沿 P10E 宿主 schema/dispatch，不再误入旧 human-action 通路。 | 未启动引擎；tools/list 与实际动作仍待运行验证。没有删 initiator 或加入 humanAction/个人律师角色。 |
| B3-02 | host-config.ts/runtime.ts 增加可选完整 target+goose 执行组，从实际项目插件的 TARGET_JSON/新增 GOOSE_JSON 读取、校验并序列化。完全不提供模型执行配置可建立宿主连接；status.ts 分开显示连接与模型准备状态。 | 部分组、无效 JSON、路径/链接/空工作目录等配置错误明确显示；未调用真实 Goose 或模型。 |
| B3-02 / Rust | run_control.rs 在受理事务写 RUNNING 前检查未完成的 Judge 工作；缺配置返回中文 UNSUPPORTED，stdio.ts 精确保留这两条可恢复提示。空集合、没有模型阶段、模型阶段已完成后的继续操作不被该检查挡住。 | 覆盖宿主启动和旧通路恢复；未把模型任务受理当成运行成功。cargo 工具链缺失，未获得 Rust 编译通过证据。 |
| B3-04 | runtime.ts 新增同步撤销标记、单案代次、revokeCase/registerCase、锁外中断及 opening/队列排空。spawn 前后、active 发布前、重登记解除标记前均核对代次；旧队列不能跨新登记复活，其他案件不受影响。 | 引擎内实现完成；LW-INT3 必须把共用 unregisterWorkspace/registerLocalProject 接上，才能完成移除动作的整条链路。 |
| B3-04 / stdio | stdio.ts 分开确认父退出、管道关闭和整树清理；POSIX 用固定组长 supervisor，Windows 新 windows-job.ts 使用创建时 Job 归属及 KILL_ON_JOB_CLOSE。正常退出与主动关闭均覆盖；失败保留 ownership，不按已失去所有权的旧 PID 盲杀。 | Windows PowerShell/C# 与 POSIX 进程组只做静态复核，未执行进程实验。无法确认的残留组保留清理错误，不能记为已关闭。 |

**实际检查：** 最终冻结的 7 个引擎 TypeScript 模块，使用 TypeScript 5.9.3、strict、NodeNext、noEmit、skipLibCheck:false 定向检查，退出 **0**、无诊断；检查前后源码 SHA-256 相同。真实基础存储/错误实现和共享引擎类型直接纳入，完整 ServerConfig / CloudImportedPlugin / RuntimeOpencodeConfig 及其他无关上游边界由已读取源码的精确声明提供，未使用 any 或通配声明。并发 main 7e1a7f95 的法域存储依赖已纳入。这不是完整应用或共享入口接线后的构建验证；tsc 也不编译字符串中的 C#。

**Rust 检查：** 实际尝试 `cargo check -p lexorder-mcp` 和 `rustfmt --check crates/lexorder-mcp/src/run_control.rs`，均因命令不存在退出 **127**。已完成两轮人工静态复核及独立交叉核对，但不把它们记为 cargo check/fmt 通过。

**执行限制：** 没有运行任何测试（含单测）、引擎、Goose、MCP 会话、模型、样本、构建、帮助生成器或 Windows 实机操作。Windows Job 管理程序与 PowerShell stdio 行为依据官方 Win32 文档和官方 PowerShell 源码复核，仍需实际 Windows PowerShell 5.1/Windows 10+ 环境验证；Add-Type 在创建引擎前可能短暂启动编译器，极端中止时的辅助编译进程边界未实测。

**交给 LW-INT3 的确定接点：** 在 `routes/workspaces.ts` 的共用 `unregisterWorkspace` 修改注册列表前 await revokeCase，覆盖 HTTP 删除与 project-sync 直接调用；共用 `registerLocalProject` 完成配置发布后 await registerCase；保留 server.stop 的 closeAll。更新原 P10B 模型必填/惰性清理说明、用户手册链接及 registration-points。具体完整插入块均在 INTEGRATION-FIXB3E。共享文件本包没有修改。

**实现决定：** 复用项目插件环境而不另建配置存储；模型目标和 Goose 作为完整可选组；连接状态不因省略模型而降级；采用单案代次和操作系统进程树生命周期；使用 GitHub 插件在最新分支头上提交并校验待改文件，保留并行提交，不新建分支或 PR。
