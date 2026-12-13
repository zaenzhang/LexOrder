<a id="readme-top"></a>

<p align="center">
  <img src="media/luji-app-icon.png" alt="Lexorder / 律迹 logo" width="88" height="88">
</p>

<h1 align="center">An open-source AI workspace for legal work</h1>

<p align="center">
  <strong>Desktop case-work software for lawyers, installed on your own computer.</strong><br>
  Organise materials, build timelines, check citations and compute deadlines
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173C47?style=flat-square&labelColor=263238" alt="MIT License"></a>
  <a href="https://github.com/zaenzhang/LexOrder/actions/workflows/docs-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/zaenzhang/LexOrder/docs-pages.yml?branch=main&style=flat-square&label=docs&labelColor=263238" alt="Documentation deployment status"></a>
  <a href="#install"><img src="https://img.shields.io/badge/status-developer_preview-BA894A?style=flat-square&labelColor=263238" alt="Developer preview"></a>
  <a href="docs/user-guide/skills-workflows.md"><img src="https://img.shields.io/badge/extend-skills_%2B_MCP-497E78?style=flat-square&labelColor=263238" alt="Skills and MCP extensions"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

<p align="center">
  <a href="docs/user-guide/index.md"><strong>User guide</strong></a> ·
  <a href="docs/user-guide/getting-started.md">Quick start</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/releases/latest">Download</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/issues">Feedback</a>
</p>

---

