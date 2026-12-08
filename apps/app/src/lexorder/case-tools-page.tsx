import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { SectionHeading } from "@/react-app/design-system/surface";
import { CaseToolCards } from "./case-tool-cards";
import { LegalContextBadge } from "./legal-context-badge";
import { LegalForumPicker } from "./arbitration/forum-picker-ui3b";
import { MatterFactsButton } from "./matter/matter-facts-form";
import { CaseCardButton } from "./matter/case-card";
import { t } from "@/i18n";
import { useLocation } from "react-router-dom";
import { caseToolWorkspaceFromPath } from "@/react-app/shell/workspace-routes";
import { CaseToolWorkspacePage } from "./case-tool-workspace";

export function CaseToolsPage({ client, workspaceId, projectId, onOpenFile, active = true }: {
  client: LegalworkServerClient; workspaceId: string; projectId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
  active?: boolean;
}) {
  const location = useLocation();
  const tool = caseToolWorkspaceFromPath(location.pathname);
  if (tool) return <CaseToolWorkspacePage key={tool} tool={tool} client={client} workspaceId={workspaceId} projectId={projectId} active={active} />;
  return <main className="lw-project-page-content lw-project-page-top @container min-w-0 space-y-6 pb-8">
    <SectionHeading size="page" title={t("lexorder.case_tools.title")} />
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <LegalContextBadge client={client} workspaceId={workspaceId} />
      <LegalForumPicker client={client} workspaceId={workspaceId} />
      <MatterFactsButton client={client} workspaceId={workspaceId} />
      <CaseCardButton client={client} workspaceId={workspaceId} />
    </div>
    <CaseToolCards context={{ projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope }} directory />
  </main>;
}
