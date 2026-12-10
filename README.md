<a id="readme-top"></a>

<p align="center">
  <img src="media/luji-app-icon.png" alt="律迹 / Lexorder 标志" width="88" height="88">
</p>

<h1 align="center">开源法律 AI 工作台</h1>

<p align="center">
  <strong>围绕案件，把材料变成可复核的工作成果。</strong><br>
  本地优先 · 自选模型 · 多法域 · 插件与 MCP · 可接入 WorkBuddy 等助手
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173C47?style=flat-square&labelColor=263238" alt="MIT License"></a>
  <a href="https://github.com/zaenzhang/LexOrder/actions/workflows/docs-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/zaenzhang/LexOrder/docs-pages.yml?branch=main&style=flat-square&label=docs&labelColor=263238" alt="Documentation deployment status"></a>
  <a href="#开始使用"><img src="https://img.shields.io/badge/status-developer_preview-BA894A?style=flat-square&labelColor=263238" alt="Developer preview"></a>
  <a href="https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows"><img src="https://img.shields.io/badge/extend-skills_%2B_MCP-497E78?style=flat-square&labelColor=263238" alt="Skills and MCP extensions"></a>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://zaenzhang.github.io/LexOrder/docs/"><strong>使用手册</strong></a> ·
  <a href="https://zaenzhang.github.io/LexOrder/docs/00-quick-start">快速上手</a> ·
  <a href="#本地开发">从源码运行</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/issues">反馈与建议</a>
</p>

---

**LexOrder（律迹）** 是面向法律工作者的桌面工作台。把案件材料、对话、证据、文书和办理记录放进同一个项目，在需要时调用你选择的模型与工具，并回到原始材料检查结果。

