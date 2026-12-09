function words(text: string) {
  const result: { start: number; end: number; word: string }[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)) {
    const end = match.index + match[0].length, word = match[0].toLowerCase().replaceAll("’", "'");
    const prior = result.at(-1);
    if (prior && /^[-\u00ad][ \t]*\r?\n\s*$/u.test(text.slice(prior.end, match.index))) {
      prior.word += word; prior.end = end;
    } else result.push({ start: match.index, end, word });
  }
  return result;
}

function *wordRuns(quote: ReturnType<typeof words>, law: ReturnType<typeof words>) {
  if (quote.length < 3) return;
  for (let at = 0; at + quote.length <= law.length; at += 1) {
    if (law[at].word !== quote[0].word || law[at + quote.length - 1].word !== quote[quote.length - 1].word) continue;
    const differences = quote.flatMap(({ word }, offset) => law[at + offset].word !== word ? [offset] : []);
    if (differences.length > 1) continue;
    yield { at, offset: differences[0] as number | undefined };
  }
}

/** Restrict a corroborated printed page to the single passage matching the quotation, allowing one changed word. */
export function quoteWindowOnPage(quotedText: string, source: string) {
  const quote = words(quotedText), law = words(source);
  const [match, competing] = wordRuns(quote, law);
  if (!match || competing) return null;
  const start = law[match.at].start, end = law[match.at + quote.length - 1].end;
  return { start, end: end + (/^[.!?]/u.test(source.slice(end)) ? 1 : 0) };
}

/** A unique excerpt identifies a passage even if the PDF text layer omits the printed folio. */
export function uniqueQuoteWindow<T extends { text: string }>(quotedText: string, anchors: T[]) {
  const quote = words(quotedText);
  let hit: { anchor: T; start: number; end: number } | undefined;
  for (const anchor of anchors) {
    const law = words(anchor.text);
    for (const match of wordRuns(quote, law)) {
      if (match.offset !== undefined && quote.length < 8) continue;
      if (hit) return;
      const end = law[match.at + quote.length - 1].end;
      hit = { anchor, start: law[match.at].start, end: end + (/^[.!?]/u.test(anchor.text.slice(end)) ? 1 : 0) };
    }
  }
  return hit;
}

/** Offsets are UTF-16 selections relative to the original fixed fragments. */
export function singleWordSubstitution(quotedText: string, manuscript: string, source: string) {
  const quote = words(quotedText), law = words(source), brief = words(manuscript);
  const [match, competing] = wordRuns(quote, law);
  if (!match || competing || match.offset === undefined) return null;
  const starts = brief.flatMap((_, at) => quote.every(({ word }, offset) => brief[at + offset]?.word === word) ? [at] : []);
  if (starts.length !== 1) return null;
  const { start, end } = brief[starts[0] + match.offset];
  const { start: sourceStart, end: sourceEnd } = law[match.at + match.offset];
  return { brief: { start, end }, source: { start: sourceStart, end: sourceEnd } };
}
