# LW-REVIEW-B2 · 第二批代码审查

- 审查日期：2026-12-06（Europe/Budapest）。
- 仓库与分支：zaenzhang/Lexorder-lw，main。
- 任务依据：[full-REVIEWB2.md][task]；范围为下列第二批 9 个提交及对应 INTEGRATION 文档。
- 固定审查基线：[26dff1d96788849912dd1bc79fd00f64f84d537f][baseline]。除“提交前增量核对”外，下文文件行号均指此基线，链接固定到该 SHA。
- 交付范围：只新增本报告，不修改源代码、依赖、配置、法律数据、集成文档或二进制资产；不建分支、不建 PR。
- 方法：逐文件静态审查、跨包接口与调用链核对、资源结构/摘要核对、官方原文抽查。没有运行测试、PoC、typecheck、构建、应用、Office 自动化、OCR/CER 评测或生成器；不将原交付者的运行声明当作本次执行结果。

## 一、结论与优先级

**P0：0 项。P1：6 项。P2：2 项。** 未确认须列为 P0 的问题；这不等于给出运行或发布通过结论。建议在相关功能交付验收前修复六项 P1，其中两项 MIME 问题可以合并升级处理，但分别影响可用性和证据字节完整性，因此独立列出。

| 编号 | 等级 | 包 | 问题 | 直接后果 |
|---|---|---|---|---|
| B2-01 | P1 应修 | P7BR | DOCX 表格替代文字未清理、未进入脱敏候选 | 正文已经替换的个人信息仍可留在脱敏副本 |
| B2-02 | P1 应修 | P9AN | Webhook 与加签密钥明文写入设置 JSON | 取得该文件即可取得群机器人发送凭据 |
| B2-03 | P1 应修 | P9AM | 先接受解析器归一化的 Date，再验证时区 | 缺少原始时区的邮件被写成确定 UTC 时间 |
| B2-04 | P1 应修 | P9AM | Content-Type 行数不能限制 MIME 部件数 | 小体积、高部件数邮件绕过预期解析预算 |
| B2-05 | P1 应修 | P9AM | 固定 MIME 版本改写部分附件的换行和末尾字节 | 改写后的附件却被保存、摘要为原附件 |
| B2-06 | P1 应修 | P11ARB / P11MJ | 同一 legal-context 的 schema、writer 与接线冲突 | 仲裁详情静默丢弃，或多法域保存失败/准据法被改写 |
| B2-07 | P2 建议 | P3R | Office 辅助进程强杀跳过共享实例设置恢复 | 用户原有 WPS 实例可能保留关闭提示等全局设置 |
| B2-08 | P2 建议 | P7A / P9AM / P9AN | 数据去向缺最终类型适配及一次注册示例 | 集成者仍须补全明确的跨包接线代码 |

每项建议代码均仅写在报告内，未应用到仓库。建议代码以已存在的接口为基础；需要新增 helper 或数据迁移的地方明确说明，没有声称这些建议已通过编译或运行。

## 二、范围与覆盖

九个提交共 **362 个不同变更路径**：296 个文本文件、26 个 DOCX、40 个 PNG。覆盖每个提交的变更文件及完整集成文档，并沿调用链读取既有路径解析、文件锁、JSON 存储、路由认证、模板渲染、文件同步和共享 schema。所有包的变更清单可从下列固定提交链接复核。

| 包 | 提交 | 路径数 | 覆盖重点与结果 |
|---|---|---:|---|
| P3R | [06c65d2][p3r] | 32 | 证据清单/合订本、冻结页码映射、Word/Excel、主张关系双向视图、大事记提取/修订、Office 转换；B2-07 |
| P7A | [563934a][p7a] | 19 | 数据去向采集/脱敏投影、ASR 消息协议、模型选择、safeStorage/旧密钥兼容；B2-08 的接线建议 |
| P7BR | [d663d47][p7br] | 14 | PDF/DOCX 提取、候选定位、映射字典、预览与导出、异常恢复；B2-01 |
| P7BO | [ac06491][p7bo] | 129 | PP-OCRv5/MinerU 参数和协议、模型资源路径、打包说明、40 页样张/清单/truth；未确认新增缺陷 |
| P8 | [5dab70f][p8] | 38 | 风险收费、应收/收款/发票/退款分配、账龄、金额精度、账务 revision/幂等、模板及法源；未确认新增缺陷 |
| P9AM | [83c6a76][p9am] | 33 | MCP/宿主边界、邮箱授权码、IMAP/SMTP、EML/附件、微信材料、证据接入、前端错误处理；B2-03～05、08 |
| P9AN | [15fc1e7][p9an] | 14 | 定时通知/去重/错误、Webhook 与密钥、WPS 检测/打开、目的地投影；B2-02、08 |
| P11ARB | [977b9b0][p11arb] | 62 | 机构/规则、期限适配、审理机关、23 套模板、术语增量、共享类型；B2-06 |
| P11MJ | [4838df9][p11mj] | 21 | 多法域排序、独立准据法、组织默认、引注档案、整文件同步、案件卡；B2-06 |

### 静态资源与导入核对

- 对 151 个变更 TS/TSX/MJS/CJS 文件的字面量相对导入及前端 @/ 路径，与完整仓库树逐项核对，未发现目标文件缺失。这只证明所查路径存在，不代替 TypeScript 编译、package exports 或运行时验证；共享包 exports 等入口按 INTEGRATION 的后续接线约定检查。
- 26 份 DOCX 均与 Git blob 摘要一致，ZIP 可读取，其中 XML/.rels 结构可解析。阅读生成器、字段 JSON 和既有渲染器的段落/表格循环语义；未实际生成或渲染文档，未宣称 Word/WPS 版式通过。
- P7BO 的 40 张 PNG 摘要、尺寸与清单一致；40 份 truth 的 Git blob/SHA-256、根/分 manifest 与 608 个 region 的文字顺序/坐标范围核对一致。每类目视一页，共 10 页（001、008、011、015、019、024、028、032、036、040）。未运行 OCR，也没有产生或验证 CER 成绩。
- 读取法律 JSON/TOML、模板元数据及收费指导数据，检查草稿标记与依据；官方原文抽查结果见第六节。

## 三、P0 必须修

本次范围内未确认 P0。以下 P1 均有静态可追踪的触发条件，不将未执行的运行结果或猜测写成事实。

## 四、P1 应修

### B2-01 · DOCX 表格替代文字绕过脱敏候选并进入输出

**定位：** [apps/server/src/lexorder/redaction/apply-docx.ts:93–98][docx-sanitize]、254–265、360–362；入口为 redaction/service.ts 的 readRedactionDocx 调用。

**证据与触发路径：** 正常 DOCX 可在 word/document.xml 的表格属性中存储下列内容：

~~~xml
<w:tblPr>
  <w:tblCaption w:val="张三" />
  <w:tblDescription w:val="联系电话13812345678" />
</w:tblPr>
~~~

prepare 保留主文档 XML，并调用 sanitizeTree。现有清理列表不含 tblCaption/tblDescription，属性清理也不去掉其 w:val。候选主要取自段落文本；唯一单独纳入的属性文本是编号定义 lvlText 的 w:val。因此，即使正文中的同名/同号码已经全部选中并替换，表格替代文字仍不出现在预览候选中，导出时由同一 XML 树原样重新打包。

