import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { TaskIllustration, type TaskIllustrationKind } from "./task-illustration";
import { Button } from "@/components/ui/button";
import "./session-surfaces.css";

export function TaskSuggestionCard({ id, title, description, kind, art, onClick }: {
  id?: string; title: string; description: string; kind: TaskIllustrationKind; art?: ReactNode; onClick: () => void;
}) {
  return <Button id={id} variant="ghost" className="lw-task-card" data-task-kind={kind} onClick={onClick}>
    <span className="lw-task-card-art">
      {art ?? <TaskIllustration kind={kind} />}
      <span className="lw-task-card-action" aria-hidden="true"><ArrowUpRight className="lw-task-card-arrow" size={14} /></span>
    </span>
    <span className="lw-task-card-copy">
      <span className="lw-task-card-title">{title}</span>
      <span className="lw-task-card-description">{description}</span>
    </span>
  </Button>;
}
