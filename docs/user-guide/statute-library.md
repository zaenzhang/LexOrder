# Statute library / 法规库

Open **Settings → Statute library (法规库) → Lexorder data packs (律迹数据包)**. The 75 bundled statutes remain available offline. The card lists the packs of the latest release of [zaenzhang/lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) with their download size:

- **National laws and regulations (全国性法律法规)**: laws, legal interpretations, administrative and supervisory regulations, judicial interpretations and documents, and departmental rules, including historical versions.
- **Cases (案例)**: reference cases from the People's Court Case Database, guiding cases, gazette cases and typical cases.
- **Reference tables (参考表)**: holidays, administrative divisions, causes of action, courts, arbitration institutions and similar tables. They are stored for later features.
- **Local regulations (地方性法规)**: one pack per province. Expand the list to see each province.

Choose **Install (安装)** on a pack. The server downloads it, checks it against the SHA-256 digest in the release's `catalog.json`, then builds a full-text index on your computer. The progress bar shows **Downloading (正在下载)**, **Checking the digest (正在核对校验值)** and **Building the full-text index (正在建全文索引)**; the national pack takes about half a minute after the download. A pack that does not match its digest is not installed, and the previous version stays in use. **Cancel (取消)** stops a running download. **Check for updates (检查更新)** reloads the catalog; packs with a newer version show **Update (更新)**. **Delete (删除)** removes a pack; bundled statutes remain.

For local regulations, tick **Usual practice region (常用办案地区)** on the provinces where you work. Those provinces, and the provinces of the courts set in your matters, are marked **Suggested (建议安装)**; **Install N suggested regions (安装建议的 N 个地区)** installs them at once. When your practice region is mainland China and the national pack is installed, suggested provinces also install automatically after you save your practice region and when the server starts.

The data is compiled from public sources such as the National Database of Laws and Regulations; the data repository's README lists each source and its license. Imported text is labeled **Open source data (开源数据)**. This label does not mean it has been independently verified. The source's own status is shown next to it: **Amended (已修改)**, **Repealed (已废止)** and **Not yet in force (尚未生效)** appear as a red label, and lookups add a note to confirm the version should still be cited.

Documents without article numbers, such as replies (批复), decisions and notices, can be looked up by name; the result shows the whole text. In citation checks such a document is found by its name, the article column shows that it has no article numbers, and quotations are checked against the whole text.

**Import from local files (older formats) (从本地文件导入（旧格式）)** keeps the earlier cards for archives you already have: **Lexorder law data (律迹数据源)** accepts the repository's earlier ZIP or tar.gz, and **LawRefBook/Laws raw Markdown (LawRefBook/Laws 原始 Markdown)** accepts a repository ZIP or, with **Import local folder (从本地文件夹导入)**, its extracted root folder. Libraries imported earlier stay installed and keep working; installed packs take precedence over them for the same law and publication date. Amendments and decisions that number their items 一、二、 instead of articles are listed under **files are not article-structured and were skipped (个文件不是条文结构，已跳过)**; expand **files could not be parsed (个文件未能解析)** to inspect real failures.

Statute lookup, short quotation verification and matter citation checks read installed and bundled versions. For the same law and publication date, bundled text takes precedence, then installed packs, then older imports of Lexorder law data and LawRefBook. The query's **asOf** date, or the matter's check date, selects historical versions. Outside a matter, lookups use the libraries of your practice region, and "today" is taken in that region's time zone; inside a matter they follow the matter's jurisdictions. Result source labels are **Bundled (内置)**, **Open source data (开源数据)** and **Verified (已核验)**; they are informational and do not restrict use. Some source files state only a publication date. Those versions show **Effective date not stated; ordered by publication date (施行日期未标明，按公布日期排序)** next to the source label, citations read "X 公布，施行日期未在数据源标明", and results add a note to check the actual effective date because old and new versions may overlap around that date.

The existing **External statute directory (外部法规目录)** accepts a server-side absolute directory containing the app's statute JSON files and `index.json`. It supplements individual lookups. Leave it empty to use bundled and downloaded data.

## Find a statute / 查法条

To read an article, open **Wiki → Legal resources (法律资料) → Find a statute (查法条)**. Type the statute's name or short name followed by the article, for example `民法典 577` or `民法典第五百七十七条`, and choose **Find (查找)**. The article appears with its source label and, where the source states one, its validity.

To search by keyword, type the words, for example `违约责任`; several words separated by spaces must all appear in the same article. Matching articles are grouped by statute. With a statute pack installed, the search covers the installed packs, including historical versions. Without one, it covers the current statutes bundled with the app. When nothing is found, try another keyword or choose **Go to settings to download (去设置下载)** to install the national pack.

Once a regional pack is installed, a **Scope (范围)** list appears next to the search box: choose **All (全部)**, **National laws and regulations (全国性法律法规)** or one province or city to search only its local regulations. Statutes bundled with the app count as national.

To find a statute by name, type only its name or short name, for example `民法典`. Statutes whose name matches are listed first, each with its level, region, validity (现行有效, 历史版本 or 尚未施行) and publication date.

To read a whole statute, choose **Read the whole statute (查看整部法律)** next to a listed statute, a keyword hit or a single article. The reader shows a **Contents (目录)** list. For statutes from an installed pack it is grouped by 编, 分编, 章 and 节; choose a heading to expand its articles, and the headings also appear in the text. Statutes bundled with the app have no recorded headings unless the national pack contains the same version; otherwise the list shows headings found in the text, or the article numbers. Choose an entry to jump to it; the article you opened is highlighted. **Copy citation (复制引用)** copies a citation such as 《中华人民共和国民法典》第五百七十七条 for the highlighted article. Choose **Back to results (返回搜索结果)** to return to the search.

If the data pack card in **Settings → Statute library** shows that the pack status could not be read, choose **Refresh (刷新)**; if it still fails, restart Lexorder.

## Case library / 案例库

Install the **Cases (案例)** pack under **Lexorder data packs (律迹数据包)**. Cases imported earlier under **Import from local files (older formats)** stay available until the pack is installed.

To read cases, open **Wiki → Legal resources (法律资料) → Case library (案例库)**. Filter by category, case type, court or region and judgment year, or search the full text, including holdings, keywords, case numbers, courts and every paragraph. Select a case to read its holding first, then its sections with paragraph numbers. Select a related statute to open that article; **N related cases (关联案例 N 篇)** lists the cases citing it. If nothing is installed, the page offers **Go to settings to download (去设置下载)**. In matter chats the assistant can also search and read downloaded cases. In the citation workbench, a statute from the library shows **N related cases (关联案例 N 篇)** under **Sources (法源)** once the case library is downloaded; selecting it opens the case library filtered to that article.
