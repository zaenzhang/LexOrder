/**
 * Local event log. LexOrder has no telemetry: nothing recorded here leaves this
 * window, and there is no service, key, identifier or consent to configure.
 *
 * The call sites are upstream's. Their events go to the in-memory inspector
 * (`window.__legalwork.events()`, last 200) for debugging and tests only.
 * `no-telemetry.test.ts` guards this.
 */
import { recordInspectorEvent } from "./app-inspector";
import { isOfficeAddinRuntime } from "./runtime-env";
import { officeHostName } from "@/word-addin/office";

export type AnalyticsProperties = Record<string, string | number | boolean | null | readonly string[]>;

/** Where an event happened: the desktop app or one of the Office panes. */
export type AnalyticsSurface = "desktop" | "word" | "excel" | "powerpoint" | "office";
export function analyticsSurface(): AnalyticsSurface {
  if (!isOfficeAddinRuntime()) return "desktop";
  const host = officeHostName();
  return host === "word" || host === "excel" || host === "powerpoint" ? host : "office";
}

/** Record an event in this window's inspector. Never sent anywhere. */
export function captureAnalyticsEvent(event: string, properties: AnalyticsProperties = {}) {
  try {
    recordInspectorEvent(`analytics.${event}`, properties);
  } catch {
    // Inspector unavailable (non-browser context).
  }
}

// Task run duration: sending a draft marks the start, the end of the run takes
// it. Also a dedupe guard, so an end without a marked start records nothing.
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
