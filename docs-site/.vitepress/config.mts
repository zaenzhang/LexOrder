import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vitepress";

const vueDir = dirname(createRequire(import.meta.url).resolve("vue/package.json"));

const item = (text: string, file: string) => ({ text, link: `/${file}` });

export default defineConfig({
  lang: "zh-CN",
  title: "律迹使用说明",
  description: "律迹（Lexorder）中文使用说明",
  // The Markdown sources stay in docs/user-guide-zh; this folder only holds the site setup.
  srcDir: "../docs/user-guide-zh",
  rewrites: { "README.md": "index.md" },
  cleanUrls: true,
  // Some pages link to repository files (JSON inventories, source data) that are not part of the site.
  ignoreDeadLinks: true,
  base: process.env.DOCS_BASE ?? "/",
  // Pages live outside this folder, so resolve Vue from here and allow serving the sibling docs folder.
  vite: { resolve: { alias: [
    { find: /^vue\/server-renderer$/, replacement: `${vueDir}/server-renderer` },
    { find: /^vue$/, replacement: vueDir },
  ] }, server: { fs: { allow: [".."] } } },
  themeConfig: {
    nav: [
      { text: "快速上手", link: "/00-quick-start" },
      { text: "左侧导航", link: "/00-sidebar" },
      { text: "完整目录", link: "/lw-index" },
    ],
    sidebar: [
      { text: "新手先看", items: [item("总目录", ""), item("快速上手：一个案子从头到尾", "00-quick-start"), item("左侧导航逐项说明", "00-sidebar"), item("入门设置", "lw-getting-started"), item("界面地图", "lw-screens")] },
      { text: "国内版功能", items: [
        item("案件法域、案件信息和法条", "01-jurisdiction"), item("国内模型与模型下载", "02-models"), item("期限与费用计算", "03-deadlines"),
        item("证据目录与 PDF 合订本", "04-evidence"), item("起草中文法律文书", "05-drafting"), item("中文审阅与国内检索", "06-reviews-research"),
        item("核对引文", "07-cite-check"), item("法院短信、送达和快递", "08-sms-service"), item("案件台账、今日和动态", "09-ledger-watch"),
        item("大陆案件工具一览", "lw-lexorder-mainland"), item("证据目录（详细）", "lw-evidence-catalog"),
      ] },
      { text: "办案日常", items: [
        item("项目与共享", "lw-projects-sharing"), item("工作区与会话", "lw-workspaces-chats"), item("文件与文档编辑器", "lw-files-documents"),
        item("任务与收件", "lw-tasks-intake"), item("日历与期限", "lw-calendar"), item("定时任务", "lw-scheduled-tasks"),
        item("表格审阅", "lw-reviews"), item("仪表板与报告", "lw-dashboards"), item("你的助手", "lw-assistant"),
      ] },
      { text: "律所管理", items: [item("后台：案件、客户、人员、机构", "lw-back-office"), item("工时记录与账单", "lw-time-tracking"), item("Wiki 与律所知识库", "lw-wiki"), item("技能与工作流", "lw-skills-workflows"), item("评测", "lw-evaluations")] },
      { text: "录音与 Office", items: [item("录音、听写与语音模式", "lw-audio"), item("录音设置", "lw-recorder-settings"), item("Office 加载项", "lw-office-addins")] },
      { text: "设置与连接", items: [
        item("模型与 Fusion", "lw-models-fusion"), item("设置与隐私", "lw-settings-privacy"), item("集成", "lw-integrations"),
        item("已连接的存储", "lw-connected-storage"), item("邮箱", "lw-email"), item("本地化和界面标签", "lw-localization"),
      ] },
      { text: "其他", items: [item("功能可用性", "lw-feature-availability"), item("故障排除", "lw-troubleshooting"), item("完整手册目录", "lw-index")] },
    ],
    search: {
      provider: "local",
      options: {
        translations: {
          button: { buttonText: "搜索", buttonAriaLabel: "搜索" },
          modal: { noResultsText: "没有找到", resetButtonTitle: "清除", footer: { selectText: "选择", navigateText: "切换", closeText: "关闭" } },
        },
      },
    },
    outline: { level: [2, 3], label: "本页目录" },
    docFooter: { prev: "上一篇", next: "下一篇" },
    darkModeSwitchLabel: "外观",
    sidebarMenuLabel: "目录",
    returnToTopLabel: "回到顶部",
  },
});
