# External assistants / 外部助手

Open in Lexorder: [External assistants](legalwork://app/settings/external-assistants).

Other assistant tools on the same computer, such as WorkBuddy, DeepSeek Harness, AutoClaw, OpenClaw, Claude Code, Codex or Cursor, can use Lexorder directly: look up statutes and cases, calculate deadlines and court fees, read and organize matter data, draft documents, or hand a piece of work to Lexorder's built-in assistant.

The switch is off by default. While it is off, no other program can read anything from Lexorder this way.

## How the connection works

Lexorder ships a small connector program. The other tool starts it as an MCP server; the connector talks only to the Lexorder app running on this computer. Nothing goes through a server.

- If Lexorder is closed or the switch is off, every call answers: "请先打开律迹，并在 设置 → 外部助手 中打开开关。" (Open Lexorder and turn the switch on under Settings → External assistants.)
- The configuration you paste into the other tool holds no password or token. Lexorder creates a new access token each time the switch is turned on and keeps it in its own configuration folder on this computer. The token stops working when you turn the switch off or quit Lexorder.

## Turn it on and choose the scope

1. Open **Settings → External assistants (外部助手)** and turn on **Allow other assistants on this computer to use Lexorder (允许本机的其他助手使用律迹)**.
2. Under **Access (权限)** choose **Read and save (可以读取和保存)** or **Read only (只能读取)**.
3. Under **Cases (案件范围)** choose **All cases (全部案件)**, or **Selected cases (指定案件)** and tick the cases the assistants may use.

Changes apply at once; no restart is needed. After changing **Access**, reconnect or refresh the tool list in the other assistant so it sees the change.

## Connect each assistant

With the switch on, the **Connect (接入)** section offers a ready configuration per assistant. Choose **Copy configuration (复制配置)** on its row, then:

| Assistant | Where the configuration goes |
| --- | --- |
| WorkBuddy | **Connectors → Custom connector → Configure MCP**, paste and save. You can also merge it into `~/.workbuddy/mcp.json`. |
| DeepSeek Harness | Merge into `~/.dsh/cordis.patch.yml`. If the file already has an `insert` list, add the copied entry to it. Then start a new session. |
| AutoClaw | **Settings → MCP services → Add**, and enter the command, arguments and environment variable from the copied configuration. |
| OpenClaw | Run the copied command in a terminal. |
| Other MCP tools | Claude Code, Codex, Cursor and others: add the copied content to the tool's MCP configuration. |

The configuration names the connector inside the Lexorder installation. Copy it again after Lexorder moves to a different folder.

## Upload the skill

The skill tells the other assistant when to use Lexorder, which tool to call first and what to confirm with you. Choose **Open skill folder (打开技能文件夹)** and give the `lexorder` folder to the assistant:

- WorkBuddy: **Add skill → Upload skill**.
- DeepSeek Harness: copy it to `~/.dsh/skills/`.
- OpenClaw: copy it to `~/.openclaw/skills/`.
- Claude Code: copy it to `~/.claude/skills/`.

The tools work without the skill; the assistant is just less likely to know when to use them.

## What an external assistant can do

| Kind | What | Access needed |
| --- | --- | --- |
| Look up | Statute text and versions, quotation checks, case search and full text, deadline rules, glossary, arbitration institutions, research sources | Read only |
| Calculate | Court fees, late-performance interest | Read only |
| View a matter | Case list, case card, matter facts, forum, evidence list, claims and evidence, chronology, deadline candidates, service records; parse court SMS text | Read only |
| Save | Update matter facts, save the evidence list, record service, calculate a deadline and save it as a candidate, draft a document from a template, save a memo | Read and save |
| Hand over | Give work that needs reading the file to Lexorder's built-in assistant | Read and save |

An external assistant cannot do these directly:

- **Add a deadline to the calendar.** A calculated deadline is saved as a candidate; adding it to the calendar stays your confirmation in Lexorder.
- **Create a matter.**
- **Export the evidence bundle, redact, use the cite-check workbench, import mail or WeChat records, or work on fees and invoices.** These can be handed to the built-in assistant.

## Handing work to the built-in assistant

An external assistant can hand over work that needs reading the matter's files, such as building the chronology or organizing the evidence list from the materials.

- Lexorder opens a new chat in that matter, titled **外部助手：…**. The whole run and its result are in the matter's chat list.
- The built-in assistant running such a chat can use only this matter's case tools and materials. It cannot run commands, browse, control the interface or use mailboxes, and it does not ask you questions.
- It uses Lexorder's current default model. See [Models](models-fusion.md).
- One handed-over task runs per matter at a time, three across all matters.

## Where data goes

- What an external assistant reads from a matter is sent to the model that assistant uses. Use **Selected cases** to keep matters out of reach, or **Read only** if it should only look things up.
- **Recent calls (最近调用)** shows the time, the assistant's name, the tool and the matter name. Call contents are not recorded, and the list is cleared when Lexorder quits.
- Turning the switch off stops all calls at once. Turning it on again issues a new token; configurations already pasted into other tools keep working.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The assistant reports "请先打开律迹，并在 设置 → 外部助手 中打开开关" | Open Lexorder and check that the switch is on. |
| The assistant does not list the saving tools | **Access** is **Read only**. Change it to **Read and save**, then reconnect in the assistant. |
| "No such case" | The matter is outside **Cases**. Tick it or choose **All cases**. |
| The connection fails after Lexorder was updated or moved | Copy the configuration again from **Connect**. |
| Handing work over asks for a restart | The built-in assistant has not loaded the settings for handed-over work yet. Restart Lexorder and try again. |
| The switch is greyed out | This way of running Lexorder has no connector program. Use the desktop app. |

Related: [Settings](settings-privacy.md), [Mainland matter tools](lexorder-mainland.md), [Integrations](integrations.md).
