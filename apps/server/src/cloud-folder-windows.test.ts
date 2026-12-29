import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { isWindowsCloudFolder, windowsCloudFolder } from "./cloud-folder-windows.js";
import type { RegistryRoot, WindowsNative } from "./windows-native/index.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

const SYNC_ROOTS = "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\SyncRootManager";
const SID = "S-1-5-21-111111-111111-111111-1001";
const FOREIGN = "Blocked!S-1-5-21-999999-999999-999999-9999!Cloud";
const CURRENT = `Current!${SID}!Cloud`;
const PROJECT = "C:\\Users\\Anna\\Akten\\Mandant";
const env = { USERPROFILE: "C:\\Users\\Anna", LOCALAPPDATA: "C:\\Users\\Anna\\AppData\\Local" };

type Scenario = { providers: string[]; currentRoot?: string; currentUnreadable?: boolean; cfapi?: boolean | Error };

/**
 * A stand-in for the Windows API with Windows' access semantics: another
 * user's sync root registration can't be read, and the real check must never
 * open it. Nothing touches this computer's registry.
 */
function fakeNative(scenario: Scenario): { native: WindowsNative; opened: string[] } {
  const opened: string[] = [];
  const denied = (key: string) => Object.assign(new Error(`Could not open registry key (5): ${key}`), { code: 5 });
  const unused = () => { throw new Error("not used by the cloud check"); };
  const native: WindowsNative = {
    registrySubkeys: (root: RegistryRoot, key: string) => root === "HKLM" && key === SYNC_ROOTS ? scenario.providers : null,
    registryString: (root: RegistryRoot, key: string, name: string) => {
      opened.push(key);
      if (key.startsWith(`${SYNC_ROOTS}\\Blocked!`)) throw denied(key);
      if (key === `${SYNC_ROOTS}\\${CURRENT}\\UserSyncRoots`) {
        if (scenario.currentUnreadable) throw denied(key);
        return name === SID ? scenario.currentRoot ?? null : null;
      }
      return null;
    },
    currentUserSid: () => SID,
    isUnderCloudSyncRoot: () => {
      if (scenario.cfapi instanceof Error) throw scenario.cfapi;
      return scenario.cfapi ?? false;
    },
    pinCloudEntry: unused,
    sendPasteShortcut: unused,
    keepProcessAtFullSpeed: unused,
    foregroundWindowBounds: unused,
    networkDrives: () => [],
    setFileHidden: unused,
    setUserRegistryString: unused,
    deleteUserRegistryValue: unused,
  };
  return { native, opened };
}

test("another user's unreadable sync root registration is never opened and does not fail an ordinary project's check", () => {
  const { native, opened } = fakeNative({ providers: [FOREIGN] });
  expect(windowsCloudFolder(native, PROJECT, env)).toBe(false);
  expect(opened.filter((key) => key.includes("Blocked!"))).toEqual([]);
});

test("another user's registration does not hide a matching sync root of the current user", () => {
  const { native } = fakeNative({ providers: [FOREIGN, CURRENT], currentRoot: "C:\\Users\\Anna\\Akten" });
  expect(windowsCloudFolder(native, PROJECT, env)).toBe(true);
  // A registered root that only shares a prefix is another folder.
  expect(windowsCloudFolder(native, "C:\\Users\\Anna\\Akten-Archiv\\Mandant", env)).toBe(false);
});

test("an unreadable registration of the current user is never taken as proof that the folder is local", () => {
  const { native } = fakeNative({ providers: [FOREIGN, CURRENT], currentUnreadable: true });
  expect(() => windowsCloudFolder(native, PROJECT, env)).toThrow("Could not open registry key (5)");
});

test("the Cloud Files API decides when no registration matches, and its unexpected failures are not swallowed", () => {
  expect(windowsCloudFolder(fakeNative({ providers: [CURRENT], currentRoot: "D:\\OneDrive", cfapi: true }).native, PROJECT, env)).toBe(true);
  const failure = new Error("Cloud Files API failed (0x80070005)");
  expect(() => windowsCloudFolder(fakeNative({ providers: [], cfapi: failure }).native, PROJECT, env)).toThrow(failure.message);
});

test.skipIf(process.platform !== "win32")("the real Windows check reads a project path with literal shell characters as data", async () => {
  const root = await mkdtemp(join(tmpdir(), "Lexorder literal ' $() ü cloud-")); roots.push(root);
  const actual = await isWindowsCloudFolder(root, homedir()).then(cloud => ({ failed: false, cloud }), () => ({ failed: true, cloud: undefined }));
  expect(actual.failed).toBe(false); expect(actual.cloud).toBe(false);
});
