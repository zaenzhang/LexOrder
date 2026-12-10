# 案例库

数据来自律迹数据包的 `cases` 包（见 [law-data.md](law-data.md)），在 设置 → 法规库 的“律迹数据包”里安装；没装时接口返回“案例库尚未安装”。

- 只读接口（client）：
  - `GET /lexorder/cases/status`
  - `GET /lexorder/cases/search?q=&category=&subCategory=&kind=&court=&region=&year=&law=&article=&offset=&limit=`。关键词匹配全文（标题、裁判要旨、关键词、案号、法院、入库编号、案由和各段正文），多个关键词都要命中。`law` + `article` 查引用该条的案例；条号可写 `577`、`第577条` 或 `第五百七十七条`。
  - `GET /lexorder/cases/items/:id` 读全文。
- 元数据筛选用内存索引：第一次查询时从包的 `cases`、`case_statutes` 表建立，按包文件缓存。
- 全文检索走包里的 `case_fts`（FTS5 trigram）：三个字及以上的词走 FTS5，一两个字的词用 `instr`。正文读 `case_paragraphs`。
- 助手工具：`lexorder_case_search`、`lexorder_case_read`，都是只读。
