import { modelSourceProblem } from "@legalwork/types/lexorder-model-source";
import { t } from "@/i18n";

export function modelSourceError(message: string | null | undefined): string | undefined {
  if (!message) return undefined;
  const problem = modelSourceProblem(message);
  if (problem?.kind === "checksum") return t("lexorder.model_source_checksum");
  if (problem?.kind === "missing") return t("lexorder.model_source_missing_file", { name: problem.name });
  return message;
}
