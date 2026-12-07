# LW-DOCS-3 · 中文手册补充与覆盖核对

## 任务与边界

- 任务单：`docs/lexorder/dispatch/batch7/full-DOCS3.md`。
- 仓库：`zaenzhang/Lexorder-lw`，直接分段提交 `main`，不建分支、不建 PR。
- 首次读取基线：`45945815857fce085b5c1c695ade120b49c7c6bd`；并行任务推进 main 时，每次提交重新读取当前分支，不回退或覆盖他人提交。
- 已读 `AGENTS.md`、`registration-points.md` 相关片段和既有手册/帮助包目录。只读取任务相关文件片段，不获取完整仓库快照。
- 本轮只新增本任务文件；后续提交仅向本轮新建的本报告追加记录。旧手册、已有帮助副本、共享入口和索引不改。
- 任务所指 `lexorder-help/references/` 的实际仓库位置为 `apps/server/resources/lexorder/skills/lexorder-help/references/`。根目录没有同名帮助包，不能在根目录另建一套脱离加载链的副本。
- 不使用真实案件、账号或外部消息发送；没有浏览器操作、外部服务调用或新增确认流程。

## 现有章节盘点

初始目录最大编号为 **23**。任务列出的十类功能均已有正文；第 16–21 号的若干旧名文件是兼容跳转，不能按“文件名重复”误判为缺章。

| 任务主题 | 现有正文 | 本轮处理 |
| --- | --- | --- |
| 核引工作屏 | `16-engine-workbench.md`，由 `07-cite-check.md` 引入 | 已覆盖，核对代码后沿用。 |
| 引擎状态 | `16-engine-workbench.md`、`engine-connection.md` | 已覆盖，核对代码后沿用。 |
| WPS 加载项 | `20-wps-addin.md` | 已有独立步骤章，核对入口和条件。 |
| OA 同步 | `21-oa.md` | 已有独立步骤章，核对入口和同步边界。 |
| 企业应用 | `22-im-apps.md` | 有正文；首部“尚待集成”与当前挂载代码不一致，补当前可达入口和首次操作说明。 |
| 收费与账单 | `14-billing.md` | 已有业务步骤；补案件账务、律所设置与下载副本的数据位置说明。 |
| 邮箱与微信 | `17-mail-wechat.md` | 已有独立步骤章，核对导入和存储。 |
| 群通知 | `15-integrations.md` | 已覆盖，核对代码后沿用；与企业应用的旧边界表述另交集成者校准。 |
| 仲裁机构 | `18-arbitration.md` | 已有独立步骤章，核对机构选择入口。 |
| 多法域 | `19-jurisdictions-sync.md` | 已有独立步骤章，核对保存与同步。 |

上述文件均位于 `docs/user-guide-zh/`；已有帮助包中存在同名副本。没有机械新建十份重复正文。新增章节从 24 开始，只补本次核实的当前使用说明与数据说明缺口。

## 核对与验证口径

本任务是文档补充；源码阅读只能证明入口和实现存在，不能证明某台电脑、WPS 或外部平台联调成功。完整证据、静态文件校验结果和后续索引接入清单在后续小节追加。应用测试和实机验收不混写为已通过。

## 分段进度

| 日期 | 已完成 | 下一步 |
| --- | --- | --- |
| 2026-12-07 | 完成任务约束、现有正文/兼容页/帮助副本目录盘点；明确当前最大号 23，记录十主题已有章节及实际补充方向。 | 完成新增章节的源码核对，逐章提交正文、逐字一致副本及本报告进度；最后提交 INTEGRATION-DOCS3.md。 |

## 第 24 章：企业自建应用已接入版入口与首次同步

新增正文：`docs/user-guide-zh/24-im-apps-connected.md`；同名副本：`apps/server/resources/lexorder/skills/lexorder-help/references/24-im-apps-connected.md`。

本章补足第 22 章首部仍为“尚待集成”造成的当前入口说明缺口，保留第 22 章的完整平台配置教程。内容覆盖真实设置/案件入口、首次手动同步、六种结果状态、不确定写入的恢复、飞书按页入卷、保存位置和常见问题。三平台不支持的能力、无自动定时同步、平台变更不自动回写等边界均明确说明；没有新增门禁、白名单或确认弹窗。

