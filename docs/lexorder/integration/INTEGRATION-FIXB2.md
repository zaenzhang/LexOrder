# LW-FIX-B2 · B2-01～05、B2-07 修复与接入

日期：2026-12-06（Europe/Budapest）。代码基线：`main@521513a70d9fb7e34072f5b5f0841c7c5eb712c5`。任务依据：`dispatch/batch4/full-FIXB2.md` 与 `review/CODE-REVIEW-B2.md`。

本包修改自己的 redaction、notify、mail 模块、`packages/lexorder-mail-mcp` 和指定的 Office 转换文件。共享路由注册、工具注册、入口、i18n、共享类型、包出口、锁文件与 `registration-points.md` 交由 LW-INT3；B2-06、B2-08 仍属 LW-INT3。本文件是原 P7BR/P9AM/P9AN/P3R 接入说明的修正补充，不另建第二套注册。

## 1. 已完成行为

| 项目 | 实现 |
| --- | --- |
| B2-01 | DOCX 表格 `tblCaption/tblDescription` 与编号属性使用现有 offset 校验、候选和原位替换。页眉页脚沿用段落流程。图片替代文字、批注正文/作者和文档字符串属性进入独立候选，输出到副本末尾的可编辑“附加文字”。原图片、批注/属性部件、非字符串及链接属性等仍按既有策略清除。旧预览的提取范围不一致时要求重新识别，防止加入从未展示的附加文字。 |
| B2-02 | 通知配置整体放入既有 `OAuthVault` 的 `lexorder.notify.settings.v1` 条目。旧明文在相同逻辑锁内校验、加密、读回比对后删除。失败保留数据并报无凭据错误；revision CAS、公开投影与投递去重保持。 |
| B2-03 | IMAP 搜索、读取、MCP 和案件导入统一依据原始 `Date` 字段；缺时区为 `timezone_unknown`，保留原文且不生成确定 UTC。时间格式暂不支持或重复 Date 头时待核。收信时间单独显示。 |
| B2-04 | 两条解析路径都调用 MCP 包固定版本 `postal-mime@4.0.5` 的 `parseMailSource`，以 `maxPartCount: 1000` 限制实际节点，包括无头同级部件。继续保留 24 MiB、深度 32、头大小和附件/正文预算。嵌套 RFC822 作为附件保存，不递归解析。 |
| B2-05 | 二进制附件只还原 MIME 传输编码，不进行文字、字符集、换行转换，摘要对应实际保存字节；异常字符串返回明确标记“已转换”。新增版本化导入、解析说明和从保存的 EML 重新提取；旧材料、人工修改与已登记证据保留。 |
| B2-07 | `ownedInstance` 判断后立即跳过共享或无法确认的 Office 实例，在这条路径不读写 Options、不改 AutomationSecurity/DisplayAlerts、不打开快照、不 Quit。自动模式尝试下一引擎，否则显示手工导出提示；超时和输出超限均无需依赖强杀后的 finally 恢复用户实例。 |

## 2. LW-INT3 必须合并的依赖与打包接点

### 2.1 邮件解析固定依赖和锁文件

`packages/lexorder-mail-mcp/package.json` 已在本包改为：

```json
"postal-mime": "4.0.5"
```

服务端 `mail/import.ts` 已改为从本模块 `runtime.ts` 调用 `parseMailSource`，不再直接使用服务端自己的旧 PostalMime。`runtime.ts` 仍是 P9AM 的既有包边界，新增 helper 从 MCP 包的 `src/runtime.ts` 导出。无需改共享通信 schema；解析版本说明放在已有 `generatedFiles` 契约内。

请按 **INTEGRATION-P9AM §2、§3 的既有步骤**，在 `apps/server/package.json` 的 `devDependencies` 中保留或补入（勿重复）：

```json
"@lexorder/mail-mcp": "workspace:*"
```

在现有 workspace 依赖接入完成后更新共享 `pnpm-lock.yaml`。基线尚未包含 MCP 包 importer，因此不能只改一个已有的 4.0.1 字符串；应由 pnpm 为该包全部依赖生成 importer。该 importer 的 PostalMime 项必须是：

```yaml
  packages/lexorder-mail-mcp:
    dependencies:
      # 保留 pnpm 为本包生成的其他依赖项。
      postal-mime:
        specifier: 4.0.5
        version: 4.0.5
```

`packages` 和 `snapshots` 中对应的实际包条目为（来自本次核对环境的 pnpm 锁文件）：

```yaml
# packages:
  postal-mime@4.0.5:
    resolution: {integrity: sha512-fWu1Cmo2ef6LCwgHU1fVrqo55eyFP31F7hH0j/wMWkQYYdh+H8zz3nBf3EYRQelkmTfDrbDfTvPUQEBT8DS/jw==}
    engines: {node: '>=20'}

# snapshots:
  postal-mime@4.0.5: {}
```

不要删除其他模块仍使用的 4.0.1 锁条目，也不要把服务器或桌面其他邮件功能的依赖升级混入本包。P9AM 集成的版本选择以本文件为准。