**影响：** 脱敏副本仍可通过 Word 的替代文字界面或直接读取 XML 暴露原姓名、电话等信息。用户不能通过当前候选列表补选这些遗漏。Microsoft 对 [TableCaption][ms-caption]、[TableDescription][ms-description] 的定义确认两者以 w:val 保存表格替代文字；这里没有依赖执行过的脱敏样本。

**建议代码：** 在 sanitizeTree 的 word(child) 分支中、现有清理逻辑前，直接剔除这两类附加描述：

~~~ts
if (name === "tblCaption" || name === "tblDescription") {
  remove(child);
  continue;
}
~~~

若产品必须保留替代文字，应将两种属性纳入与 lvlText 同等级的文本候选、offset 校验和替换流程。仅增加说明文字不能消除输出中的原数据。

### B2-02 · 通知 Webhook 与加签密钥明文落盘

**定位：** [apps/server/src/lexorder/notify/store.ts:18–25][notify-store]、52、130–145；[apps/server/src/lexorder/json-store.ts:17–18][json-store]。

**证据与触发路径：** channelSchema 直接保存 webhookUrl 和 signingSecret。用户保存通知设置后，patchNotifySettings 在写锁内合并这些值，然后以 writeJson 写入 notify-settings.json。writeJson 只做 JSON 序列化和私有原子文件写入，没有加密。钉钉 URL 的 access_token、企业微信 key、飞书 Webhook 路径及独立签名密钥均属于发送凭据。

**影响与边界：** 获得设置文件或其备份的人可直接取得这些凭据。GET 已隐藏 URL 路径/密钥，通知错误也经过隐藏；这两项做得正确，但无法消除磁盘明文。文件私有权限不能替代项目已具备的凭据库静态加密。未发现这些设置同步进案件目录，不将其夸大为已发生外泄。

**建议代码：** 复用已有 OAuthVault，最小方案是把整份通知设置作为一个版本化条目加密保存，避免拆分“公开配置/秘密”后产生两个存储事务不一致。保留现有设置锁、revision CAS 和公开响应投影。

~~~ts
import { OAuthVault, oauthVaultPath } from "../../file-storage/oauth/vault.js";

const notifySettingsEntry = "lexorder.notify.settings.v1";
const notifyVault = (config: SettingsConfig) =>
  new OAuthVault(oauthVaultPath(config));

export async function readNotifySettings(
  config: SettingsConfig,
): Promise<NotifySettings> {
  const vault = notifyVault(config);
  await vault.ready();
  return await vault.getEntry(notifySettingsEntry, settingsSchema) ?? {
    version: 1,
    revision: 0,
    channels: {
      feishu: emptyChannel(),
      dingtalk: emptyChannel(),
      wecom: emptyChannel(),
    },
  };
}

// patchNotifySettings：在现有设置锁与 expectedRevision 校验内部，
// 用下面代码替换 writeJson(notifySettingsPath(config), settings)。
const vault = notifyVault(config);
await vault.ready();
await vault.setEntry(notifySettingsEntry, settingsSchema, settings);
~~~

该替换应与旧明文的一次性幂等迁移一同交付：在设置锁内校验旧文件，成功写入并读回加密条目后再移除旧明文；迁移失败时不能返回空设置或删除原文件。迁移与保存使用同一逻辑锁，避免在已持有该锁的 readNotifySettings 中再次获取同锁。通知投递状态可继续使用不含凭据的 JSON。已有可复用实现见 [OAuthVault][vault] 与 [mail/accounts.ts][mail-accounts]；无需增加审批或外发确认。

### B2-03 · 原邮件缺少时区，却被保存为确定 UTC 时间

**定位：** [apps/server/src/lexorder/mail/import.ts:71–72][mail-date]、80–81、99–107；[mail/materials.ts:216–220][mail-materials]。

**证据：** 代码保留了原始 dateText，却只对 PostalMime 返回的 mail.date 调用 ISO datetime 校验。固定依赖 PostalMime 4.0.1 的 [src/postal-mime.ts:617–621][postal-date] 先对原头调用 new Date(value)，再将可解析值转成 toISOString()。时区可能已经由宿主环境补入，之后验证 ISO 中的 Z 无法证明原邮件提供了时区。

**触发与影响：** 原头例如 Date: 2026-12-06T10:00:00，没有时区，但 JS Date 接受这种日期时间格式。解析器按宿主时区解释并返回带 Z 的 ISO，应用将其写入 sentAt、mail.date 和大事记候选，而且不出现原有“时间待核”说明。同一 EML 在不同部署时区可得不同绝对时刻。邮件头本来可以不可信；问题是系统把原文没有的信息变成确定值。原 EML/dateText 仍在，未声称原证据丢失。

**建议代码：** 依据原始 dateText 解析，而非使用已被归一化的 mail.date。下列新增 helper 接受常见 RFC 5322 数值时区或 UT/GMT 子集；所有运算明确使用 UTC 字段和数值偏移，验证真实日期和可选星期。无法支持的合法旧格式、带注释格式或闰秒保守进入待核，不猜测时区：

~~~ts
const mailMonths = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];
const mailWeekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function parseExplicitMailDate(raw: string): string | null {
  if (raw.length > 256 || /[\r\n]/.test(raw)) return null;
  const m = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[ \t]*,[ \t]*)?(\d{1,2})[ \t]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[ \t]+(\d{4})[ \t]+(\d{2}):(\d{2})(?::(\d{2}))?[ \t]+([+-]\d{4}|UT|GMT)$/i.exec(raw.trim());
  if (!m) return null;
  const day = Number(m[2]);
  const month = mailMonths.indexOf((m[3] ?? "").toLowerCase());
  const year = Number(m[4]), hour = Number(m[5]), minute = Number(m[6]);
  const second = Number(m[7] ?? "0"), zone = (m[8] ?? "").toUpperCase();
  if (year < 1900 || month < 0 || day < 1 || day > 31
    || hour > 23 || minute > 59 || second > 59) return null;
  let offsetMinutes = 0;
  if (zone !== "UT" && zone !== "GMT") {
    const zh = Number(zone.slice(1, 3)), zm = Number(zone.slice(3, 5));
    if (zh > 23 || zm > 59) return null;
    offsetMinutes = (zone.startsWith("-") ? -1 : 1) * (zh * 60 + zm);
  }
  const wall = new Date(Date.UTC(year, month, day, hour, minute, second));
  if (wall.getUTCFullYear() !== year || wall.getUTCMonth() !== month
    || wall.getUTCDate() !== day) return null;
  if (m[1] && mailWeekdays[wall.getUTCDay()] !== m[1].toLowerCase()) return null;
  const instant = new Date(wall.getTime() - offsetMinutes * 60_000);
  return instant.getUTCFullYear() >= 0 && instant.getUTCFullYear() <= 9999
    ? instant.toISOString() : null;
}

const dateText = mail.headers.find(header => header.key === "date")?.value ?? "";
const date = parseExplicitMailDate(dateText);
~~~

