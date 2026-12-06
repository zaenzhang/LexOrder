import { randomBytes, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, readdir, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Electron main-process only. Never return the decrypted key to a renderer or
 * persist it in env.json. Both existing vaults derive SHA-256 from this string;
 * their older raw .key files are not interchangeable with environment strings.
 *
 * @typedef {{ isEncryptionAvailable: () => boolean,
 *   encryptString: (value: string) => Buffer,
 *   decryptString: (value: Buffer) => string,
 *   getSelectedStorageBackend?: () => string }} VaultSafeStorage
 * @typedef {"environment" | "system-keychain" | "legacy-file" | "file-fallback"} VaultKeySource
 * @typedef {{ source: VaultKeySource, envelopePath: string,
 *   protectedBySystem: boolean, notice: string | null }} VaultKeyStatus
 */

const KEY_VARIABLE = "LEGALWORK_ENCRYPTION_KEY";
/** @type {Map<string, Promise<VaultKeyStatus>>} */
const locks = new Map();
/** @type {Map<string, string>} */
const injectedKeys = new Map();
/** @param {unknown} error */
const absent = error => error instanceof Error && "code" in error && error.code === "ENOENT";

/** @param {string} configPath @param {NodeJS.ProcessEnv} [environment] */
export function lexorderVaultLocations(configPath, environment = process.env) {
  const configDirectory = dirname(resolve(configPath));
  const storageDirectory = environment.LEGALWORK_STORAGE_STORE
    ? dirname(resolve(environment.LEGALWORK_STORAGE_STORE)) : configDirectory;
  return {
    configDirectory,
    envelopePath: join(configDirectory, "lexorder", "vault-key.safe-storage.json"),
    vaultPaths: [join(storageDirectory, "storage-oauth.vault"), join(configDirectory, "ocr", "keys.vault")],
  };
}

/** @param {string} path */
async function exists(path) {
  try { await lstat(path); return true; } catch (error) { if (absent(error)) return false; throw error; }
}

/** @param {string} path */
async function vaultEstablished(path) {
  if (await exists(path)) return true;
  try { return JSON.parse(await readFile(`${path}.state.json`, "utf8"))?.expected === true; }
  catch (error) { if (absent(error)) return false; throw error; }
}

/**
 * Include extra OcrVault consumers under the configuration tree, without
 * traversing multi-gigabyte model/venv stores or directory symlinks. Hosts with
 * a vault outside this tree pass its exact path through additionalVaultPaths.
 * @param {string} directory
 * @param {Set<string>} vaults
 * @param {Set<string>} keys
 */
async function discoverVaults(directory, vaults, keys) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (absent(error)) return; throw error; }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.name.endsWith(".vault.key")) keys.add(path);
    else if (entry.name.endsWith(".vault")) vaults.add(path);
    else if (entry.name.endsWith(".vault.state.json")) {
      // An OAuth state marker can record a vault that must exist. Defer the
      // precise recovery error to OAuthVault, but never mint a replacement key.
      const state = JSON.parse(await readFile(path, "utf8"));
      if (state?.expected === true) vaults.add(path.slice(0, -".state.json".length));
    } else if (entry.isDirectory() && !["models", "venv", "node_modules", "cache", "stt-models"].includes(entry.name)) {
      await discoverVaults(path, vaults, keys);
    }
  }
}

/** @param {VaultSafeStorage} safeStorage @param {string} platform */
function systemEncryptionAvailable(safeStorage, platform) {
  try {
    if (!safeStorage.isEncryptionAvailable()) return false;
    if (platform !== "linux") return true;
    const backend = safeStorage.getSelectedStorageBackend?.();
    return Boolean(backend && backend !== "basic_text" && backend !== "unknown");
  } catch { return false; }
}

/** @param {string} path @param {VaultSafeStorage} safeStorage */
async function readEnvelope(path, safeStorage) {
  const value = JSON.parse(await readFile(path, "utf8"));
  if (value?.version !== 1 || typeof value.ciphertext !== "string" ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.ciphertext) || !value.ciphertext) {
    throw new Error("系统密钥文件格式无效。请恢复原密钥文件；现有保管库未被修改。");
  }
  let secret;
  try { secret = safeStorage.decryptString(Buffer.from(value.ciphertext, "base64")); }
  catch { throw new Error("无法解开系统密钥。请解锁原系统账户的密钥链或恢复原设备，现有保管库未被修改。"); }
  if (!/^lexorder-vault-v1:[a-f0-9]{64}$/.test(secret)) {
    throw new Error("系统密钥内容无效。请恢复原密钥文件；现有保管库未被修改。");
  }
  return secret;
}

