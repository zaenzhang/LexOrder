import { afterEach, expect, test } from "bun:test";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isWindowsCloudFolder, windowsCloudFolderScript } from "./cloud-folder-windows.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
type Scenario = "foreign" | "positive" | "unreadable" | "unexpected";
async function probe(scenario: Scenario) {
  const root = await mkdtemp(join(tmpdir(), "LegalWork-cloud-registry-")); roots.push(root);
  // Fake registry objects reproduce Windows' access semantics without reading
  // account registrations or changing real registry values/ACLs. All path,
  // provider filtering, permission handling and CFAPI code is the actual script.
  const fixture = String.raw`
$script:scenario='SCENARIO'
$script:syntheticRoot=$path
$script:syntheticSid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$script:syntheticKey=New-Object PSObject
$script:syntheticKey | Add-Member ScriptMethod GetSubKeyNames {
  if ($script:scenario -eq 'foreign') { return @('Blocked!S-1-5-21-999999-999999-999999-9999!Cloud') }
  return @('Blocked!S-1-5-21-999999-999999-999999-9999!Cloud',('Current!'+$script:syntheticSid+'!Cloud'))
}
$script:syntheticKey | Add-Member ScriptMethod OpenSubKey {
  param($name)
  if ($name.StartsWith('Blocked!')) { throw [Security.SecurityException]::new('Foreign registration must never be opened') }
  if ($script:scenario -eq 'unreadable') { throw [UnauthorizedAccessException]::new('Synthetic current provider is unreadable') }
  if ($script:scenario -eq 'unexpected') { throw [IO.IOException]::new('Synthetic unexpected registry failure') }
  $roots=New-Object PSObject
  $roots | Add-Member ScriptMethod GetValue { param($sid) if ($sid -ne $script:syntheticSid) { throw 'Wrong user' }; return $script:syntheticRoot }
  $roots | Add-Member ScriptMethod Dispose {}
  return $roots
}
$script:syntheticKey | Add-Member ScriptMethod Dispose {}
function Read-Key([string]$key) {
  if ($key -eq 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Explorer\SyncRootManager') { return $script:syntheticKey }
  return $null
}
function Get-ChildItem { throw [Security.SecurityException]::new('Enumeration opened an unreadable provider before filtering its SID') }
` .replace("SCENARIO", scenario);
  const anchor = "$providers=Read-Key 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\SyncRootManager'";
  if (!windowsCloudFolderScript.includes(anchor)) throw new Error("Missing actual registry probe boundary");
  const source = windowsCloudFolderScript.replace(anchor, fixture + "\n" + anchor);
  const executable = join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return new Promise<{ failed: boolean; stdout: string; stderr: string }>(done => {
    const child = execFile(executable, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(source, "utf16le").toString("base64")],
      { windowsHide: true, timeout: 15_000, encoding: "utf8" }, (error, stdout, stderr) => done({ failed: Boolean(error), stdout: stdout.trim(), stderr }));
    child.stdin?.end(JSON.stringify(root));
  });
}

test.skipIf(process.platform !== "win32")("foreign unreadable providers do not fail an ordinary project's native cloud probe", async () => {
  const actual = await probe("foreign"); expect(actual.failed).toBe(false); expect(actual.stdout).toBe("false");
});
test.skipIf(process.platform !== "win32")("a foreign unreadable provider does not hide a matching current-user sync root", async () => {
  const actual = await probe("positive"); expect(actual.failed).toBe(false); expect(actual.stdout).toBe("true");
});
test.skipIf(process.platform !== "win32")("an unreadable relevant provider keeps the cloud sharing restriction instead of declaring the path local", async () => {
  const actual = await probe("unreadable"); expect(actual.failed).toBe(false); expect(actual.stdout).toBe("true");
});
test.skipIf(process.platform !== "win32")("non-permission registry failures are not swallowed as a completed cloud check", async () => {
  const actual = await probe("unexpected"); expect(actual.failed).toBe(true); expect(actual.stderr).toContain("Synthetic unexpected registry failure");
});
test.skipIf(process.platform !== "win32")("the real Windows probe accepts literal shell characters without executing project paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "LegalWork literal ' $() ü cloud-")); roots.push(root);
  const actual = await isWindowsCloudFolder(root).then(cloud => ({ failed: false, cloud }), () => ({ failed: true, cloud: undefined }));
  expect(actual.failed).toBe(false); expect(actual.cloud).toBe(false);
});