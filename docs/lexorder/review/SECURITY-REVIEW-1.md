# LW-SEC-REVIEW · SECURITY-REVIEW-1

## 0. 状态与固定审查基线

- 任务：`LW-SEC-REVIEW`；日期：2026-12-07（Europe/Budapest）。
- 仓库／目标分支：`zaenzhang/Lexorder-lw`／`main`；不新建分支、不创建 PR。
- 固定源码 SHA：`f6ade821f4c89a04dfc490676a029c0603512550`。下文源码行号和链接均指向该提交；审查期间并行进入 main 的变更不自动算作本报告已经验收。
- 任务依据：[`full-SECREVIEW.md`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/docs/lexorder/dispatch/batch7/full-SECREVIEW.md)，已读根 `AGENTS.md`、`registration-points.md` 中相关接点；所经源码与报告父目录未发现额外 `AGENTS.md`。
- 写入范围：仅本次新增的 `docs/lexorder/review/SECURITY-REVIEW-1.md`。后续分段提交只续写本报告，不修改共享文件、应用代码、既有报告或手册。
- 当前状态：**分段 2 已完成：公共边界和通信适配器已核验；完整结论尚待案件导出候选及宿主分项归并。**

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

[`server.ts:1087–1107`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1087-L1107) 定义私人工时与 wiki 访问检查；[`server.ts:1258–1282`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1258-L1282) 在调用路由 handler 前，根据 `route.params.id / workspaceId` 执行公共检查，并检查目录声明。因此审查不能只看 `routes/lexorder.ts` 的局部 wrapper 就认定 wiki 越权。

