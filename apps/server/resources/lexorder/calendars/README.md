# 中国内地节假日历

这些日历覆盖 2025 至 2027 年，各年数据均标为 `draft`。`holidays` 逐日记录年度通知列出的放假或调休日期，包含这些区间里的周末。`workdays` 逐日记录通知指定上班的调休日期。其余日期按周一至周五工作、周六和周日休息处理。

| 年份 | 休息日 | 补班日 | 国务院办公厅通知 |
| --- | ---: | ---: | --- |
| 2025 | 28 | 5 | 国办发明电〔2024〕12号，2024-11-12 发布。[中国政府网](https://www.gov.cn/zhengce/content/202411/content_6986382.htm) · [国家林业和草原局转载](https://www.forestry.gov.cn/c/www/szxx/594663.jhtml) |
| 2026 | 33 | 6 | 国办发明电〔2025〕7号，2025-11-04 发布。[中国政府网](https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm) · [北京市人民政府转载](https://www.beijing.gov.cn/zhengce/zhengcefagui/202511/t20251104_4258873.html) |
| 2027 | 29 | 5 | 国办发明电〔2026〕10号，2026-11-05 发布。[中国政府网繁体版](https://big5.www.gov.cn/gate/big5/www.gov.cn/zhengce/content/202611/content_7085101.htm) · [武汉市东西湖区人民政府转载](https://www.dxh.gov.cn/ZWGK/zc_zwgk/ZFWJ/TZGG/202611/t20261106_2875104.shtml) |

2025 和 2026 年由本仓库中国内地法域档案 0.1.4 的 [`periods.toml`](../jurisdictions/cn-mainland/periods.toml) 日历段转录，逐日核对两份官方通知，共 61 个休息日、11 个补班日。旧仓库未获读取权限。2027 年按年度通知录入，查到的中国政府网正文页面编号为 `content_7085101`，任务单提供的 `content_7085102` 未找到对应正文。

期间按公历日、月、年累计，日历用于判断名义届满日和后续顺延日。若其中需要判断的日期在年度覆盖之外，结果保留原名义届满日并提示人工核对。期间起算及届满顺延依据《中华人民共和国民事诉讼法》第八十五条。月、年的对应日及月末口径参照《中华人民共和国民法典》第二百零二条。[最高人民法院知识产权法庭](https://ipc.court.gov.cn/zh-cn/news/view-6231.html) · [国家统计局](https://www.stats.gov.cn/gk/tjfg/xgfxfg/202503/t20250312_1958939.html)
