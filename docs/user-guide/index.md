# Lexorder user guide

Lexorder runs an assistant against the files, models and connected services you choose. Project folders work on the computer running Lexorder; connectors provide access to the services you connect. Model requests go to the selected provider. Local execution does not mean every model or connector operates offline.

This manual is bundled with the app. Ask the assistant a question about Lexorder to use the `legalwork-help` skill. Start with the [screen map](screens.md) to find the right surface. The generated [screen inventory](screens.json), live UI, account access, permissions and enabled integrations establish what is available in your session.

The default Lexorder distribution uses local projects and your own model providers, with no subscription. Law data comes from the open [lexorder-law-data](https://github.com/zaenzhang/lexorder-law-data) repository, and firms can self-host the open [lexorder-platform](https://github.com/zaenzhang/lexorder-platform) for accounts and team sync; see [Law data packs and the team platform](law-data-and-team-platform.md). Third-party Eigenwelt account, subscription and managed-service instructions elsewhere in this guide describe the upstream hosted service and apply only when those features are enabled for your installation.

## Find the right topic

| Question | Read |
| --- | --- |
| How do I use and configure my Personal Assistant? | [Personal Assistant](assistant.md) |
| How do I get started? | [Getting started](getting-started.md) |
| How do I download statutes and cases, or connect to my firm's own team server? | [Law data packs and the team platform](law-data-and-team-platform.md) |
| How do I download, import or update statutes in Settings? | [Statute library](statute-library.md) |
| How do I let WorkBuddy, DeepSeek Harness, AutoClaw or another assistant on this computer use Lexorder? | [External assistants](external-assistants.md) |
| What does each screen do, and where is it? | [Screen map](screens.md) |
| How do folders, workspaces, chats and connected services work? | [Workspaces and chats](workspaces-chats.md) |
| How do I manage clients, matters and the Back Office data model? | [Back Office](back-office.md) |
| How do I record time for myself or colleagues, use the stopwatch, review fees or invoice a client? | [Time tracking and billing](time-tracking.md) |
| How do I create a matter, link folders, set project details or share it? | [Projects and sharing](projects-sharing.md) |
| Where are a matter's case tools, and how do I return to work I left in one? | [Case tools](case-tools.md) |
| How do I connect a model, change reasoning, or use Fusion? | [Models and Fusion](models-fusion.md) |
| 如何选择中文 OCR、本机版面解析服务并比较样张？ | [中文 OCR 使用说明](12-ocr.md) |
| How do I open, edit, redline or export files? | [Files and document editors](files-documents.md) |
| How do I make a Chinese evidence catalog and matching PDF bundle? | [Evidence catalog](evidence-catalog.md) |
| 如何批量脱敏材料、统一代称并还原副本？ | [材料脱敏与还原](13-redaction.md) |
| Where are Lexorder's mainland deadlines, drafting, citation checks, SMS and ledger tools? | [Mainland matter tools](lexorder-mainland.md) |
| 律迹引擎（可选的旧组件）如何安装、查看状态、搬机和重建？ | [律迹引擎](engine.md) |
| How do I set an arbitration institution, use commercial or labor arbitration templates, and check rule versions? | [Arbitration guide (Chinese)](18-arbitration.md) |
| How do I use LegalStorage (available when connected to a team platform): share folders, see versions or restore from Trash? | [LegalStorage](files-documents.md#legalstorage) |
| How do I connect cloud storage or a network share? | [Connected storage](connected-storage.md) |
| How do I create, import, edit or share a reusable workflow? | [Skills and workflows](skills-workflows.md) |
| How do connectors, plugins, browser tools and Computer Use work? | [Integrations](integrations.md) |
| How do I use Austrian RIS without an account? | [Austrian RIS](integrations.md#austrian-ris) |
| How do I add Gmail or Outlook email? | [Email setup](email.md) |
| Can the assistant read encrypted email or check a signature? | [Encrypted and signed email](email.md#encrypted-and-signed-email-smime) |
| Where is my work list or intake submission? | [Tasks and intake](tasks-intake.md) |
| How do Calendar, deadlines, reminders and subscriptions work? | [Calendar](calendar.md) |
| How do I run the assistant later or repeatedly? | [Scheduled tasks](scheduled-tasks.md) |
| How do I compare documents and inspect their evidence? | [Tabular Review](reviews.md) |
| How do I maintain and use firm knowledge pages? | [Wiki](wiki.md) |
| How do I save or reopen a dashboard or report? | [Dashboards](dashboards.md) |
| How do I get a small app of my own, put it in the sidebar or share it with my firm? | [Apps](apps.md) |
| How do I compare models on my own legal tasks? | [Evaluations](evaluations.md) |
| How do recording, dictation and Voice Mode differ? | [Audio](audio.md) |
| How do I configure transcription models, dictation and meeting detection? | [Recorder settings](recorder-settings.md) |
| How do I use Lexorder inside Word, Excel or PowerPoint? | [Office Add-ins](office-addins.md) |
| How do I use Lexorder templates, formatting and citation checks in WPS Writer? | [WPS 文字加载项](../user-guide-zh/20-wps-addin.md) |
| How do I connect a firm’s OA system, sync matters or resolve field conflicts? | [Mainland matter tools](lexorder-mainland.md) |
| How do I connect Feishu, DingTalk or WeCom custom apps, sync case dates or import group messages? | [IM custom apps](../user-guide-zh/21-im-apps.md) |
| Where are privacy, secrets, permissions and other settings? | [Settings and privacy](settings-privacy.md) |
| Why is something unavailable, disconnected or not saving? | [Troubleshooting](troubleshooting.md) |
| What is this button called in my language? | [Localization](localization.md) and [all UI translations](i18n.json) |
| Is this feature available on my platform or in this build? | [Feature availability](feature-availability.md) |

## Navigation

The sidebar and navigation rail open the available app pages. Open **Projects**, project pages, **Calendar**, **Scheduled**, **Wiki**, a dedicated Recorder page and the other apps you added to the sidebar. **Home**, **Projects** and **Back Office** are always in the navigation rail; everything else there is an app, and you choose which ones in the **App library** or under **Customize navigation** ([Apps](apps.md)). In Lexorder, **Scheduled** and **Workflows** start switched off; add them there when you need them. Select the intended folder/project before starting matter work. Memory Drive and document tabs keep files beside the conversation. Settings contains an overview and the sections listed in [Settings and privacy](settings-privacy.md).

English labels in this manual identify controls. Their exact translations are in the bundled i18n reference. A translation key by itself is not evidence that a feature is exposed: some keys belong to older or hidden screens.

| 如何配置国内邮箱、将邮件附件入案、发送邮件或整理微信聊天记录？ | [国内邮箱与微信材料](../user-guide-zh/16-mail-wechat.md) |

| Settings → Customization → group bots; Calendar → Subscribe; Files → Open with → WPS | Configure message destinations, understand calendar subscription availability and open local documents in WPS on Windows. | [Integrations](15-integrations.md) |