沿用现有 sentAt=null、原文保留及待核 notes；MCP 若展示解析日期，也应使用同一可靠性判断。RFC 5322 §3.3 中 -0000 仍表示 UTC，但不提供原本地时区信息；它不能用于推断发件地，上述 helper 不把它误称为缺少 UTC 信息。本发现只针对原头完全未提供 zone 却被宿主补入。依据见 [RFC 5322][rfc5322]。

### B2-04 · MIME 部件数量预算可以被无头同级部件绕过

**定位：** [apps/server/src/lexorder/mail/import.ts:51–64][mail-budget]；[packages/lexorder-mail-mcp/src/client.ts:95–122][mail-mcp]；两处 package.json 固定 postal-mime 4.0.1（server:86，MCP:20）。

**证据与触发路径：** 当前以原信中 Content-Type: 的行数判断是否超过 1000 个 MIME 部件。合法 multipart 的子部件可不带 Content-Type，甚至使用空头；只有顶层一个 Content-Type，仍可拥有大量同级 children。固定版本的 [postal-mime.ts:221–234][postal-boundary] 遇 boundary 创建节点，[mime-node.ts:91–100、594–613][postal-node] 将其保留在 parent.childNodes；只限制深度，没有同级部件总量预算。空头也不会消耗应用预期的头数。附件数量检查在整个 parse 完成后执行。

**影响与边界：** 外部邮件在现有 24 MiB 上限内仍能编码大量短部件，使解析器创建并保留大量对象，放大内存与处理量，影响宿主进程响应。**24 MiB 原信/下载上限、32 层深度和头大小限制确实存在**，本报告不写成无限下载。未运行 PoC，不声称实测内存数字或已复现崩溃。

**建议代码：** 两处依赖一起升级到包含实际部件计数与附件保真修复的受维护版本；官方 [changelog][postal-changelog] 的 4.0.5 已包含这些修复。下列版本号仅表示本条已核对的修复下限，最终选择与锁文件须一并更新，不能只在旧 4.0.1 上添加不存在的选项。

~~~json
"postal-mime": "4.0.5"
~~~

~~~ts
mail = await PostalMime.parse(raw, {
  attachmentEncoding: "arraybuffer",
  maxPartCount: 1000,
  maxNestingDepth: 32,
  maxHeadersSize: 256 * 1024, // MCP 保留其现有 512 KiB 预算即可
  forceRfc822Attachments: true,
  maxRfc822NestingDepth: 0,
});
~~~

保留原始体积、正文长度和附件数上限。Content-Type regex 可以移除，不能再视为安全边界。[v4.0.5 types.ts][postal-options] 已核对存在 maxPartCount。资源解析预算属于输入处理边界，不是业务外发审批或白名单。

### B2-05 · 部分附件字节被 MIME 解析器改写，却以“原附件”保存并计算摘要

**定位：** [apps/server/src/lexorder/mail/import.ts:58–59、80、84–95][mail-budget]；[packages/lexorder-mail-mcp/src/client.ts:120–126][mail-mcp]。同样使用固定 PostalMime 4.0.1。

**第三方确切证据：** [mime-node.ts:137–144][postal-pass-select] 对非 base64/quoted-printable 的传输编码使用 PassThroughDecoder；[postal-mime.ts:253–274][postal-readline] 读取每行时剥除原 CR/LF；[pass-through-decoder.ts:10–12][postal-pass] 每次又无条件追加 LF。因此 7bit、8bit 或 binary 附件中的原 CRLF 和部分末尾换行会改变。这是固定版本的确定 decode 路径，未执行附件样本。

**触发与影响：** 邮件包含上述传输编码、payload 有 CRLF 或敏感末尾字节的附件时，应用将改写后的 content 交给 importOriginal，并宣称“按 MIME 解码后的原始字节保存”。保存的 SHA-256 证明的是改变后的副本；原文件的精确摘要、签名或格式可能不再匹配。**完整 EML 仍被保存，常见 base64 附件不受本条 pass-through 路径影响**，不将问题描述成原信丢失或完全不可恢复。

**建议代码：** 与 B2-04 共用依赖升级，使用包含 4.0.4/4.0.5 字节保真修复的版本。保留 arraybuffer 结果到文件的二进制通路，不做文本或换行转换：

~~~ts
// 前提：已更换有缺陷的 parser，而不是仅修改下面的取值方式。
const bytes = typeof attachment.content === "string"
  ? Buffer.from(
      attachment.content,
      attachment.encoding === "base64" ? "base64" : "utf8",
    )
  : attachment.content instanceof Uint8Array
    ? attachment.content
    : new Uint8Array(attachment.content);
const saved = importOriginal(folder, index + 1, {
  name: attachmentName,
  bytes,
  mediaType: media?.mediaType ?? attachment.mimeType,
  role: "attachment",
});
~~~

该代码说明必须保持的字节通路；真正修复在依赖。历史数据还需有版本记录的重新提取： [mail/materials.ts:156–164][mail-materials] 用 sourceHash 派生 importId，重复导入相同 EML 会直接返回旧快照。因此“升级后再导入同文件”不足以修复已有副本。应在共享导入 schema 中加入解析版本/派生版本，提供从保存的原始 EML 创建新派生版本的处理，不覆盖律师已编辑的旧材料，并保留新旧对应关系。官方修复说明见 [changelog][postal-changelog]。

### B2-06 · 仲裁和多法域的 legal-context 输入、存储与接线不能同时成立

**定位：**

- [apps/server/src/lexorder/legal-context-store.ts:17–29、43–51][legal-store]：字段选择、相等判断与历史均不含 forumDetails。
- [apps/server/src/lexorder/arbitration/forum.ts:8–9、21–28][arbitration-forum]：内部 strict 旧 schema；按 forum 改写 governingLaw。
- [INTEGRATION-P11ARB.md:91–104][integration-arb] 与 [INTEGRATION-P11MJ.md:37–55][integration-mj]：要求用不同 schema/writer 整段替换同一 PUT legal-context。
- [共享 LegalContextUpdateSchema][multi-schema] 已由包含 forumDetails 的 InputSchema 扩展而来，故“路由接受了字段”并不保证 writer 保存。

**三条可追踪的正常输入路径：**

1. 按 MJ 文档接线，仲裁编辑器只修改机构/规则。请求通过 UpdateSchema，但 MJ writer 的 fields 不含 forumDetails；其余四个字段相同则直接返回旧记录。响应成功、编辑器关闭，机构/规则没有保存，历史也没更新。即使同时改 forum，旧详情也可能被展开保留。
2. 按 ARB 文档接线，MJ 编辑器提交 governingLaw、comparative、asOf、expectedContext。旧 strict schema 拒绝正常字段；即便只换路由 schema，writeLegalForum 内部仍再次按旧 schema 解析。
3. ARB writer 在更换 forum 时会过滤旧 forum 并插入新 forum 到 governingLaw。例如已明确选择 ["GB-EW"]，把 forum 从 cn-mainland 改成 cn-hk 后，准据法变为 ["cn-hk", "GB-EW"]，改变下游档案选择和排序。法院地与独立选择的准据法不应这样联动。