正常打包时仍先准备 `@lexorder/mail-mcp` 的产物，再使用 P9AM 已要求的同一个服务端叶 bundle：

```sh
bun build src/lexorder/mail/runtime.ts --outfile dist/lexorder/mail/runtime.js --target node --format esm --external zod
```

此命令是集成/发行接点说明，本任务没有执行构建。不要 externalize `postal-mime` 或 `@lexorder/mail-mcp`，否则安装版可能重新解析到旧版本或缺少 workspace 包。原 `mail/schema.ts` bundle、独立 Node 与 MCP 资源打包接线继续沿用 P9AM。

### 2.2 模块内路由已经随原注册函数提供

以下路由已加入 `apps/server/src/lexorder/mail/routes.ts` 的 `registerCorrespondenceRoutes`，无需在共享 `routes/lexorder.ts` 再注册一次：

| 方法和路径（在 `/lexorder/workspaces/:id/` 下） | 作用 |
| --- | --- |
| `GET mail/imports?cursor=<importId>` | 每页读取本案最多 50 条已保存的邮件记录，返回 `imports` 与 `nextCursor`。 |
| `POST mail/reextract`，body 为 `{ "importId": "mail-<64位摘要>" }` | 按原目录读取 EML，核对案件路径、大小、SHA-256 与原 sourceHash，创建当前解析版本的新派生结果。 |

读取沿用 viewer 权限；重新提取沿用 collaborator、案件可见性、只读保护、PDF renderer 与 `onMaterialChange`。重新提取只读本案已保存的 EML，不连接邮箱、不发送邮件。它属于界面已有导入流程，不需要增加新的 MCP 工具或修改 agent 工具路径。

### 2.3 通知凭据无需新注册

`notify-settings.json` 现在只作为历史明文迁移来源和逻辑锁键；新保存写入现有 `storage-oauth.vault`。原 P9AN 说明中的“通知设置保存在私有 JSON”应以此为准。`notify-delivery-state.json` 仍保存无凭据的投递状态。

`readNotifySettings` 会获得设置锁；同模块已经持有该锁的操作使用 `readNotifySettingsLocked`。不要在外围再包相同设置锁后调用带锁版本。正常读接口、手动发送、每日发送和设置保存都已接好，无需启动时另做一次迁移。

已有明文与加密条目相同的中断状态会继续完成删除；两份内容冲突时保留双方并报错，不自行选择或覆盖。不要通过删除密钥、清空凭据库或回退明文来处理错误。

## 3. 邮件派生版本与兼容性

- 当前版本：`lexorder-mail-v2-postal-mime-4.0.5`。`sourceHash` 始终是完整原始 EML 的 SHA-256。
- 新 importId 使用 `mail-` 加 `SHA-256(kind + NUL + sourceHash + NUL + derivationVersion)`，继续满足已有共享 ID schema。同一原信在同一解析版本内复用已有结果；旧版本的目录不被覆盖。
- 每份新结果在 `邮件导入/<importId>/解析说明.json` 中保存 `version`、`parser`、`derivationVersion`、`importId`、`previousImportId`、`sourceHash`、`originalEmlPath`、原始日期及状态、逐附件路径/字节长度/SHA-256/字节状态。该文件列入 `generatedFiles`，并有自己的摘要。
- `previousImportId` 记录可核对的旧派生来源。旧快照读取时提示附件保真未核，撤销缺可靠时区的绝对日期投影；磁盘上的旧材料和律师编辑不改写。
- MIME 的 base64/quoted-printable 传输编码仍须还原为其编码前的附件字节，这与文本字符集转换不同。7bit/8bit/binary 附件直接保留内容换行及末尾字节。
- `-0000` 按 RFC 5322 仍给出 UTC 时刻，但不说明发件人的本地时区。无法支持的旧式时区、带注释格式或闰秒保守标为待核，不猜测。
- 没有新增实体法律规则或法源数据；导入/候选继续使用既有 `draft` 状态。

## 4. 手册同步片段（由共享接入者应用）

以下片段集中放在本文件，避免本并行包改写正在统一接入的帮助索引和共享手册。没有新增窗口、审批或确认弹窗；继续使用原案件“邮件”和“材料脱敏”入口。

### 4.1 `docs/user-guide-zh/13-redaction.md`

在“生成一批脱敏副本”第 6 步中，把“DOCX 附加内容和 PDF 批注、属性仍会统一清理”所在句替换为：

```md
DOCX 的表格替代文字、图片替代文字、批注正文/作者及文档字符串属性也会进入候选，未勾选的文字会保留；原图片和附加部件仍会清理，PDF 批注和属性继续统一清理。详见下方格式说明。
```

在“不同格式的输出效果 → 文本与 DOCX”中，用以下两段替换原“DOCX 副本会清除嵌入图片与对象……”段落：

```md
正文、页眉页脚、脚注尾注和表格替代文字均进入逐项脱敏。图片替代文字、批注正文/作者以及文档字符串属性也会显示在提取文字和候选中；它们在输出中改放到文末的“附加文字（脱敏副本）”部分，保持可编辑。勾选的敏感信息使用统一代称替换，未勾选的文字会保留。

图片本体、嵌入对象、缩略图、原批注与属性部件、旧修订、隐藏文字、外链、非字符串或链接属性仍会清除。文本框文字转为普通可编辑文字；经校验的 AIGC 标识沿用原有处理。附加文字会增加文末内容，副本的版面可能与原件不同。升级后如提示提取范围变化，请重新点击“识别并预览”，核对新增候选后再生成副本。
```

