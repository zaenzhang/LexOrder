import type { ContentApplicability } from "@legalwork/types/content-applicability";
import { CONTENT_JURISDICTION_OPTIONS } from "@legalwork/types/content-applicability";
import { contentJurisdictionLabel } from "@/lexorder/library-applicability";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ReviewSelect } from "./review-ui";
import { reviewScopeText } from "./review-applicability";

export function ReviewApplicabilityFields({ id, value, statement, onChange, onStatementChange, disabled }: {
  id: string; value: ContentApplicability; statement: string; onChange: (value: ContentApplicability) => void;
  onStatementChange: (value: string) => void; disabled: boolean;
}) {
  return <div className="space-y-3">
    <Field className="gap-1.5"><FieldLabel>{reviewScopeText("mode")}</FieldLabel><ReviewSelect value={value.kind} disabled={disabled}
      label={reviewScopeText("mode")} options={["unspecified", "general", "jurisdictions"].map(kind => ({ value: kind, label: reviewScopeText(kind === "general" ? "general" : kind === "jurisdictions" ? "jurisdictions" : "unspecified") }))}
      onChange={kind => onChange(kind === "general" ? { kind: "general", codes: [] } : kind === "jurisdictions" ? { kind: "jurisdictions", codes: [] } : { kind: "unspecified", codes: [] })} /></Field>
    {value.kind === "jurisdictions" && <fieldset className="rounded-lg border p-3"><legend className="px-1 text-xs text-muted-foreground">{reviewScopeText("regions")}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{CONTENT_JURISDICTION_OPTIONS.map(option => <label key={option.value} className="flex items-center gap-2 text-sm"><Checkbox disabled={disabled} checked={value.codes.includes(option.value)}
        onCheckedChange={checked => onChange({ kind: "jurisdictions", codes: checked ? [...value.codes, option.value] : value.codes.filter(code => code !== option.value) })} />{contentJurisdictionLabel(option.value)}</label>)}</div>
    </fieldset>}
    <Field className="gap-1.5"><FieldLabel htmlFor={`${id}-scope-statement`}>{reviewScopeText("statement")}</FieldLabel><Textarea id={`${id}-scope-statement`} value={statement} maxLength={2000} rows={2} disabled={disabled} onChange={event => onStatementChange(event.target.value)} /></Field>
    <p className="text-xs text-muted-foreground">{reviewScopeText("boundary")}</p>
  </div>;
}
