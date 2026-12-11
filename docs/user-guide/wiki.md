# Wiki and firm knowledge

Open in LegalWork: [Wiki](legalwork://app/wikis).

A wiki is a folder of linked Markdown pages, properties and supporting files. Use it for reusable firm knowledge, clients, matters and processes. It is separate from a project chat, connected storage and the LegalMemory search service. This page applies when **Wiki** is available in navigation.

## Browse legal resources

Choose **法律资料** from the Wiki page's actions or **All wikis**. Browse the actual source, statute, document and citation-coverage catalog for the matter's scope or your common region outside a matter; change the scope for this action or choose **查看全部**. A commercial source's **设置登录** opens the same saved connection under **Integrations → Legal databases**. After saving, **返回原事项** returns to the resource filters. 元典智库 website access and 元典开放平台 API monitoring have separate settings. The external directory in **法规库高级设置** applies to individual statute lookups and short quotation checks. See [legal resources and source setup](../user-guide-zh/06-reviews-research.md).

## Create or open a wiki

Open **Wiki > Add wiki > Create**, enter a name and choose **Personal** or **Team wiki**. Under **Starter structure**, select **Law firm knowledge** for clients, matters, knowledge, processes, templates and sources; **Research notes** for legal findings filed by jurisdiction and area of law; or **Minimal wiki** for an adaptable starting point. Then choose **Create**. You can also join a shared wiki or use **Local folder options** to choose its folder. An existing wiki keeps its own conventions.

Open a wiki chat and ask, "Help me set up this wiki for our firm." Identify the particular connected source if you want the assistant to read it. Creating the wiki does not automatically import all connected documents. Review the resulting structure and source references before relying on it.

Wiki chats can search, list and read pages with Sandbox off. Running shell commands in a wiki chat requires protected execution: enable **Sandboxing** in **Settings > Tool Permissions** when a command is necessary. The option to run commands directly on your computer with Sandbox off applies to project chats. For questions about wiki contents, the assistant can use wiki and file-reading tools without enabling Sandbox.

LegalWork keeps each wiki's engine settings, attachments and working state in a local app-owned folder. On upgrade, it moves only `.opencode` and `.legalwork`; existing pages, sources, instructions and other wiki files stay in their current folder. New wikis without a selected folder store their pages in the local home's `files` folder. Wiki chats and sharing identities are preserved. If a connected wiki folder is unavailable, reconnect it to read or edit its pages; its local chat history and retained attachments remain available.

In a wiki chat, ask to read a project's files to request this chat's read-only access. The picker shows the project's document folder. Approved projects remain read-only in protected commands, including when another folder connection covers the same files. Revoking access stops commands using that grant.

## Research notes

Ordinary legal questions are answered in chat. Native integrations and APIs, including Austrian RIS, are queried directly; their resources are not automatically copied into this wiki. Asking to find decisions, summarize a law, cite sources or download a PDF does not by itself create a note.

When your local LegalWork server is connected, LegalWork creates one personal wiki named **Research notes** (**Recherchenotizen** in German, **研究笔记** in Chinese). It starts empty and is not shared automatically. Opening **Wiki** shows its home page. The page is the same for every jurisdiction; only its content follows the jurisdiction you select.

### Choose the jurisdiction

The **Jurisdiction** list beside the title contains every jurisdiction LegalWork knows, each with its number of notes, and **All jurisdictions**. Opened from navigation, it starts on your practice region, or your firm's default region if you have not set one; with neither set, it shows **All jurisdictions**. Opened beside a matter's chat with **+ > Wiki page…**, it starts on the matter's forum; other jurisdictions involved in the matter appear under **This matter also involves** for one-click switching. A note below the title says which of these applied. Changing the list only changes what this page shows. It does not change the matter or your settings, and it does not decide which law governs a question.

### Where to search

**Where to search** lists the research entries for the selected jurisdiction: the statute library and case library where the jurisdiction's practice data provides them, the first registered research databases, and **Legal resources** for the full catalog, opened on the selected jurisdiction. A jurisdiction without registered sources shows a short hint instead; add your own under **Legal resources**.

### Save a note

There are four ways to keep a finding:

1. On the home page, choose **New research note**.
2. Under a finished answer in a chat, choose **Save to research notes**. The answer becomes the note's text and your question its title.
3. While reading a decision in the case library, choose **Save to research notes**. The note starts with the citation, the holding and the related provisions.
4. In the results of a citation check (**Case tools > Check document citations**), each citation's **Action** column has **Save to research notes**. The note starts with the check result (whether the law is in the library, the provision was found and the quotation matches), the quoted text, the library's text, the version and the check notes.

Each opens the same short form: **Title**, **Jurisdiction**, **Area of law**, **Kind** (**Legal issue**, **Case note**, **Legislation note** or **Comparison**) and **Law as of**. The jurisdiction is filled in from the matter or your practice region and can be changed; a case-library note starts on the library's jurisdiction and a citation note on the jurisdiction the check used; when the check covered several jurisdictions, choose one yourself. With neither a matter nor a region set, choose the jurisdiction yourself. **Law as of** is the day whose law the conclusion rests on, not the day you write the note; the research date is recorded separately. It starts on the decision's date, the check's version date or the matter's legal date, and on today only when none applies. When you start from the home page, changing **Kind** changes the outline. After **Save**, choose **Open** in the confirmation to continue editing the page. A note started beside a matter opens in the research notes wiki, where you can write it. Nothing is saved until you choose **Save**. The buttons are hidden when you have no research notes wiki you can write to.

Notes are filed as **jurisdiction > area of law > title**. A note saved for Germany appears when **Germany** is selected; selecting a wider jurisdiction such as **United States** also lists the notes of its states and federal law. **Notes** on the home page lists the selected jurisdiction's notes, newest first, and can be narrowed by area. Area names follow the selected jurisdiction's own terms where its practice data supplies them, and a general catalogue otherwise.

### Templates and methods

**Templates and methods** always offers the four note kinds as starting outlines. Where the selected jurisdiction's practice data includes research methods or templates, they appear in the same list; open one to read it, and choose **Start a note from this template** on a template. These pages come from the installed [law data](law-data-and-team-platform.md), carry a **Draft** label until a practising lawyer has reviewed them (the first line of an open page says who compiled it), and are not copied into your wiki. Jurisdictions without such pages remain fully usable with the general outlines.

### Read and maintain notes

A note shows its jurisdiction, area, kind, **Law as of** and research date in one line under the title; **Show all … properties** reveals the underlying fields. Neither an ordinary edit nor saving a page verifies that its legal conclusions are still current. The file tree on the left shows the same notes as folders, and everything in [Pages, properties and links](#pages-properties-and-links) applies.

This wiki is for substantive legal knowledge only: legal questions, legislation, case law, interpretation, exceptions and conflicting authorities, with their sources and limits. Browser instructions, workflows, login problems, process notes and task logs do not belong here. Website troubleshooting stays in each database skill's separate [experience log](integrations.md#learning-from-research-website-problems).

### What the assistant saves on its own

The assistant uses research notes when you explicitly ask to save, file or maintain persistent research, or when website research produces reusable findings that would make future research materially faster. For those tasks, it checks existing notes and saved sources before repeating website research, verifies their jurisdiction and date, and updates a relevant existing note where possible. It prepares a source-backed entry and saves the primary documents needed to support it, and respects a request not to save. Ordinary chat research does not automatically download or archive every source. If a primary document is unavailable, the entry retains its citation and link and identifies what could not be obtained.

The automatically created research notes wiki saves project contributions in the background by default. Turn on **Require human approval from agents** in its **Settings > Agent access** if you want to review each contribution first. Other wikis require approval by default. Review the proposal, its jurisdiction, legal areas, dates, source documents and destination. Choose **Save to wiki** to publish or **Dismiss** to leave the wiki unchanged. A chat inside the wiki can edit its own pages directly.

### More research wikis, upgrades and recovery

To create another one, choose **Add wiki > Create > Starter structure > Research notes**, give it a name and choose **Create**. It uses the same filing guidance. The home page and the **Save to research notes** buttons use your automatically created personal wiki.

Your pages, edits, renamed wiki and access settings survive app restarts and language changes. A research wiki created by an earlier release is tidied once: its generated navigation pages (**By area of law**, **Jurisdictions** and similar indexes) move to **Recently deleted**, untouched starter instructions are replaced, and a wiki still carrying its original name is renamed. Your notes, your own pages, edited instructions and a name you chose are kept. A shared wiki is not restructured. Deleting or removing the wiki does not make LegalWork recreate it automatically. Use **Recently deleted** to restore a deleted wiki. If initial setup fails, the app offers **Retry** while you continue working. A read-only or non-owner connection cannot create the personal wiki.

## Pages, properties and links

Use the file tree to create or open a page. Edit its text and the properties below the title. **Source** mode exposes the Markdown; the outline helps navigate a long page. Links such as `[[Page.md]]` connect pages, and backlinks show other pages pointing to the current one. The graph visualizes those relationships; links in properties also contribute.

You can also ask the agent to include supporting source files with a wiki draft, for example: “Prepare these findings for the wiki and attach the judgment PDF.” The file must first be downloaded into the current project. Open **Filing details**, which starts collapsed to keep the page in focus. It contains the destination, legal classification and **Source files**. In **Source files**, select a filename to open its immutable copy in a separate file viewer tab. The draft remains open, and the file viewer provides the normal reading and download controls. Use **Remove** to exclude a file. **Save to wiki** files the page and the remaining sources together; **Dismiss** leaves the wiki unchanged. Source links are added to the page and stay correct if you change its destination before saving. The draft keeps copies, so editing or deleting an original download does not change the files you are reviewing. To replace a source with a newer version, ask the agent to remove it from the draft and attach it again. Drafts support up to 20 document or image files and 100 MB in total. Saved sources live directly in the wiki’s `Sources` folder, without folders named after internal IDs. Identical files are reused; different files with the same name receive a numbered suffix without overwriting existing documents. Legal research attachments must support legal knowledge, such as judgments or legislation; they are not a place for client records or process logs.

Imports copy files into the selected folder. PDFs, Office documents and media open in the normal viewers. Moving or renaming a page updates open tabs but does not rewrite every authored link, so check important references afterward. History and Trash can restore local saved versions; they are not a shared audit log or a replacement for a backup.

## Use knowledge from a project

In a project, use **+ > Wiki page…** to open an accessible page beside chat. That project view is read-only and links back to the wiki for editing. Project agents can search/read the wikis available to the project; a page's text does not grant access to other wikis or storage.

To contribute outside legal research, ask the assistant to suggest a specific useful update from the project. A scheduled wiki review can also prepare contributions through [Scheduled tasks](scheduled-tasks.md). Each destination wiki controls whether these contributions need review.

### Control agent approval

1. Open **Wiki**, then **All wikis**.
2. Choose **Settings** beside the wiki, then the **Agent access** tab.
3. Leave **Require human approval from agents** on to review project contributions before they are saved. This is the default for other existing and new wikis; the automatically created research notes wiki defaults to off.
4. Turn it off to allow agents in other projects to save pages and source files in the background, then choose **Save**. No review tab opens for a background save.

This setting does not give a project access to a wiki, change sharing permissions or permit deleting pages. **Project access** still controls which projects may use the wiki, and read-only permissions still apply. Chats inside the wiki can edit directly. Changing this setting affects the next agent contribution or revision; it does not automatically publish existing pending drafts. Human edits to a draft remain pending until **Save to wiki**.

### Give the wiki's agent folders

A chat inside the wiki can also work with further folders, such as the wiki's sources, like a project's folders:

1. Open the wiki's **Settings**, then the **Agent access** tab.
2. Under **Folders**, choose **Add folder…** and pick a folder on a drive or in a sync app, in connected storage, on this computer, or in LegalStorage when Lexorder is connected to a team platform. A whole drive works too.
3. Choose **Save**.

The wiki's agent is told about these folders, looks there for material you refer to, and reads and writes them without asking, within your own rights there. Remove a folder with **×**, then **Save**. A folder inside the wiki is not needed: the wiki's own folder is always the agent's. Project access stays separate: a wiki chat still asks before it reads a project.

## Share and recover

Wiki settings can share with the firm or selected members when the firm's service supports independent wiki sharing. Only the owner changes access. Members join into a local folder. Saved changes sync with revision checks; overlapping edits retain a conflict copy. Signing out or losing access stops shared access. Stopping sharing leaves the owner's local folder intact.

Joining or updating a shared wiki downloads several files at once. Each file is verified before it is saved, and edits you make while downloads are running are preserved.

Use [Dashboards and reports](dashboards.md) for views of wiki properties. Source pages remain the place to correct underlying facts.

The research notes wiki takes its name from the app language when it is created. Notes can be written in any language, and a name you chose yourself is kept.
