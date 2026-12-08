import { useState } from "react";
import type { TaskRunFileSource } from "@legalwork/types/task-runs";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { t } from "@/i18n";
import { ArtifactPanelView } from "../session/artifacts/artifact-panel";
import type { OpenTarget } from "../session/artifacts/open-target";
import { useRequestPanelTab } from "../session/panel/panel-tab-destination";

/** Previewing a saved run never writes a working copy or requests write access. */
export function TaskRunFilePanel({ source, target, client, sessionId, onClose }: { source: TaskRunFileSource; target: OpenTarget; client: LegalworkServerClient; sessionId: string; onClose: () => void }) {
  const openTab = useRequestPanelTab();
  const [copying, setCopying] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState(`reports/${target.name.replace(/(\.[^.]*)?$/, "-copy$1")}`);
  return <div className="flex h-full min-h-0 flex-col">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs"><span className="text-muted-foreground">{t("tasks.run_readonly_copy")}</span><Button variant="outline" size="sm" onClick={() => setCopying(true)}>{t("tasks.run_edit_copy")}</Button></div>
    <div className="min-h-0 flex-1"><ArtifactPanelView target={target} sessionId={sessionId} client={client} workspaceId={source.workspaceId} workspaceRoot="" isRemoteWorkspace localReadOnly onClose={onClose}
      loadFile={() => client.downloadTaskRunFile(source.workspaceId, source.runId, source.fileId)} /></div>
    <Dialog open={copying} onOpenChange={value => { if (!busy) { setCopying(value); setError(null); } }}><DialogContent>
      <DialogTitle>{t("tasks.run_edit_copy")}</DialogTitle><DialogDescription>{t("tasks.run_edit_copy_description")}</DialogDescription>
      <Input value={path} aria-label={t("tasks.run_copy_path")} onChange={event => setPath(event.target.value)} disabled={busy} />
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <Button disabled={busy || !path.trim()} onClick={async () => {
        setBusy(true); setError(null);
        try {
          const copy = await client.copyTaskRunFile(source.workspaceId, source.runId, source.fileId, path.trim());
          openTab({ id: `file:${source.workspaceId}:${copy.path}`, type: "artifact", value: copy.path, label: copy.path.split(/[\\/]/).at(-1) ?? target.name, preview: target.preview,
            size: copy.bytes, updatedAt: copy.updatedAt, source: copy.source });
          setCopying(false);
        } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
        finally { setBusy(false); }
      }}>{busy ? t("tasks.syncing") : t("common.save")}</Button>
    </DialogContent></Dialog>
  </div>;
}
