# 律迹数据包（lexorder-law-data Release）

代码在 `apps/server/src/lexorder/law-data/`，类型在 `packages/types/src/lexorder-law-data.ts`。数据仓库的表结构见 zaenzhang/lexorder-law-data 的 `docs/schema.md`。

- 目录：默认读 `releases/latest/download/catalog.json`（可在 `PUT /lexorder/law-data/settings` 改 `catalogUrl`）。`packs[].url` 可写相对于 catalog 的地址。目录缓存在用户数据目录 `lexorder/law-data/catalog.json`。
- 安装（`POST /lexorder/law-data/packs/:id/install`）：下载 → 核对 `size` 和 `sha256` → gunzip → 核对 `rawSize` 和 `rawSha256` → 在本机建 FTS5 trigram 索引 → 改名放进 `law-data/<id>-<version>-<rawSha256 前 8 位>.sqlite`。每个版本用新文件名，Windows 上旧文件被打开时也能更新；不再被引用的文件在下次安装或启动对齐时删除。参考包解出 `reference/*.json` 放进同名目录，暂不接业务。
- 状态：`law-data/state.json` 记已安装的包、`catalogUrl` 和常用办案地区（两位省级代码）。下载进度只在内存里，`GET /lexorder/law-data` 返回。
- 法规：`jurisdictionProvider.withUserStatutes` 按包的 `jurisdiction` 把已装的法规包（全国性在前、各地区按代码）加到对应法域；`loadStatuteCatalog` 遇到 `.sqlite` 根时从 `statutes` 表读版本（`law-data/statutes.ts`），正文按需读 `articles` 表。`validity` 原值保存在 `officialValidity`，同时映射到 current / historical / not_yet_effective；`effective_from` 为空时按公布日期并标 `publication`。`structure = unnumbered` 的文件 `articles` 为空、正文在 `paragraphs`，查条文返回 `status: "document"`，核引时 `articleStatus = not_applicable` 并按全文核对引文。地方性法规的名称不进核引的法规名单（它们都带书名号，避免提取正则过大）。
- 法规来源：2026.12.29 起主来源是 lean-cn-law/cn-law-files，施行日期和时效取自国家法律法规数据库的同步数据，其他来源只补缺；合并规则见数据仓库 `docs/sources.md`。`level` 是自由文本，新增的“地方政府规章”“规范性文件”不用改代码；带 `region` 的一律算地方法规规章，不进核引的法规名单。`extra` 里的 `verification`（上游核对说明）和 `textFrom`（正文改取自哪个来源）目前不显示。
- 法规全文检索：`GET /lexorder/statutes/search?q=`，三个字及以上走 `articles_fts`，一两个字用 `instr`。
- 版本链：数据仓库按（地区, 规范名称）把同一部法律的版本串起来，`statutes` 表带 `effective_to`（不含当天），2026.12.12 起末尾多了 `effective_to_basis`（source / curated / repeal / next-version）和 `repealed_by` 两列，`extra` JSON 里另有 `originalEffectiveFrom`、`headingsSource`；`effective_from_basis` 多了 `inherited`（后来的汇编文本沿用原法施行日）。`law-data/statutes.ts` 用 `pragma table_info` 判断列是否存在，旧包没有这些列也能读。同一天施行的多个文本取最后公布的；核对日期之后才公布的文本不算当时施行的文本。`readStatute` 返回 `statute.period` 和 `versions[]`，阅读页显示适用期间和版本列表。
- 更新提示：catalog 的包带 `contentSha256`（只算内容，版本号和来源提交不算）和 `updatedIn`（内容最后变化的版本），catalog 顶层带 `notesUrl`。`lawDataUpdates` 只在 `updatedIn`（没有时用 `version`）比已装版本新时列出。`GET /lexorder/law-data/status` 返回 `{catalogVersion, notesUrl, refreshing, updates}`：缓存超过 24 小时就在后台静默拉一次 catalog（60 秒超时，失败 1 小时内不重试），本次先返回旧缓存和 `refreshing: true`。侧栏卡片 `sidebar-law-data-badge.tsx` 每 6 小时查一次，`refreshing` 时 15 秒后再查；关掉的版本号记在 localStorage `lexorder.lawDataNoticeDismissed`。
- 换包即生效：安装成功或删除了包之后调用 `lawDataChanged(config)`（`law-data/changes.ts`），清掉用 `onLawDataChange` 登记的内存缓存（法规目录、随包法规正文、法院名录、案例库），再发 `lawData` 同步事件，前端 `invalidateLawDataQueries` 让法规、案例、期限规则、模板、名录等查询重新读。读包的 SQLite 一律只读打开。
- 类案检索：按词分别查（三个字及以上走 `case_fts`，一两个字用 `instr`），先按命中词数，再按指导性案例、裁判日期排序（试过按标题、裁判要旨、关键词、案由加权，评估集上 MRR@10 从 0.823 降到 0.799，等律师评判的评估集再定）。`partial=1` 时把命中一半以上词的案例也列出并标 `partial`，只有案例库对话框传；助手工具不传。评估：`bun apps/server/scripts/eval-case-search.ts --eval <数据仓库>/eval/case-search/cn-mainland.json --pack <cases.sqlite.gz>`，评估集由数据仓库 `scripts/case_eval.py` 从案例正文生成。
- 案例：装了案例包时 `case-library/service.ts` 从 `cases`、`case_statutes` 建内存索引，全文检索走 `case_fts`，正文读 `case_paragraphs`；没装时提示去安装。
- 法域对齐：`alignJurisdictionActivation` 在内地且已装全国性法规包时调用 `alignLawDataPacks`，安装建议的省份（常用办案地区，加上各案件 `forumDetails.institutionName` 开头的省名）。
- 设置页：`apps/app/src/lexorder/law-data-section.tsx` 标题旁选法域（默认常用办案地区），只列该法域的包。旧的本地导入（`statute-sources/`、LawRefBook Markdown）已删除。

