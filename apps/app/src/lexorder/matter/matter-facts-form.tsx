import { useEffect, useId, useRef, useState } from "react";
import { ClipboardList, Plus, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { MatterProcedureFields } from "../arbitration/procedure-fields";
import { courtForCaseNumber, courtSuggestions, type CourtOption } from "./court-lookup";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };
const factsKey = ({ client, workspaceId }: CaseProps) => ["lexorder", "matter-facts", client.baseUrl, workspaceId];
type FactField = Exclude<keyof MatterFacts, "version" | "parties" | "ledgerImport">;
type PartyRow = { key: number; party: MatterParty };

const factFields: FactField[] = ["caseNumber", "court", "cause", "instance", "judge", "lawyer", "receivedDate", "stage", "assignee", "internalNumber", "archiveNumber"];

type CauseOption = { id: string; name: string; children: CauseOption[] };
type DraftingLookups = {
  courts: { courts: CourtOption[] };
  causes: { causes: CauseOption[] };
  regions: { regions: { code: string; name: string }[] };
};
function causeOptions(nodes: readonly CauseOption[], parent = ""): { id: string; name: string; label: string }[] {
  return nodes.flatMap(node => {
    const label = parent ? parent + " / " + node.name : node.name;
    return [
      { id: node.id, name: node.name, label },
      ...causeOptions(node.children, label),
    ];
  });
}


function partyName(party: MatterParty): string {
  return party.type === "person" ? party.name : party.organizationName;
}

function partyWithName(type: MatterParty["type"], role: MatterParty["role"], value: string): MatterParty {
  return type === "person" ? { type, role, name: value } : { type, role, organizationName: value };
}

