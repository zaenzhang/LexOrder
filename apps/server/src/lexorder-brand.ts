/** Product display identity. Protocol IDs and upstream service identities stay separate. */
export const LEXORDER_APP_NAME = "Lexorder";
export const LEXORDER_PROTOCOL = "lexorder";
export const LEXORDER_CALENDAR_PRODID = "-//Lexorder//Calendar//EN";

/** Project attribution is not a legal-publisher or signing-identity claim. */
export function lexorderPublisherName(): string {
  return process.env.LEXORDER_PUBLISHER_NAME?.trim() || "Lexorder project";
}

/** Optional, explicitly configured support destination; there is no upstream fallback. */
export function lexorderSupportUrl(): string | null {
  const configured = process.env.LEXORDER_SUPPORT_URL?.trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