这不是把尚待 LW-INT2 注册的入口视为缺陷，而是两个已交付 writer 和接线契约的实际语义冲突。ARB 替换块还会覆盖 MJ 替换块的同步通知。

**建议代码：** 合为唯一 writer，统一使用 LegalContextUpdateSchema。在同一规范化文件锁内重读 current、检查 expectedContext、计算完整字段和详情历史，再一次落盘。保留已有导入，将 legal-context-store.ts 对应辅助函数与 writer 调整为：

~~~ts
type ContextFields = Pick<
  LegalContext,
  "forum" | "forumDetails" | "governingLaw" | "comparative" | "asOf"
>;

function sameFields(left: ContextFields, right: ContextFields): boolean {
  return left.forum === right.forum && left.asOf === right.asOf
    && JSON.stringify(left.forumDetails ?? null)
      === JSON.stringify(right.forumDetails ?? null)
    && JSON.stringify(left.governingLaw) === JSON.stringify(right.governingLaw)
    && JSON.stringify(left.comparative) === JSON.stringify(right.comparative);
}

function changedContext(
  current: LegalContext,
  fields: ContextFields,
): LegalContext {
  const previous = current.history.at(-1)?.at;
  const at = new Date(Math.max(
    Date.now(), previous ? Date.parse(previous) + 1 : 0,
  )).toISOString();
  return LegalContextSchema.parse({
    ...current,
    ...fields,
    history: [...current.history, {
      at,
      from: current.forum,
      to: fields.forum,
      fromForumDetails: current.forumDetails ?? null,
      toForumDetails: fields.forumDetails ?? null,
    }],
  });
}

export async function writeLegalContext(
  root: string,
  value: LegalJurisdiction | null | LegalContextUpdate,
): Promise<LegalContext> {
  const input = LegalContextUpdateSchema.parse(
    typeof value === "string" || value === null ? { forum: value } : value,
  );
  const path = await projectLexorderPath(root, "legal-context.json");
  return withFileWriteLock(path, async () => {
    const saved = await readJson(path);
    const current = saved === undefined
      ? emptyContext() : LegalContextSchema.parse(saved);
    if (input.expectedContext
      && JSON.stringify(input.expectedContext) !== JSON.stringify(current)) {
      throw new ApiError(409, "lexorder_legal_context_changed",
        "案件法域已更新。请重新加载后保存，当前编辑内容仍保留。");
    }
    const selected = input.forumDetails === undefined
      ? input.forum === current.forum ? current.forumDetails ?? null : null
      : input.forumDetails;
    const forumDetails: LegalContext["forumDetails"] =
      selected?.kind === "court" ? { kind: "court" } : selected;
    const fields: ContextFields = {
      forum: input.forum,
      forumDetails,
      governingLaw: input.governingLaw
        ?? (saved === undefined && input.forum
          ? [input.forum] : current.governingLaw),
      comparative: input.comparative ?? current.comparative,
      asOf: input.asOf === undefined ? current.asOf : input.asOf,
    };
    if (saved !== undefined && sameFields(current, fields)) return current;
    const next = changedContext(current, fields);
    await writeJson(path, next);
    return next;
  });
}
~~~

initializeLegalContext 保持现有同锁内“已有记录立即返回”的语义。若需保留仲裁 writer 名称，改为单纯委托，不再解析旧 schema，也不重复获取同一锁：

~~~ts
import type { LegalContext } from "../schema.js";
import type { LegalContextUpdate } from "../multi-jurisdiction-schema.js";
import { writeLegalContext } from "../legal-context-store.js";

export function writeLegalForum(
  root: string,
  value: LegalContextUpdate,
): Promise<LegalContext> {
  return writeLegalContext(root, value);
}
~~~

两份 INTEGRATION 指向同一 PUT，并配齐 UpdateSchema、writer 与同步函数的导入：

~~~ts
workspaceRoute("PUT", "legal-context", async (ctx, workspace) => {
  const change = await input(ctx, LegalContextUpdateSchema);
  const context = await writeLegalContext(workspace.path, change);
  announceSyncChange(config, "projects");
  scheduleProjectSync(config, 500);
  return legalContextView(config, workspace, context, false);
});
~~~

仲裁 picker 应捕获打开时 baseline 并提交 expectedContext，与 MJ 编辑器一致；不能用保存前刚刷新的后台值冒充编辑基线，也不能由后台 history key 变化重挂载并抹去草稿。409 保留用户输入。助手 legalForumOperation.update 同步使用统一 schema；两份动态法域提醒也应合并保留机构/规则与多法域信息。这是对已有并发机制的复用，无需新确认流程。

## 五、P2 建议

### B2-07 · 转换超时强杀会跳过用户原有 Office 实例的全局设置恢复

**定位：** [apps/desktop/electron/lexorder-office-convert.mjs:60–78、100–117、193–195][office]；输出超限亦在 202–204 直接终止子进程。

**证据与触发条件：** 源码明确考虑 KWPS.Application 返回用户正在运行的实例，并设 ownedInstance=false。但仍修改该实例的 AutomationSecurity、DisplayAlerts 和链接/打印字段更新选项；只有隐藏窗口和 Quit 受所有权限制。恢复设置、关闭临时文档都在 PowerShell finally 内。若 Open/ExportAsFixedFormat 被损坏文档、提示或长转换阻塞超过 120 秒，JS 直接 child.kill()；Windows 强制终止不能执行该 finally，用户原 WPS 继续运行。

**影响与边界：** 后续操作可能仍处于 DisplayAlerts=0 等状态，临时打开文档也可能没有 Close。该结论来自控制流，未启动 Windows COM 或模拟超时。P3R 的转换队列只能串行化本应用请求，不能恢复被强杀辅助进程留下的共享实例状态。

**建议代码：** 只在确认为本次创建的独立实例上改配置/打开快照。在 ownedInstance 判定后、读取 Options 前增加：

~~~powershell
if (!$ownedInstance) {
  # 执行 finally 仅释放刚获取的引用，不改变也不退出用户实例。
  continue
}
~~~

无法确认所有权时尝试下一引擎，或沿用已有手动导出说明。更完整方案可用独立进程及监督器，只清理本任务拥有的 PID；不要全局终止用户 Office。此项是失败隔离，不是新增审批门槛。

### B2-08 · 补齐邮箱/推送数据去向的最终适配及注册示例

**定位：** [INTEGRATION-P9AM.md:345–398][integration-mail]、[INTEGRATION-P9AN.md:140–179][integration-notify]；[destinations.ts:35–49、77–80、234–237][destinations]。

**证据与准确边界：** 两份文档明确声明其对象仍需映射，并不声称当前对象就是 DestinationTarget；P7A 文档也已给出注册契约。因此，本项**不认定现有 collector 本身不能编译，也不认定未完成 LW-INT2 的 main 已发生功能失败**。建议的理由是共同约定要求完整插入代码，而当前仍缺与已落地 P7A 对齐的最终适配、调用位置和生命周期代码。

