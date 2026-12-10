import type { AgentInfo } from "@opencode/client";
import { Config } from "@opencode/schema/config";
import { Schema } from "effect";
import { permissionPatternMatches } from "../../agent-sandbox/permissions.js";
import { CONNECT_TASK_AGENT } from "./agent.js";

type PermissionConfig = Array<NonNullable<(typeof Config.Info.Type)["permissions"]>[number]>;

export { CONNECT_TASK_AGENT };

// Case tools resolve the case from the engine's trusted execution context.
// No shell, browser, delegation, UI control, mailbox, connectors or questions to an absent user.
export const CONNECT_TASK_TOOLS = new Set([
  "lexorder_arbitration_institutions", "lexorder_case_card", "lexorder_case_read", "lexorder_case_search",
  "lexorder_chronology", "lexorder_cite_check", "lexorder_cite_workbench_mark", "lexorder_cite_workbench_read",
  "lexorder_claim_evidence", "lexorder_correspondence_evidence", "lexorder_correspondence_read", "lexorder_court_fee",
  "lexorder_deadline_calculate", "lexorder_deadline_rules", "lexorder_document_draft", "lexorder_document_restyle",
  "lexorder_document_templates", "lexorder_evidence_bundle", "lexorder_evidence_catalog", "lexorder_evidence_list",
  "lexorder_late_interest", "lexorder_ledger", "lexorder_legal_forum", "lexorder_legal_glossary",
  "lexorder_mail_eml_import", "lexorder_markdown_draft", "lexorder_matter_facts", "lexorder_research_sources",
  "lexorder_service_record", "lexorder_sms_parse", "lexorder_statute_get", "lexorder_statute_verify",
  "lexorder_wechat_import",
  "legalwork_project_list", "legalwork_project_read", "legalwork_project_get_details", "legalwork_project_get_instructions",
  "legalwork_skill_list", "legalwork_skill_load", "legalwork_skill_read",
  "todowrite",
  // Native Code Mode routes only the separately permitted child tools.
  "execute",
]);

/** Deny everything, then allow the case tools while keeping the user's own denials and approval rules for them. */
export function connectTaskPermissions(input: PermissionConfig = []): PermissionConfig {
  const global = Schema.decodeUnknownSync(Config.Info)({ permissions: input }).permissions ?? [];
  const permissions: PermissionConfig = [{ action: "*", resource: "*", effect: "deny" }];
  for (const tool of CONNECT_TASK_TOOLS) {
    const rules = global.filter(rule => permissionPatternMatches(tool, rule.action));
    permissions.push({ action: tool, resource: "*", effect: "allow" }, ...rules.map(rule => ({ ...rule, action: tool })));
  }
  return permissions;
}

/** Never run a handed-over task unrestricted when the engine has not loaded this agent. */
export function hasConnectTaskBoundary(agent: Pick<AgentInfo, "id" | "permissions"> | undefined) {
  if (agent?.id !== CONNECT_TASK_AGENT) return false;
  let boundary = -1;
  agent.permissions.forEach((rule, index) => { if (rule.action === "*" && rule.resource === "*" && rule.effect === "deny") boundary = index; });
  // The engine appends access to its tool-output folder; no native file tool is allowed to use it.
  return boundary >= 0 && agent.permissions.slice(boundary + 1).every(rule =>
    rule.effect === "deny" || rule.action === "external_directory" || CONNECT_TASK_TOOLS.has(rule.action));
}
