# 律迹中文使用说明站点

用 VitePress 把 `docs/user-guide-zh/` 下的 Markdown 生成为带侧边目录和中文搜索的文档站。文档内容只改 `docs/user-guide-zh/`，这里只放站点配置。

线上地址：<https://zaenzhang.github.io/LexOrder/docs/>。

## 本地预览

```bash
cd docs-site
pnpm install --frozen-lockfile
pnpm dev        # 本地预览，浏览器打开终端显示的地址
pnpm build      # 生成静态站点到 .vitepress/dist/
```

构建与预览同一个 GitHub Pages 子路径时，两条命令都要使用相同的 `DOCS_BASE`。PowerShell 示例：

```powershell
$env:DOCS_BASE = '/LexOrder/'
pnpm build
pnpm preview
```

不设置 `DOCS_BASE` 时按域名根路径 `/` 构建和预览。构建会检查站内链接；不要使用 `ignoreDeadLinks: true` 隐藏断链。

## GitHub Pages 发布

仓库的 **Settings > Pages > Build and deployment > Source** 使用 **GitHub Actions**。发布流程见 [docs-pages.yml](../.github/workflows/docs-pages.yml)：

- 向 `main` 推送 `docs/user-guide-zh/`、`docs-site/` 或该工作流的修改时，自动构建并发布。
- 也可在 **Actions > Publish LexOrder documentation > Run workflow** 手动运行，分支选择 `main`。
- 构建只安装文档站依赖，使用锁文件和仓库名对应的子路径；发布产物仅包含生成的静态文档。
- 失败时查看该次运行的 **build** 或 **deploy** 日志。部署成功后检查首页、章节直接访问、中文搜索和手机目录。

正文随开发版更新，功能状态以各章的前提条件和安装版本为准。发布前检查内容，只使用合成示例；截图与录屏遵守仓库 [AGENTS.md](../AGENTS.md) 中的逐份批准要求。
