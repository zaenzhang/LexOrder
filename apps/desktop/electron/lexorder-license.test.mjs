import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

// The installer ships resources/licenses (electron-builder.yml). Lexorder is based on
// LegalWork: its MIT license and the repository's third-party notices go in unchanged.
const repository = new URL("../../../", import.meta.url);
const licenses = new URL("../resources/licenses/", import.meta.url);

test("the installer's LegalWork license is the repository LICENSE, byte for byte", async () => {
  const shipped = await readFile(new URL("LegalWork-LICENSE.txt", licenses));
  assert.ok(shipped.equals(await readFile(new URL("LICENSE", repository))));
});

test("the installer carries the repository's third-party notices unchanged", async () => {
  for (const name of ["mike-workflows.txt", "opencv.txt", "paddlex.txt", "pillow.txt", "twenty-ui-LICENSE.txt"]) {
    const shipped = await readFile(new URL(name, licenses));
    assert.ok(shipped.equals(await readFile(new URL(`THIRD_PARTY_NOTICES/${name}`, repository))), name);
  }
});
