# Run and build from source

You do not need to compile anything to use LexOrder: download the installer for your system from [Releases](https://github.com/zaenzhang/LexOrder/releases/latest). This page is for people who want to change the code or package it themselves.

Prepare Node.js (see [.nvmrc](../../.nvmrc)), pnpm (see [package.json](../../package.json)), and Bun. The current CI uses Bun 1.4.4. See the [development and packaging guide](isolation.md) and [protected execution instructions](../security/agent-sandbox.md#build-and-verify) for desktop runtime and platform dependencies.

~~~bash
git clone https://github.com/zaenzhang/LexOrder.git
cd LexOrder
pnpm install   # also prepares the practice data from lexorder-law-data; rerun with pnpm law-data:prepare
pnpm dev
~~~

`pnpm dev` starts the Electron development app. Use `pnpm dev:ui` for the web interface alone.

## For developers: repository map and common checks

| Directory | Responsibility |
| --- | --- |
| `apps/app` | Frontend surfaces for cases, conversations, and settings |
| `apps/desktop` | Electron desktop integrations and packaging |
| `apps/server` | Server, workflows, document processing, and tool APIs |
| `packages/types` | Shared types and contracts |
| `docs/user-guide-zh` / `docs/user-guide` | Chinese and English user guides |
| `docs-site` | Chinese documentation site build and deployment |

See [docs/lexorder/architecture.md](architecture.md) (Chinese) for the architecture and the interfaces between the three repositories.

Run checks appropriate to your change:

~~~bash
pnpm typecheck
pnpm docs:generate
pnpm docs:check
~~~

Use the relevant package scripts and [AGENTS.md](../../AGENTS.md) for desktop builds and server tests. For documentation site changes, run `pnpm install --frozen-lockfile` and `pnpm build` inside `docs-site`.
