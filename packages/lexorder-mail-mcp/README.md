# 律迹国内邮箱本地 MCP

本包提供两部分：随 Electron 分发的 stdio MCP，以及供律迹本地服务端复用的 IMAP/SMTP 实现。每个请求才连接邮箱，结束即断开；不轮询、不启动 IMAP IDLE、不自动同步邮箱。

## 已实现的操作

| 操作 | 行为 |
| --- | --- |
| `lexorder_mail_accounts` | 读取账号摘要、服务商与实际服务器地址；不返回客户端授权码。 |
| `lexorder_mail_mailboxes` | 列出邮箱实际文件夹名称。 |
| `lexorder_mail_search` | 按发件人、主题、正文关键词、已读状态及日期搜索；按 UID 从新到旧分页。 |
| `lexorder_mail_read` | 读取正文及附件名称；MCP 输出纯文本，上限 100,000 字符，截断会标记。 |
| `lexorder_mail_import` | 把原始 EML、正文和全部附件存进当前案件，返回材料路径、来源及证据/大事记候选摘要。 |
| `lexorder_mail_draft` | 使用 MIME 组装器生成邮件，IMAP APPEND 至实际草稿箱。 |
| `lexorder_mail_send` | 使用 SMTP 发送，分别报告服务器接受和拒绝的收件地址；不自动重试。 |

`read`/`import` 引用完整的 `{ accountId, mailbox, uidValidity, uid }`。文件夹重建使 UIDVALIDITY 改变后，旧引用必须重新搜索，避免读到另一封邮件。读信使用只读文件夹和原文下载，不主动修改已读状态。

邮件原件上限 **24 MiB**，MIME 部件和嵌套深度有限制。发送附件总大小上限 **20 MiB**；单封邮件最多 100 个收件地址。搜索仅取一页邮件头，正文和附件在打开/导入时拉取。HTML 通过已有 DOM 解析库本地提取文字；不渲染、不加载远程图片，不读取邮件里的 URL。

## 时间、附件与历史导入（LW-FIX-B2）

搜索和读信均保留原始 `Date` 邮件头。只有原文给出可解析的数值时区或 `UT`/`GMT`，才产生绝对时间；缺少时区显示“时区未知”，不使用本机时区、邮箱收信时间或导入时间补齐。带注释、旧式时区名、重复 Date、非法日期等无法可靠解析的格式保留原文并标“时间待核”。`-0000` 按 RFC 5322 表示 UTC 时刻，但不能据此推断发件地的本地时区。

宿主导入和 IMAP 读取共用 `parseMailSource`，固定使用 `postal-mime@4.0.5`。`maxPartCount=1000` 由解析器按实际 MIME 节点计数，无头同级部件同样计入；保留 32 层深度、200 个附件及原信/正文预算。嵌套邮件以附件保留，不递归展开。附件以二进制缓冲区保存并计算 SHA-256，仅还原 MIME 传输编码，不按文字、字符集或换行重新编码。解析器异常返回字符串时，附件明确标“已转换”，摘要只说明该副本，原字节仍可在完整 EML 中核对。

旧版导入的附件在读取时标“旧版·保真未核”，不能把仍未核对的旧副本宣称为原附件字节；旧文件不被修改。到案件 **邮件 → 导入 .eml 文件 → 重新提取已保存的邮件**，点击 **读取已保存的邮件**，选择条目后点击 **从原始 EML 重新提取**。无需配置邮箱账号。服务端先核对保存 EML 的长度及 SHA-256，再创建带固定解析版本的新导入目录；原有材料、人工修改、证据清单及历史来源清单保持不变。同一 EML 已按当前版本提取时返回已有结果，不覆盖编辑。

新导入目录的 `解析说明.json` 记录解析器/派生版本、原始 EML 摘要及路径、旧导入编号、原文时间状态和逐附件字节状态；它自身的摘要列在 `导入记录.json` 的 `generatedFiles`。新版 `importId` 从原信摘要和派生版本共同计算，`sourceHash` 始终仍是原始 EML 的真实摘要。手工再次导入相同旧 EML 也会走同一新版派生规则。

