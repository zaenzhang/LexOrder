import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../src/lexorder/wps-addin/manifest/main.js", import.meta.url), "utf8");
const addinUrl = "https://localhost:47443/word-addin/wps/";
const taskpaneUrl = addinUrl + "taskpane.html";

type NativeDocument = { FullName: string; Name: string; live: boolean };
type NativePane = {
  ID: number;
  Visible: boolean;
  navigations: string[];
  Navigate: (url: string) => void;
  Delete: () => void;
};

function fixture() {
  const panes = new Map<number, NativePane>();
  const created: Array<{ url: string; title: string; pane: NativePane }> = [];
  const alerts: string[] = [];
  const first: NativeDocument = { FullName: "/synthetic/matter/first.docx", Name: "first.docx", live: true };
  const app = {
    ActiveDocument: first,
    IsObjectValid: (doc: NativeDocument) => doc.live,
    CreateTaskPane(url: string, title: string): NativePane {
      const id = created.length + 1;
      const pane: NativePane = {
        ID: id, Visible: false, navigations: [],
        Navigate(nextUrl) { this.navigations.push(nextUrl); },
        Delete() { panes.delete(id); },
      };
      panes.set(id, pane);
      created.push({ url, title, pane });
      return pane;
    },
    GetTaskPane: (id: number) => panes.get(id),
  };
  const window: {
    Application: typeof app;
    location: { href: string };
    alert: (message: string) => void;
    LexorderOpenTaskPane?: () => boolean;
    LexorderOpenTaskPaneFromHost?: (params: unknown) => boolean;
  } = {
    Application: app,
    location: { href: addinUrl },
    alert: (message) => alerts.push(message),
  };
  runInNewContext(script, { window, URL });
  if (!window.LexorderOpenTaskPane || !window.LexorderOpenTaskPaneFromHost) {
    throw new Error("WPS bootstrap did not register its native callbacks");
  }
  function paneAt(index: number) {
    const entry = created[index];
    if (!entry) throw new Error(`Native pane ${index} was not created`);
    return entry.pane;
  }
  return {
    app, first, created, panes, alerts, paneAt,
    open: window.LexorderOpenTaskPane,
    handoff: window.LexorderOpenTaskPaneFromHost,
  };
}

test("the public WPS Ribbon callback reuses the current document pane without navigating or credentials", () => {
  const host = fixture();
  expect(host.open()).toBe(true);
  expect(host.open()).toBe(true);
  expect(host.created).toHaveLength(1);
  expect(host.created[0]?.url).toBe(taskpaneUrl);
  expect(host.created[0]?.title).toBe("律迹");
  expect(host.paneAt(0).Visible).toBe(true);
  expect(host.paneAt(0).navigations).toEqual([]);
  expect(host.alerts).toEqual([]);
});

test("switching WPS documents hides other panes and reopening a document preserves its pane", () => {
  const host = fixture();
  expect(host.open()).toBe(true);
  host.app.ActiveDocument = { FullName: "/synthetic/matter/second.docx", Name: "second.docx", live: true };
  expect(host.open()).toBe(true);
  expect(host.created).toHaveLength(2);
  expect(host.paneAt(0).Visible).toBe(false);
  expect(host.paneAt(1).Visible).toBe(true);
  host.app.ActiveDocument = host.first;
  expect(host.open()).toBe(true);
  expect(host.created).toHaveLength(2);
  expect(host.paneAt(0).Visible).toBe(true);
  expect(host.paneAt(1).Visible).toBe(false);
  expect(host.paneAt(0).navigations).toEqual([]);
});

test("a same-origin trusted handoff reconnects the existing pane with its credential only in the fragment", () => {
  const host = fixture();
  expect(host.open()).toBe(true);
  const launch = "a".repeat(64);
  const url = `${taskpaneUrl}#office_launch=${launch}`;
  expect(host.handoff(JSON.stringify({ taskpaneUrl: url }))).toBe(true);
  expect(host.created).toHaveLength(1);
  expect(host.paneAt(0).navigations).toEqual([url]);
  const navigation = new URL(host.paneAt(0).navigations[0] ?? "");
  expect(navigation.search).toBe("");
  expect(new URLSearchParams(navigation.hash.slice(1)).get("office_launch")).toBe(launch);
  expect(host.open()).toBe(true);
  expect(host.paneAt(0).navigations).toHaveLength(1);
  expect(host.alerts).toEqual([]);
});

test("trusted handoff rejects other origins, paths, query credentials and malformed input without opening panes", () => {
  const host = fixture();
  const secret = "b".repeat(64);
  const invalid = [
    { taskpaneUrl: `https://other.invalid/word-addin/wps/taskpane.html#office_launch=${secret}` },
    { taskpaneUrl: `https://localhost:47444/word-addin/wps/taskpane.html#office_launch=${secret}` },
    { taskpaneUrl: `http://localhost:47443/word-addin/wps/taskpane.html#office_launch=${secret}` },
    { taskpaneUrl: `https://localhost:47443/word-addin/taskpane.html#office_launch=${secret}` },
    { taskpaneUrl: `${taskpaneUrl}?office_launch=${secret}` },
    { taskpaneUrl: `https://user:password@localhost:47443/word-addin/wps/taskpane.html#office_launch=${secret}` },
    { taskpaneUrl: "file:///synthetic/taskpane.html" },
    { taskpaneUrl: 17 }, null, "{invalid-json",
  ];
  for (const input of invalid) expect(host.handoff(input)).toBe(false);
  expect(host.created).toHaveLength(0);
  expect(host.alerts).toHaveLength(invalid.length);
  expect(host.alerts.every((message) => !message.includes(secret) && !message.includes("password"))).toBe(true);
});

test("closed-document WPS panes are removed before a new document pane is opened", () => {
  const host = fixture();
  expect(host.open()).toBe(true);
  host.first.live = false;
  host.app.ActiveDocument = { FullName: "/synthetic/matter/next.docx", Name: "next.docx", live: true };
  expect(host.open()).toBe(true);
  expect(host.created).toHaveLength(2);
  expect(host.panes.has(host.paneAt(0).ID)).toBe(false);
  expect(host.paneAt(1).Visible).toBe(true);
});
