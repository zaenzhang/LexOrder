const storageKey = "lexorder.member-client-id";
let cached: string | undefined;

/**
 * A per-installation ID sent to remote servers as X-LegalWork-Client-Id, so each member keeps
 * their own practice region. It is self-declared and not a security boundary.
 */
export function memberClientId(): string {
  if (cached) return cached;
  try {
    cached = localStorage.getItem(storageKey) ?? undefined;
    if (!cached) { cached = crypto.randomUUID(); localStorage.setItem(storageKey, cached); }
  } catch {
    cached ??= crypto.randomUUID();
  }
  return cached;
}
