import { afterAll } from "bun:test";
import { Window } from "happy-dom";

// Rendered component imports (including DOMPurify) require a browser document.
const window = new Window({ url: "https://synthetic.invalid" });
window.document.write("<!doctype html><html><head></head><body></body></html>");
const values = {
  window, document: window.document, navigator: window.navigator, localStorage: window.localStorage,
  HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node,
  HTMLInputElement: window.HTMLInputElement, HTMLButtonElement: window.HTMLButtonElement,
  Document: window.Document, DocumentFragment: window.DocumentFragment, Text: window.Text,
  SVGElement: window.SVGElement, ShadowRoot: window.ShadowRoot, NodeFilter: window.NodeFilter,
  Event: window.Event, MouseEvent: window.MouseEvent, CustomEvent: window.CustomEvent,
  FocusEvent: window.FocusEvent, InputEvent: window.InputEvent, KeyboardEvent: window.KeyboardEvent, PointerEvent: window.PointerEvent,
  ResizeObserver: window.ResizeObserver, requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true,
  MutationObserver: window.MutationObserver, getComputedStyle: window.getComputedStyle.bind(window),
};
const previous = new Map(Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, configurable: true });
afterAll(() => {
  for (const [key, descriptor] of previous) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});
