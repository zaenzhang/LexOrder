# Integrations

Open in Lexorder: [Integrations](legalwork://app/settings/extensions).

## Find and connect a service

Open the **App library** and choose **Integrations** in the switch at the top; **Apps** in the same switch takes you back. Integrations open in the same place as the apps, with the switch in the same spot. The **Integrations** card in **Settings** and older settings links open this page. Browse **Popular**, **Communication**, **Files & storage**, **Legal databases**, **Practice management** and **Research & productivity**, or use **Search integrations**. Select a category to see its complete list. The categories describe what a connection helps you do. Small tags on connector rows and detail pages show how they work: **Skill**, **MCP**, **Integration API**, **File Storage Integration** or **Saved browser login**. A connection can have more than one tag. A badge such as **1 connection** or **2 connections** shows how many saved connections you already have for that provider. The detail page says **No connections yet** when none have been added. Website entries show **1 saved login** or **2 saved logins**. This counts saved accounts, not verified sign-in.

Select a connector to open its detail page and choose **Connect**. To set up a connection directly from the catalogue, use the **+** beside it. This starts sign-in or opens the setup dialog while keeping the catalogue in place. Complete the requested sign-in or setup. Some services open a browser; others ask for a key, server address or username and password. Saved browser login entries let you save your own logins for the in-app browser.

Saved connections appear under **Installed** on the left. When you finish adding a file connection or website login, its own page opens. Named storage connections and saved website accounts stay in this list; the browse categories show their general providers with a connection count. Select an installed connection to inspect it, choose **Manage** to change its settings, or use its remove button. The detail page puts **Firm managed** or **My own** beside the name, followed by status, ownership and access information. File sources are labeled **File Storage Integration**. Choose **Manage** for account, reconnect and disconnect controls. Firm-managed connections retain the access rules set by your firm.

After a network interruption, Lexorder retries failed remote connections in the background. Sending a chat message does not wait for those retries. A service that is still disconnected remains unavailable until it reconnects; check its status under **App library > Integrations** if your task needs it. Connections that require sign-in or that you disabled are not automatically reconnected.

File sources and saved website logins support multiple named connections. Choose **Add another connection** for file sources or **Save another login** for websites, or add the same provider again from the catalogue. Give each entry a distinct name. Each has its own settings and removal action. The general provider page lists saved instances under **Your connections**, or **Your saved logins** for websites; an individual entry page shows only that entry. Connected cloud drives also offer **Add folder view** to create named locations within the existing account. Native account services retain the account choices supported by that service; a folder view does not create a second sign-in.

For a service outside the catalogue, choose **Add > Custom connection** and enter the connection details supplied by the provider. Choose **Add > Import connection** for a supported package or repository, review the requested access, and complete any remaining setup. Removing an imported connection package also removes its included capabilities from the shared library. Existing projects use the updated library.

Adding or editing a shared custom connection refreshes it across your projects before setup completes. If a firm connector has invalid settings, Lexorder skips that connector and keeps the app available. Ask your firm's administrator to correct it in the platform's **Knowledge Hub > Integrations**.

The chat tool picker has three groups: **Workflows**, **Skills** and **Integrations**. Integrations combines installed packages, MCP connections, signed-in app accounts, named file storage, website logins and installed firm connections in one list. Select any integration to insert its chip into your message. The chip tells the agent which connection to use and stays visible inline in the sent message. Use **Configure** to manage items in the matching library.

Reusable instructions live under **Workflows > Skills**. The Workflows page also has **Workflows** and **Review prompts** tabs.

Removing a connection can take a moment. **Removing…** and a spinner remain visible until it finishes; the removal and cancel buttons are disabled to prevent repeated requests. If removal fails, the connection remains available and an error is shown.

## Mainland matter services

The existing catalogue includes **Communication → 邮箱账号** for IMAP/SMTP accounts and **飞书 / 钉钉 / 企业微信 → 群提醒 / 企业应用** for group Webhooks and enterprise-app credentials. These services use their original provider icons. **Legal databases** offers official MCP connections for 北大法宝, 威科先行 and 元典. Their website-login entries, and the beck-online website-login entry, are removed from the catalogue and onboarding. **Wiki → 法律资料** links directly to the corresponding MCP entry and preserves the resource scope and filters on return.

### Sync one saved item or import group messages

1. Open a matter's **Calendar** and open the saved deadline or hearing you want to send. Save any calendar edits before continuing.
2. Choose **Sync this item** (**同步这一项**) and select **Feishu**, **DingTalk** or **WeCom**. If setup is needed, choose **Configure enterprise app**, complete the same form used under **App library > Integrations > Communication > provider > Enterprise app**, then choose **Return to sync and refresh settings**. Saving configuration sends no calendar item.
3. Choose **Preview this item**. Lexorder reloads the settings and checks the original saved item version. If the item changed, close and reopen it in Calendar before continuing. The preview is restricted to that item; it cannot switch to another matter's item.
4. Check the recipient, operator or calendar, date, time zone and destination domain. Choose **确认同步这一项** to send the selected operation, or **返回** to return without sending. The result appears beside the original calendar item. For an uncertain result, check the platform record before linking its ID or retrying.

Only saved, active deadlines and supported hearings within the next 30 days are eligible. Feishu and DingTalk support their configured task and calendar operations; WeCom supports calendar operations. Previewing never writes to the platform. Calendar synchronization does not recalculate legal deadlines or upload case files.

For Feishu group messages, open **Files > Import materials > Connected apps** (**文件 → 导入材料 → 已连接的应用**). Only configured apps with supported message-reading capability appear. Read and review a page before choosing **将当前页存入案件材料**; then use **打开文字记录** or **打开来源文件** to inspect the saved files. Changing pages does not save the previous page. DingTalk and WeCom do not provide group-history reading through the currently connected enterprise-app adapters. This import screen contains no task, calendar or message-send action.

### Official Chinese legal research MCP services

1. Open **App library > Integrations > Legal databases** and select **北大法宝 · 法规检索 MCP**, **北大法宝 · 案例检索 MCP**, **威科先行 · 综合法律 MCP**, **元典 · 法律法规 MCP** or **元典 · 案例文书 MCP**.
2. Choose **Connect**. PKULaw and YuanDian require the provider's MCP access token or API key. Enter it in **API token**. Wolters Kluwer uses its official OAuth sign-in through the existing MCP connection flow.
3. Check the resulting connection status before asking the assistant to use the service. If connection fails, the setup dialog remains open for correction or cancellation. Use **Open setup guide** for the provider's current credential and entitlement requirements.

Website subscriptions and saved browser passwords do not authorize an MCP connection. MCP tools, query quotas and full-text access depend on the provider and your account. Queries are sent to the connected provider when its tools are used; switching the content-library jurisdiction does not sign in or make a query. Existing saved credentials are not deleted by removing these catalogue entries. No official beck-online MCP preset is offered without a verified provider source.

Provider setup: [PKULaw](https://mcp.pkulaw.com/docs?doc=mcp-integration), [Wolters Kluwer](https://mcp.wkinfo.com.cn/docs), [YuanDian](https://open.chineselaw.com/mcp-config/).

**快递查询 → 快递鸟 / 快递 100** and **涉诉查询 → 元典开放平台** save and clear each vendor's credentials independently. Saving a key does not grant automatic queries: choose matters under **允许自动查询的案件** and use **保存本服务的案件授权** for 快递鸟 or 元典. 快递 100 supports manual queries only. **案件同步 → 律所 OA** holds connection settings; associations, conflicts and sync records are handled in Back Office. See [delivery tracking](../user-guide-zh/08-sms-service.md), [matter monitoring](../user-guide-zh/09-ledger-watch.md) and [OA](../user-guide-zh/21-oa.md).

## SharePoint and Dropbox connection methods

SharePoint and Dropbox each have one provider entry in **Files & storage**. Use **+** or open the provider and choose **Connect**. In **Connection method**, keep **Connect with Lexorder** to use the app's standard sign-in. Choose **Custom SharePoint** or **Custom Dropbox** to configure the separate connection with your own app details. Existing custom connections remain in **Installed** with those names.

For Dropbox, give the file connection a name, choose its folder and access, then choose **Connect Dropbox**. Complete the sign-in in the browser. The setup dialog stays open until Dropbox confirms sign-in. Then the dialog closes and the new connection's page opens. Cancelling or failing a new sign-in removes the unfinished connection; it is not reported as a completed connection. An existing account that needs sign-in is marked **Sign in to use it** on its detail page.

## Baidu Netdisk and Quark Netdisk

Baidu Netdisk (**百度网盘**) is an optional integration that uses the official Baidu Netdisk open platform. It appears in **Files & storage** only after you add a Baidu Netdisk open platform app: open **Settings > Secrets** and use **Environment variables > Add secret** to add `LEXORDER_BAIDU_PAN_APP_KEY` (AppKey), `LEXORDER_BAIDU_PAN_SECRET_KEY` (SecretKey) and `LEXORDER_BAIDU_PAN_APP_ID` (AppID), then restart Lexorder. Register `http://localhost:49000/callback` as the app's authorization callback address.

To connect, give the file connection a name, enter a folder path (for example `/apps/LexOrder`, or leave it empty for the whole netdisk), choose its access, then choose **Connect 百度网盘** and sign in in the browser, or scan with the Baidu Netdisk app. You can then browse folders, search by file name, read and download files, upload files and create folders. Baidu Netdisk usually lets apps write only under `/apps/<app name>/`; writing elsewhere reports missing permission. Empty files cannot be uploaded, and Baidu limits download speed for accounts without a membership.

Quark Netdisk has no public developer platform, so Lexorder does not connect to it. Download the files from Quark Netdisk first, then add them to the project folder.

## GitHub

The GitHub connector gives the assistant access to repositories, issues, and pull requests through GitHub's official MCP server. Sign in using your GitHub account. GitHub requests the `repo` scope, which grants read and write access to public and private repositories within your account's access. [GitHub OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)

1. Open **App library > Integrations**, search for **GitHub**, select it, and choose **Connect**.
2. Choose **Copy code and open GitHub**. Paste the one-time code on GitHub and review and approve the registered application shown by GitHub. Its OAuth client name can remain **LegalWork**; verify that registered identity instead of expecting it to be renamed by Lexorder.
3. Return to Lexorder and select **Done** after it confirms the connection. Find **GitHub** under **Installed** or in the chat tool picker's **Integrations** group.

If the code expires, restart sign-in to get a new one. If your organization restricts third-party apps, ask its GitHub administrator to approve the app. [GitHub OAuth device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow)

## Austrian RIS

The built-in Austrian RIS integration searches Austria's official legal information system. It can search legislation and decisions, read legal texts and historical versions, check validity on a date, and inspect related publications and changes. It is based on [Matteo Bürgler’s RIS MCP server](https://github.com/mburgler/ris-mcp-worker).

1. Open **App library > Integrations > Legal databases** and select **Austrian RIS**.
2. Choose **Connect** or the **+** beside the entry to open its setup panel, then choose **Enable RIS**. No RIS account, API key or separate installation is required.
3. Choose **Test connection** to check whether RIS is reachable. The server owner can enable, disable and test the integration. Organization policy can prevent activation.
4. Ask a legal research question in chat, naming the law or decision and the relevant date. For example: “Use Austrian RIS to read § 1295 ABGB in the version in force on 1 January 2025 and link the original source.” To select it explicitly, open the chat's tool picker, choose **Integrations**, then **Austrian RIS**. The entry appears when RIS is enabled and allowed on the server used by that chat. Selecting it adds a chip to your message; it does not install a separate MCP connection. If the entry is missing, check RIS activation in Settings and whether your organization permits it.
5. To stop using it, open its entry under **Installed**, choose **Manage**, then **Disable RIS**. This stops queued and running RIS operations on that Lexorder server.

Requests go directly from the machine running the Lexorder server to RIS. With the local desktop server, that is your computer; with a remote server, it is the remote machine. No Eigenwelt RIS proxy or provider sign-in is involved. Research text returned to a chat is processed by that chat's configured model as usual.

Lexorder queues requests across chats and reads results afresh rather than keeping a legal-result cache. Broad searches across many databases take longer; specify a court, state or date when possible. The integration does not synchronize whole databases in the background. RIS availability and its [published access conditions](https://www.ris.bka.gv.at/UI/Ogd.aspx) still apply.

For state legislation, name the state as well as the law. Different states can share the same numeric law number; Lexorder uses the specific section's document ID to keep the source unambiguous. A validity check for a state document applies to that exact version. If it is outside the requested date, search for the version in force on that date.

To research decisions about a law, ask, for example: “Find VwGH decisions about IFG (Informationsfreiheitsgesetz) since 1 September 2025 and combine the results without duplicates.” RIS can list different decisions under the abbreviation and full name, so a search needs to cover both spellings and all result pages within the same court and date range.

To save a source, ask: “Download this RIS decision as a PDF.” In a project chat connected to the Lexorder desktop server, the assistant can save a PDF directly into the project's **Downloads** folder, alongside browser downloads. No browser tab opens. The PDF contains the original RIS HTML content, with source details and page numbers; it is a generated reading copy, not RIS's original or digitally signed PDF. Existing files are kept, with a numbered filename for repeated downloads. For a whole judgment, ask for the full decision text rather than only its legal principle (Rechtssatz). If the document has no readable HTML or the server has no desktop PDF renderer, the assistant reports the unavailable download and retains the original source link.

Results include original RIS source links, retrieval times and version information. Read any version warning. A connection test confirms reachability, not completeness or legal currency. When a request fails, narrow the query or open the original source; a failure does not establish that no relevant law or decision exists. For legislation, distinguish consolidated information from the authentic promulgation. RIS data is attributed to Bundeskanzleramt, Republik Österreich, under CC BY 4.0.

## Research databases

The **Save logins for the in-app browser** welcome screen lets you save your own accounts for the remaining legal research websites, including juris, Lexis and Westlaw. Use these logins to stay signed in in the in-app browser. The Saved browser login entries are shortcuts for your saved browser logins. Country suggestions cover the EU, UK and US. They are a starting list, not a guarantee that your subscription covers a particular matter or jurisdiction.

1. Open **App library > Integrations > Legal databases**. Search for your provider, including **juris**, **Libra**, **Lexis** or **Westlaw**.
2. Select the website and choose **Save login**. Give the login a name, enter your username and password, then choose **Save login**. If the provider has no preset sign-in address, enter its current sign-in website.
3. For any other website, choose **Add > Saved browser login** and enter its website and sign-in URL as well as your account details. Give each login a name so you can distinguish multiple accounts.
4. Find the saved login under **Installed**. Open it and choose **Manage** to rename it, change credentials or add websites. Leave the password blank to keep the saved password. **Save another login** saves a separate named account. The website detail page lists these under **Your saved logins**. Removing a saved login also removes all website destinations linked to that login.
5. Ask, for example, “Open juris so I can research my legal question.” Complete any MFA, CAPTCHA or institutional sign-in in the visible browser when requested. Saving a login does not verify your subscription or sign-in.

The welcome screen offers country suggestions and lets you save logins for several websites. All these paths use the same saved logins across projects.

You can also ask in any chat: “Set up CourtListener for your legal research.” For a known provider, the assistant opens the same **Sign-in details needed** card directly, with the saved provider address. Enter your credentials or choose **Resume task with saved login**. It then checks access in the browser. This also works for any other website: provide its sign-in URL, or the assistant asks you for it, then shows the same card directly.

Press **Stop** in the chat to cancel a pending sign-in card, including one that is still opening.

Website logins use Lexorder's existing encrypted vault. Onboarding, the chat sign-in card and **Settings > Secrets > Browser passwords** all save to this same store, available across your chats on this installation. Manage these logins from their integration detail pages or from Secrets.

### Add URLs to an existing login

1. Open **App library > Integrations > Installed**, select the saved login and choose **Manage**. Alternatively, open **Settings > Secrets > Browser passwords** and choose **Edit password** for the login.
2. Under **Websites to open**, choose **Add URL** and enter the stable website address you want the browser to open. Use the product's entry page, rather than a temporary sign-in redirect containing session parameters.
3. Choose **Save URL**. The URL change saves immediately, and you do not need to enter the password again. Use **Add URL** again for another address.

Each addition has one URL field. To allow the password on another sign-in website, use the separate **Sign-in websites > Add sign-in URL** action and save that address. This changes where the password may be filled, without adding a page to open.

**Websites to open** lists starting pages. **Sign-in websites** lists where the saved password can be used. The two can differ: Austrian Lexis starts at `https://360.lexisnexis.at/` or `https://plus.lexis.com/at`, then signs in at `https://signin.lexisnexis.com`. Open the product page first so Lexis supplies the correct sign-in context.

Use a row's remove button to remove a starting page or revoke an additional sign-in website. Removing a starting page does not revoke sign-in access; remove the corresponding additional sign-in website too when that is your intention. The original sign-in website remains attached to the account. URL changes do not delete the login or change its password.

You can also ask the assistant to add a URL to an existing saved login. It updates that account directly with its add-website tool, without a credential card or password re-entry. If the password should also work on another sign-in website, include that address in your request. No password is sent to the assistant. A website being added does not by itself prove that the account can sign in or access that product.

Earlier Lexis entries for Austria, France, the UK and the US are repaired automatically when the updated app reads the saved logins. The repair uses the saved provider or product address to select the correct country's entry pages and sign-in website. It removes generic sign-in shortcuts that lead to the wrong product or an error. Your saved account, password and custom pages stay intact. The repair runs once for affected entries, so later URL removals are respected. An entry with only a generic Lexis name or sign-in address cannot be assigned a country automatically.

Saving a login does not install a plugin or create a site-specific skill. The built-in **legal-research** skill is available in every project. For legal research, the assistant discovers saved websites, selects suitable research sources, and uses a site-specific skill if one is installed. Otherwise it uses the observed website controls. The country list only helps fill in provider URLs. A normal website and a research database use exactly the same login mechanism.

The general research skill keeps persistent operational notes for each connected website: observed problems, attempted steps and verified recoveries. These notes help later chats, but must be checked against the current website. They contain no account details, credentials, raw page text or legal findings. Ask the assistant to show or forget a site's notes. Existing optional site skills can also keep their own experience log. Notes do not change login permissions. Organization restrictions on custom skills can prevent saving new notes; the assistant reports that limitation.

**Libra (Wolters Kluwer)** is a suggested provider. Ask “Set up Libra” for its secure login card, or select it during onboarding. Lexorder opens `app.libratech.ai` to start sign-in; the saved sign-in domain is `auth.libratech.ai`. For research, the bundled **libra-research** skill submits your question to Libra's agent chat, checks for completion in waits of up to 30 seconds, and stops after five minutes unless you set another limit. It preserves the conversation on timeout so you can ask it to check again without submitting the task twice. Completed answers are reviewed with their cited sources. Source collections depend on your Libra subscription and add-ons. See [Libra's source coverage](https://libratech.ai/product/legal-content).

Research findings belong in **Research notes** (**Recherchenotizen**, **研究笔记**), which Lexorder prepares automatically. The assistant first asks whether you want the identified legal findings prepared for your knowledge base. After your consent it stages legal knowledge only, with citations and classification by jurisdiction, area of law and issue. Review the proposed contribution and choose **Save to wiki** to publish. Website mechanics, workflows and login fixes stay outside this wiki. See [the wiki guide](wiki.md).

If sign-in redirects between subdomains of the same main domain, your login remains available. If the provider uses a separate main domain, save the login for the actual password page. Setup does not prove the login works: the assistant checks access in the browser during research. Complete MFA, CAPTCHA or institutional sign-in there when needed. For a free account test, choose **United States > CourtListener**; its sign-in supports a free username/password account. Some separate document services may charge for retrieval, so a free account does not imply every linked source is free.

## LegalMemory and firm knowledge

LegalMemory is an optional third-party knowledge index provided by Eigenwelt Labs. Connect the firm's instance using its connector when available. Search its live records for matters, documents and other firm knowledge; inspect the returned source evidence. Connecting ordinary file storage does not automatically create a LegalMemory index.

A disconnected connector's historical output, old chats or runtime caches are not substitutes for the live source. If the firm has not connected LegalMemory, use the source the user identifies or the available connected storage. A failed search is not evidence that the matter does not exist everywhere.

## Google Workspace and other services

Upgrading the engine carries over completed MCP connector sign-ins, including those used by LegalMemory browsing and downloads. A newer sign-in already saved in the app takes precedence, and disconnecting afterward stays disconnected. A sign-in that was never completed, or that the service has expired or revoked, may still require signing in again through the connector's card.

For Gmail and Outlook setup, connection methods, write permissions and troubleshooting, read [Email setup](email.md). The native catalog also includes Google Calendar, Outlook Calendar, Google Drive, OneDrive and SharePoint. Each connector has its own supported operations and write-access setting. Outlook Email and Calendar share an account but activate separately.

For a new Microsoft connection, open **App library > Integrations**, use **Communication** for email and calendars or **Files & storage** for drives, select **Outlook Email**, **Outlook Calendar**, **OneDrive**, **OneDrive Personal** or **SharePoint**, then select its **Connect** button and complete Microsoft sign-in. The existing registered Microsoft client supplies the app configuration; its consent-screen name may still be LegalWork. An Eigenwelt account, Nango and a client secret are not required. Keep **Allow write access** off for a read-only connection. For SharePoint, choose the document library when prompted. A work or school administrator may need to approve access. Saved custom app settings and older managed connections retain their existing method; [Email setup](email.md) explains how to switch.

Connecting a calendar service lets the assistant use that service's available tools. It does not automatically import those events into Lexorder's project Calendar. Connecting a drive does not establish mail access. Check the individual connector's status and granted permissions.

## Browser and Computer Use

**This app actions** (中文：**本应用操作**) lets the assistant inspect and operate this Lexorder app, including opening settings, switching chats and entering text. Find it under **Research & productivity**. It uses the original blue flower brand icon; its internal connection identity remains unchanged.

You can browse websites while a connected project drive is unavailable. Reconnect that drive before downloading into its project folder. For local projects, the browser can also open files in the connected document folder and local project support folder. A separately connected server does not grant access to files on your computer.

If opening a browser reports that the local browser engine is unavailable, it is an engine connection problem. Wait for Lexorder startup to finish before retrying. Changing a valid website address does not repair the engine connection; use the reported browser error when troubleshooting.

The built-in browser opens websites in a browser panel. Ask the assistant to open a URL and inspect the page with the browser tools. Opening or reconnecting a tab gives the assistant a page observation it can use directly for searches, forms, links and other interactions. It can perform known steps together, then inspect the result; a new page or an unexpected result requires another observation. For saved website passwords, use **Settings > Secrets > Browser passwords**; see [browser password setup and limits](settings-privacy.md#browser-passwords). Filling uses the existing tab. Background task tabs remain available after the assistant finishes, so you can reopen them from their chat cards or continue in the same tab on a follow-up. Close a tab when you no longer need it. Website sign-ins, downloads and site permissions are separate from Lexorder model-provider sign-in. Inspect the returned file location after downloading.

Computer Use controls desktop applications and is configured from its integration card. The built-in desktop integration in this build targets macOS and requires Accessibility and Screen Recording permissions. Use its setup/test controls to confirm readiness. For Lexorder's own navigation, prefer the app's UI action tools so the assistant can open settings or sessions directly. Browser automation is for web content, not an assumption that Lexorder's native controls are a website.

Additional integrations, including media capabilities, depend on installed packages and their credentials. The live catalog and returned tool descriptions are authoritative for those tools.

Related: [Storage](connected-storage.md), [Skills](skills-workflows.md), [Audio](audio.md), [Feature availability](feature-availability.md).

### Copy an example

Connector detail pages show practical example requests for file storage, email, calendars and website logins. Click an example on the watercolor panel to copy it, then paste it into a chat. A **Copied** confirmation appears after copying. Examples follow the app language, including both the displayed text and the copied request. The requests name the selected connection without assuming particular files or matters exist. Your account, subscription and permitted access determine which documents are available.

The catalogue includes optional third-party LegalMemory alongside native desktop and UI-control integrations. Where an upstream **Eigenwelt Extensions** group remains visible, the group name does not make those third-party services Lexorder-operated. Box is under **Files & storage**. Use the separate Gmail, Google Calendar and Google Drive entries for Google services.
