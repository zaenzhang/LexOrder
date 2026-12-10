# 律迹官网

官网保存在项目的 `website/`，独立于聊天产物目录。当前版本以 2026-12-08 恢复的原网页为基础：保留原布局、动画、图片与交互，在原有段落和卡片中更新项目介绍、缩短长文案，并增加英文和现有文档入口。

中英文文案统一采用专业、简洁的产品说明，突出中文法律实务的深度本地化、按案件切换法域、插件与 MCP 扩展，以及面向授权客户端的服务端 HTTP API。法域设置不代表全部地区已提供完整规则；API 说明不代表已提供托管服务。功能卡片分别链接到上手、法域、案件工具、插件连接及服务端 API 文档，英文版明确标注仍为中文的法域指南。

## 本地预览

在项目根目录运行（需要 Node.js、pnpm 和 Python 3）：

```powershell
pnpm --dir website build
pnpm --dir website dev
```

- 中文：[http://127.0.0.1:49355/](http://127.0.0.1:49355/)
- English：[http://127.0.0.1:49355/en.html](http://127.0.0.1:49355/en.html)
- 也可以在此目录执行 `./start-preview.ps1`。预览只监听本机，按 Ctrl+C 停止。

这些地址是本机预览。

## 发布

合并到 `main` 后，`.github/workflows/docs-pages.yml` 把官网发布到 <https://zaenzhang.github.io/LexOrder/>，使用文档发布到 <https://zaenzhang.github.io/LexOrder/docs/>。发布内容只有 `index.html`、`en.html`、`lexorder-framer.css` 和 `assets/`。

## 修改文案与翻译

- `lexorder.html` 是中文首页源文件，包含原 Framer 导出的结构；只在需要的位置修改文字和链接。
- `i18n/page.en.json` 翻译页面文字和可访问性标签；`i18n/runtime.en.json` 翻译示例与弹窗脚本中的文字；`i18n/links.en.json` 映射英文文档链接。
- `pnpm --dir website build` 运行标准库脚本 `localize.py`，生成中文入口 `index.html`、英文 `en.html` 及三个 `*.en.js`。不要直接编辑这些生成文件。缺少翻译或遗留无用翻译键时，构建会失败。
- `assets/site/languages.css` 只补充语言按钮和英文排版；`language-link.js` 在切换语言时保留查询参数和当前段落。

原 `lexorder-framer.css`、`assets/lenis-1.1.9.js`、`assets/site/{home.css,site.css,motion.js,smooth-scroll.js,shell.js,case-demo.js,workflow-demo.js}` 与恢复副本逐字节一致。不要为修改文案重建页面或替换这些动画和交互逻辑。

## 项目与使用文档

页面中的导航、功能卡片和页脚链接到现有文档：

- 中文：[律迹使用文档](https://zaenzhang.github.io/LexOrder/docs/)，包含上手、证据、审阅、办案工具、技能工作流及集成。
- English：[User guide](https://github.com/zaenzhang/LexOrder/blob/main/docs/user-guide/index.md)，按远端实际存在的英文页面链接，不代表全部中文办案主题均有英文译本。
- 安装与平台：[品牌与分发说明](https://github.com/zaenzhang/LexOrder/blob/main/docs/lexorder/brand-and-distribution.md)。下载弹窗以该说明为准。

站内所有案件、材料和流程演示均为模拟，不代表已接入真实模型或完整自动办理能力。模型和连接器的数据访问依赖各自配置，本地工作台不代表全部功能离线。

## 验证与恢复来源

2026-12-08 使用现有 Chromium 和 Playwright 验证中英文入口、四个模拟案卷及原文切换、工作流插入/移除、模板切换、语言切换、下载弹窗、移动导航，以及入场、视差、逐字显现和雕像组合动画。1440、1024、390、320 像素宽度均无页面横向溢出，控制台与本地资源无错误。截图只用于本地检查，不纳入网站或交付包。

原 `guide.html`、证据页专用样式和模块化构建源仍未找回；当前主页文档入口已改为可用的项目文档，不依赖这些缺失页面。

模板媒体和第三方库继续适用各自原许可。
