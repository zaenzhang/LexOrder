#!/usr/bin/env node
// Puts the practice packs pinned in law-data.lock.json into apps/server/resources/lexorder/law-data/<jurisdiction>/.
// The data lives in zaenzhang/lexorder-law-data; this repository carries only the pin. A pack already in
// place at the pinned content is left alone, so the script needs the network once per pin.
//
//   node scripts/lexorder/law-data-prepare.mjs             download what is missing; fail when that is impossible
//   node scripts/lexorder/law-data-prepare.mjs --optional  the same, but a failed download only warns (postinstall)
//   LEXORDER_LAW_DATA_REPO=<checkout of lexorder-law-data> copy jurisdictions/<code>/ from the checkout instead
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const resources = fileURLToPath(new URL("../../apps/server/resources/lexorder/", import.meta.url));
const lock = JSON.parse(await readFile(join(resources, "law-data.lock.json"), "utf8"));
const optional = process.argv.includes("--optional");
const checkout = process.env.LEXORDER_LAW_DATA_REPO;
const stampName = ".prepared";

/** Regular files of a plain ustar archive, as the practice packs are built. */
export function* untar(bytes) {
  const text = (from, to) => bytes.subarray(from, to).toString("utf8").replace(/\0.*$/su, "");
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const name = text(offset, offset + 100);
    if (!name) break;
    const size = Number.parseInt(text(offset + 124, offset + 136).trim() || "0", 8);
    const type = bytes[offset + 156], prefix = text(offset + 345, offset + 500);
    if (type !== 0 && type !== 48 && type !== 53) throw new Error("Unsupported tar entry type in " + name);
    if (type !== 53) yield { path: prefix ? prefix + "/" + name : name, data: bytes.subarray(offset + 512, offset + 512 + size) };
    offset += 512 + Math.ceil(size / 512) * 512;
  }
}

async function stamp(target) {
  return readFile(join(target, stampName), "utf8").catch(() => "");
}

async function replace(target, fill, mark) {
  const temporary = target + ".tmp";
  await rm(temporary, { recursive: true, force: true });
  await mkdir(temporary, { recursive: true });
  await fill(temporary);
  await writeFile(join(temporary, stampName), mark);
  await rm(target, { recursive: true, force: true });
  await rename(temporary, target);
}

async function fromCheckout(pack, target) {
  const source = join(resolve(checkout), "jurisdictions", pack.jurisdiction);
  await replace(target, async temporary => {
    await cp(source, temporary, { recursive: true, filter: path => !path.endsWith(sep + "__pycache__") });
    await rm(join(temporary, "README.md"), { force: true });
    await writeFile(join(temporary, "pack.json"), JSON.stringify({
      schemaVersion: pack.schemaVersion, id: pack.id, kind: "practice", jurisdiction: pack.jurisdiction, version: "local",
    }, null, 1) + "\n");
  }, "checkout:" + source);
  console.log(`[law-data] ${pack.id}: copied from ${source}`);
}

async function fromRelease(pack, target) {
  if (await stamp(target) === pack.rawSha256) return;
  const response = await fetch(pack.url, { headers: { "User-Agent": "Lexorder" } });
  if (!response.ok) throw new Error(`${pack.url} answered HTTP ${response.status}`);
  const raw = gunzipSync(Buffer.from(await response.arrayBuffer()));
  const found = createHash("sha256").update(raw).digest("hex");
  if (raw.length !== pack.rawSize || found !== pack.rawSha256) {
    throw new Error(`${pack.url} does not match law-data.lock.json (sha256 ${found}, expected ${pack.rawSha256})`);
  }
  const root = pack.jurisdiction + "/";
  await replace(target, async temporary => {
    for (const entry of untar(raw)) {
      const inside = resolve(temporary, entry.path.startsWith(root) ? entry.path.slice(root.length) : "\0");
      if (!inside.startsWith(temporary + sep)) throw new Error("Unexpected path in the pack: " + entry.path);
      await mkdir(dirname(inside), { recursive: true });
      await writeFile(inside, entry.data);
    }
  }, pack.rawSha256);
  console.log(`[law-data] ${pack.id} ${pack.version}: installed`);
}

for (const pack of lock.packs) {
  const target = join(resources, "law-data", pack.jurisdiction);
  try {
    await (checkout ? fromCheckout(pack, target) : fromRelease(pack, target));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const hint = `Run "pnpm law-data:prepare" with network access to github.com, or set LEXORDER_LAW_DATA_REPO to a checkout of zaenzhang/lexorder-law-data.`;
    if (!optional) throw new Error(`[law-data] ${pack.id}: ${reason}\n${hint}`);
    console.warn(`[law-data] ${pack.id} is not prepared: ${reason}\n${hint}`);
  }
}
