# LW-SEC-REVIEW · SECURITY-REVIEW-1

## 0. 状态与固定审查基线

- 任务：`LW-SEC-REVIEW`；日期：2026-12-07（Europe/Budapest）。
- 仓库／目标分支：`zaenzhang/Lexorder-lw`／`main`；不新建分支、不创建 PR。
- 固定源码 SHA：`f6ade821f4c89a04dfc490676a029c0603512550`。下文源码行号和链接均指向该提交；审查期间并行进入 main 的变更不自动算作本报告已经验收。
- 任务依据：[`full-SECREVIEW.md`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/docs/lexorder/dispatch/batch7/full-SECREVIEW.md)，已读根 `AGENTS.md`、`registration-points.md` 中相关接点；所经源码与报告父目录未发现额外 `AGENTS.md`。
- 写入范围：仅本次新增的 `docs/lexorder/review/SECURITY-REVIEW-1.md`。后续分段提交只续写本报告，不修改共享文件、应用代码、既有报告或手册。
- 当前状态：**分段 4 已完成：已确认 1 项中危（SEC-01）；公共边界、适配器、宿主和案件处理已归并。收尾发现的金额格式化预算候选尚在独立核验，当前不是最终统计。**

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

## 4. 已完成：桌面、WPS、引擎与模型资源

### 4.1 宿主操作与本地监听