## 办案资料包（practice）

凡是离线使用、随法域切换的数据都在 zaenzhang/lexorder-law-data 维护，本仓库不存。每个法域一个办案资料包 `practice-<法域代码>.tar.gz`（数据仓库的 `jurisdictions/<法域代码>/`）：法域档案、精选法规、期限规则、节假日、文书模板和版式、审查清单、检索来源、法院和仲裁机构名录、案由、行政区划、账单模板。

- 固定版本：`apps/server/resources/lexorder/law-data.lock.json` 记版本、地址、`rawSize`、`rawSha256`（解压后 tar 的校验值）。换版本时从那一版 Release 的 `catalog.json` 抄这四项。
- 准备：`scripts/lexorder/law-data-prepare.mjs` 把包解到 `apps/server/resources/lexorder/law-data/<法域代码>/`（git 忽略）。`pnpm install` 的 postinstall 会跑一次（下载失败只警告），服务端 `build` 开头再跑一次（失败即报错）；内容已是固定版本时不联网。手动执行：`pnpm law-data:prepare`。
- 改数据时本地联调：`LEXORDER_LAW_DATA_REPO=<lexorder-law-data 的检出目录> pnpm law-data:prepare`，直接复制检出目录里的文件，版本记为 `local`。
- 打包：`electron-builder.yml` 把整个 `resources/lexorder` 带进安装包，所以安装后不联网也有这份资料。
- 读取：`jurisdictions/index.json` 里 `resources` 以 `law-data/<法域代码>/` 开头的路径由 `jurisdictionProvider.resources()` 解析到 `practiceData(<法域代码>)`（`resources.ts`）；不经登记表的几处（法院名录、仲裁机构、账单模板）直接调用 `practiceData`。
- 更新：`catalog.json` 的 `practice[]` 在 设置 → 法规库 列在最前。安装后解到用户数据目录 `law-data/practice-<法域>-<版本>-<校验值前 8 位>/`，`applyPracticeData`（启动时和每次安装、删除后）在它比安装包自带的版本新时让 `practiceData` 指向它。自带的那份在视图里标 `bundled`，不能删除。`schemaVersion` 不是本版本认识的包不安装。
- 仍留在本仓库的：法域登记表 `jurisdictions/index.json`（代码的类型从它生成）、技能和插件（和工具名、界面一起随版本变）、示例和 OCR 样张（测试和试用用的合成材料）、`citation-profiles.json`（尚未启用的其他法域的引注格式规则，等那个法域有了自己的办案资料包再迁）。
