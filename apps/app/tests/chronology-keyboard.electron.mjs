// Dedicated hidden Chromium test; never connects to the running app or a server.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../desktop/package.json", import.meta.url));
const { app, BrowserWindow, session } = require("electron");
const directory = resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("Pass the directory containing the bundled chronology-keyboard-harness.js/css");
const profile = mkdtempSync(join(tmpdir(), "lexorder-chronology-keyboard-"));
writeFileSync(join(directory, "profile-path.txt"), profile);
app.setPath("userData", join(profile, "profile"));
app.setPath("sessionData", join(profile, "session"));
app.commandLine.appendSwitch("disable-renderer-backgrounding");
writeFileSync(join(directory, "index.html"), `<!doctype html><meta charset="utf-8"><title>Synthetic chronology keyboard test</title>
<link rel="stylesheet" href="./chronology-keyboard-harness.css"><style>
:root{--popover:#fff;--popover-foreground:#111;--border:#ddd;--lw-radius-md:6px;--font-sans:Arial;--ring:#356ad8;--card:#fff;--muted:#eee}
*{box-sizing:border-box}body{margin:0;font:14px Arial}main{padding:120px 24px}button{font:inherit}p{margin:0}
#fact-detail{position:fixed;right:20px;top:80px;padding:24px;border:1px solid #999;background:white}
</style><div id="root"></div><script src="./chronology-keyboard-harness.js"></script>`);

const pause = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
let window;
let exitCode = 0;
app.whenReady().then(async () => {
try {
  const isolated = session.fromPartition("chronology-keyboard-synthetic");
  isolated.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !/^(?:file|about):/u.test(details.url) }));
  window = new BrowserWindow({ show: false, width: 1000, height: 760,
    webPreferences: { session: isolated, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true } });
  const contents = window.webContents;
  contents.on("paint", () => {});
  contents.startPainting();
  const errors = [];
  contents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  await window.loadFile(join(directory, "index.html"));
  contents.debugger.attach("1.3");
  await contents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
  // Hidden windows do not paint closing transitions. Exercise native focus with
  // the app's supported reduced-motion preference so exit timing is deterministic.
  await contents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const evaluate = source => contents.executeJavaScript(source);
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate("!!document.querySelector('[data-test-mark]')")) break;
    await pause(20);
  }
  const state = () => evaluate(`(()=>({active:document.activeElement?.id,mark:document.activeElement?.hasAttribute('data-test-mark'),
    member:document.activeElement?.closest('[data-fact-tooltip-event]')?.getAttribute('data-fact-tooltip-event'),
    popup:!!document.querySelector('[data-slot="fact-timeline-tooltip"][data-open]'),selected:document.getElementById('selection')?.dataset.selected,
    stable:document.getElementById('selection')?.dataset.stableTrigger,prevented:document.getElementById('last-tab')?.dataset.defaultPrevented,
    expanded:document.querySelector('[data-test-mark]')?.getAttribute('aria-expanded'),
    popupState:(()=>{const p=document.querySelector('[data-slot="fact-timeline-tooltip"]');return p?{open:p.hasAttribute('data-open'),closed:p.hasAttribute('data-closed'),ending:p.hasAttribute('data-ending-style'),opacity:getComputedStyle(p).opacity}:null})()}))()`);
  const focusBefore = async () => { await evaluate("document.getElementById('before').focus()"); await pause(180); };
  const key = async (value, shift = false) => {
    const code = value === "Tab" ? 9 : value === "Enter" ? 13 : 27;
    await contents.debugger.sendCommand("Input.dispatchKeyEvent", {
      type: value === "Enter" ? "keyDown" : "rawKeyDown", key: value, code: value,
      windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: shift ? 8 : 0,
      ...(value === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}),
    });
    await contents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: value, code: value,
      windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: shift ? 8 : 0 });
    await pause(180);
  };
  const tab = async shift => { await key("Tab", shift); assert.equal((await state()).prevented, "false", "Tab must retain browser default behavior"); };
  const member = index => String(index).repeat(64);

  await focusBefore(); await tab();
  const firstFocus = await state();
  assert.equal(firstFocus.mark, true, JSON.stringify({ firstFocus, errors }));
  assert.equal(firstFocus.popup, true, JSON.stringify({ firstFocus, errors }));
  await tab(); assert.equal((await state()).member, member(1), "trigger Tab enters the first title");
  await tab(); assert.equal((await state()).member, member(2));
  await tab(); assert.equal((await state()).member, member(3));
  await tab(); assert.equal((await state()).active, "after"); assert.equal((await state()).popup, false, JSON.stringify(await state()));
  console.log("PASS native Tab: trigger → every title → next control, without trapping/preventing Tab");

  await focusBefore(); await tab(); await tab();
  await tab(true); assert.equal((await state()).mark, true, "first title Shift+Tab returns to the mark");
  await tab(true); assert.equal((await state()).active, "before"); assert.equal((await state()).popup, false);
  console.log("PASS native Shift+Tab: first title → mark → previous control and close");

  await tab(); await tab(); await tab(); await key("Escape");
  assert.equal((await state()).mark, true, JSON.stringify(await state())); assert.equal((await state()).popup, false);
  console.log("PASS native Escape: returns to the mark without reopening");

  await focusBefore(); await tab(); assert.equal((await state()).popup, true, JSON.stringify(await state()));
  await tab(); await tab(); assert.equal((await state()).member, member(2), JSON.stringify(await state()));
  await key("Enter");
  assert.equal((await state()).selected, member(2)); assert.equal((await state()).stable, "true");
  assert.equal((await state()).active, "close-detail"); assert.equal((await state()).popup, false);
  await key("Enter"); assert.equal((await state()).mark, true); assert.equal((await state()).selected, "");
  console.log("PASS native Enter: exact fact opens, popup does not steal focus, detail returns to mark");

  await focusBefore();
  const rect = selector => evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const move = async point => { await contents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", ...point }); await pause(30); };
  await move({ x: 10, y: 10 }); const mark = await rect("[data-test-mark]"); await move(mark); await pause(100);
  assert.equal((await state()).popup, true);
  const target = await rect('[data-fact-tooltip-event="' + member(3) + '"] button');
  for (let step = 1; step <= 8; step++) await move({ x: mark.x + (target.x - mark.x) * step / 8, y: mark.y + (target.y - mark.y) * step / 8 });
  assert.equal((await state()).popup, true, "moving the mouse into the popup must keep it open");
  for (const type of ["mousePressed", "mouseReleased"]) await contents.debugger.sendCommand("Input.dispatchMouseEvent", { type, ...target, button: "left", clickCount: 1 });
  await pause(180); assert.equal((await state()).selected, member(3)); assert.equal((await state()).popup, false);
  console.log("PASS native mouse: hover into popup and click exact member");
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(error instanceof Error ? error.stack : String(error)); exitCode = 1;
} finally {
  window?.destroy();
  if (resolve(dirname(profile)) !== resolve(tmpdir()) || !basename(profile).startsWith("lexorder-chronology-keyboard-")) throw new Error("Unsafe test cleanup target");
  try { rmSync(profile, { recursive: true, force: true }); }
  catch { console.warn("Profile cleanup deferred until process exit: " + profile); }
  finally { app.exit(exitCode); }
}
});
