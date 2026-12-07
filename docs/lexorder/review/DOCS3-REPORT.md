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

## 最终覆盖结论与保留边界

| 任务主题 | 最终处理及核对依据 |
| --- | --- |
| 核引工作屏 | 沿用第 07/16 章。已抽核 `cite-check-panel.tsx:319–326`、`workbench-copy.ts:3–121`、`workbench-service.ts:28–47,81–135`：入口、原文快照、标记、导出与存储已有说明；当前报告仍为 TypeScript 结果，独立引擎替换尚未开放。 |
| 引擎状态 | 沿用第 16 章及 `engine-connection.md`。已抽核 `engine-status.tsx:17–22,31–101`、服务端 `engine/status.ts:74–103`、`engine/binding.ts:37–69,123–166`：五类状态、只读不建案、模型执行条件和换机边界已有说明。 |
| WPS 加载项 | 第 20 章已完整覆盖入口、连接码、模板/版式/核引、结果保存及部署条件；第 19 号旧名是跳转。本轮不另建完整重复章，不把目标电脑的 WPS 部署与宿主验收标成已完成。 |
| OA 同步 | 第 21 章已有连接、映射、手动/自动同步、待关联案件、冲突与存储；`shell-view.tsx:68` 已挂 `OaSettings`。旧索引“接入后”的入口措辞交集成者校准。 |
| 企业应用 | 第 22 章详细配置保留；新增第 24 章补当前入口与首次实际操作。旧章、界面表和索引中过期状态的精确位置已交接。 |
| 收费与账单 | 第 14 章业务步骤保留；新增第 25 章补数据位置、下载留档和交接核对。所有操作按实际代码描述，无额外法律/税务判断。 |
| 邮箱与微信 | 第 17 章已有账号、原信/附件、重新提取、草稿、微信导入、材料保存与常见问题；已对照设置/案件入口及 `registerCorrespondenceRoutes` 接线。第 16 号旧名是跳转。 |
| 群通知 | 第 15 章已覆盖三平台 Webhook、内容选择、测试、北京 09:00 后每日一次、失败当天不重发、存储和 FAQ；抽核 `notify-section.tsx:153–255`、`notify/index.ts:55–177`、`notify/store.ts:56–118`。与企业应用的旧边界句交集成者修改。 |
| 仲裁机构 | 第 18 章已有受理机关、机构/规则来源、程序类型、模板和待核范围。对旧的期间适配条件句只提交复核项，不由入口可见推断全部机构规则已经验收。 |
| 多法域 | 第 19 章已有法院地、准据法、比较法、律所默认、案件同步和案件卡。已有占位/待核资料的限制继续保留，不把入口接入等同于法律资料核验完成。 |

### 既有正文的读取身份

为使“已有章节、无需重复”可复查，记录本轮读到的正文 blob SHA：

| 现有文件（均在 `docs/user-guide-zh/`） | blob SHA |
| --- | --- |
| `16-engine-workbench.md` | `c3d1a4c219b4183627846c05a2a74a17557b1953` |
| `engine-connection.md` | `6de5eee127bf667221dd4fba303e3f8b5c6b40b0` |
| `14-billing.md` | `a2de6016ba565f89b12b7bd69bdd01ff83826fe1` |
| `17-mail-wechat.md` | `eebee94176c84461826191d809503a2d3fc4319b` |
| `18-arbitration.md` | `fb1999513eb4f2c8c1a8471ed1a757081315501f` |
| `19-jurisdictions-sync.md` | `cb0f0f1c87a94104384d227bb6de732bcf2bc502` |
| `20-wps-addin.md` | `9b9fb2701d0071cb75f25b391a9d8197036deb9d` |
| `21-oa.md` | `1d86882dab05e07e8cd80812210acce928d23f4a` |
| `22-im-apps.md` | `e6da59dbd2e44417f92256756000e05971ab3204` |

## 交付与共享接点交接

