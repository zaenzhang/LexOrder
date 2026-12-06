import { useEffect, useRef, useState } from "react";
import { ClipboardList, Plus, X } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { MatterPartyRoleSchema, type MatterFacts, type MatterFactsPatch, type MatterParty } from "@legalwork/types/lexorder-matter";
import { getMatterFacts, putMatterFacts } from "../legal-context-client";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };
type FactField = keyof Omit<MatterFacts, "version" | "parties">;
type PartyRow = { key: number; party: MatterParty };

const factFields: FactField[] = ["caseNumber", "court", "cause", "instance", "judge", "lawyer"];

function partyName(party: MatterParty): string {
  return party.type === "person" ? party.name : party.organizationName;
}

function partyWithName(type: MatterParty["type"], role: MatterParty["role"], value: string): MatterParty {
  return type === "person" ? { type, role, name: value } : { type, role, organizationName: value };
}

function PartyFields({ party, update, remove }: {
  party: MatterParty;
  update: (party: MatterParty) => void;
  remove: () => void;
}) {
  const types = ["person", "organization"].map(value => ({ value, label: t("lexorder.party_type." + value) }));
  const roles = MatterPartyRoleSchema.options.map(value => ({ value, label: t("lexorder.party_role." + value) }));
  const nameLabel = t(party.type === "person" ? "lexorder.party_name" : "lexorder.organization_name");
  return <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)_auto] sm:items-end">
    <Select value={party.type} items={types} onValueChange={value => {
      if (value === "person" || value === "organization") update(partyWithName(value, party.role, partyName(party)));
    }}>
      <SelectTrigger aria-label={t("lexorder.party_type")} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {types.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <Label className="grid gap-2">{nameLabel}
      <Input required maxLength={500} value={partyName(party)}
        onChange={event => update(partyWithName(party.type, party.role, event.target.value))} />
    </Label>
    <Select value={party.role} items={roles} onValueChange={value => {
      const parsed = MatterPartyRoleSchema.safeParse(value);
      if (parsed.success) update({ ...party, role: parsed.data });
    }}>
      <SelectTrigger aria-label={t("lexorder.party_role")} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {roles.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <Button type="button" variant="ghost" size="icon-sm" className="justify-self-end"
      aria-label={t("lexorder.remove_party")} title={t("lexorder.remove_party")} onClick={remove}><X /></Button>
  </div>;
}

function MatterFactsEditor({ initial, client, workspaceId, close }: CaseProps & { initial: MatterFacts; close: () => void }) {
  const [values, setValues] = useState(initial);
  const [rows, setRows] = useState<PartyRow[]>(() => initial.parties.map((party, key) => ({ key, party })));
  const nextId = useRef(initial.parties.length);
  const submit = useMutation({
    mutationFn: async () => {
      const patch: MatterFactsPatch = {};
      for (const field of factFields) {
        if (values[field] !== initial[field]) patch[field] = values[field];
      }
      const parties = rows.map(row => row.party);
      if (JSON.stringify(parties) !== JSON.stringify(initial.parties)) patch.parties = parties;
      if (Object.keys(patch).length) await putMatterFacts(client, workspaceId, patch);
    },
    onSuccess: close,
    onError: error => toast.error(t("lexorder.facts_save_error"), { description: error.message }),
  });
  const addParty = () => {
    const key = nextId.current++;
    setRows(current => [...current, { key, party: { type: "person", name: "", role: "plaintiff" } }]);
  };
  return <form className="space-y-5" onSubmit={event => {
    event.preventDefault();
    if (!submit.isPending) submit.mutate();
  }}>
    <fieldset className="space-y-2" disabled={submit.isPending}>
      <legend className="text-sm font-medium">{t("lexorder.parties")}</legend>
      {rows.map(({ key, party }) => <PartyFields key={key} party={party}
        update={value => setRows(current => current.map(row => row.key === key ? { ...row, party: value } : row))}
        remove={() => setRows(current => current.filter(row => row.key !== key))} />)}
      <Button type="button" size="sm" variant="outline" onClick={addParty}><Plus />{t("lexorder.add_party")}</Button>
    </fieldset>
    <div className="grid gap-4 sm:grid-cols-2">
      {factFields.map(field => <Label className="grid gap-2" key={field}>{t("lexorder.facts." + field)}
        <Input value={values[field]} maxLength={500} disabled={submit.isPending}
          onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />
      </Label>)}
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={close}>{t("common.cancel")}</Button>
      <Button type="submit" disabled={submit.isPending}>{t("common.save")}</Button>
    </DialogFooter>
  </form>;
}

function MatterFactsForm({ client, workspaceId, close }: CaseProps & { close: () => void }) {
  const [facts, setFacts] = useState<MatterFacts | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void getMatterFacts(client, workspaceId, controller.signal).then(result => {
      if (!controller.signal.aborted) setFacts(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [client, workspaceId]);
  if (failed) return <p role="alert" className="text-sm text-destructive">{t("lexorder.facts_load_error")}</p>;
  if (!facts) return <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  return <MatterFactsEditor initial={facts} client={client} workspaceId={workspaceId} close={close} />;
}

export function MatterFactsButton({ client, workspaceId }: CaseProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0">
      <ClipboardList />{t("lexorder.facts")}
    </Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t("lexorder.facts")}</DialogTitle>
        <DialogDescription>{t("lexorder.facts_description")}</DialogDescription>
      </DialogHeader>
      {open && <MatterFactsForm key={client.baseUrl + "/" + workspaceId} client={client} workspaceId={workspaceId} close={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