现有 P7A 使用 mail-server/push 通道、字符串 endpoint、DestinationState；邮箱文档投影是 mail-imap/mail-smtp 加对象 endpoint，推送投影是 category/domains/configured/enabled。集成者必须补这一层映射。

**建议代码：** 可在新的目的地适配模块中给出以下完整函数；在服务/路由初始化时注册一次，停止时调用返回的 disposer，不能放进每次 GET。以下为 imports 相对 server/src/lexorder 的示例：

~~~ts
import type { ServerConfig } from "../types.js";
import { registerDestinationSource } from "./destinations.js";
import type { DestinationTarget } from "./destinations.js";
import { createMailAccounts } from "./mail/accounts.js";
import { getNotifySettings } from "./notify/store.js";

export function registerCorrespondenceDestinations(
  config: Pick<ServerConfig, "configPath">,
): () => void {
  const removeMail = registerDestinationSource({
    id: "lexorder-mail",
    channel: "mail-server",
    read: async (): Promise<DestinationTarget[]> =>
      (await createMailAccounts(config).list()).flatMap(account =>
        (["imap", "smtp"] as const).map(protocol => {
          const target = account[protocol];
          const host = target.host.includes(":")
            && !target.host.startsWith("[")
            ? "[" + target.host + "]" : target.host;
          const scheme = protocol + (target.security === "tls" ? "s" : "");
          return {
            id: "mail-" + protocol + ":" + account.id,
            label: account.label + " · "
              + (protocol === "imap" ? "收信与草稿" : "发信"),
            endpoint: scheme + "://" + host + ":" + target.port,
            state: "configured" as const,
            note: "以实际邮箱配置为准；服务器接受不等于最终送达。",
          };
        })),
  });

  try {
    const names = {
      feishu: "飞书群机器人",
      dingtalk: "钉钉群机器人",
      wecom: "企业微信群机器人",
    };
    const removeNotify = registerDestinationSource({
      id: "lexorder-notify",
      channel: "push",
      read: async (): Promise<DestinationTarget[]> =>
        (await getNotifySettings(config)).channels.map(channel => ({
          id: "lexorder-notify-" + channel.platform,
          label: names[channel.platform],
          endpoint: channel.webhookHost
            ? "https://" + channel.webhookHost : null,
          state: !channel.webhookConfigured ? "not-configured"
            : channel.enabled ? "configured" : "disabled",
          dataTypes: channel.includeMatterName
            ? ["已选类别的日期与数量", "案件名称", "事项标题", "案件动态摘要"]
            : ["已选类别的日期", "类别", "数量"],
          note: "仅展示已配置去向，不探测、不发信；地域不能从域名推断。",
        })),
    });
    return () => { removeNotify(); removeMail(); };
  } catch (error) {
    removeMail();
    throw error;
  }
}
~~~

注册表为模块级状态，初始化位置须符合当前单服务生命周期；若支持同进程多服务实例，应把配置读取放入相应 DestinationContext 或实例注册表，不能用静默覆盖重复 ID 掩盖不同 config。投影只取现有公开摘要，不读取或返回 token、key、签名密钥，不发起网络探测。

## 六、法律数据与官方原文抽查

### 草稿标记与资料范围

- arbitration-institutions.json 的机构/制度目录及其来源保留 draft；目录共 15 项，其中 14 个机构及 1 项劳动制度说明。
- cn-rules.json 共 48 条规则，本批新增 27 条；根/规则状态均为 draft，原 21 条保留。
- P11ARB 的 23 套新增模板与 P8 的 2 套业务模板 JSON 均为 draft；另有 1 份中文发票 DOCX，总计 26 份 DOCX。
- 术语总 114 条，本批新增 67 条；原 47 条追加 review 未覆盖旧出处。术语与新增核对记录保留 draft，译词有语境限制。
- citation-profiles.json 的档案/来源、redaction/legal-basis.json 和 P8 收费指导记录均保留 draft。引注格式命中不冒充判例/法条已经核实，香港占位有显式说明。

上述范围见 [资源目录][resources]、[收费指导][billing-guidance] 与对应提交。检查了已存在的 status 字段与任务新增数据的草稿标记，没有把“有官方链接”解释为每条已审定有效。

### 官方原文抽查记录

| 数据/事项 | 实际核对来源 | 结果与限定 |
|---|---|---|
| 风险代理收费上限、计费基础及禁止类型 | [司法部司发通〔2021〕87号原发布页][moj-fee]；[政府网站全文转载][fee-full] | 抽查第4、6、16项：18%/15%/12%/9%/6%分段及实际实现债权/减免债务基础与 P8 一致；冲突时不能继续沿用旧30%口径。原发布页检索可达，全文使用政府转载核对。 |
| 2025修订仲裁法的补正/撤销期限及生效日 | [辽宁省司法厅全文][arbitration-law] | 第69条补正30日、第71条撤销事由、第72条撤销申请三个月及第96条2026-03-01施行，与相关新数据/模板依据一致。未把旧法六个月混入本批规则。 |
| 仲裁裁决执行司法审查 | [最高人民法院法释〔2018〕5号][court-enforcement] | 抽查第8条被执行人15日及特殊重新起算条件、第9条案外人30日、第17条调解书/和解裁决适用边界；数据保留角色、触发条件和限制。 |
| 北仲2026国内仲裁规则 | [机构官方规则PDF][bac-rules] | 核对2026-01-01施行、第7条期限起算/届满、第17条普通答辩15日、第75条简易答辩10日；适配器体现首日遇非工作日的规则，不能统一套用普通法定期间。 |
| 贸仲2024规则 | [贸仲官方发布页][cietac-rules] | 官方检索正文确认第15条普通程序答辩45日及2024版；页面完整直读受限，本项仅对实际取得的官方摘录作抽查，不声称复核全文每条。 |
| 脱敏依据 | [国家网信办个人信息保护法全文][pipl]；[最高法法释〔2016〕19号][judgment-redaction] | 抽查个保法第4、28、73条，裁判文书公开规定第8–11条，与摘要/条号一致。法院公开裁判文书的规则被限定为代称参考，没有扩张为所有律师材料的一般强制规则。 |

本次官方抽查没有确认新的条号/费率错误，因此未另造法律数据缺陷。省级收费来源中存在不可完整获取的页面/PDF，原 P8-SOURCES.md 已注明；未据此宣称逐省验证完成。机构规则、术语译法、所有模板适用条件也未被“全量官方审定”。draft 标记不能替代实际案件中的适用时间、规则版本和程序事实核对。

## 七、跨包接口、集成文档与安全审查记录