它基于 [LegalWork](https://github.com/eigenweltlabs/legalwork) 与 OpenCode 的能力构建，提供面向中文办案场景的工作入口，也支持通过技能、工作流、插件和 MCP 连接器扩展。

## 围绕一个案件完成工作

<p align="center">
  <strong>案件材料</strong> → <strong>证据整理</strong> → <strong>审阅与起草</strong> → <strong>引文核对</strong> → <strong>导出留档</strong>
</p>

从其中任何一步开始，按案件需要继续。使用[五步演练](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice)时，可以逐项查看真实生成的文件、核对报告和登记回执。

## 不绑定模型、工具和工作空间

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>接口多样</h3>
      <p>模型自己选：DeepSeek、阿里云百炼、智谱、月之暗面、火山方舟、百度千帆、腾讯混元、硅基流动等国内预设，ChatGPT 登录、Azure、Google Vertex 等托管服务，任何兼容 OpenAI 的接口，以及 Ollama 这类本地模型。对外则有服务端 HTTP API 和 MCP 两条通路。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/02-models">配置模型 →</a>
    </td>
    <td width="50%" valign="top">
      <h3>插件多样</h3>
      <p>技能、工作流、插件、MCP 连接器四类扩展可以自由组合。能直接导入 ChatGPT 和 Claude 的插件，也能从 GitHub 仓库、文件夹或 ZIP 导入，导入前检查它请求的权限。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows">技能与工作流 →</a> · <a href="https://zaenzhang.github.io/LexOrder/docs/lw-integrations">集成 →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>法域多样</h3>
      <p>每个案件分别设置法院地、准据法（可多选）和比较法。中国内地有完整的期限、引注、文书和法规数据；另有德国、英国各法域、欧盟、法国、日本、新加坡、美国联邦与部分州、奥地利和国际法等预设，技能和工作流可按适用法域筛选。各法域的规则覆盖程度不同，中国香港目前为占位。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync">多法域设置 →</a>
    </td>
    <td width="50%" valign="top">
      <h3>住进你已经在用的助手</h3>
      <p>不必为了律迹换一个工作空间。打开 <strong>设置 → 外部助手</strong>，WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw、Claude Code、Codex、Cursor 等国内外主流平台就能通过 MCP 直接调用律迹的 26 个办案工具：查法条和案例、算期限、读案卷、起草文书。在 WPS、Word 里也可以用加载项。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/30-external-assistants">连接外部助手 →</a>
    </td>
  </tr>
</table>

## 为日常办案准备的能力

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 · 案卷与证据</h3>
      <p>在项目中组织文件、案件信息和法域；制作证据目录，整理主张与证据关系、大事记及 PDF 合订本。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/04-evidence">查看证据整理 →</a>
    </td>
    <td width="50%" valign="top">
      <h3>02 · 起草与审阅</h3>
      <p>从模板起草法律文书，用表格审阅提取多份材料的要点，再回到文档编辑器检查与修订。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/05-drafting">查看文书工作流 →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>03 · 法律资料与引文</h3>
      <p>结合案件法域使用资料与检索来源，核对法规、条号和文书引文，保留来源定位与待核事项。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/07-cite-check">查看引文核对 →</a>
    </td>
    <td width="50%" valign="top">
      <h3>04 · 期限与案件管理</h3>
      <p>辅助计算和登记案件期限，整理法院短信、送达记录与案件台账；在确认具体事项后继续办理。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/03-deadlines">查看期限与费用 →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>05 · 你的模型与数据</h3>
      <p>自行选择模型提供商与兼容接口，按需要配置本地或远程 OCR、转写等服务，并了解材料的数据去向。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/02-models">配置模型与服务 →</a>
    </td>
    <td width="50%" valign="top">
      <h3>06 · 可组合的工作方式</h3>
      <p>用技能、工作流、插件和 MCP 连接器补充能力，按接入条件连接 Office、存储、邮件与协作服务。</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows">了解技能与工作流 →</a>
    </td>
  </tr>
</table>

### 从工作成果出发

| 想完成的工作 | 可以查看和复核的结果 |
| --- | --- |
| 整理一批案件材料 | 证据目录、主张与证据关系、大事记、Word / Excel 导出与 PDF 合订本 |
| 起草或审阅文书 | 模板草稿、带来源的审阅表、可继续编辑和修订的文档 |
| 检查文书引文 | 核对报告、原文定位、法规版本信息与待核清单 |
| 处理期限与送达事项 | 计算依据、候选期限、确认后的登记记录与办理回执 |

具体入口、平台限制和配置条件见[功能可用性](https://zaenzhang.github.io/LexOrder/docs/lw-feature-availability)与[界面覆盖表](https://zaenzhang.github.io/LexOrder/docs/lw-screens)。文书、候选期限和核引结果需要结合原始材料复核。

## 本地优先，自选模型

- **以案件为中心。** 在可访问的项目文件夹中组织材料、对话和成果。
- **模型由你选择。** 连接自己的提供商、兼容接口或本地模型服务，按任务选择合适的模型。
- **部署方式可选。** 在本机运行桌面应用及服务端，或通过服务器 URL 和令牌连接自托管服务端；律所协作可自建团队平台。
- **数据去向可查。** 使用云模型、远程 OCR、云转写、检索或连接器时，相应内容按配置发送到该服务；详见[数据去向](https://zaenzhang.github.io/LexOrder/docs/10-destinations)。
- **其他助手也能用。** 在 **设置 → 外部助手** 打开开关后，本机的 WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw 等助手可以通过 MCP 使用律迹的 26 个办案工具，可限定只读和案件范围；见[连接外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants)。
- **没有订阅，没有遥测。** 默认发行关闭上游的套餐、订阅和使用统计，对应开关位于 [lexorder-flags.ts](packages/types/src/lexorder-flags.ts)。

## 三个仓库，各管一件事

| 仓库 | 内容 | 什么时候需要 |
| --- | --- | --- |
| **[LexOrder](https://github.com/zaenzhang/LexOrder)**（本仓库） | 桌面应用和随它启动的本地服务端，全部办案功能都在这里 | 始终需要 |
| **[lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data)** | 中国内地法律法规 32,213 件、案例 7,098 篇、参考表，以及办案资料（期限规则、节假日、文书模板、法院名录等），按版本发布为数据包；办案资料安装包自带一份 | 在 **设置 → 法规库** 一键下载，见[下载法律数据包](https://zaenzhang.github.io/LexOrder/docs/28-law-data) |
| **[lexorder-platform](https://github.com/zaenzhang/lexorder-platform)** | 律所自建的开源团队后端：账号、律所成员与邀请、桌面端登录、团队数据同步，Docker Compose 部署 | 多人协作时，见[连接自建团队平台](https://zaenzhang.github.io/LexOrder/docs/29-team-platform) |

~~~text
律迹桌面应用 ── 本地服务端 ── 本机项目文件夹 + 已安装的法规库
      │                 │
      │                 └─ 下载数据包 ─▶ lexorder-law-data（GitHub Release，公开）
      └─ 登录与团队同步（可选）─▶ 律所自建的 lexorder-platform

本机的其他助手（可选）── MCP 连接程序 ─▶ 正在运行的律迹
~~~

模型请求直接发给你配置的提供商，不经过团队平台。各部分的关系见[律迹由哪几部分组成](https://zaenzhang.github.io/LexOrder/docs/27-architecture)。

## 开始使用

> [!NOTE]
> 当前处于开发预览阶段。功能随版本、平台和已配置的服务而变化；签名状态见[发行说明](docs/lexorder/brand-and-distribution.md)和[代码签名政策](CODE_SIGNING_POLICY.md)。

**下载安装：** 在 [Releases](https://github.com/zaenzhang/LexOrder/releases/latest) 下载 `lexorder-win-x64-<版本>.exe`（Windows 10/11 x64），双击安装。安装包尚未签名，Windows 提示“已保护你的电脑”时点 **更多信息 → 仍要运行**。首次启动按引导选择模型、常用地区和文档编辑器，也可以全部稍后设置，直接用内置的虚构演练案件试用。法规和案例数据在 **设置 → 法规库** 下载。

**macOS（Apple 芯片）：** 下载 `lexorder-mac-arm64-<版本>.dmg`，打开后把 Lexorder 拖进“应用程序”。安装包没有 Apple 开发者签名，第一次打开会被拦下：先双击打开一次并关掉提示，再到 **系统设置 → 隐私与安全性**，在页面底部点 **仍要打开**。如果没有出现这个按钮，在“终端”运行 `xattr -dr com.apple.quarantine /Applications/Lexorder.app` 后再打开。暂不提供 Intel 芯片版本。

| 你是…… | 从这里开始 |
| --- | --- |
| 第一次使用的法律工作者 | [快速上手](https://zaenzhang.github.io/LexOrder/docs/00-quick-start) → [五步演练](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice) |
| 正在查找某个功能 | [按问题找正文](https://zaenzhang.github.io/LexOrder/docs/00-index) · [常见问题](https://zaenzhang.github.io/LexOrder/docs/23-faq) |
| 准备配置模型或外部服务 | [模型设置](https://zaenzhang.github.io/LexOrder/docs/02-models) · [集成说明](https://zaenzhang.github.io/LexOrder/docs/lw-integrations) |
| 需要法规和案例数据 | [下载法律数据包](https://zaenzhang.github.io/LexOrder/docs/28-law-data) |
| 为律所部署团队服务 | [连接自建团队平台](https://zaenzhang.github.io/LexOrder/docs/29-team-platform) · [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) |
| 想让 WorkBuddy、DeepSeek Harness 等本机助手使用律迹 | [连接外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants) |
| 想知道最近改了什么 | [近期更新](https://zaenzhang.github.io/LexOrder/docs/31-whats-new) · [Releases](https://github.com/zaenzhang/LexOrder/releases) |
| 希望运行、构建或参与开发 | [本地开发](#本地开发) · [贡献指南](CONTRIBUTING.md) |

## 本地开发

准备 Node.js（版本见 [.nvmrc](.nvmrc)）、pnpm（版本见 [package.json](package.json)）与 Bun。当前 CI 使用 Bun 1.4.4。桌面运行时和平台依赖的准备方式见[开发与打包](docs/lexorder/isolation.md)及[受保护执行环境](docs/security/agent-sandbox.md#build-and-verify)。

~~~bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install
pnpm dev
~~~

`pnpm dev` 启动 Electron 开发版；仅启动网页界面使用 `pnpm dev:ui`。

<details>
<summary><strong>给开发者：目录结构与常用检查</strong></summary>

| 目录 | 职责 |
| --- | --- |
| `apps/app` | 案件、会话与设置等前端界面 |
| `apps/desktop` | Electron 桌面集成与打包 |
| `apps/server` | 服务端、工作流、文档处理与工具 API |
| `packages/types` | 共享类型与契约 |
| `docs/user-guide-zh` / `docs/user-guide` | 中文与英文使用手册 |
| `docs-site` | 中文文档站的构建与发布配置 |

架构和三个仓库之间的接口见 [docs/lexorder/architecture.md](docs/lexorder/architecture.md)。

按改动范围运行相关检查：

~~~bash
pnpm typecheck
pnpm docs:generate
pnpm docs:check
~~~

桌面构建与服务端测试按对应包的脚本和 [AGENTS.md](AGENTS.md) 执行。更新文档站时，在 `docs-site` 中运行 `pnpm install --frozen-lockfile` 和 `pnpm build`。

</details>

## 一起完善 LexOrder

欢迎提交缺陷、改进办案工作流、补充文档与法域资料。

- 在 [Issues](https://github.com/zaenzhang/LexOrder/issues) 中说明使用场景、版本和可复现步骤。
- 开发前阅读 [AGENTS.md](AGENTS.md) 与[贡献指南](CONTRIBUTING.md)，将聚焦的 Pull Request 提交到 `main`。
- 分享测试与演示时使用合成材料，并按仓库约定处理截图、录屏和隐私内容。

## 许可与致谢

LexOrder 基于 [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork)，并感谢 Different AI 与 OpenCode 的相关工作。

本项目采用 [MIT License](LICENSE)。上游版权及第三方许可保留在 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/) 中。

<p align="center">
  <a href="https://zaenzhang.github.io/LexOrder/docs/">阅读使用手册</a> ·
  <a href="README.en.md">Read in English</a> ·
  <a href="#readme-top">返回顶部 ↑</a>
</p>
