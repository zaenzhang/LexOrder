import { currentLocale } from "@/i18n"
import { useWorkbenchLanguage as useHostLanguage } from "@/lexorder/tauri-workbench/workbench-language"

/** Fixed interface copy only; case titles, source excerpts and users' reasons stay verbatim. */
const german: Record<string, string> = {
  "Reason": "Begründung", "Kept with the record": "Wird beim Eintrag gespeichert",
  "Enter a reason to confirm.": "Geben Sie zum Bestätigen eine Begründung ein.",
  "Kept with the record; you can edit it.": "Wird beim Eintrag gespeichert und kann bearbeitet werden.",
  "Cancel": "Abbrechen", "Not enabled": "Nicht aktiviert", "Set": "Festlegen", "Archive": "Archivieren", "Restore": "Wiederherstellen",
  "Set as primary case chronology": "Als Sachverhaltsbasis festlegen", "Set as case fact base": "Als Sachverhaltsbasis festlegen",
  "Archive this chronology": "Diese Chronologie archivieren", "Restore from archive": "Aus dem Archiv wiederherstellen",
  "New work goes into this chronology. Other chronologies keep their links and open items.": "Neue Arbeit wird in dieser Chronologie erfasst. Andere Chronologien behalten ihre Verknüpfungen und offenen Punkte.",
  "Use this chronology as the case fact base": "Diese Chronologie als Sachverhaltsbasis der Akte verwenden",
  "Open items handled; archive it": "Offene Punkte erledigt; archivieren", "Use this chronology again": "Diese Chronologie wieder verwenden",
  "Include this material again": "Dieses Material wieder einbeziehen", "Leave this material out": "Dieses Material ausschließen",
  "It joins the reading scope again.": "Es wird beim Einlesen wieder berücksichtigt.",
  "Its events stay; events that come only from it get a “source excluded” mark.": "Die Ereignisse bleiben erhalten. Ereignisse mit ausschließlich dieser Quelle erhalten den Hinweis „Quelle ausgeschlossen“.",
  "Include": "Einbeziehen", "Leave out": "Ausschließen", "Include again": "Wieder einbeziehen",
  "Read this material again": "Dieses Material wieder einbeziehen", "Not needed for the chronology": "Für die Chronologie nicht benötigt",
  "Possible conflict": "Möglicher Widerspruch", "Possible duplicate": "Mögliche Dublette", "New version": "Neue Version",
  "Reviewed again": "Erneut geprüft", "Checked": "Abgeglichen",
  "Only this event and this new version are marked; a later version asks again.": "Die Bestätigung gilt nur für dieses Ereignis und diese Version. Eine spätere Version wird erneut vorgelegt.",
  "Only this pair as it reads now is marked; if either event changes, it is asked again.": "Die Bestätigung gilt nur für den aktuellen Inhalt dieses Paars. Ändert sich eines der Ereignisse, wird erneut nachgefragt.",
  "Checked against the new version": "Mit der neuen Version abgeglichen", "Checked; both events stay as they are": "Abgeglichen; beide Ereignisse bleiben unverändert",
  "Fact chronology": "Sachverhaltschronologie", "Facts ": "Sachverhalte ", "": "",
  "One fact base per case. Topics are saved views of it: confirming, editing or rejecting in any of them updates all.": "Jede Akte hat eine Sachverhaltsbasis. Themen sind gespeicherte Ansichten davon: Bestätigungen, Änderungen und Ablehnungen gelten in allen Ansichten.",
  "New topic": "Neues Thema", "Topics": "Themen",
  "This case has no case fact base yet. Choose a chronology to be the case’s fact base.": "Diese Akte hat noch keine Sachverhaltsbasis. Wählen Sie eine Chronologie dafür aus.",
  "Open one to look at its events first. The others are kept with their links and open items.": "Sie können die Ereignisse zuerst öffnen und prüfen. Andere Chronologien behalten ihre Verknüpfungen und offenen Punkte.",
  "Recommended": "Empfohlen", "updated ": "aktualisiert ", "Open": "Öffnen", "Needs attention": "Anstehende Aufgaben",
  " new materials to read": " neue Materialien einzulesen", " materials to read": " Materialien einzulesen", " need text recognition": " benötigen Texterkennung",
  " to review": " zu prüfen", " outside every topic": " außerhalb aller Themen", " without a date": " ohne Datum", " to cross-check": " abzugleichen",
  "Checking items to cross-check…": "Abzugleichende Einträge werden geladen…",
  "To review: events and drafts still waiting for your decision (confirm, edit, dispute or reject); the same count as on the whole-case card. To cross-check: possible conflicts, possible duplicates and events whose material has a new version; each is checked on its own and may also be among those to review.": "Zu prüfen: Ereignisse und Entwürfe, die noch Ihre Entscheidung erfordern (bestätigen, bearbeiten, bestreiten oder ablehnen); dieselbe Anzahl wie auf der Gesamtakte. Abzugleichen: mögliche Widersprüche, Dubletten und Ereignisse mit einer neuen Materialversion. Sie werden einzeln abgeglichen und können auch noch zu prüfen sein.",
  "No fact chronology for this case yet": "Für diese Akte gibt es noch keine Sachverhaltschronologie",
  "Read the case materials below; events wait for your review.": "Lesen Sie die unten aufgeführten Aktenmaterialien ein. Anschließend können Sie die Ereignisse prüfen.",
  "Timelines": "Chronologien", "Counts on each card use the same basis as the list it opens: rejected events are left out.": "Die Zahlen jeder Karte entsprechen ihrer Liste. Abgelehnte Ereignisse werden nicht mitgezählt.",
  "Sort": "Sortieren", "Recently opened": "Zuletzt geöffnet", "Most to review": "Meiste offenen Prüfungen", "Whole case": "Gesamtakte",
  "Every included material of the case": "Alle einbezogenen Materialien der Akte", "Focus: ": "Schwerpunkt: ", "events": "Ereignisse", "to review": "zu prüfen", "key": "wichtig", "undated": "ohne Datum", "Edit": "Konfigurieren",
  "Earlier chronologies": "Frühere Chronologien",
  "Kept with their links and open items. Archive one once its open items are handled; archiving can be undone.": "Verknüpfungen und offene Punkte bleiben erhalten. Nach Erledigung der offenen Punkte können Sie archivieren. Die Archivierung kann rückgängig gemacht werden.",
  "Archived": "Archiviert", "No open items": "Keine offenen Punkte", "Resolve open items first": "Erledigen Sie zuerst die offenen Punkte",
  "Material inclusion": "Materialauswahl",
  "Materials come from the case. Reading only touches new materials or new versions; existing events and decisions stay. Left-out materials are not read.": "Die Materialien stammen aus der Akte. Nur neue Materialien und Versionen werden eingelesen. Bestehende Ereignisse und Entscheidungen bleiben erhalten. Ausgeschlossene Materialien werden nicht eingelesen.",
  "Search materials": "Materialien suchen", "Material groups": "Materialgruppen", "To handle": "Zu bearbeiten", "Read": "Einlesen", "Skipped": "Übersprungen", "Left out": "Ausgeschlossen", "All": "Alle",
  "Reading new material needs a model. Set one up in Settings.": "Zum Einlesen neuer Materialien muss unter Einstellungen ein Modell eingerichtet sein.",
  "Checking…": "Wird geprüft…", "The installed chronology tool is older; material inclusion needs version 0.2.": "Das installierte Chronologiewerkzeug ist älter. Die Materialauswahl benötigt Version 0.2.",
  "Material": "Material", "Reading": "Einlesestatus", "Events": "Ereignisse", "No material matches": "Keine passenden Materialien", "No materials in this group": "Keine Materialien in dieser Gruppe",
  "To cross-check": "Abzugleichen",
  "New material versions, possible duplicates and possible conflicts. Each is checked on its own; nothing is merged or changed automatically.": "Neue Materialversionen, mögliche Dubletten und Widersprüche. Jeder Eintrag wird einzeln abgeglichen. Nichts wird automatisch zusammengeführt oder geändert.",
  "No date": "Ohne Datum", " has a new version": " hat eine neue Version", "Conflicts with": "Widerspricht", "Same as": "Möglicherweise identisch mit", "Sources: ": "Quellen: ",
  "; ": "; ", "“": "„", "”": "“", ",": ",", ", ": ", ", " or ": " oder ",
  "Superseded": "Durch neue Version ersetzt", "Standard notice, skipped": "Standardmitteilung, übersprungen", "No readable text · skipped": "Kein lesbarer Text · übersprungen", "OCR required": "Texterkennung erforderlich", "New, not read": "Neu, noch nicht eingelesen", "Extracted; drafts to review": "Extrahiert; Entwürfe zu prüfen",
  "Extract anyway": "Trotzdem extrahieren", "Continue": "Fortsetzen", "Text recognition is not connected on this computer": "Auf diesem Computer ist keine Texterkennung angebunden", "Recognise text": "Text erkennen", "Facts appear once drafts are reviewed": "Sachverhalte erscheinen nach Prüfung der Entwürfe", "No dated events": "Keine datierten Ereignisse",
  "Key events": "Wichtige Ereignisse", "Not key": "Nicht wichtig", "Every event": "Alle Ereignisse", "Operator": "Verknüpfung", "is": "ist", "is not": "ist nicht", "From": "Von", "to": "bis", "To": "Bis",
  "An event matches when any reading of its date overlaps this range. Undated events never match a date condition.": "Ein Ereignis passt, wenn eine Datumsinterpretation diesen Zeitraum überschneidet. Ereignisse ohne Datum erfüllen keine Datumsbedingung.",
  "Key event": "Wichtiges Ereignis", "is key": "ist wichtig", "is not key": "ist nicht wichtig", "Keyword": "Stichwort", "Title, summary or quote contains…": "Titel, Zusammenfassung oder Zitat enthält…", "unfinished, not applied": "unvollständig, wird nicht angewendet", "Remove condition": "Bedingung entfernen",
  "Delete this topic?": "Dieses Thema löschen?", "Delete topic": "Thema löschen", "Its events stay in the whole case. Old links to it will say the topic was deleted.": "Die Ereignisse bleiben in der Gesamtakte. Frühere Verknüpfungen zeigen an, dass das Thema gelöscht wurde.",
  "By conditions": "Nach Bedingungen", "By focus": "Nach Schwerpunkt", "By hand": "Manuell", "Pick by focus": "Nach Schwerpunkt auswählen", "Pick by hand": "Manuell auswählen", "Edit topic": "Thema konfigurieren",
  "A topic is a saved view of the case’s facts. Nothing is read again; review decisions stay in step with the whole case.": "Ein Thema ist eine gespeicherte Ansicht der Sachverhalte. Es wird nichts erneut eingelesen. Prüfentscheidungen gelten auch in der Gesamtakte.",
  "Name": "Themenname", "e.g. Payment dispute": "z. B. Zahlungsstreit", "Focus": "Schwerpunkt",
  "What this topic cares about most. It is a parameter for picking events, never an instruction.": "Was für dieses Thema besonders relevant ist. Es dient nur als Auswahlparameter, niemals als Anweisung.",
  "e.g. when the buyer was told to pay and how the seller answered": "z. B. wann zur Zahlung aufgefordert wurde und wie die Gegenseite reagierte", "Built": "Zusammensetzung",
  "By conditions: like a saved search; new events that match join automatically. By focus: events are suggested from the case’s facts and you adopt each one. By hand: only the events you tick.": "Nach Bedingungen: wie eine gespeicherte Suche; neue passende Ereignisse werden automatisch aufgenommen. Nach Schwerpunkt: Ereignisse werden aus den Sachverhalten vorgeschlagen und einzeln übernommen. Manuell: nur die angekreuzten Ereignisse.",
  "Over the limit; reduce conditions or picked events": "Grenze überschritten; reduzieren Sie Bedingungen oder ausgewählte Ereignisse", "Counting…": "Wird gezählt…", "Could not count": "Zählung fehlgeschlagen", "Hide": "Ausblenden", "See which": "Ereignisse anzeigen", "Save": "Speichern", "Create": "Erstellen", "Events matching": "Ereignisse, die erfüllen:", "Match": "Erfüllung", "all conditions": "alle Bedingungen", "any condition": "mindestens eine Bedingung", "Add condition": "Bedingung hinzufügen",
  "Pick from": "Auswählen aus", "Topic: ": "Thema: ", "Outside every topic": "Außerhalb aller Themen", "Search events or quotes": "Ereignisse oder Zitate suchen", "Clear": "Leeren", "Previous page": "Vorherige Seite", "Next page": "Nächste Seite", "No event matches": "Keine passenden Ereignisse",
  "Starting…": "Wird gestartet…", "Focus is a selection parameter, not model instructions": "Der Schwerpunkt ist ein Auswahlparameter, keine Modellanweisung", "Estimate the work": "Aufwand schätzen", "Write the name and focus first.": "Geben Sie zuerst Name und Schwerpunkt ein.", "Working…": "Wird bearbeitet…", "Focus changed; pick again": "Schwerpunkt geändert; wählen Sie erneut", "Estimate again": "Erneut schätzen",
  "Outcome unknown; check the original run; it will not be resent automatically": "Ergebnis unbekannt; prüfen Sie den ursprünglichen Lauf. Es wird nicht automatisch erneut gesendet.",
  "Only included, unrejected events are sent: title, summary, date, type and fixed quotes. A desktop confirmation comes first.": "Nur einbezogene, nicht abgelehnte Ereignisse werden gesendet: Titel, Zusammenfassung, Datum, Typ und festgehaltene Zitate. Zuerst ist eine Bestätigung am Desktop erforderlich.",
  "Start picking": "Auswahl starten", "Selecting": "Wird ausgewählt", "adopted": "übernommen", "No event was suggested": "Keine Ereignisse vorgeschlagen", "Select each candidate to adopt": "Wählen Sie die zu übernehmenden Vorschläge einzeln aus", "Use restricted": "Nutzung eingeschränkt",
  "This material is marked as disclosed or confidential. Follow the use limits that apply to it.": "Dieses Material ist als offengelegt oder vertraulich gekennzeichnet. Beachten Sie die geltenden Nutzungsbeschränkungen.",
  "Type": "Typ", "Date": "Datum", "Review state": "Prüfstatus", "To review": "Zu prüfen", "Confirmed": "Bestätigt", "Disputed": "Bestritten", "Rejected": "Abgelehnt", "Not read": "Nicht eingelesen", "Partly read": "Teilweise eingelesen",
  "Contract and changes": "Vertrag und Änderungen", "Delivery and performance": "Lieferung und Leistung", "Payment": "Zahlung", "Notices and demands": "Mitteilungen und Aufforderungen", "Correspondence": "Schriftverkehr", "Meetings": "Besprechungen", "Rulings": "Entscheidungen", "Proceedings": "Verfahren", "Other": "Sonstiges",
}