| 主题 | 已核对内容 | 结论/后续边界 |
|---|---|---|
| deadlines / arbitration | 仲裁起算适配、送达地日历、unknown 名义候选、规则角色/触发条件 | 未确认新增期限算法错误；特定机构规则不被统一当作同一默认期间 |
| matter / procedureType | 共享 schema、store spread 合并、案件卡只读投影 | 新 procedureType 可被现有 store 保存；未误报字段被丢弃 |
| legal-context-store | schema、两个 writer、历史、CAS、路由/工具/动态提醒 | B2-06；两份替换块必须合并 |
| evidence / chronology | 清单锁、冻结页码、主张关系双锁顺序、源摘要、提取后再 CAS | 未确认新增重复落盘/覆盖缺陷；P9AM 的 Markdown 整理稿可经 P3R 现有材料选择器进入大事记 |
| ledger / billing | BigInt 分位运算、累计收费差额、旧约定快照、收款与发票双轴、退款家族批量重新分配、revision/幂等 | 未确认新增算术或锁内写入缺陷；两轴独立不等于同一笔钱被重复核销 |
| metadata sync | 文件锁、整文件冲突副本、软链接拒绝、资料根和元数据根分离、初始化只写一次 | 未确认新增丢失路径；不把整文件冲突保留误报为合并失败 |
| destinations / secrets | 主机名投影、地区未知说明、邮箱 OAuthVault、桌面密钥兼容 | B2-02、08；未发现输出 webhook 完整秘密的公开投影 |
| 本机程序调用 | 固定 PowerShell 程序/EncodedCommand、stdin JSON、spawn 参数数组及 shell:false | 未找到路径文本进入 shell 的可达命令注入链；B2-07 为共享进程恢复问题 |
| 写入路径 | WorkspaceRoots、resolveWorkspaceFile、链接越界、文件名规范化、wx/暂存原子发布 | 审查所查调用链未确认可达路径穿越；没有据此声称所有运行环境绝对安全 |
| webhook / OA / 邮箱端点 | 授权配置入口、HTTPS/身份字段校验、无重定向、超时/响应预算、材料 HTML 不加载远程内容 | 未确认从普通材料文本触发任意抓取的 SSRF 链；自定义端点是既定功能，不建议新增域名白名单 |
| PDF 脱敏 | 光栅渲染后重建全新 PDF、文字/OCR框覆盖、批注关闭 | 原文字层、批注、表单、附件、元数据未复制，不是仅覆盖可移除黑框；实际输出/版式未运行验证 |
| DOCX 脱敏 | XML 清理、段落/编号文字候选、输出和映射事务 | B2-01；未把 PDF 的正确重建结论延伸为 DOCX 无残留 |
| 日志/外发错误 | 邮箱协议 logger、通知错误、MCP宿主能力与案件边界 | 所查新增调用未确认直接记录授权码/签名密钥；B2-02 是磁盘设置而非日志问题 |
| OCR / ASR | 固定接口/版本、消息字段、模型设置和禁用LLM路径、资源打包清单 | 静态契约吻合；未执行云API/下载模型/识别音频或图片，不作精度或平台可用性保证 |

九份 INTEGRATION 均已检查其 imports、共享类型导出、构建/资源挂接、路由/工具、前端入口、帮助登记、长任务 timeout 等说明。发现以 B2-06 的真实语义冲突及 B2-08 的文档完善建议列出；其余入口由 LW-INT2 按各步骤接入，不因固定基线尚未接入而逐项报错。

### 排除的疑似点及项目规则

1. **邮件到大事记没有单独桥接，不作为缺陷。** P9AM 将整理稿永久保存为案件 Markdown；P3R chronology-file-picker.tsx:26–28 接受 .md/.markdown，extract 接口接受 revision/paths，既有 store 能生成并保存草稿事件。任务要求“可进”，不要求自动登记或直接消费 chronologyCandidates；不能从未调用某个候选字段推导功能不可用。
2. **脱敏映射路径一致。** P7A 展示的 .legalwork/lexorder/redaction-map.json 与 P7BR projectLexorderPath 的实际结果相同。
3. **OCR 权重并非每页全量重读。** highAccuracyModelReady 调用沿用 assetReady 的文件元数据缓存，未将检查调用次数误报为每页重读大权重。
4. **未发现新增审批/确认外发/白名单门槛。** 常规编辑窗口、输入合法性、文件预算、宿主认证和 revision 冲突不归入额外业务批准；报告建议也未增加此类门槛。
5. **未找到本批运行测试的可确认仓库证据。** 文档有原作者 typecheck/未运行测试声明，本次没有执行任何测试；仅凭源码、提交和交付说明无法证明其他会话历史上绝对没有运行某条命令。
6. **公开 API 与配置正确点不抵消已确认问题。** 通知响应隐藏凭据、EML 保存完整、PDF 像素重建、账务文件锁均已逐项承认；问题描述仅限于各自成立的路径。
7. **运行边界保留。** Windows Word/WPS 版本兼容、实际转换布局、打包后启动、模型识别质量、完整 TypeScript 编译和真实网络服务行为没有由本次审查证明通过。

## 八、提交前增量核对与交付

提交前复核 main 为 [9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8][integration-head]。自固定基线新增 5 个提交，涉及 176 个变更路径：P3R 接线 d7a2442、P7A 接线 3a93345、P7BR 接线 f4e0f39、另批 P10S 样例交付 3cea28e、P7BO 接线 9b9f02b。已核对与本报告结论相关的补丁：Office 修改仅在后部输入类型收窄/结果分支，未改 B2-07 的 COM 设置、finally 或 kill 行；server package.json 仅补构建步骤，未更换 postal-mime；六项 P1 的直接证据实现均未改变，B2-08 所指文档及注册契约也未改变。已经新增的入口不被报告成待接线缺陷。该增量核对限于结论是否仍成立，不扩张为另批 P10S 或所有 LW-INT2 代码的重新验收。

发布使用 GitHub 插件在最新 main 上创建本文件，保留其他会话提交；任务允许在本地 Git 认证不可用时使用此方式。不创建分支、不创建 PR、不修改上述源文件。报告内的修正代码和迁移建议由后续修复任务实施。

## 引用索引

以下源码链接均固定到审查基线；原始提交链接用于核对完整变更清单。法律/标准与上游库链接分别用于已说明的有限抽查。

