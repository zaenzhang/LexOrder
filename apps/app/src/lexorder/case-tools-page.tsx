import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { SectionHeading } from "@/react-app/design-system/surface";
import { CaseToolCards } from "./case-tool-cards";
import { LegalContextBadge } from "./legal-context-badge";
import { LegalForumPicker } from "./arbitration/forum-picker-ui3b";
import { MatterFactsButton } from "./matter/matter-facts-form";
import { CaseCardButton } from "./matter/case-card";
import { MailImportDialog } from "./mail/mail-import-dialog";
import { WechatImport } from "./wechat/wechat-import-ui3b";

export function CaseToolsPage({ client, workspaceId, projectId, onOpenFile }: {
  client: LegalworkServerClient; workspaceId: string; projectId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
}) {
  return <main className="lw-project-page-content lw-project-page-top @container min-w-0 space-y-6 pb-8">
    <SectionHeading size="page" title="办案工具" />
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <LegalContextBadge client={client} workspaceId={workspaceId} />
      <LegalForumPicker client={client} workspaceId={workspaceId} />
      <MatterFactsButton client={client} workspaceId={workspaceId} />
      <CaseCardButton client={client} workspaceId={workspaceId} />
      <MailImportDialog client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} />
      <WechatImport client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} />
    </div>
    <CaseToolCards context={{ projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope }} directory />
  </main>;
}
