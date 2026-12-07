import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LegalContext, LegalContextView } from "@legalwork/types/lexorder-legal-context";
import { normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";
import { LawsField } from "./matter/laws-field-ui3b";
import { changeJurisdiction } from "./jurisdiction-select";
import { getLegalContext } from "./legal-context-client";
import { putMultiJurisdictionContext } from "./multi-jurisdiction-client";

type ContextFields = Pick<LegalContext, "forum" | "governingLaw" | "comparative" | "asOf">;

function uniqueLaws(values: readonly string[]): string[] {
  return [...new Set(values.map(normalizeJurisdictionCode))];
}

function editableContext(context: LegalContext): ContextFields {
  return {
    forum: context.forum,
    governingLaw: uniqueLaws(context.governingLaw),
    comparative: uniqueLaws(context.comparative),
    asOf: context.asOf,
  };
}

function withEnteredLaw(selected: readonly string[], entered: string): string[] {
  return entered.trim() ? uniqueLaws([...selected, entered]) : [...selected];
}

export function MultiJurisdictionEditor({ initial, client, workspaceId, onSaved, onCancel }: {
  initial: LegalContext;
  client: LegalworkServerClient;
  workspaceId: string;
  onSaved: (view: LegalContextView) => void;
  onCancel: () => void;
}) {
  // A background query refresh must not replace either the draft or its CAS snapshot.
  const [baseline, setBaseline] = useState(initial);
  const [values, setValues] = useState(() => editableContext(initial));
  const [governingDraft, setGoverningDraft] = useState("");
  const [comparativeDraft, setComparativeDraft] = useState("");
  const id = useId();
  const reload = useMutation({
    mutationFn: () => getLegalContext(client, workspaceId),
    onSuccess: view => {
      setBaseline(view.context);
      setValues(editableContext(view.context));
      setGoverningDraft("");
      setComparativeDraft("");
      save.reset();
    },
  });
  const save = useMutation({
    mutationFn: () => putMultiJurisdictionContext(client, workspaceId, {
      ...values,
      governingLaw: withEnteredLaw(values.governingLaw, governingDraft),
      comparative: withEnteredLaw(values.comparative, comparativeDraft),
      expectedContext: baseline,
    }),
    onSuccess: onSaved,
  });
  const disabled = save.isPending || reload.isPending;
  const conflict = save.error instanceof LegalworkServerError && save.error.status === 409;
  const forumOptions = [
    { value: "cn-mainland", label: "中国内地" },
    { value: "cn-hk", label: "中国香港（占位）" },
    { value: "unset", label: "未设置" },
  ];
  const hongKong = values.forum === "cn-hk" || [...values.governingLaw, ...values.comparative].includes("cn-hk");

  return <form className="space-y-5" aria-busy={disabled} onSubmit={event => {
    event.preventDefault();
    if (!disabled) save.mutate();
  }}>
    <div className="space-y-2">
      <Label htmlFor={id + "-forum"}>法院地</Label>
      <Select value={values.forum ?? "unset"} items={forumOptions} disabled={disabled}
        onValueChange={value => changeJurisdiction(value, forum => setValues(current => ({ ...current, forum })))}>
        <SelectTrigger id={id + "-forum"} aria-label="法院地" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {forumOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="text-xs leading-relaxed text-muted-foreground">法院地与准据法分别保存。变更法院地不会替你更换准据法。</p>
    </div>
    <LawsField title="准据法" description="记录本案适用的法律，可以同时选择多个。留空表示尚未确定。"
      selected={values.governingLaw} onChange={governingLaw => setValues(current => ({ ...current, governingLaw }))}
      entered={governingDraft} onEnter={setGoverningDraft} disabled={disabled} />
    <LawsField title="比较法" description="仅供研究比较的法域，不会自动变成本案准据法。"
      selected={values.comparative} onChange={comparative => setValues(current => ({ ...current, comparative }))}
      entered={comparativeDraft} onEnter={setComparativeDraft} disabled={disabled} />
    <div className="space-y-2">
      <Label htmlFor={id + "-date"}>资料核对日期（可选）</Label>
      <Input id={id + "-date"} type="date" value={values.asOf ?? ""} disabled={disabled}
        onChange={event => setValues(current => ({ ...current, asOf: event.target.value || null }))} />
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">
      选择法域用于整理研究范围，并不表示已有相应法规库或自动得出了法律适用结论。输入其他法域后直接保存，也会一并加入。
    </p>
    {hongKong && <p className="text-xs leading-relaxed text-muted-foreground">香港目前仅记录法域，尚未接入香港规则。</p>}
    {save.isError && <div role="alert" className="space-y-2 text-sm text-destructive">
      <p>{conflict ? "案件法域已被其他操作更新。你的编辑仍保留，请重新加载最新内容后再修改。" : "保存法域失败，当前编辑已保留。请检查输入后重试。"}</p>
      {!conflict && <p className="text-xs">每类法域最多 32 项，名称最多 120 个字符；资料核对日期需为有效日期。</p>}
      {conflict && <Button type="button" variant="outline" disabled={disabled} onClick={() => reload.mutate()}>
        重新加载（替换当前编辑）
      </Button>}
    </div>}
    {reload.isError && <p role="alert" className="text-sm text-destructive">读取最新法域失败，当前编辑已保留，请重试。</p>}
    <DialogFooter>
      <Button type="button" variant="outline" disabled={disabled} onClick={onCancel}>取消</Button>
      <Button type="submit" disabled={disabled}>{save.isPending ? "正在保存…" : "保存法域"}</Button>
    </DialogFooter>
  </form>;
}