[task]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/docs/lexorder/dispatch/batch3/full-REVIEWB2.md
[baseline]: https://github.com/zaenzhang/Lexorder-lw/commit/26dff1d96788849912dd1bc79fd00f64f84d537f
[p3r]: https://github.com/zaenzhang/Lexorder-lw/commit/06c65d2fd84b80b32db5af7421be18b7fca033d8
[p7a]: https://github.com/zaenzhang/Lexorder-lw/commit/563934a8aab6e1bd87d5dbd496ef2d688670f318
[p7br]: https://github.com/zaenzhang/Lexorder-lw/commit/d663d47d2744da5ee9d5236fe955a88bbbe35854
[p7bo]: https://github.com/zaenzhang/Lexorder-lw/commit/ac06491b41f20d0179861e60fd32ef69210991ed
[p8]: https://github.com/zaenzhang/Lexorder-lw/commit/5dab70fab283d97dd950d6c8a7f1f36afb33a14d
[p9am]: https://github.com/zaenzhang/Lexorder-lw/commit/83c6a76ba3f836f7879949709947b688631aa69d
[p9an]: https://github.com/zaenzhang/Lexorder-lw/commit/15fc1e798ed6ed5cc18595a0974c028d961753b6
[p11arb]: https://github.com/zaenzhang/Lexorder-lw/commit/977b9b075c8f0b07e916df80ce29629c14374c5b
[p11mj]: https://github.com/zaenzhang/Lexorder-lw/commit/4838df9717ed26f59a8ae1463c536a93dcd7f08f
[docx-sanitize]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/redaction/apply-docx.ts#L93-L98
[ms-caption]: https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.tablecaption?view=openxml-3.0.1
[ms-description]: https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.tabledescription?view=openxml-3.0.1
[notify-store]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/notify/store.ts#L18-L25
[json-store]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/json-store.ts#L17-L18
[vault]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/file-storage/oauth/vault.ts#L100-L127
[mail-accounts]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/mail/accounts.ts#L13-L39
[mail-date]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/mail/import.ts#L71-L107
[mail-materials]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/mail/materials.ts#L150-L220
[mail-budget]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/mail/import.ts#L51-L95
[mail-mcp]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/packages/lexorder-mail-mcp/src/client.ts#L95-L126
[postal-date]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/postal-mime.ts#L617-L621
[postal-boundary]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/postal-mime.ts#L221-L234
[postal-node]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/mime-node.ts#L91-L100
[postal-options]: https://github.com/postalsys/postal-mime/blob/v4.0.5/src/types.ts#L126-L130
[postal-pass-select]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/mime-node.ts#L137-L144
[postal-readline]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/postal-mime.ts#L253-L274
[postal-pass]: https://github.com/postalsys/postal-mime/blob/v4.0.1/src/pass-through-decoder.ts#L10-L12
[postal-changelog]: https://github.com/postalsys/postal-mime/blob/master/CHANGELOG.md
[rfc5322]: https://www.rfc-editor.org/rfc/rfc5322#section-3.3
[legal-store]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/legal-context-store.ts#L17-L51
[arbitration-forum]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/arbitration/forum.ts#L8-L28
[multi-schema]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/packages/types/src/lexorder-multi-jurisdiction.ts#L51-L58
[integration-arb]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/docs/lexorder/integration/INTEGRATION-P11ARB.md#L91-L104
[integration-mj]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/docs/lexorder/integration/INTEGRATION-P11MJ.md#L37-L55
[office]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/desktop/electron/lexorder-office-convert.mjs#L60-L117
[integration-mail]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/docs/lexorder/integration/INTEGRATION-P9AM.md#L345-L398
[integration-notify]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/docs/lexorder/integration/INTEGRATION-P9AN.md#L140-L179
[destinations]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/destinations.ts#L35-L80
[resources]: https://github.com/zaenzhang/Lexorder-lw/tree/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/resources/lexorder
[billing-guidance]: https://github.com/zaenzhang/Lexorder-lw/blob/26dff1d96788849912dd1bc79fd00f64f84d537f/apps/server/src/lexorder/billing/guidance.ts
[moj-fee]: https://www.moj.gov.cn/pub/sfbgw/zwxxgk/fdzdgknr/fdzdgknrtzwj/202203/t20220324_451428.html
[fee-full]: https://www.huining.gov.cn/xxgk/bmxxgk/sfj/fdzdgknr/ggflfw/art/2023/art_5cf50fe642b742a0a9c44dc2cca25826.html
[arbitration-law]: https://sft.ln.gov.cn/sft/ywgz/ggflfw/2025092616072059457/index.shtml
[court-enforcement]: https://www.court.gov.cn/zixun/xiangqing/81932.html
[bac-rules]: https://qrcode.bjac.org.cn/static/file/arbitration_rules_cn.pdf
[cietac-rules]: https://www.cietac.org/articles/25022
[pipl]: https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm
[judgment-redaction]: https://www.court.gov.cn/zixun/xiangqing/25321.html
[integration-head]: https://github.com/zaenzhang/Lexorder-lw/commit/9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8

## 九、修复记录 · LW-FIX-B2（2026-12-06）

