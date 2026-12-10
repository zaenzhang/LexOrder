# Law data packs and the self-hosted team platform

LexOrder is made of three open-source repositories:

| Part | Repository | Role |
| --- | --- | --- |
| Desktop app and local server | [zaenzhang/LexOrder](https://github.com/zaenzhang/LexOrder) | All case work. The desktop app starts a local server; files and records stay in your project folders. |
| Law data | [zaenzhang/lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) | Mainland China statutes, cases and reference tables, released as versioned data packs. Optional, recommended. |
| Team platform | [zaenzhang/lexorder-platform](https://github.com/zaenzhang/lexorder-platform) | A self-hosted team backend for firms: accounts, firms, members, invites, desktop sign-in and team data sync. Optional. |

Model requests go straight to the providers you connect in **Settings → AI providers**. They never pass through the data repository or the team platform. There is no subscription.

## Law data packs

Data pack downloads ship with development builds after 2026-12-09. If the statute library page in **Settings** has no LexOrder data packs card, your build does not include it yet.

Release 2026.12.09 holds 32,213 statutes (6,717 national, 25,496 local regulations in 31 provinces), 7,098 cases and 9 reference tables. Packs are gzip SQLite files listed in `catalog.json` with their size and SHA-256.

1. Open the statute library page in **Settings**.
2. Install the national statutes pack first. Then install cases and reference tables if you need them.
3. Under local regulations, tick the provinces you work in and install them. The province of a matter's court is suggested automatically. Once the national pack is installed, suggested provinces install on their own.

Each install downloads the pack, checks its checksum and builds a local full-text index. You can cancel at any time; the existing library keeps working. Use **Check for updates** to fetch a newer release.

After installing, statute lookups and citation checks read the installed packs first, then the bundled library, and pick the version in force on the check date. Some data is community-sourced and not verified line by line, so check the official text before you cite it. Sources are listed in the data repository's [README](https://github.com/zaenzhang/lexorder-law-data#readme).

## Self-hosted team platform

The platform's sign-in entry in the app is not wired up yet: the default build hides **Settings → Account**, and a team server address field is in development. Local work is unaffected.

**Administrators** deploy the platform with Docker Compose on a server with a public IP, two domain names (platform and file storage) and ports 80/443 open. Follow the [deploy steps](https://github.com/zaenzhang/lexorder-platform#部署--deploy) in the platform README, register the first account, create the firm and send invite links to colleagues.

**Members** point LexOrder at the platform:

1. Get the platform address from your administrator, for example `https://team.example.com` (no trailing slash).
2. Open **Settings → Environment variables**, add `EIGENWELT_PLATFORM_URL` with that address and save. You can also set the same variable in the system environment before starting LexOrder.
3. Quit and restart LexOrder so the local server picks up the address.

Phase 1 of the platform covers accounts, firms and members, desktop sign-in and team data sync. It returns no models; a model gateway is planned for phase 2. Only content you choose to share in a project's sharing settings is synced. Model keys, passwords and local connection settings are never uploaded.
