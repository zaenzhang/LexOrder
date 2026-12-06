# LW-FIX-B3-E · 引擎接入修复与共享接线

范围：CODE-REVIEW-B3 的 B3-01、B3-02、B3-04。实现修改仅在 `apps/server/src/lexorder/engine/`；新增本文和中文帮助。原审查报告只在末尾追加修复记录。共享入口、工具注册、i18n、类型出口和 registration-points 均交由 LW-INT3 接入。

源码起点：Lexorder-lw `af234b4f8eeabb2445509af0aae8d2388a71856d`；Rust 起点 `76f0d4b4dfe42f7d9cabb930ccf0c4db5de51469`。提交时保留其他并行任务的 main 增量。Rust 配合修复已直接提交到 [LexOrder / lexorder/electron-main：685602e9](https://github.com/zaenzhang/LexOrder/commit/685602e9a954bdc985c4bb791cf4b3fdcb6acb45)。本包 main 的修复提交编号见 CODE-REVIEW-B3 末尾修复记录。

## 一、已完成的实现

| 编号 | 行为 |
| --- | --- |
| B3-01 | 正常案卷 host.json 明确写入 `roles: ["lexorder_host"]`，使用 P10E 的 initiator schema 和宿主动作分派；创建连接仅使用 creationTarget，不携带宿主角色或模型执行组。 |
| B3-02 | 可选执行组完整包含 target 与 goose；读取真实项目插件的 MCP 环境设置并序列化进案卷 host.json。完全省略时仍可连接、提引、标记和导出已有结果。状态显示与模型执行是否配置分开。 |
| B3-02 / Rust | validate_control_write 在 RUNNING 受理提交前检查尚未完成的 Judge 工作。缺 Goose 或模型目标时返回中文 UNSUPPORTED；没有模型工作、空集合、模型阶段已完成后的继续操作不被该检查阻断。 |
| B3-04 | runtime 提供可等待的 revokeCase/registerCase；同步撤销并递增单案代次，在锁外中断持有连接，再等待 opening 和该案队列完成。旧请求不能在新登记后复活；其他案件不受影响。 |
| B3-04 / stdio | 分开记录父退出、stdio 关闭与树回收。Windows 用独立 Job 管理程序持有非继承的 KILL_ON_JOB_CLOSE 句柄，在 CreateProcess 时把引擎加入 Job；POSIX 用固定 shell 保持进程组组长，正常引擎退出时回收全组，主动关闭对仍持有的组执行终止。失败保留清理所有权。 |

本次没有增加 humanAction、policyApproval、个人律师角色、数据外发审批、确认弹窗或业务白名单。initiator 仍由真实调用来源提供，不为兼容旧 schema 删除它。

## 二、执行配置来源与合同

来源为已安装的项目级引擎插件，在既有运行时 MCP 连接设置中的 `environment`（或原生 `env`）。`resolvePackage` 继续读取 `readInstalledCloudPlugins` 与 `readRuntimeOpencodeConfig`，不从工具参数、案件文书或模型输出接收程序路径。

以下两项为可选的一组：

| 环境字段 | 内容 |
| --- | --- |
| `LEXORDER_ENGINE_TARGET_JSON` | Rust PolicyTarget 的 JSON：必填 provider、model、local、crossesBorder；已有 vendor/location/configurationHash/jurisdictionTransfers 元数据继续支持。provider 选择实际配置的 Goose provider ID；vendor 是独立厂商元数据。 |
| `LEXORDER_ENGINE_GOOSE_JSON` | 新增的 Goose 执行 JSON：executable、expectedVersionOutput、workingDirectory、timeoutSeconds，以及可选 extractionConcurrency。 |

Goose JSON 的完整 TypeScript 形状如下；从实际已安装程序及宿主设置取得每个值，不把示例值或占位值写入生产配置：

```ts
type GooseExecutionSettings = {
  executable: string;             // 现有普通文件的绝对路径，不使用链接
  expectedVersionOutput: string;  // 真实固定版本输出，原样保留
  workingDirectory: string;      // 现有空目录的绝对路径，不使用链接
  timeoutSeconds: number;        // 1..600 的整数
  extractionConcurrency?: number; // 1..8 的整数，省略为 4
};
```

宿主写入现有连接环境时使用 `JSON.stringify` 序列化目标与 Goose 设置，不拼接 shell 命令。完全不需要模型时同时移除这两项；仅填一项、空字符串、非法 JSON 或字段不完整会显示可操作的配置错误。该兼容决定防止旧 TARGET_JSON 被继续误当作完整执行配置。

生成 host.json 前检查 Goose 程序/工作目录的绝对路径、普通文件/真实目录、祖先链接和空目录；它们不能与材料根或引擎案卷根相互包含，工作目录还须与生成配置及导入目录分开。运行时保留 Rust 的真实版本核对。这里没有运行 Goose 来探测或虚构版本。

配置组及连接环境进入现有包身份和 host 配置指纹，变更后释放旧连接并重新生成配置。密钥不写入 host.json 或案件绑定。原四项资源路径仍是案卷连接所需的配置；没有模型设置只影响需要模型的运行。

## 三、LW-INT3 必接：共用案件移除与登记

### 3.1 `apps/server/src/routes/workspaces.ts` 导入区

加入以下完整导入；文件如已导入同名符号则复用：

```ts
import { getLexorderEngineRuntime } from "../lexorder/engine/runtime.js";
```

### 3.2 `unregisterWorkspace` 的第一步

在导出的 `unregisterWorkspace(config, workspace)` 函数体内、原 `const before = config.workspaces.length;` 之前插入：

```ts
await getLexorderEngineRuntime(config).revokeCase(workspace.id);
```

保留后续 revokeWikiProjectEverywhere、注册列表/授权根删除、commitRegisteredEngineProjects 和返回逻辑。必须 await：清理失败时尚未删除案件登记，原删除入口仍能再次清理；后续持久化失败也不会留下本次应回收的连接。

不要只加在 `server.ts` 的 onProjectRemoved：HTTP DELETE 在 unregisterWorkspace 之后才调用这个回调，而 `project-sync.ts` 的 removeCopy 直接调用 unregisterWorkspace，会绕过 HTTP 回调。共用函数中的接线覆盖两条路径；onProjectRemoved 保留原 noteProjectRemoved 逻辑，无需重复关闭。

同步 removeCopy 在调用 unregisterWorkspace 前已有其自身下载副本删除逻辑；本包不改变这一顺序，不宣称同步物理删文件之前已回收引擎。

### 3.3 `registerLocalProject` 的末尾

把原末尾两行局部代码替换为以下完整块；其余登记流程保留：

```ts
const persisted = await commitRegisteredEngineProjects(
  config,
  () => persistServerWorkspaceState(config, [workspace]),
  workspace,
);
await getLexorderEngineRuntime(config).registerCase(workspace.id);
return { workspace, persisted };
```

这个共用函数覆盖 UI、助手和同步入案。registerCase 没有撤销标记时为幂等操作；存在标记时先等待旧清理完成，再核对代次并开启新生命周期。登记等待期间发生更晚的撤销，原登记不会解除新撤销。

`commitRegisteredEngineProjects` 发布原生配置时可能先调用 projectConnectors；runtime 已确保撤销期间仍过滤引擎连接器，不抛撤销错误、不启动引擎、不提前解除撤销。因此可以在发布成功后调用 registerCase，不会形成重登记死锁。

### 3.4 应用停止

`INTEGRATION-P10B.md` §4.3 的 `server.ts` 接点继续需要保留：在停止后台回调后、释放其他服务资源前执行：

```ts
await getLexorderEngineRuntime(config).closeAll();
```

单案移除不能代替为 closeAll，也不能通过增加全局 stopRevision 关闭一案。revokeCase 本身不删除任何案件文件、绑定或配置。

## 四、LW-INT3 更新说明与帮助入口

### 4.1 原 `INTEGRATION-P10B.md`

§3 关于 TARGET_JSON 必填的文字，以本文第二节的「可选完整执行组」替换。§4.3 末段关于案件移除惰性清理的说法替换为：

```md
退出时等待 closeAll；插件卸载或配置变化仍由运行时同步释放旧连接。案件移除必须在共用 unregisterWorkspace 内先 await revokeCase；明确重新登记成功后调用 registerCase，不能依赖移除后的状态查询触发回收。详见 INTEGRATION-FIXB3E.md §3。
```

### 4.2 `docs/user-guide-zh/16-engine-workbench.md`

在「律迹引擎 → 安装和开启」中，将以「若显示缺少引擎资源目录、法域目录、资料库目录或模型目标配置」开头的一段替换为：

```md
若显示缺少应用资源、工具、法域或引擎资料库目录，请按发布包说明补齐。连接、提引、律师标记和已有结果导出无需先配置模型；只有需要模型判断的运行才要求真实模型目标与配套 Goose 执行配置。详见[引擎连接、模型配置与案件移除](engine-connection.md)。
```

新增帮助页本包已提交。若当前分支已有新的帮助组织方式，保留其导航，只接上这段修正与链接。按本任务仅类型检查的约束，本包没有运行帮助生成器。

### 4.3 `docs/lexorder/registration-points.md`

实际接线后新增本包条目，并以最终源码填写位置：

```md
## LW-FIX-B3-E · 引擎宿主与单案生命周期修复

| 既有文件 | 接线用途 |
| --- | --- |
| apps/server/src/routes/workspaces.ts | 共用 unregisterWorkspace 先 await revokeCase；registerLocalProject 完成配置发布后 await registerCase。 |
| apps/server/src/server.ts | 保留应用停止时 await closeAll 的 P10B 接点。 |
| docs/lexorder/integration/INTEGRATION-P10B.md | 模型必填改为可选完整执行组，删除案件移除依赖后续状态读取的旧说明。 |
| docs/user-guide-zh/16-engine-workbench.md | 修正模型配置说明并链接 engine-connection.md。 |
```

## 五、检查、来源与剩余运行验证

实现经过两轮静态复核，覆盖 Rust 字段与宿主 schema、真实相对导入、状态含义、并发撤销/重登记和进程所有权。最终 7 个引擎模块以 TypeScript 5.9.3、strict、NodeNext、noEmit、skipLibCheck:false 定向检查通过（退出 0，无诊断），检查前后源码 SHA-256 一致。检查期间已同步 main 7e1a7f95 的只读法域存储依赖。提交编号追加在 CODE-REVIEW-B3 的修复记录。

检查只运行定向 TypeScript `tsc --noEmit`。临时检查环境使用真实引擎源码、JSON/文件锁实现、共享引擎类型与完整 ServerConfig / CloudImportedPlugin / RuntimeOpencodeConfig；大型无关上游边界按实际源码提取精确声明，未用 any 代替本包合同。该结果不等于整个应用、共享接线完成后的构建或运行验收。

Rust 已尝试 cargo check 与 rustfmt --check，但本环境没有 cargo/rustfmt，均退出 127；没有把静态阅读写成编译通过。未运行测试（含单测）、引擎、Goose、MCP 会话、模型、样本、构建、帮助生成器或 Windows 实机操作。

核对来源：本仓任务单、CODE-REVIEW-B3 对应三节、registration-points、P2/P4/P5/P5C/P6/P10B 集成说明、原生项目登记/同步代码及配置存储；旧仓的 config/plugin/server/app/host_action/run_control 与 judge ACP 实现。Windows 进程管理依据微软的 [UpdateProcThreadAttribute](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute)、[Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) 和 [CreateProcessW](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw)。

仍需在共享接线完成后另行核对：Windows 10+ 的 PowerShell/C# Job 管理程序与 stdio、POSIX 的进程组及管道关闭、引擎真实版本输出、模型端到端执行、双案移除隔离与重新登记。Windows 管理程序不调整系统策略，不能启动时原样报错；本轮没有实机证明。对已失去组长所有权且仍观察到残留组的异常情况，仅保留清理错误，不使用可能复用的旧 PID 继续发信号。

## 六、我替你做的决定

1. 采用现有项目插件连接环境作为配置来源，新增 Goose JSON，避免引入另一套设置存储；target 与 goose 成组提供。
2. 连接状态继续沿用已有共享类型，只在 message 展示模型是否配置；不改共享 UI 或翻译文件。
3. Rust 在既有受理事务内检查模型执行配置，覆盖宿主启动与旧通路恢复；无需模型的动作保持可用。
4. 撤销接在共用注销函数，恢复接在共用登记函数；同时覆盖用户操作与同步调用，不依赖已经不可访问的案件路由。
5. Windows 使用 Job 生命周期，POSIX 保持进程组组长到引擎退出；关闭失败保留所有权，不把父退出当作完整回收。
6. git clone 缺少非交互凭证时使用任务允许的 GitHub 插件方式提交，更新分支前核对最新 head 与待改文件，不新建分支、不建 PR。