执行范围：B2-01、B2-02、B2-03、B2-04、B2-05、B2-07。代码及集成说明已提交 `main`：[f7bbe9e36493bf799e054a13853dcf8583c7d357](https://github.com/zaenzhang/Lexorder-lw/commit/f7bbe9e36493bf799e054a13853dcf8583c7d357)。原审查发现与证据保持不变；以下是修复后的状态，不把原审查报告改写成运行通过报告。

### 逐条修复

| 编号 | 代码提交 | 修复内容与状态 |
| --- | --- | --- |
| B2-01 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复。表格标题/描述纳入属性候选并原位替换；页眉页脚沿用原段落流程；图片 alt、批注正文/作者、文档字符串属性进入候选，输出为安全可编辑的附加文字。清除原图片及附加 XML 载体，避免保留恢复通路。应用前核对冻结预览的片段，旧范围不能直接导出新增文字。 |
| B2-02 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复。Webhook 与加签密钥随整份配置保存到既有 AES-GCM OAuthVault；旧明文在原设置锁内校验、写入、读回比对后删除。中断可重入，失败或双副本冲突时保留数据并报无凭据错误。手动/每日发送改用已持锁 helper，避免重复获取同一锁；保留 revision CAS 和公开脱敏投影。 |
| B2-03 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复。搜索、读取、MCP 和案件导入统一读取原始 Date 头；缺少明确时区保留原文与“时区未知”，不写确定 UTC。收信时间单独显示。旧记录读投影重新判断原文日期，不能确定的 sentAt/大事记候选时间置空，历史文件不改写。 |
| B2-04 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复代码。两侧解析统一调用 MCP 私有包固定 PostalMime 4.0.5，使用真实 `maxPartCount=1000`，覆盖无头同级节点，移除 Content-Type 行数伪预算。原体积、头大小、深度及附件/正文上限保留。工作区锁和安装版 runtime bundle 随原 P9AM 接入由 LW-INT3 完成，详见下文。 |
| B2-05 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复代码。附件二进制缓冲区直接保存和计算摘要；异常字符串内容明确标“已转换”。新增解析版本、逐附件来源说明和版本化 ID；可从案件保存的完整 EML 核对摘要后重新提取，不覆盖旧材料、人工修改或已登记证据。旧附件读投影标“旧版·保真未核”，不把旧副本保证为原字节。依赖/打包与 B2-04 同一接点。 |
| B2-07 | `f7bbe9e36493bf799e054a13853dcf8583c7d357` | 已修复。在读取 Options、修改任何全局设置或打开文档之前，跳过共享/无法确认独立的 Office 实例。该路径只释放引用，不关闭用户实例；自动模式尝试其他引擎，否则显示具体手工导出提示。120 秒超时及输出超限强杀不再依赖 finally 恢复既有实例的设置。 |

B2-06 和 B2-08 依任务单继续由 LW-INT3 处理；本包不抢占它们的共享文件。

### 文件清单

| 文件 | 变更 |
| --- | --- |
| `apps/server/src/lexorder/redaction/apply-docx.ts` | 扩展属性/附加文字候选、替换与安全输出，核对冻结预览。 |
| `apps/server/src/lexorder/redaction/service.ts` | 传入冻结片段并更新 DOCX 输出提示。 |
| `apps/server/src/lexorder/notify/store.ts` | 配置整体入保管库，加入校验后迁移与异常保护。 |
| `apps/server/src/lexorder/notify/index.ts` | 修正已持锁的发送路径，防止配置锁重入。 |
| `apps/desktop/electron/lexorder-office-convert.mjs` | 共享实例在任何设置写入或打开前退出，复用现有失败类型提示。 |
| `packages/lexorder-mail-mcp/src/mail-date.ts` | 新增原文日期提取、明确时区解析及中文状态说明。 |
| `packages/lexorder-mail-mcp/src/parse-source.ts` | 新增统一 MIME 预算、附件字节处理和解析版本常量。 |
| `packages/lexorder-mail-mcp/package.json` | 私有包固定 PostalMime 4.0.5。 |
| `packages/lexorder-mail-mcp/src/client.ts` | IMAP 搜索/读取和附件导出统一使用新解析路径。 |
| `packages/lexorder-mail-mcp/src/runtime.ts` | 从已有运行时边界导出日期与 MIME helper。 |
| `packages/lexorder-mail-mcp/src/schemas.ts` | 新增原文时间/状态、附件摘要/状态及历史列表契约。 |
| `packages/lexorder-mail-mcp/README.md` | 记录原字节、日期、历史重新提取及接入要求。 |
| `apps/server/src/lexorder/mail/import.ts` | 保存解析说明并支持校验原 EML 后重新提取；旧长文件名沿用已有安全限长函数。 |
| `apps/server/src/lexorder/mail/materials.ts` | 版本化 ID、旧材料读投影、历史关联与分页列表。 |
| `apps/server/src/lexorder/mail/routes.ts` | 在模块自己的原注册函数中增加列表和重新提取端点。 |
| `apps/app/src/lexorder/mail/client.ts` | 新请求及其 strict schema 校验。 |
| `apps/app/src/lexorder/mail/mail-import-dialog.tsx` | 原文日期/附件状态和无需邮箱账号的重新提取界面，保留并行接入的翻译入口。 |
| `docs/lexorder/integration/INTEGRATION-FIXB2.md` | 完整依赖/打包接点、版本约定、手册替换片段及来源。 |
| `docs/lexorder/review/CODE-REVIEW-B2.md` | 在原报告末尾追加本修复记录、检查结果和代码提交链接。 |

### 类型检查与复核证据

全部检查只做类型检查；没有运行单个测试、测试套件、构建、应用、Office 自动化或真实邮件/通知发送。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 邮件 MCP | `node_modules/.bin/tsc -p packages/lexorder-mail-mcp/tsconfig.json --noEmit` | 退出 0。 |
| 服务端本包及真实导入图 | `./node_modules/.bin/tsc -p server.focused.json --pretty false`（临时检查环境） | 退出 0，0 条诊断；包含 redaction 两个改动文件、notify 两个改动文件、mail import/materials/routes。 |
| 前端本包及真实导入图 | `./node_modules/.bin/tsc -p app.focused.json --pretty false`（临时检查环境） | 退出 0，0 条诊断；覆盖邮件 dialog/client，以及脱敏预览兼容性入口。 |
| Office JavaScript/JSDoc | `node_modules/.bin/tsc --noEmit --allowJs --checkJs --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --types node apps/desktop/electron/lexorder-office-convert.mjs` | 退出 0。 |
| 合入并行邮件翻译后的前端复查 | 同一 `app.focused.json`；同步读取 `main@1705d382e138f2674a28052e8ba38d90ec9f2b22` 的三语词表 | 再次退出 0，0 条诊断。 |

服务端/前端临时配置采用 `strict: true`、`noEmit: true`，支持源码从固定基线 `521513a70d9fb7e34072f5b5f0841c7c5eb712c5` 拉取，静态导入图覆盖 433 个真实仓库路径；未用业务 stub 消除错误。依赖按仓库锁版本对齐并应用原 SMB 补丁，PostalMime 使用本次固定的 4.0.5。共享 workspace 包通过现有源码路径解析，检查模块契约，不代替 INT3 的发布出口/打包接入检查。

唯一生成资源边界是未跟踪的 `apps/server/src/core-skills.ts`：只把 `scripts/gen-core-skills.mjs` 明确声明的 `CoreOpencodeFile`、`BundledWorkflowFile` 及两个 readonly 数组导出原样写成仓库外的 `.d.ts`，由 `rootDirs` 提供类型；没有生成或伪造运行时技能内容。真实 `pdf-worker.d.ts` 显式纳入。因而这里报告的是本包 focused 类型检查通过，**不是全仓构建或安装版验收通过**。

第一轮静态复核检查提取/替换范围、凭据迁移与锁顺序、原日期、实际部件计数、附件字节及版本标识；第二轮检查前后端契约、真实导入路径、模块鉴权、旧材料不覆盖、Office 两条强杀路径，并交叉复核通知与邮件 helper。提交前比较最新远端树；邮件翻译与本包修改通过三方合并保留，并复跑前端类型检查。通过带 expected SHA 的 main 更新保护并行提交。

### 我替你做的决定

1. 图片、批注和文档属性的文字投影到“附加文字”，保留既有对图片本体/不透明部件的清理强度；表格替代文字和页眉页脚保持原位处理。未勾选的文字继续保留，界面明确说明。
2. 通知配置整体加密，避免公开字段与秘密拆成两份存储后的事务不一致。旧明文与加密条目冲突时保留双方并报错，不默默丢弃任何一份。
3. 使用官方已修复版本并统一解析入口，不另写 MIME 解析器；服务端邮件导入通过既有 runtime 叶边界使用 MCP 包的 4.0.5。
4. 解析版本与来源状态使用已有 `generatedFiles` 保存为 `解析说明.json`，不改共享 strict schema；新旧派生使用不同目录，保留人工编辑。
5. Office 采用报告建议的实例隔离修复；无法确认独立实例时提供具体手工导出说明，不引入审批或确认弹窗。

### 尚存疑点与集成者要做的事

- **必须随原 P9AM 集成完成：** `@lexorder/mail-mcp` 工作区依赖、共享 `pnpm-lock.yaml` 的 4.0.5 importer/包条目及 MCP/服务端 runtime 叶 bundle。完整插入位置、固定版本和锁摘要均在 [INTEGRATION-FIXB2.md](../integration/INTEGRATION-FIXB2.md)。这些共享文件按任务单未由本包修改，不能把本次类型检查理解为打包接入已完成。
- **手册同步：** 按同一集成文档应用 DOCX 附加文字、邮件时间、重新提取、通知迁移及 Office 提示的完整片段；沿用原入口和帮助登记。
- Windows Word/WPS 的真实 COM 行为、实际 DOCX/EML 输出及安装包运行没有本轮执行证据；遵守“只做类型检查、不跑测试”，未声称通过运行验收。
- 本轮未新增实体法律数据。日期协议按 [RFC 5322 §3.3](https://www.rfc-editor.org/rfc/rfc5322#section-3.3)，附件和预算按 [PostalMime 4.0.5 官方修复说明](https://github.com/postalsys/postal-mime/blob/v4.0.5/CHANGELOG.md)、[官方选项](https://postal-mime.postalsys.com/docs/api/options/)与[附件语义](https://postal-mime.postalsys.com/docs/api/email/)核对；Open XML/Office 来源及仓库原接口详列集成文档第 5 节。
