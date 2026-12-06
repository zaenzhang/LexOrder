# LW-REVIEW-B4 第四批只读审查报告

- 审查日期：2026-12-06（Europe/Budapest）。
- 仓库及目标分支：`zaenzhang/Lexorder-lw` / `main`。
- 任务单：`docs/lexorder/dispatch/batch5/full-REVIEWB4.md`。
- 初始源码快照：`af234b4f8eeabb2445509af0aae8d2388a71856d`。审查过程中追加覆盖已提交的 `0ebb4345226245b8ebee5d75cb7a138371e03cd3`（Wire LW-P11ARB）。下文行号默认指初始快照，B4-02 与 P11ARB 小节明确使用追加提交；B4-01 涉及的源码在追加提交中未改。
- 发布前增量核对：main 已到 `b87e3cf627f836911dc0b08824ecd4c0f017e98d`。`0ebb434` 之后的 12 个提交为独立法条扩充、LW-FIX-B3-O、LW-FIX-B3-E 及其报告、LW-UPSTREAM-SCAN 报告，没有新增 Wire；对照改动路径，两项问题的证据均未变化。新增 B3 修复不纳入本次指定提交的验收，相关 UI/DOCS 结论仍以已标明的快照为准。
- 执行方式：GitHub 插件读取固定提交的源码、资源、Git tree 和完整 commit diff，在云端按相对路径只读核查。普通 Git clone 因没有私有仓库命令行凭据失败；最终按任务允许的 GitHub 插件兜底，仅新增本报告到 main。
- 写入范围：只有 `docs/lexorder/review/CODE-REVIEW-B4.md`；没有修改应用代码、法律资源、任务单或其他报告。

## 1. 结论

**本任务范围的只读审查已完成。未解决问题为 P0：0，P1：1，P2：1。不能把 B2-01～05、07 整体标成全部通过：B2-05 仍有日历 MIME 附件转换状态误标，见 B4-01；追加 P11ARB 后的三篇手册及帮助副本仍宣称完整保存未接通，见 B4-02。**

这是源码、资源和接线审查结论，不是运行或发行验收。完整 EML 仍被保存；本报告没有把派生附件的来源误标夸大为原信丢失。审查期间发现的 PostalMime manifest/锁文件不一致，已由并行提交 `0ebb434` 修复，未重复计入待修问题。

| 编号 | 级别 | 归属 | 结论 |
| --- | --- | --- | --- |
| B4-01 | P1 | LW-FIX-B2 / B2-05 残留 | `text/calendar`、`application/ics` 已经被 PostalMime 规范化，宿主仍标记为 `original`；现有 v2 派生结果还会继续复用。 |
| B4-02 | P2 | 后续 Wire LW-P11ARB / 文档同步遗漏 | 完整法律环境保存已接通，但第 01、19 章和 FAQ 及对应帮助副本仍说明保存未接通，与更新后的界面覆盖表矛盾。 |

### 已覆盖的提交

| 范围 | 提交 | 审查内容 |
| --- | --- | --- |
| LW-FIX-B2 | `f7bbe9e36493bf799e054a13853dcf8583c7d357`、`6b5e8b8c5b1d36c94850187c3b6c1620c83cb105` | B2-01～05、07 的真实修改、调用方、历史数据和依赖闭环。 |
| LW-CONTENT-B | `baaacfbd239126aadc545d613f13c6eff613c93a` | 全部 18 套新增模板的 JSON、实际 DOCX XML、生成入口及 8 条期限增量与现有加载/消费契约。 |
| LW-UIREVIEW2 | `886cb4f9f90be5c51bf53d72c165a7367753ab4b`、`3584920b982377a5bcdd8f24691356f5f4391ced`、`1e71c4d28e629b0d55ecb6f3e6f5542605408af5`、`4a5e4e88d08e2e06e0114bd1f972243840e60093` | 三个源码提交涉及的 31 个唯一 TSX 文件及交付报告；检查业务参数、状态、焦点和布局变动。 |
| LW-DOCS2 | `396eb88851d05be1762bf27691a9282d8b5e7adb` | 实际入口、65 篇中文手册/帮助副本、导航和技能加载链路。 |
| LW-INT3 / P8 | `45212200ee25936a15d4d27dcffab595ce796cee` | 路由、工具、案件/设置/台账入口、同步、类型出口和运行时 bundle。 |
| LW-INT3 / P9AM | `e7524fe322d71a6a1f0d8b1f9b7c9dd769249e4e` | 邮箱/微信路由与界面、MCP、OCR、生命周期、资源分发、超时和数据去向。 |
| LW-INT3 / P9AN | `1705d382e138f2674a28052e8ba38d90ec9f2b22` | 通知设置、同一 runner 内串接、WPS 发现及打开、数据去向。 |
| 后续 Wire / P11ARB | `0ebb4345226245b8ebee5d75cb7a138371e03cd3` | 完整接点补审；统一法律环境保存、机构期限、模板预填、程序字段、三语入口及锁文件修正。 |