/** Publish a complete envelope without overwriting a concurrent winner.
 * @param {string} path @param {Buffer} ciphertext */
async function publishEnvelope(path, ciphertext) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(JSON.stringify({ version: 1, ciphertext: ciphertext.toString("base64") }) + "\n", "utf8");
      await file.sync();
    } finally { await file.close(); }
    try { await link(temporary, path); }
    catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    }
  } finally { await rm(temporary, { force: true }); }
}

/**
 * Call after app.whenReady() and after layering the real user/dev environment,
 * before importing/starting any vault consumer. Existing env or .key always
 * wins. A lost/unreadable envelope never silently causes key regeneration.
 *
 * @param {{ configPath: string, safeStorage: VaultSafeStorage,
 *   environment?: NodeJS.ProcessEnv, platform?: string,
 *   additionalVaultPaths?: string[] }} options
 * @returns {Promise<VaultKeyStatus>}
 */
export async function prepareLexorderVaultKey(options) {
  const environment = options.environment ?? process.env;
  const locations = lexorderVaultLocations(options.configPath, environment);
  const operation = async () => {
    /** @param {VaultKeySource} source @param {string | null} [notice] @returns {VaultKeyStatus} */
    const status = (source, notice = null) => {
      environment.LEXORDER_VAULT_KEY_SOURCE = source;
      return { source, envelopePath: locations.envelopePath, protectedBySystem: source === "system-keychain", notice };
    };
    if (environment[KEY_VARIABLE]) {
      return status(environment[KEY_VARIABLE] === injectedKeys.get(locations.envelopePath) ? "system-keychain" : "environment");
    }

    const vaults = new Set(locations.vaultPaths.concat(options.additionalVaultPaths ?? []));
    /** @type {Set<string>} */
    const keys = new Set();
    await discoverVaults(locations.configDirectory, vaults, keys);
    for (const path of vaults) if (await exists(`${path}.key`)) keys.add(`${path}.key`);
    const envelopeExists = await exists(locations.envelopePath);
    if (keys.size > 0) {
      if (envelopeExists) throw new Error("同一配置中同时发现系统密钥和旧 .key 文件。请恢复同一份完整配置，现有密钥与保管库均未被修改。");
      for (const path of vaults) {
        if (await vaultEstablished(path) && !keys.has(`${path}.key`)) {
          throw new Error("已有保管库缺少配套 .key 文件。请从原设备完整恢复，不能用新密钥覆盖。");
        }
      }
      return status("legacy-file", "沿用现有 .key 文件；迁移时须与对应保管库一起备份。");
    }
    if (!envelopeExists) {
      for (const path of vaults) {
        if (await vaultEstablished(path)) {
          throw new Error("已有保管库未找到原加密密钥。请恢复原密钥或原环境变量，现有文件未被修改。");
        }
      }
    }
    const available = systemEncryptionAvailable(options.safeStorage, options.platform ?? process.platform);
    if (!available) {
      if (envelopeExists) throw new Error("系统密钥链暂不可用。请解锁系统账户后重试，现有系统密钥不会被替换为文件密钥。");
      return status("file-fallback", "系统密钥链不可用；新保管库沿用上游 .key 文件方式。Linux basic_text 不算系统密钥保护。");
    }
    if (!envelopeExists) {
      const secret = "lexorder-vault-v1:" + randomBytes(32).toString("hex");
      await publishEnvelope(locations.envelopePath, options.safeStorage.encryptString(secret));
    }
    // Read back the published winner, including a concurrent first launch.
    environment[KEY_VARIABLE] = await readEnvelope(locations.envelopePath, options.safeStorage);
    injectedKeys.set(locations.envelopePath, environment[KEY_VARIABLE]);
    return status("system-keychain");
  };
  const previous = locks.get(locations.envelopePath) ?? Promise.resolve();
  const pending = previous.catch(() => undefined).then(operation);
  locks.set(locations.envelopePath, pending);
  try { return await pending; }
  finally { if (locks.get(locations.envelopePath) === pending) locks.delete(locations.envelopePath); }
}
