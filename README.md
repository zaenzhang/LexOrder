<a id="readme-top"></a>

<p align="center">
  <img src="media/luji-app-icon.png" alt="律迹 / Lexorder 标志" width="88" height="88">
</p>

<h1 align="center">开源法律 AI 工作台</h1>

<p align="center">
  <strong>装在律师自己电脑上的办案软件：整理材料、排时间线、核引文、算期限。</strong><br>
  数据在本机 · 模型自己选 · 支持多个法域 · 能接进 WorkBuddy 等工具
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173C47?style=flat-square&labelColor=263238" alt="MIT License"></a>
  <a href="https://github.com/zaenzhang/LexOrder/actions/workflows/docs-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/zaenzhang/LexOrder/docs-pages.yml?branch=main&style=flat-square&label=docs&labelColor=263238" alt="Documentation deployment status"></a>
  <a href="#安装"><img src="https://img.shields.io/badge/status-developer_preview-BA894A?style=flat-square&labelColor=263238" alt="Developer preview"></a>
  <a href="https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows"><img src="https://img.shields.io/badge/extend-skills_%2B_MCP-497E78?style=flat-square&labelColor=263238" alt="Skills and MCP extensions"></a>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://zaenzhang.github.io/LexOrder/docs/"><strong>使用手册</strong></a> ·
  <a href="https://zaenzhang.github.io/LexOrder/docs/00-quick-start">快速上手</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/releases/latest">下载安装包</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/issues">反馈与建议</a>
</p>

---

