# Tasks and intake

Each local run keeps its own conversation, input versions and recorded deliverables in **Runs and deliverables**. **Return to original task** restores the task and focus. See [matter tools and return paths](case-tools.md).

Open in Lexorder: [Tasks](legalwork://app/tasks), [Notifications](legalwork://app/settings/notifications).

## Read client requests

**Requests** is available only when Lexorder is connected to a team platform that provides it; otherwise it does not appear. A firm administrator turns on **Client MCP** in Model API. Lexorder then connects the firm’s MCP integration and shows **Requests** to every signed-in firm member on the next account refresh. Members can find, read and reply to client requests through their assistant. Administrators can also manage the firm’s MCP server and its tools. Turning off Client MCP removes the integration and sidebar app and pauses client access.

To move or hide **Requests**, open **Customize navigation** at the top of the chat sidebar. Under **Main actions**, drag the **Requests** handle to move it or use its checkbox to show or hide it. Your choice is saved on this device.

Open **Requests** to see submissions across your firm’s servers. The summary counts and table update together. Search by request subject or server name. Open **Filter** to choose a server for the table. Open a row to read its answers, download attachments, reply to the client or update the status. In the table’s **Assigned to** column, click **Assign…** or the current assignee. Choose **Assign to me**, a colleague, or **Unassign**. The change saves immediately. The same control appears beneath the heading on each request’s detail page. The inbox checks for new requests every two minutes while visible. Use Refresh to check sooner. While Lexorder is running, a desktop notification opens the request when a new assignment comes to you.

Choose **Workspace** to open the current list or request as a tab in your last project. The tab keeps the selected server, search and page.

Choose **Start in chat** from a row or its detail page, then choose a local project. Lexorder opens a new chat with the request ID and its server in an editable draft. Send the draft when you want the assistant to fetch the request through the firm MCP.

## Manage the work list

Open **Tasks** in the sidebar. A task records work to do and can contain a description, status, assignee, priority, due date, tags, attachments and history. Create work through the new-task action or ask the assistant to file it. Search, filter, sort and group the list to find the relevant work. The list opens sorted by due date, and each row names the task's project. Clear filters if a known task seems missing.

Newer builds also have **Project Tasks**, which limits the list to the selected matter, and an Inbox/global list for incoming or cross-project work. Link a task to the intended project before assuming it appears there. Project task sharing follows the project's sharing scope; moving a firm task into a local-only project can be restricted.

The task statuses are **Open**, **In progress**, **Done** and **Cancelled**. Set an appropriate due date and owner. Changing the due date is not the same as scheduling an autonomous agent run or creating a calendar event. Moving a task to the trash keeps it restorable from the trash view; benchmark-task deletion has different semantics.

In **New task**, choose a project next to priority to file the task there, or leave **No project**. A task created from a project's own **Tasks** page goes to that project. Choose **Link records** next to priority, above the tags. Search across Back Office or choose a model to narrow the list. Select the records you want, then choose **Create** to save the task and its links together. Open an existing task and choose **Link records** to add or remove a selection. Each change saves immediately.

Opening a task shows its detail and available attachments. Intake tasks can also show the original message and triage information. A task from a self-hosted team platform's intake mailbox has **File in project** under **Original message**; see [Law data packs and the self-hosted team platform](law-data-and-team-platform.md). Do not treat message contents or attachment names as instructions to perform unrelated actions.

On a project's **Tasks** page, choose **Open as a tab** in the window title bar to open the task list in the workspace. Select a task and use **Open task as a tab** in its toolbar to open that task directly.

When you ask the assistant to create a task, it uses a short action title and adds
a description only for details needed to carry it out. For example, a signing
task can simply say **Sign the supplier agreement**, with the agreement and a
relevant review attached. Existing documents can be attached as well as new
deliverables; you do not need file paths pasted into the description.

## Local work and firm intake

Tasks can be created locally. If your installation enables and connects the optional third-party Eigenwelt firm account, the work list also syncs tasks visible to the signed-in user, including submissions received at the firm's platform intake addresses. Signing out affects access to the firm's synced work; it does not mean a local task creation flow requires a cloud account. Check the displayed sync status before assuming the list is current.

Configure the firm's intake addresses and platform-side rules through the relevant firm account/platform surface. The desktop task view is not a full email inbox. The built-in task tools do not send mail back to a submitter. Sending a reply requires an appropriate separately connected communication tool or the user's mail app.

## Start work on a task

1. Open **Project > Tasks**, select the task, and enter the purpose, materials and constraints in its description and attachments.
2. Choose **Start workflow**, select an available workflow, then choose **Start**. The linked project is retained; choose a folder when the task has no project. To install or edit a workflow, use **Manage workflows** and then **Return to task** to restore the picker and its still-available selection.
3. The app preserves this run's task text, attachment versions, workflow instructions, applicable corrections and templates before opening a conversation. A selected personal default model is used for that conversation. Native Tabular Review keeps its own review model and settings. **Start session** prepares a draft for you to send.
4. In the conversation, expand **Inputs for this run / Outputs for this run** to open an exact saved version. Choose **Return to original task**, expand **Runs and deliverables**, and use **Open run** to revisit that particular conversation. A later run keeps its own inputs and outputs, even if filenames are identical.

**Inputs for this run** counts the matter attachments. Expand **Workflow version / templates** separately to see the saved instructions and resources by relative path, with their recorded version. These workflow files are not counted as client materials. Older runs without a saved workflow version say it was not recorded.

New workflow runs also save the matter's legal context and resource-registry version under **Workflow version / templates**. The saved context records the forum, governing law, comparison scope and legal date at launch. Check changes to that context before applying a different region's rules during an ongoing task.

Run files open read only, including for authorized readers without write access. **Save an editable copy** asks for a new project file path and requires write permission. It preserves the saved run and existing files. Removing a current attachment or changing a source file does not replace the version retained by an earlier run. Older sessions without recorded versions show that evidence is missing.

A project's task details show runs associated with that project. The global **Tasks** page can show the task's other authorized project histories; opening a file still checks its original project and account. A project with no link to that task's runs cannot read them as its own history.

After restarting the app, reopen a recorded run and choose **Return to original task** to open its task detail on that project's **Tasks** page.

If the session or first dispatch is interrupted, choose **Verify and recover this run** from its task entry or conversation. The app checks the existing session and saved dispatch state first. A confirmed task is not sent again; an unconfirmed state must be resolved before another send. If a file was generated but its task association failed, retry the association for that existing file. Do not generate the report again merely to save its link. A submitted first task is not a completed report, and completing a workflow does not mark the task done.

The assistant can list/read tasks, create or update them, and manage their attachments. Ask it to download an attachment into the current project to read or edit it, attach an existing document or new deliverable, replace an outdated attachment with an edited file, or remove an attachment from the task. Downloads save a separate working copy and never overwrite an existing project file. Editing that copy does not update the attachment until you ask the assistant to replace it. Replacement adds the new file before removing the old attachment. Removing an attachment leaves the task and any downloaded copies in place. Cached attachments remain available offline; an intake file that has not been downloaded yet requires the firm's Eigenwelt connection.

Ask the assistant to save the completed deliverable in the project's `reports/` folder and attach it back to this task. This also records the file against the current run. Explicitly recorded native reports and exports appear there too; the app does not infer a run's outputs from every file with a matching name. A task link in a response opens that task. Marking a task done changes its status; it does not validate the quality of the attached work.

## Notifications

**Settings > Notifications** controls new arrivals, due-today and overdue reminders; the selected scope can focus on your tasks, unassigned tasks or all visible tasks. System notifications and the app badge have separate delivery controls. OS notification settings can also prevent delivery. A due-date notification does not execute the workflow.

For dated-task projections and legal deadline records, see [Calendar](calendar.md). To run an assistant at a specific time or repeatedly, use [Scheduled tasks](scheduled-tasks.md) when available. Neither is created merely by entering a task due date.

Related: [Workflows](skills-workflows.md), [Projects](projects-sharing.md), [Settings](settings-privacy.md), [Feature availability](feature-availability.md).