| 事实 | 已核对源码片段 |
| --- | --- |
| 设置和案件面板真实挂载 | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:68–71`；`apps/app/src/react-app/domains/workspace/project-home.tsx:310–314`。 |
| 服务端动作已注册 | `apps/server/src/routes/lexorder.ts:663–678`；`apps/server/src/lexorder/notify/apps/routes.ts:24–75`。 |
| 平台、按钮、结果和恢复动作 | `apps/app/src/lexorder/notify/apps-section.tsx:24–39,135–179,205–228,240–285,330–343,371–470`。 |
| 手动范围、去重与状态持久化 | `apps/server/src/lexorder/notify/apps/sync.ts:22–24,73–120,128–141,172–199,208–235`。 |
| 凭据、消息快照和材料 | `apps/server/src/lexorder/notify/apps/store.ts:16–48,68–70`；`materials.ts:17–21,57–62,106–130,209–228,246–280`。 |
| 能力边界 | 同目录 `feishu-app.ts:23–39`、`dingtalk-app.ts:14–30`、`wecom-app.ts:12–28`。 |

静态校验：正文和副本 UTF-8 字节一致，SHA-256 均为 `467da9e66be2e7e96459cf4579370ee3f1847c442e7dc37a58b9154cb3a182e0`；本章相对文件链接在正文和副本目录均存在。已复核换机说明，系统密钥链保护不误写为“复制文件即可跨机解密”。未使用真实企业账号联调。

前一段提交：`871c8bdb57e8b5202999eaf6284974d941700553`（覆盖盘点）。

进度｜2026-12-07｜第 24 章正文、同名帮助副本与本节核对记录已完成，随本次提交推送 main；下一步为第 25 章收费数据与导出补充。

## 第 25 章：收费数据、下载账单与换机核对

新增正文：`docs/user-guide-zh/25-billing-data-and-exports.md`；同名副本：`apps/server/resources/lexorder/skills/lexorder-help/references/25-billing-data-and-exports.md`。

本章补足第 14 章没有集中说明的三类保存位置与交接核对：案件账务 `billing.json`、独立律所配置 `billing-settings.json`、客户端 Word/Excel 下载副本。按真实的 **应收与账单 → 导出中文 Word 账单 → 下载中文账单** 指路，解释“已请求下载”、不自动入卷、导出表单不形成账单历史，以及台账按当前分配回算的边界。没有虚构收费恢复按钮、税务开票或银行接口，也未新增法律或税务结论。

| 事实 | 已核对源码片段 |
| --- | --- |
| 案件账务路径与修订冲突 | `apps/server/src/lexorder/billing/store.ts:6–26`；`apps/server/src/lexorder/json-store.ts:21–33`。 |
| 独立服务端收费设置 | `apps/server/src/lexorder/billing/settings.ts:9–21,37–42`；`apps/server/src/lexorder/settings-path.ts:5–8`。 |
| 设置和案件入口 | `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:55–64`；`apps/app/src/react-app/domains/workspace/project-home.tsx:310–314`。 |
| 收费页签、刷新与导出按钮 | `apps/app/src/lexorder/billing/billing-panel.tsx:14–40`；`fee-assessment-panel.tsx:130–164`。 |
| 下载交给客户端、只读生成 | `apps/app/src/lexorder/billing/client.ts:36–55`；`apps/server/src/lexorder/billing/routes.ts:66–82`；`service.ts:28–52`。 |
| 台账筛选、读取异常、三表口径 | `apps/app/src/lexorder/ledger/finance-ledger-page.tsx:38–80`；`apps/server/src/lexorder/ledger/finance.ts:120–169`；`finance-export-xlsx.ts:114–132`。 |

静态校验：正文和副本 UTF-8 字节一致，SHA-256 均为 `4c49bc1319b26724b443fdac75a6cb458a6cd631dee95277ebe8d3c2b85cb2e6`；全部相对文件链接在两套目录中存在。独立复核发现的“设置不包含在账单中”歧义已纠正为“账单带入当时的展示内容，不能替代设置备份”。本次未执行金额业务测试、应用运行或真实账务操作。

第 24 章及副本已推送：`9e7b6d4c4ae940a6bef36d1f516cbd599f0aebac`；提交核对为两个新增 Markdown 和本报告纯追加，无既有文件删除或修改。

进度｜2026-12-07｜第 25 章正文、同名帮助副本与本节核对记录已完成，随本次提交推送 main；下一步为十主题最终覆盖证据、共享导航/旧状态交接和最终范围校验。
