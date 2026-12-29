# Skills and workflows

Open in Lexorder: [Workflows](legalwork://app/workflows), [Skills](legalwork://app/settings/workflows/skills).

## Choose the right reusable resource

A **workflow** is a saved set of instructions and supporting files for work you repeat. For example, an NDA-review workflow can describe the firm's preferred positions, require clause citations and use an attached playbook. Each run applies those instructions to the documents and facts you provide. The workflow is the reusable procedure; the chat and its output are one execution of it.

A **skill** supplies instructions or a specialized capability the assistant can load when relevant. A **connection** gives the assistant access to a service. A **task** tracks a particular piece of work, while a **scheduled task** decides when the assistant should run. Creating a workflow does not automatically schedule it or connect it to client documents.

Open **Workflows** in the main sidebar. Use its **Workflows**, **Review prompts** and **Skills** tabs. Skills retain their search, import, creation, editing and team-sharing controls. Connections are managed under **App library > Integrations**. Older links to Integrations > Skills open the Skills tab in Workflows.

## Filter by applicable jurisdiction

Open **Workflows**. Use **Applicable jurisdiction** beside the **Workflows / Review prompts / Skills** tabs. Search and filter your available entries by source and jurisdiction. All supported scopes remain selectable, including those with zero entries. Your selection stays in place when switching tabs.

To find additional content, open the add menu on the corresponding tab and choose **Bundled catalog** or the available team catalog. Adding one entry makes it available in your library. A new task can use an installed workflow immediately. In a clean library the four initial workflows cover due diligence, firm knowledge, invoice setup and timesheet suggestions. Use **Project > Matter tools** to open the interactive chronology or citation checker directly.

Unchanged bundled workflows have localized names and descriptions, including in the chat tool menu (**Commands, skills and MCP**), where bundled skills also show their localized names. Your edited instructions remain intact. Mainland citation text verification and foreign citation-format recognition remain distinct in **Check document citations**; choosing a foreign jurisdiction does not add a foreign full-text database. When using **Tasks > Start workflow**, you can filter the installed workflow picker by the same scope labels, inspect the selected description, then select **Start**.

**General** includes reusable methods such as creating an app, designing its icon and using the app's help. It does not give permission to draw legal conclusions without the matter's law and date. For substantive review, check the forum and procedure, governing law, comparison purpose and review date in the matter context. The review document or report should state the actual scope, source versions and unresolved assumptions. Mechanical extraction, formatting and evidence bundling do not require a separate law-selection questionnaire. Evidence catalogs currently use Chinese output templates; inspect the receiving court's actual filing requirements.

## Create and edit

1. Open **Workflows**, choose the local library and create a workflow.
2. In **Details**, enter its name and description. Explain when it should be used, for example: "Review an incoming NDA against our mutual NDA playbook."
3. In **Instructions**, describe the inputs, steps, evidence requirements and output. A useful sequence is: read the attached agreement and playbook, identify deviations, cite clauses, and save an issues list. State what the assistant should ask when facts are missing.
4. In **Files**, attach reusable templates, playbooks and examples. Keep matter-specific agreements in the project or run's inputs unless deliberately making them reusable.
5. Select **Create** or **Save**. Resolve validation errors and the unsaved-changes prompt before leaving. Test the workflow on a representative document and inspect the result.

Opening a saved workflow, moving the cursor, or switching between **Rich text**, **Source mode** and **Diff mode** keeps its **Saved** status. Editing the instructions or details marks it as **Unsaved changes**. Select **Save** to store those edits.

Updating an existing project skill keeps it in its current library location, including a visible `Skills` folder in the connected document folder. New project skills use the local hidden library. Reusable corrections can extend an existing skill from either project location.

Older libraries offer **Assistant workflow** and **Tabular workflow** types. Newer libraries create ordinary workflows and provide **Review prompts** separately for reusable question sets. Existing tabular workflows can remain editable, but the native review implementation uses saved reviews rather than generating a standalone HTML grid. Follow the controls actually present in your library.

Attach the firm's templates, playbooks and examples as workflow resources. Resource files can be opened and edited in their supported editor; saving an edited resource updates the library copy. Generating a workflow from templates is available through the template generation action. Inspect the generated instructions before treating them as a firm standard.

You can also ask the assistant to create or save a skill/workflow. The `legalwork_skill_create` tool adds it to the shared library and can attach resource files. `legalwork_skill_list` checks existing entries. Writing a loose `SKILL.md` into an arbitrary folder does not by itself add it to the library shown in the app. Accept the app's reload prompt when required for the engine to see updated skills or tools.

When creating a skill, an invalid or already-used name shows a red hint below **Name**. Correct the name before selecting **Create skill**.

## Run a workflow

The assistant loads a matching skill or workflow even if you don't name it, including when you ask for advice or a dry run. Give your workflow a specific name and put its main use case first in **Details**. The assistant may see only the name or a short preview at first. If several entries look relevant, it can compare their full descriptions together before choosing which to load.

Select a workflow and the documents/folder to use, or start it from a task's **Start workflow** action. Explain the intended result and any matter-specific constraints. Templates and instructions are inputs, so the assistant still needs the actual matter information. A skill that tells an agent how to do something does not itself grant credentials or access to folders.

For a first run, name the workflow and attach a concrete input: "Use our NDA review workflow on this agreement and save the issues list in this project." Check the requested input, completed output and source evidence before reusing the procedure widely. Editing a workflow changes its reusable instructions; it does not retroactively rewrite previous outputs.

From **Project > Tasks > task details > Start workflow**, describe the matter-specific purpose and attach the materials, then select an available workflow and choose **Start**. The run preserves the selected instructions, corrections, templates and actual input attachments. In **Runs and deliverables**, open the exact input or output for a run and use **Open run** to return to its conversation. **Return to original task** leads back to the task. Saved run files open read only; **Save an editable copy** requires write access and a new project path. For interrupted launches, use **Verify and recover this run** before starting another run. See [task runs and recovery](tasks-intake.md#start-work-on-a-task).

For document-by-document tables, read [Tabular Review](reviews.md). The native page supports saved questions, model settings, progress and cited cells. Use `start-tabular-review` for native reviews and `author-review-prompts` for reusable question sets. Check missing, unreadable and uncertain evidence.

## Import, export and share

Use the library's supported import controls for a skill/workflow package or repository, and export a workflow as a ZIP when you need its reusable files. The **Team** view and sharing actions are available when the firm's connection and permissions allow them. Sharing a library item is different from sharing the source matter documents. Inspect imported instructions and resource files before running them against a matter.

Bundled skills, including the Word/PDF helpers, research skills, `lexorder-help` and the compatible English `legalwork-help`, are installed once in local app storage and shared by all projects. Creating or opening a project does not install or update separate bundled copies inside it.

Older project folders can still contain those copies. When Lexorder can verify that a whole skill package matches its originally shipped version, it uses the maintained shared version and leaves the old files untouched. A changed instruction, helper script, added resource or unverifiable package keeps its project-specific selection. Custom project skills remain available and can override a bundled skill with the same name. Explicitly editing a bundled skill creates a complete custom copy with its helper files; later app updates maintain the shared default. Create that custom copy before changing attached files. Your documents, attachments, editable working copies and scratch files stay in the project. Save a separately named custom skill for firm-specific adaptations when you want to keep both versions available.

Related: [Tasks](tasks-intake.md), [Scheduled tasks](scheduled-tasks.md), [Tabular Review](reviews.md), [Integrations](integrations.md), [Files](files-documents.md).