## 2. 未解决问题与建议代码

### B4-01 / P1：日历附件经过转码却仍标为原始字节

#### 文件、行号和证据

| 位置 | 代码事实 |
| --- | --- |
| `packages/lexorder-mail-mcp/src/parse-source.ts:15-18` | 固定 PostalMime 4.0.5，并指定 `attachmentEncoding: "arraybuffer"`。 |
| `packages/lexorder-mail-mcp/src/parse-source.ts:38-44` | 仅把 string 返回值标为 `converted`；ArrayBuffer/Uint8Array 一律标为 `original`。 |
| `packages/lexorder-mail-mcp/src/client.ts:113-125` | IMAP/MCP 读取复用该 helper，并把状态和 SHA-256 返回界面；只有 `converted` 才添加转换提示。 |
| `apps/server/src/lexorder/mail/import.ts:68,75-88,98-102` | 说明声称不作字符集或换行改写；保存附件并将 `byteStatus`、摘要写进 `解析说明.json`。 |
| `apps/app/src/lexorder/mail/mail-import-dialog.tsx:113-115` | 附件列表只在 `byteStatus === "converted"` 时提示须对照原始 EML。 |
| `apps/server/src/lexorder/mail/materials.ts:165,189-200` | 有解析说明的新记录直接返回；同原信和同派生版本生成同一个 importId，已有结果直接复用。 |

已直接读取固定版本官方实现，证据不是从版本号或 changelog 推断：

