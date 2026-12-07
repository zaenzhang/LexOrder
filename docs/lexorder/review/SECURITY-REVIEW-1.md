# LW-SEC-REVIEW · SECURITY-REVIEW-1

## 0. 状态与固定审查基线

- 任务：`LW-SEC-REVIEW`；日期：2026-12-07（Europe/Budapest）。
- 仓库／目标分支：`zaenzhang/Lexorder-lw`／`main`；不新建分支、不创建 PR。
- 固定源码 SHA：`f6ade821f4c89a04dfc490676a029c0603512550`。下文源码行号和链接均指向该提交；审查期间并行进入 main 的变更不自动算作本报告已经验收。
- 任务依据：[`full-SECREVIEW.md`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/docs/lexorder/dispatch/batch7/full-SECREVIEW.md)，已读根 `AGENTS.md`、`registration-points.md` 中相关接点；所经源码与报告父目录未发现额外 `AGENTS.md`。
- 写入范围：仅本次新增的 `docs/lexorder/review/SECURITY-REVIEW-1.md`。后续分段提交只续写本报告，不修改共享文件、应用代码、既有报告或手册。
- 当前状态：**分段 1 已完成，完整结论尚待后续分项核验。** 本阶段尚不提供最终问题数量。

## 1. 范围、方法与安全边界

范围为 `apps/server/src/lexorder/**`、`apps/server/src/routes/lexorder.ts`、桌面主进程 Lexorder 接点、WPS 加载项静态服务、OA／邮箱／企业群／微信适配器及引擎 sidecar 启动。仅跟进建立调用链所必需的公共鉴权、文件存储、凭据仓库和客户端消费片段。按固定 SHA 读取路径和必要行段，没有下载整个仓库快照。

审查从不可信输入沿调用方、校验点到实际文件／网络／进程／渲染操作追踪，同时寻找能否阻断攻击的现有控制。只有可说明实际可达入口、攻击者权限、被跨越边界和影响的问题才列为漏洞；把主人主动配置的私有服务 URL、受信任安装目录、已有权限范围内操作与真正的越权区分。修法限于实现校验、转义、资源预算和最小权限存储，不建议新增确认弹窗、产品门禁或服务白名单。

| 资产／边界 | 本次核验重点 |
| --- | --- |
| 案件材料与支持目录 | 相对路径、绝对路径、symlink／junction、读写目标及历史根映射。 |
| HTTP 客户端／会话工具 → 其他案件 | bearer／host／Office／agent 身份，案件、会话、私有 wiki 与工时可见性。 |
| 凭据 → 配置文件、日志、API 返回 | 加密仓库、文件权限、脱敏投影、错误回显、迁移残留。 |
| 本机 → 外部服务 | 可配 baseUrl、回调、重定向、凭据绑定、响应大小与超时。 |
| 材料 → 解压／解析／HTML | 请求体与解压预算、文件格式、路径、HTML 转义和渲染上下文。 |
| 宿主 → 子进程／本地监听器 | spawn 参数、shell、环境变量、绑定地址、CORS、WPS 配对。 |

执行限制：本阶段为静态源码核验；没有运行项目测试、构建、安装依赖、启动真实邮箱／OA／引擎或上传真实案件材料。后续如做离线合成验证，必须单独列明实际命令、结果及其不能证明的边界。

## 2. 已完成：公共路由与文件边界

### 2.1 公共文件解析不能误报为“没有 realpath”

[`project-storage-paths.ts:14–30,40–61`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/project-storage-paths.ts#L14-L61) 对现有目标使用 `realpathSync.native`，对不存在的新文件递归解析最近已存在的父目录，再检查真实路径是否仍在根内。`resolveWorkspaceFile` 还拒绝空路径／NUL、根目录误用和词法越界，并区分材料根与支持根。

[`lexorder/json-store.ts:21–33`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/json-store.ts#L21-L33) 对 `.legalwork` 元数据路径逐段 `lstat` 并拒绝 symlink；[`legal-context-store.ts:11–14,39–43`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/legal-context-store.ts#L11-L43) 读写沿用该路径。以上可排除静态预置的普通链接逃逸；**不等于已验证并发替换目录时的系统级无竞争打开语义**，后者需具体攻击能力和可复现实证，不能仅按抽象 TOCTOU 计作漏洞。

### 2.2 路由内缺少重复检查，不等于跨案件越权

[`server.ts:1087–1107`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1087-L1107) 定义私人工时与 wiki 访问检查；[`server.ts:1265–1289`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1265-L1289) 在调用路由 handler 前，根据 `route.params.id / workspaceId` 执行公共检查，并检查目录声明。因此审查不能只看 `routes/lexorder.ts` 的局部 wrapper 就认定 wiki 越权。

[`wiki/agent-access.ts:222–295`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/wiki/agent-access.ts#L222-L295) 将第一方 Lexorder 工具路径映射到案件 ID；[`wiki/agent-access.ts:312–407`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/wiki/agent-access.ts#L312-L407) 校验 runtime secret、服务端登记的会话来源、真实工作目录，并要求工具路径的案件等于该会话案件。[`routes/lexorder.ts:626–637`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/lexorder.ts#L626-L637) 的核引入口另核对会话／案件关系及实际引擎会话。

### 2.3 本地 API 的 CORS 不能当作身份认证

[`server.ts:1698–1758`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1698-L1758) 的 CORS 只生成响应头；实际 client／host 路由分别验证 bearer／host token。[`server.ts:1180–1202`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1180-L1202) 对 Word／WPS 加载项响应直接返回，不叠加通用 CORS，配对入口继续由独立 Office 连接逻辑核验。本阶段没有把启用 CORS 本身等同于无认证访问。宿主的默认监听地址与 WPS 配对细节留待后续小节。

## 3. 待完成

- 案件材料处理、导出、压缩包／上传预算与 HTML／Markdown 消费链。
- OA、邮箱、企业群、微信与监控适配器的网络和凭据流。
- 桌面 IPC、WPS 静态服务、sidecar 和模型资源链。
- 剩余 Lexorder 模块、独立候选复核、分级结论、覆盖限制及最终提交复核。

## 进度（只追加）

- 2026-12-07／分段 1：完成任务与基线固定、范围映射、公共 realpath／元数据链接检查、HTTP 与 agent 案件边界核验；仅新增本报告并推送 main。下一步完成案件文件、适配器与宿主分项。
