import "./fixtures/browser-dom";
import { afterEach, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Window } from "happy-dom";

const { act, lazy, Suspense, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { CaseToolWorkspaceMotion } = await import("../src/lexorder/case-tool-workspace-motion");
const { Dialog, DialogContent, DialogTitle } = await import("../src/components/ui/dialog");
const { Popover, PopoverTrigger, PopoverContent } = await import("../src/components/ui/popover");
const { DocumentPane } = await import("../src/react-app/domains/session/panel/document-pane");
const { surfaceMotionGroup, surfaceMotionItem } = await import("../src/react-app/design-system/surface-motion");
const { TaskSuggestionCard } = await import("../src/components/chat/task-suggestion-card");
const css = await readFile(new URL("../src/lexorder/case-tool-workspace-motion.css", import.meta.url), "utf8");
const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
const tokens = ":root { --lw-duration-enter: 420ms; --lw-ease-out: cubic-bezier(0.16, 1, 0.3, 1); }";

test("the shared entrance is synchronous, has no interaction delay or lasting transform, and obeys OS and root motion preferences", async () => {
  for (const preference of ["no-preference", "reduce"]) {
    for (const choice of ["system", "reduce", "off"]) {
      const scene = new Window({ settings: { device: { prefersReducedMotion: preference } } });
      cleanups.push(() => scene.happyDOM.close());
      if (choice !== "system") scene.document.documentElement.dataset.motion = choice;
      const style = scene.document.createElement("style"); style.textContent = tokens + css; scene.document.head.append(style);
      const element = scene.document.createElement("div"); element.setAttribute("data-case-tool-arrival", ""); scene.document.body.append(element);
      expect(scene.getComputedStyle(element).animationName).toBe("none");
      element.setAttribute("data-active", "");
      const computed = scene.getComputedStyle(element);
      const moving = preference === "no-preference" && choice === "system";
      expect(computed.animationName).toBe(moving ? "lw-surface-enter" : "none");
      expect(computed.transform).toBe("none"); expect(computed.opacity).toBe("1");
      if (moving) {
        expect(computed.animationDuration).toBe("420ms"); expect(computed.animationFillMode).toBe("backwards");
        expect(computed.animationTimingFunction.replaceAll(" ", "")).toBe("cubic-bezier(0.16,1,0.3,1)");
        expect(computed.animationDelay).toBe("0s");
      }
    }
  }
});

async function rootScene() {
  const host = document.createElement("div"), style = document.createElement("style");
  style.textContent = tokens + css; document.head.append(style); document.body.append(host);
  const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); style.remove(); });
  return { host, root };
}
function Draft({ active }: { active: boolean }) {
  const [note, setNote] = useState("未保存的合成备注"), [clicks, setClicks] = useState(0), [open, setOpen] = useState(false);
  return <CaseToolWorkspaceMotion active={active}>
    <textarea aria-label="合成备注" value={note} onChange={event => setNote(event.target.value)} />
    <button onClick={() => setClicks(value => value + 1)}>立即操作</button><output>{clicks}</output>
    <button onClick={() => setOpen(true)}>打开对话框</button>
    <Popover><PopoverTrigger render={<button>打开浮层</button>} /><PopoverContent>合成浮层</PopoverContent></Popover>
    <Dialog open={active && open} onOpenChange={setOpen}><DialogContent keepMounted finalFocus={false}>
      <DialogTitle>合成弹窗</DialogTitle><button onClick={() => setOpen(false)}>关闭合成弹窗</button>
    </DialogContent></Dialog>
  </CaseToolWorkspaceMotion>;
}
function required<T extends Element>(element: T | null, label: string): T {
  if (!element) throw new Error("Missing synthetic control: " + label);
  return element;
}

test("rapid deactivation and re-entry cancel and restart only the appearance while keeping the same draft DOM and immediate click behavior", async () => {
  const { root } = await rootScene(), destination = document.createElement("div"); document.body.append(destination);
  cleanups.push(() => destination.remove());
  const render = async (active: boolean) => act(async () => root.render(<DocumentPane destination={active ? destination : null}><Draft active={active} /></DocumentPane>));
  await render(true);
  const arrival = required(destination.querySelector<HTMLElement>("[data-case-tool-arrival]"), "arrival"), note = required(arrival.querySelector("textarea"), "note");
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
  if (!setter) throw new Error("Missing native textarea setter");
  const mutations: MutationRecord[] = [], observer = new MutationObserver(records => mutations.push(...records));
  observer.observe(arrival, { attributes: true, attributeFilter: ["data-active"] }); cleanups.push(() => observer.disconnect());
  await act(async () => {
    setter.call(note, "保留新的合成未保存内容"); note.dispatchEvent(new Event("input", { bubbles: true }));
    required(arrival.querySelector("button"), "immediate action").click();
  });
  expect(arrival.querySelector("output")?.textContent).toBe("1"); expect(note.value).toBe("保留新的合成未保存内容");
  expect(getComputedStyle(arrival).animationName).toBe("lw-surface-enter");
  await render(true); await new Promise(resolve => setTimeout(resolve, 0));
  expect(mutations).toHaveLength(0);
  for (let index = 0; index < 3; index++) {
    await render(false); expect(arrival.isConnected).toBe(false); expect(arrival.hasAttribute("data-active")).toBe(false);
    await render(true); expect(destination.querySelector("[data-case-tool-arrival]")).toBe(arrival);
    expect(arrival.querySelector("textarea")).toBe(note); expect(note.value).toBe("保留新的合成未保存内容");
    expect(getComputedStyle(arrival).animationName).toBe("lw-surface-enter");
  }
  await new Promise(resolve => setTimeout(resolve, 0)); expect(mutations).toHaveLength(6);
});

