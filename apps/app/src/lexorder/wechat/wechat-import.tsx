import { t } from "@/i18n";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CORRESPONDENCE_MAX_TEXT_LENGTH, type WechatImportInput } from "../../../../../packages/types/src/lexorder-correspondence";
import { checkImportFiles, fileBase64 } from "../correspondence/client";
import { CorrespondenceImportResultView, ImportError, type CorrespondenceCaseProps } from "../correspondence/import-result";
import { importWechat } from "./client";

type SelectedFile = { id: string; file: File; transcription: string };

function isScreenshot(file: File): boolean {
  return /\.(?:png|jpe?g)$/i.test(file.name);
}

function ImportPanel({ client, workspaceId, onOpenFile }: CorrespondenceCaseProps) {
  const queries = useQueryClient();
  const [title, setTitle] = useState("微信聊天记录");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const nextFocus = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (nextFocus.current === undefined) return;
    const target = nextFocus.current === null ? fileInput.current : removeButtons.current.get(nextFocus.current) ?? fileInput.current;
    nextFocus.current = undefined;
    target?.focus();
  }, [files]);
  const [fileError, setFileError] = useState<Error | null>(null);
  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      checkImportFiles(files.map(item => item.file));
      const inputs: NonNullable<WechatImportInput["files"]> = [];
      for (const item of files) inputs.push({ name: item.file.name, base64: await fileBase64(item.file),
        ...(item.transcription.trim() ? { ocrText: item.transcription } : {}) });
      return importWechat(client, workspaceId, { title: title.trim(), ...(text.trim() ? { text } : {}), files: inputs });
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
      void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
    },
  });
  const moveFile = (id: string, direction: -1 | 1) => {
    const position = files.findIndex(file => file.id === id);
    const target = position + direction;
    const item = files[position];
    if (!item || target < 0 || target >= files.length) return;
    const updated = files.filter(file => file.id !== id);
    updated.splice(target, 0, item);
    setFiles(updated); save.reset();
  };
  return <div className="min-w-0 space-y-5 wrap-anywhere">
    <p className="text-sm text-[var(--lw-text-secondary)]">保存聊天原文和原图，识别发言人与时间，并生成可追溯出处的整理草稿。支持文本、JSON/XML 合并转发消息和 PNG/JPEG 截图。</p>
    <form aria-busy={save.isPending} className="space-y-4" onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <label className="grid min-w-0 gap-1 text-sm">整理稿标题<Input required maxLength={300} value={title} onChange={event => { setTitle(event.currentTarget.value); save.reset(); }} /></label>
        <label className="grid min-w-0 gap-2 text-sm">粘贴聊天文字（可选）<Textarea rows={7} maxLength={CORRESPONDENCE_MAX_TEXT_LENGTH} value={text}
          placeholder={"保留原始发言人、日期和时间。例如：\n2026-12-01 09:30 张某\n请确认收到附件。"}
          onChange={event => { setText(event.currentTarget.value); save.reset(); }} /></label>
        <label className="grid min-w-0 gap-2 text-sm">添加原始文件<Input ref={fileInput} type="file" multiple accept=".txt,.json,.xml,.png,.jpg,.jpeg" onChange={event => {
          const chosen = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          setFileError(null); save.reset();
          try {
            if (chosen.some(file => !/\.(?:txt|json|xml|png|jpe?g)$/i.test(file.name))) throw new Error("请选择 TXT、JSON、XML、PNG 或 JPEG 文件。");
            checkImportFiles([...files.map(item => item.file), ...chosen]);
            setFiles(current => [...current, ...chosen.map(file => ({ id: crypto.randomUUID(), file, transcription: "" }))]);
          } catch (error) { setFileError(error instanceof Error ? error : new Error("所选文件无法导入。")); }
        }} /></label>
        <p className="text-xs text-[var(--lw-text-secondary)]">一次最多 40 个文件，单个最多 24 MiB，合计最多 48 MiB。按下方顺序保存截图页码。微信数据库和迁移备份目录不属于此处的可读取文件。</p>
        {files.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">尚未添加文件。可选择聊天导出文件或截图，也可仅粘贴聊天文字后导入。</p>}
        <ol className="space-y-3" aria-label="原始文件顺序">{files.map((item, index) => <li key={item.id} className="space-y-3 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] p-3">
          <div className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 break-all text-sm">{index + 1}. {item.file.name}（{(item.file.size / 1024).toFixed(1)} KiB）</span>
            <Button type="button" size="xs" variant="ghost" disabled={index === 0} aria-label={`上移 ${item.file.name}`} onClick={() => moveFile(item.id, -1)}>上移</Button>
            <Button type="button" size="xs" variant="ghost" disabled={index === files.length - 1} aria-label={`下移 ${item.file.name}`} onClick={() => moveFile(item.id, 1)}>下移</Button>
            <Button ref={element => { if (element) removeButtons.current.set(item.id, element); else removeButtons.current.delete(item.id); }}
              type="button" size="xs" variant="ghost" aria-label={`移除 ${item.file.name}`} onClick={() => {
                nextFocus.current = files[index + 1]?.id ?? files[index - 1]?.id ?? null;
                setFiles(current => current.filter(file => file.id !== item.id)); setFileError(null); save.reset();
              }}>移除</Button>
          </div>
          {isScreenshot(item.file) && <details className="space-y-2 text-sm"><summary className="cursor-pointer">补充这张截图的转写文字（可选）</summary>
            <p className="text-xs text-[var(--lw-text-secondary)]">请保留图中发言人和时间。此处填写的内容标为“用户转写”，并与原图同时保留。未填写时按既有 OCR 配置自动识别；未配置可用服务或识别失败的原图保留为待识别。</p>
            <label className="grid min-w-0 gap-1">原图转写<Textarea rows={4} maxLength={CORRESPONDENCE_MAX_TEXT_LENGTH} value={item.transcription}
              onChange={event => { const transcription = event.currentTarget.value; setFiles(current => current.map(file => file.id === item.id ? { ...file, transcription } : file)); save.reset(); }} /></label>
          </details>}
        </li>)}</ol>
        <p className="text-sm text-[var(--lw-text-secondary)]">数据去向：所选文字和文件保存至当前律迹服务端的案件目录。截图自动识别沿用既有 OCR 设置；选择远程 OCR 时，原图会发送到该设置中选定的识别服务。本地 OCR 按当前本地配置处理。整理时保留原文与原图；文件中的链接不会自动下载。</p>
        <Button type="submit" disabled={save.isPending || save.isSuccess || (!text.trim() && !files.length)}>{save.isPending ? "正在保存原件与整理稿…" : save.isSuccess ? "已存入案件" : "导入并整理"}</Button>
      </fieldset>
      <ImportError error={fileError || save.error} />
    </form>
    {save.data && <CorrespondenceImportResultView key={save.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} result={save.data} />}
  </div>;
}

export function WechatImportPanel(props: CorrespondenceCaseProps) {
  return <ImportPanel key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId} {...props} />;
}

export function WechatImport(props: CorrespondenceCaseProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" size="sm" variant="ghost">{t("lexorder.wechat.open")}</Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader className="pr-8"><DialogTitle>{t("lexorder.wechat.title")}</DialogTitle><DialogDescription>保留原始文件和页码，整理为案件材料与证据清单候选。</DialogDescription></DialogHeader>
      {open && <WechatImportPanel {...props} onOpenFile={entry => { props.onOpenFile(entry); setOpen(false); }} />}
    </DialogContent>
  </Dialog>;
}
