/** @jsxImportSource react */
// Development-only real component composition. All records and callbacks are synthetic.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TrialPracticeProgress } from "@legalwork/types/lexorder-trial-practice";
import { createLegalworkServerClient, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster, toast } from "@/components/ui/sonner";
import { TrialPractice } from "@/lexorder/practice/trial-practice";
import { setLocale } from "@/i18n";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This practice fixture is development-only.");
const params = new URLSearchParams(location.search);
setLocale(params.get("lang") === "en" ? "en" : params.get("lang") === "de" ? "de" : "zh");
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
const progress: TrialPracticeProgress = { workspaceId: "synthetic-practice", name: "合成演练组件预览", synthetic: true, checkedAt: "2026-12-07T12:00:00.000Z",
  notes: ["这是合成响应预览。未执行导出、起草、核引、短信确认或期限登记；点击工具和结果只返回合成提示。"], steps: [
    { id: "evidence", status: "not-started", message: "请核对材料、保存目录，再使用同一次导出的 Word 目录和 PDF 合订本。", sourceFiles: [{ label: "合成合同", path: "材料/合成合同.pdf", available: true }], results: [] },
    { id: "draft", status: "not-started", message: "选择模板，核对本案事实后保存 Word 草稿。这一项不要求先完成送达练习。", sourceFiles: [{ label: "合成起诉材料", path: "材料/合成起诉材料.pdf", available: true }], results: [] },
    { id: "cite", status: "needs-review", message: "合成状态：正文已变化，旧版报告保留供查阅。请对当前正文版本重新核对。", sourceFiles: [{ label: "合成待核正文", path: "练习产物/合成待核正文.docx", available: true }], results: [
      { kind: "cite-report", label: "合成旧版报告引用（未实际执行）", sessionId: "synthetic-session", reportId: "synthetic-report", documentPath: "练习产物/合成待核正文.docx", inputSha256: "a".repeat(64) }] },
    { id: "sms", status: "needs-review", message: "合成状态：尚需核对实际送达日期，不能只凭短信推定日期。", sourceFiles: [{ label: "合成送达记录", path: "材料/合成送达记录.txt", available: true }], results: [], smsText: "【合成法院】请核实送达材料。" },
    { id: "deadline", status: "unavailable", message: "合成读取失败状态：保留待核，未将失败当作没有登记；可独立打开期限工具。", sourceFiles: [{ label: "合成缺失材料", path: "材料/合成缺失材料.txt", available: false }], results: [] },
  ] };
const client: LegalworkServerClient = { ...createLegalworkServerClient({ baseUrl: "http://synthetic-practice.invalid" }),
  lexorder: async path => { if (path !== "/workspaces/synthetic-practice/trial-progress") throw new Error("Unsupported synthetic endpoint"); return structuredClone(progress); } };
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Preview() {
  const [open, setOpen] = useState(false);
  return <main className="lw-page-content space-y-4">
    <h1 className="text-2xl font-semibold">五步演练 · 合成组件预览</h1><p className="text-sm text-muted-foreground">真实 Dialog 和只读状态组件；没有真实案件、输出或登记。</p>
    <Button onClick={() => setOpen(true)}>打开五步演练</Button>
    <TrialPractice client={client} workspaceId="synthetic-practice" open={open} onOpenChange={setOpen}
      onStartStep={step => { toast.info("合成工具动作", { description: step.id + "：未执行或改变完成状态。" }); }}
      onOpenResult={reference => { toast.info("合成结果引用", { description: reference.label + "：未读取真实文件或报告。" }); }} />
    <Toaster />
  </main>;
}
const root = document.getElementById("root");
if (!root) throw new Error("Preview root missing");
createRoot(root).render(<QueryClientProvider client={cache}><TooltipProvider><Preview /></TooltipProvider></QueryClientProvider>);
