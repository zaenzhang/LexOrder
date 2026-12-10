import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readWpsAddinStatus } from "./wps-addin-status.mjs";

const taskpane = '<script type="module" src="/word-addin/wps/assets/pane.js?v=1"></script><link href="./assets/pane.css" rel="stylesheet"><link rel="modulepreload" href="assets/shared.js">';
const files = new Map([
  ["index.html", '<script src="./main.js"></script>'],
  ["main.js", "/* synthetic WPS bootstrap */"],
  ["ribbon.xml", '<customUI onLoad="LexorderOnLoad" />'],
  ["taskpane.html", taskpane],
  ["assets/pane.js", "/* synthetic WPS pane */"],
  ["assets/pane.css", "/* synthetic WPS style */"],
  ["assets/shared.js", "/* synthetic shared module */"],
]);
const running = { listenerRunning: true, port: 3277 };

/** @param {(directory: string) => Promise<void>} run */
async function withDirectory(run) {
  const directory = await mkdtemp(path.join(tmpdir(), "lexorder-wps-status-"));
  try { await run(directory); }
  finally {
    const target = path.resolve(directory), temporary = path.resolve(tmpdir()) + path.sep;
    assert.ok(target.startsWith(temporary) && path.basename(target).startsWith("lexorder-wps-status-"));
    await rm(target, { recursive: true, force: true });
  }
}

/** @param {string} directory */
async function writeBundle(directory) {
  await mkdir(path.join(directory, "wps", "assets"), { recursive: true });
  for (const [file, content] of files) await writeFile(path.join(directory, "wps", file), content);
}

test("Word resources and an active listener do not claim WPS resources, installation or document connection", () => {
  const status = readWpsAddinStatus(null, { listenerRunning: true, port: 3277 }, "win32");
  assert.equal(status.paneBundlePresent, false);
  assert.equal(status.taskpaneUrl, null);
  assert.equal(status.installation, "unverified");
  assert.equal(status.documentConnection, "unverified");
});

test("Word resources and a lone WPS registration page do not claim a deployed WPS pane", async () => {
  await withDirectory(async directory => {
    await writeFile(path.join(directory, "taskpane.html"), "synthetic Word page");
    assert.equal(readWpsAddinStatus(directory, running).taskpaneUrl, null);
    await mkdir(path.join(directory, "wps"));
    await writeFile(path.join(directory, "wps", "index.html"), files.get("index.html"));
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, false);
    assert.equal(readWpsAddinStatus(directory, running).taskpaneUrl, null);
  });
});

test("all four native WPS deployment files are required", async () => {
  await withDirectory(async directory => {
    await writeBundle(directory);
    for (const file of ["index.html", "main.js", "ribbon.xml", "taskpane.html"]) {
      await rm(path.join(directory, "wps", file));
      assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, false, file);
      await writeFile(path.join(directory, "wps", file), files.get(file));
    }
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, true);
  });
});

test("missing directly referenced local scripts, styles and preloaded modules are not deployed", async () => {
  await withDirectory(async directory => {
    await writeBundle(directory);
    for (const file of ["assets/pane.js", "assets/pane.css", "assets/shared.js"]) {
      await rm(path.join(directory, "wps", file));
      const status = readWpsAddinStatus(directory, running);
      assert.equal(status.paneBundlePresent, false, file);
      assert.equal(status.taskpaneUrl, null, file);
      await writeFile(path.join(directory, "wps", file), files.get(file));
    }
  });
});

test("a placeholder pane without its local entry script is not a built WPS bundle", async () => {
  await withDirectory(async directory => {
    await writeBundle(directory);
    await writeFile(path.join(directory, "wps", "taskpane.html"), "<div>Incomplete deployment</div>");
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, false);
  });
});

test("local references resolve under the served directory; remote assets are not fetched", async () => {
  await withDirectory(async directory => {
    await writeBundle(directory);
    await writeFile(path.join(directory, "wps", "taskpane.html"), taskpane + '<script src="https://cdn.example.invalid/optional.js"></script><link rel="stylesheet" href="https://cdn.example.invalid/optional.css">');
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, true);
    await writeFile(path.join(directory, "wps", "taskpane.html"), taskpane + '<script src="/outside.js"></script>');
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, false);
    await writeFile(path.join(directory, "wps", "taskpane.html"), taskpane + '<script src="/word-addin/%2e%2e%5coutside.js"></script>');
    assert.equal(readWpsAddinStatus(directory, running).paneBundlePresent, false);
  });
});

test("the complete WPS bundle and running service expose a page without claiming native installation or document connection", async () => {
  await withDirectory(async directory => {
    await writeBundle(directory);
    const stopped = readWpsAddinStatus(directory, { listenerRunning: false, port: 3277 });
    assert.equal(stopped.paneBundlePresent, true);
    assert.equal(stopped.taskpaneUrl, null);
    const status = readWpsAddinStatus(directory, running);
    assert.equal(status.taskpaneUrl, "https://localhost:3277/word-addin/wps/");
    assert.equal(status.installation, "unverified");
    assert.equal(status.documentConnection, "unverified");
  });
});

test("files the packaged build keeps only in app-dist (app-dist-shared.json) still count as deployed", async () => {
  await withDirectory(async directory => {
    const pane = path.join(directory, "word-addin-dist"), app = path.join(directory, "app-dist");
    await writeBundle(pane);
    const moved = ["wps/main.js", "wps/assets/shared.js"];
    for (const file of moved) {
      await mkdir(path.dirname(path.join(app, file)), { recursive: true });
      await writeFile(path.join(app, file), files.get(file.slice("wps/".length)));
      await rm(path.join(pane, file));
    }
    assert.equal(readWpsAddinStatus(pane, running).paneBundlePresent, false);
    await writeFile(path.join(pane, "app-dist-shared.json"), JSON.stringify({ version: 1, files: moved }));
    assert.equal(readWpsAddinStatus(pane, running).paneBundlePresent, true);
    await rm(path.join(app, "wps", "assets", "shared.js"));
    assert.equal(readWpsAddinStatus(pane, running).paneBundlePresent, false);
  });
});