完整接入清单见 [INTEGRATION-DOCS3.md](../integration/INTEGRATION-DOCS3.md)。它给出了目录/阅读顺序两行、导航 JSON 分组、站点当前硬编码导航的接入方式、两个帮助技能主题表与屏幕映射，以及第 22/15 章、界面表和旧索引需要校准的状态。仲裁条件句交实际集成者复核，未将它直接改成无条件可用。

站点目前不会因新增 Markdown 自动获得手写侧栏条目；帮助技能资源被收集也不会自动改写主题表。上述既有文件修改按任务单交“执行 LW INT4”或其承接者处理，本轮没有越界修改，也没有宣称站点已发布或导航已接通。

最终任务文件共 **6** 个，全部相对接单时仓库为新增：

1. [第 24 章](../../user-guide-zh/24-im-apps-connected.md)。
2. `apps/server/resources/lexorder/skills/lexorder-help/references/24-im-apps-connected.md`。
3. [第 25 章](../../user-guide-zh/25-billing-data-and-exports.md)。
4. `apps/server/resources/lexorder/skills/lexorder-help/references/25-billing-data-and-exports.md`。
5. `docs/lexorder/integration/INTEGRATION-DOCS3.md`。
6. 本报告 `docs/lexorder/review/DOCS3-REPORT.md`，仅按任务要求追加分段记录。

## 最终静态验证与未执行项

- 两组正文/副本在 GitHub 中的 blob SHA 相等，且与本地 UTF-8 文件计算结果一致：第 24 章为 `66a7ed5e0a40ea1ddc1475c7453aa0f2859d4a42`，第 25 章为 `51c3e808c42a6b2842d63614ab304a4d57b8f309`。正文逐字一致；SHA-256 见各章分段记录。
- 新章双目录和接入说明中的 **34 处相对文件链接**均能对应当前已存在或本次一并提交的目标；两章 frontmatter、单一一级标题、代码围栏已检查，接入说明的 **3 段 JSON** 均可解析。
- 新章内容经过独立复核；账单中抬头/账户与设置备份的区别、系统密钥链换机限制、仲裁旧句行号和通用帮助技能主题接点均已校正。
- 逐段读取 GitHub 提交差异：第 24、25 章各只有两份新 Markdown 和本报告的纯追加。首段只有新报告；收尾段只提交新接入说明及本报告追加。没有改共享代码、旧手册、旧帮助副本或其他任务报告；没有建分支/PR、强推、运行浏览器或发布站点。
- **未运行**应用测试、构建、`pnpm docs:generate`、`pnpm docs:check`，未做真实第三方平台联调。原因：本轮按任务只读片段、只新增文件，没有取完整工作副本及依赖；仓库生成流程会写既有共享库存。相应生成及接入后的核对命令已列入 INTEGRATION-DOCS3 第六节，交有权修改这些共享文件的集成者执行。本轮静态校验不替代这些运行检查。
- 未上传截图、真实案件资料、邮箱/平台凭据或业务消息。示例只描述界面操作，没有调用真实业务写入。

### 已推送阶段

| 阶段 | 提交 SHA | 内容 |
| --- | --- | --- |
| 盘点 | `871c8bdb57e8b5202999eaf6284974d941700553` | 新建本报告，记录真实章节覆盖和新增范围。 |
| 企业应用 | `9e7b6d4c4ae940a6bef36d1f516cbd599f0aebac` | 第 24 章、同名帮助副本、本报告追加。 |
| 收费数据 | `a536ccd12b3ea17b4defddee1b2966fd7517134c` | 第 25 章、同名帮助副本、本报告追加。 |
| 收尾 | 本报告与 INTEGRATION-DOCS3 的同次提交，见 GitHub 提交记录 | 导航/帮助/旧状态交接与最终验证，最终 SHA 在完成回复中给出。 |

进度｜2026-12-07｜LW-DOCS-3 全部交付完成：十主题覆盖盘点、两篇新补充章及逐字副本、集成交接单和本报告；仅共享索引/旧文案的实际接入按任务边界交集成者，无本任务剩余正文。