**LexOrder（律迹）** 是给律师用的开源桌面软件。一个案件一个文件夹，材料、证据、文书和期限都放在里面；模型用你自己的；每个结果都标着出处，可以点回原文核对。在 [LegalWork](https://github.com/eigenweltlabs/legalwork) 和 OpenCode 的基础上开发。

## 安装

最省事的办法：把下面这段话发给你电脑上的 AI 助手（Codex、Claude Code、Cursor、WorkBuddy、OpenClaw 都行），让它替你下载、安装和启动。

~~~text
请帮我把律迹（LexOrder）桌面版装好并启动。律迹是开源的法律工作台，不需要编译：
1. 判断我的系统，打开 https://github.com/zaenzhang/LexOrder/releases/latest ，下载对应的安装包：Windows 10/11 x64 用 lexorder-win-x64-<版本>.exe，Apple 芯片的 Mac 用 lexorder-mac-arm64-<版本>.dmg。其他系统暂时没有安装包，请直接告诉我，不要改成从源码编译。
2. 用同一页面的 SHA256SUMS.txt 核对校验值，把结果告诉我。
3. 运行安装包并启动律迹。安装包没有签名：系统弹出安全提示时停下来，告诉我该点什么（Windows：更多信息 → 仍要运行；Mac：系统设置 → 隐私与安全性 → 仍要打开），由我自己点。不要替我绕过安全提示或修改系统设置。
4. 启动后告诉我接下来两步：按引导连接一个模型（也可以跳过）；在 设置 → 法规库 安装法规和案例数据包。
5. 如果你支持 MCP，再问我要不要把律迹接到你这里。要的话，请我在律迹 设置 → 外部助手 打开“允许本机的其他助手使用律迹”，点“复制配置”发给你；你把它原样加入自己的 MCP 配置（名称 lexorder，路径不要改），重新加载后调用 lexorder_cases 确认能看到案件。设置里没有“外部助手”说明这个版本还不带，告诉我即可。
~~~

自己装也就三步：

| ① 下载安装 | ② 连接模型 | ③ 下载法规 |
| :---: | :---: | :---: |
| 不用编译。在 [Releases](https://github.com/zaenzhang/LexOrder/releases/latest) 下载<br>Windows：`lexorder-win-x64-<版本>.exe`<br>Mac（Apple 芯片）：`lexorder-mac-arm64-<版本>.dmg`<br>双击安装，然后启动 | 首次启动按引导选一个模型<br>也可以跳过，先用内置的演练案件<br>[模型设置](https://zaenzhang.github.io/LexOrder/docs/02-models) | **设置 → 法规库** 点 **安装**<br>32,213 件法规、7,098 篇案例<br>[图文步骤](https://zaenzhang.github.io/LexOrder/docs/28-law-data) |

<details>
<summary>安装包没有签名，第一次打开被系统拦下怎么办</summary>

- **Windows**：提示“已保护你的电脑”时点 **更多信息 → 仍要运行**。
- **macOS**：先双击打开一次并关掉提示，再到 **系统设置 → 隐私与安全性**，在页面底部点 **仍要打开**。没有这个按钮时，在“终端”运行 `xattr -dr com.apple.quarantine /Applications/Lexorder.app`。暂不提供 Intel 芯片版本。

当前是开发预览版，签名状态见[发行说明](docs/lexorder/brand-and-distribution.md)。

</details>

## 模型、插件、法域、平台都能换

用哪家模型、装哪些插件、按哪个法域办案、在哪个工具里用，都可以自己选。已经在用 WorkBuddy、DeepSeek Harness、Claude Code 或 Codex 的话，不用换地方，把律迹接进去就行。

| 模型接口 | 插件 | 法域 | 平台 |
| :---: | :---: | :---: | :---: |
| DeepSeek、百炼、智谱、月之暗面、火山方舟、千帆、混元、硅基流动<br>ChatGPT 登录、Azure、Google Vertex<br>任何兼容 OpenAI 的接口<br>Ollama 等本地模型 | 技能 · 工作流 · 插件 · MCP 连接器<br>直接导入 ChatGPT、Claude 插件<br>GitHub、文件夹、ZIP 导入 | 每案分设法院地、准据法、比较法<br>中国内地规则和数据完整<br>另有德、英、欧盟、法、日、新、美、奥等预设<br>（覆盖程度不同，香港为占位） | WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw<br>Claude Code、Codex、Cursor<br>WPS、Word 加载项<br>飞书、钉钉、企业微信 |
| [模型](https://zaenzhang.github.io/LexOrder/docs/02-models) | [技能与工作流](https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows) · [集成](https://zaenzhang.github.io/LexOrder/docs/lw-integrations) | [多法域](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) | [外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants) |

## 接进你在用的 AI 助手

在 WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw、Claude Code、Codex、Cursor 里，可以直接让律迹查法条、算期限、读案卷。一共 26 个工具，通过 MCP 提供。

```mermaid
flowchart LR
  A["WorkBuddy · DeepSeek Harness<br/>AutoClaw · OpenClaw<br/>Claude Code · Codex · Cursor"] -- MCP --> B["律迹连接程序<br/>（随桌面版安装）"]
  B -- 只在本机通信 --> C["正在运行的律迹"]
  C --> D["查法条和案例 · 算期限和诉讼费<br/>读案卷 · 起草文书 · 交办工作"]
```

**① 在律迹里打开开关**：**设置 → 外部助手** → 打开 **允许本机的其他助手使用律迹** → 点你的助手那一行的 **复制配置**，再点 **打开技能文件夹**。

**② 把配置发给你的助手**：用上面那段通用提示词即可，它的第 5 步就是接入。想要按工具写好的版本，点开下面：

<details>
<summary><strong>按工具分开的提示词（WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw、Claude Code、Codex、Cursor 等）</strong></summary>

复制对应的一项，把【】换成刚才复制的内容。

<details>
<summary><strong>WorkBuddy</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 WorkBuddy 复制的配置。把它合并进 ~/.workbuddy/mcp.json 的 mcpServers（或告诉我在 连接器 → 自定义连接器 → 配置 MCP 里粘贴）。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。告诉我在 添加技能 → 上传技能 里上传其中的 lexorder 文件夹。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>DeepSeek Harness</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 DeepSeek Harness 复制的配置。把它合并到 ~/.dsh/cordis.patch.yml；文件里已有 insert 时，把这一项加到它下面。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。把其中的 lexorder 文件夹复制到 ~/.dsh/skills/ ，然后提醒我新开一个会话。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>AutoClaw</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 AutoClaw 复制的配置。告诉我在 设置 → MCP 服务 → 添加 里，命令、参数和环境变量三栏分别填配置中的哪一段。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。如果你支持技能，告诉我把其中的 lexorder 文件夹放到哪里。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>OpenClaw</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 OpenClaw 复制的配置。这是一条 openclaw mcp add 命令，请在终端原样运行它。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。把其中的 lexorder 文件夹复制到 ~/.openclaw/skills/ 。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>Claude Code</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 Claude Code 复制的配置。把它加入你的用户级 MCP 配置。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。把其中的 lexorder 文件夹复制到 ~/.claude/skills/ 。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>Codex</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 Codex 复制的配置。它是 JSON 格式的 mcpServers 配置，请换成你自己的 MCP 配置格式后加入：命令、参数和环境变量 LEXORDER_CONNECT_DISCOVERY 都保持原值。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。如果你支持技能，把其中的 lexorder 文件夹放进你的技能目录；不支持就读一遍里面的 SKILL.md 并在本次对话中照做。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>Cursor</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 Cursor 复制的配置。把它合并进你的全局 MCP 配置的 mcpServers。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。读一遍其中 lexorder/SKILL.md，并把要点加入你的规则，让你知道什么时候该用律迹。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

<details>
<summary><strong>其他支持 MCP 的工具（Cline、Trae、Gemini CLI 等）</strong></summary>

~~~text
请帮我把律迹（LexOrder）接入到你这里。照下面做，每一步做完告诉我结果：
1. 下面是我在律迹「设置 → 外部助手 → 接入」里为 其他支持 MCP 的工具（Cline、Trae、Gemini CLI 等） 复制的配置。把它加入你自己的 MCP 服务器配置；格式不同时请换成你的格式，命令、参数和环境变量 LEXORDER_CONNECT_DISCOVERY 保持原值。名称用 lexorder，里面的路径一个字都不要改，已有的其他配置保持不变：
【在这里粘贴复制的配置】
2. 我的律迹技能文件夹在：【粘贴“打开技能文件夹”后看到的路径】。如果你支持技能或规则文件，把其中 lexorder/SKILL.md 的内容用上。
3. 重新加载后，列出 lexorder 提供的工具，再调用 lexorder_cases，告诉我看到了哪些案件。
如果返回“请先打开律迹，并在 设置 → 外部助手 中打开开关”，就停下来告诉我，不要反复重试。配置里没有密码或令牌，也不要向我要。
~~~

</details>

</details>

**③ 然后就可以这样说**：

~~~text
用律迹查民法典第 577 条的原文和版本。
用律迹看一下我有哪些案件，把这个案子的证据目录和期限候选列出来。
把“梳理本案事实时间线”交给律迹的内置助手，完成后告诉我结果。
~~~

需要 0.1.0-trial.5 之后的版本。权限、案件范围和数据去向见[连接外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants)。

## 功能

<p align="center">
  <strong>案件材料</strong> → <strong>证据整理</strong> → <strong>审阅与起草</strong> → <strong>引文核对</strong> → <strong>期限与留档</strong>
</p>

<p align="center">
  <img src="media/readme/fact-timeline.gif" width="820" alt="事实时间线：从全部材料读出事件，每条都标明出自哪份材料的第几页"><br>
  <strong>事实时间线</strong>：从全部材料读出事件，排成时间轴，每条都标明出自哪份材料的第几页 · <a href="https://zaenzhang.github.io/LexOrder/docs/04-evidence">手册</a>
</p>

| 引文核对 | 法院短信 |
| :---: | :---: |
| <img src="media/readme/cite-check.gif" width="410" alt="引文核对"> | <img src="media/readme/court-sms.gif" width="410" alt="法院短信"> |
| 逐条对照法条原文，标出差异 · [手册](https://zaenzhang.github.io/LexOrder/docs/07-cite-check) | 读出案号、法院和开庭时间，登记到日历 · [手册](https://zaenzhang.github.io/LexOrder/docs/08-sms-service) |
| **证据目录** | **切换法域** |
| <img src="media/readme/evidence-catalog.gif" width="410" alt="证据目录"> | <img src="media/readme/jurisdiction-switch.gif" width="410" alt="切换法域"> |
| 一键出目录和带页码的 PDF 合订本 · [手册](https://zaenzhang.github.io/LexOrder/docs/04-evidence) | 换一个地区，法规和检索来源跟着换 · [手册](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) |

| 案件信息 | 法规数据包 | 团队平台 |
| :---: | :---: | :---: |
| <img src="docs/user-guide-zh/public/images/annotated/case-info-1.png" width="270" alt="案件信息"> | <img src="docs/user-guide-zh/public/images/annotated/law-data-annotated-1.png" width="270" alt="法规数据包"> | <img src="docs/user-guide-zh/public/images/annotated/team-platform-1.png" width="270" alt="团队平台"> |
| 填案号，自动带出受理法院<br>[手册](https://zaenzhang.github.io/LexOrder/docs/01-jurisdiction) | 一键安装，按省下载<br>[手册](https://zaenzhang.github.io/LexOrder/docs/28-law-data) | 律所自建，填地址登录<br>[手册](https://zaenzhang.github.io/LexOrder/docs/29-team-platform) |

还有：[期限与诉讼费](https://zaenzhang.github.io/LexOrder/docs/03-deadlines) · [起草文书](https://zaenzhang.github.io/LexOrder/docs/05-drafting) · [表格审阅](https://zaenzhang.github.io/LexOrder/docs/06-reviews-research) · [材料脱敏](https://zaenzhang.github.io/LexOrder/docs/13-redaction) · [收费与发票](https://zaenzhang.github.io/LexOrder/docs/14-billing)

## 三个仓库

```mermaid
flowchart LR
  subgraph PC["你的电脑"]
    APP["律迹桌面应用<br/>+ 本地服务端"] --- FILES["项目文件夹<br/>已安装的法规库"]
  end
  APP -- 你配置的接口 --> LLM["模型提供商<br/>或本地模型"]
  APP -- 下载数据包 --> DATA["lexorder-law-data<br/>法规 · 案例 · 参考表"]
  APP -. 登录与同步（可选） .-> TEAM["lexorder-platform<br/>律所自建团队平台"]
```

| [LexOrder](https://github.com/zaenzhang/LexOrder) | [lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) | [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) |
| :---: | :---: | :---: |
| 桌面应用和本地服务端 | 开源法律数据 | 开源团队后端，Docker Compose 部署 |
| 始终需要 | 设置里一键下载 | 多人协作时自建 |

不收订阅费，不收集使用数据。模型请求从你的电脑直接发给你配置的提供商。详见[律迹由哪几部分组成](https://zaenzhang.github.io/LexOrder/docs/27-architecture)和[数据去向](https://zaenzhang.github.io/LexOrder/docs/10-destinations)。

## 文档

| 第一次用 | 找功能 | 看变化 | 参与开发 |
| :---: | :---: | :---: | :---: |
| [快速上手](https://zaenzhang.github.io/LexOrder/docs/00-quick-start)<br>[五步演练](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice) | [按问题找正文](https://zaenzhang.github.io/LexOrder/docs/00-index)<br>[常见问题](https://zaenzhang.github.io/LexOrder/docs/23-faq) | [近期更新](https://zaenzhang.github.io/LexOrder/docs/31-whats-new)<br>[Releases](https://github.com/zaenzhang/LexOrder/releases) | [从源码运行和构建](docs/lexorder/build-from-source.md)<br>[贡献指南](CONTRIBUTING.md) |

生成的文书、期限和引文结果，用之前请对照原始材料再核一遍。

## 联系

部署或使用上有问题，发邮件到 [zaenzhang@outlook.com](mailto:zaenzhang@outlook.com)，或者在 [Issues](https://github.com/zaenzhang/LexOrder/issues) 留言。

## 参与

欢迎报问题、改功能、补文档和各法域的资料。

- 报问题请到 [Issues](https://github.com/zaenzhang/LexOrder/issues)，写上版本、你在做什么、怎么重现。
- 改代码前先看 [AGENTS.md](AGENTS.md) 和[贡献指南](CONTRIBUTING.md)，Pull Request 提到 `main`，一次只改一件事。
- 测试和演示只用虚构材料，截图和录屏里不要出现真实案件。

## 许可与致谢

LexOrder 基于 [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork)，并感谢 Different AI 与 OpenCode 的相关工作。

本项目采用 [MIT License](LICENSE)。上游版权及第三方许可保留在 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/) 中。

<p align="center">
  <a href="https://zaenzhang.github.io/LexOrder/docs/">阅读使用手册</a> ·
  <a href="README.en.md">Read in English</a> ·
  <a href="#readme-top">返回顶部 ↑</a>
</p>
