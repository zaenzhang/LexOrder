import type { WorkspaceInfo } from "../types.js";
import { jurisdictionProvider } from "../lexorder/jurisdiction-provider.js";
import { ApiError } from "../errors.js";
import { parseCalendar } from "./ical.js";
import { DEFAULT_CALENDAR_TIME_ZONE } from "./schema.js";

/** Ordinary arrangements may use the distribution default; a legal deadline needs a court zone. */
export async function calendarDefaultTimeZone(
  workspace?: Pick<WorkspaceInfo, "path">, purpose: "ordinary" | "deadline" = "ordinary",
): Promise<string> {
  const procedure = workspace ? await jurisdictionProvider.forWorkspace(workspace, "procedure") : null;
  const fixedZone = procedure?.profiles[0]?.timeZone;
  if (fixedZone) return fixedZone;
  if (purpose === "deadline") throw new ApiError(422, "calendar_court_timezone_required",
    "本案资料不能确定唯一的法院时区。请为这条法律期限明确选择适用法院的 IANA 时区后再登记或导入。", { missingFacts: ["适用法院的 IANA 时区"] });
  return DEFAULT_CALENDAR_TIME_ZONE;
}

/** Explicit ICS clocks and existing series already own their zones; only new floating deadlines need one. */
export function calendarImportDefaultTimeZone(
  workspace: Pick<WorkspaceInfo, "path">, text: string, preservedUids: ReadonlySet<string> = new Set(),
) {
  const calendar = parseCalendar(text);
  const floating = calendar.getAllSubcomponents().filter(component => {
    if (component.name === "vtimezone" || preservedUids.has(String(component.getFirstPropertyValue("uid")))) return false;
    return ["dtstart", "dtend", "due", "recurrence-id"].some(name => {
      const property = component.getFirstProperty(name);
      return property && typeof property.getParameter("tzid") !== "string" && !String(property.getFirstValue()).endsWith("Z");
    });
  });
  if (!floating.length) return Promise.resolve(DEFAULT_CALENDAR_TIME_ZONE);
  const floatingDeadline = floating.some(component => component.name === "vtodo" || component.getFirstPropertyValue("x-legalwork-kind") === "deadline");
  return calendarDefaultTimeZone(workspace, floatingDeadline ? "deadline" : "ordinary");
}