**LexOrder** is open-source desktop software for lawyers. Each matter is a folder holding its files, evidence, documents and deadlines. You configure the model provider yourself. Generated content names the material it came from, so you can go back to the source and check it. Built on [LegalWork](https://github.com/eigenweltlabs/legalwork) and OpenCode.

## Install

Send this to the AI assistant on your computer (Codex, Claude Code, Cursor, WorkBuddy, OpenClaw and similar); it will download, install and start LexOrder.

~~~text
Please install and start the LexOrder desktop app for me. LexOrder is an open-source legal workspace; nothing needs to be compiled:
1. Work out my system, open https://github.com/zaenzhang/LexOrder/releases/latest and download the matching installer: lexorder-win-x64-<version>.exe for Windows 10/11 x64, lexorder-mac-arm64-<version>.dmg for an Apple silicon Mac. There is no installer for other systems yet; tell me if that is my case and do not fall back to building from source.
2. Check the download against SHA256SUMS.txt from the same page and tell me the result.
3. Run the installer and start LexOrder. The installer is unsigned: when the system shows a security prompt, stop and tell me what to click (Windows: More info → Run anyway; Mac: System Settings → Privacy & Security → Open Anyway). I will click it myself. Do not bypass security prompts or change system settings for me.
4. Once it is running, tell me the next two steps: connect a model in the first-run guide (it can be skipped), and install the statute and case packs from the statute library page in Settings.
5. If you support MCP, ask me whether to connect LexOrder to you. If yes, ask me to open the external assistants page in LexOrder's Settings, turn on the switch that lets other assistants on this computer use LexOrder, press the copy-configuration button and send you the result; add it unchanged to your own MCP configuration (name it lexorder, keep every path), reload, and call lexorder_cases to confirm you can see my cases. If Settings has no external assistants page, this version does not include it yet; just tell me.
~~~

Manual installation takes three steps:

| Download | Connect a model | Get the law data |
| :---: | :---: | :---: |
| From [Releases](https://github.com/zaenzhang/LexOrder/releases/latest)<br>Windows: `lexorder-win-x64-<version>.exe`<br>Mac (Apple silicon): `lexorder-mac-arm64-<version>.dmg`<br>Run it, then start LexOrder | Pick a model in the first-run guide<br>or skip it and open the built-in practice matter<br>[Models](docs/user-guide/models-fusion.md) | Install packs from the statute library page in **Settings**<br>32,213 statutes, 7,098 cases<br>[Steps](docs/user-guide/law-data-and-team-platform.md#law-data-packs) |

<details>
<summary>The installer is unsigned and the system blocks the first start</summary>

- **Windows**: when "Windows protected your PC" appears, choose **More info → Run anyway**.
- **macOS**: open the app once and dismiss the warning, then go to **System Settings → Privacy & Security** and choose **Open Anyway** at the bottom. If the button is missing, run `xattr -dr com.apple.quarantine /Applications/Lexorder.app` in Terminal. There is no Intel build yet.

LexOrder is a developer preview. See [distribution and signing status](docs/lexorder/brand-and-distribution.md).

</details>

## Models, plugins, jurisdictions and platforms

LexOrder does not prescribe a model or require you to change tools. The table shows what is supported today; if you already use WorkBuddy, DeepSeek Harness, Claude Code or Codex, you can connect LexOrder to it.

| Model providers | Plugins | Jurisdictions | Platforms |
| :---: | :---: | :---: | :---: |
| DeepSeek, Bailian, Zhipu, Moonshot, Volcano Ark, Qianfan, Hunyuan, SiliconFlow<br>ChatGPT sign-in, Azure, Google Vertex<br>Any OpenAI-compatible endpoint<br>Local models such as Ollama | Skills · workflows · plugins · MCP connectors<br>Import ChatGPT and Claude plugins<br>Import from GitHub, a folder or a ZIP | Forum, governing laws and comparative laws per matter<br>Full rules and data for mainland China<br>Presets for DE, UK, EU, FR, JP, SG, US, AT and more<br>(coverage differs; Hong Kong is a placeholder) | WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw<br>Claude Code, Codex, Cursor<br>WPS and Word add-ins<br>Feishu, DingTalk, WeCom |
| [Models](docs/user-guide/models-fusion.md) | [Skills and workflows](docs/user-guide/skills-workflows.md) · [Integrations](docs/user-guide/integrations.md) | [Jurisdictions (Chinese)](https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync) | [External assistants](docs/user-guide/external-assistants.md) |

## Use it from other AI assistants

LexOrder offers 26 tools over MCP. WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw, Claude Code, Codex and Cursor can use them to look up statutes, compute deadlines and read case files.

```mermaid
flowchart LR
  A["WorkBuddy · DeepSeek Harness<br/>AutoClaw · OpenClaw<br/>Claude Code · Codex · Cursor"] -- MCP --> B["LexOrder connector<br/>(ships with the desktop app)"]
  B -- stays on this computer --> C["The running LexOrder app"]
  C --> D["Statutes and cases · deadlines and court fees<br/>case files · drafting · handing work over"]
```

**Turn it on in LexOrder**: **Settings → External assistants (外部助手)** → switch on **允许本机的其他助手使用律迹** → choose **复制配置** on your assistant's row, then **打开技能文件夹**.

**Give the configuration to your assistant**: step 5 of the install prompt covers this. Versions for each tool are below.

<details>
<summary><strong>Prompts per tool (WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw, Claude Code, Codex, Cursor and others)</strong></summary>

Copy the one for your tool and replace the bracketed placeholders with what you copied.

<details>
<summary><strong>WorkBuddy</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for WorkBuddy from LexOrder under Settings → External assistants (外部助手) → 接入. Merge it into mcpServers in ~/.workbuddy/mcp.json (or tell me to paste it under Connectors → Custom connector → Configure MCP). Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. Tell me to upload its lexorder folder under Add skill → Upload skill.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>DeepSeek Harness</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for DeepSeek Harness from LexOrder under Settings → External assistants (外部助手) → 接入. Merge it into ~/.dsh/cordis.patch.yml; if the file already has an insert list, add this item to it. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. Copy its lexorder folder to ~/.dsh/skills/ and remind me to start a new session.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>AutoClaw</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for AutoClaw from LexOrder under Settings → External assistants (外部助手) → 接入. Tell me which part goes into the command, arguments and environment variable fields under Settings → MCP services → Add. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. If you support skills, tell me where to put its lexorder folder.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>OpenClaw</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for OpenClaw from LexOrder under Settings → External assistants (外部助手) → 接入. It is an openclaw mcp add command. Run it in the terminal exactly as written. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. Copy its lexorder folder to ~/.openclaw/skills/.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>Claude Code</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for Claude Code from LexOrder under Settings → External assistants (外部助手) → 接入. Add it to your user-level MCP configuration. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. Copy its lexorder folder to ~/.claude/skills/.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>Codex</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for Codex from LexOrder under Settings → External assistants (外部助手) → 接入. It is an mcpServers entry in JSON. Convert it to your own MCP configuration format and add it, keeping the command, arguments and the LEXORDER_CONNECT_DISCOVERY environment variable unchanged. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. If you support skills, put its lexorder folder in your skills directory; otherwise read its SKILL.md and follow it in this conversation.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>Cursor</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for Cursor from LexOrder under Settings → External assistants (外部助手) → 接入. Merge it into mcpServers in your global MCP configuration. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. Read lexorder/SKILL.md in it and add the key points to your rules so you know when to use LexOrder.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

<details>
<summary><strong>Other MCP clients (Cline, Trae, Gemini CLI and others)</strong></summary>

~~~text
Please connect LexOrder to yourself. Follow these steps and tell me the result of each:
1. Below is the configuration I copied for Other MCP clients (Cline, Trae, Gemini CLI and others) from LexOrder under Settings → External assistants (外部助手) → 接入. Add it to your own MCP server configuration, converting the format if needed and keeping the command, arguments and the LEXORDER_CONNECT_DISCOVERY environment variable unchanged. Name it lexorder, do not change any path in it, and leave my other configuration untouched:
[paste the copied configuration here]
2. My LexOrder skill folder is at: [paste the path shown by 打开技能文件夹]. If you support skills or rule files, use the content of lexorder/SKILL.md in it.
3. Reload, list the tools that lexorder provides, then call lexorder_cases and tell me which cases you see.
If a call answers "请先打开律迹，并在 设置 → 外部助手 中打开开关", stop and tell me instead of retrying. The configuration holds no password or token, so do not ask me for one.
~~~

</details>

</details>

**Once connected, you can ask**:

~~~text
Use LexOrder to show Article 577 of the Civil Code with its version.
Use LexOrder to list my cases, then show this case's evidence list and deadline candidates.
Hand "build the fact timeline for this case" to LexOrder's built-in assistant and tell me the result.
~~~

Requires a version after 0.1.0-trial.5. See [External assistants](docs/user-guide/external-assistants.md) for access levels, case scope and where data goes.

## Features

<p align="center">
  <img src="media/readme/fact-timeline.gif" width="820" alt="Fact timeline: events read from every material, each traced to its source page"><br>
  <strong>Fact timeline</strong>: events from the case materials in date order, each with its source file and page · <a href="docs/user-guide/case-tools.md">guide</a>
</p>

| Citation check | Court text message |
| :---: | :---: |
| <img src="media/readme/cite-check.gif" width="410" alt="Citation check"> | <img src="media/readme/court-sms.gif" width="410" alt="Court text message"> |
| Quoted provisions are compared with the statute text and differences are marked · [guide](docs/user-guide/statute-library.md) | Reads the case number, court and hearing time and adds them to the calendar · [guide](docs/user-guide/lexorder-mainland.md) |
| **Evidence catalog** | **Switching jurisdiction** |
| <img src="media/readme/evidence-catalog.gif" width="410" alt="Evidence catalog"> | <img src="media/readme/jurisdiction-switch.gif" width="410" alt="Switching jurisdiction"> |
| Produces the catalog and a paginated PDF bundle · [guide](docs/user-guide/evidence-catalog.md) | Shows the legal sources for the selected region · [guide](docs/user-guide/index.md) |

| Case information | Law data packs | Team platform |
| :---: | :---: | :---: |
| <img src="docs/user-guide-zh/public/images/annotated/case-info-1.png" width="270" alt="Case information"> | <img src="docs/user-guide-zh/public/images/annotated/law-data-annotated-1.png" width="270" alt="Law data packs"> | <img src="docs/user-guide-zh/public/images/annotated/team-platform-1.png" width="270" alt="Team platform"> |
| Identifies the court from the case number<br>[guide](docs/user-guide/lexorder-mainland.md) | Installed from Settings; local regulations per province<br>[guide](docs/user-guide/law-data-and-team-platform.md#law-data-packs) | Self-hosted by the firm; sign in with its address<br>[guide](docs/user-guide/law-data-and-team-platform.md#self-hosted-team-platform) |

### Feature list

| Area | What it does |
| --- | --- |
| **Matters** | One folder per matter · case details (number, court, parties) · forum and governing law set per matter · matter ledger and activity · [guide](docs/user-guide/lexorder-mainland.md) |
| **Materials** | Drop or paste materials and they are filed · PDF, Word, images, `.doc`, `.wps` · OCR · audio transcription · mail and WeChat chat import · redaction · [guide](docs/user-guide/index.md) |
| **Evidence** | Evidence catalog · paginated PDF bundle · Word and Excel catalogs · claims matched to evidence · [guide](docs/user-guide/evidence-catalog.md) |
| **Facts** | Fact timeline with the source file and page for each event · cross-checking several sources · chronology · [guide](docs/user-guide/case-tools.md) |
| **Statutes and cases** | 32,213 statutes and 7,098 cases, available offline · article text and historical versions · filter by region · citation checks with Excel export · [guide](docs/user-guide/statute-library.md) |
| **Deadlines and fees** | Litigation and arbitration deadlines (60 rules for mainland China, adjusted for public holidays) · court fees and interest · court text messages · service records · calendar and reminders · [guide](docs/user-guide/calendar.md) |
| **Drafting** | Litigation, arbitration, administrative and enforcement documents from templates · court layouts · built-in editor · use inside Word and WPS\* · [guide](docs/user-guide/files-documents.md) |
| **Review and research** | Tabular review of contracts and documents · review checklists · entry points to legal databases\* · research wiki · [guide](docs/user-guide/reviews.md) |
| **Assistant** | Chat inside a matter · skills and workflows · scheduled tasks · evaluations · [guide](docs/user-guide/skills-workflows.md) |
| **Models** | Chinese and international providers · any OpenAI-compatible endpoint · local models · multi-model comparison (Fusion) · [guide](docs/user-guide/models-fusion.md) |
| **Extensions** | MCP connectors · plugins (ChatGPT and Claude plugins can be imported) · 26 tools for external AI assistants · [guide](docs/user-guide/external-assistants.md) |
| **Firm** | Self-hosted team platform: accounts, members, sync\* · time tracking · billing and invoices · back office · [guide](docs/user-guide/law-data-and-team-platform.md) |
| **Integrations** | Feishu, DingTalk, WeCom\* · group bot notifications\* · firm OA sync\* · Gmail and Outlook\* · calendar subscription\* · [guide](docs/user-guide/integrations.md) |
| **Data** | Files and data stay on your computer · no usage tracking · [guide](docs/user-guide/settings-privacy.md) |

\* Needs an account or service you configure. Rules and data are most complete for mainland China today; see [feature availability](docs/user-guide/feature-availability.md) for the conditions of each feature. The interface in the screenshots is Chinese; the app also ships in English and other languages.

## Roadmap: next phase

Priorities after `trial.10`. These are planned deliverables; see the [next-phase roadmap](docs/lexorder/plan/NEXT-PHASE-20261211.md) for scope and acceptance criteria.

| Area | Next deliverable | Status |
| --- | --- | --- |
| Release and device acceptance | Resolve remaining Windows tests and long-path issues; verify installation, upgrades, two physical devices and native Word/WPS; advance signing | Ongoing |
| Judgment data foundation | Import traceable documents; normalize courts, causes of action, case categories, instances and dates; distinguish case entries, documents and proceedings, with deduplication and source spans | Planned |
| Court and case-type analytics | Filter by court, cause, instance and period; compare sample distributions, related statutes, disputed issues and judicial reasoning, with traceable cases; start with private lending | Planned |
| Claims and outcomes | Structure and check claims and operative decisions before comparing claim support, monetary distributions, date intervals and appeal outcomes; show each denominator and missing data | Later expansion |
| [ChinaLaw rule checks](docs/lexorder/plan/NEXT-PHASE-20261211.md#lean-中国法形式化接入) | Designed for reuse across applications, ChinaLaw will ship first as an internal LexOrder package. It will check interest during the loan term and after default, showing the basis for each result and any missing facts | Verified fixed samples and model boundary cases. The internal package and matter integration are pending |

The aim is to compare observed samples, such as first-instance private-lending decisions from different courts during the same period. Charts must retain sample sizes, filters, missing fields and links to the underlying documents. The existing library mainly contains guiding, reference, gazette and typical cases; claims and outcome analysis needs additional structured data.

[lean-cn-law](https://github.com/lean-cn-law/lean-cn-law) has merged our contributions on judgment replay, private lending, duplicate insurance and work injuries caused by third parties. LexOrder will start with private lending. Lawyers will be able to check the facts, statutory text and model assumptions behind each result. [Upstream progress](docs/lexorder/plan/PHASE-PLAN-v3.md#97-lean-中国法形式化持续参与) · [Local verification](docs/lexorder/acceptance/ACCEPTANCE-20261207.md#lean-package-20261212)

## Three repositories

```mermaid
flowchart LR
  subgraph PC["Your computer"]
    APP["LexOrder desktop<br/>+ local server"] --- FILES["Project folders<br/>installed statute library"]
  end
  APP -- the endpoints you configure --> LLM["Model providers<br/>or local models"]
  APP -- downloads packs --> DATA["lexorder-law-data<br/>statutes · cases · reference tables"]
  APP -. sign-in and sync, optional .-> TEAM["lexorder-platform<br/>self-hosted team platform"]
```

| [LexOrder](https://github.com/zaenzhang/LexOrder) | [lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) | [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) |
| :---: | :---: | :---: |
| Desktop app and local server | Open law data | Open team backend, Docker Compose |
| Required | Downloaded from Settings | Deployed by a firm for teamwork |

LexOrder is free and collects no usage data. Model requests go from your computer straight to the providers you configure. See [law data and the team platform](docs/user-guide/law-data-and-team-platform.md).

## Documentation

| First time | Find a feature | What changed | Contribute |
| :---: | :---: | :---: | :---: |
| [Getting started](docs/user-guide/getting-started.md)<br>[Guided practice (Chinese)](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice) | [User guide](docs/user-guide/index.md)<br>[Troubleshooting](docs/user-guide/troubleshooting.md) | [What's new (Chinese)](https://zaenzhang.github.io/LexOrder/docs/31-whats-new)<br>[Releases](https://github.com/zaenzhang/LexOrder/releases) | [Run and build from source](docs/lexorder/build-from-source.en.md)<br>[Contribution guide](CONTRIBUTING.md) |

Check generated documents, deadline candidates and citation results against the source materials.

## Contact

For questions about deploying or using LexOrder, email [zaenzhang@outlook.com](mailto:zaenzhang@outlook.com) or open an [issue](https://github.com/zaenzhang/LexOrder/issues).

## Contributing

Bug reports, fixes, documentation and jurisdiction data are all welcome.

- Open an [issue](https://github.com/zaenzhang/LexOrder/issues) with your use case, version, and reproducible steps.
- Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md), then send a focused pull request to `main`.
- Use synthetic materials for tests and demonstrations, following the repository's screenshot, recording, and privacy rules.

## License & acknowledgements

LexOrder is based on [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork), with thanks to Different AI and OpenCode.

Licensed under the [MIT License](LICENSE). Upstream copyright and third-party notices are preserved in [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES/).

<p align="center">
  <a href="docs/user-guide/index.md">Read the guide</a> ·
  <a href="README.md">阅读中文版</a> ·
  <a href="#readme-top">Back to top ↑</a>
</p>
