# 从源码运行和构建

日常使用不需要编译：到 [Releases](https://github.com/zaenzhang/LexOrder/releases/latest) 下载对应系统的安装包即可。这一页写给想改代码或自己打包的人。English: [build-from-source.en.md](build-from-source.en.md).

准备 Node.js（版本见 [.nvmrc](../../.nvmrc)）、pnpm（版本见 [package.json](../../package.json)）与 Bun。当前 CI 使用 Bun 1.4.4。桌面运行时和平台依赖的准备方式见[开发与打包](isolation.md)及[受保护执行环境](../security/agent-sandbox.md#build-and-verify)。

~~~bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install   # 同时准备 lexorder-law-data 的办案资料；之后可单独运行 pnpm law-data:prepare
pnpm dev
~~~

`pnpm dev` 启动 Electron 开发版；仅启动网页界面使用 `pnpm dev:ui`。

## 给开发者：目录结构与常用检查

| 目录 | 职责 |
| --- | --- |
| `apps/app` | 案件、会话与设置等前端界面 |
| `apps/desktop` | Electron 桌面集成与打包 |
| `apps/server` | 服务端、工作流、文档处理与工具 API |
| `packages/types` | 共享类型与契约 |
| `docs/user-guide-zh` / `docs/user-guide` | 中文与英文使用手册 |
| `docs-site` | 中文文档站的构建与发布配置 |

架构和三个仓库之间的接口见 [docs/lexorder/architecture.md](architecture.md)。

按改动范围运行相关检查：

~~~bash
pnpm typecheck
pnpm docs:generate
pnpm docs:check
~~~

桌面构建与服务端测试按对应包的脚本和 [AGENTS.md](../../AGENTS.md) 执行。更新文档站时，在 `docs-site` 中运行 `pnpm install --frozen-lockfile` 和 `pnpm build`。
