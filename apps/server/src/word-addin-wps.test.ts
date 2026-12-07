import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OfficeConnectionService } from "./office-connection.js";
import type { ServerConfig } from "./types.js";
import { handleWordAddinRequest } from "./word-addin.js";

const roots: string[] = [];
const origin = "https://localhost:47443";
const wordPage = "<!doctype html><title>Synthetic Word pane</title>";
const wpsIndex = '<!doctype html><title>Synthetic WPS host</title><script src="main.js"></script>';

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-wps-host-"));
  roots.push(root);
  const dist = join(root, "dist-word-addin");
  await mkdir(join(dist, "wps", "assets"), { recursive: true });
  await mkdir(join(dist, "assets"), { recursive: true });
  const files = [
    { path: "taskpane.html", content: wordPage },
    { path: "assets/word-a1.js", content: "/* synthetic Word asset */" },
    { path: "wps/index.html", content: wpsIndex },
    { path: "wps/main.js", content: "/* synthetic WPS bootstrap */" },
    { path: "wps/ribbon.xml", content: '<customUI onLoad="LexorderOnLoad" />' },
    { path: "wps/taskpane.html", content: "<!doctype html><title>Synthetic WPS pane</title>" },
    { path: "wps/assets/wps-a1.js", content: "/* synthetic WPS asset */" },
  ];
  for (const file of files) await writeFile(join(dist, file.path), file.content);
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0,
    token: "synthetic-client-token", hostToken: "synthetic-host-token",
    configPath: join(root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: true,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli",
    logFormat: "json", logRequests: false,
    wordAddin: { enabled: true, port: 47443, distPath: dist },
  };
  const connection = new OfficeConnectionService("synthetic-office-installation");
  async function get(path: string) {
    const url = new URL(path, origin);
    const response = await handleWordAddinRequest({
      request: new Request(url), url, config, connection,
    });
    if (!response) throw new Error(`Add-in request was not handled: ${path}`);
    return response;
  }
  return { dist, files, get };
}

test("WPS root and explicit index serve the WPS host instead of the Word fallback", async () => {
  const { get } = await fixture();
  for (const path of ["/word-addin/wps/", "/word-addin/wps/index.html"]) {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(wpsIndex);
  }
});

test("WPS root without a trailing slash redirects so native relative URLs stay in WPS", async () => {
  const { get } = await fixture();
  const response = await get("/word-addin/wps");
  expect([301, 302, 307, 308]).toContain(response.status);
  const location = response.headers.get("location");
  if (!location) throw new Error("WPS root redirect is missing Location");
  const target = new URL(location, origin + "/word-addin/wps");
  expect(target.href).toBe(origin + "/word-addin/wps/");
  expect(new URL("taskpane.html", target).pathname).toBe("/word-addin/wps/taskpane.html");
});

test("WPS scripts, ribbon, React entry and nested assets keep their real contents and MIME types", async () => {
  const { files, get } = await fixture();
  for (const [path, contentType] of [
    ["wps/main.js", "text/javascript; charset=utf-8"],
    ["wps/ribbon.xml", "application/xml; charset=utf-8"],
    ["wps/taskpane.html", "text/html; charset=utf-8"],
    ["wps/assets/wps-a1.js", "text/javascript; charset=utf-8"],
  ]) {
    const file = files.find((entry) => entry.path === path);
    if (!file) throw new Error(`Fixture is missing ${path}`);
    const response = await get("/word-addin/" + path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(contentType);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(await response.text()).toBe(file.content);
  }
});

test("missing WPS entries and assets remain 404 instead of becoming the Word pane", async () => {
  const { dist, get } = await fixture();
  for (const path of ["/word-addin/wps/missing.js", "/word-addin/wps/missing", "/word-addin/wps/missing/"]) {
    expect((await get(path)).status).toBe(404);
  }
  await rm(join(dist, "wps", "index.html"));
  expect((await get("/word-addin/wps/")).status).toBe(404);
});

test("adding WPS preserves the Word redirector, real pane, assets and deep-link fallback", async () => {
  const { get } = await fixture();
  const redirector = await get("/word-addin/taskpane.html");
  expect(redirector.status).toBe(200);
  expect(redirector.headers.get("cache-control")).toBe("public, max-age=2592000");
  for (const path of ["/word-addin/app.html", "/word-addin/some/deep/route"]) {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(wordPage);
  }
  const asset = await get("/word-addin/assets/word-a1.js");
  expect(asset.status).toBe(200);
  expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect(await asset.text()).toBe("/* synthetic Word asset */");
});

test("WPS resources alone do not satisfy the shared Word bundle prerequisite", async () => {
  const { dist, get } = await fixture();
  await rm(join(dist, "taskpane.html"));
  const response = await get("/word-addin/wps/");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: "word_addin_bundle_missing" });
});
