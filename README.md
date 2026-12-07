# 律迹 / Lexorder

Lexorder is a local desktop workspace for legal work, based on the open-source LegalWork project. Open a case folder to review, draft, and redline documents using a model provider you configure.

User documentation: [律迹中文手册](docs/user-guide-zh/lw-index.md) and [Lexorder guide](docs/user-guide/index.md), including settings, integrations, email, calendar and recorder help. The bundled `lexorder-help` skill provides Chinese help; `legalwork-help` remains the compatible English help route.

## Download

A public Lexorder installer destination is not configured in this repository. Use the installer supplied for your Lexorder release by the project maintainer, or follow the [local packaging instructions](docs/lexorder/isolation.md). Upstream LegalWork installers are a separate product. The private source repository is not a public download feed.

[Verify downloads](docs/verify-downloads.md) using the release's `SHA256SUMS` file.

[Distribution and signing status](docs/lexorder/brand-and-distribution.md): the local Lexorder packaging command produces an unsigned package. Verify each distributed artifact's actual signature; upstream signing policies are recorded separately in [Code signing policy](CODE_SIGNING_POLICY.md).

Upstream project: [LegalWork by Eigenwelt Labs](https://github.com/eigenweltlabs/legalwork).



## What it does

- **Review & redline** contracts as tracked changes, right in Word.
- **Tabular review** — extract terms across many documents into a sourced grid.
- **Draft** briefs, memos, contracts, and engagement letters.
- **Bring your own model** — AWS Bedrock, Azure OpenAI, or any provider. Your data is only ever shared with the model you choose.
- **Voice mode and recording** — the recorder and its transcription run entirely on this machine. Voice mode is the exception: it streams microphone audio and a chat excerpt to OpenAI under your own OpenAI key, and is off until you start it.
- **Runs on this machine** by default, with manual Lexorder server connection settings when needed.
- **Extend it** with skills, plugins, and MCP connectors, managed in **Settings → Extensions** and shared across every workspace.

## Telemetry and subscription

Lexorder ships with usage telemetry and subscription features disabled. Both
options are controlled by `packages/types/src/lexorder-flags.ts`.

## Develop

Requirements: Node.js + `pnpm@10.27.0`, **Bun 1.4.2+**, the Rust toolchain (Tauri), and the `opencode` CLI on PATH. macOS needs Xcode Command Line Tools; Linux needs the WebKitGTK 4.1 dev packages.

```bash
pnpm install
pnpm dev        # desktop app (isolated dev engine state)
pnpm dev:ui     # web UI only
```

Checks: `pnpm typecheck` · `pnpm build` · `pnpm test:e2e`.

Desktop builds also require the bundled protected-execution resources. See [the sandbox build instructions](docs/security/agent-sandbox.md#build-and-verify) to build them locally or use the platform artifacts from the **Protected execution runtime** workflow. Released installers include these resources; users do not install Docker or Python.

## Contributing

Read `AGENTS.md` first. Run `pnpm install`, then verify with `pnpm typecheck` and `pnpm test:e2e` before opening a PR.

## License

MIT — see `LICENSE`.

## Acknowledgements

Lexorder is based on LegalWork by Eigenwelt Labs. We thank the teams at Different AI and Opencode for previous work. Upstream copyright and third-party notices remain in `LICENSE` and `THIRD_PARTY_NOTICES/`.