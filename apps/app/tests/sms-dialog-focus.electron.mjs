// Run with: node apps/app/tests/sms-dialog-focus.electron.mjs
// Uses the installed Electron and synthetic responses; no running app or server.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const desktopRequire = createRequire(new URL("../../desktop/package.json", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "legalwork-sms-focus-"));
const modulePath = value => JSON.stringify(value.replaceAll("\\", "/"));

const browserTest = `(async () => {
  const waitFor = predicate => new Promise((resolve, reject) => {
    if (predicate()) { resolve(); return; }
    const observer = new MutationObserver(() => { if (predicate()) { observer.disconnect(); clearTimeout(limit); resolve(); } });
    const limit = setTimeout(() => { observer.disconnect(); reject(new Error('Synthetic popup did not settle')); }, 10000);
    observer.observe(document.body, {subtree: true, childList: true, attributes: true});
  });
  const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await waitFor(() => document.querySelector('[data-sms-candidate]'));
  await frame();
  const open = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === '打开日历项');
  if (!open) throw new Error('Registered SMS item button missing');
  open.focus(); open.click();
  await waitFor(() => document.querySelector('[role=dialog]')?.hidden === true);
  const back = document.querySelector('[data-return]');
  back.focus(); back.click();
  await waitFor(() => document.querySelector('[role=dialog]')?.hidden === false);
  await frame(); await frame();
  return {activeTag: document.activeElement?.tagName,
    candidate: document.activeElement?.getAttribute('data-sms-candidate'),
    historyOpen: document.querySelector('[data-sms-candidate]')?.closest('details')?.open};
})()`;

try {
  await writeFile(join(directory, "entry.mjs"), `
import React from ${modulePath(fileURLToPath(import.meta.resolve("react")))};
import {createRoot} from ${modulePath(fileURLToPath(import.meta.resolve("react-dom/client")))};
import {QueryClient, QueryClientProvider} from ${modulePath(fileURLToPath(import.meta.resolve("@tanstack/react-query")))};
import {SmsInboxButton} from ${modulePath(join(appRoot, "src/lexorder/sms/sms-inbox.tsx"))};
import {createLegalworkServerClient} from ${modulePath(join(appRoot, "src/app/lib/legalwork-server.ts"))};
import {setLocale} from ${modulePath(join(appRoot, "src/i18n/index.ts"))};
setLocale('zh');
const sourceId = 'a'.repeat(64), candidateId = 'synthetic-focus-candidate';
const candidate = {id: candidateId, workspaceId: 'synthetic-focus-case', kind: 'hearing', title: '合成开庭',
  date: '2026-12-20T09:30:00+08:00', sourceId, sourceIds: [sourceId], dedupeKey: 'synthetic', status: 'draft',
  state: 'registered', calendarItemId: 'synthetic-calendar-item', reviewRequired: false, reviewReason: null,
  basis: [], sourceLinks: [], notes: [], history: []};
const message = {sms: {sourceId, rawText: '【合成法院】2026年12月20日09:30开庭。', platform: '12368', status: 'draft',
  kind: 'hearing', caseNumbers: [], documentNames: [], needsAssistant: false, basis: [], sourceLinks: [], notes: []},
  workspaceId: 'synthetic-focus-case', match: {kind: 'matched', workspaceId: 'synthetic-focus-case', candidates: [], notes: []},
  candidates: [candidate], receivedAt: '2026-12-08T09:00:00Z', notes: []};
window.fetch = async input => {
  if (String(input).includes('/sms/inbox')) return Response.json({messages: [message]});
  throw new Error('Unexpected synthetic request');
};
const client = createLegalworkServerClient({baseUrl: 'https://synthetic-focus.invalid'});
function Scene() {
  const [open, setOpen] = React.useState(true);
  return React.createElement(React.Fragment, null,
    React.createElement('button', {'data-return': true, onClick: () => setOpen(true)}, '从日历返回短信'),
    React.createElement(SmsInboxButton, {client, workspaceId: 'synthetic-focus-case', open, onOpenChange: setOpen,
      initialSmsId: sourceId, initialCandidateId: candidateId, onOpenCalendar: () => setOpen(false)}));
}
const cache = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity}}});
createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, {client: cache}, React.createElement(Scene)));
`);
  await writeFile(join(directory, "index.html"), '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="bundle.js"></script>');
  const build = spawnSync(process.env.LEGALWORK_TEST_BUN_BIN || "bun", ["build", join(directory, "entry.mjs"), "--target", "browser", "--format", "iife", "--outfile", join(directory, "bundle.js"), "--define", 'process.env.NODE_ENV="production"'], {cwd: appRoot, encoding: "utf8", windowsHide: true});
  assert.equal(build.status, 0, build.stderr || build.stdout);
  await writeFile(join(directory, "run.cjs"), `
const {app, BrowserWindow, session} = require('electron');
app.setPath('userData', ${JSON.stringify(join(directory, "user-data"))});
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const isolated = session.fromPartition('synthetic-sms-focus');
  isolated.webRequest.onBeforeRequest((request, done) => done({cancel: !/^(file|data|blob):/.test(request.url)}));
  const win = new BrowserWindow({show: false, width: 1440, height: 960,
    webPreferences: {session: isolated, backgroundThrottling: false, contextIsolation: true, nodeIntegration: false, sandbox: true}});
  await win.loadFile(${JSON.stringify(join(directory, "index.html"))});
  const result = await win.webContents.executeJavaScript(${JSON.stringify(browserTest)}, true);
  process.stdout.write(JSON.stringify(result) + '\\n');
  win.destroy(); app.exit(result.candidate === 'synthetic-focus-candidate' && result.historyOpen ? 0 : 1);
}).catch(error => {process.stderr.write(error.stack + '\\n'); app.exit(2);});
`);
  const environment = {...process.env};
  delete environment.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(desktopRequire("electron"), [join(directory, "run.cjs")], {encoding: "utf8", env: environment, windowsHide: true, timeout: 30000});
  assert.equal(result.status, 0, result.stderr + "\n" + result.stdout);
  process.stdout.write(result.stdout.trim() + "\n");
} finally {
  const location = relative(tmpdir(), directory);
  assert.ok(!location.startsWith("..") && !isAbsolute(location) && basename(directory).startsWith("legalwork-sms-focus-"));
  await rm(directory, {recursive: true, force: true});
}
