import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdtemp, open, readFile, realpath, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** @typedef {import("../../../packages/types/src/lexorder-office-convert.js").LexorderOfficeConvertResult} ConvertResult */
/** @typedef {import("../../../packages/types/src/lexorder-office-convert.js").LexorderOfficeConvertInput} ConvertInput */
/** @typedef {import("../../../packages/types/src/lexorder-office-convert.js").LexorderOfficeEngine} OfficeEngine */
/** @typedef {{ ok: true; engine: OfficeEngine } | { ok: false; reason: "office_unavailable" | "office_instance_shared" | "conversion_failed" | "conversion_timeout" }} NativeResult */

const MAX_SOURCE_BYTES = 128 * 1024 * 1024;
const MAX_PDF_BYTES = 256 * 1024 * 1024;
const CONVERSION_TIMEOUT_MS = 120_000;
const RESULT_PREFIX = "LEXORDER_PDF_RESULT:";

// Paths travel over stdin as JSON. They are never interpolated into executable
// code. This uses the installed Office object's PDF exporter, not a cloud API.
// APIs: https://learn.microsoft.com/office/vba/api/word.document.exportasfixedformat
// https://learn.microsoft.com/office/vba/api/word.application.automationsecurity
// https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/jsapi/wps/Document/member/ExportAsFixedFormat
const WINDOWS_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
$candidates = @(
  @{ engine = 'word'; progId = 'Word.Application' },
  @{ engine = 'wps'; progId = 'KWPS.Application' }
)
if ($payload.engine -ne 'auto') {
  $candidates = @($candidates | Where-Object { $_.engine -eq $payload.engine })
}
$registered = $false
$result = @{ ok = $false; reason = 'office_unavailable' }
$null = Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LexorderOfficeWindow {
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr handle, out uint processId);
}
'@
foreach ($candidate in $candidates) {
  $application = $null
  $documents = $null
  $document = $null
  $options = $null
  $ownedInstance = $false
  $savedApplication = @{}
  $savedOptions = @{}
  try {
    if ($null -eq [Type]::GetTypeFromProgID($candidate.progId, $false)) { continue }
    $registered = $true
    if (Test-Path -LiteralPath $payload.output) { Remove-Item -LiteralPath $payload.output -Force }
    $existingProcessIds = @(Get-Process | Select-Object -ExpandProperty Id)
    $application = New-Object -ComObject $candidate.progId
    $documents = $application.Documents
    # WPS can return an existing application. Never quit an existing process,
    # and never hide an instance which may contain the user's open documents.
    try {
      [uint32]$lexorderOfficePid = 0
      $null = [LexorderOfficeWindow]::GetWindowThreadProcessId(
        [IntPtr][int64]$application.Hwnd, [ref]$lexorderOfficePid)
      $ownedInstance = $lexorderOfficePid -gt 0 -and
        $existingProcessIds -notcontains $lexorderOfficePid -and $documents.Count -eq 0
    } catch { $ownedInstance = $false }
    # A timeout/output limit force-stops this helper and skips finally. Do not
    # depend on finally to restore a user's existing Word/WPS instance: only
    # a newly-created, empty process may receive settings or a snapshot.
    # An unidentifiable instance is treated as shared. Try the next engine;
    # finally only releases our references and must not quit that instance.
    if (!$ownedInstance) {
      $result = @{ ok = $false; reason = 'office_instance_shared' }
      continue
    }
    $options = $application.Options
    $savedApplication.AutomationSecurity = $application.AutomationSecurity
    $application.AutomationSecurity = 3
    $savedApplication.DisplayAlerts = $application.DisplayAlerts
    $application.DisplayAlerts = 0
    foreach ($name in @('UpdateLinksAtOpen', 'UpdateLinksAtPrint', 'UpdateFieldsAtPrint')) {
      $savedOptions[$name] = $options.$name
      $options.$name = $false
    }
    if ($ownedInstance) { $application.Visible = $false }
    # A unique, read-only snapshot means Open cannot activate/revert the user's
    # existing document. Password sentinels fail protected documents without a prompt.
    $missing = [Type]::Missing
    $noPassword = 'lexorder-' + [Guid]::NewGuid().ToString()
    if ($candidate.engine -eq 'word') {
      $document = $documents.Open($payload.source, $false, $true, $false,
        $noPassword, $noPassword, $false, $noPassword, $noPassword,
        $missing, $missing, $false, $false, $false, $missing, $true)
    } else {
      # WPS omits Word's OpenConflictDocument parameter; its 13th parameter
      # is OpenAndRepair, followed by DocumentDirection and NoEncodingDialog.
      $document = $documents.Open($payload.source, $false, $true, $false,
        $noPassword, $noPassword, $false, $noPassword, $noPassword,
        $missing, $missing, $false, $false, $missing, $true)
    }
    $null = $document.ExportAsFixedFormat($payload.output, 17, $false,
      0, 0, 1, 1, 0, $true, $true, 0, $true, $true, $false)
    $result = @{ ok = $true; engine = $candidate.engine }
    break
  } catch {
    $result = @{ ok = $false; reason = 'conversion_failed' }
  } finally {
    if ($null -ne $document) {
      try { $null = $document.Close(0) } catch {}
      try { $null = [Runtime.InteropServices.Marshal]::FinalReleaseComObject($document) } catch {}
    }
    if ($null -ne $options) {
      foreach ($name in $savedOptions.Keys) {
        try { $options.$name = $savedOptions[$name] } catch {}
      }
    }
    if ($null -ne $application) {
      foreach ($name in $savedApplication.Keys) {
        try { $application.$name = $savedApplication[$name] } catch {}
      }
      if ($ownedInstance) {
        try { if ($documents.Count -eq 0) { $null = $application.Quit(0) } } catch {}
      }
    }
    foreach ($instance in @($options, $documents, $application)) {
      if ($null -ne $instance) {
        try { $null = [Runtime.InteropServices.Marshal]::FinalReleaseComObject($instance) } catch {}
      }
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
  }
}
if (!$registered) { $result = @{ ok = $false; reason = 'office_unavailable' } }
$json = $result | ConvertTo-Json -Compress
[Console]::Out.WriteLine('LEXORDER_PDF_RESULT:' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
`;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {unknown} error @param {string} code */
function hasCode(error, code) {
  return isRecord(error) && error.code === code;
}

/** @param {string} root @param {string} candidate */
function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

/** @param {Buffer} bytes */
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** @param {string} stdout @returns {NativeResult} */
function parseNativeResult(stdout) {
  const line = stdout.split(/\r?\n/).reverse().find(value => value.startsWith(RESULT_PREFIX));
  if (!line) return { ok: false, reason: "conversion_failed" };
  try {
    /** @type {unknown} */
    const value = JSON.parse(Buffer.from(line.slice(RESULT_PREFIX.length), "base64").toString("utf8"));
    if (isRecord(value) && value.ok === true && (value.engine === "word" || value.engine === "wps")) {
      return { ok: true, engine: value.engine };
    }
    if (isRecord(value) && value.reason === "office_unavailable") return { ok: false, reason: "office_unavailable" };
    if (isRecord(value) && value.reason === "office_instance_shared") return { ok: false, reason: "office_instance_shared" };
  } catch { /* An incomplete helper response is not a successful conversion. */ }
  return { ok: false, reason: "conversion_failed" };
}

/**
 * Kill only this helper on timeout; never taskkill/quit a user's Office process.
 * Shared/unidentifiable Office instances are released without changing their
 * settings or opening a snapshot, even if this helper is forcibly stopped.
 * Office may still display an error for an encrypted or unsupported document.
 * @param {string} source
 * @param {string} output
 * @param {"auto" | OfficeEngine} engine
 * @returns {Promise<NativeResult>}
 */
function runWindowsOfficeConversion(source, output, engine) {
  const systemRoot = process.env.SystemRoot ?? process.env.WINDIR;
  if (!systemRoot || !path.isAbsolute(systemRoot)) return Promise.resolve({ ok: false, reason: "office_unavailable" });
  const executable = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return new Promise(resolve => {
    const child = spawn(executable, ["-NoLogo", "-NoProfile", "-NonInteractive", "-STA", "-EncodedCommand",
      Buffer.from(WINDOWS_SCRIPT, "utf16le").toString("base64")], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let completed = false;
    let stdout = "";
    let outputBytes = 0;
    /** @param {NativeResult} value */
    function finish(value) {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      resolve(value);
    }
    const timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, reason: "conversion_timeout" });
    }, CONVERSION_TIMEOUT_MS);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    /** @param {string} chunk */
    function accountOutput(chunk) {
      outputBytes += Buffer.byteLength(chunk, "utf8");
      if (outputBytes > 64 * 1024) {
        child.kill();
        finish({ ok: false, reason: "conversion_failed" });
        return false;
      }
      return true;
    }
    child.stdout.on("data", chunk => { if (accountOutput(chunk)) stdout += chunk; });
    child.stderr.on("data", chunk => { accountOutput(chunk); });
    child.once("error", () => finish({ ok: false, reason: "office_unavailable" }));
    child.once("close", code => finish(code === 0 ? parseNativeResult(stdout) : { ok: false, reason: "conversion_failed" }));
    child.stdin.on("error", () => { /* An early helper exit is reported by close/error. */ });
    child.stdin.end(JSON.stringify({ source, output, engine }), "utf8");
  });
}

/** Copy into a new sibling PDF without overwriting existing files or symlinks.
 * @param {string} sourcePath @param {Buffer} pdf
 */
async function saveNewPdf(sourcePath, pdf) {
  const parent = path.dirname(sourcePath);
  const stem = path.basename(sourcePath, path.extname(sourcePath));
  for (let index = 0; index < 10_000; index += 1) {
    const destination = path.join(parent, `${stem}${index ? ` (${index})` : ""}.pdf`);
    let handle;
    try {
      handle = await open(destination, "wx", 0o600);
    } catch (error) {
      if (hasCode(error, "EEXIST")) continue;
      throw error;
    }
    try {
      await handle.writeFile(pdf);
      await handle.sync();
      await handle.close();
      return destination;
    } catch (error) {
      await handle.close().catch(() => {});
      await unlink(destination).catch(() => {});
      throw error;
    }
  }
  throw new Error("同名 PDF 过多，请整理目标文件夹后重试。");
}

/** @param {string} projectRoot @param {unknown} input @returns {Promise<ConvertResult>} */
async function convertSnapshot(projectRoot, input) {
  if (process.platform !== "win32") {
    return { ok: false, status: "unsupported", code: "platform_unsupported",
      message: "当前系统暂未接入本机 Word/WPS 自动转换。请在 Word 或 WPS 中将文档导出为 PDF，再加入证据目录。" };
  }
  if (!isRecord(input) || typeof input.path !== "string" || !input.path.trim()
    || input.path.length > 8192 || /[\0:]/.test(input.path) || path.isAbsolute(input.path)
    || input.path.split(/[/\\]/).some(part => part === ".." || part === "")
    || !/\.(docx|doc)$/i.test(input.path)) {
    return { ok: false, status: "failed", code: "invalid_input",
      message: "请选择当前案件中的 DOC 或 DOCX 文件。" };
  }
  const engine = input.engine === undefined ? "auto" : input.engine;
  if (engine !== "auto" && engine !== "word" && engine !== "wps") {
    return { ok: false, status: "failed", code: "invalid_input",
      message: "请选择当前案件中的 DOC 或 DOCX 文件。" };
  }
  let temporaryDirectory;
  /** @type {"source" | "conversion" | "destination"} */
  let stage = "source";
  try {
    const root = await realpath(projectRoot);
    const sourcePath = await realpath(path.resolve(root, input.path));
    if (!isInside(root, sourcePath) || !/\.(docx|doc)$/i.test(sourcePath)) {
      return { ok: false, status: "failed", code: "invalid_input", message: "所选文件不是当前案件目录中的 DOC 或 DOCX 文件。" };
    }
    const handle = await open(sourcePath, "r");
    let sourceBytes;
    try {
      const before = await handle.stat();
      if (!before.isFile() || before.size === 0 || before.size > MAX_SOURCE_BYTES) {
        return { ok: false, status: "failed", code: "source_unavailable", message: "源文件不可用或超过 128 MB，请在 Word/WPS 中手工导出 PDF。" };
      }
      sourceBytes = await handle.readFile();
      const after = await handle.stat();
      if (sourceBytes.length !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
        return { ok: false, status: "failed", code: "source_changed", message: "读取期间源文件发生变化，请保存文档后重试。" };
      }
    } finally { await handle.close(); }
    const sourceSha256 = sha256(sourceBytes);
    temporaryDirectory = await mkdtemp(path.join(tmpdir(), "lexorder-office-"));
    const snapshotPath = path.join(temporaryDirectory, `source${path.extname(sourcePath).toLowerCase()}`);
    const temporaryPdf = path.join(temporaryDirectory, "converted.pdf");
    await writeFile(snapshotPath, sourceBytes, { flag: "wx", mode: 0o600 });
    stage = "conversion";
    const result = await runWindowsOfficeConversion(snapshotPath, temporaryPdf, engine);
    if (result.ok === false) {
      return { ok: false, status: result.reason === "office_unavailable" ? "unavailable" : "failed",
        code: result.reason === "office_instance_shared" ? "conversion_failed" : result.reason,
        message: result.reason === "office_unavailable"
          ? "未检测到可调用的本机 Word 或 WPS。请安装带自动化组件的桌面版本，或在 Word/WPS 中手工导出 PDF。"
          : result.reason === "office_instance_shared"
            ? "本机 Word/WPS 返回了正在使用或无法确认独立的实例，本次未打开转换副本，也未更改该实例的设置。请在 Word/WPS 中手工导出 PDF，再加入证据目录。"
          : result.reason === "conversion_timeout"
            ? "转换超时。请检查 Word/WPS 是否显示密码、修复或首次启动提示，处理后重试；现有文档和程序未被关闭。"
            : "本机 Word/WPS 未完成转换。请确认文档可正常打开、无需密码，或使用 Word/WPS 的导出 PDF 功能。" };
    }
    const stat = await lstat(temporaryPdf);
    if (!stat.isFile() || stat.size < 5 || stat.size > MAX_PDF_BYTES) throw new Error("转换结果不是可用 PDF。");
    const pdf = await readFile(temporaryPdf);
    if (pdf.subarray(0, 5).toString("ascii") !== "%PDF-") throw new Error("转换结果不是 PDF。");
    // Keep the PDF even if the source was changed/deleted after the snapshot.
    // Its source hash describes exactly the bytes passed to the Office app.
    const sourceChanged = await lstat(sourcePath).then(async current =>
      !current.isFile() || current.size > MAX_SOURCE_BYTES || sha256(await readFile(sourcePath)) !== sourceSha256,
    ).catch(() => true);
    stage = "destination";
    const parent = await realpath(path.dirname(sourcePath));
    if (parent !== root && !isInside(root, parent)) throw new Error("输出目录已变化。");
    const destination = await saveNewPdf(path.join(parent, path.basename(sourcePath)), pdf);
    return { ok: true, status: "converted", sourcePath: path.relative(root, sourcePath).split(path.sep).join("/"),
      sourceSha256, sourceChanged, pdfPath: path.relative(root, destination).split(path.sep).join("/"),
      engine: result.engine, createdAt: new Date().toISOString(),
      message: sourceChanged ? "已生成 PDF；来源在转换期间发生变化，PDF 对应本次读取的文档副本，请核对后使用。" : "已调用本机程序生成 PDF，请核对排版和页码后加入证据目录。" };
  } catch {
    return { ok: false, status: "failed",
      code: stage === "source" ? "source_unavailable" : stage === "destination" ? "destination_unavailable" : "conversion_failed",
      message: stage === "source" ? "无法读取所选文件，请确认文件仍在当前案件中且可打开。"
        : stage === "destination" ? "PDF 已转换，但无法保存到原文档所在文件夹。请检查该文件夹的写入权限后重试。"
          : "本机转换未产生可用 PDF，请在 Word/WPS 中检查文档或手工导出。" };
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true }).catch(() => {});
  }
}

/** @type {Promise<unknown>} */
let conversionTail = Promise.resolve();

/**
 * projectRoot must come from the host's registered-project resolver, never the
 * renderer. A single queue avoids overlapping this app's conversion snapshots.
 * See INTEGRATION-P3R.md for the existing desktopCommandHandlers registration.
 * @param {string} projectRoot
 * @param {Pick<ConvertInput, "path" | "engine">} input
 * @returns {Promise<ConvertResult>}
 */
export function convertLexorderOfficeToPdf(projectRoot, input) {
  const result = conversionTail.then(() => convertSnapshot(projectRoot, input));
  conversionTail = result.catch(() => {});
  return result;
}
