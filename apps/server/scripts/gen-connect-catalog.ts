// Writes the tool list the connector program answers with while the app is closed.
// Run after changing src/lexorder/connect/tools.ts:  bun scripts/gen-connect-catalog.ts
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { connectCatalog } from "../src/lexorder/connect/tools.js";

await writeFile(
  fileURLToPath(new URL("../../../packages/lexorder-connect/catalog.json", import.meta.url)),
  JSON.stringify(connectCatalog("write"), null, 2) + "\n",
);
