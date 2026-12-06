import { CN_DEADLINE_TIME_ZONE } from "@legalwork/types/lexorder-dates";
import type { CalendarStore } from "../calendar/store.js";

export function importCnCalendar(
  store: Pick<CalendarStore, "import">,
  workspaceId: string,
  input: { ical: string; source?: string; revisions?: Record<string, number> },
) {
  return store.import(workspaceId, input.ical, input.source ?? "", input.revisions ?? {}, CN_DEADLINE_TIME_ZONE);
}
