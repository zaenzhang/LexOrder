# LexOrder · 律迹

**开源、本地优先的法律 AI 工作台 / An open-source, local-first AI workspace for legal work.**

[中文](#中文) · [English](#english) · [在线中文手册](https://zaenzhang.github.io/LexOrder/) · [English guide](docs/user-guide/index.md)

## 中文

律迹围绕一个案件组织材料、对话和工作成果，帮助法律工作者整理证据、审阅与起草文书、核对引文、管理期限。你可以选择自己的模型提供商，在本机运行桌面应用，也可以按需连接自托管的服务端。

### 可以做什么

| 工作 | 使用方式 |
| --- | --- |
| 案件与材料 | 以项目文件夹组织案件，结合案件信息、法域、文件和会话开展工作。 |
| 证据整理 | 编制证据目录，生成 Word、Excel 和 PDF 合订本等成果。 |
| 文书起草与审阅 | 使用模板起草文书，进行表格审阅，并在文档编辑器中检查与修订结果。 |
| 引文核对与法律资料 | 对照文书原文核对法规、条号和引文，查看来源与待核事项。 |
| 期限与日常办案 | 计算和登记期限，整理法院短信、送达记录与案件台账。 |
| 模型与扩展 | 自选模型，通过技能、工作流、插件和 MCP 连接器扩展工作方式。 |

功能入口与适用条件见[中文手册](docs/user-guide-zh/README.md)和[功能可用性](docs/user-guide-zh/lw-feature-availability.md)。本项目持续开发中；手册会注明平台限制、配置前提和待接入部分。生成的文书、候选期限和待核引用需要结合原始材料复核。

### 开始使用

1. 获取项目维护者提供的 LexOrder 安装包，按[下载核验说明](docs/verify-downloads.md)检查对应文件。
2. 按[快速上手](docs/user-guide-zh/00-quick-start.md)连接模型、创建案件并导入材料。
3. 使用[按问题查阅的总索引](docs/user-guide-zh/00-index.md)查找操作步骤，遇到问题查看[常见问题](docs/user-guide-zh/23-faq.md)。

安装包的获取、签名与支持状态见[发行说明](docs/lexorder/brand-and-distribution.md)。需要自行打包时，参阅[桌面开发与打包](docs/lexorder/isolation.md)。

### 数据与部署

律迹采用本地优先的工作方式。调用云端模型、OCR、转写或外部集成时，相应内容会按你的配置发送到该服务；具体保存位置和发送范围见[数据去向](docs/user-guide-zh/10-destinations.md)。录音与转写方式取决于所选服务，语音模式需要联网。

默认发行关闭使用遥测和订阅功能，开关见 [lexorder-flags.ts](packages/types/src/lexorder-flags.ts)。连接自托管服务端时，使用应用提供的服务器 URL 和令牌设置。

### 本地开发

需要 Node.js（版本见 [.nvmrc](.nvmrc)）、pnpm（版本见 [package.json](package.json)）和 Bun 1.4.2+。桌面运行时与平台依赖按[开发说明](docs/lexorder/isolation.md)及[受保护执行环境构建说明](docs/security/agent-sandbox.md#build-and-verify)准备。

```bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install
pnpm dev
```

仅启动网页界面：`pnpm dev:ui`。修改前请阅读 [AGENTS.md](AGENTS.md) 和 [CONTRIBUTING.md](CONTRIBUTING.md)，并按改动范围运行相关检查。

## English

LexOrder brings case files, conversations, and work products into one workspace for legal professionals. Organize evidence, review and draft documents, check citations, and manage deadlines with a model provider of your choice. Run the desktop app locally or connect it to a self-hosted server.

### What you can do

| Work | How LexOrder helps |
| --- | --- |
| Cases and materials | Organize each matter in a project folder with its case details, jurisdiction, files, and conversations. |
| Evidence | Prepare evidence catalogs and export work products such as Word documents, spreadsheets, and PDF bundles. |
| Drafting and review | Draft from templates, review documents in a sourced table, and inspect and revise results in the document editor. |
| Citations and legal sources | Check statutes, article numbers, and quotations against the document, with sources and unresolved items available for review. |
| Deadlines and case administration | Calculate and register deadlines, organize court messages and service records, and maintain case registers. |
| Models and extensions | Choose your model providers and extend workflows with skills, plugins, and MCP connectors. |

Read the [English guide](docs/user-guide/index.md) for shared app features and the [Chinese manual](docs/user-guide-zh/README.md) for mainland China workflows. LexOrder is under active development; platform requirements, configuration steps, and availability are documented in the guides. Review generated documents, proposed deadlines, and citation results against the original materials.

### Get started

1. Obtain the LexOrder installer from the project maintainer and follow [download verification](docs/verify-downloads.md).
2. Connect a model provider, create a project, and add your materials using the [getting started guide](docs/user-guide/getting-started.md).
3. Browse the [user guide](docs/user-guide/index.md) or [troubleshooting](docs/user-guide/troubleshooting.md) when you need help.

See [distribution and signing status](docs/lexorder/brand-and-distribution.md) for installer and support details, or the [desktop development guide](docs/lexorder/isolation.md) to build your own package.

### Data and deployment

LexOrder follows a local-first approach. When you use cloud models, OCR, transcription, or external integrations, the relevant content is sent to the services you configure. See [data destinations](docs/user-guide-zh/10-destinations.md) for storage locations and transfer details. Recording and transcription depend on the selected service; voice mode requires a network connection.

Usage telemetry and subscription features are disabled in the default distribution; see [lexorder-flags.ts](packages/types/src/lexorder-flags.ts). To connect to a self-hosted server, use the app's server URL and token settings.

### Develop locally

Use the Node.js version in [.nvmrc](.nvmrc), the pnpm version in [package.json](package.json), and Bun 1.4.2+. Prepare the desktop runtime and platform dependencies using the [development guide](docs/lexorder/isolation.md) and [protected execution build instructions](docs/security/agent-sandbox.md#build-and-verify).

```bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install
pnpm dev
```

Run `pnpm dev:ui` for the web interface alone. Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before making changes, and run checks appropriate to the change.

## License & acknowledgements

MIT — see [LICENSE](LICENSE).

律迹基于 [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork)，并感谢 Different AI 与 OpenCode 的相关工作。上游版权及第三方许可保留在 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/) 中。

LexOrder is based on [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork), with thanks to Different AI and OpenCode. Upstream copyright and third-party notices are preserved in [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/).