- [PostalMime v4.0.5，postal-mime.ts:416-438](https://github.com/postalsys/postal-mime/blob/v4.0.5/src/postal-mime.ts#L416-L438)：`text/calendar` 和 `application/ics` 进入特殊分支，先 `getTextContent()`，移除末尾换行，再 UTF-8 重编码为恰好一个 LF 结尾的 `Uint8Array`。
- [同版本 mime-node.ts:513-531](https://github.com/postalsys/postal-mime/blob/v4.0.5/src/mime-node.ts#L513-L531)：按声明字符集解码后，把 CRLF 规范化为 LF。

因此，二进制返回类型不能证明该附件没有经过文字转换。指定 `arraybuffer` 也不能撤销解析器已经进行的规范化。

#### 触发路径和影响

输入一封带 `Content-Type: text/calendar; charset=...` 或 `application/ics` 的完整 EML，附件原 payload 使用 CRLF、多余末尾换行或非 UTF-8 编码。从 EML 导入，或通过 IMAP 打开/存入案件时，固定库先改变附件表示；`attachmentBytes` 随后将返回的 Uint8Array 标为 `original`。输出摘要实际证明转换副本，界面和解析说明却没有相应提示，可能被用于错误的附件字节一致性判断。

原始 EML 按字节保留，普通附件的新版 pass-through 路径已有改善；本条针对日历 MIME 分支的来源声明。没有运行邮件样本、真实邮箱或任何测试，以上是由确定的源码分支建立的触发路径。

#### 建议代码

以下仅为报告中的修复建议，没有应用到仓库或声称编译通过。最小可行修复应同时处理新附件状态、文字说明、派生版本和旧记录投影。

**A. 保留 helper 的 string 分支，将 `parse-source.ts:43-44` 替换为：**

```ts
const calendar = ["text/calendar", "application/ics"]
  .includes(attachment.mimeType.toLowerCase());
const provenance: Pick<AttachmentBytes, "byteStatus" | "note"> = calendar
  ? {
      byteStatus: "converted",
      note: "已转换：解析器规范化了日历附件的字符集、换行或末尾字节；摘要只对应当前副本，原字节请核对完整 EML。",
    }
  : { byteStatus: "original" };
if (attachment.content instanceof ArrayBuffer) {
  return { bytes: Buffer.from(attachment.content), ...provenance };
}
return { bytes: Buffer.from(attachment.content), ...provenance };
```

若后续要求真正输出原 ICS 字节，应在库转码前取得原 MIME payload；不能靠返回值类型补出已经被改变的字节。

**B. 修改 `mail/import.ts:68` 的无条件保真断言，并提高派生版本：**

```ts
// mail/import.ts 的 notes 首项
"完整原始 EML 按原字节保存；附件摘要对应实际保存副本，是否经过转换请查看逐附件字节状态和解析说明。"

// packages/lexorder-mail-mcp/src/parse-source.ts
export const MAIL_DERIVATION_VERSION = "lexorder-mail-v3-postal-mime-4.0.5";
```

没有提升版本时，`persistCorrespondenceImport` 会继续命中已保存的 v2 结果；用户点击“从原始 EML 重新提取”也不能得到修正后的派生。

**C. 对已经保存的 v2 日历附件补只读提示，保留原目录及人工修改。** 例如在 `materials.ts` 新增判断函数，并在 `readCorrespondenceImport` 的当前第 165 行提前返回之前应用读投影：

```ts
function isV2CalendarDerivation(result: CorrespondenceImportResult): boolean {
  const version = "lexorder-mail-v2-postal-mime-4.0.5";
  const v2Id = `mail-${sha256(`mail\0${result.sourceHash}\0${version}`)}`;
  return result.kind === "mail" && result.importId === v2Id
    && result.originals.some(item => item.role === "attachment"
      && ["text/calendar", "application/ics"].includes(item.mediaType.toLowerCase()));
}

// readCorrespondenceImport 中 result 校验成功之后：
if (isV2CalendarDerivation(result)) {
  return {
    ...result,
    notes: [
      ...result.notes.filter(note => !note.startsWith(
        "原始邮件按完整 RFC822 字节保存；二进制附件仅还原 MIME 传输编码",
      )),
      "旧版日历附件可能经过字符集或换行转换，原字节状态待核；请从保存的 EML 重新提取。旧材料与人工修改保留。",
    ],
    originals: result.originals.map(item =>
      item.role === "attachment"
        && ["text/calendar", "application/ics"].includes(item.mediaType.toLowerCase())
        ? { ...item, name: `${item.name}（旧版·保真未核）` }
        : item),
  };
}
```

`listMailImports` 的 `legacy` 判断也应包含同一 helper，让历史列表可见；不能仅依靠“是否存在解析说明.json”区分旧版本。不要静默改写历史文件后继续沿用原摘要。

**修复完成的静态验收点：** 两条读取/导入链共用新的转换分类；不再无条件宣称所有二进制附件只做传输解码；新版本可以派生到新目录；旧 v2 日历附件有待核提示；原始 EML、旧附件、既有证据引用和人工修改均保留。后续运行验证应由被授权的验证任务执行，本轮不运行测试。

### B4-02 / P2：完整保存接通后，三篇手册及帮助副本仍说尚未接通

**归属为追加的 Wire LW-P11ARB，非初始 DOCS2 编写时的错误。** 以下行号使用 `0ebb434`；截至发布前 `b87e3cf`，对应六个文件的说明仍未修改。

#### 文件、行号和证据

| 手册正本 | 帮助技能副本 | 旧说明 |
| --- | --- | --- |
| `docs/user-guide-zh/01-jurisdiction.md:11` | `apps/server/resources/lexorder/skills/lexorder-help/references/01-jurisdiction.md:11` | 完整保存尚待接入。 |
| `docs/user-guide-zh/19-jurisdictions-sync.md:7-9` | `apps/server/resources/lexorder/skills/lexorder-help/references/19-jurisdictions-sync.md:7-9` | 保存接口仍只处理旧法院地字段，多准据法、比较法、核对日期和并发校验未完整接通；下文仍用“完整接入后”。 |
| `docs/user-guide-zh/23-faq.md:59-61` | `apps/server/resources/lexorder/skills/lexorder-help/references/23-faq.md:59-61` | 当前版本多法域保存仍需集成。 |

三份正本与帮助副本逐一读取，内容相同。相反，`docs/user-guide-zh/lw-screens.md:7,55` 已更新为完整法律环境保存开放，并直接链接第 01、19 章。实际 `apps/server/src/routes/lexorder.ts:418-424` 已把完整 `LegalContextUpdateSchema` 交给唯一 writer；`apps/server/src/lexorder/legal-context-store.ts:39-46` 在锁内做并发检查；`apps/app/src/lexorder/multi-jurisdiction-editor.tsx:90-116` 提交原始编辑快照并识别 409。实际链路与旧正文相反。

#### 触发路径和影响

用户从法域入口、界面覆盖表或 FAQ 查阅保存说明，或帮助技能按主题读取这三篇参考资料时，会被告知现有完整保存仍不可用。同一份手册的入口表与正文给出相反结论，可能让用户放弃已接通的保存，或把成功保存误认作暂存。这是文档同步遗漏，没有证据表明它造成实际数据丢失，也不能因此反过来否定代码已经修复的 B2-06。

律所默认、案件结构化同步、案件卡等其他 P11MJ 接点仍须分别集成，不能在修正文案时一起改成“已开放”。

#### 建议替换文案

以下三段分别替换上表对应行，并同步到对应的帮助副本；仅作为报告内建议，本轮不修改这些文件。

**第 01 章，第 11 行：**

```markdown
**当前接入状态**：案件多法域保存已接通，可保存法院地、准据法、比较法和资料核对日期，并与受理机关使用同一份案件法域记录。保存发生并发冲突时，请核对服务器上的最新内容后重试；保存成功后可用 **刷新法域** 重新读取核对。创建项目时的法域选择仍可使用。律所默认、案件同步和案件卡的接入状态分别见[多法域与同步](19-jurisdictions-sync.md)及[界面覆盖表](lw-screens.md)。
```

**第 19 章，第 7–9 行：**

```markdown
**本轮核对状态：**案件标题旁的“编辑案件法域”已接通完整保存，法院地、多个准据法、比较法和资料核对日期统一写入案件法域记录，并检查并发修改。保存成功后应重新读取核对；发生冲突时，先核对最新记录再重试。律所默认、案件结构化记录同步和“案件卡”仍需完成各自接入，不能由法域保存已经接通推断这些功能也已开放。具体入口状态见[界面覆盖表](lw-screens.md)。

同一案件现在可以分别记录法院地、多个准据法和比较法。界面语言独立设置，切换中文或其他语言不会改变案件法域。
```

**FAQ，第 59–61 行：**

```markdown
## 多法域设置怎样确认已经保存？

打开案件标题旁的 **编辑案件法域**，填写法院地、准据法、比较法和资料核对日期并保存。当前版本已接通这些字段的统一保存和并发校验；保存操作成功后，可点击 **刷新法域** 重新读取核对。保存失败或发生并发冲突时，不要把尚未保存的勾选当成已生效设置。律所默认、案件同步和案件卡有各自的接入状态，详见[多法域与案件同步](19-jurisdictions-sync.md)和[界面覆盖表](lw-screens.md)。
```

**修复完成的静态验收点：** 六个正文文件与界面覆盖表对“已接通完整保存”的说明一致，帮助副本与正本同步；第 19 章第 9 行不再把已经实现的多法域记录写成未来状态；其他未接入功能仍明确标注边界。已有安装技能副本的更新策略仍按第 6 节单独处理。

## 3. LW-FIX-B2 六项逐条复核

下表的“静态闭合”只表示原问题的代码触发链已处理，不表示真实 Office、邮箱或文件迁移已经运行验收。

| 原问题 | 判定 | 证据与实质变化 |
| --- | --- | --- |
| B2-01：DOCX 隐含/附加文本遗漏 | 静态闭合 | `apps/server/src/lexorder/redaction/apply-docx.ts:371-408,494-504` 将表格标题/描述纳入候选并真正替换；`:108-123,252-369` 覆盖图片 alt、批注、属性和关系清理；`redaction/service.ts:259-261` 传冻结片段，旧范围在 `apply-docx.ts:477-482` 被识别，不只是加提示。 |
| B2-02：通知凭据明文 | 静态闭合 | `notify/store.ts:75-105,165-188` 在原锁内校验旧明文，写既有 vault 并读回一致后才删除；公开投影不给秘密。`notify/index.ts:63-66,124-128` 持锁分支使用 Locked helper，避免新读函数锁重入。对应 vault 使用 AES-GCM。 |
| B2-03：原邮件缺时区却被推定为确定 UTC | 静态闭合 | `packages/lexorder-mail-mcp/src/mail-date.ts:8-60` 保留原头，仅明确时区子集产生 UTC；搜索/读取都复用 sourceDate。`mail/import.ts:53-59,92-105` 保存原文，`mail/materials.ts:165-179` 处理旧读投影；`mail-import-dialog.tsx:25-29,108-110` 把原文时间、未知时区和收信时间分开显示。 |
| B2-04：MIME 节点预算无效 | 实现静态闭合，依赖锁缺口已在期间关闭 | `parse-source.ts:15-18` 设置真实 `maxPartCount=1000`；固定库 `mime-node.ts:104-110` 对每个构造节点增加总数，包括无头部件。`0ebb434` 同步 importer、packages、snapshots 为 4.0.5，避免修复只存在于 manifest。 |
| B2-05：附件保真 | 部分修复，B4-01 待修 | 普通附件、原信保存、版本化派生和重新提取路径已改进；日历 MIME 分支的 `original` 声明仍不成立，详见第 2 节。 |
| B2-07：Office 共享实例状态 | 静态闭合 | `apps/desktop/electron/lexorder-office-convert.mjs:62-77` 对共享或无法确认独立的实例在修改 Options 前退出；`:78-104,123-125` 的设置、打开和 Quit 都限独立实例。拒绝路径有手工导出提示；未执行 Windows COM。 |

表中简写的 notify、mail、redaction 均位于 `apps/server/src/lexorder/`；前端邮件面板位于 `apps/app/src/lexorder/mail/`。

### 审查期间修复，已从问题列表移除

初始 `packages/lexorder-mail-mcp/package.json:20` 指定 4.0.5，而 `pnpm-lock.yaml:851-853` 仍锁 4.0.1；固定锁安装与 manifest 不同步的问题确实存在。[pnpm 官方说明](https://pnpm.io/cli/install#--frozen-lockfile) 明确此类冻结安装会失败。追加提交 `0ebb434` 已把该 workspace importer 和 4.0.5 的 packages/snapshots 补齐，也补了 app 的直接 Zod 依赖；已按真实 diff 复核。

未执行安装，未把源码推导说成现场复现；服务器其他上游邮件模块继续使用 4.0.1，不等于此条 `@lexorder/mail-mcp` 叶 bundle 仍使用旧解析器，不能据此再报相同问题。

## 4. LW-CONTENT-B：模板与期限数据兼容性

**未发现可以确认的新增结构兼容缺陷。** 已读取全部 18 套 JSON 和提交中的真实 DOCX（读取 ZIP/XML，未生成、渲染或打开 Word/WPS），不是只看生成脚本。

| 核查对象 | 结果与代码依据 |
| --- | --- |
| 动态加载 | `apps/server/src/lexorder/drafting/service.ts:17-33,75-81,110-128` 按目录枚举 JSON，id/文件名和既有资源契约相容，不需要硬编码新模板枚举。 |
| 递归字段与编辑 | `drafting/render.ts:8-44` 与 `apps/app/src/lexorder/drafting/drafting-client.ts:3-25`、`template-picker.tsx:38-77,100-143` 一致；text/multiline/amount/list、必填和列表成员定义都有消费者。 |
| DOCX 实际占位符 | 全部 18 个 `word/document.xml` 的字段、列表项、条件、`@index`、`cnAmount` 与 JSON 对应，使用 `render.ts:76-86,129-153,186-259` 已支持的语法；未见未知键或未配对控制块。 |
| 金额/预填/AIGC | 继续复用 `cn-amount.ts`、案件字段预填及 `generatedByAi`/稳定 draftId 路径；示例作为 placeholder，没有自动成为案件事实。行政、执行、再审身份字段与原审字段区分。 |
| 生成入口 | 新总入口与三个模块的函数和 helper 引用存在；只保存本包资源，未调用旧总生成器覆盖其他包。未执行这些脚本。 |
| 期限结构 | 主表 48 条与增量 8 条的 id 无交集；新增规则符合既有 `RuleSchema`/`RuleTableSchema`、`lexorder-dates.ts` 依据类型和计算参数，全部 draft，来源字段存在。 |

已逐套读取的资源标识：

`administrative-complaint`、`administrative-defense`、`administrative-appeal`、`administrative-reconsideration-application`、`enforcement-application`、`enforcement-objection`、`enforcement-objection-complaint`、`enforcement-resumption-application`、`evidence-preservation-application`、`conduct-preservation-application`、`preservation-guarantee`、`civil-retrial-application`、`jurisdiction-objection-application`、`evidence-investigation-application`、`appraisal-application`、`evidence-deadline-extension-application`、`witness-attendance-application`、`law-firm-letter`。

**明确的待接事项：** 初始 `deadlines/service.ts:112-134` 只加载 `cn-rules.json`，追加 P11ARB 后仍未接入 `cn-rules-contentb.json`。所以 8 条增量在审查快照尚不能由规则列表或计算接口取得。`INTEGRATION-CONTENTB.md:13,19-76` 已按只新增文件的约定提供加载接点，属交接工作，不作为 CONTENT-B 作者越权未改共享文件的缺陷。技能提示和帮助主题接点同样仍待集成。不得把数据文件已合入表述为 8 条规则已经上线。

本节仅核查结构、来源字段和调用契约；没有重新认证全部法源现行性或每一项期限的实体法律适用。

## 5. LW-UIREVIEW2：业务逻辑影响

**三个 UI 源码提交的 31 个唯一 TSX 文件已完成逐差异复核，未确认新增业务逻辑回归。**

| 变更 | 复核结果 |
| --- | --- |
| 收费、开票、收退款和财务台账 | 反馈文字、mutation 回执、布局和焦点变更；收费计算、金额转换和 API 提交参数未改。 |
| 邮件 Select 和导入回执 | `mail/mail-settings.tsx:15-31,68-90`、`mail-import-dialog.tsx:124-166,261-285` 保持账号、导入编号及服务器安全枚举；共享 Select 使用 Base UI，不能用 Radix 的空值限制误报。未改邮件发送/草稿参数。 |
| 数据去向 | `destinations-section.tsx:29-40,55-59` 在刷新时补充重取已有本机服务探测；未改目录访问条件或新增数据外发。 |
| OA 回执 | `oa/oa-settings.tsx:278-333` 清除旧 notice/mutation 状态；busy、settingsDirty 和 retry:false 约束仍在，请求和合并参数未改。 |
| 脱敏定位 | `redaction/redaction-preview.tsx:146-172,217-229,266-274,408-412` 调整焦点定位，focus 不等同 click；选择、代称、输出和请求参数未改。 |
| 核引工作屏及 WPS | 标签语义、空态、加载态和焦点调整；原输入、生成 fingerprint、draftId 和字段序列化仍沿用。 |
| 其余布局/可访问性 | 大事记、证据对应、微信、通知和引擎状态等均对照原消费端；未因本轮 UI diff 改服务器算法。 |

既有“切换收费页签丢未保存草稿”“WPS 只列 100 条会话”等事项已在 `docs/lexorder/review/UI-REVIEW-2.md` 披露；按原问题继续跟踪，本报告没有把既有缺陷重复归因于本轮 UI 修复。运行后的键盘表现、窄屏像素效果和实际下载仍未验证。

## 6. LW-DOCS2：实际入口与帮助技能

### 入口与手册

| 功能 | 实际入口/状态 | 结论 |
| --- | --- | --- |
| 案件信息、文书、证据、大事记、脱敏、邮件、微信 | `project-home.tsx:184-214` | 初始快照与中文手册入口一致。 |
| 期限候选、送达、动态、收费 | `project-home.tsx:305-308` | 期限计算指引明确先在案件聊天计算，首页查看候选/登记，没有虚构独立表单。 |
| 收费、邮箱、群机器人、数据去向等设置 | `settings/pages/shell-view.tsx:53-68` | 与当前设置挂载和中文名称一致。 |
| 普通会话核引 | `session/surface/session-surface.tsx:2015-2029` | 手册区分当前核引入口和待接入的独立工作屏。 |
| 引擎、OA、IM、独立 WPS 等 | `docs/user-guide-zh/lw-screens.md` 及各章开头 | 已说明待接入，没有将未挂载组件称为可用。 |
| 仲裁入口和多法域保存 | 初始 DOCS2 如实说明待接；`0ebb434` 更新第 18 章、屏幕表及对应技能副本，但遗漏第 01、19 章和 FAQ | 实际保存链路已接通；部分正文/帮助仍持相反说明，新增 P2 B4-02。 |

上表的 project-home、settings/pages、session/surface 路径均在 `apps/app/src/react-app/domains/`；追加提交的项目首页因新增 import/挂载产生行号偏移，应以提交和符号定位。

65 篇 `docs/user-guide-zh/*.md` 与 65 篇 `lexorder-help/references/*.md` 在初始快照的 Git blob SHA 逐一一致；62 个导航 link 和手册相对文件目标均存在。追加 P11ARB 对第 18 章和屏幕表的正本/副本同步修改也已检查，但这不代表整本手册同步完成：B4-02 的三篇正文和帮助副本同样保留了过期说明。Markdown 文件存在性不等于站点已经实际构建成功。

### 帮助技能加载链路

源码上新 `lexorder-help` 具备完整安装和读取链路：

1. `apps/server/src/server.ts:1017` 调用 `ensureLexorderSkills`。
2. `apps/server/src/lexorder/skills-install.ts:42-52` 遍历 skills 目录，识别 SKILL.md 并整包复制到 `globalSkillsDir()`，不需要固定枚举新名字。
3. server 发布 `files` 和 `apps/desktop/electron-builder.lexorder.yml:11-16` 均包含 `resources/lexorder`。
4. `apps/server/src/skills.ts:69-116,196-204` 解析并发现全局技能；`server.ts:4967-4972,4999-5005` 的 composed/package-file 路由读取该技能及资源。
5. `apps/server/src/opencode-plugins/legalwork-skill-tools.ts:176-204` 的 `legalwork_skill_load/read` 参数与新技能说明一致；`skill-package.ts:45-81` 可以枚举/读取这些 UTF-8 资源。

**结论为加载接线成立，没有执行真实技能加载。** 已有 `.lexorder-installed-lexorder-help` 标记会跳过再次复制；DOCS2 在 `INTEGRATION-DOCS2.md:68` 明确交代更新边界，不应声称已有安装副本自动更新。

### 尚待统一集成的帮助接点

- `docs-site/.vitepress/config.mts:26-51` 尚未消费新 `navigation.json`，现有站点导航仍是旧分组；`INTEGRATION-DOCS2.md:98-142` 已给代码。
- 旧通用 `legalwork-help/SKILL.md` 尚未增加中文优先转接到 `lexorder-help`；`INTEGRATION-DOCS2.md:88-96` 已给插入段落。直接能加载新技能与旧帮助入口自动转过去是不同接点。

这两项受共享文件归集成者修改的边界约束；本报告列出未落地状态，不把按约定交接误报为 DOCS2 新回归。

## 7. LW-INT3 已提交接线与三语

### P8、P9AM、P9AN

| 包 | 与 INTEGRATION 文档逐项核对的接点 | 结论 |
| --- | --- | --- |
| P8 | `routes/lexorder.ts:598-604` 调 `registerP8BillingRoutes`；`billing/routes.ts:31-82`、`wiki/agent-access.ts:230-237` 对应案件路由/既有权限；三个工具注册；BillingPanel、BillingSettingsSection、`/home?lexorder=finance` 和后台链接；`sync-events.ts:70` 消费 `lexorder-p8`；types 出口及 leaf bundle。 | 真实挂载与交接对应，财务台账分支可达，更新沿既有 projects 通知，无确认的新接线缺陷。 |
| P9AM | `routes/lexorder.ts:585-597` 注册邮箱/微信、材料变更与账号刷新；`server.ts:2093-2104` 提供当前 OCR；`legalwork-runtime-config.ts:318-326,512-558` 合入 MCP 并重建全部案件投影；`server.ts:1367` 关闭桥；四个材料工具和会话访问映射；首页邮件/微信、设置邮箱；客户端及工具 300 秒等待。 | 生命周期、实际消费与交接对应。邮件原信/附件问题归 B4-01，避免在集成范围重复编号。 |
| P9AM 分发 | `electron/main.mjs` 导入 `lexorder-mcp.mjs`，开发/打包脚本构建该包；overlay extraResources 包含三个 mjs；server build/build:bin 前置 prepare，schema/runtime 使用已有 leaf bundle 方式；随包独立 Node 路径一致。 | 未发现声明了入口却没打包的新增缺口；没有真实打包。 |
| P9AN | `server.ts:1023-1029,1412-1416` 在同一个 runner 内先 P6 后通知；`routes/lexorder.ts:584` 注册设置；shell-view 挂 NotifySection；`file-applications.mjs:38` 发现 WPS，`main.mjs:2944` 实际调用 `openFileWithWps`。 | 不是只加菜单，实际打开路径已接；没有发群消息或启动 WPS。 |
| B2-08 已落地部分 | `destinations.ts:243-280` 将邮箱公开主机摘要和群机器人配置加入已有来源表，未读取密码作展示，也不发探测请求。 | 邮箱及群机器人部分已接；尚未 Wire 的 OA/自建应用条目仍属后续包，不能把 B2-08 整体标为全部完成。 |

表中服务端路径均在 `apps/server/src/`；桌面路径均在 `apps/desktop/electron/`。

### 后续 `0ebb434` / P11ARB

追加提交已完整补审：接线未确认新的代码缺陷，文档同步遗漏列为 B4-02。

- `routes/lexorder.ts:418-424` 使用 `LegalContextUpdateSchema`，传完整输入给唯一 `writeLegalContext`，然后发布 projects 通知和同步调度。
- `legal-context-store.ts:19-62` 把 `forumDetails` 纳入同值比较和历史，在同一文件锁内检查 `expectedContext`；省略字段保留、显式 null 清空、切换法域时未指定详情清空，已选准据法不跟随论坛暗改。`arbitration/forum.ts:1-8` 只作委托，不再有第二个 writer。
- `arbitration/forum-picker.tsx:30-62,141-167` 固定打开时快照，后台刷新不覆盖编辑草稿；409 仍保留编辑并给显式重读路径。多法域编辑器的同一 CAS 输入可通过新路由。
- `deadlines/service.ts:39-44,198-209,214-283` 保留机构参数并真正调用适配器，19 条机构规则从 schema、选项、计算到步骤/回执接通；非机构规则回到原核心，未知/境外送达地有覆盖和时区提示。未重审各机构实体规则或运行期限计算。
- `drafting/service.ts:94-108,127-134,216-231` 在模板列表和真正生成两侧预填同一仲裁机构；显式 fields 覆盖预填。已额外读五套仲裁模板，司法救济的法院/当事人独立字段未被误填。
- 两个目录 GET、三个工具、受理机关入口、procedureType 保存、类型出口和叶模块 bundle 均已接入。

**B2-06 所述路由只取 forum、详情/多法域输入丢失及双 writer 风险，在此追加提交已静态闭合。** 这不代表 P11MJ 的其他尚未 Wire 接点已经全部完成。

本小节服务端省略路径前缀为 `apps/server/src/lexorder/`（routes 为 `apps/server/src/routes/`），前端省略路径前缀为 `apps/app/src/lexorder/`；行号均对应 `0ebb434`。

### 三语核对和边界

已提交的九个 billing/mail/wechat/notify 入口与标题键，在 zh/en/de 三份均存在且被组件消费；追加 P11ARB 的 `lexorder.arbitration.open/title/save` 三键也齐全。没有发现本轮新增的 `t()` 消费键缺少某一语言定义。

| 键组 | 核对结果 |
| --- | --- |
| `lexorder.billing.title/settings/finance` | 三语定义与收费面板、设置、台账和后台入口对应。 |
| `lexorder.mail.settings/open/title` | 三语定义与邮箱设置、按钮、弹窗标题对应。 |
| `lexorder.wechat.open/title` | 三语定义与入口、弹窗对应。 |
| `lexorder.notify.title` | 三语定义与设置标题对应。 |
| `lexorder.arbitration.open/title/save` | `0ebb434` 三语定义与受理机关控件对应。 |

功能内部仍有中文操作文案，例如 `billing-panel.tsx:14-16,29-35`、`mail-settings.tsx:67-100`、`notify-section.tsx:273-284`。不能据上述键核对宣称整个功能已经三语化。包级 `INTEGRATION-P9AN.md:100` 明确组件文案中文且不改 i18n，P9AM:292 与 P8:255 也披露对应边界；因此本报告将其列为三语覆盖边界，不无条件新增 P2，也不要求翻译中文法律模板或案件材料。若后续要求整个功能的操作文案跟随英文/德文，应由统一本地化任务完整处理。

## 8. 我替你做的决定

1. 以固定提交作为证据，审查期间已提交的后续 Wire P11ARB 追加复核；不按不断变化的 main 行号混写证据。初始 DOCS2 的待接说明当时正确，P11ARB 使其过期的部分归追加集成提交，单列 B4-02。
2. 对每项旧 B2 追实际修改和消费端，分别判定；B2-05 不因新版依赖和普通附件改进就整体放行。
3. 对已在 INTEGRATION 明确交给共享文件所有者的事项，记录当前未接入和动作，不把按约定未修改共享文件计为实现回归。
4. 对已在审查期间修复的锁文件问题给出关闭证据，不保留过期 P1；不重复抄录 B3 或 UI 报告的既有问题。
5. 三语结论限定于真实新增入口/标题键，明确功能正文仍中文；不把“键齐全”扩大成完整本地化。
6. 任务明确禁止测试，本轮没有运行测试、构建、安装、应用或平台操作；没有新增 TypeScript，因此没有对新文件执行 typecheck，也没有声称全工程严格检查通过。

## 9. 两轮复核、来源和验证边界

第一轮从任务项、提交差异和 INTEGRATION 出发，检查路由、工具、入口、存储、类型、资源和文案的正向链路。第二轮从实际消费者和输出反查：特别核对新 MIME 库内部行为、附件派生幂等、旧数据投影、通知锁重入、DOCX 附加文本、Office 所有权、Select/Tabs 语义、法律环境 CAS、模板实际 XML 和帮助资源读取。

静态路径核查包括 FIX-B2 的 15 个改动 TS/TSX/MJS 中 81 个字面量相对导入，并核对 INT3 共享接点引用的真实文件；没有把生成时的路径替换字符串当成源码导入。资源检查只读取 JSON、ZIP/XML 和 Git blob 信息，没有执行模板生成、业务函数或测试脚本。

主要核对来源：

- 本任务单、根 `AGENTS.md`、各 batch4 原任务单、`docs/lexorder/registration-points.md`。
- `INTEGRATION-P2/P4/P5/P5C/P6.md` 和本轮 `INTEGRATION-FIXB2/CONTENTB/UIREVIEW2/DOCS2/P8/P9AM/P9AN/P11ARB.md`、`INT3-REPORT.md`。
- 原 `CODE-REVIEW-B2.md`、`UI-REVIEW-2.md`、对应提交的完整差异、真实前后端和共享 types 源码。
- PostalMime 固定 v4.0.5 的官方 `postal-mime.ts`、`mime-node.ts`；pnpm 官方冻结锁说明（第 2、3 节链接）。

尚未验证的范围：Windows COM/WPS 实机、真实邮件和通知、DOCX/PDF 输出外观、技能真实启动、完整 app/server/desktop 类型检查与打包。法律资料只核对结构和来源字段，没有把所有实体规则重新作现行法核验。老仓库 Rust 专项及本批独立法条扩充/运行验证任务不属于 B4 的指定对象。

## 10. 集成者与修复者后续动作

1. **优先修 B4-01**：在共享解析 helper 标明日历附件转换，修正说明并升级派生版本；给已有 v2 日历附件读投影提示，继续从保留的 EML 产生新版本。
2. 按 `INTEGRATION-CONTENTB.md` 接入 8 条增量规则及技能/帮助说明，避免既拷入主表又重复加载。
3. **修 B4-02**：同步第 01、19 章、FAQ 及三篇帮助副本的保存状态；保留 P11MJ 其余未接点的边界。另按 `INTEGRATION-DOCS2.md` 接入完整站点导航和中文帮助转接，考虑已安装技能副本的更新策略，不能只改随包资源就声称旧副本更新。
4. 继续 INT3 其余尚未提交 Wire 的包，及 B2-08 的 OA/自建应用数据去向；不要以本报告对已提交接点的结论替代后续包审查。
5. 完整工程类型检查和已授权的运行验证由对应任务按自己的约定完成；本报告不追加测试或发布动作。

**本轮只交付审查报告，未代修 B4-01/B4-02，也未改动并行任务的任何源码或手册。**
