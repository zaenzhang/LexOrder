# 律迹数据包（lexorder-law-data Release）

代码在 `apps/server/src/lexorder/law-data/`，类型在 `packages/types/src/lexorder-law-data.ts`。数据仓库的表结构见 zaenzhang/lexorder-law-data 的 `docs/schema.md`。

- 目录：默认读 `releases/latest/download/catalog.json`（可在 `PUT /lexorder/law-data/settings` 改 `catalogUrl`）。`packs[].url` 可写相对于 catalog 的地址。目录缓存在用户数据目录 `lexorder/law-data/catalog.json`。
- 安装（`POST /lexorder/law-data/packs/:id/install`）：下载 → 核对 `size` 和 `sha256` → gunzip → 核对 `rawSize` 和 `rawSha256` → 在本机建 FTS5 trigram 索引 → 改名放进 `law-data/<id>-<version>-<rawSha256 前 8 位>.sqlite`。每个版本用新文件名，Windows 上旧文件被打开时也能更新；不再被引用的文件在下次安装或启动对齐时删除。参考包解出 `reference/*.json` 放进同名目录，暂不接业务。
- 状态：`law-data/state.json` 记已安装的包、`catalogUrl` 和常用办案地区（两位省级代码）。下载进度只在内存里，`GET /lexorder/law-data` 返回。
- 法规：`jurisdictionProvider.withUserStatutes` 把已装的法规包（全国性在前、各省按代码）排在旧的 JSON 导入之前；`loadStatuteCatalog` 遇到 `.sqlite` 根时从 `statutes` 表读版本（`law-data/statutes.ts`），正文按需读 `articles` 表。`validity` 原值保存在 `officialValidity`，同时映射到 current / historical / not_yet_effective；`effective_from` 为空时按公布日期并标 `publication`。`structure = unnumbered` 的文件 `articles` 为空、正文在 `paragraphs`，查条文返回 `status: "document"`，核引时 `articleStatus = not_applicable` 并按全文核对引文。地方性法规的名称不进核引的法规名单（它们都带书名号，避免提取正则过大）。
- 法规全文检索：`GET /lexorder/statutes/search?q=`，三个字及以上走 `articles_fts`，一两个字用 `instr`。
- 案例：装了案例包时 `case-library/service.ts` 从 `cases`、`case_statutes` 建内存索引，全文检索走 `case_fts`，正文读 `case_paragraphs`；没装时退回旧的 JSON 导入。
- 法域对齐：`alignJurisdictionActivation` 在内地且已装全国性法规包时调用 `alignLawDataPacks`，安装建议的省份（常用办案地区，加上各案件 `forumDetails.institutionName` 开头的省名）。
- 旧格式：`statute-sources/` 的律迹 JSON 和 LawRefBook 卡片在设置里只保留本地导入，已导入的数据不删除。
