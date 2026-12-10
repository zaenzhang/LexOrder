<a id="readme-top"></a>

<p align="center">
  <img src="media/luji-app-icon.png" alt="Lexorder / 律迹 logo" width="88" height="88">
</p>

<h1 align="center">An open-source AI workspace for legal work</h1>

<p align="center">
  <strong>Turn case materials into work you can review.</strong><br>
  Local first · Your models · Many jurisdictions · Plugins &amp; MCP · Works inside WorkBuddy and other assistants
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-173C47?style=flat-square&labelColor=263238" alt="MIT License"></a>
  <a href="https://github.com/zaenzhang/LexOrder/actions/workflows/docs-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/zaenzhang/LexOrder/docs-pages.yml?branch=main&style=flat-square&label=docs&labelColor=263238" alt="Documentation deployment status"></a>
  <a href="#get-started"><img src="https://img.shields.io/badge/status-developer_preview-BA894A?style=flat-square&labelColor=263238" alt="Developer preview"></a>
  <a href="docs/user-guide/skills-workflows.md"><img src="https://img.shields.io/badge/extend-skills_%2B_MCP-497E78?style=flat-square&labelColor=263238" alt="Skills and MCP extensions"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

<p align="center">
  <a href="docs/user-guide/index.md"><strong>User guide</strong></a> ·
  <a href="docs/user-guide/getting-started.md">Quick start</a> ·
  <a href="#develop-locally">Run from source</a> ·
  <a href="https://github.com/zaenzhang/LexOrder/issues">Feedback</a>
</p>

---

**LexOrder** brings case files, conversations, evidence, documents, and case administration into one desktop workspace. Use the models and tools you choose, and return to the original materials to check the results.