test("lazy tool loading does not consume an entrance on its placeholder or reveal the retained content before the stylesheet applies", async () => {
  const { host, root } = await rootScene();
  let release: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const Tool = lazy(async () => { await pending; return { default: () => <input defaultValue="合成已载入工具" /> }; });
  await act(async () => root.render(<Suspense fallback={<p>正在载入</p>}><CaseToolWorkspaceMotion active><Tool /></CaseToolWorkspaceMotion></Suspense>));
  expect(host.textContent).toBe("正在载入"); expect(host.querySelector("[data-case-tool-arrival]")).toBeNull();
  await act(async () => { if (!release) throw new Error("Missing synthetic lazy loader"); release(); await pending; });
  const arrival = required(host.querySelector<HTMLElement>("[data-case-tool-arrival]"), "loaded arrival");
  expect(getComputedStyle(arrival).animationName).toBe("lw-surface-enter"); expect(arrival.querySelector("input")?.value).toBe("合成已载入工具");
});

test("dialogs and popovers opened during entrance retain their existing body portals instead of the transformed content as a containing block", async () => {
  const { host, root } = await rootScene();
  await act(async () => root.render(<Draft active />));
  const arrival = required(host.querySelector<HTMLElement>("[data-case-tool-arrival]"), "arrival");
  const button = required([...arrival.querySelectorAll("button")].find(button => button.textContent === "打开对话框") ?? null, "open dialog");
  await act(async () => button.click());
  const dialog = required(document.querySelector<HTMLElement>('[data-slot="dialog-content"][data-open]'), "body dialog");
  expect(document.body.contains(dialog)).toBe(true); expect(arrival.contains(dialog)).toBe(false);
  expect(dialog.closest("[data-case-tool-arrival]")).toBeNull();
  await act(async () => required(dialog.querySelector("button"), "close dialog").click());
  const trigger = required([...arrival.querySelectorAll("button")].find(button => button.textContent === "打开浮层") ?? null, "open popover");
  await act(async () => trigger.click());
  const popover = required(document.querySelector<HTMLElement>('[data-slot="popover-content"][data-open]'), "body popover");
  expect(document.body.contains(popover)).toBe(true); expect(arrival.contains(popover)).toBe(false);
  expect(popover.closest("[data-case-tool-arrival]")).toBeNull();
  expect(getComputedStyle(arrival).animationName).toBe("lw-surface-enter");
});

test("Home-style items replace the page translation, keep existing hover transforms, cap their stagger, and respect reduced motion", async () => {
  expect(css.includes("from { opacity: 0; translate: 0 12px; }")).toBe(true);
  for (const preference of ["no-preference", "reduce"]) {
    const scene = new Window({ settings: { device: { prefersReducedMotion: preference } } });
    cleanups.push(() => scene.happyDOM.close());
    const style = scene.document.createElement("style"); style.textContent = tokens + css; scene.document.head.append(style);
    const arrival = scene.document.createElement("div"), group = scene.document.createElement("div");
    arrival.setAttribute("data-case-tool-arrival", ""); arrival.setAttribute("data-active", "");
    group.setAttribute("data-surface-motion-group", surfaceMotionGroup["data-surface-motion-group"]);
    arrival.append(group); scene.document.body.append(arrival);
    for (let index = 0; index < 12; index++) {
      const item = scene.document.createElement("button"), props = surfaceMotionItem(index);
      item.setAttribute("data-surface-motion-item", props["data-surface-motion-item"]);
      item.style.animationDelay = props.style.animationDelay; item.style.transform = "translateY(-2px)"; group.append(item);
      const computed = scene.getComputedStyle(item);
      expect(computed.animationName).toBe(preference === "reduce" ? "none" : "lw-surface-item-enter");
      expect(computed.animationDelay).toBe(`${Math.min(index, 4) * 75}ms`);
      expect(computed.transform).toBe("translateY(-2px)"); expect(computed.translate).toBe("none");
      if (preference === "no-preference") expect(computed.animationDuration).toBe("420ms");
    }
    expect(scene.getComputedStyle(arrival).animationName).toBe("none");
  }
});

test("the original Home card stays clickable during its stagger and stable refetches or input renders do not replay arrival", async () => {
  const { root, host } = await rootScene(); let clicks = 0;
  const render = async (version: string, active = true) => act(async () => root.render(<CaseToolWorkspaceMotion active={active}>
    <div {...surfaceMotionGroup}><TaskSuggestionCard entranceIndex={6} kind="grid" title="合成卡片" description={version} onClick={() => { clicks++; }} /></div>
  </CaseToolWorkspaceMotion>));
  await render("合成初次载入");
  const card = required(host.querySelector<HTMLElement>('[data-surface-motion-item]'), "Home card"), mutations: MutationRecord[] = [];
  const observer = new MutationObserver(records => mutations.push(...records));
  observer.observe(card, { attributes: true, attributeFilter: ["style", "data-surface-motion-item"] });
  cleanups.push(() => observer.disconnect());
  await act(async () => card.click()); expect(clicks).toBe(1);
  expect(card.classList.contains("lw-task-card")).toBe(true); expect(card.style.animationDelay).toBe("300ms");
  await render("合成重新读取"); await render("合成普通输入"); await new Promise(resolve => setTimeout(resolve, 0));
  expect(host.querySelector('[data-surface-motion-item]') === card).toBe(true); expect(mutations.length).toBe(0);
  await render("合成返回", false); expect(getComputedStyle(card).animationName).toBe("none");
  await render("合成返回"); expect(getComputedStyle(card).animationName).toBe("lw-surface-item-enter");
});