来源：[RFC 5322 §3.3](https://www.rfc-editor.org/rfc/rfc5322#section-3.3)、[PostalMime 4.0.5 官方修复说明](https://github.com/postalsys/postal-mime/blob/v4.0.5/CHANGELOG.md)。共享工作区锁文件及服务端 runtime 叶 bundle 接入由 LW-INT3 按 `INTEGRATION-FIXB2.md` 与既有 P9AM 接线共同完成；不能只更新源码而继续发布旧 runtime bundle。

## 账号与数据去向

账号只通过律迹设置保存，服务器复用已有 `OAuthVault` 加密保存客户端授权码。`createMailClient` 从可信账号解析器临时获取凭据，包本身不另存明文账号文件。MCP 子进程不获得邮箱授权码，也不提供添加账号工具。

服务端为每个本地案件创建一个只监听 `127.0.0.1` 的 RPC 桥。桥的随机凭据仅可调用邮箱操作，并在闭包中绑定既有案件；工具参数不能指定另一案件或任意文件目录。生成的 OpenCode 私有配置按原机制持有运行期桥凭据。邮箱授权码仍在原有保险库，二者不同。

搜索/读信：登录信息和检索条件发送到账号配置的 IMAP 服务器。保存草稿：正文、地址及附件发送到账号的草稿箱。发信：正文、地址及附件发送到 SMTP 服务商，并由其投递给收件人。界面展示这些去向，不新增审批或白名单。

全部预置采用隐式 TLS。自定义服务器可以使用隐式 TLS 或强制 STARTTLS；不提供明文密码传输选项。IMAP/SMTP 错误、协议日志、授权码和原始服务商响应不写入 MCP 输出。发送只在用户明确要求时执行；网络中断、保存草稿回执丢失和部分送达均不能触发自动重发。

SMTP 的 `accepted` 只说明服务器接受了对应收件地址，不等于收件人已收到、已读或法律上的送达。保存草稿不会发送；同一草稿工具再次调用会新增一封草稿，遇到不确定结果应先查看邮箱。

## 服务器预置与官方依据

| 服务商 | IMAP | SMTP | 客户端登录说明 |
| --- | --- | --- | --- |
| 网易 163 | `imap.163.com:993` | `smtp.163.com:465` | 开启 IMAP/SMTP 后生成授权码，登录名为完整邮箱地址。 |
| 网易 126 | `imap.126.com:993` | `smtp.126.com:465` | 同上。 |
| QQ 邮箱 | `imap.qq.com:993` | `smtp.qq.com:465` | 开启 IMAP/SMTP，使用客户端授权码。 |
| 阿里邮箱企业版 | `imap.qiye.aliyun.com:993` | `smtp.qiye.aliyun.com:465` | 使用三方客户端安全密码，企业管理员须开放协议。官方说明 SMTP 587 暂未开通。 |
| 腾讯企业邮箱 | `imap.exmail.qq.com:993` | `smtp.exmail.qq.com:465` | 使用完整地址；按账号安全设置使用客户端专用密码。 |

官方资料（核对日期：2026-12-06）：

- [网易客户端服务器与 SSL 设置](https://help.mail.126.com/faqDetail.do?code=d7a5dc8471cd0c0e8b4b8f4f8e49998b374173cfe9171305fa1ce630d7f67ac25c12dcb3d46222b6)。
- [网易客户端授权码](https://help.mail.126.com/faqDetail.do?code=d7a5dc8471cd0c0e8b4b8f4f8e49998b374173cfe9171305fa1ce630d7f67ac286624f309a1a7089)。
- [QQ 邮箱客户端服务器](https://help.mail.qq.com/detail/108/1089)、[QQ 邮箱授权码](https://help.mail.qq.com/detail/106/985)。
- [阿里邮箱客户端服务器](https://help.aliyun.com/zh/document_detail/36576.html)、[三方客户端安全密码](https://help.aliyun.com/zh/document_detail/444269.html)。
- [腾讯企业邮箱官方使用指南 PDF，第 25 页](https://main.qcloudimg.com/raw/document/product/pdf/613_46019_cn.pdf)。

协议实现依据：[ImapFlow API](https://imapflow.com/docs/api/imapflow-client/)、[Nodemailer SMTP](https://nodemailer.com/smtp)、[Nodemailer stream transport](https://nodemailer.com/transports/stream)。实现复用 ImapFlow、Nodemailer、PostalMime 和现有 xmldom，不自行实现 IMAP/SMTP/MIME 协议。

## 构建和接入

本轮只执行严格类型检查，没有运行测试、构建、真实邮箱登录或真实发信。集成者先执行工作区依赖安装与本包构建，再打包服务端和桌面；完整接线见 `docs/lexorder/integration/INTEGRATION-P9AM.md`。

```bash
pnpm --filter @lexorder/mail-mcp typecheck
pnpm --filter @lexorder/mail-mcp build
```

本包构建产物：`dist/index.mjs`（MCP）、`dist/runtime.mjs`（服务端库）、`dist/schemas.mjs`（纯共享校验器）。桌面 `extraResources` 复制 MCP 产物；服务端 `mail/runtime.ts` 叶 bundle 内联运行库，避免安装版从开发期 TS 文件运行。

`main.mjs` 添加一行导入 `./lexorder-mcp.mjs` 后，桌面设置以下环境：

- `LEXORDER_MAIL_MCP_ENTRY`：当前安装或开发环境中 MCP bundle 的绝对路径。
- `LEXORDER_MAIL_MCP_NODE`：现有独立 Node 运行时。安装版为 `resources/node/node`（Windows 为 `node.exe`），开发版为 `apps/desktop/resources/node/node`（Windows 为 `node.exe`）。沿用 `prepare-node-runtime.mjs` 已下载并核对的 Node。

安装包既有 `electronFuses.runAsNode: false` 保持不变；不会尝试通过 `ELECTRON_RUN_AS_NODE` 重启 Electron。服务端为 MCP 进程提供 `LEXORDER_MAIL_SERVER_URL`、`LEXORDER_MAIL_SERVER_TOKEN`、`LEXORDER_MAIL_WORKSPACE_ID`。纯服务端部署可由管理员设置 MCP entry 与真正的 Node 绝对路径。缺少邮箱账号、MCP bundle 或 Node 文件时，仅关闭本地 MCP 入口，普通案件和手工 EML/微信导入照常使用。

服务器库公共入口：

```ts
import { createAccount, accountSummary, checkConnection, createMailClient } from "@lexorder/mail-mcp";

// resolveStoredAccount 由服务端保险库提供；不由模型参数提供。
const client = createMailClient(resolveStoredAccount);
// checkConnection(account) 仅验证 IMAP 和 SMTP 身份，不发送测试邮件。
// exportMessage(ref) 返回 { message, raw, attachments }，材料持久化由案件服务处理。
```