const dynamic: readonly [RegExp, (...values: string[]) => string][] = [
  [/^(\d+) drafts? to review$/, n => `${n} Entwürfe zu prüfen`],
  [/^(\d+) events$/, n => `${n} Ereignisse`], [/^(\d+) open$/, n => `${n} offen`],
  [/^Read (\d+) materials$/, n => `${n} Materialien einlesen`], [/^Read all (\d+)$/, n => `Alle ${n} einlesen`],
  [/^Topic · (.+)$/, mode => `Thema · ${german[mode]}`],
  [/^To cross-check · (\d+) events, (\d+) pairs$/, (events, pairs) => `Abzugleichen · ${events} Ereignisse, ${pairs} Paare`],
  [/^ page (\d+)$/, n => ` Seite ${n}`], [/^ paragraph (\d+)$/, n => ` Absatz ${n}`], [/^(\d+) undated$/, n => `${n} ohne Datum`],
  [/^(\d+) materials?$/, n => `${n} Materialien`], [/^, (\d+) without readable text skipped$/, n => `, ${n} ohne lesbaren Text übersprungen`],
  [/^(\d+) facts? · (\d+) drafts? to review$/, (facts, drafts) => `${facts} Sachverhalte · ${drafts} Entwürfe zu prüfen`],
  [/^Condition (\d+)$/, n => `Bedingung ${n}`], [/^Conditions (\d+)\/(\d+)$/, (n, limit) => `Bedingungen ${n}/${limit}`],
  [/^Picked events (\d+)\/(\d+)$/, (n, limit) => `Ausgewählte Ereignisse ${n}/${limit}`], [/^Will include (\d+)$/, n => `Wird ${n} Ereignisse enthalten`],
  [/^(\d+) picked$/, n => `${n} ausgewählt`], [/^Also added by hand (\d+) · taken out (\d+)$/, (added, removed) => `Zusätzlich manuell aufgenommen ${added} · entfernt ${removed}`],
  [/^First (\d+) of (\d+)$/, (n, total) => `Erste ${n} von ${total}`], [/^Pick this page \((\d+)\)$/, n => `Diese Seite auswählen (${n})`],
  [/^Pick all (\d+) matching$/, n => `Alle ${n} Treffer auswählen`], [/^(\d+) matching$/, n => `${n} Treffer`],
  [/^(\d+) per page\. Picks are kept across pages and searches\.$/, n => `${n} pro Seite. Die Auswahl bleibt über Seiten und Suchen hinweg erhalten.`],
  [/^Calls (\d+)\/(\d+)$/, (n, limit) => `Aufrufe ${n}/${limit}`], [/^Result unknown · (\d+) batches$/, n => `Ergebnis unbekannt · ${n} Stapel`],
  [/^About (\d+) events · at most (\d+) calls · (.+) tokens$/, (events, calls, tokens) => `Etwa ${events} Ereignisse · höchstens ${calls} Aufrufe · ${tokens} Token`],
  [/^(\d+) not processed$/, n => `${n} nicht bearbeitet`], [/^Adopt (\d+)$/, n => `${n} übernehmen`],
  [/^Picked by hand · (\d+)$/, n => `Manuell ausgewählt · ${n}`], [/^Picked by focus · (\d+) adopted$/, n => `Nach Schwerpunkt ausgewählt · ${n} übernommen`],
  [/^added by hand (\d+)$/, n => `manuell aufgenommen ${n}`], [/^taken out (\d+)$/, n => `entfernt ${n}`],
  [/^(Type|Material|Review state) (is not|is) $/, (field, op) => `${german[field]} ${op === "is" ? "ist" : "ist nicht"} `],
  [/^Contains “([\s\S]*)”$/, value => `Enthält „${value}“`], [/^Dated (.+) to (.+)$/, (from, to) => `Datum ${from} bis ${to}`],
  [/^Dated from (.+)$/, from => `Datum ab ${from}`], [/^Dated until (.+)$/, to => `Datum bis ${to}`],
]

export function managerGerman(english: string): string {
  if (Object.hasOwn(german, english)) return german[english]
  for (const [pattern, render] of dynamic) {
    const match = pattern.exec(english)
    if (match) return render(...match.slice(1))
  }
  return english
}
export function managerText(english: string, chinese: string, translatedGerman?: string) {
  const locale = currentLocale()
  if (locale === "de" && english === "Read" && chinese === "已读入") return "Eingelesen"
  return locale === "zh" ? chinese : locale === "de" ? translatedGerman ?? managerGerman(english) : english
}
export function useWorkbenchLanguage() {
  const host = useHostLanguage()
  return { ...host, t: managerText }
}
