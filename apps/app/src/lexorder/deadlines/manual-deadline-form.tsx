import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { MatterFactsButton } from "../matter/matter-facts-form";
import { isUnprocessable, MissingForumNotice } from "../missing-forum-notice";
import {
  calculateDeadlineCandidate, caseDeadlineQuery, deadlineServiceMethodSchema, getDeadlineRules,
  type DeadlineServiceMethod,
} from "./deadline-client";

export function ManualDeadlineForm({ client, workspaceId, active, id, onClose }: {
  client: LegalworkServerClient;
  workspaceId: string;
  active: boolean;
  id: string;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [ruleId, setRuleId] = useState("");
  const [triggerDate, setTriggerDate] = useState("");
  const [serviceMethod, setServiceMethod] = useState<DeadlineServiceMethod>("other");
  const [electronicConfirmed, setElectronicConfirmed] = useState(false);
  const [days, setDays] = useState("");
  const [ruleOpen, setRuleOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);
  useEffect(() => { if (!active) { setRuleOpen(false); setServiceOpen(false); } }, [active]);
  const rules = useQuery({
    queryKey: ["lexorder-deadline-rules", client.baseUrl, client.credentialScope],
    queryFn: ({ signal }) => getDeadlineRules(client, signal), enabled: active, retry: false,
  });
  const selectedRule = rules.data?.rules.find(rule => rule.id === ruleId);
  const designated = selectedRule?.parameters?.designatedAmount === true;
  const calculation = useMutation({
    mutationFn: () => calculateDeadlineCandidate(client, workspaceId, {
      ruleId, triggerDate, options: { serviceMethod,
        ...(serviceMethod === "electronic" ? { electronicServiceConfirmed: electronicConfirmed } : {}),
        ...(designated ? { amount: Number(days) } : {}),
      },
    }),
    onSuccess: result => {
      if (result.status !== "calculated") return;
      const query = caseDeadlineQuery(client, workspaceId);
      cache.setQueryData(query.queryKey, current => current && ({ ...current,
        candidates: [...current.candidates.filter(candidate => candidate.id !== result.candidate.id), result.candidate],
      }));
      void cache.invalidateQueries({ queryKey: query.queryKey });
      toast.success(t("lexorder.deadline.manual_success"));
      onClose();
    },
  });
  const choices = rules.data?.rules.map(rule => ({ value: rule.id, label: rule.name })) ?? [];
  const methods = deadlineServiceMethodSchema.options.map(value => ({ value, label: t("lexorder.deadline.service." + value) }));

  return <form id={id} className="space-y-3 border-b border-border/50 p-4" aria-busy={calculation.isPending} onSubmit={event => {
    event.preventDefault();
    if (selectedRule && triggerDate && !calculation.isPending) calculation.mutate();
  }}>
    <div className="grid gap-3 @min-[640px]/project-page:grid-cols-3">
      <div className="space-y-2">
        <Label htmlFor={id + "-rule"}>{t("lexorder.deadline.manual_event")}</Label>
        <Select items={choices} value={selectedRule ? ruleId : null} onValueChange={value => {
          if (value) { setRuleId(value); calculation.reset(); }
        }} disabled={calculation.isPending || rules.isPending} open={active && ruleOpen} onOpenChange={open => { if (active) setRuleOpen(open); }}>
          <SelectTrigger id={id + "-rule"} className="w-full"><SelectValue placeholder={t("lexorder.deadline.manual_choose_event")} /></SelectTrigger>
          <SelectContent finalFocus={active ? undefined : false}>{choices.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Label className="grid content-start gap-2">{t("lexorder.deadline.manual_date")}
        <Input type="date" required value={triggerDate} disabled={calculation.isPending} onChange={event => { setTriggerDate(event.target.value); calculation.reset(); }} />
        {serviceMethod === "electronic" && <span className="text-xs font-normal text-muted-foreground">{t("lexorder.deadline.manual_electronic_date")}</span>}
      </Label>
      <div className="space-y-2">
        <Label htmlFor={id + "-service"}>{t("lexorder.deadline.manual_service")}</Label>
        <Select items={methods} value={serviceMethod} onValueChange={value => {
          const method = deadlineServiceMethodSchema.safeParse(value);
          if (method.success) { setServiceMethod(method.data); calculation.reset(); }
        }} disabled={calculation.isPending} open={active && serviceOpen} onOpenChange={open => { if (active) setServiceOpen(open); }}>
          <SelectTrigger id={id + "-service"} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent finalFocus={active ? undefined : false}>{methods.map(method => <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>)}</SelectContent>
        </Select>
        {serviceMethod === "electronic" && <Label className="text-xs font-normal">
          <Checkbox checked={electronicConfirmed} disabled={calculation.isPending}
            onCheckedChange={checked => { setElectronicConfirmed(checked === true); calculation.reset(); }} />
          {t("lexorder.deadline.manual_electronic_consent")}
        </Label>}
      </div>
    </div>
    {designated && <Label className="grid max-w-48 gap-2">{t("lexorder.deadline.manual_days")}
      <Input type="number" required min={1} max={365} step={1} value={days} disabled={calculation.isPending} onChange={event => { setDays(event.target.value); calculation.reset(); }} />
    </Label>}
    {selectedRule?.trigger && <p className="text-xs text-muted-foreground">{selectedRule.trigger}</p>}
    {rules.isPending && <p role="status" className="text-xs text-muted-foreground">{t("common.loading")}</p>}
    {rules.isError && <p role="alert" className="text-sm text-destructive">{t("lexorder.deadline.manual_rules_failed")} <Button type="button" size="sm" variant="link" onClick={() => void rules.refetch()}>{t("common.refresh")}</Button></p>}
    {calculation.data && calculation.data.status !== "calculated" && <div role="status" className="space-y-2 text-sm text-muted-foreground">
      <p>{calculation.data.message}</p>
      {calculation.data.missingFacts.length > 0 && <ul className="list-disc ps-4">{calculation.data.missingFacts.map(fact => <li key={fact}>{fact}</li>)}</ul>}
      <MatterFactsButton client={client} workspaceId={workspaceId} active={active} />
    </div>}
    {calculation.isError && <div role="alert" className="space-y-2 text-sm text-destructive">
      <p>{t("lexorder.deadline.manual_failed")} · {calculation.error.message}</p>
      {isUnprocessable(calculation.error) && <MissingForumNotice client={client} workspaceId={workspaceId} onFilled={() => calculation.reset()} />}
      <MatterFactsButton client={client} workspaceId={workspaceId} active={active} />
    </div>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" size="sm" disabled={calculation.isPending || !selectedRule || !triggerDate}>{t(calculation.isPending ? "lexorder.deadline.manual_busy" : "lexorder.deadline.manual_calculate")}</Button>
      <Button type="button" size="sm" variant="ghost" disabled={calculation.isPending} onClick={onClose}>{t("common.cancel")}</Button>
    </div>
  </form>;
}
