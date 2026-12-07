/** @jsxImportSource react */
// Development-only composition of production controls with isolated synthetic server state.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { PersonalLegalPreferenceViewSchema } from "@legalwork/types/lexorder-personal-preferences";
import { createLegalworkServerClient, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/react-app/design-system/surface";
import { setLocale } from "@/i18n";
import { DefaultLegalContextSection } from "@/lexorder/default-legal-context-section";
import { CreateProjectJurisdiction } from "@/lexorder/create-project-jurisdiction";
import { useNewMatterLegalContext } from "@/lexorder/new-matter-legal-context";
import { useSavePersonalLegalPreference } from "@/lexorder/personal-preferences-client";
import { SingleMatterSyncDialog } from "@/lexorder/notify/single-sync-dialog";
import type { AppItemSyncInput, AppMatterSyncPreview } from "@legalwork/types/lexorder-im-apps";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This fixture is available only in development.");
setLocale("zh");
let state = PersonalLegalPreferenceViewSchema.parse({ forum: "DE", hasOwnForum: true, source: "personal", revision: 1, writable: true, reason: null });
const syncPreview: AppMatterSyncPreview = { platform: "feishu", workspaceId: "synthetic-case", expectedRevision: 1, from: "2026-12-07", through: "2027-01-06",
  targets: [{ operation: "todo", targetKey: "e".repeat(64), calendarId: "", operatorId: "合成操作人", assigneeIds: ["合成负责人"] },
    { operation: "event", targetKey: "f".repeat(64), calendarId: "合成日历", operatorId: "合成操作人", assigneeIds: [] }],
  items: ["a", "b"].map((id, index) => ({ sourceId: id.repeat(64), sourceVersion: String(index + 1).repeat(64), itemId: `synthetic-calendar-${id}`, itemRevision: 1, occurrenceId: null,
    title: `合成案件 · 期限${id.toUpperCase()}`, startAt: "2026-12-10T00:00:00+08:00", endAt: "2026-12-11T00:00:00+08:00", dueAt: "2026-12-10T23:59:59+08:00", timeZone: "Asia/Shanghai" })),
  notes: ["合成适配器，不连接任何外部平台。"],
};
const client: LegalworkServerClient = {
  ...createLegalworkServerClient({ baseUrl: "http://synthetic-regions.invalid", hostToken: "synthetic-owner" }),
  lexorder: async (path, options) => {
    if (path === "/workspaces/synthetic-case/notify/apps/preview") return structuredClone(syncPreview);
    if (path !== "/personal-preferences") throw new Error("Unsupported synthetic endpoint");
    if (options?.method === "PUT") {
      const input = PersonalLegalPreferenceViewSchema.pick({ forum: true, hasOwnForum: true }).parse(options.body);
      state = { ...state, ...input, source: input.hasOwnForum ? "personal" : "product", revision: state.revision + 1 };
    }
    return structuredClone(state);
  },
};
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Preview() {
  const model = useNewMatterLegalContext();
  const save = useSavePersonalLegalPreference(client);
  const [submitted, setSubmitted] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncWrites, setSyncWrites] = useState<AppItemSyncInput[]>([]);
  return <main className="lw-page-content space-y-8 pb-8">
    <SectionHeading size="page" title="办案组件验收" description="实际产品组件；所有状态为隔离的合成资料，不创建真实案件。" />
    <DefaultLegalContextSection client={client} />
    <section className="max-w-xl space-y-4 rounded-xl border border-border p-5">
      <SectionHeading title="创建合成案件" />
      <CreateProjectJurisdiction client={client} model={model} disabled={false} />
      <Button onClick={() => setSubmitted(true)}>核对本次创建字段</Button>
      {submitted && <output className="block whitespace-pre-wrap break-words text-sm">{JSON.stringify(model.choice, null, 2)}</output>}
      <Button variant="outline" onClick={() => { model.reset(); setSubmitted(false); }}>重新填写</Button>
    </section>
    <Button variant="ghost" onClick={() => save.mutate({ forum: "DE", hasOwnForum: true, expectedRevision: state.revision })}>恢复德国合成偏好</Button>
    <section className="space-y-3">
      <Button onClick={() => setSyncOpen(true)}>核对单条同步</Button>
      <p role="status">合成外写回执：{syncWrites.length} 项{syncWrites.at(-1)?.sourceId === "b".repeat(64) ? "，所选期限 B" : ""}</p>
      <SingleMatterSyncDialog client={client} workspaceId="synthetic-case" input={{ platform: "feishu", expectedRevision: 1 }} open={syncOpen} busy={false}
        onOpenChange={setSyncOpen} onConfirm={async input => { setSyncWrites(current => [...current, input]); return true; }} />
    </section>
  </main>;
}
const root = document.getElementById("root");
if (root) {
  const mounted = createRoot(root);
  mounted.render(<QueryClientProvider client={cache}><MotionConfig reducedMotion="user"><TooltipProvider><Preview /></TooltipProvider></MotionConfig></QueryClientProvider>);
  import.meta.hot?.dispose(() => mounted.unmount());
}
