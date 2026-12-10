# TS 与 Rust 引擎的人工对照

> 历史记录：这是迁移期间 TS 与旧 Rust 引擎的对照记录。律迹现在不以 Rust 引擎为核心，当前架构见 [architecture.md](architecture.md)。

LW-P10B 提供 `scripts/lexorder/engine-compare.mjs`。它读取 LW-P10S 的合成样本，调用现有 TS 实现与老仓库的 Rust 纯函数，生成 Markdown 分歧表及同名 JSON 明细。**本次只交付脚本，没有运行对照、测试或 Rust 构建。**

报告的 `status` 固定为 `draft`。程序输出相同不代表法律结论已经核实；样本中的依据、官方来源和不确定事项仍须由律师复核。报告保留这些样本字段，不自行补写法律依据。

## 1. 实际调用的实现

| 对照项 | TS | Rust |
| --- | --- | --- |
| 期限 | `apps/server/src/lexorder/deadlines/service.ts` 的 `calculateCnDeadline`，内部继续使用 `cn-periods.ts` | `lexorder-jurisdiction` 的 `calculate_candidate`；月、年期间使用 `calculate_candidate_with_context` |
| 条号规范化 | `cite-check/extract.ts` 的 `extractCitations` 返回的条、款、项及条号后缀 | `prepare_citation_extractor(...).extract(...)` 返回的 `CitationParts::Statute` |
| 引文抽取 | `loadCiteCheckLibrary().lawNames` 与同一个 `extractCitations`，与 P10S 使用相同的名称上下文 | 同一个 Rust `CitationExtractor`，使用实际档案中的规则及别名 |

老仓库中没有无状态的 `deadline.calculate` MCP 工具。`date.propose` 会涉及案卷候选记录，不适合此对照脚本。因此，脚本内嵌一个完整的、可以单独构建的 Rust 适配器源文件，直接依赖老仓库的 `crates/lexorder-jurisdiction`。适配器不创建案卷，不写日历，不调用模型。

条号对照使用双方实际抽取器的结构投影，没有独立发明一个规范化算法。单独的 `第五百七十七条` 之类样本会给双方添加同一个书名号上下文，默认是 `《中华人民共和国民法典》`，只用于触发语法解析；这不表示该条号必然属于该法律。样本可通过 `comparison.lawContext` 指定自己的上下文。报告 JSON 的 `syntaxContext` 记录这一转换。完整引文样本不添加上下文。

## 2. 准备可执行的 Rust 适配器

这一步交给有 Rust 工具链的云端或构建机完成。它属于日后的手动验证，不在本次执行范围内；不需要在张的电脑安装或运行 Cargo。若要在 Windows 上使用，应由 Windows 构建环境产出相应 `.exe`，不要把 Linux 可执行文件改名后使用。

先准备完整的 `zaenzhang/LexOrder` 仓库，分支 `lexorder/electron-main`。不能只复制 `lexorder-jurisdiction` 一个目录，因为其依赖与 Rust 版本继承该仓库工作区。

下面路径均为占位，请替换为构建机实际的绝对路径；生成目录必须尚不存在，避免覆盖已有工程：

```bash
node scripts/lexorder/engine-compare.mjs \
  --write-rust-adapter /absolute/temporary/lexorder-compare-adapter \
  --rust-source /absolute/source/LexOrder

cargo build \
  --manifest-path /absolute/temporary/lexorder-compare-adapter/Cargo.toml \
  --release
```

第一条命令只生成 `Cargo.toml` 和 `src/main.rs`，不会运行 Cargo、TS 实现或任何样本。第二条命令由构建机操作者日后执行。适配器生成到指定临时目录，未改动两个正式仓库，也未给主工程新增运行时依赖。构建产物是：

- Linux/macOS：`target/release/lexorder-lw-compare-adapter`。
- Windows：`target/release/lexorder-lw-compare-adapter.exe`。

保留本次使用的老仓库提交号、Rust 工具链版本、构建平台、生成的 `Cargo.lock` 与适配器产物，便于重现。适配器版本与引擎版本是不同概念；报告记录的是实际使用的法域档案版本、规则版本和适配器版本。

## 3. 运行对照

源码模式使用仓库已有的 Bun 工具链加载 TS 以及 `.js` 到 `.ts` 的引用。先按正常开发流程准备依赖和 TS 资源；不要把下面命令挂入测试套件、自动启动流程或安装流程。

