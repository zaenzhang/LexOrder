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

Release 2026.12.29 holds 45,502 statutes (8,348 national, 37,154 local regulations and rules in 31 provinces), 7,098 cases, 6 reference tables and the mainland China practice data (deadline rules, holiday calendars, document templates and styles, review libraries, court and arbitration directories, causes of action, 75 curated statutes, and the area names, research methods and note template used by [research notes](wiki.md#research-notes)). Lexorder comes with a copy of the practice data, so deadlines, drafting and citation checks work offline; **Settings > Statute library** can update it when the data repository publishes a newer release. Packs are gzip SQLite files listed in `catalog.json` with their size and SHA-256.

1. Open the statute library page in **Settings**.
2. Install the national statutes pack first. Then install cases and reference tables if you need them.
3. Under local regulations and rules, tick the provinces you work in and install them. The province of a matter's court is suggested automatically. Once the national pack is installed, suggested provinces install on their own.

Each install downloads the pack, checks its checksum and builds a local full-text index. You can cancel at any time; the existing library keeps working. Use **Check for updates** to fetch a newer release.

### Update to a new release

LexOrder checks the data repository for a new release about once a day in the background. If an installed pack, including the practice data that came with LexOrder, has changed content in the new release, a **Statute library update** card with the release number appears at the bottom of the sidebar. It lists the packs that changed. Packs that were only renumbered in a release are not listed.

1. Click the card. It opens **Settings > Statute library**.
2. The packs that changed show **Installed** with the old version and **update available**. Click **Update** on each pack you want.
3. When a pack is done, its row shows **Updated to** and the version.

Click **Release notes** next to the latest data version to read what changed in the release. Click **Dismiss** (the **X**) on the card to hide it. It returns when the next release has changes for your packs.

Updates take effect at once: open statute and case searches, deadline rules, templates and directories read the new data without restarting LexOrder. Copies already saved in your own library are not changed. This includes templates and review packs you imported. Import them again if you want the new version.

After installing, statute lookups and citation checks read the installed packs first, then the bundled library, and pick the version in force on the check date. Some data is community-sourced and not verified line by line, so check the official text before you cite it. Sources are listed in the data repository's [README](https://github.com/zaenzhang/lexorder-law-data#readme).

## Self-hosted team platform

Sign in under **Settings → Team platform**. Local work is unaffected if you never sign in.

**Administrators** deploy the platform with Docker Compose on a server with a public IP, two domain names (platform and file storage) and ports 80/443 open. Follow the [deploy steps](https://github.com/zaenzhang/lexorder-platform#部署--deploy) in the platform README, register the first account, create the firm and send invite links to colleagues.

**Members** point LexOrder at the platform:

1. Get the platform address from your administrator, for example `https://team.example.com`.
2. Open **Settings → Team platform**, enter it under **Platform address** and click **Sign in**.
3. Sign in in the browser, choose your firm and return to LexOrder. The page then shows your name and firm.

Use **Sign out** to leave, and sign out before changing the address. No restart is needed.

**Intake mailbox.** When an administrator sets up the firm's mailbox under the firm page → **收件邮箱** on the platform, each new mail there becomes a task in every member's **Tasks** list, with its attachments. To file one in a matter, open the task, choose the project at the top (only a project that shares tasks with the firm), expand **Original message** and choose **File in project**. The whole mail (the task attachment `原始邮件.eml`) and its attachments are saved in the project and read into the chronology, as when you import an email into the project. Filing the same mail twice saves it once. The first time needs the platform sign-in, because the mail is downloaded from the platform. Mails over 24 MB are not kept by the platform; the task says so and has no **File in project** button.

Phase 1 of the platform covers accounts, firms and members, desktop sign-in and team data sync. It returns no models; a model gateway is planned for phase 2. Only content you choose to share in a project's sharing settings is synced. Model keys, passwords and local connection settings are never uploaded.
