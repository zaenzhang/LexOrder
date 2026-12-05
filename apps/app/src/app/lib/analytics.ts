/**
 * Local-only event recording. Lexorder sends no telemetry: there is no
 * analytics backend, no network call and no consent choice. Events are only
 * mirrored into the local app inspector (`window.__legalwork.record(...)`) so
 * coded evals can still assert instrumentation.
 */
import { recordInspectorEvent } from "./app-inspector";
import { isOfficeAddinRuntime } from "./runtime-env";
import { officeHostName } from "@/word-addin/office";

export type AnalyticsProperties = Record<string, string | number | boolean | null | readonly string[]>;

/** Telemetry is removed; nothing is ever sent. */
export function isAnalyticsSending(): boolean {
  return false;
}

/**
 * Where an event was triggered: the desktop app, or a specific Office add-in
 * pane. Attached explicitly to the events that can fire inside the pane.
 */
export type AnalyticsSurface = "desktop" | "word" | "excel" | "powerpoint" | "office";
export function analyticsSurface(): AnalyticsSurface {
  if (!isOfficeAddinRuntime()) return "desktop";
  const host = officeHostName();
  return host === "word" || host === "excel" || host === "powerpoint" ? host : "office";
}

/** Mirror an event into the local inspector. Never leaves the machine. */
export function captureAnalyticsEvent(event: string, properties: AnalyticsProperties = {}) {
  try {
    recordInspectorEvent(`analytics.${event}`, properties);
  } catch {
    // Inspector unavailable (non-browser context).
  }
}

// Task run duration tracking for the local inspector events: sendDraft marks
// the start, the session.idle sync event takes it.
const taskRunStarts = new Map<string, number>();

export function markTaskRunStart(sessionId: string) {
  if (sessionId.trim()) taskRunStarts.set(sessionId, Date.now());
}

export function takeTaskRunStart(sessionId: string): number | null {
  const startedAt = taskRunStarts.get(sessionId);
  if (startedAt === undefined) return null;
  taskRunStarts.delete(sessionId);
  return startedAt;
}
