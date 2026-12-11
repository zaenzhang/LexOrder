import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { backOfficeTestConfig } from "../../back-office/config.test-support.js";
import { OAuthVault, oauthVaultPath } from "../../file-storage/oauth/vault.js";
import { closeRuntimeProfileStorage } from "../../runtime-storage-lifecycle.js";
import { createMailAccounts } from "./accounts.js";
import { closeLexorderMailMcp, lexorderMailMcpDefinitions, startLexorderMailMcp } from "./runtime-config.js";

const definitions = z.object({ "lexorder-mail": z.object({ environment: z.object({
  LEXORDER_MAIL_SERVER_URL: z.string(), LEXORDER_MAIL_SERVER_TOKEN: z.string(),
}) }) });

test("a new server generation reopens its mailbox bridge with fresh credentials and preserved accounts", async () => {
  const root = await mkdtemp(join(tmpdir(), "legalwork-mail-generation-"));
  const config = backOfficeTestConfig(root, { workspaces: [{ id: "synthetic", path: root, name: "Synthetic case", workspaceType: "local", preset: "starter" }] });
  const environment = { LEGALWORK_STORAGE_STORE: join(root, "storage.json"), LEXORDER_MAIL_MCP_ENTRY: import.meta.filename, LEXORDER_MAIL_MCP_NODE: process.execPath };
  const previous = new Map(Object.keys(environment).map(name => [name, process.env[name]]));
  Object.assign(process.env, environment);
  try {
    await new OAuthVault(oauthVaultPath(config)).prepare();
    await createMailAccounts(config).save({ label: "Synthetic mailbox", email: "synthetic@example.test", provider: "qq", authorizationCode: "synthetic-unused-secret" });
    let oldToken: string | undefined;
    for (let generation = 0; generation < 2; generation++) {
      startLexorderMailMcp(config);
      const current = definitions.parse(await lexorderMailMcpDefinitions(config, "synthetic"))["lexorder-mail"].environment;
      expect(current.LEXORDER_MAIL_SERVER_TOKEN).not.toBe(oldToken);
      const response = await fetch(current.LEXORDER_MAIL_SERVER_URL + "/operation/accounts", {
        method: "POST", headers: { authorization: "Bearer " + current.LEXORDER_MAIL_SERVER_TOKEN, "content-type": "application/json" }, body: "{}",
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ accounts: [{ email: "synthetic@example.test" }] });
      oldToken = current.LEXORDER_MAIL_SERVER_TOKEN;
      await closeLexorderMailMcp(config);
      expect(await lexorderMailMcpDefinitions(config, "synthetic")).toEqual({});
    }
  } finally {
    await closeLexorderMailMcp(config);
    await closeRuntimeProfileStorage(config);
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
  await rm(root, { recursive: true, force: true });
});
