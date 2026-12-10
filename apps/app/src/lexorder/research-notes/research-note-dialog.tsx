import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { JURISDICTION_OPTIONS } from "@legalwork/types/lexorder-multi-jurisdiction";
import { researchNoteKinds, type ResearchNoteKind } from "@legalwork/types/lexorder-research-notes";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { useJurisdictionProfile } from "../jurisdiction-profile-client";
import { useJurisdictionOrder } from "../use-jurisdiction-order";
import { useResearchNotesSeed } from "./research-notes-client";
import { researchAreas, researchJurisdictionChoice, researchKindBody, researchKindLabel, researchNoteDocument, todayIso } from "./research-notes-model";

/** `lawAsOf` is the date of the law the finding rests on, e.g. a judgment's date or a cite check's version date. */
/** `jurisdiction: null` means the source cannot tell whose law it is, so the user picks one with no default. */
export type ResearchNoteDraft = { title: string; kind: ResearchNoteKind; body: string; jurisdiction?: string | null; lawAsOf?: string };

/**
 * The one form every way of making a note goes through: the title, what kind of note it is, whose law it is about,
 * the area and the day the law was checked. Without a jurisdiction in the draft it starts from the matter's forum,
 * or the practice region outside a matter; with neither set the user picks one. The law date starts from the draft,
 * then the matter's legal date, then today.
 */
export function ResearchNoteDialog({ client, wikiId, workspaceId, heading, draft, onClose, onSaved }: {
  client: LegalworkServerClient; wikiId: string; workspaceId?: string | null; heading: string; draft: ResearchNoteDraft;
  onClose: () => void; onSaved: (note: { path: string; title: string }) => void;
}) {
  const locale = useLocale(), id = useId(), cache = useQueryClient();
  const suggested = useJurisdictionProfile(draft.jurisdiction === undefined ? client : null, { workspaceId });
  const matter = useJurisdictionOrder(draft.lawAsOf ? null : client, workspaceId);
  const [title, setTitle] = useState(draft.title);
  const [kind, setKind] = useState(draft.kind);
  const [chosen, setChosen] = useState(draft.jurisdiction ?? null);
  const [area, setArea] = useState("");
  const [typedLawAsOf, setLawAsOf] = useState<string | null>(null);
  // The product's fallback region is no choice of the user's: they pick the jurisdiction themselves.
  const jurisdiction = chosen ?? (suggested.data?.source === "product" ? null : suggested.data?.jurisdiction) ?? null;
  const lawAsOf = typedLawAsOf ?? draft.lawAsOf ?? matter.context?.asOf ?? todayIso();
  // An untouched outline follows the kind; text from an answer, a case or a template stays as it is.
  const body = draft.body === researchKindBody(draft.kind) ? researchKindBody(kind) : draft.body;
  const seed = useResearchNotesSeed(client, jurisdiction);
  const areas = researchAreas(seed.data);
  const kindOptions = researchNoteKinds.map(value => ({ value, label: researchKindLabel(value) }));
  const jurisdictionOptions = [...new Set([...JURISDICTION_OPTIONS.map(option => option.value), ...(jurisdiction ? [jurisdiction] : [])])]
    .map(value => ({ value, label: researchJurisdictionChoice(value, locale) }));
  const areaOptions = [{ value: "", label: t("research_notes.no_area") }, ...areas.map(item => ({ value: item.id, label: item.label }))];
  const save = useMutation({
    mutationFn: async () => {
      if (!jurisdiction) throw new Error(t("research_notes.save_failed"));
      for (let attempt = 0; ; attempt++) {
        const note = researchNoteDocument({ title, kind, jurisdiction, area: areas.find(item => item.id === area) ?? null, lawAsOf, body, locale, attempt });
        try {
          await client.writeWikiPage(wikiId, { ...note, baseRevision: "" });
          return { path: note.path, title: title.trim() };
        } catch (error) {
          // A note of this title is already there: keep both.
          if (!(error instanceof LegalworkServerError && error.status === 409) || attempt >= 8) throw error;
        }
      }
    },
    onSuccess: note => {
      void cache.invalidateQueries({ queryKey: ["wiki-snapshot", client.baseUrl, wikiId] });
      onSaved(note);
    },
  });
  const field = "grid gap-1.5";
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>{heading}</DialogTitle></DialogHeader>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); if (title.trim() && jurisdiction && lawAsOf) save.mutate(); }}>
        <div className={field}>
          <Label htmlFor={`${id}-title`}>{t("research_notes.field_title")}</Label>
          <Input id={`${id}-title`} autoFocus required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={field}>
            <Label htmlFor={`${id}-jurisdiction`}>{t("research_notes.jurisdiction")}</Label>
            <Select value={jurisdiction} items={jurisdictionOptions} onValueChange={value => { if (value) { setChosen(value); setArea(""); } }}>
              <SelectTrigger id={`${id}-jurisdiction`} className="w-full"><SelectValue placeholder={t("research_notes.choose_jurisdiction")} /></SelectTrigger>
              <SelectContent>{jurisdictionOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className={field}>
            <Label htmlFor={`${id}-area`}>{t("research_notes.field_area")}</Label>
            <Select value={area} items={areaOptions} onValueChange={value => setArea(value ?? "")}>
              <SelectTrigger id={`${id}-area`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{areaOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className={field}>
            <Label htmlFor={`${id}-kind`}>{t("research_notes.field_kind")}</Label>
            <Select value={kind} items={kindOptions} onValueChange={value => { if (value) setKind(value); }}>
              <SelectTrigger id={`${id}-kind`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{kindOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className={field}>
            <Label htmlFor={`${id}-law`}>{t("research_notes.field_law_as_of")}</Label>
            <Input id={`${id}-law`} type="date" required value={lawAsOf} onChange={event => setLawAsOf(event.target.value)} aria-describedby={`${id}-law-hint`} />
          </div>
        </div>
        <p id={`${id}-law-hint`} className="text-xs text-muted-foreground">{t("research_notes.field_law_as_of_hint")}</p>
        {save.isError && <p role="alert" className="text-sm text-destructive">{t("research_notes.save_failed")}{save.error instanceof LegalworkServerError ? ` ${save.error.message}` : ""}</p>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={!title.trim() || !jurisdiction || save.isPending}>{t("research_notes.save")}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
