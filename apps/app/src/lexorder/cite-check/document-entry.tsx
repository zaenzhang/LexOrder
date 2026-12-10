import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, FolderOpen, Loader2, Upload } from "lucide-react";
import { z } from "zod";
import { getDisplaySessionTitle } from "@/app/lib/session-title";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import { readCaseToolDocument, type ActiveCaseTool } from "../case-tools";
import { ChronologyFilePicker } from "../chronology/chronology-file-picker";
import { getCiteWorkbench, readWorkbenchUpload, runCiteWorkbench, type WorkbenchDocumentInput } from "./workbench-client";

type DocumentChoice = { kind: "upload"; file: File } | { kind: "project_file"; path: string; expectedSha256?: string };
type ReadyInput = { sessionId: string; reportId?: string };
type PreparedDocument = { choice: DocumentChoice; input: WorkbenchDocumentInput; sha256?: Promise<string> };
type Attempt = { running: boolean; autoStarted: boolean; prepared?: PreparedDocument; session?: { choice: DocumentChoice; id: string } };
const extensions = /\.(pdf|docx|txt|md|markdown)$/iu;

function documentName(choice: DocumentChoice): string {
  return choice.kind === "upload" ? choice.file.name : choice.path.split(/[\\/]/u).at(-1) ?? choice.path;
}

function documentHash(prepared: PreparedDocument): Promise<string> {
  if (!prepared.sha256) prepared.sha256 = (async () => {
    const input = prepared.input;
    if (input.kind === "project_file") return input.expectedSha256;
    const bytes = input.kind === "text" ? new TextEncoder().encode(input.text) : await input.file.arrayBuffer();
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  })();
  return prepared.sha256;
}

