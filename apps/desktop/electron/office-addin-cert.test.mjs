import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { platform, tmpdir } from "node:os";
import { join } from "node:path";
import { connect, createServer } from "node:tls";

import {
  caFingerprint,
  ensureLocalCert,
  leafCertValid,
  officeAddinCertToolAvailable,
  signLeafForTest,
} from "./office-addin-cert.mjs";

const opensslAvailable = officeAddinCertToolAvailable();

// Node's TLS chain verifier enforces the CA's name constraints on Windows too;
// leafCertValidNode only decides whether the cached key pair needs regeneration.
async function acceptsLeaf(dir, certPath, servername) {
  const server = createServer({ cert: readFileSync(certPath), key: readFileSync(join(dir, "test-leaf.key")) }, socket => socket.end());
  server.on("tlsClientError", () => {});
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", () => resolve(undefined)); });
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("TLS fixture has no local port");
    return await new Promise((resolve, reject) => {
      const client = connect({ host: "127.0.0.1", port: address.port, servername, ca: readFileSync(join(dir, "legalwork-local-ca.crt")), rejectUnauthorized: true });
      client.setTimeout(5000, () => { client.destroy(); reject(new Error("Local certificate verification timed out")); });
      client.once("secureConnect", () => { client.destroy(); resolve(true); });
      client.once("error", () => { client.destroy(); resolve(false); });
    });
  } finally { await new Promise(resolve => server.close(resolve)); }
}

test("generates a localhost leaf that validates against the CA", { skip: !opensslAvailable }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "lw-cert-ok-"));
  try {
    const { caCertPath, leafCertPath, leafKeyPath } = await ensureLocalCert(dir);
    assert.ok(leafCertValid(leafCertPath, caCertPath), "localhost leaf should chain to the CA");
    assert.ok(caFingerprint(caCertPath), "CA fingerprint should be readable");
    assert.ok(leafKeyPath.endsWith("localhost.key"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test(
  "macOS LibreSSL keeps its serial file inside a dotted certificate path",
  { skip: platform() !== "darwin" || !existsSync("/usr/bin/openssl") },
  async () => {
    const previousOpenssl = process.env.LEGALWORK_OPENSSL_BIN;
    const root = mkdtempSync("/tmp/lw-cert-root-");
    const dir = join(root, "user.name", "office-addin-certs");
    mkdirSync(dir, { recursive: true });
    process.env.LEGALWORK_OPENSSL_BIN = "/usr/bin/openssl";
    try {
      const { caCertPath, leafCertPath } = await ensureLocalCert(dir);
      assert.ok(leafCertValid(leafCertPath, caCertPath));
      assert.equal(existsSync(join(root, "user.srl")), false);
    } finally {
      if (previousOpenssl === undefined) delete process.env.LEGALWORK_OPENSSL_BIN;
      else process.env.LEGALWORK_OPENSSL_BIN = previousOpenssl;
      rmSync(root, { recursive: true, force: true });
    }
  },
);

test("name constraint rejects a non-localhost certificate", { skip: !opensslAvailable }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "lw-cert-evil-"));
  try {
    await ensureLocalCert(dir);

    // A well-formed, CA-signed cert for a real domain — the signature is
    // valid, but the name constraint must make chain verification fail.
    const evilCert = platform() === "win32"
      ? await (await import("./office-addin-cert-web.mjs")).signLeafForTestWeb(dir, [{ type: "dns", value: "evil.example.com" }], "evil.example.com")
      : signLeafForTest(dir, "DNS:evil.example.com", "/CN=evil.example.com");
    assert.equal(
      await acceptsLeaf(dir, evilCert, "evil.example.com"),
      false,
      "a cert for evil.example.com must NOT validate against a localhost-constrained CA",
    );

    // Sanity: a second localhost cert from the same CA still validates.
    const okCert = platform() === "win32"
      ? await (await import("./office-addin-cert-web.mjs")).signLeafForTestWeb(dir, [{ type: "dns", value: "localhost" }, { type: "ip", value: "127.0.0.1" }], "localhost")
      : signLeafForTest(dir, "DNS:localhost, IP:127.0.0.1", "/CN=localhost");
    assert.ok(
      await acceptsLeaf(dir, okCert, "localhost"),
      "a localhost cert must still validate",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensureLocalCert is idempotent (reuses valid material)", { skip: !opensslAvailable }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "lw-cert-idem-"));
  try {
    const first = await ensureLocalCert(dir);
    const firstFp = caFingerprint(first.caCertPath);
    const second = await ensureLocalCert(dir);
    assert.equal(caFingerprint(second.caCertPath), firstFp, "CA should not be regenerated when valid");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
