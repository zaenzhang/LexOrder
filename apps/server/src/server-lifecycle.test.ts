import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backOfficeTestConfig } from "./back-office/config.test-support.js";
import { readEigenweltConnection, writeEigenweltConnection } from "./eigenwelt-connection-store.js";
import { startServer, type StartedServer } from "./server.js";
import { getLexorderEngineRuntime } from "./lexorder/engine/runtime.js";

for (const readOnly of [false, true]) test(`server shutdown releases a ${readOnly ? "read-only" : "writable"} profile for restart and immediate deletion`, async () => {
  const root = await mkdtemp(join(tmpdir(), "legalwork-server-lifecycle-"));
  const config = backOfficeTestConfig(root, { readOnly });
  const environment = {
    EIGENWELT_PLATFORM_URL: "https://synthetic.example.test",
    LEGALWORK_RUNTIME_DB: join(root, "runtime.sqlite"), LEGALWORK_DATA_DIR: join(root, "data"),
    LEGALWORK_PROJECTS_DIR: join(root, "projects"), LEGALWORK_TOKEN_STORE: join(root, "tokens.json"),
    LEGALWORK_STORAGE_STORE: join(root, "storage.json"),
  };
  const previous = new Map(Object.keys(environment).map(name => [name, process.env[name]]));
  Object.assign(process.env, environment);
  let server: StartedServer | undefined;
  try {
    await writeEigenweltConnection(config, { platformURL: "https://synthetic.example.test" });
    for (let iteration = 0; iteration < 2; iteration++) {
      server = await startServer(config);
      expect((await fetch(`http://127.0.0.1:${server.port}/health`)).status).toBe(200);
      expect((await readEigenweltConnection(config)).platformURL).toBe("https://synthetic.example.test");
      await getLexorderEngineRuntime(config).registerCase("synthetic");
      await Promise.all([server.stop(), server.stop()]);
      server = undefined;
    }
  } finally {
    await server?.stop();
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
  // No GC, delay or deletion retries: stop() is the storage ownership boundary.
  await rm(root, { recursive: true, force: true });
});
