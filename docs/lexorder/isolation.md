# Lexorder 桌面版隔离

在仓库根目录运行 `pnpm dev`，开发窗口和 Windows 任务栏使用 **Lexorder - Dev**。正式版名为 **Lexorder**。安装包配置位于 `apps/desktop/electron-builder.lexorder.yml`，可用 `pnpm --filter @legalwork/desktop package:lexorder` 生成本地未签名安装包。安装包注册 `lexorder://`，桌面进程也接受传给它的旧 `legalwork://` 和 `legalwork-dev://` 链接。系统会把旧协议链接交给该协议当前注册的应用。

## 数据目录

已有当前源码对应、通过完整校验的生产 OpenCode 运行时，可在开发窗口中显式复用：`pnpm --filter @legalwork/desktop dev:electron -- --engine-mode production`。这只选择基础 OpenCode 运行时，窗口仍使用开发模式和开发数据目录，不会打包，也不改变律迹 Rust 插件。设置 `LEGALWORK_ELECTRON_SKIP_SHARED_PREPARE=1` 时仍会按所选模式校验准备产物；须先构建 Actaport 和邮件 MCP。没有对应准备产物时按错误提示准备，启动器不会跳过校验。

| 数据 | Windows 开发版 | Windows 正式版 |
| --- | --- | --- |
| Electron 用户数据 | `%APPDATA%\com.lexorder.app.dev` | `%APPDATA%\com.lexorder.app` |
| 服务端配置、环境变量存储和 OCR 等支持数据 | `%APPDATA%\lexorder-dev` | `%APPDATA%\lexorder` |
| 应用内新建案件 | `%LOCALAPPDATA%\com.lexorder.app.dev\Projects` | `%LOCALAPPDATA%\com.lexorder.app\Projects` |
| 编排器状态和审计 | `%USERPROFILE%\.lexorder\lexorder-orchestrator-dev` | `%USERPROFILE%\.lexorder\lexorder-orchestrator` |

Linux 和 macOS 的服务端配置默认在 `~/.config/lexorder`（开发版为 `~/.config/lexorder-dev`），遵循 `XDG_CONFIG_HOME`。设置了 `LEGALWORK_ELECTRON_USERDATA` 的独立配置档，服务端配置和环境变量存储放在该目录下的 `lexorder-config`，不与正式版或开发版共用。应用内新建案件在 Linux 的 `$XDG_DATA_HOME/<appId>/Projects`（默认 `~/.local/share`）或 macOS 的 `~/Library/Application Support/<appId>/Projects`。

可以分别设置 `LEGALWORK_SERVER_CONFIG`、`LEGALWORK_ENV_STORE`、`LEGALWORK_PROJECT_DATA_DIR` 和 `LEGALWORK_DATA_DIR` 指向自己的位置。案件目录必须是绝对路径。应用名称和标识仍可通过 `LEGALWORK_ELECTRON_APP_NAME`、`LEGALWORK_ELECTRON_APP_IDENTIFIER` 显式指定。开发启动器的旧上游默认编排器路径会换成 Lexorder 路径。

## 更新源

安装包默认没有自动更新源，设置中的检查更新显示不可用。配置更新源后，安装版读取对应平台的更新清单。开发版始终保持自动更新不可用。

可以在 PowerShell 中用以下方式为本次启动设置环境变量。

```powershell
$env:LEXORDER_UPDATE_FEED_URL = 'https://updates.example.com/lexorder'
$env:LEXORDER_RELEASE_REPOSITORY = 'your-org/your-repo'
```

- `LEXORDER_UPDATE_FEED_URL` 指向包含更新清单的目录。Windows x64 的清单名为 `latest.yml`，ARM64 为 `latest-arm64.yml`。仅配置这个变量时，更新检查直接读取该目录。
- `LEXORDER_RELEASE_REPOSITORY` 为可选的 GitHub `owner/repo`。配置后，发布页、版本元数据和 GitHub 回退地址使用此仓库，资产匹配 `lexorder-<os>-<arch>-<version>` 前缀。此变量本身不启用自动更新。
- 两个变量都为空时，架构下载不发出请求并返回不可用；仅配置更新目录时不会回退上游 GitHub。安装包叠加配置不指定发布源，运行时变量负责选择更新地址。发布页按钮使用同一发行配置，没有发行仓库时保持不可用。

独立发行准备入口为 `node scripts/release/lexorder-release.mjs --tag v<实际版本> --assets-dir <产物目录>`。加 `--package` 会先调用既有 `package:lexorder` 生成本地包；随后只为实际匹配版本的 Lexorder 资产生成 `SHA256SUMS`、`LEXORDER-RELEASE.md` 和 `lexorder-release.json`。此脚本不发布 release、不触发上游工作流、不配置签名。配置了真实发行仓库时，正文链接才使用该仓库；未配置时仅列实际文件名。

源码归属固定记录为 `zaenzhang/LexOrder`，同时写入桌面包与发行元数据。源码仓库地址和安装包下载源分别配置；源码公开不会自动启用更新或宣称已有可下载的安装器。

Windows x64 本地试用使用 `node scripts/lexorder/package-trial.mjs --version 0.1.0-trial.3`。每次出包显式选择版本，保留已有交付；仅核验生产引擎和 Bun 输入时加 `--prepare-only`。完整命令执行三端类型检查和现有生产构建，再以 `--publish never` 打包。版本不会改写工作区 `package.json`；安装器通过构建参数获得该版本。产物、摘要和源码状态记录见 [本地发行](release.md)。

## 订阅与遥测

订阅和遥测开关在 `packages/types/src/lexorder-flags.ts` 中定义，默认均为关闭。默认构建直接开放助手和转写功能，界面隐藏订阅、升级和遥测同意选项，遥测密钥为空。

## 手工带入旧案件

首次启动会使用新的数据目录。建在自选目录的案件直接通过 **打开已有文件夹** 加回，案件目录内的 `.legalwork/` 保留。可在新配置里重新填写模型密钥并下载 OCR 模型。

如需带入旧开发版的应用内案件，先退出两个应用，再把要保留的案件文件夹从 `%LOCALAPPDATA%\com.eigenweltlabs.legalwork.dev\Projects` 复制到新的 `Projects`，随后从新位置打开。保留完整测试环境时，还可分别复制下列旧目录中的所需文件到上表对应位置：

- `%APPDATA%\com.eigenweltlabs.legalwork.dev`
- `%APPDATA%\legalwork`
- `%USERPROFILE%\.legalwork\legalwork-orchestrator-dev`

复制 `server.json` 时检查其中记录的案件绝对路径，指向旧 `Projects` 的条目需要改为新副本，或者用 **打开已有文件夹** 从新位置重新登记。
