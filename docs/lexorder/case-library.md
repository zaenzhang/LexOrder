# 案例库

数据来自 `zaenzhang/lexorder-law-data` 的 `cases/`，与法规共用下载、导入和状态机制（`statute-sources/service.ts`，kind 为 `cases`）。

- 安装位置：用户数据目录 `cases/lexorder-law-data/`，含 `index.json`、`<分类>/<id>.json` 和 `source.json`。状态在 `case-sources/lexorder-law-data.json`。
- 下载、导入、取消、删除：`/lexorder/cases/sources/lexorder-law-data[/download|/import|/cancel]`（host）。本地导入接受同一仓库的 ZIP 或 tar.gz。
- 只读接口（client）：
  - `GET /lexorder/cases/status`
  - `GET /lexorder/cases/search?q=&category=&subCategory=&kind=&court=&region=&year=&law=&article=&offset=&limit=`。关键词匹配标题、裁判要旨、关键词、案号、法院、入库编号和案由，多个关键词都要命中。`law` + `article` 查引用该条的案例；条号可写 `577`、`第577条` 或 `第五百七十七条`。
  - `GET /lexorder/cases/items/:id` 读全文。
- 索引在第一次查询时从 `index.json` 建在内存里，只含元数据和裁判要旨；重新导入后按 `importedAt` 失效。全文检索尚未实现（见 `case-library/service.ts` 的 TODO），不引入原生依赖。
- 助手工具：`lexorder_case_search`、`lexorder_case_read`，都是只读。
