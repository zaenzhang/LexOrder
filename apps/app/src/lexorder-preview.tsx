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
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This fixture is available only in development.");
setLocale("zh");
let state = PersonalLegalPreferenceViewSchema.parse({ forum: "DE", hasOwnForum: true, source: "personal", revision: 1, writable: true, reason: null });
const client: LegalworkServerClient = {
  ...createLegalworkServerClient({ baseUrl: "http://synthetic-regions.invalid", hostToken: "synthetic-owner" }),
  lexorder: async (path, options) => {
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
  </main>;
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<QueryClientProvider client={cache}><MotionConfig reducedMotion="user"><TooltipProvider><Preview /></TooltipProvider></MotionConfig></QueryClientProvider>);