Built on [LegalWork](https://github.com/eigenweltlabs/legalwork) and OpenCode, it adds workflows for Chinese legal practice and remains extensible through skills, workflows, plugins, and MCP connectors.

## Follow the work through a case

<p align="center">
  <strong>Case files</strong> → <strong>Evidence</strong> → <strong>Review &amp; draft</strong> → <strong>Citation checks</strong> → <strong>Export &amp; retain</strong>
</p>

Start with the step your case needs. The [guided practice matter](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice) walks through actual files, review reports, and registration receipts; its instructions are currently in Chinese.

## Not tied to one model, tool or workspace

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Many interfaces</h3>
      <p>Choose your models: presets for DeepSeek, Alibaba Bailian, Zhipu, Moonshot, Volcano Ark, Baidu Qianfan, Tencent Hunyuan and SiliconFlow; ChatGPT sign-in, Azure and Google Vertex; any OpenAI-compatible endpoint; and local models such as Ollama. Outward, LexOrder offers a server HTTP API and MCP.</p>
      <a href="docs/user-guide/models-fusion.md">Configure models →</a>
    </td>
    <td width="50%" valign="top">
      <h3>Many kinds of extension</h3>
      <p>Combine skills, workflows, plugins and MCP connectors. Import ChatGPT and Claude plugins directly, or import from a GitHub repository, a folder or a ZIP, and review the permissions each one asks for first.</p>
      <a href="docs/user-guide/skills-workflows.md">Skills and workflows →</a> · <a href="docs/user-guide/integrations.md">Integrations →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Many jurisdictions</h3>
      <p>Each matter records its own forum, governing laws and comparative laws. Mainland China has full deadline rules, citation checks, document templates and law data. Presets also cover Germany, the UK jurisdictions, the EU, France, Japan, Singapore, US federal and several states, Austria and international law, and skills and workflows can be filtered by jurisdiction. Rule coverage differs by jurisdiction; Hong Kong is a placeholder for now.</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/19-jurisdictions-sync">Jurisdiction settings (Chinese) →</a>
    </td>
    <td width="50%" valign="top">
      <h3>Lives inside the assistant you already use</h3>
      <p>You do not have to move to a new workspace. Turn on <strong>Settings → External assistants</strong> and WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw, Claude Code, Codex, Cursor and other MCP clients can call 26 LexOrder case tools: statute and case lookups, deadlines, case files and drafting. Add-ins bring it into WPS and Word as well.</p>
      <a href="docs/user-guide/external-assistants.md">External assistants →</a>
    </td>
  </tr>
</table>

## Built around everyday legal work

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 · Cases &amp; evidence</h3>
      <p>Organize files, case details, and jurisdiction in a project. Prepare evidence catalogs, claims-to-evidence links, chronologies, and PDF bundles.</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/04-evidence">Explore evidence workflows →</a>
    </td>
    <td width="50%" valign="top">
      <h3>02 · Drafting &amp; review</h3>
      <p>Draft from templates, extract findings from multiple documents into a sourced review table, and inspect and revise results in the document editor.</p>
      <a href="docs/user-guide/reviews.md">Explore document review →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>03 · Sources &amp; citations</h3>
      <p>Choose sources for the case's jurisdiction. Check statutes, article numbers, and quotations, with source locations and unresolved items available for review.</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/07-cite-check">Explore citation checks →</a>
    </td>
    <td width="50%" valign="top">
      <h3>04 · Deadlines &amp; case administration</h3>
      <p>Calculate and register deadlines, organize court messages and service records, and continue with the actions you have confirmed.</p>
      <a href="https://zaenzhang.github.io/LexOrder/docs/03-deadlines">Explore deadline tools →</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>05 · Your models &amp; data</h3>
      <p>Choose providers and compatible endpoints. Configure local or remote OCR and transcription services, with their data destinations documented.</p>
      <a href="docs/user-guide/models-fusion.md">Connect your models →</a>
    </td>
    <td width="50%" valign="top">
      <h3>06 · Composable workflows</h3>
      <p>Extend the workspace with skills, workflows, plugins, and MCP. Connect Office, storage, email, and collaboration services where supported.</p>
      <a href="docs/user-guide/skills-workflows.md">Explore skills &amp; workflows →</a>
    </td>
  </tr>
</table>

### Focus on the work product

| What you want to do | What you can inspect and review |
| --- | --- |
| Organize case materials | Evidence catalogs, claims-to-evidence links, chronologies, Word / Excel exports, and PDF bundles |
| Draft or review documents | Template drafts, sourced review tables, and editable documents |
| Check citations | Verification reports, source locations, statute versions, and unresolved items |
| Handle deadlines and service | Calculation details, proposed dates, confirmed registrations, and action receipts |

See [feature availability](docs/user-guide/feature-availability.md) for platform and configuration requirements. Mainland China workflows are covered in the [Chinese manual](https://zaenzhang.github.io/LexOrder/docs/). Check generated documents, proposed deadlines, and citation results against the original materials.

## Local first. Your choice of models.

- **Case-centered work.** Keep materials, conversations, and work products together in accessible project folders.
- **Your providers.** Connect your own model providers, compatible endpoints, or local model services, and choose models for each task.
- **Flexible deployment.** Run the desktop app and server locally, or connect to a self-hosted server using its URL and token. Firms can self-host a team platform.
- **Documented data destinations.** Cloud models, remote OCR, cloud transcription, research services, and connectors receive the content required by your configuration. See [data destinations](https://zaenzhang.github.io/LexOrder/docs/10-destinations).
- **Works with your other assistants.** Turn on **Settings → External assistants** and MCP clients on the same computer (WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw, Claude Code and others) can use 26 LexOrder case tools, optionally read-only and limited to selected cases. See [External assistants](docs/user-guide/external-assistants.md).
- **No subscription, no telemetry.** Upstream plans, subscriptions and usage analytics are disabled by default. See [lexorder-flags.ts](packages/types/src/lexorder-flags.ts).

## Three repositories

| Repository | What it holds | When you need it |
| --- | --- | --- |
| **[LexOrder](https://github.com/zaenzhang/LexOrder)** (this one) | The desktop app and the local server it starts. All case work happens here. | Always |
| **[lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data)** | Mainland China statutes (32,213), cases (7,098) and 9 reference tables, released as versioned data packs | Install from the statute library page in **Settings**. See [law data packs](docs/user-guide/law-data-and-team-platform.md#law-data-packs) |
| **[lexorder-platform](https://github.com/zaenzhang/lexorder-platform)** | An open-source, self-hosted team backend: accounts, firms, members and invites, desktop sign-in, and team data sync. Deployed with Docker Compose. | For firms working together. See [self-hosted team platform](docs/user-guide/law-data-and-team-platform.md#self-hosted-team-platform) |

~~~text
LexOrder desktop ── local server ── project folders + installed statute library
      │                  │
      │                  └─ downloads packs ─▶ lexorder-law-data (public GitHub Release)
      └─ sign-in and team sync (optional) ─▶ the firm's own lexorder-platform

Other assistants on this computer (optional) ── MCP connector ─▶ the running LexOrder app
~~~

Model requests go straight to the providers you configure; they never pass through the team platform.

## Get started

> [!NOTE]
> LexOrder is a developer preview. Features depend on the version, platform, and configured services. See [distribution and signing status](docs/lexorder/brand-and-distribution.md) and the [code signing policy](CODE_SIGNING_POLICY.md) for signing details.

**Download:** get `lexorder-win-x64-<version>.exe` (Windows 10/11 x64) from [Releases](https://github.com/zaenzhang/LexOrder/releases/latest) and run it. The installer is not signed yet: when Windows shows "Windows protected your PC", choose **More info → Run anyway**. First start walks you through model, usual region and document editor; you can skip all of them and try the built-in synthetic practice matter. Download statutes and cases under **Settings → Statute library**.

**macOS (Apple silicon):** download `lexorder-mac-arm64-<version>.dmg`, open it and drag Lexorder into Applications. The package has no Apple developer signature, so the first start is blocked: open it once and dismiss the warning, then go to **System Settings → Privacy & Security** and choose **Open Anyway** at the bottom. If that button does not appear, run `xattr -dr com.apple.quarantine /Applications/Lexorder.app` in Terminal and open it again. There is no Intel build yet.

| You want to… | Start here |
| --- | --- |
| Use LexOrder for the first time | [Getting started](docs/user-guide/getting-started.md) · [Chinese guided practice](https://zaenzhang.github.io/LexOrder/docs/26-trial-practice) |
| Find a feature or solve a problem | [User guide](docs/user-guide/index.md) · [Troubleshooting](docs/user-guide/troubleshooting.md) |
| Connect models or services | [Models](docs/user-guide/models-fusion.md) · [Integrations](docs/user-guide/integrations.md) |
| Run, build, or contribute | [Local development](#develop-locally) · [Contribution guide](CONTRIBUTING.md) |

## Develop locally

Prepare Node.js (see [.nvmrc](.nvmrc)), pnpm (see [package.json](package.json)), and Bun. The current CI uses Bun 1.4.4. See the [development and packaging guide](docs/lexorder/isolation.md) and [protected execution instructions](docs/security/agent-sandbox.md#build-and-verify) for desktop runtime and platform dependencies.

~~~bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install
pnpm dev
~~~

`pnpm dev` starts the Electron development app. Use `pnpm dev:ui` for the web interface alone.

<details>
<summary><strong>For developers: repository map and common checks</strong></summary>

| Directory | Responsibility |
| --- | --- |
| `apps/app` | Frontend surfaces for cases, conversations, and settings |
| `apps/desktop` | Electron desktop integrations and packaging |
| `apps/server` | Server, workflows, document processing, and tool APIs |
| `packages/types` | Shared types and contracts |
| `docs/user-guide-zh` / `docs/user-guide` | Chinese and English user guides |
| `docs-site` | Chinese documentation site build and deployment |

See [docs/lexorder/architecture.md](docs/lexorder/architecture.md) (Chinese) for the architecture and the interfaces between the three repositories.

Run checks appropriate to your change:

~~~bash
pnpm typecheck
pnpm docs:generate
pnpm docs:check
~~~

Use the relevant package scripts and [AGENTS.md](AGENTS.md) for desktop builds and server tests. For documentation site changes, run `pnpm install --frozen-lockfile` and `pnpm build` inside `docs-site`.

</details>

## Build LexOrder with us

Contributions to workflows, documentation, jurisdiction resources, and bug fixes are welcome.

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
