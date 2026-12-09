# 案例库

数据来自 `zaenzhang/lexorder-law-data` 的 GitHub Release：默认下载地址是 `releases/latest/download/catalog.json`，服务端按 kind 取对应的包（`url` 可写相对于 catalog 的地址），下载后核对 `sha256` 和 `size`，不符则中止并保留原库。包内布局与以前的仓库压缩包相同（`<包名>/manifest.json`、`<包名>/cases/...`）。旧的 codeload main 地址在读取状态时迁移到新默认值。与法规共用下载、导入和状态机制（`statute-sources/service.ts`，kind 为 `cases`）。

- 安装位置：用户数据目录 `cases/lexorder-law-data/`，含 `index.json`、`<分类>/<id>.json`、`search.sqlite` 和 `source.json`。状态在 `case-sources/lexorder-law-data.json`。
- 下载、导入、取消、删除：`/lexorder/cases/sources/lexorder-law-data[/download|/import|/cancel]`（host）。本地导入接受同一仓库的 ZIP 或 tar.gz。
- 只读接口（client）：
  - `GET /lexorder/cases/status`
  - `GET /lexorder/cases/search?q=&category=&subCategory=&kind=&court=&region=&year=&law=&article=&offset=&limit=`。关键词匹配全文（标题、裁判要旨、关键词、案号、法院、入库编号、案由和各段正文），多个关键词都要命中。`law` + `article` 查引用该条的案例；条号可写 `577`、`第577条` 或 `第五百七十七条`。
  - `GET /lexorder/cases/items/:id` 读全文。
- 元数据筛选用内存索引：第一次查询时从 `index.json` 建立，重新导入后按 `importedAt` 失效。
- 全文检索用导入时建的 `search.sqlite`（`case-library/search-index.ts`）：运行环境自带的 bun:sqlite / node:sqlite，FTS5 trigram 分词，不加依赖。三个字及以上的词走 FTS5，一两个字的词用 `instr` 扫同一张表。每次查询打开、用完关闭，因为 Windows 会锁住打开的文件，新导入要替换整个目录。没有 `search.sqlite` 的旧库退回内存里的摘要文本检索。
- 助手工具：`lexorder_case_search`、`lexorder_case_read`，都是只读。