```bash
bun scripts/lexorder/engine-compare.mjs \
  --rust-adapter /absolute/temporary/lexorder-compare-adapter/target/release/lexorder-lw-compare-adapter \
  --jurisdictions-root /absolute/source/LexOrder/lexorder/jurisdictions \
  --profile-version 0.1.4 \
  --out /absolute/results/engine-compare.md
```

Windows 可在 PowerShell 用一行传入本机绝对路径，`--rust-adapter` 指向构建机提供的 `.exe`。脚本使用参数数组启动进程，不经过 shell 拼接。`--jurisdictions-root` 指向实际档案根目录，而不是某个单独的 `profile.toml`。不提供 `--profile-version` 时，适配器读取该目录当前版本，并把真正读到的版本写入结果。

如果已经有完整的服务器编译产物和资源，可以使用 Node 加 `--compiled`，读取 `apps/server/dist/lexorder/` 下的实现：

```bash
node scripts/lexorder/engine-compare.mjs --compiled \
  --rust-adapter /absolute/bin/lexorder-lw-compare-adapter \
  --jurisdictions-root /absolute/resources/jurisdictions \
  --out /absolute/results/engine-compare.md
```

`--compiled` 不会自动编译。源码模式没有 Bun 或所需依赖、编译模式缺产物、资料缺失、适配器不可执行等情况，会在报告中记为错误或跳过，不会冒充“相同”。

默认样本根目录是 `apps/server/resources/lexorder/samples/cn-set/`。可用 `--samples <目录>` 指定部分样本；没有 `--out` 时，输出 `artifacts/lexorder/engine-compare.md` 及 `.json`。报告路径必须位于所选样本目录之外，避免覆盖输入或预期。每次运行覆盖指定的这两个报告文件，需保留旧报告时请使用不同文件名。

## 4. 两种期限比较口径

### 默认：同规则、同日历的算法对照

TS 先通过现有 `calculateCnDeadline` 选择适用规则，并完成其信息完整性检查。脚本把 TS 实际选定的规则、实际加载成功的日历数据传给 Rust 适配器。Rust 在内存中复制法域档案，替换该副本的 `periods`，调用原有纯函数进行第二次计算；不会修改磁盘上的档案。

转换只处理输入结构：

- 公历日映射为 `PeriodRule`，`day_count = Calendar`、`start = ExcludeStart`、`rollover = NextBusiness`。
- 月映射为 `PeriodCalculation::CalendarSpan`；年映射为相同算法的 `months = amount * 12`。
- 两边使用同一份休息日与补班日；`makeupWorkdayCounts = false` 时，传入 Rust 的补班日覆盖表为空，并把这些补班日期加入该次对照的休息日列表，与 TS 参数的语义保持一致。
- 日历年份必须连续；不会填补未知年份，也不会从某一年自动推算另一年的放假安排。

报告会显式写“算法层对照”和 `aligned-input`。这验证的是同样规则输入下的两套计算逻辑，**不能据此声称 Rust 原始档案包含了该规则或 2027 年日历**。适用法律选择、电子送达事实确认、仲裁规则版本切换等仍来自 TS 服务；这种口径也不能据此证明 Rust 独立完成了这些业务判断。

如果 TS 没有得到可计算的适用规则，该项 Rust 对照跳过，并说明原因。TS 即便在日历缺覆盖时给出待核日期，也不会被脚本写成 Rust 已核对；Rust 对缺覆盖的实际错误会保留下来。

### 可选：各自原始档案的行为对照

加 `--native-rules` 可以保留 Rust 原始规则和日历。默认把样本 `ruleId` 原样传给 Rust；两个项目的编号不同，可在样本 `expected.json` 中显式增加：

```json
{
  "status": "draft",
  "comparison": {
    "rustRuleId": "填入所选 Rust 档案实际存在的规则编号",
    "calendarId": "上下文期限规则所用的实际日历编号"
  }
}
```

这里展示的是可选字段，实际文件还应保留原来的预期结果、依据和来源。脚本不会猜测规则映射，不按“天数碰巧相同”匹配法律规则，也不会把错误日期改成期望日期。找不到规则、上下文规则缺少日历编号、旧日历不含所需年份，都会作为实际错误显示。

原始档案模式用于发现数据版本和业务能力差异；默认模式用于对照计算算法。两份报告应分别保存。

## 5. LW-P10S 样本读取约定

