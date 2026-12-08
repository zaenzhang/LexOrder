import { t } from "@/i18n";

export type ProjectView = "home" | "billing" | "calendar" | "tasks" | "tools" | "reviews" | "files" | "sessions" | "dashboards" | "back-office";

export function isProjectView(value: unknown): value is ProjectView {
  return value === "billing" || value === "tools" || value === "back-office" || value === "dashboards" || value === "home" || value === "calendar" || value === "tasks" || value === "reviews" || value === "files" || value === "sessions";
}

export function projectViewLabel(view: ProjectView) {
  if (view === "billing") return t("lexorder.billing.title");
  if (view === "tools") return t("lexorder.case_tools.title");
  if (view === "back-office") return t("sidebar.backOffice");
  return t(view === "dashboards" ? "views.dashboards" : view === "home" ? "workspace.overview" : view === "calendar" ? "calendar.title" : view === "tasks" ? "projects.tasks" : view === "files" ? "projects.files" : view === "sessions" ? "projects.sessions" : "projects.tab_review");
}
