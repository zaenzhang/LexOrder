/** Display names for this distribution; compatibility identifiers live at their call sites. */
export const LEXORDER_APP_NAME = "Lexorder";
export const LEXORDER_DEV_APP_NAME = "Lexorder - Dev";
export const LEXORDER_OFFICE_CERTIFICATE = Object.freeze({
  commonName: "Lexorder Local CA",
  organization: "Lexorder",
});
export function desktopAppName() {
  const env = globalThis.process?.env;
  return env?.LEGALWORK_ELECTRON_APP_NAME?.trim()
    || (env?.LEGALWORK_DEV_MODE === "1" ? LEXORDER_DEV_APP_NAME : LEXORDER_APP_NAME);
}
