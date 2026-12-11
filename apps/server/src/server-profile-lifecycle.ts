import { runtimeDbPath } from "./runtime-db.js";
import { closeRuntimeProfileStorage } from "./runtime-storage-lifecycle.js";
import type { ServerConfig } from "./types.js";

type Member = { config: ServerConfig; active: boolean; port?: number };
type Completion = { promise: Promise<void>; resolve: () => void; reject: (error: unknown) => void };
type Profile = { members: Set<Member>; closing?: Completion; configClosings: Map<ServerConfig, Promise<void>> };
const profiles = new Map<string, Profile>();
function completion(): Completion {
  let resolve = () => {}, reject = (_error: unknown) => {};
  const promise = new Promise<void>((done, failed) => { resolve = done; reject = failed; });
  void promise.catch(() => {});
  return { promise, resolve, reject };
}

/** A server owns its instance resources; profile caches outlive every instance that uses them. */
export async function acquireServerProfile(config: ServerConfig) {
  const path = runtimeDbPath(config);
  let profile: Profile;
  for (;;) {
    const current = profiles.get(path);
    const closing = current?.closing?.promise ?? current?.configClosings.get(config);
    if (closing) { await closing; continue; }
    profile = current ?? { members: new Set(), configClosings: new Map() };
    profiles.set(path, profile);
    break;
  }
  const member: Member = { config, active: true };
  profile.members.add(member);
  let released: Promise<void> | undefined;
  const beginStop = () => {
    member.active = false;
    const active = [...profile.members].filter(candidate => candidate.active);
    if (!active.length) profile.closing ??= completion();
    return {
      profileActive: active.length > 0,
      configActive: active.some(candidate => candidate.config === config),
      listening: active.reverse().find(candidate => candidate.port !== undefined),
    };
  };
  return {
    listening(port: number) { member.port = port; },
    beginStop,
    release(closeConfig: () => Promise<void>) {
      return released ??= (async () => {
        beginStop();
        let failure: unknown;
        // A shared config object also owns one engine/mail/queue registry.
        if (![...profile.members].some(candidate => candidate !== member && candidate.config === config)) {
          const closing = closeConfig();
          profile.configClosings.set(config, closing);
          try { await closing; } catch (error) { failure = error; }
          finally { profile.configClosings.delete(config); }
        }
        profile.members.delete(member);
        if (!profile.members.size) {
          try {
            await closeRuntimeProfileStorage(config);
            if (failure) throw failure;
            profile.closing?.resolve();
          } catch (error) { profile.closing?.reject(error); throw error; }
          finally { if (profiles.get(path) === profile) profiles.delete(path); }
        } else {
          if (failure) throw failure;
          await profile.closing?.promise;
        }
      })();
    },
  };
}
