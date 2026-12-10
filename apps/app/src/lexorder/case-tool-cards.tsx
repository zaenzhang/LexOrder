import { useId, useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TaskSuggestionCard } from "@/components/chat/task-suggestion-card";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/react-app/design-system/surface";
import { t } from "@/i18n";
import { caseTools, caseToolCardsId, caseToolOrigin, requestCaseTool, useManualDeadlineRequest, type CaseTool, type CaseToolContext } from "./case-tools";
import { caseToolNavigationCopy } from "./case-tool-copy";
import "./case-tool-cards.css";
import { surfaceMotionGroup } from "@/react-app/design-system/surface-motion";

export function CaseToolCards({ context, directory = false, hidden = [], children }: {
  context: CaseToolContext; directory?: boolean; hidden?: readonly CaseTool[]; children?: ReactNode;
}) {
  const copy = caseToolNavigationCopy();
  const allGroups: { id: "facts" | "drafting" | "deadlines"; ids: CaseTool[] }[] = [
    { id: "facts", ids: ["evidence", "chronology", "redaction"] },
    { id: "drafting", ids: ["draft", "cite"] }, { id: "deadlines", ids: ["sms"] },
  ];
  const groups = allGroups.map(group => ({ ...group, ids: group.ids.filter(tool => !hidden.includes(tool)) }))
    // The deadline calculator stays when a region has no court SMS: every matter has deadlines.
    .filter(group => group.ids.length || group.id === "deadlines");
  const id = caseToolCardsId(context, directory);
  const list = useRef<HTMLDivElement>(null);
  let entranceIndex = 0;
  const render = (tool: typeof caseTools[number]) => <TaskSuggestionCard key={tool.id} id={`${id}-${tool.id}`}
    entranceIndex={directory ? entranceIndex++ : undefined}
    title={tool.title} description={tool.description} kind={tool.kind}
    onClick={() => requestCaseTool(tool.id, context, caseToolOrigin(`${id}-${tool.id}`))} />;
  if (directory) return <div {...surfaceMotionGroup} className="@container min-w-0 space-y-8">
    {groups.map(group => <section key={group.id} className="space-y-3">
      <SectionHeading title={copy[group.id]} />
      <div className="case-tool-grid">{group.id === "drafting" && <TaskSuggestionCard entranceIndex={entranceIndex++} id={`${id}-review`} title={t("task_suggestions.grid_title")}
        description={t("task_suggestions.grid_desc")} kind="grid" onClick={() => requestCaseTool("review", context, caseToolOrigin(`${id}-review`))} />}
        {caseTools.filter(tool => group.ids.includes(tool.id)).map(render)}
        {group.id === "deadlines" && <TaskSuggestionCard entranceIndex={entranceIndex++} id={`${id}-deadline`} title={t("lexorder.deadline.manual_calculate")}
          description={t("lexorder.deadline.manual_card_desc")} kind="summary" onClick={() => {
            useManualDeadlineRequest.setState({ pending: true });
            requestCaseTool("sms", context, caseToolOrigin(`${id}-deadline`));
          }} />}</div>
    </section>)}
  </div>;
  return <section className="@container min-w-0 space-y-3" aria-label={t("task_suggestions.label")}>
    <div className="flex items-center justify-between gap-2">
      <p className="lw-task-suggestions-label">{t("task_suggestions.label")}</p>
      <div className="flex gap-1">
        {[-1, 1].map(direction => <Button key={direction} type="button" variant="ghost" size="icon-sm"
          aria-label={direction < 0 ? copy.previous : copy.next} aria-controls={id}
          onClick={() => list.current?.scrollBy({ left: direction * list.current.clientWidth, behavior: "smooth" })}>
          {direction < 0 ? <ChevronLeft /> : <ChevronRight />}
        </Button>)}
      </div>
    </div>
    <div ref={list} id={id} className="case-tool-carousel">{children}{caseTools.filter(tool => !hidden.includes(tool.id) && (!context.starters || context.starters.includes(tool.id))).map(render)}</div>
  </section>;
}

export function CaseToolMenu({ context, onSelect, hidden = [] }: { context: CaseToolContext; onSelect?: () => void; hidden?: readonly CaseTool[] }) {
  const id = useId();
  const choose = (tool: CaseTool) => {
    requestCaseTool(tool, context, caseToolOrigin(context.sessionId ? `case-tools-trigger-${context.sessionId}` : `${id}-${tool}`));
    onSelect?.();
  };
  return <div className="space-y-1 border-b border-border p-2">
    <p className="px-2 py-1 text-xs font-medium text-muted-foreground">{t("lexorder.case_tools.title")}</p>
    <div className="grid grid-cols-1 sm:grid-cols-2">{caseTools.filter(tool => !hidden.includes(tool.id)).map(tool => <Button key={tool.id} id={`${id}-${tool.id}`}
      type="button" variant="ghost" className="justify-start text-xs" onClick={() => choose(tool.id)}>{tool.title}</Button>)}</div>
  </div>;
}