[`main.mjs:149–160`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/main.mjs#L149-L160) 用 `guardIpcMain` 包装 IPC，[`:3157`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/main.mjs#L3157) 的 desktop 通道实际经该包装器登记。[`main.mjs:1923–1956`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/main.mjs#L1923-L1956) 的 Office 转换还核对 App 主框架、本机 serverBaseUrl，再从注册 workspace 解析本机目录，不直接相信 renderer 提交的根路径。

[`lexorder-office-convert.mjs:195–226,233–305,329–340`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/lexorder-office-convert.mjs#L195-L340) 用固定 PowerShell 与 stdin JSON 传递路径，realpath 检查案件根／源文件／输出父目录；检查普通文件、DOC/DOCX 与大小，输出 PDF 用 `wx/0600` 新建。[`:74–101`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/lexorder-office-convert.mjs#L74-L101) 关闭原生宏与链接更新。[`lexorder-wps.mjs:125–140`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/lexorder-wps.mjs#L125-L140) 在重新发现安装组件后匹配 appPath，再以 `shell:false` 和独立 argv 打开文件。

[`runtime.mjs:1420,1476,1490–1492`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/runtime.mjs#L1420-L1492) 固定嵌入服务为 `127.0.0.1`，同时配置 `corsOrigins:["*"]`。结合第 2.3 节的 bearer／host 认证，不能仅按通配 CORS 认定普通网页可无凭据读写案件。独立服务器可按用户配置改变监听地址，本次没有验证用户的实际部署参数。

### 4.2 WPS 配对、静态文件和 XSS

[`office-connection.ts:43–54,67–91`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/office-connection.ts#L43-L91) 校验 loopback Host、Origin／Sec-Fetch-Site 和安装凭据；Office session 保留 collaborator 身份，host 操作另有限定。[`wps-addin/server-connection.ts:12–70`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/server-connection.ts#L12-L70) 在交换前移除启动 fragment，使用同源、禁止重定向的请求，不持久化安装码。

[`wps-addin/document-path.ts:3–19,35–53`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/document-path.ts#L3-L53) 检查案件内文件引用；[`wps-addin-root.tsx:45–61`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/wps-addin-root.tsx#L45-L61) 在交给 WPS 打开前实际调用它。[`panels/cite-check-panel.tsx:48–89`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/app/src/lexorder/wps-addin/panels/cite-check-panel.tsx#L48-L89) 将引用／正文／备注放入 React 文本节点，来源链接限制 HTTP(S) 并使用 noreferrer/noopener。本轮未发现这些新增渲染路径的可执行 HTML sink。

**未定级观察 B：受信任静态资源目录的链接。** [`word-addin.ts:315–358`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/word-addin.ts#L315-L358) 对解码后的路径做词法包含关系检查，再 stat／readFile，没有 realpath。若攻击者已能向安装资源根投放 symlink，可沿链接读到根外文件；但当前资源来自受信任安装包，可写者已可修改其 JS，本次没有找到更低权限的投放入口。因此不计入确认漏洞。可统一 realpath 根／目标，核对包含关系并从验证后的句柄读取；不需要名单或弹窗。未进行 Windows 重解析点竞争验证。

### 4.3 sidecar 启动、案件绑定与诊断

| 边界 | 固定 SHA 证据与判断 |
| --- | --- |
| 路由与案件 | [`engine/routes.ts:28–75`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/routes.ts#L28-L75) 限可见案件、agent 当前案件、collaborator 写权限和 body；[`engine/binding.ts:44–93`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/binding.ts#L44-L93) 校验 workspace、预期目录、manifest 和连接后的 case.info；[`runtime.ts:360–402`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/runtime.ts#L360-L402) 校验／注入绑定 caseId，特殊建案／开案不作为普通业务调用。 |
| 配置与可执行文件 | [`engine/host-config.ts:96–159,184–266`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/host-config.ts#L96-L266) 检查单段 workspace ID、祖先 symlink、真实目录、可信可执行文件及数据目录分离，生成受限 host config 和固定 argv。 |
| 命令参数 | [`engine/stdio.ts:35–44,94–104`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/stdio.ts#L35-L104) 的 POSIX shell 文本是常量，参数只经 `"$@"`；[`engine/windows-job.ts:85–99,144–146,185–198`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/windows-job.ts#L85-L198) 使用独立 executable、正确 argv 引用、固定 PowerShell 和 JSON／Base64 数据。不能因出现 `/bin/sh -c` 就认定注入。 |
| 消息与生命周期 | [`engine/stdio.ts:219–269,294–324`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/stdio.ts#L219-L324) 有消息大小、stderr 长度、请求超时及分页次数控制；Windows Job 对进程树作清理。该项为源码核验，未运行 Rust 或 Windows 真机。 |

**未定级观察 C：原始引擎诊断。** [`engine/stdio.ts:82–89`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/engine/stdio.ts#L82-L89) 等路径会将原始 engineMessage／payload／diagnostic 放到错误 details。尚无被审调用链实际写入 secret 的证据，不计作已发生的令牌泄露。建议在统一错误边界脱敏敏感值、限制输出内容，并以合成密钥验证；不能依赖所有下游永远不回显凭据。

### 4.4 密钥与模型链；重定向观察

[`lexorder-vault-key.mjs:82–124,139–188`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/lexorder-vault-key.mjs#L82-L188) 排除 Linux basic_text／unknown 后端，以 0700 目录、wx／0600 临时文件和原子发布保存系统密钥 envelope；已有 vault 丢 key 不静默重建。旧 .key 兼容和同账户工作进程环境不被本报告假定为抵御同账户任意代码执行的隔离边界。

[`routes/lexorder.ts:471–475`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/lexorder.ts#L471-L475) 的模型来源设置要求 host；[`model-mirrors.ts:10–24,43–54`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/model-mirrors.ts#L10-L54) 限 HTTP(S)、拒绝 URL userinfo/query/hash，重写固定模型路径，并设置 credentials:omit。[`model-offline-import.ts:8–18`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/model-offline-import.ts#L8-L18) 拒绝编码路径中的点段、斜线、反斜线及冒号。[`lexorder-model-fetch.mjs:85–121`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/desktop/electron/lexorder-model-fetch.mjs#L85-L121) 与 [`ocr/models.ts:29–56`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/ocr/models.ts#L29-L56) 在发布前检查精确字节数和 SHA-256，非模型内容不会被当成已验证模型安装。

**未定级观察 D：镜像重定向可先发出另一次 GET。** `model-mirrors.ts:43–54` 没有覆盖 fetch 默认重定向。攻击者若控制已经选用的镜像响应，可令客户端下载去其他网络目的地；模型摘要检查发生在请求之后。隔离验证使用两个临时 127.0.0.1 端口、合成 302 和原函数体，观察到 `targetGets=1`、`authorizationSeen=false`、15 字节合成返回体，摘要不匹配，外网请求为 0，进程正常退出。临时监听器在 finally 中关闭。

该验证没有证明公网地址到私网的真实部署链、内部数据回传、metadata 读取、副作用或 RCE；也没有把主人主动配置私网镜像当作漏洞。因此该项不并入确认漏洞计数。建议显式处理有限次数重定向、每跳核对协议与解析后的地址类别，阻止公网源暗中转入本机／链路本地目标，并保留用户主动配置私网源的能力；不添加域名白名单或人工确认。

## 5. 已确认中危：SEC-01 证据合订的重复引用放大输出

**级别：中危（P2），可用性／资源消耗；证据置信度：高。状态：未修复，本任务只报告。**

### 5.1 文件位置和实际调用链

| 固定 SHA 的位置 | 代码事实 |
| --- | --- |
| [`routes/lexorder.ts:340–350,454–457`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/routes/lexorder.ts#L340-L457) | 清单 PUT 和导出 POST 要求 collaborator、可写模式及合法案件；JSON 默认上限 512 KiB；POST 将 revision 直接交给 exportEvidence。 |
| [`packages/types/src/lexorder-evidence.ts:19–26`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/packages/types/src/lexorder-evidence.ts#L19-L26) | items 检查 ID 唯一，没有显式条目数预算，允许不同 ID 指向同一文件。请求体预算存在，但不等于输出成本预算。 |
| [`evidence/sources.ts:82–102`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/evidence/sources.ts#L82-L102) | canonical path 去重后只扣一次物理输入字节预算；每个引用仍加入输出列表。单份 64 MiB／合计 256 MiB 控制因此不能限制重复复制页数。 |
| [`evidence/bundle.ts:80–87,110–117`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/evidence/bundle.ts#L80-L117) | 每个 PDF 引用复制全部页面，无单份／累计输出页数检查；随后逐页建 map、画页码并整份 save。 |
| [`evidence/store.ts:104–122`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/evidence/store.ts#L104-L122) | 同案文件锁内依次处理源快照、整份合订、map 和 Word／Excel，未传入 request AbortSignal。 |
| [`evidence/catalog-xlsx.ts:39–44`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/evidence/catalog-xlsx.ts#L39-L44) | 每个输出页再展开一行 Excel 映射，放大效应延续到目录生成。 |

### 5.2 利用场景与影响

请求方已拥有某可写案件的 collaborator 或等价宿主／会话权限，能提供一个页数较多但字节很小的 PDF，并保存多个唯一证据 ID 指向同一文件，再以当前 revision 发起导出。这不是匿名攻击，也没有绕过案件鉴权、realpath 或输入文件大小检查。

物理文件只读取一次，而输出页数为“源页数 × 引用次数”。小清单可使 PDF 对象、逐页映射、页码和导出缓冲区显著扩张；这条代码链在服务端直接运行，放大后的 CPU／内存占用会影响同进程其他请求。客户端断开也没有通过该接口传入的取消信号来终止循环。极端资源耗尽是代码结构支持的风险推断；本次没有运行 OOM／压力测试，没有观测生产崩溃或测定其阈值。

### 5.3 实际受限验证

使用固定提交的原 `bundle.ts`，Node 去掉 TypeScript 类型，仅调整测试依赖 import 与 ApiError 导入。依赖为环境现有 pdf-lib 1.17.1、image-size 1.2.1；没有安装依赖、联网、启动应用服务器或读取真实材料。

| 项目 | 实际结果 |
| --- | ---: |
| 物理来源 | 1 份合成空白 PDF |
| 源 PDF | 100 页、1,773 字节 |
| 清单 | 20 个不同 ID、同一 path／字节数组 |
| 对应 PUT JSON | 2,424 字节，低于 512 KiB |
| 输出 | 2,000 页、2,000 页码映射行 |
| 输出 PDF 大小 | 388,196 字节 |
| 本次耗时 | 696 ms |
| 运行结果 | 正常完成；未做资源耗尽测试 |

实际命令为 `node --max-old-space-size=256 --no-warnings /workspace/scratch/310a95050afa/lw-sec-review/evidence-poc/run.mjs`。脚本是内部临时复核材料，未提交仓库。复核可按以下步骤重建：由 pdf-lib 创建 100 个 72×72 空白页并保存；构造 20 个 EvidenceSourceSnapshot，其 item.id 各不相同、bytes 指向同一来源；调用原 buildEvidencePdf 并核对 pageCount 和 entries[].pages 总数。该验证证明合订器的实际放大行为；HTTP 入口的可达性由上述源码链支持，没有伪称 HTTP 端到端测试通过。193 MiB 的进程总 RSS 不代表漏洞净增内存，因此不作风险阈值依据。

### 5.4 修法与验收

在 schema 和合订计划阶段约束条目数、每份 PDF 页数、累计输出页数／映射行数与处理预算；**重复引用必须按实际复制次数计入**，并在 copyPages／大数组分配前检查。图片新增页和 Word／Excel 后续输出也要纳入同一预算。保留业务合法的重复引用，大案可分卷／分批；超限返回清晰的 413／422，不截断原材料或覆盖旧导出。

把 request AbortSignal／处理超时传入生成过程并在条目或页批次检查；大卷可交由有资源上限、可终止的隔离任务处理。单纯添加 await／Promise 或只限上传字节不能修复该放大。无需新增权限门禁、确认弹窗或名单。

验收应覆盖：普通小卷不变；同一来源重复引用按实际页数累计；到达预算前的最后一页成功、超过预算在分配前拒绝；取消后停止生成；历史导出保留。修复提交需另行执行这些回归，本报告未实施修改。

## 6. 案件处理的其他有效控制

| 面向 | 已检查的控制与固定 SHA 证据 |
| --- | --- |
| 脱敏路径／DOCX | [`redaction/service.ts:44–88`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/redaction/service.ts#L44-L88) canonical 复核、材料与支持根分离；[`apply-docx.ts:57–91`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/redaction/apply-docx.ts#L57-L91) 拒绝实体声明、危险／重复部件路径和原型属性，限制 ZIP 条目、展开字节和单 XML。 |
| 脱敏 PDF | [`apply-pdf.ts:11–16,50–75,228–274`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/redaction/apply-pdf.ts#L11-L274) 有页数／像素／输出图像预算，新建光栅化 PDF 并将黑块固化进像素，不复制原文字层、注释、表单或附件。此结论不是所有脱敏规则识别准确率验收。 |
| 文书生成／排版 | [`drafting/apply-style.ts:101–123,240–273`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/drafting/apply-style.ts#L101-L273) 固定 execFile 参数与 ZIP／XML 限额；[`drafting/render.ts:67–75,220–326`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/drafting/render.ts#L67-L326) 只读模板自身数据属性、通过 DOM 文本赋值，并对展开拷贝计数。 |
| 核引导入／导出 | [`cite-check/extract.ts:98–110,162–200`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/extract.ts#L98-L200) 与 [`workbench-document.ts:34–46,97–147,160–210`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/cite-check/workbench-document.ts#L34-L210) 限上传／解压 XML，拒绝实体声明；导出 XML 转义，Excel 使用 inlineStr。 |
| 台账导入 | [`ledger/import.ts:41–49,158–191,360–376`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/ledger/import.ts#L41-L376) 有 5 MiB 输入／32 MiB 解压预算，检查 CSV/XLSX、Base64 与工作表关系，existing case 只能来自允许访问的案件集合。 |
| 录音转写 | [`transcription/dashscope.ts:12–20,29–76,94–118`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/transcription/dashscope.ts#L12-L118) 校验 PCM WAV、时长、endpoint 结构、响应预算、超时，使用 redirect:error，不回显 provider body/key。 |
| 案件与财务输出 | [`billing/routes.ts:38–59`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/billing/routes.ts#L38-L59) 限设置身份和可见案件；[`matter/case-card.ts:28–34`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/matter/case-card.ts#L28-L34) 转义显示文本；[`evidence/catalog-xlsx.ts:10–22`](https://github.com/zaenzhang/Lexorder-lw/blob/f6ade821f4c89a04dfc490676a029c0603512550/apps/server/src/lexorder/evidence/catalog-xlsx.ts#L10-L22) 将用户字符串写为 inlineStr，不能把前导等号误认成已执行公式。 |

同时走查 chronology、deadlines／candidates、service-records、claims、billing 的固定存储与引用边界。全局路由／agent 约束见第 2 节，不能因局部 wrapper 没有重复检查就推断跨案件越权。

## 7. 待完成

- 对收尾发现的金额字符串／中文大写输出预算候选做独立有界复核。
- 汇总其余配置、资源、同步边界，完成最终分级、覆盖限制与 main 增量核对。

## 进度（只追加）

- 2026-12-07／分段 1：完成任务与基线固定、范围映射、公共 realpath／元数据链接检查、HTTP 与 agent 案件边界核验；仅新增本报告并推送 main。下一步完成案件文件、适配器与宿主分项。

- 2026-12-07／分段 2：完成 OA、邮箱、企业群、微信、短信、快递、监测和日历导入的输入—鉴权—操作链核验；记录现有防护和未定级响应预算观察，续写本报告并推送 main。前段提交：`654cf40289fa5d865496b9b74eaeffdff0c74454`。

- 2026-12-07／分段 3：完成 desktop IPC、Office 转换、WPS、sidecar、Vault 与模型来源链；归档未定级观察和隔离重定向验证，续写本报告并推送 main。前段提交：`f275db9d64dbc071f5f65f9f94d4eac48023d247`。

- 2026-12-07／分段 4：确认并完成 SEC-01 中危报告、受限合成验证、权限前提和修法，归并案件处理的现有控制；续写本报告并推送 main。前段提交：`a7d39280edf45e3756e0e6e39bfe494811f7c778`。收尾金额格式化预算候选仍在复核，不作为已确认结论。

## 8. 修复记录 · LW-FIX-SEC01（2026-12-07）

本节由修复任务按要求只追加，前文“未修复／只报告”和待完成清单描述的是原审查基线。以下为本轮实际交付及边界，不代表已运行回归。

### 8.1 SEC-01：输出预算修复已接入

提交：[deda2fbb95039f3fb6f64467fdb8846959e919a6](https://github.com/zaenzhang/Lexorder-lw/commit/deda2fbb95039f3fb6f64467fdb8846959e919a6)。

- 在证据非共享模块中新增集中预算：1000 个条目、2000 实际输出页／映射行、256 MiB 按每次引用累计的材料字节，以及 PDF／Word／Excel／map 合计 256 MiB 发布总量。
- 相同来源仍复用只读快照与解析缓存，但重复引用按实际次数计入页数和材料字节；图片每次引用计一页，合法重复引用保留独立证据 ID、顺序及页码。
- 全部引用的页数计划在创建输出 PDF、`copyPages`／`getPageIndices` 及逐页映射分配前检查；Word／Excel 从旧 map 再生成目录也检查实际映射行总数。
- 超限返回中文 413，并提示分卷／减少重复引用。发布总量在新目录及文件写入前检查，不改原材料、历史产物或最新成功 map；没有增加权限门禁、确认弹窗或名单。
- 旧 map 超过新限额时无法重新生成目录，但原有磁盘导出文件保留。实际产物字节检查位于序列化完成后，不能将其理解为整个进程或 PDF 解析器的内存硬限额。
- 原审查提出的取消信号、处理超时和隔离执行建议未在本轮实现。SEC-01 的本轮修复依据是复制前的输出预算，不声称已验证取消后停止。

### 8.2 金额格式化预算候选：确认成立，导出路径已修，直接计算待集成

提交：[22a4e5a702b2902278f01b6bc9238dc409d401b6](https://github.com/zaenzhang/Lexorder-lw/commit/22a4e5a702b2902278f01b6bc9238dc409d401b6)。

静态核查确认 `calc/cn-amount.ts` 的长金额字符串没有长度预算，`spellWholeYuan` 为每个非零四位组追加随位置增长的“亿”字，可能产生二次增长的大写输出。`formatCnAmount(bigint)` 还须独立限制计算结果。没有为本候选运行压力输入、复现脚本或资源耗尽测试。

已在本任务允许的 `drafting/render.ts` 导出路径接入：金额原始字符串最多 128 个字符，转换前检查；每次文书的大写金额输出合计最多 1 MiB UTF-8，正文、页眉、页脚、重复占位符和循环共用，并在填回 XML 前扣预算。既有服务边界将中文错误映射为 422，渲染失败不会发布新文书或 receipt。

**剩余直接计算路径未关闭：** `/lexorder/calc/court-fee` 与 `/lexorder/calc/late-interest` 仍直接使用 `calc/cn-amount.ts`。该目录超出本任务“只改证据／导出模块内非共享文件”的范围，具体原始输入与 bigint 输出限制补丁已写入 [INTEGRATION-FIXSEC01.md](../integration/INTEGRATION-FIXSEC01.md)，交集成者接入；不得将本节记为金额候选所有入口已修复。

### 8.3 验证状态与交付

- 仅完成源码静态自审、独立静态复核及 GitHub 提交差异／文件范围核对。遵用户要求，**未运行测试、类型检查、构建、应用或压力复现**。
- 新增但未运行：`evidence/export-budget.test.ts` 与 `drafting/amount-output-budget.test.ts`。用例包含重复引用边界、复制前拒绝、图片计页、目录预算、历史导出保留，以及金额输入、中文 UTF-8、跨部件／循环累计与独立导出重置。
- 详细限额、运行限制、后续命令及分段进度见 [FIXSEC01-REPORT.md](FIXSEC01-REPORT.md)。既有用户手册更新和范围外计算路径的待接线项见集成文档，本执行者未修改共享文件。

- 2026-12-07／LW-FIX-SEC01 收尾：证据预算与文书金额预算已分段推送 main；本段只追加修复记录和交付进度，金额直接计算路径继续明确交接，未运行任何测试。

