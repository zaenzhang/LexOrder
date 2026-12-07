# LW-STATUTES 法规库扩充交付报告

- 核对基准：2026-12-06（Europe/Budapest）。
- 范围：任务单列明的 25 部法律、行政法规和司法解释；仅新增数据文件并更新 index.json，不改应用代码。
- 状态：已完成 25/25 部。
- 本次已登记条号记录：2426 条；所有新增文件、索引项、条文均为 draft。
- 读取基线：main@af234b4f8eeabb2445509af0aae8d2388a71856d；每批均基于提交时 main 最新 tree 追加，保留并行任务修改。

## 文件清单与官方来源

以下文件均位于 apps/server/resources/lexorder/statutes/。公布/修正日与网页转载日分别处理；effectiveFrom 以公布令、修法决定或解释施行条款为准。

| 文件／名称 | 版本公布或修正日 | 本版施行日 | 条号记录数 | 官方原文 |
|---|---|---|---:|---|
| 反不正当竞争法.json · 中华人民共和国反不正当竞争法 | 2025-06-27 | 2025-10-15 | 41 | [来源](https://www.cnipa.gov.cn/art/2026/5/20/art_104_206437.html) |
| 商标法.json · 中华人民共和国商标法 | 2019-04-23 | 2019-11-01；至 2027-01-01（不含） | 73 | [来源](https://www.cnipa.gov.cn/art/2019/7/30/art_95_28179.html) |
| 专利法.json · 中华人民共和国专利法 | 2020-10-17 | 2021-06-01 | 82 | [来源](https://www.cnipa.gov.cn/art/2020/11/23/art_524_171347.html) |
| 民法典合同编通则解释.json · 最高人民法院关于适用《中华人民共和国民法典》合同编通则若干问题的解释 | 2023-12-04 | 2023-12-05 | 69 | [来源](https://www.court.gov.cn/zixun/xiangqing/419382.html) |
| 担保制度解释.json · 最高人民法院关于适用《中华人民共和国民法典》有关担保制度的解释 | 2020-12-31 | 2021-01-01 | 71 | [来源](https://www.court.gov.cn/zixun/xiangqing/282721.html) |
| 民间借贷规定.json · 最高人民法院关于审理民间借贷案件适用法律若干问题的规定 | 2020-12-29 | 2021-01-01 | 31 | [来源](https://cicc.court.gov.cn/html/1/380/385/12844.html) |
| 外商投资法.json · 中华人民共和国外商投资法 | 2019-03-15 | 2020-01-01 | 42 | [来源](https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=66447) |
| 道路交通安全法.json · 中华人民共和国道路交通安全法 | 2021-04-29 | 2021-04-29 | 124 | [来源](https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=90364) |
| 劳动合同法实施条例.json · 中华人民共和国劳动合同法实施条例 | 2008-09-18 | 2008-09-18 | 38 | [来源](https://xzfg.moj.gov.cn/front/law/detail?LawID=284) |
| 消费者权益保护法.json · 中华人民共和国消费者权益保护法 | 2013-10-25 | 2014-03-15 | 63 | [来源](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_0a323e046fba43f0b6e9e977f1e8d5fc.html) |
| 著作权法.json · 中华人民共和国著作权法 | 2020-11-11 | 2021-06-01 | 67 | [来源](https://www.ncac.gov.cn/xxfb/flfg/flfg_532/202103/t20210309_50530.html) |
| 保险法.json · 中华人民共和国保险法 | 2015-04-24 | 2015-04-24 | 185 | [来源](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5211796/content.html) |
| 票据法.json · 中华人民共和国票据法 | 2004-08-28 | 2004-08-28 | 110 | [来源](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5211816/content.html) |
| 合伙企业法.json · 中华人民共和国合伙企业法 | 2006-08-27 | 2007-06-01 | 109 | [来源](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_28f19c7b1d204e69a131292d0b793078.html) |
| 招标投标法.json · 中华人民共和国招标投标法 | 2017-12-27 | 2017-12-28 | 68 | [来源](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_1f79dd79321441a0831f3aed697b4535.html) |
| 建设工程施工合同解释（一）.json · 最高人民法院关于审理建设工程施工合同纠纷案件适用法律问题的解释（一） | 2020-12-29 | 2021-01-01 | 45 | [来源](https://www.court.gov.cn/zixun/xiangqing/282111.html) |
| 劳动争议解释（一）.json · 最高人民法院关于审理劳动争议案件适用法律问题的解释（一） | 2020-12-29 | 2025-09-01 | 54 | [来源](https://www.court.gov.cn/zixun/xiangqing/282121.html) |
| 婚姻家庭编解释（一）.json · 最高人民法院关于适用《中华人民共和国民法典》婚姻家庭编的解释（一） | 2020-12-29 | 2021-01-01 | 91 | [来源](https://www.court.gov.cn/fabu/xiangqing/282071.html) |
| 执行异议复议规定.json · 最高人民法院关于人民法院办理执行异议和复议案件若干问题的规定 | 2020-12-29 | 2021-01-01 | 32 | [来源](https://www.court.gov.cn/fabu/xiangqing/282661.html) |
| 财产保全规定.json · 最高人民法院关于人民法院办理财产保全案件若干问题的规定 | 2020-12-29 | 2021-01-01 | 29 | [来源](https://www.court.gov.cn/fabu/xiangqing/282661.html) |
| 民事执行中财产调查规定.json · 最高人民法院关于民事执行中财产调查若干问题的规定 | 2020-12-29 | 2021-01-01 | 26 | [来源](https://www.court.gov.cn/fabu/xiangqing/282661.html) |
| 刑法.json · 中华人民共和国刑法 | 2023-12-29 | 2024-03-01 | 505 | [来源](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5212248/content.html) |
| 刑事诉讼法.json · 中华人民共和国刑事诉讼法 | 2018-10-26 | 2018-10-26 | 308 | [来源](https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=91353) |
| 行政复议法.json · 中华人民共和国行政复议法 | 2023-09-01 | 2024-01-01 | 90 | [来源](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_70518816df484be18f6b38fa295750bb.html) |
| 城市房地产管理法.json · 中华人民共和国城市房地产管理法 | 2019-08-26 | 2020-01-01 | 73 | [来源](https://policy.mofcom.gov.cn/claw/clawContent.shtml?id=68160) |

本轮索引从原有 29 个法规版本扩充至 54 个版本；条号记录从 5,379 条扩充至 7,805 条。新增的 2,426 个条号记录含刑法第一百九十九条的官方删条标记；另存刑法两份附件，不计入条数。

## 分段提交记录

| 批次 | 本批新增 | 提交 |
|---|---|---|
| 1 | 反不正当竞争法、商标法、专利法 | [31f4b9e72534](https://github.com/zaenzhang/Lexorder-lw/commit/31f4b9e725341e9bed37b7750d942fceaa3401ab) |
| 2 | 民法典合同编通则解释、担保制度解释、民间借贷规定 | [d02c3835ff9b](https://github.com/zaenzhang/Lexorder-lw/commit/d02c3835ff9b493bec7e635f15357310d988c450) |
| 3 | 外商投资法、道路交通安全法、劳动合同法实施条例 | [cb1412f1fad8](https://github.com/zaenzhang/Lexorder-lw/commit/cb1412f1fad8d66044964e22d756405976ac1b31) |
| 4 | 消费者权益保护法、著作权法、保险法 | [a8a3a041d79d](https://github.com/zaenzhang/Lexorder-lw/commit/a8a3a041d79dbeb6b186c57467c4a286e6f80d77) |
| 5 | 票据法、合伙企业法、招标投标法 | [1cf42912ecb3](https://github.com/zaenzhang/Lexorder-lw/commit/1cf42912ecb336db8bd2fc2fdfc75bd65c415509) |
| 6 | 建设工程施工合同解释（一）、劳动争议解释（一）、婚姻家庭编解释（一） | [0febd858d47c](https://github.com/zaenzhang/Lexorder-lw/commit/0febd858d47cfae27d66ee4d766589d4afcdecfd) |
| 7 | 执行异议复议规定、财产保全规定、民事执行中财产调查规定 | [7e1a7f953c71](https://github.com/zaenzhang/Lexorder-lw/commit/7e1a7f953c710084ee0ae79cc129b3d2d29f9e32) |
| 8 | 刑法、刑事诉讼法、行政复议法、城市房地产管理法 | 本提交 |

## 导入和复核

1. 已先读阶段五的 statute-library.ts、cite-check/verify.ts、既有索引和 scripts/lexorder-statutes/import-statute.mjs，沿用 schemaVersion=1、cn-mainland 与 profileVersion=0.1.4。
2. 正文来自官方完整文本，按条切分，保留款、项换行；清理网页导航、章节标题及页脚。各条带 number、label、text、versionId、status、basis 和 sourceUrl。
3. 条文 versionId 为 UTF-8 text 的 SHA-256；法规 versionId 为 JSON.stringify([id, articles.map(a => a.versionId)]) 的 SHA-256。索引元数据与正文一致。
4. 已对本批已列文件通读复核两轮，核对条号、条数、正文首尾、公布/施行日期、来源及哈希。此项是数据导入与静态校对，未运行任何测试、构建或应用。没有新增 TypeScript 文件，typecheck 不适用。
5. 普通 Git clone 因云端未配置私库 Git 凭据失败；使用任务单明确允许的 GitHub 插件读取源码快照和提交。每批通过最新 tree 与 expected_sha 提交 main，不建分支、不建 PR、不强推。

### 第二轮独立交叉核对的结果

- 9 部司法解释共 448 条均重新从原始官方 HTML 整段提取并对照；除明确删除的劳动解释（一）第三十二条原第一款外，没有发现正文丢失、分项误删、章节/页脚混入或 2020 年修正内容遗漏。
- 刑法 505 个条号与辽宁省财政厅所附 2023 年修正版 PDF 全量对照；原文 1,161 个正文段落及附件 15＋8 项完整。刑法修正案（十二）涉及的 165、166、169、387、390、391、393 七条均确有更新。
- 刑事诉讼法 308 条、706 个正文段落和行政复议法 90 条、250 个正文段落均与原始官方 HTML 对照完整。刑诉第 128 条标签内的全角空格已识别，不构成漏条。
- 外商投资法、道路交通安全法、劳动合同法实施条例、招标投标法、城市房地产管理法共 345 条与另一官方全文交叉核对；除已记明的外资法第四十二条标点差异外一致。
- 汇总静态核对 25 个新增 JSON、2,426 个条号及两份附件：draft、条号依据、来源、文本哈希和法规版本哈希一致，未发现抓取标记、替换字符或网页尾部混入。

## 我替你做的决定

- 只收录基准日已经施行的现行版本；官网的新转载日期不作为新修订日期。草案、征求意见稿和未施行新法不混入现行正文。
- 法条逐条补上 draft、法规全称＋条号及官方来源；现有导入器及核验代码不改动。
- 官方来源的修法记录、废止衔接、字形或标点差异写入各文件 notes；不凭模型记忆补写正文。

### 刑法：增条、删条与附录

刑法采用含刑法修正案（十二）的 2023 年整合本；本版自 2024-03-01 施行。第一条至第四百五十二条之外另有 53 个带“之一”等后缀的增条，共 505 个条号记录。其中第一百九十九条按官方汇编保留“（删去）”标记，不能当作现行实体规则。两份原法附件完整另存 appendices，不并入第四百五十二条，也不计入 articleCount。现有工具按条号读取 articles，尚不提供附录查询。

### 劳动争议解释（一）：部分废止与款号兼容

法释〔2025〕12号第二十一条明确自 2025-09-01 废止解释（一）第三十二条第一款。[官方原文](https://www.court.gov.cn/zixun/xiangqing/472691.html)

本次正文删除该废止款，仅保留原第二款，不插入自编占位文字或旧规则；paragraphMapping 标明正文第1段对应原第2款，repealedParagraphs 保留原第1款的废止边界。publishedOn/originalPublishedOn 仍为解释（一）真实公布日 2020-12-29；originalEffectiveFrom=2021-01-01；effectiveFrom/consolidatedAsOf=2025-09-01；versionKind=consolidated；consolidationBasisPublishedOn=2025-07-31，后者不是解释（一）的重新公布日。

**尚未修复的应用限制：** 当前 apps/server/src/lexorder/cite-check/verify.ts 的 articleSchema 丢弃映射字段，articleScope 按非空段落位置计款。因此第三十二条原第二款可能被误当第一款，引用第二款反而显示找不到款号。本次严格按“不改代码”范围只完成真实数据、映射与说明，不声称已修好此功能。集成者须让 schema 与款定位逻辑读取映射及废止元数据；接入前该条的款级核引不能作为通过依据。

### 后续解释的衔接

本次按任务收录建工解释（一）、婚姻家庭编解释（一）及执行异议复议规定原文；2026 年建工解释（二）、2025 年婚姻家庭编解释（二）及执行异议之诉解释属于配合适用文本，相关施行与冲突规则均写入各文件 notes。未把后续解释尚未明示删除的旧条文擅自改写，也未扩充任务未列的整部解释。

### 现行法与草案

保险法保留 2015 年第三次修正本；2026-09-04 公开的保险法修订草案征求意见稿未收入现行正文。道路交通安全法与招标投标法的 2026 年修订草案同样未混入。具体官方草案通知和现行文本链接随数据 notes 留存。

### 官方转载差异

外商投资法第四十二条在不同官方转载中存在书名号间顿号差异；采用主来源商务部全球法规网原文，notes 附另一官方版本，不自行补改。财产保全规定第一条第二款第（一）项末尾没有分号，是最高法原页本身的排版，保留原文。

## 尚存疑点与集成事项

- 数据维持 draft，属于官方文本转录和版本固定，未替代个案时际适用判断。
- 新文件随既有 index.json 被现有法规读取器加载，无新增路由、工具注册或界面接线。
- 商标法现行收录 2019 年修正本；2026 年修订本将于 2027-01-01 施行，effectiveTo 已固定此边界。后续须另行导入新版本：[官方主席令](https://www.cnipa.gov.cn/art/2026/6/26/art_3685_206934.html)。

完整待集成代码块、插入位置及复现输入见 [INTEGRATION-STATUTES.md](../integration/INTEGRATION-STATUTES.md)。该文档是接入方案，未修改运行时代码。

## 当前停点

全部任务已完成，无未提交的任务范围内条目。

## 2026-12-07 阶段 9.3 司法解释补录

按阶段 9.3 第 8 项核对最高人民法院正式公布和政府转载的全文。新增 13 部司法解释、21 个版本和 500 个条号记录。其中包含 13 个现行版本和 8 个历史版本，索引由 54 个版本、7,805 个条号记录扩至 75 个版本、8,305 个条号记录。新增索引项、正文文件及条文均为 `draft`。

| 解释 | 版本公布日 | 施行区间（终止日不含） | 条数 | 官方全文 |
|---|---|---|---:|---|
| 公司法解释（一） | 2006-04-28 | 2006-05-09 至 2014-03-01 | 6 | [最高人民法院](https://www.court.gov.cn/fabu/xiangqing/1045.html) |
| 公司法解释（一） | 2014-02-20 | 2014-03-01 起 | 6 | [最高人民法院法释〔2014〕2号及重刊](https://www.court.gov.cn/zixun/xiangqing/6135.html) |
| 公司法解释（二） | 2008-05-12 | 2008-05-19 至 2014-03-01 | 24 | [深圳市国资委转载](https://gzw.sz.gov.cn/zwgk/zcfgjzcjd/zcjd/content/post_4695759.html) |
| 公司法解释（二） | 2014-02-20 | 2014-03-01 至 2021-01-01 | 24 | [最高人民法院法释〔2014〕2号及重刊](https://www.court.gov.cn/zixun/xiangqing/6135.html) |
| 公司法解释（二） | 2020-12-29 | 2021-01-01 起 | 24 | [最高人民法院法释〔2020〕18号及重刊](https://www.court.gov.cn/fabu/xiangqing/282631.html) |
| 公司法解释（三） | 2011-01-27 | 2011-02-16 至 2014-03-01 | 29 | [中央纪委国家监委驻生态环境部纪检监察组转载](https://jjjcz.mee.gov.cn/djfg/gjflfg/sfjs/201101/t20110101_445441.html) |
| 公司法解释（三） | 2014-02-20 | 2014-03-01 至 2021-01-01 | 28 | [最高人民法院法释〔2014〕2号及重刊](https://www.court.gov.cn/zixun/xiangqing/6135.html) |
| 公司法解释（三） | 2020-12-29 | 2021-01-01 起 | 28 | [最高人民法院法释〔2020〕18号及重刊](https://www.court.gov.cn/fabu/xiangqing/282631.html) |
| 公司法解释（四） | 2017-08-25 | 2017-09-01 至 2021-01-01 | 27 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/57402.html) |
| 公司法解释（四） | 2020-12-29 | 2021-01-01 起 | 27 | [最高人民法院法释〔2020〕18号及重刊](https://www.court.gov.cn/fabu/xiangqing/282631.html) |
| 公司法解释（五） | 2019-04-28 | 2019-04-29 至 2021-01-01 | 6 | [最高人民法院](https://www.court.gov.cn/fabu/xiangqing/155292.html) |
| 公司法解释（五） | 2020-12-29 | 2021-01-01 起 | 6 | [最高人民法院法释〔2020〕18号及重刊](https://www.court.gov.cn/fabu/xiangqing/282631.html) |
| 公司法时间效力规定 | 2024-06-29 | 2024-07-01 起 | 8 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/436481.html) |
| 民法典总则编解释 | 2022-02-24 | 2022-03-01 起 | 39 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/347221.html) |
| 物权编解释（一） | 2020-12-29 | 2021-01-01 起 | 21 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/282101.html) |
| 继承编解释（一） | 2020-12-29 | 2021-01-01 起 | 45 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/282091.html) |
| 侵权责任编解释（一） | 2024-09-25 | 2024-09-27 起 | 26 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/443891.html) |
| 婚姻家庭编解释（二） | 2025-01-15 | 2025-02-01 起 | 23 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/452771.html) |
| 民法典时间效力规定 | 2020-12-29 | 2021-01-01 起 | 28 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/282051.html) |
| 劳动争议解释（一）历史版 | 2020-12-29 | 2021-01-01 至 2025-09-01 | 54 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/282121.html) |
| 劳动争议解释（二） | 2025-07-31 | 2025-09-01 起 | 21 | [最高人民法院](https://www.court.gov.cn/zixun/xiangqing/472691.html) |

### 版本和条款衔接

- 公司法解释（一）沿用 2014 年修正本，解释（二）至（五）沿用 2020 年修正本。最高人民法院民二庭说明，旧释与 2024 年 7 月 1 日起施行的公司法不冲突时可继续适用，有冲突时适用公司法。数据库保存各版原文所引条号。2025 年 9 月 30 日公开的公司法配套司法解释仍可查到征求意见公告，本轮检索未见其正式公布。 [衔接答问](https://www.court.gov.cn/zixun/xiangqing/438551.html) [征求意见公告](https://www.court.gov.cn/zixun/xiangqing/477881.html)
- 法释〔2014〕2号删去公司法解释（三）第十二条原第（一）项，原第（二）至（五）项成为第（一）至（四）项。原第十五条删除后，原第十六至二十九条依次成为第十五至二十八条，各版均用官方文本的条号。解释（二）第十八条第二款在 2008 年政府转载用“帐册”，2014 年和 2020 年重刊用“账册”，逐版照录。 [2014 年修正决定](https://www.court.gov.cn/zixun/xiangqing/6135.html) [2008 年政府转载](https://gzw.sz.gov.cn/zwgk/zcfgjzcjd/zcjd/content/post_4695759.html)
- 法释〔2024〕15号自 2024 年 12 月 24 日施行，其规定与公司法时间效力规定第四条第（一）项的溯及规则相冲突，自批复施行后该项不再适用。该规定的完整公布文本及条号保持可查，法规及第四条的备注列明影响范围和批复链接。确定性核引的版本状态按整部解释计算，项级适用结论仍须查看批复。 [最高人民法院批复](https://www.court.gov.cn/zixun/xiangqing/450831.html)
- 劳动争议解释（一）原始公布版含第三十二条原第一、第二款。2025 年 9 月 1 日起，原第一款废止，由此前已接入的款号映射保留原第二款。原始版和现行汇编共用真实公布日，按日期选择可以区分，显式只写“2020 年版”可能需进一步核对。 [解释（一）](https://www.court.gov.cn/zixun/xiangqing/282121.html) [解释（二）第二十一条](https://www.court.gov.cn/zixun/xiangqing/472691.html)
- 在最高人民法院公开目录和官方站点检索了人格权编同名解释及物权、继承、侵权责任三编的解释（二），本轮未核实此类独立正式文本。民法典编名解释的收录范围以已核到的正式全文为准。 [司法解释发布目录](https://www.court.gov.cn/fabu/gengduo/16.html)

### 校验结果

- 从官方 HTML 提取正文，使用 `scripts/lexorder-statutes/import-statute.mjs` 分条和生成哈希。核对了全部 500 条的条号、段落、分项、原文首尾、逐条 draft 状态和来源，以及 21 个版本的索引一致性、施行区间和 SHA-256。公司法解释（二）2020 年版本另与另一政府网站全文交叉核对。 [兴隆台区人民政府转载](https://www.xlt.gov.cn/2021_09/01_16/content-336905.html)
- 随包读取器成功读取全部 75 个版本，定向验证了 21 个新增版本的末条、公司法解释和劳动争议解释九处版本边界。劳动争议解释（一）第三十二条原第一款在废止前匹配原文，废止后引用同一旧文可找到历史版并提示废止，原第二款现行核引正确。
- Bun 定向执行 `apps/server/src/lexorder/cite-check/statutes.test.ts` 和 `apps/server/src/lexorder/cite-check/statutes-tests-b.test.ts`，共 38 项通过。
