import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardPaste, FilePlus2 } from "lucide-react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { useJurisdictionProfile } from "../jurisdiction-profile-client";
import { useProjectFileImport } from "@/react-app/domains/workspace/use-project-file-import";
import { fileBase64 } from "../correspondence/client";
import { importEml } from "../mail/client";
import { parseSms } from "../sms/client";
import { importWechat } from "../wechat/client";
import { classifyIntakeText, isMailFile, pastedTextFileName } from "./classify";

// New material is read into the chronology after a short pause; refresh again so its dates appear by themselves.
const LATER_REFRESHES_MS = [4000, 10_000];

/**
 * Lexorder: one intake for a matter. Pasted text is filed as a court SMS, a chat transcript or a text file;
 * dropped mail goes through the mail import and other files into the matter. Each path is an existing import.
 */
export function useMatterIntake({ client, workspaceId, projectId, isRemoteWorkspace, active }: {
  client: LegalworkServerClient; workspaceId: string; projectId: string; isRemoteWorkspace: boolean; active: boolean;
}) {
  const queryClient = useQueryClient();
  const { canImport, copyFiles } = useProjectFileImport({ projectId, workspaceId, isRemoteWorkspace });
  const [progress, setProgress] = useState<number | null>(null);
  const busy = useRef(false);
  const smsRegion = useJurisdictionProfile(client, { workspaceId }).data?.practice.projectEntries?.includes("sms") ?? false;
  const area = useRef<HTMLDivElement>(null);

  const refresh = () => {
    const invalidate = () => {
      for (const key of [["calendar"], ["workspace-files", workspaceId], ["project-files", workspaceId]]) void queryClient.invalidateQueries({ queryKey: key });
    };
    invalidate();
    for (const delay of LATER_REFRESHES_MS) setTimeout(invalidate, delay);
  };

  const run = async (work: () => Promise<string | null>) => {
    if (busy.current) { toast.info(t("lexorder.intake.busy")); return; }
    busy.current = true;
    setProgress(15);
    try {
      const message = await work();
      if (message) toast.success(message);
      refresh();
    } catch (error) {
      toast.error(`${t("lexorder.intake.failed")} · ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      busy.current = false;
      setProgress(null);
    }
  };

  const fileText = async (text: string) => {
    // Court SMS filing exists only where the matter's region lists it; elsewhere such text is filed as text.
    const classified = classifyIntakeText(text);
    const kind = classified === "sms" && !smsRegion ? "text" : classified;
    setProgress(45);
    if (kind === "sms") {
      const messages = (await parseSms(client, text, workspaceId, true)).messages.filter(message => message.workspaceId === workspaceId);
      if (!messages.length) return t("lexorder.intake.sms_elsewhere");
      const count = messages.reduce((total, message) => total + message.candidates.length, 0);
      // The SMS names another case number than this matter's: it is still filed here, but the lawyer should look.
      const [otherNumber] = messages.flatMap(message => {
        const own = message.match.candidates.find(candidate => candidate.workspaceId === workspaceId);
        return message.sms.caseNumber && own?.caseNumber && !own.exact ? [message.sms.caseNumber] : [];
      });
      if (otherNumber) return t("lexorder.intake.sms_other_number", { caseNumber: otherNumber });
      return count ? t("lexorder.intake.sms_dates", { count }) : t("lexorder.intake.filed");
    }
    if (kind === "chat") return t("lexorder.intake.chat_saved", { count: (await importWechat(client, workspaceId, { text })).records.length });
    await client.writeWorkspaceFile(workspaceId, { path: pastedTextFileName(new Date()), content: text, createOnly: true });
    return t("lexorder.intake.saved");
  };

  const fileFiles = async (files: File[], folder = "") => {
    const mail = files.filter(file => isMailFile(file.name)), other = files.filter(file => !isMailFile(file.name));
    if (other.length && !canImport) throw new Error(t("lexorder.intake.files_unavailable"));
    const steps = mail.length + (other.length ? 1 : 0);
    let done = 0;
    for (const file of mail) {
      await importEml(client, workspaceId, { originalName: file.name, rawBase64: await fileBase64(file) });
      setProgress(15 + 85 * ++done / steps);
    }
    // A failed copy has already been reported by the file import.
    if (other.length && !await copyFiles(other, folder)) return null;
    return t(other.length ? "lexorder.intake.saved" : "lexorder.intake.mail_saved");
  };

  const pasteText = (text: string) => { if (text.trim()) void run(() => fileText(text)); };
  const dropFiles = (files: File[], folder?: string) => { if (files.length) void run(() => fileFiles(files, folder)); };

  // Ctrl+V anywhere on the matter home, unless the lawyer is typing in a field.
  useEffect(() => {
    if (!active) return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target;
      const home = area.current?.closest("[data-testid=project-home]");
      if (!home || !(target instanceof Node) || (target !== document.body && !home.contains(target))) return;
      if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!files.length && !text.trim()) return;
      event.preventDefault();
      if (files.length) dropFiles(files); else pasteText(text);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  return { area, progress, pasteText, dropFiles };
}

export function MatterIntake({ intake }: { intake: ReturnType<typeof useMatterIntake> }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = intake.progress !== null;
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => "");
    if (text.trim()) intake.pasteText(text);
    else toast.info(t("lexorder.intake.clipboard_empty"));
  };
  return <section ref={intake.area} aria-label={t("lexorder.intake.title")} aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-dashed border-border px-4 py-3">
      <p className="min-w-0 flex-1 text-sm"><span className="font-medium">{t("lexorder.intake.title")}</span>
        <span className="ms-2 text-muted-foreground">{t("lexorder.intake.hint")}</span></p>
      <div className="flex shrink-0 gap-1.5">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void paste()}><ClipboardPaste />{t("lexorder.intake.paste")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}><FilePlus2 />{t("lexorder.intake.choose_files")}</Button>
        <input ref={fileInput} type="file" multiple hidden onChange={event => {
          intake.dropFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }} />
      </div>
    </div>
    {busy && <Progress aria-label={t("lexorder.intake.processing")} value={intake.progress} className="mt-2 [&_[data-slot=progress-track]]:h-[3px]" />}
  </section>;
}
