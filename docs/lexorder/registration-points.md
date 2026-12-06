# Lexorder 上游文件接入点

## 0A 第一步 · 独立发行

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/main.mjs:1` | 1 | 先加载发行配置，使应用标识读取到 Lexorder 默认值。 |
| `apps/desktop/electron/main.mjs:188` | 1 | 系统协议使用 Lexorder 名称。 |
| `apps/desktop/electron/main.mjs:1070` | 1 | 接收 Lexorder 深链接并保留旧协议入口。 |
| `apps/desktop/scripts/electron-dev.mjs:11` | 2 | 在准备 macOS 开发包和启动子进程前应用开发身份及路径。 |
| `apps/desktop/electron/updater.mjs:7` | 1 | 读取发行配置。 |
| `apps/desktop/electron/updater.mjs:383` | 1 | 更新源为空时返回现有的不可用状态。 |
| `apps/desktop/package.json:18` | 1 | 使用叠加配置生成本地包。 |

## 0A 第二步 · 更新源配置

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/updater.mjs:38` | 1 | Alpha 使用配置的更新源。 |
| `apps/desktop/electron/updater.mjs:57` | 1 | 覆盖 stable 和 prerelease 的主地址。 |
| `apps/desktop/electron/updater.mjs:60` | 4 | 计算 GitHub 回退地址并识别仅设置更新目录的情况。 |
| `apps/desktop/electron/updater.mjs:72` | 1 | 覆盖 stable 和 prerelease 的回退地址。 |
| `apps/desktop/electron/updater.mjs:159` | 3 | 只有更新目录时直接读清单。 |
| `apps/desktop/electron/updater.mjs:173` | 2 | 优先使用配置地址并合并重复 URL。 |
| `apps/desktop/electron/updater.mjs:183` | 1 | 保留最后一个下载源的失败结果。 |
| `apps/desktop/electron/updater.mjs:204` | 2 | 同一目录只检查一次。 |
| `apps/desktop/electron/updater.mjs:480` | 1 | 只有更新目录时省去额外的 GitHub 重试。 |
| `apps/desktop/electron/updater.mjs:533` | 1 | 下载失败沿用所配置的更新源。 |
| `apps/desktop/electron/release-feeds.mjs:2` | 1 | 读取 GitHub 仓库设置。 |
| `apps/desktop/electron/release-feeds.mjs:4` | 2 | 选择 GitHub 仓库和安装包名前缀。 |
| `apps/desktop/electron/release-feeds.mjs:41` | 3 | 在不同平台上使用所选前缀。 |
| `apps/desktop/electron/release-feeds.mjs:80` | 1 | 原数字仓库路径只用于上游默认仓库。 |
| `apps/desktop/electron/release-feeds.mjs:92` | 2 | 配置仓库的分页保持相同仓库地址。 |
| `apps/desktop/electron/main.mjs:63` | 1 | 与发布元数据共用仓库设置。 |
| `apps/desktop/electron/main.mjs:204` | 1 | 架构不匹配的发布页跟随仓库设置。 |
| `apps/desktop/electron/main.mjs:3131` | 1 | 架构下载只读取一次相同的源。 |
