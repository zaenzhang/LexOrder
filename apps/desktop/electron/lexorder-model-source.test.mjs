import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DEFAULT_MODEL_MIRROR, lexorderModelFetch } from "./lexorder-model-source.mjs";

test("the default mirror matches the shared model-source type", async () => {
  const shared = await readFile(new URL("../../../packages/types/src/lexorder-model-source.ts", import.meta.url), "utf8");
  assert.ok(shared.includes(`DEFAULT_MODEL_MIRROR = ${JSON.stringify(DEFAULT_MODEL_MIRROR)};`));
});

test("speech downloads follow the saved model source without the server bundle", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "lexorder-model-source-"));
  try {
    const configPath = path.join(directory, "server.json");
    const save = (source) => mkdir(path.join(directory, "lexorder"), { recursive: true })
      .then(() => writeFile(path.join(directory, "lexorder", "model-source.json"), JSON.stringify(source)));
    const requested = [];
    const download = lexorderModelFetch({ configPath }, async (url) => { requested.push(url); return new Response("network"); });
    const url = "https://huggingface.co/csukuangfj/vad/resolve/abc/silero_vad.onnx";
    const init = { signal: new AbortController().signal };

    await download(url, init);
    await save({ mode: "mirror", mirror: "hf-mirror.example/", directory: "" });
    await download(url, init);
    assert.deepEqual(requested, [url, "https://hf-mirror.example/csukuangfj/vad/resolve/abc/silero_vad.onnx"]);

    const local = path.join(directory, "models");
    await save({ mode: "local", mirror: DEFAULT_MODEL_MIRROR, directory: local });
    await assert.rejects(download(url, init), { message: "Local model file missing: csukuangfj/vad/resolve/abc/silero_vad.onnx" });
    await mkdir(local, { recursive: true });
    await writeFile(path.join(local, "silero_vad.onnx"), "local model");
    assert.equal(await (await download(url, init)).text(), "local model");
    assert.equal(requested.length, 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
