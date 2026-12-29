import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
// Help generation also runs after a server-only or app-only frozen install.
const require = createRequire(import.meta.url);
const ts = require(require.resolve("typescript", { paths: [join(repoRoot, "apps/server"), join(repoRoot, "apps/app")] }));
const localeDirectory = "apps/app/src/i18n/locales";

// Git may check text out with CRLF on Windows. Bundled text and source hashes
// use LF so checkout formatting does not change the generated resources.
export function readNormalizedText(path) {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

function parse(path, root = repoRoot) {
  return ts.createSourceFile(path, readNormalizedText(join(root, path)), ts.ScriptTarget.Latest, true);
}

const routeGuides = {
  "/welcome": "getting-started.md",
  "/home": "workspaces-chats.md",
  "/requests": "tasks-intake.md",
  "/tasks": "tasks-intake.md",
  "/evals": "evaluations.md",
  "/workspace/:workspaceId/evals": "evaluations.md",
  "/session": "workspaces-chats.md",
  "/session/:sessionId": "workspaces-chats.md",
  "/workspace/:workspaceId/session": "workspaces-chats.md",
  "/workspace/:workspaceId/session/:sessionId": "workspaces-chats.md",
  "/workspace/:workspaceId/settings/*": "settings-privacy.md",
  "/settings/*": "settings-privacy.md",
  "/wikis": "wiki.md",
  "/wikis/:workspaceId": "wiki.md",
  "/wikis/:workspaceId/session/:sessionId": "wiki.md",
  "/scheduled": "scheduled-tasks.md",
  "/calendar": "calendar.md",
  "/workspace/:workspaceId/calendar": "calendar.md",
  "/time/*": "time-tracking.md",
  "/back-office/*": "back-office.md",
  "/apps": "apps.md",
  "/apps/:appId": "apps.md",
  "/projects": "projects-sharing.md",
  "/files": "files-documents.md",
  "/workflows": "skills-workflows.md",
  "/recorder": "audio.md",
  "/workspace/:workspaceId/project": "projects-sharing.md",
  "/workspace/:workspaceId/billing": "lexorder-mainland.md",
  "/workspace/:workspaceId/dashboards": "dashboards.md",
  "/workspace/:workspaceId/reviews": "reviews.md",
  "/workspace/:workspaceId/tasks": "tasks-intake.md",
  "/workspace/:workspaceId/tools": "case-tools.md",
  "/workspace/:workspaceId/tools/chronology": "case-tools.md",
  "/workspace/:workspaceId/tools/cite": "case-tools.md",
  "/workspace/:workspaceId/tools/evidence": "evidence-catalog.md",
  "/workspace/:workspaceId/tools/redaction": "case-tools.md",
  "/workspace/:workspaceId/tools/draft": "lexorder-mainland.md",
  "/workspace/:workspaceId/tools/sms": "lexorder-mainland.md",
  "/workspace/:workspaceId/files": "files-documents.md",
  "/workspace/:workspaceId/sessions": "workspaces-chats.md",
  "/": "getting-started.md",
  "*": "getting-started.md",
};

const settingGuides = {
  general: "settings-privacy.md", permissions: "settings-privacy.md",
  assistant: "assistant.md",
  account: "settings-privacy.md", ai: "models-fusion.md",
  "tabular-review": "reviews.md", extensions: "integrations.md",
  personalisation: "settings-privacy.md", notifications: "tasks-intake.md",
  statutes: "statute-library.md",
  "external-assistants": "external-assistants.md",
  safety: "settings-privacy.md", shell: "settings-privacy.md",
  environment: "settings-privacy.md", preferences: "settings-privacy.md",
  updates: "troubleshooting.md", "office-addins": "office-addins.md",
  "time-tracking": "time-tracking.md", billing: "time-tracking.md", recorder: "recorder-settings.md", debug: "troubleshooting.md",
};

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

// Read actual router/visible-settings declarations, not the union of old locale keys.
// Unknown surfaces fail generation until a guide is assigned. This checks coverage,
// not whether a user's runtime/account exposes a source-defined route.
export function generateHelpScreens(root = repoRoot) {
  const routerSource = "apps/app/src/react-app/shell/app-root.tsx";
  const settingsSource = "apps/app/src/react-app/domains/settings/shell/settings-page.tsx";
  const routes = new Set();
  walk(parse(routerSource, root), (node) => {
    if ((!ts.isJsxSelfClosingElement(node) && !ts.isJsxOpeningElement(node)) || node.tagName.getText() !== "Route") return;
    for (const attribute of node.attributes.properties) {
      if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== "path") continue;
      if (!attribute.initializer || !ts.isStringLiteral(attribute.initializer)) throw new Error("Help inventory: Route path must be a static string");
      routes.add(attribute.initializer.text);
    }
  });
  if (!routes.size) throw new Error("Help inventory: no app routes found");
  const settings = new Map([["general", "global"]]);
  const source = parse(settingsSource, root);
  for (const [name, scope] of [["getGlobalSettingsTabs", "global"], ["getWorkspaceSettingsTabs", "workspace"]]) {
    const fn = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
    if (!fn?.body) throw new Error(`Help inventory: missing ${name}`);
    walk(fn.body, (node) => {
      const values = ts.isArrayLiteralExpression(node) ? node.elements
        : ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
          && ["push", "splice"].includes(node.expression.name.text) ? node.arguments : [];
      for (const value of values) if (ts.isStringLiteral(value)) settings.set(value.text, scope);
    });
  }
  function guide(map, key) {
    if (!map[key]) throw new Error(`Missing help coverage for ${key}. Add its guide to scripts/help-docs.mjs.`);
    readFileSync(join(repoRoot, "docs/user-guide", map[key]), "utf8");
    return map[key];
  }
  return JSON.stringify({
    schemaVersion: 1,
    generatedBy: "scripts/gen-core-skills.mjs",
    note: "Source-defined routes and visible settings for the build that bundles this file. Runtime, platform, account and permissions can restrict them.",
    dialogs: [{ id: "model-picker", guide: "models-fusion.md", source: "apps/app/src/components/class-model-select.tsx" }, { id: "add-file-storage", guide: "files-documents.md", source: "apps/app/src/react-app/domains/files/add-storage-dialog.tsx" }, { id: "disconnect-storage", guide: "files-documents.md", source: "apps/app/src/react-app/domains/files/storage-locations.tsx" }, 
{ id: "task-run-file-copy", guide: "tasks-intake.md", source: "apps/app/src/react-app/domains/tasks/task-run-file-panel.tsx" },
{ id: "lexorder-trial-practice", guide: "26-trial-practice.md", source: "apps/app/src/lexorder/practice/trial-practice.tsx" },
{ id: "lexorder-case-tool-controller", guide: "case-tools.md", source: "apps/app/src/lexorder/case-tools-controller.tsx" },
{ id: "lexorder-legal-resources", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/legal-resources-dialog.tsx" },
{ id: "lexorder-single-matter-sync", guide: "24-im-apps-connected.md", source: "apps/app/src/lexorder/notify/single-sync-dialog.tsx" },
{ id: "lexorder-calendar-item-sync", guide: "integrations.md", source: "apps/app/src/lexorder/notify/calendar-item-sync.tsx" },
{ id: "lexorder-material-import", guide: "files-documents.md", source: "apps/app/src/lexorder/correspondence/materials-import-dialog.tsx" },
{ id: "lexorder-content-original", guide: "skills-workflows.md", source: "apps/app/src/lexorder/content-catalog.tsx" },
{ id: "lexorder-review-original", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/review-pack-import.tsx" },
{ id: "lexorder-multi-jurisdiction", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/multi-jurisdiction-editor.tsx" },
{ id: "lexorder-case-card", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/matter/case-card.tsx" },
{"id": "lexorder-arbitration-forum", "guide": "18-arbitration.md", "source": "apps/app/src/lexorder/arbitration/forum-picker-ui3b.tsx"},
{"id": "lexorder-mail", "guide": "16-mail-wechat.md", "source": "apps/app/src/lexorder/mail/mail-import-dialog.tsx"},
{"id": "lexorder-wechat", "guide": "16-mail-wechat.md", "source": "apps/app/src/lexorder/wechat/wechat-import-ui3b.tsx"},
{ id: "lexorder-template-selector", guide: "05-drafting.md", source: "apps/app/src/lexorder/drafting/template-selector.tsx" },
{"id":"lexorder-drafting","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/drafting/template-picker.tsx"}, {"id":"lexorder-cite-check","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/cite-check/cite-check-panel.tsx"},
{ id: "lexorder-cite-document-entry", guide: "case-tools.md", source: "apps/app/src/lexorder/cite-check/document-entry.tsx" },
{ id: "lexorder-cite-workbench", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/cite-check/workbench.tsx" }, {"id":"lexorder-sms-import","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/sms/sms-inbox.tsx"}, { id: "lexorder-evidence", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/evidence/evidence-panel.tsx" },
{ id: "lexorder-redaction", guide: "13-redaction.md", source: "apps/app/src/lexorder/redaction/redaction-preview.tsx" },
{ id: "lexorder-destinations", guide: "10-destinations.md", source: "apps/app/src/lexorder/destinations-section.tsx" },
{ id: "lexorder-cn-transcription", guide: "11-transcription.md", source: "apps/app/src/lexorder/transcription-service-select.tsx" },
{ id: "lexorder-chronology", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/chronology/chronology-panel.tsx" },
{ id: "lexorder-office-convert", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/evidence/office-convert.tsx" }, { id: "help-menu", guide: "troubleshooting.md", source: "apps/app/src/react-app/domains/session/sidebar/support-menu.tsx" }, { id: "usage-top-up", guide: "settings-privacy.md", source: "apps/app/src/react-app/domains/connections/usage-control/payment-components.tsx" }, { id: "project-creation", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/create-project-modal.tsx" }, { id: "project-folder-picker", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/project-folder-picker.tsx" }, { id: "copy-to-legal-storage", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/project-folder-connections.tsx" }, { id: "ris-integration", guide: "integrations.md", source: "apps/app/src/react-app/domains/settings/ris-config.tsx" }, { id: "assistant-upgrade", guide: "assistant.md", source: "apps/app/src/react-app/shell/assistant-upgrade.tsx" }, { id: "unsaved-shutdown", guide: "settings-privacy.md", source: "apps/app/src/react-app/domains/session/artifacts/document-discard-dialog.tsx" }, { id: "browser-autofill", guide: "settings-privacy.md", source: "apps/app/src/overlay/index.tsx" }, { id: "manage-saved-login", guide: "integrations.md", source: "apps/app/src/react-app/domains/settings/pages/research-connection-dialog.tsx" }],
    panels: [{ id: "task-run-history", guide: "tasks-intake.md", source: "apps/app/src/react-app/domains/tasks/task-run-history.tsx" },
{ id: "task-session-return", guide: "tasks-intake.md", source: "apps/app/src/react-app/domains/tasks/task-session-return.tsx" },
{ id: "lexorder-case-tools", guide: "case-tools.md", source: "apps/app/src/lexorder/case-tools-page.tsx" },
{ id: "lexorder-onboarding", guide: "getting-started.md", source: "apps/app/src/lexorder/onboarding/setup-steps.tsx" },
{ id: "lexorder-office-choice", guide: "getting-started.md", source: "apps/app/src/react-app/domains/onboarding/office-step.tsx" },
{ id: "lexorder-statute-library", guide: "statute-library.md", source: "apps/app/src/lexorder/law-data-section.tsx" },
{ id: "lexorder-law-data-notice", guide: "law-data-and-team-platform.md", source: "apps/app/src/react-app/domains/session/sidebar/sidebar-law-data-badge.tsx" },
{ id: "lexorder-common-region", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/default-legal-context-section.tsx" },
{ id: "lexorder-integration-services", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/integration-services.tsx" },
{ id: "lexorder-oa-operations", guide: "21-oa.md", source: "apps/app/src/lexorder/oa/oa-operations-page.tsx" },
{"id": "lexorder-notify-settings", "guide": "15-integrations.md", "source": "apps/app/src/lexorder/notify/notify-section-fixui3a.tsx"},
{"id": "lexorder-mail-settings", "guide": "16-mail-wechat.md", "source": "apps/app/src/lexorder/mail/mail-settings.tsx"},
{"id": "lexorder-billing", "guide": "lexorder-mainland.md", "source": "apps/app/src/lexorder/billing/billing-page.tsx"},
{"id": "lexorder-finance", "guide": "lexorder-mainland.md", "source": "apps/app/src/lexorder/ledger/finance-ledger-page.tsx"},
{"id": "lexorder-billing-settings", "guide": "lexorder-mainland.md", "source": "apps/app/src/lexorder/billing/settings-section.tsx"},
{ id: "lexorder-cn-ocr", guide: "models-fusion.md", source: "apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx" },
{ id: "lexorder-claim-evidence", guide: "evidence-catalog.md", source: "apps/app/src/lexorder/evidence/claim-evidence-panel.tsx" },
{ id: "lexorder-manual-deadline", guide: "03-deadlines.md", source: "apps/app/src/lexorder/deadlines/manual-deadline-form.tsx" },
{"id":"lexorder-deadlines","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/deadlines/deadline-candidates-panel.tsx"}, {"id":"lexorder-review-packs","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/review-pack-import.tsx"}, {"id":"lexorder-research-sources","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/research-sources-section.tsx"}, {"id":"lexorder-ledger","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/ledger/ledger-page.tsx"}, {"id":"lexorder-services","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/sms/service-records-panel.tsx"}, {"id":"lexorder-matter-feed","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/watch/feed-panel.tsx"}, {"id":"lexorder-watch-settings","guide":"lexorder-mainland.md","source":"apps/app/src/lexorder/watch/watch-settings.tsx"}, { id: "session-costs", guide: "settings-privacy.md", source: "apps/app/src/components/chat/cost-indicator.tsx" }, { id: "timesheet-workspace", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/timesheet-workspace.tsx" }, { id: "timesheet-record-sheet", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-record-sheet.tsx" }, { id: "timesheet-workflow-proposal", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-workflow-proposal.tsx" }, { id: "timesheet-ledger", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/timesheet-ledger.tsx" }, { id: "time-workspace-tabs", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-workspace-panels.tsx" }, { id: "private-workday-chat", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-workspace-chat.tsx" }, { id: "private-workday", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/timesheet-workday.tsx" }, { id: "billing-guidelines", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-workspace-guidelines.tsx" }, { id: "workday-stopwatch", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/time-workspace-stopwatch.tsx" }, { id: "invoice-creation", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/billing-invoice-draft.tsx" }, { id: "billing-review", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/billing-review.tsx" }, { id: "billing-preferences", guide: "time-tracking.md", source: "apps/app/src/react-app/domains/back-office/billing-preferences.tsx" }, { id: "project-field-editor", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/project-field-editor.tsx" }, { id: "back-office-workspace-tab", guide: "back-office.md", source: "apps/app/src/react-app/domains/back-office/back-office-workspace.tsx" }, { id: "back-office-history", guide: "back-office.md", source: "apps/app/src/react-app/domains/back-office/history-panel.tsx" }, { id: "back-office-creation", guide: "back-office.md", source: "apps/app/src/react-app/domains/back-office/record-create-form.tsx" }, { id: "back-office-model-settings", guide: "back-office.md", source: "apps/app/src/react-app/domains/back-office/model-editor.tsx" }, { id: "project-record-links", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/project-record-field.tsx" }, { id: "project-field-settings", guide: "projects-sharing.md", source: "apps/app/src/react-app/domains/workspace/project-metadata.tsx" },
{ id: "lexorder-oa-settings", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/oa/oa-settings-fixui3a.tsx" },
{ id: "lexorder-im-apps-settings", guide: "24-im-apps-connected.md", source: "apps/app/src/lexorder/notify/apps-section.tsx" },
{ id: "lexorder-im-apps-matter", guide: "24-im-apps-connected.md", source: "apps/app/src/lexorder/notify/apps-section-fixui3a.tsx" },
{ id: "lexorder-wps-addin-settings", guide: "20-wps-addin.md", source: "apps/app/src/lexorder/wps-addin-settings.tsx" },
{ id: "lexorder-wps-addin", guide: "20-wps-addin.md", source: "apps/app/src/lexorder/wps-addin/wps-addin-root.tsx" }],
    routes: [...routes].sort().map((path) => ({ path, guide: guide(routeGuides, path), source: routerSource })),
    settings: [...settings].sort(([a], [b]) => a.localeCompare(b, "en")).map(([id, scope]) => ({
      id, scope, guide: guide(settingGuides, id), source: settingsSource,
      ...(id === "recorder" || id === "office-addins" ? { desktopOnly: true } : {}),
      ...(id === "debug" ? { developerOnly: true } : {}),
    })),
  }, null, 2) + "\n";
}

function unwrap(node) {
  while (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) {
    node = node.expression;
  }
  return node;
}

function initializer(source, name) {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name && declaration.initializer) {
        return unwrap(declaration.initializer);
      }
    }
  }
  throw new Error(`${source.fileName}: missing initializer for ${name}`);
}

function literal(node, source) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  throw new Error(`${source.fileName}: expected a static string, got ${node.getText(source).slice(0, 80)}`);
}

// Parse the actual exported tables, including multiline strings and escaped text.
// Fail on new syntax rather than silently omitting a label from the shipped help.
function localeEntries(source, tableExpression) {
  let value = tableExpression;
  if (value === undefined) {
    const exported = source.statements.find((statement) => ts.isExportAssignment(statement));
    if (!exported) throw new Error(`${source.fileName}: missing default export`);
    value = exported.expression;
  }
  value = unwrap(value);
  if (ts.isIdentifier(value)) value = initializer(source, value.text);
  if (!ts.isObjectLiteralExpression(value)) throw new Error(`${source.fileName}: expected a locale object`);
  const entries = {};
  for (const property of value.properties) {
    if (ts.isSpreadAssignment(property)) {
      const expression = property.expression;
      if (ts.isIdentifier(expression)) {
        Object.assign(entries, localeEntries(source, expression));
        continue;
      }
      if (!ts.isPropertyAccessExpression(expression) || expression.expression.getText() !== "projectTemplateStrings") {
        throw new Error(`${source.fileName}: unsupported locale spread ${expression.getText()}`);
      }
      const shared = parse("packages/types/src/project-template-strings.ts");
      const tables = initializer(shared, "projectTemplateStrings");
      if (!ts.isObjectLiteralExpression(tables)) throw new Error("Expected static project template translations");
      const table = tables.properties.find((entry) => ts.isPropertyAssignment(entry) && (ts.isStringLiteral(entry.name) || ts.isIdentifier(entry.name)) && entry.name.text === expression.name.text);
      if (!table || !ts.isObjectLiteralExpression(table.initializer)) throw new Error(`Missing template translations: ${expression.name.text}`);
      for (const entry of table.initializer.properties) {
        if (!ts.isPropertyAssignment(entry)) throw new Error("Unsupported template translation property");
        entries[literal(entry.name, shared)] = literal(unwrap(entry.initializer), shared);
      }
      continue;
    }
    if (!ts.isPropertyAssignment(property)) throw new Error(`${source.fileName}: unsupported locale property`);
    entries[literal(property.name, source)] = literal(unwrap(property.initializer), source);
  }
  return Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b, "en")));
}

export function generateHelpI18n() {
  const runtime = parse("apps/app/src/i18n/index.ts");
  const languages = initializer(runtime, "LANGUAGES");
  if (!ts.isArrayLiteralExpression(languages)) throw new Error("LANGUAGES must be a static array");
  const shippedLocales = languages.elements.map((element) => literal(element, runtime));
  // Read the same explicit product tables as lookupEntry without executing UI code.
  const overrideSource = "apps/app/src/i18n/lexorder-overrides.ts";
  const overrideAst = parse(overrideSource);
  const overrideTables = initializer(overrideAst, "LEXORDER_TRANSLATION_OVERRIDES");
  if (!ts.isObjectLiteralExpression(overrideTables)) throw new Error("Product translation overrides must be a static object");
  const overrides = {};
  for (const property of overrideTables.properties) {
    if (ts.isShorthandPropertyAssignment(property)) {
      overrides[property.name.text] = localeEntries(overrideAst, property.name);
    } else if (ts.isPropertyAssignment(property)) {
      const code = ts.isIdentifier(property.name) ? property.name.text : literal(property.name, overrideAst);
      overrides[code] = localeEntries(overrideAst, property.initializer);
    } else {
      throw new Error("Unsupported product translation override");
    }
  }
  for (const code of shippedLocales) {
    if (!overrides[code]) throw new Error(`No product translation overrides for shipped language ${code}`);
  }
  const overrideSha256 = createHash("sha256").update(readNormalizedText(join(repoRoot, overrideSource))).digest("hex");
  const locales = {};
  for (const file of readdirSync(join(repoRoot, localeDirectory)).filter((file) => file.endsWith(".ts") && file !== "index.ts").sort()) {
    const code = file.slice(0, -3);
    const source = `${localeDirectory}/${file}`;
    const entries = localeEntries(parse(source));
    const shipped = shippedLocales.includes(code);
    if (shipped) {
      // Empty override strings fall through in lookupEntry; retain that behavior.
      for (const [key, value] of Object.entries(overrides[code])) if (value) entries[key] = value;
    }
    locales[code] = {
      shipped,
      source,
      sha256: createHash("sha256").update(readNormalizedText(join(repoRoot, source))).digest("hex"),
      ...(shipped ? { overrideSource, overrideSha256 } : {}),
      entryCount: Object.keys(entries).length,
      entries: Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b, "en"))),
    };
  }
  for (const code of shippedLocales) {
    if (!locales[code]) throw new Error(`No translation file for shipped language ${code}`);
  }
  return JSON.stringify({
    schemaVersion: 1,
    generatedBy: "scripts/gen-core-skills.mjs",
    sourceLocale: "en",
    shippedLocales,
    note: "Exact UI strings, including buttons, menus, errors, placeholders and plural forms. Shipped locales include the app's explicit product overrides. Unshipped locale tables are incomplete archival translations, not selectable app languages. Missing entries are not translated by this generator.",
    locales,
  }, null, 2) + "\n";
}

export function helpDocFiles() {
  const guides = readdirSync(join(repoRoot, "docs/user-guide")).filter(file => file.endsWith(".md")).sort()
    .map(file => ({ file, folder: "user-guide" }));
  guides.push(...readdirSync(join(repoRoot, "docs/user-guide-zh")).filter(file => file.endsWith(".md")).sort()
    .map(file => ({ file, folder: "user-guide-zh" })));
  return guides.map(({ file, folder }) => ({ path: `.opencode/skills/legalwork-help/references/${file}`,
    content: bundledHelpLinks(readNormalizedText(join(repoRoot, "docs", folder, file)), folder) }));
}

/** Both manuals sit side by side in references/, so a link between them names the page directly. */
export function bundledHelpLinks(text, folder) {
  return folder === "user-guide" ? text.replaceAll("](../user-guide-zh/", "](") : text.replaceAll("](./)", "](00-index.md)");
}
