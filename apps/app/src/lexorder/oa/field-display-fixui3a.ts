import { MatterProcedureTypeSchema, type MatterProcedureType } from "@legalwork/types/lexorder-matter";
import type { OaFieldValue, OaMatterField } from "../../../../../packages/types/src/lexorder-oa";

// Match the existing procedure picker; the stored and compared values remain unchanged.
const procedureLabels: Record<MatterProcedureType, string> = {
  "civil-litigation": "民事诉讼",
  "commercial-arbitration": "商事仲裁",
  "labor-arbitration": "劳动仲裁",
  "administrative-litigation": "行政诉讼",
  enforcement: "执行",
};

export function oaFieldValueText(field: OaMatterField, value: OaFieldValue | undefined): string {
  if (value === undefined || value === null || value === "") return "未填写";
  if (typeof value === "string") {
    if (field !== "procedureType") return value;
    const procedure = MatterProcedureTypeSchema.safeParse(value);
    return procedure.success ? procedureLabels[procedure.data] : `其他程序（${value}）`;
  }
  if (!value.length) return "未填写";
  const roles = {
    plaintiff: "原告", defendant: "被告", "third-party": "第三人", appellant: "上诉人",
    appellee: "被上诉人", applicant: "申请人", respondent: "被申请人",
  };
  return value.map(party => roles[party.role] + "：" + (party.type === "person" ? party.name : party.organizationName)).join("\n");
}