function PartyFields({ party, update, remove, active }: {
  party: MatterParty;
  update: (party: MatterParty) => void;
  remove: () => void;
  active: boolean;
}) {
  const [typeOpen, setTypeOpen] = useState(false), [roleOpen, setRoleOpen] = useState(false);
  useEffect(() => { if (!active) { setTypeOpen(false); setRoleOpen(false); } }, [active]);
  const types = ["person", "organization"].map(value => ({ value, label: t("lexorder.party_type." + value) }));
  const roles = MatterPartyRoleSchema.options.map(value => ({ value, label: t("lexorder.party_role." + value) }));
  const nameLabel = t(party.type === "person" ? "lexorder.party_name" : "lexorder.organization_name");
  return <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)_auto] sm:items-end">
    <Select value={party.type} items={types} open={active && typeOpen} onOpenChange={open => { if (active) setTypeOpen(open); }} onValueChange={value => {
      if (value === "person" || value === "organization") update(partyWithName(value, party.role, partyName(party)));
    }}>
      <SelectTrigger aria-label={t("lexorder.party_type")} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {types.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <Label className="grid gap-2">{nameLabel}
      <Input required maxLength={500} value={partyName(party)}
        onChange={event => update(partyWithName(party.type, party.role, event.target.value))} />
    </Label>
    <Select value={party.role} items={roles} open={active && roleOpen} onOpenChange={open => { if (active) setRoleOpen(open); }} onValueChange={value => {
      const parsed = MatterPartyRoleSchema.safeParse(value);
      if (parsed.success) update({ ...party, role: parsed.data });
    }}>
      <SelectTrigger aria-label={t("lexorder.party_role")} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {roles.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <Button type="button" variant="ghost" size="icon-sm" className="justify-self-end"
      aria-label={t("lexorder.remove_party")} title={t("lexorder.remove_party")} onClick={remove}><X /></Button>
  </div>;
}

function MatterFactsEditor({ initial, client, workspaceId, close, active }: CaseProps & { initial: MatterFacts; close: () => void; active: boolean }) {
  const [values, setValues] = useState(initial);
  const lookupId = useId();
  const [region, setRegion] = useState("");
  const [regionOpen, setRegionOpen] = useState(false);
  useEffect(() => { if (!active) setRegionOpen(false); }, [active]);
  const [lookups, setLookups] = useState<DraftingLookups | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLookups(null);
    const path = "/workspaces/" + encodeURIComponent(workspaceId) + "/drafting-lookups";
    void client.lexorder<DraftingLookups>(path, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setLookups(value);
    }).catch(() => {});
    return () => controller.abort();
  }, [client, workspaceId]);
  const allCourts = lookups?.courts.courts ?? [];
  const courts = courtSuggestions(allCourts, values.court, region);
  const provinceOf = (court: CourtOption) => court.regionCode ? court.regionCode.slice(0, 2) + "0000" : "";
  const provinceName = (court: CourtOption) => lookups?.regions.regions.find(item => item.code === provinceOf(court))?.name;
  const chooseCourt = (court: CourtOption) => {
    setValues(current => ({ ...current, court: court.name }));
    if (provinceName(court)) setRegion(provinceOf(court));
  };
  const caseCourt = courtForCaseNumber(values.caseNumber, allCourts);
  const knownCourt = allCourts.find(court => court.name === values.court.trim());
  // Once the court directory has loaded: an empty court takes the one the case number names, and the region follows the court.
  useEffect(() => {
    const court = knownCourt ?? (values.court.trim() ? undefined : caseCourt);
    if (court && !region) chooseCourt(court);
  }, [lookups]);
  const knownLevel = knownCourt?.level && ["supreme", "high", "intermediate", "basic", "specialized"].includes(knownCourt.level)
    ? t("lexorder.facts.court_level." + knownCourt.level) : "";
  const causes = causeOptions(lookups?.causes.causes ?? []);

  const [rows, setRows] = useState<PartyRow[]>(() => initial.parties.map((party, key) => ({ key, party })));
  const nextId = useRef(initial.parties.length);
  const queryClient = useQueryClient();
  const submit = useMutation({
    mutationFn: async () => {
      const patch: MatterFactsPatch = {};
      for (const field of factFields) {
        if (values[field] !== initial[field]) patch[field] = values[field];
      }
      if ((values.procedureType ?? "") !== (initial.procedureType ?? "")) {
        patch.procedureType = values.procedureType ?? "";
      }
      const parties = rows.map(row => row.party);
      if (JSON.stringify(parties) !== JSON.stringify(initial.parties)) patch.parties = parties;
      if (Object.keys(patch).length) await putMatterFacts(client, workspaceId, patch);
    },
    onSuccess: () => { toast.success(t("lexorder.facts_saved")); void queryClient.invalidateQueries({ queryKey: factsKey({ client, workspaceId }) }); close(); },
    onError: error => toast.error(t("lexorder.facts_save_error"), { description: error.message }),
  });
  const addParty = () => {
    const key = nextId.current++;
    setRows(current => [...current, { key, party: { type: "person", name: "", role: current.some(row => row.party.role === "plaintiff") ? "defendant" : "plaintiff" } }]);
  };
  return <form className="space-y-5" onSubmit={event => {
    event.preventDefault();
    if (!submit.isPending) submit.mutate();
  }}>
    <fieldset className="space-y-2" disabled={submit.isPending}>
      <legend className="text-sm font-medium">{t("lexorder.parties")}</legend>
      {rows.map(({ key, party }) => <PartyFields key={key} party={party} active={active}
        update={value => setRows(current => current.map(row => row.key === key ? { ...row, party: value } : row))}
        remove={() => setRows(current => current.filter(row => row.key !== key))} />)}
      <Button type="button" size="sm" variant="outline" onClick={addParty}><Plus />{t("lexorder.add_party")}</Button>
    </fieldset>
    <MatterProcedureFields
      value={values.procedureType}
      disabled={submit.isPending}
      active={active}
      onChange={procedureType => setValues(current => ({ ...current, procedureType }))}
    />
    <div className="grid gap-4 sm:grid-cols-2">
      {lookups && lookups.regions.regions.length > 0 && <Label className="grid gap-2 sm:col-span-2">{t("lexorder.facts.court_region")}
        <Select value={region || "all"} disabled={submit.isPending} open={active && regionOpen} onOpenChange={open => { if (active) setRegionOpen(open); }} onValueChange={value => setRegion(value && value !== "all" ? value : "")}
          items={[{ value: "all", label: t("lexorder.facts.all_regions") }, ...lookups.regions.regions.map(item => ({ value: item.code, label: item.name }))]}>
          <SelectTrigger aria-label={t("lexorder.facts.court_region")} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent finalFocus={active ? undefined : false}>
            <SelectItem value="all">{t("lexorder.facts.all_regions")}</SelectItem>
            {lookups.regions.regions.map(item => <SelectItem key={item.code} value={item.code}>{item.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </Label>}
      {factFields.map(field => <Label className="grid gap-2" key={field}>{t("lexorder.facts." + field
        + ((field === "caseNumber" || field === "court") && values.procedureType?.endsWith("-arbitration") ? "_arbitration" : ""))}
        <Input type={field === "receivedDate" ? "date" : "text"} value={values[field] ?? ""} maxLength={500} disabled={submit.isPending}
          list={lookups && (field === "court" || field === "cause") ? lookupId + "-" + field : undefined}
          onChange={event => {
            const value = event.target.value;
            const matched = field === "caseNumber" ? courtForCaseNumber(value, allCourts) : undefined;
            const picked = field === "court" ? allCourts.find(court => court.name === value) : undefined;
            if (picked && provinceName(picked)) setRegion(provinceOf(picked));
            if (matched && !values.court.trim() && provinceName(matched)) setRegion(provinceOf(matched));
            setValues(current => ({ ...current, [field]: value, ...(matched && !current.court.trim() ? { court: matched.name } : {}) }));
          }} />
        {field === "court" && caseCourt && knownCourt?.id !== caseCourt.id && values.court.trim() !== "" && <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {t("lexorder.facts.court_hint", { court: caseCourt.name })}
          <Button type="button" size="xs" variant="outline" onClick={() => chooseCourt(caseCourt)}>{t("lexorder.facts.court_hint_use")}</Button>
        </span>}
        {field === "court" && knownCourt && <span className="text-xs text-muted-foreground">
          {[knownLevel, provinceName(knownCourt)].filter(Boolean).join(" · ")}
          {knownCourt.status === "unverified-2015" && (knownLevel || provinceName(knownCourt) ? "；" : "") + t("lexorder.facts.court_unverified")}
        </span>}
      </Label>)}
      <datalist id={lookupId + "-court"}>
        {courts.map(item => <option key={item.id} value={item.name} />)}
      </datalist>
      <datalist id={lookupId + "-cause"}>
        {causes.map(item => <option key={item.id} value={item.name} label={item.label} />)}
      </datalist>
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={close}>{t("common.cancel")}</Button>
      <Button type="submit" disabled={submit.isPending}>{t("common.save")}</Button>
    </DialogFooter>
  </form>;
}

function MatterFactsForm({ client, workspaceId, close, active }: CaseProps & { close: () => void; active: boolean }) {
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
  return <MatterFactsEditor initial={facts} client={client} workspaceId={workspaceId} close={close} active={active} />;
}

export function MatterFactsButton({ client, workspaceId, active = true }: CaseProps & { active?: boolean }) {
  const [open, setOpen] = useState(false);
  // Once something is typed, Escape or a click outside no longer throws the form away.
  const typed = useRef(false);
  return <Dialog open={active && open} onOpenChange={(value, details) => {
    if (!active || !value && typed.current && (details.reason === "escape-key" || details.reason === "outside-press")) return;
    typed.current = false;
    setOpen(value);
  }}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0">
      <ClipboardList />{t("lexorder.facts")}
    </Button>} />
    <DialogContent onInputCapture={() => { typed.current = true; }} keepMounted={open} finalFocus={active ? undefined : false} className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t("lexorder.facts")}</DialogTitle>
        <DialogDescription>{t("lexorder.facts_description")}</DialogDescription>
      </DialogHeader>
      {open && <MatterFactsForm key={client.baseUrl + "/" + workspaceId} client={client} workspaceId={workspaceId} close={() => { typed.current = false; setOpen(false); }} active={active} />}
    </DialogContent>
  </Dialog>;
}

/** The case number, cause and court on the project home, beside the dialog that edits them. */
export function MatterFactsLine({ client, workspaceId, active }: CaseProps & { active?: boolean }) {
  const facts = useQuery({ queryKey: factsKey({ client, workspaceId }), queryFn: ({ signal }) => getMatterFacts(client, workspaceId, signal) });
  const line = facts.data ? [facts.data.caseNumber, facts.data.cause, facts.data.court].filter(Boolean).join(" · ") : "";
  return <div className="flex min-w-0 items-center gap-2">
    <MatterFactsButton client={client} workspaceId={workspaceId} active={active} />
    {line && <span className="min-w-0 truncate text-sm text-muted-foreground">{line}</span>}
  </div>;
}
