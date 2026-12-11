<a id="readme-top"></a>

<p align="center">
  <img src="media/luji-app-icon.png" alt="律迹 / Lexorder 标志" width="88" height="88">
</p>

<h1 align="center">开源法律 AI 工作台</h1>

<p align="center">
  <strong>律师用的桌面办案软件，装在自己电脑上。</strong><br>
  整理材料、排时间线、核对引文、计算期限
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

**LexOrder（律迹）** 是开源的律师办案软件。每个案件对应一个文件夹，材料、证据、文书和期限放在一起。模型接口由你自己配置。生成的内容会注明出自哪份材料，方便回到原文核对。基于 [LegalWork](https://github.com/eigenweltlabs/legalwork) 和 OpenCode 开发。

## 安装

把下面这段话发给电脑上的 AI 助手（Codex、Claude Code、Cursor、WorkBuddy、OpenClaw 等），它会替你下载、安装和启动。

~~~text
请帮我把律迹（LexOrder）桌面版装好并启动。律迹是开源的法律工作台，不需要编译：
1. 判断我的系统，打开 https://github.com/zaenzhang/LexOrder/releases/latest ，下载对应的安装包：Windows 10/11 x64 用 lexorder-win-x64-<版本>.exe，Apple 芯片的 Mac 用 lexorder-mac-arm64-<版本>.dmg。其他系统暂时没有安装包，请直接告诉我，不要改成从源码编译。
2. 用同一页面的 SHA256SUMS.txt 核对校验值，把结果告诉我。
3. 运行安装包并启动律迹。安装包没有签名：系统弹出安全提示时停下来，告诉我该点什么（Windows：更多信息 → 仍要运行；Mac：系统设置 → 隐私与安全性 → 仍要打开），由我自己点。不要替我绕过安全提示或修改系统设置。
4. 启动后告诉我接下来两步：按引导连接一个模型（也可以跳过）；在 设置 → 法规库 安装法规和案例数据包。
5. 如果你支持 MCP，再问我要不要把律迹接到你这里。要的话，请我在律迹 设置 → 外部助手 打开“允许本机的其他助手使用律迹”，点“复制配置”发给你；你把它原样加入自己的 MCP 配置（名称 lexorder，路径不要改），重新加载后调用 lexorder_cases 确认能看到案件。设置里没有“外部助手”说明这个版本还不带，告诉我即可。
~~~

手动安装分三步：

| 下载安装 | 连接模型 | 下载法规 |
| :---: | :---: | :---: |
| 在 [Releases](https://github.com/zaenzhang/LexOrder/releases/latest) 下载<br>Windows：`lexorder-win-x64-<版本>.exe`<br>Mac（Apple 芯片）：`lexorder-mac-arm64-<版本>.dmg`<br>双击安装，然后启动 | 首次启动按引导选一个模型<br>也可以跳过，先用内置的演练案件<br>[模型设置](https://zaenzhang.github.io/LexOrder/docs/02-models) | **设置 → 法规库** 点 **安装**<br>32,213 件法规、7,098 篇案例<br>[图文步骤](https://zaenzhang.github.io/LexOrder/docs/28-law-data) |

<details>
<summary>安装包没有签名，第一次打开被系统拦下怎么办</summary>

- **Windows**：提示“已保护你的电脑”时点 **更多信息 → 仍要运行**。
- **macOS**：先双击打开一次并关掉提示，再到 **系统设置 → 隐私与安全性**，在页面底部点 **仍要打开**。没有这个按钮时，在“终端”运行 `xattr -dr com.apple.quarantine /Applications/Lexorder.app`。暂不提供 Intel 芯片版本。

当前是开发预览版，签名状态见[发行说明](docs/lexorder/brand-and-distribution.md)。

</details>

## 模型、插件、法域和平台

律迹不指定模型，也不要求你换工具。下表是目前支持的范围；已经在用 WorkBuddy、DeepSeek Harness、Claude Code 或 Codex 的，可以把律迹接到那里用。

| 模型接口 | 插件 | 法域 | 平台 |
| :---: | :---: | :---: | :---: |
| DeepSeek、百炼、智谱、月之暗面、火山方舟、千帆、混元、硅基流动<br>ChatGPT 登录、Azure、Google Vertex<br>任何兼容 OpenAI 的接口<br>Ollama 等本地模型 | 技能 · 工作流 · 插件 · MCP 连接器<br>直接导入 ChatGPT、Claude 插件<br>GitHub、文件夹、ZIP 导入 | 每案分设法院地、准据法、比较法<br>中国内地规则和数据完整<br>另有德、英、欧盟、法、日、新、美、奥等预设<br>（覆盖程度不同，香港为占位） | WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw<br>Claude Code、Codex、Cursor<br>WPS、Word 加载项<br>飞书、钉钉、企业微信 |
| [模型](https://zaenzhang.github.io/LexOrder/docs/02-models) | [技能与工作流](https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows) · [集成](https://zaenzhang.github.io/LexOrder/docs/lw-integrations) | [多法域](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) | [外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants) |

## 在其他 AI 助手里使用

律迹通过 MCP 提供 26 个工具。WorkBuddy、DeepSeek Harness、AutoClaw、OpenClaw、Claude Code、Codex 和 Cursor 可以用它们查法条、算期限、读案卷。

```mermaid
flowchart LR
  A["WorkBuddy · DeepSeek Harness<br/>AutoClaw · OpenClaw<br/>Claude Code · Codex · Cursor"] -- MCP --> B["律迹连接程序<br/>（随桌面版安装）"]
  B -- 只在本机通信 --> C["正在运行的律迹"]
  C --> D["查法条和案例 · 算期限和诉讼费<br/>读案卷 · 起草文书 · 交办工作"]
```

**在律迹里打开**：**设置 → 外部助手** → 打开 **允许本机的其他助手使用律迹** → 点你的助手那一行的 **复制配置**，再点 **打开技能文件夹**。

**把配置交给助手**：安装提示词的第 5 步已经包含这一步。也可以用下面按工具分开的版本。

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

**接好之后可以这样问**：

~~~text
用律迹查民法典第 577 条的原文和版本。
用律迹看一下我有哪些案件，把这个案子的证据目录和期限候选列出来。
把“梳理本案事实时间线”交给律迹的内置助手，完成后告诉我结果。
~~~

需要 0.1.0-trial.5 之后的版本。权限、案件范围和数据去向见[连接外部助手](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants)。

## 功能

<p align="center">
  <img src="media/readme/fact-timeline.gif" width="820" alt="事实时间线：从全部材料读出事件，每条都标明出自哪份材料的第几页"><br>
  <strong>事实时间线</strong>：从材料里读出事件并按时间排列，每条注明来源材料和页码 · <a href="https://zaenzhang.github.io/LexOrder/docs/04-evidence">手册</a>
</p>

| 引文核对 | 法院短信 |
| :---: | :---: |
| <img src="media/readme/cite-check.gif" width="410" alt="引文核对"> | <img src="media/readme/court-sms.gif" width="410" alt="法院短信"> |
| 对照法条原文，标出不一致的地方 · [手册](https://zaenzhang.github.io/LexOrder/docs/07-cite-check) | 识别开庭通知并记入日历 · [手册](https://zaenzhang.github.io/LexOrder/docs/08-sms-service) |
| **证据目录** | **切换法域** |
| <img src="media/readme/evidence-catalog.gif" width="410" alt="证据目录"> | <img src="media/readme/jurisdiction-switch.gif" width="410" alt="切换法域"> |
| 生成目录和带页码的 PDF 合订本 · [手册](https://zaenzhang.github.io/LexOrder/docs/04-evidence) | 按地区显示对应的法规和检索来源 · [手册](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) |

| 案件信息 | 法规数据包 | 团队平台 |
| :---: | :---: | :---: |
| <img src="docs/user-guide-zh/public/images/annotated/case-info-1.png" width="270" alt="案件信息"> | <img src="docs/user-guide-zh/public/images/annotated/law-data-annotated-1.png" width="270" alt="法规数据包"> | <img src="docs/user-guide-zh/public/images/annotated/team-platform-1.png" width="270" alt="团队平台"> |
| 按案号填入受理法院<br>[手册](https://zaenzhang.github.io/LexOrder/docs/01-jurisdiction) | 在设置里安装，地方法规按省下载<br>[手册](https://zaenzhang.github.io/LexOrder/docs/28-law-data) | 律所自己部署，填地址登录<br>[手册](https://zaenzhang.github.io/LexOrder/docs/29-team-platform) |

### 功能清单

| 类别 | 能做什么 |
| --- | --- |
| **案件** | 一个案件一个文件夹 · 案件信息（案号、法院、当事人）· 每案单独设法院地和准据法 · 案件台账和案件动态 · 案件卡 · [01](https://zaenzhang.github.io/LexOrder/docs/01-jurisdiction) [09](https://zaenzhang.github.io/LexOrder/docs/09-ledger-watch) [19](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) |
| **材料** | 拖入或粘贴材料自动归类 · PDF、Word、图片、`.doc`、`.wps` · OCR · 录音转写和笔录整理 · 邮件和微信聊天记录导入 · 材料脱敏 · [11](https://zaenzhang.github.io/LexOrder/docs/11-transcription) [12](https://zaenzhang.github.io/LexOrder/docs/12-ocr) [13](https://zaenzhang.github.io/LexOrder/docs/13-redaction) [17](https://zaenzhang.github.io/LexOrder/docs/17-mail-wechat) |
| **证据** | 证据目录 · 带页码的 PDF 合订本 · Word、Excel 目录 · 主张与证据对照 · [04](https://zaenzhang.github.io/LexOrder/docs/04-evidence) |
| **事实** | 事实时间线（每条注明来源材料和页码）· 多份来源对照复核 · 大事记 · [04](https://zaenzhang.github.io/LexOrder/docs/04-evidence) |
| **法规和案例** | 法规 32,213 件、案例 7,098 篇，离线可查 · 按条号查原文和历史版本 · 按地区筛选 · 引文核对并导出 Excel · [07](https://zaenzhang.github.io/LexOrder/docs/07-cite-check) [28](https://zaenzhang.github.io/LexOrder/docs/28-law-data) |
| **期限和费用** | 诉讼和仲裁期限计算（中国内地 60 条规则，遇节假日顺延）· 诉讼费、利息计算 · 法院短信识别 · 送达登记 · 快递轨迹 · 日历和提醒 · [03](https://zaenzhang.github.io/LexOrder/docs/03-deadlines) [08](https://zaenzhang.github.io/LexOrder/docs/08-sms-service) [18](https://zaenzhang.github.io/LexOrder/docs/18-arbitration) |
| **文书** | 按模板起草诉讼、仲裁、行政、执行文书 · 法院文书版式 · 内置文档编辑器 · 在 Word、WPS 里使用\* · [05](https://zaenzhang.github.io/LexOrder/docs/05-drafting) [20](https://zaenzhang.github.io/LexOrder/docs/20-wps-addin) |
| **审阅和检索** | 合同和文档的表格审阅 · 审查清单 · 国内外法律数据库检索入口\* · 法律研究 Wiki · [06](https://zaenzhang.github.io/LexOrder/docs/06-reviews-research) |
| **助手** | 案件内对话 · 技能和工作流 · 定时任务 · 交办给内置助手 · 评测 · [技能与工作流](https://zaenzhang.github.io/LexOrder/docs/lw-skills-workflows) |
| **模型** | 国内外模型提供商 · 任何兼容 OpenAI 的接口 · 本地模型 · 多模型对比（Fusion）· [02](https://zaenzhang.github.io/LexOrder/docs/02-models) |
| **扩展** | MCP 连接器 · 插件（可导入 ChatGPT、Claude 插件）· 26 个工具供外部 AI 助手调用 · [集成](https://zaenzhang.github.io/LexOrder/docs/lw-integrations) [30](https://zaenzhang.github.io/LexOrder/docs/30-external-assistants) |
| **律所** | 自建团队平台：账号、成员、数据同步\* · 工时记录 · 人民币计费、发票和收费台账 · 后台（客户、人员、机构）· [14](https://zaenzhang.github.io/LexOrder/docs/14-billing) [29](https://zaenzhang.github.io/LexOrder/docs/29-team-platform) |
| **对接** | 飞书、钉钉、企业微信\* · 群机器人通知\* · 律所 OA 同步\* · Gmail、Outlook\* · 日历订阅\* · [15](https://zaenzhang.github.io/LexOrder/docs/15-integrations) [21](https://zaenzhang.github.io/LexOrder/docs/21-oa) [22](https://zaenzhang.github.io/LexOrder/docs/22-im-apps) |
| **数据** | 文件和数据保存在本机 · 不收集使用数据 · 可查看每项数据发往哪里 · [10](https://zaenzhang.github.io/LexOrder/docs/10-destinations) |

\* 需要另外配置账号或服务。规则和数据目前以中国内地最完整，其他法域的覆盖范围见[多法域](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync)。每项功能的前提条件见[功能可用性](https://zaenzhang.github.io/LexOrder/docs/lw-feature-availability)。

## Roadmap：下一阶段

`trial.10` 之后优先推进下面几项。表中是开发计划，详细范围与验收见[下一阶段路线图](docs/lexorder/plan/NEXT-PHASE-20261211.md)。

| 方向 | 下一步交付 | 状态 |
| --- | --- | --- |
| 发布与实机验收 | 收敛 Windows 未通过项和长路径问题；补安装、升级、实体双机同步及原生 Word/WPS 验收，推进签名 | 持续收尾 |
| 裁判文书数据底座 | 导入有来源的文书，规范法院、案由、案件类型、审级和日期；区分案例条目、文书与案件，去重并保留原文位置 | 规划中 |
| 法院与案由统计 | 按法院、案由、审级和期间筛选，比较样本分布、关联法条、争点与裁判说理，逐条回查类案；首条完整路径优先做民间借贷 | 规划中 |
| 诉请与裁判结果分析 | 补齐诉请和主文的结构化核对，再做支持情况、金额分布、日期间隔和二审结果分析；显示各自分母与缺失项 | 后续扩展 |
| Lean 中国法形式化接入 | 固定模型与法源版本，以本地适配器接入已形式化专题；先验证民间借贷利息，再扩展重复保险、第三人致工伤 | 上游贡献进行中；应用适配待开发 |

统计适合回答“所选法院、同类案件在这批样本中有哪些差异”，例如比较不同法院同一期间的一审民间借贷案件，逐条回查利息争点和裁判依据。每张图表都应带样本量、筛选条件、缺失情况和原文入口。现有案例包以指导、参考、公报和典型案例为主，先补数据与口径，再分析诉请支持情况。

我们正在参与 [lean-cn-law](https://github.com/lean-cn-law/lean-cn-law)：民间借贷 [#198](https://github.com/lean-cn-law/lean-cn-law/pull/198) 和统一核验与判例回放 [#196](https://github.com/lean-cn-law/lean-cn-law/pull/196) 已合并；重复保险 [#199](https://github.com/lean-cn-law/lean-cn-law/pull/199)、第三人致工伤 [#200](https://github.com/lean-cn-law/lean-cn-law/pull/200) 仍在审阅。统计提供可回查的样本分布，形式化模型核验给定事实和假设下的规则计算；两者都保留来源和版本。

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
| 必需 | 在设置里下载 | 多人协作时部署 |

律迹本身免费，不收集使用数据。模型请求从你的电脑直接发送给你配置的提供商。详见[律迹由哪几部分组成](https://zaenzhang.github.io/LexOrder/docs/27-architecture)和[数据去向](https://zaenzhang.github.io/LexOrder/docs/10-destinations)。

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