[`wiki/agent-access.ts:222–295`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/wiki/agent-access.ts#L222-L295) 将第一方 Lexorder 工具路径映射到案件 ID；[`wiki/agent-access.ts:312–407`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/wiki/agent-access.ts#L312-L407) 校验 runtime secret、服务端登记的会话来源、真实工作目录，并要求工具路径的案件等于该会话案件。[`routes/lexorder.ts:613–621`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/lexorder.ts#L613-L621) 的核引入口另核对会话／案件关系及实际引擎会话。

### 2.3 本地 API 的 CORS 不能当作身份认证

[`server.ts:1707–1758`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1707-L1758) 的 CORS 只生成响应头；实际 client／host 路由分别验证 bearer／host token。[`server.ts:1180–1202`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/server.ts#L1180-L1202) 对 Word／WPS 加载项响应直接返回，不叠加通用 CORS，配对入口继续由独立 Office 连接逻辑核验。本阶段没有把启用 CORS 本身等同于无认证访问。宿主的默认监听地址与 WPS 配对细节留待后续小节。

## 3. 已完成：通信适配器、凭据与材料渲染

**本分项没有确认可独立成立的安全漏洞。** 以下结论来自入口到实际操作的源码链路，不能外推为真实供应商、部署系统或全部上游预览器已经通过动态渗透测试。

| 面向 | 已核实的控制与固定 SHA 证据 |
| --- | --- |
| OA 入口与密钥 | [`oa/routes.ts:16–33`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/routes.ts#L16-L33) 为 host-owner、拒绝 agent 配置操作；[`oa/settings.ts:45–99`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/settings.ts#L45-L99) 将 secret 放入现有 Vault，迁移核对后清理旧明文，公开视图不返回 secret。 |
| OA SSRF／回调 | [`oa/settings.ts:123–151`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/settings.ts#L123-L151) 约束 HTTP(S)、userinfo、query/hash 与 endpoint 同源；[`oa/transport.ts:30–63,74–104`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/transport.ts#L30-L104) 禁止跟随重定向，流式限制请求／响应 10 MiB，异常不返回 URL、凭据或 provider body。分页由 endpoint + cursor 构造，不抓取响应中的任意 URL。 |
| OA mapping／标识 | [`oa/remote-id.ts:3–13`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/remote-id.ts#L3-L13) 拒绝单独点段；[`oa/mapping.ts:33–55,118–149,165–190`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/oa/mapping.ts#L33-L190) 拒绝原型链字段、链接文件及超预算 mapping；表达式是数据，不执行代码。 |
| 邮箱本机能力与案件 | [`mail/bridge.ts:14–38,60–68`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/bridge.ts#L14-L68) 为 127.0.0.1、随机能力 token、恒时比较、拒绝 Origin、有请求和在途数量预算；[`mail/runtime-config.ts:45–75`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/runtime-config.ts#L45-L75) 闭包固定案件，案件根改变即失效，不接受请求体覆盖 workspace。 |
| 邮箱凭据／IMAP／SMTP | [`mail/accounts.ts:15–49`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/accounts.ts#L15-L49) 账号 secret 进入 Vault；[`packages/lexorder-mail-mcp/src/client.ts:19–58,91–116`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/client.ts#L19-L116) 验证 TLS、强制 STARTTLS、关闭 raw log，禁止 SMTP 任意文件／URL 附件读取，并对邮件流计数。 |
| EML、微信与 XSS | [`mail/materials.ts:88–130`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/mail/materials.ts#L88-L130) 的整理稿做 Markdown／HTML 转义，HTML 带 CSP 且不加载原附件 HTML；[`mail-import-dialog.tsx:112`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/mail/mail-import-dialog.tsx#L112) 使用 React 文本；[`mail-mcp/src/server.ts:87–91`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/server.ts#L87-L91) 输出删除 HTML。不能仅因读取 API 存在 html 字段就报 XSS。 |
| 解析和上传 | [`parse-source.ts:11–31`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/lexorder-mail-mcp/src/parse-source.ts#L11-L31) 限 MIME parts／嵌套／附件／文字；[`wechat/import.ts:37–170`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/wechat/import.ts#L37-L170) 与 [`wechat/parse.ts:123–190`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/wechat/parse.ts#L123-L190) 限文件／批次／记录／图片像素，XML 拒绝 DOCTYPE／ENTITY；不读取微信数据库，不根据媒体 URL 自动下载。 |
| 群机器人和自建应用 | [`notify/store.ts:77–110,144–153,187–210`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/store.ts#L77-L210) 保管机器人凭据；[`notify/transport.ts:73–134`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/transport.ts#L73-L134) 与 [`notify/apps/transport.ts:53–149`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/transport.ts#L53-L149) 禁止重定向、限制响应、收敛异常；应用 token 按配置身份有界缓存。三家应用使用固定 API，detailUrl 是待办字段，不是服务端 fetch 目标。 |
| IM 消息导入 | [`notify/apps/materials.ts:75–129,164–190,232–308`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/notify/apps/materials.ts#L75-L308) 快照绑定 workspace／材料根／metadata 根／平台／revision，限 TTL、条目和总大小；导入使用随机 staging、0600／wx、摘要校验和有界文件读取。 |
| 短信、监测与日历 | [`sms/suggestions.ts:57–63,317–385`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/sms/suggestions.ts#L57-L385) 按账户分开未归案短信，候选来自可访问案件集合；[`watch/feed.ts:289–355`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/watch/feed.ts#L289-L355) 按可见案件聚合；[`routes/calendar.ts:43–57,111–122`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/calendar.ts#L43-L122) 与 [`calendar/store.ts:217–248`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/calendar/store.ts#L217-L248) 保留 scope、案件与日历可见性、body 预算、projectId + UID 归属及附件交集。 |

额外检查了 OA adapter／scheduler、通知摘要／发送记录、IM sync、邮件保存路径／文件名、SMS matcher、快递／元典请求与定时监测。关闭案件名称通知时生成数量／日期摘要；固定失败日志不保存原始通知正文和凭据。快递、元典固定 HTTPS 目的地且使用 `redirect:error`，未发现可由普通材料输入改变 URL 的入口。

**未定级观察 A：外部响应仍可进一步限额。** [`express/track.ts:50–60`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/express/track.ts#L50-L60) 和 [`watch/yuandian.ts:90–113`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/watch/yuandian.ts#L90-L113) 使用 `Response.json()`，没有 OA／IM 那样的独立流式字节预算。风险前提是固定供应商失陷或异常巨量响应；本次没有建立普通用户可控制该响应的攻击链，因此不计入确认漏洞。建议复用流式预算、取消超限 body，并约束记录数量；无需白名单或人工确认。

## 4. 待完成

- 案件材料合订输出放大候选的最终分级、重现记录与修法。
- 桌面 IPC、WPS、sidecar 和模型资源链归并。
- 剩余 Lexorder 模块归并、完整覆盖限制、最终提交复核。

## 进度（只追加）

- 2026-12-07／分段 1：完成任务与基线固定、范围映射、公共 realpath／元数据链接检查、HTTP 与 agent 案件边界核验；仅新增本报告并推送 main。下一步完成案件文件、适配器与宿主分项。

- 2026-12-07／分段 2：完成 OA、邮箱、企业群、微信、短信、快递、监测和日历导入的输入—鉴权—操作链核验；记录现有防护和未定级响应预算观察，续写本报告并推送 main。前段提交：`654cf40289fa5d865496b9b74eaeffdff0c74454`。
