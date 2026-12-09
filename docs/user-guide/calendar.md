# Calendar and deadlines

Open in Lexorder: [Calendar](legalwork://app/calendar).

Use Calendar to see when work is due and keep deadline records with their supporting context. Connected Google and Outlook calendars can appear alongside project work. [Scheduled tasks](scheduled-tasks.md) start assistant runs separately.

## Find and read the calendar

Open **Calendar** in the main navigation for the combined view, or a project's **Calendar** for that project's entries. The combined view includes accessible local/shared projects and dated Inbox tasks. Use **Connected calendars** to show or hide calendars from your connected Google and Outlook accounts. To connect an account, open **Add > Plugins**, select **Google Calendar** or **Outlook Calendar**, and complete the connection.

Choose **Day**, **Week**, **Month** or **Agenda**. Week is the initial view. Scroll horizontally in Week to move continuously into earlier or later weeks. The arrow buttons and **Today** remain available. Move between dates or return to today, and use the filters to narrow the displayed work. Opening a task opens its normal task detail without turning it into a separate deadline. A task without a date will not appear as a dated entry. Project Home also shows upcoming active deadlines and hearings (registered from a court SMS or entered by hand as **开庭**) and a **View all** action.

The calendar grid uses this computer's clock, because the combined view mixes matters. When an entry belongs to a matter in another time zone, its own local time is shown beside it, for example "02:30 (09:30 北京时间)" on a computer in Central Europe. The entry dialog shows the time in the entry's own zone with the zone's name. Dates and times in **应收与账单** (Billing) and in matter updates follow 北京时间 and say so when this computer's clock differs.

In Day and Week, use **−** and **+** beside the time-zone label, pinch on the trackpad, or hold Ctrl/Cmd while scrolling to zoom the time scale. Short blocks retain their readable minimum height; longer blocks grow with their actual duration. Zoom changes the display only and is remembered between visits. Ordinary scrolling still moves through the day.

Loaded date ranges stay cached in memory for the app session without a time limit, so reopening Calendar or revisiting a loaded week displays events immediately. A successful refresh or sync replaces the cached data. Events refresh in the background every minute while Calendar is open. **Refresh** checks for changes immediately. A refresh failure leaves previously loaded events visible and shows an alert. Closing the app, signing out or changing the connected account clears its cache.

Open a connected event to read its full description, dates and times, time zone, location, organizer, attendees and responses, recurrence and reminders when provided. Meeting links, description links and supplied attachment links are clickable. Outlook attachments that are only identified as present can be viewed with **Open in Outlook Calendar**. The preview groups the schedule, location, organizer, reminders and files alongside the description. **Repeats** shows the interval, selected weekdays and end condition when the source supplies the rule. For rules not supplied with an occurrence, use the source calendar to inspect the full schedule. Choose **Show all** to expand a long attendee list. The preview scrolls to keep every detail accessible. Personal calendar events remain associated with their connected account and calendar.

If a project's legal context cannot be read, Calendar lists that project as unavailable while keeping other projects and that project's saved calendar entries visible. Its affected task dates are omitted rather than assigned a different time zone. Restore the project's legal context, then choose **Refresh**. Tasks without a due date, deleted tasks and cancelled tasks do not trigger this lookup. An export or subscription that needs the affected task dates reports an error instead of replacing its last complete copy with an incomplete one.

## Add a deadline

1. Open the intended project's Calendar and choose the new-deadline action. In the combined calendar, choose the project in the dialog.
2. Enter a clear title, the confirmed due date and useful context. Use the **类型** (Type) chip to mark the entry as **开庭** (Hearing), **期限** (Deadline) or **其他** (Other), and enter a time of day in **时刻** (Time) if it has one, for example 09:30 for a hearing. Set the assignee and reminders where needed. A new entry uses the time zone of the matter's jurisdiction, so a mainland matter uses 北京时间 (Asia/Shanghai); check it under **详情** (Details).
3. Attach the source document by selecting a project file, uploading it or dropping it into the dialog. Link a relevant project chat if useful.
4. Choose **Link records** to select the related Back Office records. You can search across models or narrow the list to one model.
5. Save, then open the entry again to check the date, project, attachments and reminder settings.

To update links, open the deadline, choose **Link records**, and select or deselect records. **Save** applies the changes. **Cancel** discards the link edits.

The manual date entry is available without a calculation skill. **Entered manually** describes how a date was recorded; it is not a legal verification. Editing an imported or recurring entry preserves advanced properties that the simple dialog does not expose. Do not assume a date edit has rewritten an entire recurring series.

## Save an event draft from chat

In a project's chat, open the assistant's **Event draft** card and review the title, dates, times and time zone. Choose **Add to project calendar**. The action saves pending draft edits, adds the event to that project's Calendar and retains its time zone and chat link. **Added to project calendar** confirms the current draft version was saved.

After editing a previously added draft, choose **Update project calendar** to update the same event. If the draft or calendar entry changed in another window, reload and review the latest values before trying again. If the calendar entry was deleted, restore it in Calendar before updating it from the draft.

## Ask the assistant to calculate a deadline

Provide the jurisdiction/procedure, the triggering event and its date, the relevant source and any court or filing-time details. Ask the assistant to use an installed deadline skill, record its calculation and attach the source. For example: "Use the supported deadline skill to calculate this deadline from the attached service record. Ask for any missing facts and show the calculation before I review it."

The supported German civil, England and Wales civil, and US federal civil skills cover specific scenarios. They can refuse missing facts or unsupported rules. The calendar must not replace a refused calculation with a guessed date. A saved calculation retains its inputs, rule version, source links and reasoning trace.

Calculated and imported dates can show **Needs review**. Inspect the source and calculation, then use the explicit review confirmation when satisfied. Changing the date or source clears that confirmation. Overriding a calculated date requires a reason and retains the original calculation in history. Completing a linked task does not complete the legal deadline; update the deadline's own status deliberately.

## Reminders, history and conflicts

Reminders notify you; they do not file a document or execute a workflow. A deadline registered from a calculation carries the rule's reminders, for example 7, 3 and 1 day before; the entry shows one **Reminder** chip for each. Change a chip to move that reminder, or choose **No reminder** on it to remove only that one. Local reminders can work offline while the runtime is running. Shared reminder delivery depends on the firm's service; desktop notifications arrive while the desktop is running or after it reconnects. This calendar does not promise reminder emails or mobile push notifications. Check OS notification permissions as well as the entry's reminders.

Open the entry's history to inspect revisions. If two computers edit the same record, resolve the reported conflict rather than assuming the last date you typed replaced the other version. Deleted entries have restore controls. Removing an attachment from an entry removes its link, not the source project file.

## Share or subscribe

Project **Share** controls who can access its calendar. Dated task entries also depend on sharing the project's tasks. Documents attached to calendar entries can be shared with the calendar even when general document sharing is off, so review those attachments before sharing.

If your installation enables a supported third-party firm calendar-subscription service and your account has access, **Subscribe** creates a read-only calendar URL. A project calendar has its own link; the combined calendar has a separate combined link. Copy it into the calendar application's URL-subscription feature. That app chooses when to refresh, so changes may not appear immediately. Treat the link as an access credential and use **Disable link** in the subscription dialog to revoke it.

Private local entries included in a subscription are copied to the service and refreshed while Lexorder runs. The latest synced copy remains available when the computer is closed. The subscription is one-way viewing, not two-way editing, meeting-invitation delivery or a CalDAV account. ICS import/export exists in the backend but is not a Calendar UI button in the inspected implementation.

Related: [Tasks](tasks-intake.md), [Projects and sharing](projects-sharing.md), [Screen map](screens.md).
