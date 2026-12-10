export type CourtOption = {
  id: string;
  name: string;
  courtCode?: string;
  regionCode: string | null;
  level?: string;
  status?: string;
};

// The code follows the bracketed year, e.g. (2026)浙0110民初… or （2026）京0105民初…; high courts have a one-character code.
const codeAfterYear = /^[(（〔[]\d{4}[)）〕\]]\s*(最高法|\p{Script=Han}(?:\d{4}|\d{2})?)/u;

/** The court whose code the case number carries, if the directory lists it. */
export function courtForCaseNumber(caseNumber: string, courts: readonly CourtOption[]): CourtOption | undefined {
  const code = codeAfterYear.exec(caseNumber.trim())?.[1];
  return code ? courts.find(court => court.courtCode === code) : undefined;
}

/** Suggestions for the court field: names containing the typed text, within the chosen province, capped. */
export function courtSuggestions(courts: readonly CourtOption[], text: string, region: string, limit = 50): CourtOption[] {
  const typed = text.trim();
  const found: CourtOption[] = [];
  for (const court of courts) {
    if (found.length >= limit) break;
    const inRegion = !region || court.regionCode === null || court.regionCode.startsWith(region.slice(0, 2));
    if (inRegion && court.name.includes(typed)) found.push(court);
  }
  return found;
}
