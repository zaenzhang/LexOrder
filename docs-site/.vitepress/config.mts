import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vitepress";

const vueDir = dirname(createRequire(import.meta.url).resolve("vue/package.json"));

const manualNavigation = JSON.parse(
  readFileSync(new URL("../../docs/user-guide-zh/navigation.json", import.meta.url), "utf8"),
);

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
    nav: manualNavigation.nav,
    sidebar: manualNavigation.sidebar,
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