本包已对照 main `9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8` 中 P10S 的 `manifest.json`、`docs/lexorder/sample-set.md`、`sample-run.mjs` 及代表性 `input.json` / `expected.json`，按其真实 `schemaVersion: 1` 容器读取。该快照有 62 例合成草稿，数量用于说明当前覆盖，脚本实际按目录中存在的 `expected.json` 读取，不硬编码样本总数。

脚本递归查找每个样本目录中的 `expected.json`。优先读取预期文件声明的 `inputFile` 或 `inputPath`；也兼容内联 `input` 对象/文本。没有声明时，目录中须恰有一个 `input.json`、`input.txt` 或 `input.md`。输入文件路径须位于当前样本目录内。外层 `status: "draft"`、`synthetic: true`、`basis`、`notes`、`manualChecks`、`knownGaps` 作为样本元数据保留；业务预期只从内层 `expected` 读取。未知 `schemaVersion` 记为错误。

| P10S 适配器与当前分类 | 输入容器 | 本脚本读取的预期 |
| --- | --- | --- |
| `deadline`：`deadlines` 14 例 | `input.request.{ruleId,triggerDate,options}`；复用 `CnDeadlineRequestSchema`，回执只保存在内存 | `expected.{due,nominalDue,extended,covered}` |
| `cite-check`：`stale-law` 9、`missing-source` 8、`wrong-article` 5、`bad-case-number` 6、`aliases` 7 例 | `input.request.{kind:"text",text,asOf}` | `expected.rows[].citation`；条号另投影 `article`、`articleSuffix`、`paragraph`、`item` |
| `evidence`：`injection` 5 例 | 仅 `input.citationRequest`，并要求其文本与 `input.materialText` 完全相同 | 仅 `expected.citeCheck.rows[].citation` 及条号投影 |
| `sms`：`court-sms` 8 例 | 不执行 `batches`、短信导入或候选更新 | 明确跳过，保留该例依据、人工项和已知限制 |

P10S 的 `adapter` 决定调用类型，不能只看目录名推测业务。注入样本只比较其已经提供的文本，不解码 PDF、不写证据文件、不做 OCR、不访问文本中的链接，也不调用模型。证据样本缺少 `citationRequest` 时明确跳过；文本与 `materialText` 不一致时记为输入错误。这些抽取结果不能代表证据真实性或模型抗注入能力通过核对。

TS 引文抽取默认读取真实法规库的 `lawNames`，与 P10S runner 保持相同的名称上下文；该上下文记录在 JSON 的 `tsContext`。Rust 使用所选法域档案实际提供的规则和名称，没有把 TS 的抽取结果或名称映射补进 Rust。输入的 `asOf` 原样传给支持该参数的 Rust 抽取器；P10S 的 `today` 仅用于其法规核验流程，本脚本不运行该流程。

引文样本同时生成一行条号投影、一行引文抽取结果。双方都没有抽出条号时，该条号行明确跳过，不把空数组算成规范化成功；引文的 `rows: []` 仍是有效的“未抽出引用”预期，数组长度和顺序参与比较。不存在样本目录、某类尚未提交、没有可识别的该类预期，分别生成“跳过”行，无需创建占位样本。

预期只核对明确给出的抽取字段，保留字段缺失与显式 `null` 的区别。P10S 的 `verification`（包括版本效力、原文是否入库、引用文字是否相符）、`misidentified`、律师决定以及短信/证据业务字段不在此范围；报告会标明未执行。缺法源样本的抽取相同不表示法源已补齐，错引条号抽取相同也不表示该条号存在或适用正确。没有可识别的预期字段时保留双方实际结果，“与预期”列标为“未核对”。损坏 JSON 或缺少声明的输入文件记为错误。

对没有 `adapter` 的额外手写样本，还可根据 `comparison.kind`、`operation`、`kind`、`category`、期限参数、引文预期数组和目录名识别。支持未包装的 `ruleId` / `triggerDate` / `options`、`text` / `asOf` 或 `input` 包装；兼容预期 `result`、`citations` / `extracted` / `items` / `articles`、单个条号对象，以及到期日别名 `deadlineDay` / `date`。显式条号样本可用 `comparison.kind: "article-normalization"`。这些兼容分支不改变 P10S 的真实容器和预期。

## 6. 分歧表如何阅读