export function CiteCheckDocumentEntry({ action, active, onReady }: {
  action: ActiveCaseTool; active: boolean; onReady: (input: ReadyInput) => void;
}) {
  const { client, workspaceId } = action.scope;
  const scopeKey = JSON.stringify([action.id, client.baseUrl, client.credentialScope, workspaceId]);
  const latestScope = useRef(scopeKey);
  const displayedScope = useRef(scopeKey);
  useLayoutEffect(() => { latestScope.current = scopeKey; }, [scopeKey]);
  const attempts = useRef(new Map<string, Attempt>());
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<DocumentChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [picker, setPicker] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!active) { setSessionOpen(false); setDragging(false); } }, [active]);
  useEffect(() => {
    if (displayedScope.current === scopeKey) return;
    displayedScope.current = scopeKey;
    setSelected(null); setBusy(false); setError(null);
  }, [scopeKey]);
  const sessions = useQuery({
    queryKey: ["case-tool-sessions", client.baseUrl, client.credentialScope, workspaceId],
    queryFn: () => client.listSessions(workspaceId, { roots: true }), enabled: active && previousOpen, retry: false,
  });
  const start = useCallback(async (choice: DocumentChoice) => {
    const attempt: Attempt = attempts.current.get(scopeKey) ?? { running: false, autoStarted: false };
    attempts.current.set(scopeKey, attempt);
    if (attempt.running) return;
    attempt.running = true;
    setBusy(true); setError(null); setSelected(choice);
    try {
      const name = documentName(choice), title = name.slice(0, 200);
      if (!extensions.test(name)) throw new Error(t("lexorder.cite_check.entry_invalid_file"));
      let prepared = attempt.prepared?.choice === choice ? attempt.prepared : undefined;
      if (!prepared) {
        let input: WorkbenchDocumentInput;
        if (choice.kind === "project_file") {
          const document = choice.expectedSha256 ? { path: choice.path, expectedSha256: choice.expectedSha256 }
            : await readCaseToolDocument(client, workspaceId, choice.path);
          input = { kind: "project_file", title, ...document, expectedReportId: null };
        } else if (/\.(pdf|docx)$/iu.test(name)) {
          input = { kind: /\.pdf$/iu.test(name) ? "pdf" : "docx", title, file: choice.file, expectedReportId: null };
        } else {
          const base64 = await readWorkbenchUpload(choice.file);
          const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
          input = { kind: "text", title, text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes), expectedReportId: null };
        }
        prepared = { choice, input };
        attempt.prepared = prepared;
      }
      let sessionId = attempt.session?.choice === choice ? attempt.session.id : undefined;
      if (sessionId) {
        // A timed-out POST may already have saved the report. Resume only this exact input.
        const saved = await getCiteWorkbench({ client, workspaceId, sessionId });
        if (saved.result) {
          const archive = saved.result.inputArchive;
          const sameSource = prepared.input.kind !== "project_file" || archive?.source?.path === prepared.input.path;
          if (!sameSource || archive?.sha256 !== await documentHash(prepared)) throw new Error(t("lexorder.cite_check.entry_different_report"));
          onReady({ sessionId, reportId: saved.result.report.id });
          return;
        }
      } else {
        const session = z.object({ sessionId: z.string().min(1) }).parse(await client.lexorder(
          `/workspaces/${encodeURIComponent(workspaceId)}/cite-check/session`, { method: "POST", body: { title }, timeoutMs: 0 },
        ));
        sessionId = session.sessionId;
        attempt.session = { choice, id: sessionId };
      }
      const view = await runCiteWorkbench({ client, workspaceId, sessionId }, prepared.input);
      if (!view.result) throw new Error(t("lexorder.cite_check.entry_no_report"));
      onReady({ sessionId, reportId: view.result.report.id });
    } catch (failure) {
      if (latestScope.current === scopeKey) setError(failure instanceof Error ? failure.message : t("lexorder.cite_check.entry_failed"));
    } finally {
      attempt.running = false;
      if (latestScope.current === scopeKey) setBusy(false);
    }
  }, [scopeKey, client, workspaceId, onReady]);
  useEffect(() => {
    const document = action.scope.document;
    if (!active || !document) return;
    const attempt: Attempt = attempts.current.get(scopeKey) ?? { running: false, autoStarted: false };
    attempts.current.set(scopeKey, attempt);
    if (attempt.autoStarted) return;
    attempt.autoStarted = true;
    void start({ kind: "project_file", ...document });
  }, [active, scopeKey, action.scope.document?.path, action.scope.document?.expectedSha256, start]);
  const sessionChoices = sessions.data?.items.map(session => ({ value: session.id, label: getDisplaySessionTitle(session.title) })) ?? [];

  return <section className="space-y-5" aria-label={t("lexorder.cite_check.entry_title")} aria-busy={busy}>
    <div className="space-y-2">
      <h2 className="text-base font-semibold">{t("lexorder.cite_check.entry_title")}</h2>
      <p className="text-sm text-muted-foreground">{t("lexorder.cite_check.entry_description")}</p>
    </div>
    <div className={`space-y-4 rounded-xl border border-dashed p-6 text-center ${dragging ? "border-primary bg-primary/5" : "border-border"}`}
      onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
      onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={event => {
        event.preventDefault(); setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file && !busy) void start({ kind: "upload", file });
      }}>
      <Upload className="mx-auto size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm">{t("lexorder.cite_check.entry_drop")}</p>
      <p className="text-xs text-muted-foreground">{t("lexorder.cite_check.entry_formats")}</p>
      <input id={inputId} ref={fileInput} type="file" hidden accept=".pdf,.docx,.txt,.md,.markdown" disabled={busy}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void start({ kind: "upload", file });
        }} />
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" disabled={busy} onClick={() => fileInput.current?.click()}><FileText aria-hidden />{t("lexorder.cite_check.entry_choose_file")}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setPicker(true)}><FolderOpen aria-hidden />{t("lexorder.cite_check.entry_choose_matter")}</Button>
      </div>
    </div>
    {selected && <p role="status" className="flex items-center gap-2 break-all text-sm text-muted-foreground">
      {busy && <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />}
      {busy ? t("lexorder.cite_check.entry_checking", { name: documentName(selected) }) : documentName(selected)}
    </p>}
    {error && <div role="alert" className="space-y-2">
      <p className="break-words text-sm text-destructive">{error}</p>
      {selected && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void start(selected)}>{t("workspace_files.try_again")}</Button>}
    </div>}
    <details className="space-y-3" onToggle={event => setPreviousOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm text-muted-foreground">{t("lexorder.cite_check.entry_continue")}</summary>
      {previousOpen && <div className="space-y-2">
        <Label htmlFor={inputId + "-session"}>{t("lexorder.cite_check.entry_session")}</Label>
        <Select items={sessionChoices} value={null} disabled={busy || sessions.isPending} onValueChange={value => { if (value) onReady({ sessionId: value }); }}
          open={active && sessionOpen} onOpenChange={open => { if (active) setSessionOpen(open); }}>
          <SelectTrigger id={inputId + "-session"} className="w-full"><SelectValue placeholder={t("lexorder.cite_check.entry_choose_session")} /></SelectTrigger>
          <SelectContent finalFocus={active ? undefined : false}>{sessionChoices.map(session => <SelectItem key={session.value} value={session.value}>{session.label}</SelectItem>)}</SelectContent>
        </Select>
        {sessions.isPending && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
        {sessions.isSuccess && sessionChoices.length === 0 && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.cite_check.entry_no_sessions")}</p>}
        {sessions.isError && <p role="alert" className="text-sm text-destructive">{t("lexorder.cite_check.entry_sessions_failed")} <Button type="button" variant="link" size="sm" onClick={() => void sessions.refetch()}>{t("common.refresh")}</Button></p>}
      </div>}
    </details>
    {picker && <ChronologyFilePicker client={client} workspaceId={workspaceId} active={active} selectedPaths={[]} maxSelection={1} extensions={extensions}
      title={t("lexorder.cite_check.entry_choose_matter")} description={t("lexorder.cite_check.entry_matter_description")} close={() => setPicker(false)}
      onSelect={paths => { const path = paths[0]; if (path) void start({ kind: "project_file", path }); }} />}
  </section>;
}
