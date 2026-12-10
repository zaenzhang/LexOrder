# Getting started

Open in Lexorder: [Home](legalwork://app/home), [Initial setup](legalwork://app/welcome?setup=1), [Practice matter](legalwork://app/welcome?trial=1), [AI Providers](legalwork://app/settings/ai).

## Set up the app

1. Install and open the desktop app for your operating system. On macOS, move Lexorder to Applications before launching it. Keep the installed app in a stable location so OS permission grants keep working.
2. Select **Start setup**. Lexorder prepares a writable copy of its synthetic mainland practice matter. Select **Use your own matter** instead to create a named project with its own folder and legal context: a name, a template, its practice region and, if you like, a folder. **Add folder** opens the same folder picker as creating a project: a folder on a network drive or in a sync folder, in connected storage, on this computer, or in LegalStorage when Lexorder is connected to a team platform. See [Create and set up a project](projects-sharing.md#create-and-set-up-a-project). While it prepares (about half a minute the first time), the button shows a progress bar and a short note explaining what is being prepared. Setup then continues with **Connect a model → Usual practice region → Tool permissions → Which apps do you want to use? → Choose WPS or Word → Save logins for the in-app browser**, and Lexorder opens in the matter at the end.
3. On **Connect a model**, choose one of the eight mainland provider presets, another supported provider or a local model. **Open model setup** opens the normal provider connection dialog. Enter your own credentials there. **Set up later** proceeds without a model key; model-dependent work can resume after connecting in **Settings > AI Providers**.
4. **Usual practice region** displays your saved personal or firm setting. It suggests resources outside a matter; it does not change an existing matter's forum or governing law. **Save and continue** explicitly saves your personal choice. **Keep current setting and continue**, Back and Cancel do not save a new choice; once you pick a different region without saving, that button reads **Discard the change and continue**. If another window changes the setting, refresh before saving again; refreshing discards the local draft. The practice matter has its own mainland context and never changes this preference.
5. Review the normal **Tool permissions** and sandbox screen. Firm-enforced policy still applies; an unknown policy or a missing connection does not count as authorization. Use **Settings > Permissions** to authorize additional folders when needed.
6. On **Which apps do you want to use?**, tick the apps you want in the navigation rail, from Lexorder's own apps such as Calendar or Recorder and your firm's shared apps. **Home**, **Projects** and **Back Office** are always there; **Scheduled** and **Workflows** start switched off and can be ticked here. You can change this at any time under **Customize navigation**, the gear at the top of the chat sidebar. See [Apps](apps.md). Recorder's meeting recording and dictation are set up later, from the Recorder itself; see [Set up meeting recording](#set-up-meeting-recording).
7. On **Choose WPS or Word**, select an editor or **Set up later**, then **Continue**. This saves only a device preference. Word add-in installation uses the normal native install button and may request certificate trust. The bundled add-in, local connection service and current document connection are separate states. This screen cannot detect or install the WPS add-in; follow the [WPS setup guide](20-wps-addin.md). Without Office you can still use the practice matter and export supported files.
8. On **Save logins for the in-app browser**, select your country and the research websites you use, then save your own login for each website. Browser use allows your agent to use these websites too. See [research database setup](integrations.md#research-databases). Skip optional capabilities you do not need and configure them later in Settings.
9. Choose **New Chat**, select an available model, and state the task. Attach a file or mention a workspace file with `@`. For example: "Read this agreement and identify the termination provisions, citing the clauses." Review output and action-specific permission requests. A chat response is not proof that a file was saved: check the named output and any tool errors.

Opening a project does not require a separate setup approval. Lexorder loads the project's settings and available tools automatically. Firm policies, allowed folders and permissions for individual actions still apply. Install skills, workflows and connectors through Lexorder, and manage access in Settings.

## Reopen the practice matter or setup

Open **Help** above Settings and choose **Open practice matter**, then confirm **Open practice matter** on the welcome screen. The first request creates one writable synthetic copy for the current local server configuration. Later requests reuse it, preserving your edits and deleted material. They do not reset your model connections, editor preference or usual practice region. Cancelling before opening makes no request. If the original practice folder has been removed, restore that folder and retry; Lexorder reports the missing folder instead of creating another copy.

Choose **Help > Initial setup > Review setup** to revisit the setup screens. **Cancel setup** returns to the previous setup state; saved model connections or an explicitly saved region remain saved. An unfinished real permission step remains unfinished. No model key or Office installation is needed for deterministic evidence tools. Actual Word/WPS document connection must be checked inside the host with the intended matter and document version.

Meeting recording can be configured later in its existing Settings screens, and legal-research website logins saved during setup can be changed there too. See [recording settings](recorder-settings.md) and [research database setup](integrations.md#research-databases).

## Open the five practice actions

On the first welcome page, **Set up and open practice** explicitly requests the five-action guide after setup and the normal permission choices. **Start setup** alone does not open it. Returning users choose **Help > Open five practice actions**, then confirm **Open five practice actions**; their saved preferences remain unchanged. You can also open its [confirmation page](legalwork://app/welcome?practice=1).

The independent evidence/drafting and delivery/deadline sections cover evidence catalogs, drafting, citations in the same version, court SMS review and deadline registration. Progress is read from the matter’s actual saved outputs, reports and calendar receipts. There are no manual completion boxes or timed scores. Reopen recent results, inspect their source paths and versions, or continue a pending review. **Refresh progress** rechecks records without background polling. See the [five-action practice guide (Chinese)](26-trial-practice.md).

## Set up meeting recording

Open **Recorder** and complete its setup prompts on **Record meetings.** Choose an available transcription source. Local transcription requires a model download and uses your computer’s CPU power. Optional cloud transcription appears only when a configured service is available; review its displayed region and data-handling terms before selecting it. Select your source and choose **Continue**; an installed local model is reused.

On the final setup screen, **Meeting Summarisation** appears first and defaults on for cloud transcription, off and unavailable for local transcription. **Detect meetings** defaults on where supported and offers to record detected calls; recording still starts only when you choose **Record**. Review these choices and select **Done**. On a configured profile, **Set up again** reopens recording setup without deleting recordings or resetting granted permissions. Opening setup does not change saved choices; **Continue** applies the transcription choice and **Done** saves the final options.

## Choose a suitable surface

Use a chat for drafting, research or a question. Use **Tasks** for work that needs an owner, status, due date and attachments. Use **Workflows** for reusable drafting or review instructions and firm templates. Use **Evaluations** to measure model performance on explicit criteria. A benchmark task, a work-list task and a chat are separate records.

The [screen map](screens.md) also covers project pages, Calendar, Scheduled, native Tabular Review, Wiki and dashboards where available. Use Calendar to track deadlines, Scheduled to start work later, and Tabular Review to apply questions across documents. None is implied merely by having a due date or a reusable workflow.

The desktop app supplies local folders, document panels, native integrations, recording and Office setup. A browser connected to a remote worker can use that worker's capabilities, but does not gain access to the browser user's local folders or desktop automatically.

## Help and recovery

Ask "How do I connect a network share?", "Where do I change the app language?", or "Why is the Office add-in unavailable?" The assistant can load the help skill and read the local manual. For failures, include the exact error and the control you used. See [Troubleshooting](troubleshooting.md).

Related: [Models](models-fusion.md), [Files](files-documents.md), [Permissions and privacy](settings-privacy.md).

## Optional third-party firm account

The default Lexorder distribution hides subscription and account promotion. This section applies only to installations that expose **Settings > Account** and connect to the third-party Eigenwelt service; local projects and your own model providers work separately.

In **Settings > Account**, sign-in finishes after the browser connection has been saved in the app. Your firm's models reach the model picker a few seconds later. If a notification then says **Failed to reload the engine**, select **Reload now**. Lexorder immediately checks for projects shared with you; their documents download in the background. Select **Sign out** to leave your Eigenwelt account. Lexorder stops background downloads and uploads pending firm changes once, without downloading new projects or documents. If changes cannot be uploaded, sign-out stops so you can retry without losing them. Downloaded project copies are removed when Lexorder can verify that it created their folders. Older copies without that record disappear from the app, but their document folders and saved local project data are preserved. Projects you created or connected yourself stay on your computer. Wait for the account screen to finish; refreshing the app or starting sign-in again does not cancel an account change already in progress.

When your firm is offered an infrastructure-region choice during Eigenwelt onboarding, an administrator chooses **European Union** (Scaleway) or **United States** (Google Cloud) once for the whole firm. Invited members use the firm's existing choice. Existing firms are assigned by the Eigenwelt team. A region change needs a coordinated migration; choosing another model does not move your firm's data.

After browser sign-in, Lexorder saves the firm's deployment with the account and uses it for firm features, storage, account refresh and model access. Sign in with the intended firm when switching accounts. Model inference regions are configured separately on the Eigenwelt platform. Clerk remains the shared sign-in service. External model and connector providers have their own hosting arrangements.

Existing Eigenwelt sign-ins switch to the firm's assigned regional connection automatically after a successful account refresh. You do not need to sign out or choose the region again. Local drafts and connector connections stay with the same account. If you are offline, Lexorder keeps the saved connection and retries when it can reach the service. **Settings > Account** then shows **Offline** with your last known plan and usage; you stay signed in. When your computer reports that the network is back, Lexorder reconnects within a few seconds. Opening **Settings > Account**, pressing **Try again** there, or sending a message also tries at once. Otherwise Lexorder tries again after 10 seconds, then waits longer between attempts, at most a minute.

