type SourceAnchor = { anchorId: string; text: string; sourceLocation?: { kind: string; page?: number } };

export function locateUsCodeSection<T extends Pick<SourceAnchor, "text">>(authority: string, locator: string, anchors: T[]) {
  const title = /^\s*(\d+)\s+U\s*\.\s*S\s*\.\s*C\s*\./iu.exec(authority)?.[1];
  const section = /^§\s*(\d+[a-z]*)$/iu.exec(locator)?.[1];
  if (!title || !section) return;
  const matches = anchors.flatMap(anchor => [...anchor.text.matchAll(
    new RegExp(String.raw`^§[ \t]+${section}\.[ \t]+\p{L}[^\r\n]*`, "gimu"),
  )].map(heading => ({ anchor, heading })));
  if (matches.length !== 1) return;
  const [{ anchor, heading }] = matches;
  const start = heading.index;
  const header = anchor.text.trimStart().split(/\r?\n/u, 1)[0];
  if (!new RegExp(String.raw`\bTITLE[ \t]+${title}\b`, "iu").test(header)) return;
  const body = anchor.text.slice(start + heading[0].length);
  const boundary = /^(?:§[ \t]+\d|\((?:R\.S\.|Pub\. L\.)|Editorial Notes\b|Statutory Notes\b)/imu.exec(body);
  if (!boundary) return;
  const provision = body.slice(0, boundary.index).trimEnd();
  const text = (heading[0] + provision).trimEnd();
  if (!provision.trim() || text.length > 6000 || !/\p{L}[^\r\n]*[.!?]$/u.test(provision)) return;
  return { anchor, start, end: start + text.length };
}