### 4.2 `docs/user-guide-zh/16-mail-wechat.md`

在“二、查找邮件并放入案件”导入说明后追加：

```md
邮件头原文时间始终保留。缺少明确时区时显示“时区未知”，不自动补成 UTC 或电脑本地时区；格式暂不能可靠解析时显示“时间待核”。邮箱记录的收信时间单独列出，不代替发信时间。

附件不做文本字符集或换行转换；来源清单中的 SHA-256 对应实际保存字节。若某附件无法按二进制原字节取得，会明确标注“已转换”，请用完整 EML 核对原字节。新导入的“解析说明.json”记录解析版本、日期状态和每个附件的字节状态。
```

在“已经有 EML 文件”小节之后插入：

```md
### 从已保存的 EML 重新提取

1. 打开当前案件的“邮件 → 导入 .eml 文件”。这一步不需要配置或连接邮箱账号。
2. 在“重新提取已保存的邮件”区域点击“读取已保存的邮件”，选择需要处理的记录。标为“旧版解析”的附件尚未核对字节保真。
3. 点击“从原始 EML 重新提取”。程序核对保存的 EML 与导入时的摘要，然后生成当前版本的整理稿和附件；旧材料、人工修改和已登记的证据保留。
4. 查看新结果和“解析说明.json”。同一原信已经按当前版本提取时，直接显示已有结果。

如果原 EML 缺失或摘要不符，本次不会重新提取。请核对保存的文件，或选择完整的原始 .eml 重新导入。不会用旧附件倒推原始邮件。
```

在“六、大小限制、重复导入与常见问题”中，将同一原信去重的说明改为：

```md
同一封原信按原始字节和解析版本识别重复。同一版本再次导入会复用已有结果；首次从旧记录重新提取会生成当前版本的派生结果，已有当前版本时复用，不覆盖旧材料。微信材料原有的去重和转写规则不变。
```

### 4.3 通知与 Office 现有指南

在原群机器人说明的“保存配置/常见问题”位置加入：

```md
Webhook 和加签密钥保存在当前服务端的加密凭据库中。旧版明文设置在首次读取时自动迁移，迁移成功后清除原明文。若提示无法读取或迁移，请恢复原有加密密钥和正确的服务器配置备份；旧设置会保留，不会自动重置为空。
```

在原 DOC/DOCX 转 PDF 的失败提示说明后加入：

```md
自动转换只使用能够确认由本次创建的独立 Office 实例。如果 Word/WPS 返回正在使用或无法确认独立的实例，律迹会保留该实例的设置与打开文档，并提示在 Word/WPS 中手工导出 PDF。自动模式会先尝试另一可用引擎。
```

帮助索引与屏幕编号继续使用原 P7BR/P9AM/P9AN/P3R 登记；无需新增一级导航。本任务只允许类型检查，没有运行帮助生成器、构建或测试。

## 5. 已核对来源与验证边界

- 原仓库 `OAuthVault`、`file-write-lock.ts`、`project-storage-paths.ts`、P2/P4/P5/P5C/P6 及本包原 INTEGRATION 文档：复用已有密钥、锁、案件路径、schema 和运行时边界。
- [PostalMime 4.0.5 changelog](https://github.com/postalsys/postal-mime/blob/v4.0.5/CHANGELOG.md)、[实际部件上限](https://postal-mime.postalsys.com/docs/api/options/#maxpartcount)、[附件字节语义](https://postal-mime.postalsys.com/docs/api/email/)；同时静态核对安装的 4.0.5 `mime-node.ts`、`pass-through-decoder.ts` 与类型定义。
- [RFC 5322 §3.3](https://www.rfc-editor.org/rfc/rfc5322#section-3.3)：原始日期、显式时区和 `-0000`。
- Microsoft Open XML [DocProperties](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.wordprocessing.docproperties?view=openxml-3.0.1)、[CustomDocumentProperty.LinkTarget](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.customproperties.customdocumentproperty.linktarget?view=openxml-3.0.1)，以及原审查报告的 TableCaption/TableDescription 来源。
- Microsoft [Documents.Open](https://learn.microsoft.com/en-us/office/vba/api/word.documents.open)、[AutomationSecurity](https://learn.microsoft.com/en-us/office/vba/api/word.application.automationsecurity)、[UpdateLinksAtOpen](https://learn.microsoft.com/en-us/office/vba/api/word.options.updatelinksatopen)：核对进程所有权检查先于这些写入和打开操作。

只做类型检查和两轮静态复核；未运行任何测试、Office/COM 自动化、真实邮箱登录/收发、应用或构建。完整检查结果和确切代码提交 SHA 追加到 `CODE-REVIEW-B2.md` 的“修复记录”。没有把类型检查当成 Windows/WPS 或实际文件运行验收。
