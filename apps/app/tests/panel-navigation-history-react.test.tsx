import { afterAll, afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";

const dom = new Window({ url: "http://panel-history.test/workspace/a/tools/chronology" });
const restores: (() => void)[] = [];
for (const [name, value] of Object.entries({ window: dom, document: dom.document, navigator: dom.navigator, localStorage: dom.localStorage, HTMLElement: dom.HTMLElement,
  Node: dom.Node, Element: dom.Element, Event: dom.Event, MouseEvent: dom.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true })) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  restores.push(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
}
const { act, StrictMode, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { BrowserRouter, useNavigate } = await import("react-router-dom");
const { usePanelNavigationHistory } = await import("../src/react-app/shell/use-panel-navigation-history");
const { usePanelTabStore } = await import("../src/react-app/domains/session/panel/panel-tab-store");
const scope = "workspace:receipt-history";
const file = (id: string) => ({ id, type: "artifact", label: id, value: id + ".docx", preview: "word" } satisfies Parameters<ReturnType<typeof usePanelTabStore.getState>["openTab"]>[1]);
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const stop of cleanup.splice(0)) await stop(); usePanelTabStore.setState({ sessions: {}, opening: {} }); });
afterAll(async () => { await dom.happyDOM.close(); for (const restore of restores.reverse()) restore(); });
const active = () => usePanelTabStore.getState().sessions[scope]?.activeTabId;
function Harness({ initiallyOpen = true }: { initiallyOpen?: boolean }) {
  const [visible, setVisible] = useState(initiallyOpen), navigate = useNavigate();
  usePanelNavigationHistory(visible ? scope : null);
  return <div>
    <button onClick={() => { const selected = active(); if (selected) usePanelTabStore.getState().closeTab(scope, selected); setVisible(false); }}>Close artifact</button>
    {["Adopted", "Draft"].map(id => <button key={id} onClick={() => { usePanelTabStore.getState().openTab(scope, file(id)); setVisible(true); }}>{id} receipt</button>)}
    <button onClick={() => navigate("/workspace/a/tools/chronology?restored=1", { state: { panelNavigation: { scope, paneId: "main", tab: file("Adopted") } } })}>Restore history destination</button>
  </div>;
}
async function step(action: () => void) { await act(async () => { action(); await Promise.resolve(); }); }
async function click(container: HTMLElement, label: string) {
  const target = Array.from(container.querySelectorAll("button")).find(button => button.textContent === label);
  if (!target) throw new Error("Missing fixture control " + label);
  await step(() => target.click());
}
async function fixture(initiallyOpen = true, saved?: string) {
  window.history.replaceState({ key: "initial", usr: saved ? { panelNavigation: { scope, paneId: "main", tab: file(saved) } } : null }, "", "/workspace/a/tools/chronology");
  usePanelTabStore.getState().openTab(scope, file("Adopted"));
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  await step(() => root.render(<StrictMode><BrowserRouter><Harness initiallyOpen={initiallyOpen} /></BrowserRouter></StrictMode>));
  cleanup.push(async () => { await step(() => root.unmount()); container.remove(); });
  return container;
}

test("reopening the viewer from another receipt on the same route keeps the explicitly opened artifact", async () => {
  const container = await fixture();
  expect(window.history.state.usr.panelNavigation.tab.id).toBe("Adopted");
  for (const id of ["Draft", "Adopted", "Draft"]) {
    await click(container, "Close artifact");
    await click(container, id + " receipt");
    expect(active()).toBe(id);
    expect(window.history.state.usr.panelNavigation.tab.id).toBe(id);
  }
});
test("an initially closed viewer does not restore an old receipt over the first explicit open", async () => {
  const container = await fixture(false, "Adopted");
  await click(container, "Draft receipt");
  expect(active()).toBe("Draft");
});
test("an actual route history destination still restores its saved artifact", async () => {
  const container = await fixture();
  await click(container, "Draft receipt"); expect(active()).toBe("Draft");
  await click(container, "Restore history destination"); expect(active()).toBe("Adopted");
});
