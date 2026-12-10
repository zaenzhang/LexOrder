import { useEffect, useState } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { SectionHeading } from "@/react-app/design-system/surface";
import { CaseToolCards } from "./case-tool-cards";
import { LegalContextBadge } from "./legal-context-badge";
import { LegalForumPicker } from "./arbitration/forum-picker-ui3b";
import { MatterFactsButton } from "./matter/matter-facts-form";
import { CaseCardButton } from "./matter/case-card";
import { t } from "@/i18n";
import { useLocation, useNavigate } from "react-router-dom";
import { caseToolWorkspaceFromPath, workspaceViewRoute } from "@/react-app/shell/workspace-routes";
import { ControlActionScope } from "@/react-app/shell/control/control-provider";
import { DocumentPane } from "@/react-app/domains/session/panel/document-pane";
import { Button } from "@/components/ui/button";
import { CaseToolWorkspacePage } from "./case-tool-workspace";
import { caseToolCardsId, caseToolRouteInput, isCaseToolWorkspace, requestCaseTool, sameCaseToolScope, sameCaseToolTarget, setActiveCaseTool, useCaseTools } from "./case-tools";
import { finishCaseTool } from "./case-tools-controller";
import { useWorkbenchLanguage } from "./tauri-workbench/workbench-language";
import { CaseToolWorkspaceMotion } from "./case-tool-workspace-motion";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";

export function CaseToolsPage({ client, workspaceId, projectId, projectName, active = true, onAskSmsAssistant }: {
  client: LegalworkServerClient; workspaceId: string; projectId: string;
  projectName?: string;
  active?: boolean;
  onAskSmsAssistant?: (input: { sourceId: string; rawText: string; workspaceId?: string; prompt?: string }) => void;
}) {
  const location = useLocation();
  const profile = useJurisdictionProfile(client, { workspaceId });
  const { t: translate } = useWorkbenchLanguage();
  const navigate = useNavigate();
  const tool = caseToolWorkspaceFromPath(location.pathname);
  const entries = useCaseTools(state => state.entries);
  const current = useCaseTools(state => state.active);
  const request = useCaseTools(state => state.request);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const context = caseToolRouteInput(location.search);
  const connected = entries.filter(entry => !entry.blocked && sameCaseToolScope(entry.scope, { projectId, workspaceId, client }));
  const stateEntryId = location.state !== null && typeof location.state === "object" && "caseToolEntryId" in location.state && typeof location.state.caseToolEntryId === "number" ? location.state.caseToolEntryId : undefined;
  const targeted = tool === "chronology" || Boolean(context.reportId || context.document || context.smsId || context.candidateId
    || context.chronologyViewId || context.chronologyShow || context.chronologyEventId);
  const historyEntry = connected.find(entry => entry.id === stateEntryId && entry.tool === tool && (!targeted || sameCaseToolTarget(entry.scope, context)));
  const selected = historyEntry ?? connected.find(entry => entry.id === current?.id && entry.tool === tool && sameCaseToolTarget(entry.scope, context))
    ?? connected.slice().reverse().find(entry => entry.tool === tool && sameCaseToolTarget(entry.scope, context));
  const blocked = current?.blocked && current.tool === tool && current.scope.projectId === projectId;
  useEffect(() => {
    if (!active || !tool || request || blocked) return;
    if (selected) { if (current?.id !== selected.id) setActiveCaseTool({ ...selected, open: true }); return; }
    requestCaseTool(tool, { projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope, ...caseToolRouteInput(location.search) }, {
      href: workspaceViewRoute(projectId, "tools"), triggerId: `${caseToolCardsId({ projectId }, true)}-${tool}`,
    }, "route");
  }, [active, tool, request, blocked, selected?.id, current?.id, projectId, workspaceId, client.baseUrl, client.credentialScope, location.search]);
  return <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
  {active && !tool && <div className="min-h-0 flex-1 overflow-auto"><main className="lw-project-page-content lw-project-page-top @container min-w-0 space-y-6 pb-8">
    <SectionHeading size="page" title={t("lexorder.case_tools.title")} />
    <CaseToolWorkspaceMotion active={active} className="space-y-6">
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <LegalContextBadge client={client} workspaceId={workspaceId} />
      <LegalForumPicker client={client} workspaceId={workspaceId} />
      <MatterFactsButton client={client} workspaceId={workspaceId} />
      <CaseCardButton client={client} workspaceId={workspaceId} />
    </div>
    <CaseToolCards context={{ projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope }} directory
      hidden={profile.data && !profile.data.practice.projectEntries?.includes("sms") ? ["sms"] : []} />
    </CaseToolWorkspaceMotion>
  </main></div>}
  {tool && <div ref={setHost} className="min-h-0 flex-1">
    {!selected && <div className="p-6"><p role={blocked ? "alert" : "status"} className="text-sm text-muted-foreground">{blocked ? translate("The original matter or connection changed. Return and start again.", "原案件或连接已变化，请返回原位置重新发起。", "Die ursprüngliche Akte oder Verbindung wurde geändert. Zurückkehren und erneut starten.") : translate("Opening this matter tool…", "正在打开本案工具…", "Aktenwerkzeug wird geöffnet…")}</p>
      <Button variant="outline" onClick={() => blocked ? finishCaseTool(navigate) : navigate(workspaceViewRoute(projectId, "tools"))}>{translate("Back to case tools", "返回办案工具", "Zurück zu den Aktenwerkzeugen")}</Button></div>}
  </div>}
  {connected.map(entry => isCaseToolWorkspace(entry.tool) && <DocumentPane key={entry.id} destination={active && selected?.id === entry.id && tool ? host : null}>
    <ControlActionScope active={active && host !== null && selected?.id === entry.id && Boolean(tool)}>
      <CaseToolWorkspacePage action={entry} tool={entry.tool} caseTitle={projectName} active={active && host !== null && selected?.id === entry.id && Boolean(tool)} onAskSmsAssistant={onAskSmsAssistant} />
    </ControlActionScope>
  </DocumentPane>)}
  </div>;
}
