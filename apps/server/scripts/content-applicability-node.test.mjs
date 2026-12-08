import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const serverDirectory = fileURLToPath(new URL("../", import.meta.url));

test("native Node loads the bundled applicability leaf, skill consumers and complete server entry without binding or external I/O", async () => {
  const profile = await mkdtemp(join(tmpdir(), "lexorder-content-node-"));
  try {
    const script = `
      import assert from "node:assert/strict";
      import { Server, Socket } from "node:net";
      let networkAttempts = 0;
      const forbidden = () => { networkAttempts++; throw new Error("Synthetic import must not listen or access a service"); };
      Server.prototype.listen = forbidden;
      Socket.prototype.connect = forbidden;
      globalThis.fetch = forbidden;
      const taxonomy = await import("./dist/content-applicability.js");
      assert.deepEqual(taxonomy.resolveContentApplicability({ tags: ["jurisdiction:GB-EAW", "US-FED"] }), { kind: "jurisdictions", codes: ["GB-EW", "US-FED"] });
      assert.equal(taxonomy.resolveContentApplicability({ tags: ["de", "zh-Hans"] }).kind, "unspecified");
      assert.equal(taxonomy.skillContentApplicability({ contentDigest: "4defd4daa82ec535c55ad045699786e0a2650f9e5e02f5809340308ea03ba2e2" }).kind, "general");
      assert.equal(typeof (await import("./dist/skills.js")).listSkills, "function");
      assert.equal(typeof (await import("./dist/firm-hub.js")).firmHubSkills, "function");
      assert.equal(typeof (await import("./dist/lexorder/skills-install.js")).listLexorderSkillCatalog, "function");
      const server = await import("./dist/index.js");
      assert.equal(typeof server.startEmbeddedServer, "function");
      assert.equal(typeof server.startServer, "function");
      assert.equal(networkAttempts, 0);
      console.log("native Node: taxonomy, skills, firm hub, catalog and full server entry loaded; 0 network/listen attempts");
    `;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: serverDirectory, encoding: "utf8", timeout: 30_000,
      env: { ...process.env, LEGALWORK_SERVER_CONFIG: join(profile, "server.json"), LEGALWORK_ENGINE_STORAGE_DIR: join(profile, "engine"), XDG_CONFIG_HOME: join(profile, "config"), APPDATA: join(profile, "appdata"), LOCALAPPDATA: join(profile, "localappdata"), LEGALWORK_TOKEN: "synthetic", LEGALWORK_HOST_TOKEN: "synthetic-host" },
    });
    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /full server entry loaded; 0 network\/listen attempts/);
    assert.deepEqual(await readdir(profile), [], "Import must not create profile, project or service data");
  } finally { await rm(profile, { recursive: true, force: true }); }
});
