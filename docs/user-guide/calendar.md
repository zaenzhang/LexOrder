# Calendar and deadlines

Open in Lexorder: [Calendar](legalwork://app/calendar).

Use Calendar to see when work is due and keep deadline records with their supporting context. Connected Google and Outlook calendars can appear alongside project work. [Scheduled tasks](scheduled-tasks.md) start assistant runs separately.

## Find and read the calendar

Open **Calendar** in the main navigation for the combined view, or a project's **Calendar** for that project's entries. The combined view includes accessible local/shared projects and dated Inbox tasks. Use **Connected calendars** to show or hide calendars from your connected Google and Outlook accounts. To connect an account, open **Add > Plugins**, select **Google Calendar** or **Outlook Calendar**, and complete the connection.

Choose **Day**, **Week**, **Month** or **Agenda**. Week is the initial view. Scroll horizontally in Week to move continuously into earlier or later weeks. The arrow buttons and **Today** remain available. Move between dates or return to today, and use the filters to narrow the displayed work. Opening a task opens its normal task detail without turning it into a separate deadline. A task without a date will not appear as a dated entry. Project Home also shows upcoming active deadlines and hearings (registered from a court SMS or entered by hand as **开庭**) and a **View all** action.

The calendar grid uses this computer's clock, because the combined view mixes matters. When that clock differs from Beijing time, a short note beside **Today** names the time zone in use; the timesheet timeline shows the same note. When an entry belongs to a matter in another time zone, its own local time is shown beside it, for example "02:30 (09:30 北京时间)" on a computer in Central Europe. The entry dialog shows the time in the entry's own zone with the zone's name. Dates and times in **应收与账单** (Billing) and in matter updates follow 北京时间 and say so when this computer's clock differs.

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

## Dates to review (待核对)

Lexorder collects dates it has found in a matter but that are not on its calendar yet: hearings, evidence periods, defence periods, appeal periods, fee payment dates and periods it cannot classify. They come from court SMS saved in **整理法院短信**, from results of **计算期限** that you have not registered, and from future-dated entries in the matter's **大事记** (Chronology), including entries extracted from imported material. New material added to the matter is read into the chronology automatically, so its dates appear here without opening the chronology first; scans and images that need OCR are not read automatically. You do not need to open the SMS tool to see them.

- On Project Home, **待核对** appears at the top of the page, under **放进来**, whenever the matter has such dates or has ignored rows. It is hidden when there are neither. After you add material through **放进来**, the list refreshes by itself; dates read from new files appear a few seconds later.
- In **Calendar**, the same **待核对** list appears above the calendar: in a project's calendar for that matter, and in the combined calendar for all local matters at once, with the matter named on each row. You can add, keep, undo or ignore every waiting date from there.
- In the left navigation, a small number on the **Calendar** icon shows how many dates are waiting across all matters. It disappears when nothing is waiting.

Each row shows the kind (for example **开庭**, **举证期限**, **答辩期**, **上诉期**, **缴费期限**), the date or calculated due date, and the sentence it was found in. Where the start date is unknown the row shows **请核对** instead of a date and a **收到日期** field. Enter the date you received the document; if several rules fit, pick one in **期限规则**. Lexorder then computes the due date and the row shows it, with the basis. Something that looks like a period but fits no known kind is listed as **核对期限** rather than left out.

- **加入日历** puts the date on the matter's calendar. It is unavailable until you have entered **收到日期** on a row that shows **请核对**.
- **忽略** hides the row. Importing the same SMS or material again does not bring it back; a later SMS that changes the date shows it again. Ignoring a result of **计算期限** deletes that calculation result. The list shows **已忽略 N 条**; on Project Home or in a project's calendar, choose **找回已忽略的条目** to bring the matter's ignored rows back. The combined calendar shows only the count.

A hearing whose date and time a court SMS states exactly is added to the calendar straight away, with **（自动加入，请核对）** at the end of its title. It stays in the list marked **自动加入，请核对**: choose **保留** to keep it and remove the mark, or **撤销** to move the entry to the calendar's trash and turn the row back into a proposal. Every other date waits for you to choose **加入日历**.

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
