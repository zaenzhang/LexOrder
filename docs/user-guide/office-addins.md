# Office / WPS Add-ins

Open in Lexorder: [Office / WPS Add-ins](legalwork://app/settings/office-addins).

Lexorder can run its assistant in a sidebar inside Microsoft Word, Excel and PowerPoint. Installation is supported from the desktop app on macOS and Windows. The Office application must be installed, and Lexorder must remain running while the add-in is in use.

## Install

1. Open **Settings > Office / WPS Add-ins** in Lexorder.
2. Choose **Install** for the Office application you want. The app detects installed Office applications and shows each one's status.
3. Approve the operating system's certificate-trust prompt. This sets up a secure localhost connection between Office and Lexorder. Do not provide your OS password in chat. While the prompt is open, the app row shows **Installing…** and you can keep using Lexorder; running chats continue.
4. Fully quit and reopen the Office application. On macOS, use Command+Q rather than just closing the document window.
5. In Office, open Lexorder under **Home > Add-ins** and keep its sidebar open with the target document.

One local certificate and add-in server serve the installed Office apps. Uninstalling one app's add-in does not remove another's; removing the last add-in also removes the shared local connection components. This is a locally installed add-in, not a promise that a public Office marketplace listing is required.

After connecting, the sidebar shows your workspaces or the chat list for the workspace containing the open document. Choose a workspace, then an existing chat or **New session** to begin. If the workspace list cannot load, use **Open Lexorder** and **Retry** in the sidebar. The open action launches this Lexorder installation; after an app update, reconnect once while it is running so Office can refresh its cached offline page.

If Lexorder is closed while the sidebar is open, the sidebar shows **Lexorder is not running**. Choose **Open Lexorder** or start Lexorder yourself; the sidebar reconnects by itself a few seconds after Lexorder is ready and keeps the chat you had open. Without an internet connection the sidebar shows a notice at the top: your projects, chats and the document stay available, but the assistant cannot answer until the connection is back.

## Work on the live document

In Word, ask the assistant to read the current document or selection, find text, add comments or propose tracked changes. Check the live Word document and use Word's review controls to accept/reject suggestions. In Excel, the live tools can inspect sheets/ranges and make supported workbook changes. In PowerPoint, they can inspect the deck and perform supported slide operations. Available tools depend on a live document connection and the Office host's APIs.

A live Office edit changes the document open in that Office app. The in-app Lexorder editor is a separate surface. If you mean a workspace file instead, name it explicitly. A file-based redlined copy is also a different output from a change inside the currently open Word document.

## WPS Writer

Open **Settings > Office / WPS Add-ins > WPS Writer add-in** even when Microsoft Office is not installed. **Deployment and connection** explains the supported WPS JS add-in setup. On the desktop, **Refresh WPS status** checks the actual WPS task-pane resources and local add-in service. Having the Microsoft Office pane alone does not make WPS resources ready.

Installation inside WPS and the current document connection remain **Verify inside WPS** until checked in that host. This page does not install a WPS add-in or confirm a document connection. Ask the deployment administrator to enable the supported WPS JS publication flow, then open a document in WPS Writer and choose **Lexorder > task pane**. Complete the local connection and check the matter and document before using templates, formatting or citation checking. WPS Spreadsheet, Presentation and web editors are outside this pane's scope. See [the WPS guide](20-wps-addin.md) for deployment, connection and recovery steps.

## Troubleshoot the connection

Check that Lexorder is open, the relevant add-in is installed, the local certificate is trusted, and the add-in server is running according to the settings status. Fully restart Office after setup changes. A browser-only Lexorder session cannot install native Office add-ins.

If **Settings > Office Add-ins** shows **No Office apps found**:

- Install the Word, Excel or PowerPoint desktop app first. Word in the browser does not count.
- Lexorder and Office must be installed on the same computer. If you work on a remote desktop, install Lexorder there too.
- On a Mac, open Word once, then reopen the page.
- If Office is installed on this computer and still not found, choose **Help > Collect Support Logs...** and send the file to support. It contains the reason.

If the WPS local connection stalls, it stops after 12 seconds, including while reading the server's reply. Check the local service and address, then retry with a current connection code. An incomplete reply does not save a new connection credential.

On a shared Windows computer, such as a terminal server or Azure Virtual Desktop, each user's add-in gets its own local port. If another user's Lexorder already uses that port, Lexorder moves to a free one and **Settings > Office Add-ins** shows **Restart your Office apps**. Close and reopen Word, Excel and PowerPoint to reconnect.

The localhost connection runs locally, but the assistant still sends model requests to the selected provider. Do not interpret local add-in transport as a guarantee that a hosted model never receives document content needed for the task.

Related: [Document editors](files-documents.md), [Models](models-fusion.md), [Troubleshooting](troubleshooting.md).
