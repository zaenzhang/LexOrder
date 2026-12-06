# 律迹中文使用说明站点

用 VitePress 把 `docs/user-guide-zh/` 下的 Markdown 生成为带侧边目录和中文搜索的文档站。文档内容只改 `docs/user-guide-zh/`，这里只放站点配置。

```bash
cd docs-site
pnpm install
pnpm dev        # 本地预览，浏览器打开终端显示的地址
pnpm build      # 生成静态站点到 .vitepress/dist/
```

发布到 GitHub Pages 等子路径时，构建前设置 `DOCS_BASE`，例如 `DOCS_BASE=/Lexorder-lw/ pnpm build`。