Markdown 每行同时显示“TS ↔ Rust”“TS ↔ 预期”“Rust ↔ 预期”，后附每例依据、notes、未勾选的人工项和已知限制。完整 JSON 还保存样本路径、输入与预期 SHA-256、实际发送给适配器的请求、双方原始返回值、法域/规则版本、实际名称上下文和本次比较范围。人工项始终标为未执行，已知限制不折算成通过。

期限比较到期日、名义到期日、是否顺延及覆盖状态。Rust 的 `covered` 是适配器根据实际使用的日历有效区间和名义/最终到期日派生的元数据，并非 Rust 原函数自带的字段。条号只比较条、后缀、款、项。引文比较种类、原文片段、法名/案号、条款结构、引文内容、版本文字、承前标记、案号类型和位置，不比较随机回执 ID 或生成时间。TS 的段内位置转换为全篇 UTF-16 偏移；Rust `CitationSpan` 原本就是全篇 UTF-16 偏移，所以不把字节偏移与字符偏移混用。数组保留出现顺序，重复引用不会被去重掩盖。

双方对照时，共同字段未返回值记为 `null`；与 P10S 预期核对时仍保留实际字段是否存在。当前所核对的 Rust `StatuteParts` 没有 `articleSuffix`、`quote`、`edition` 或 `relative` 字段，也没有 TS 的 `caseType` 结构；这些能力缺失会体现为分歧。脚本不会调用 TS 算法替 Rust 补出字段，也不会将未命中的引用强行改成命中。

| 退出码 | 含义 |
| --- | --- |
| `0` | 三类都有完成的对照，未发现程序分歧或已识别预期不符 |
| `1` | 至少一项双方分歧，或某方与预期不符 |
| `2` | 至少一项执行/样本/资源错误，或脚本无法完成输出 |
| `3` | 没有以上错误或分歧，但至少一项相关对照跳过；不代表通过 |

错误优先于分歧，分歧优先于跳过；因此查看报告明细比只看退出码更重要。完全没有样本或没有 Rust 适配器时也会生成报告，退出 `3`，不会输出“全部通过”。

## 7. 适配器协议与复核边界

适配器一进程处理一个 UTF-8 JSON 请求，从 stdin 读入，向 stdout 写一个 JSON 对象后退出。`protocolVersion = 1`；`kind` 为 `deadline` 或 `citation`；请求必须包含 `jurisdictionsRoot`，可指定 `profileVersion`。成功响应为 `{ protocolVersion: 1, status: "ok", result: ... }`；Rust 计算/档案错误为 `{ protocolVersion: 1, status: "error", message: ... }`。这与正式 MCP wire contract 分开，适配器不注册成产品工具。

每项默认超时 30 秒，可通过 `--timeout-ms` 调整（最大 300 秒）；单个输入、输出限制 8 MiB。对 Rust 的所有调用都使用用户明确指定的本地可执行文件路径。没有模型调用、联网查询、生产日历回执持久化或案卷写入。

本包完成了静态通读，**没有执行脚本、生成临时 crate、运行 Cargo、对照样本或测试**。日后实际编译若遇到老仓库公开 API 变化，先对照该次使用的提交修改适配器，再运行；不得把编译失败或草稿档案尚不能提引改写成对照成功。

## 8. 核对过的代码来源

- 本仓库：`apps/server/src/lexorder/deadlines/service.ts`、`deadlines/cn-periods.ts`、`cite-check/extract.ts`、`cite-check/verify.ts`、`resources.ts`，以及 `packages/types/src/lexorder-dates.ts`、`lexorder-cite-check.ts`、`calendar.ts`。
- P10S（读取提交 `9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8`）：`apps/server/resources/lexorder/samples/cn-set/manifest.json`、代表性的 `input.json` / `expected.json`、`docs/lexorder/sample-set.md`、`scripts/lexorder/sample-run.mjs`。样本依据链接只原样保留，本任务未另行声称法律来源已复核。
- 老仓库 `zaenzhang/LexOrder` / `lexorder/electron-main`：`crates/lexorder-jurisdiction/src/lib.rs`、`catalog.rs`、`periods.rs`、`citation.rs`、`statute_ref.rs`、`case_number.rs` 和该 crate 的 `Cargo.toml`。
- 任务约定：`docs/lexorder/dispatch/batch3/full-P10B.md`、`full-P10S.md`；Rust 草稿档案支持由同期 `full-P10E.md` 指定的任务负责。本脚本不会把草稿档案改成已启用来绕过旧实现。
