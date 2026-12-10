import type { Client } from "../types";
import { readMessages } from "./opencode-read";

const TIMEOUT_MS = 60_000;

const errorText = (error: unknown): string => {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    if ("data" in error) {
      const nested = errorText(error.data);
      if (nested) return nested;
    }
    if ("message" in error && typeof error.message === "string") return error.message;
  }
  return "";
};

/**
 * Sends one short message through the provider and reports whether a reply came back.
 * The key lives in the engine, so a real request is the only check that proves it works.
 */
export async function testProviderConnection(
  client: Client,
  model: { providerID: string; modelID: string },
  directory: string | undefined,
  // The engine refuses a direct delete; the caller removes the chat through the LegalWork server.
  removeSession: (sessionID: string) => Promise<unknown>,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const session = await client.session.create({ title: "Connection test", location: directory ? { directory } : undefined });
  const sessionID = session.id;
  try {
    await client.session.switchModel({ sessionID, model: { id: model.modelID, providerID: model.providerID } });
    await client.session.prompt({ sessionID, text: "Reply with the single word: ok", resume: true });
    const finished = await Promise.race([
      client.session.wait({ sessionID }).then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), TIMEOUT_MS)),
    ]);
    if (!finished) {
      await client.session.interrupt({ sessionID });
      return { ok: false, reason: "timeout" };
    }
    const reply = (await readMessages(client, sessionID)).findLast((message) => message.info.role === "assistant");
    if (!reply) return { ok: false, reason: "" };
    if (reply.info.error) return { ok: false, reason: errorText(reply.info.error) };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: errorText(error) };
  } finally {
    await removeSession(sessionID).catch(() => undefined);
  }
}
