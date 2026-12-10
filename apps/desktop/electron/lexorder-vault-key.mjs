import { randomBytes, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, link, lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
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
 *   protectedBySystem: boolean, notice: string | null,
 *   reset: { reason: string, suffix: string } | null }} VaultKeyStatus
 */

const KEY_VARIABLE = "LEGALWORK_ENCRYPTION_KEY";
/** @type {Map<string, Promise<VaultKeyStatus>>} */
const locks = new Map();
/** @type {Map<string, string>} */
const injectedKeys = new Map();
/** @param {unknown} error */
const absent = error => error instanceof Error && "code" in error && error.code === "ENOENT";

/** The key that sealed the existing vaults can never be recovered on this device. Only this starts a reset. */
class LostVaultKey extends Error {
  /** @param {string} reason @param {string} message */
  constructor(reason, message) { super(message); this.reason = reason; }
}

/** @param {string} configPath @param {NodeJS.ProcessEnv} [environment] */
export function lexorderVaultLocations(configPath, environment = process.env) {
  const configDirectory = dirname(resolve(configPath));
  const storageDirectory = environment.LEGALWORK_STORAGE_STORE
    ? dirname(resolve(environment.LEGALWORK_STORAGE_STORE)) : configDirectory;
  const runtimeDirectory = environment.LEGALWORK_RUNTIME_DB?.trim()
    ? dirname(resolve(environment.LEGALWORK_RUNTIME_DB.trim())) : configDirectory;
  return {
    configDirectory,
    envelopePath: join(configDirectory, "lexorder", "vault-key.safe-storage.json"),
    connectorStatePath: join(storageDirectory, "connector-storage-state.json"),
    vaultPaths: [join(storageDirectory, "storage-oauth.vault"), join(configDirectory, "ocr", "keys.vault"),
      join(runtimeDirectory, "firm-hub", "keys.vault")],
  };
}

/** @param {string} path */
async function exists(path) {
  try { await lstat(path); return true; } catch (error) { if (absent(error)) return false; throw error; }
}

/** An unreadable marker counts as established, so a reset rewrites it instead of startup failing on it.
 * @param {string} path */
async function vaultEstablished(path) {
  if (await exists(path)) return true;
  let text;
  try { text = await readFile(`${path}.state.json`, "utf8"); }
  catch (error) { if (absent(error)) return false; throw error; }
  try { return JSON.parse(text)?.expected === true; } catch { return true; }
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
      // An OAuth state marker can record a vault that must exist.
      if (await vaultEstablished(path.slice(0, -".state.json".length))) vaults.add(path.slice(0, -".state.json".length));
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

/** Read errors (a file held by antivirus, no permission) pass through; only a bad or foreign envelope is lost.
 * @param {string} path @param {VaultSafeStorage} safeStorage */
async function readEnvelope(path, safeStorage) {
  const text = await readFile(path, "utf8");
  let value;
  try { value = JSON.parse(text); } catch { value = null; }
  if (value?.version !== 1 || typeof value.ciphertext !== "string" ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.ciphertext) || !value.ciphertext) {
    throw new LostVaultKey("envelope-invalid", "系统密钥文件格式无效。请恢复原密钥文件；现有保管库未被修改。");
  }
  let secret;
  try { secret = safeStorage.decryptString(Buffer.from(value.ciphertext, "base64")); }
  catch { throw new LostVaultKey("envelope-undecryptable", "无法解开系统密钥。请解锁原系统账户的密钥链或恢复原设备，现有保管库未被修改。"); }
  if (!/^lexorder-vault-v1:[a-f0-9]{64}$/.test(secret)) {
    throw new LostVaultKey("envelope-invalid", "系统密钥内容无效。请恢复原密钥文件；现有保管库未被修改。");
  }
  return secret;
}

/** A locked keychain or a refused macOS prompt fails like a foreign key; reset only when sealing works right now.
 * @param {VaultSafeStorage} safeStorage */
function keychainWorks(safeStorage) {
  try {
    const probe = "lexorder-probe:" + randomBytes(16).toString("hex");
    return safeStorage.decryptString(safeStorage.encryptString(probe)) === probe;
  } catch { return false; }
}

/** Windows antivirus briefly holds new files; retry before giving up.
 * @param {() => Promise<unknown>} operation */
async function retryBusy(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await operation(); }
    catch (error) {
      const code = error instanceof Error && "code" in error ? error.code : undefined;
      if (attempt >= 4 || !(code === "EBUSY" || code === "EPERM" || code === "EACCES")) throw error;
      await new Promise(resolve => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
}

/** @param {string} path @param {string} content */
async function replaceFile(path, content) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    const file = await open(temporary, "wx", 0o600);
    try { await file.writeFile(content, "utf8"); await file.sync(); } finally { await file.close(); }
    await retryBusy(() => rename(temporary, path));
  } finally { await rm(temporary, { force: true }); }
}

/**
 * Keep every old file beside itself as `<name>.reset-<time>` (same folder, so never across drives, and no longer
 * named like a vault), then leave the stores the server checks at startup empty but consistent. Order matters for
 * a crash: markers first, vaults next, the envelope last, so whatever is left still triggers the next reset.
 * @param {ReturnType<typeof lexorderVaultLocations>} locations @param {Set<string>} vaults
 */
async function setVaultsAside(locations, vaults) {
  const suffix = ".reset-" + new Date().toISOString().replace(/[:.]/g, "-");
  /** @type {Set<string>} */
  const copied = new Set();
  /** @param {string} path */
  const keepCopy = async path => {
    if (copied.has(path)) return true;
    if (!await exists(path)) return false;
    await retryBusy(() => copyFile(path, path + suffix, constants.COPYFILE_EXCL));
    copied.add(path);
    return true;
  };
  /** @param {string} path */
  const setAside = async path => { if (await exists(path)) await retryBusy(() => rename(path, path + suffix)); };
  const emptyVaultState = JSON.stringify({ version: 1, expected: false });

  // Connected accounts: the server refuses to start when its state names entries the vault no longer holds.
  const storageVault = locations.vaultPaths[0];
  if (await keepCopy(locations.connectorStatePath)) {
    let state = null;
    try { state = JSON.parse(await readFile(locations.connectorStatePath, "utf8")); } catch { /* left for the server to report */ }
    if (state?.version === 1) {
      const { pending: _pending, ...rest } = state;
      await replaceFile(locations.connectorStatePath, JSON.stringify({ ...rest, connections: [] }));
      await keepCopy(`${storageVault}.state.json`);
      await replaceFile(`${storageVault}.state.json`, emptyVaultState);
    }
  }
  for (const path of vaults) {
    if (await keepCopy(`${path}.state.json`)) await replaceFile(`${path}.state.json`, emptyVaultState);
  }
  for (const path of vaults) { await setAside(path); await setAside(`${path}.key`); }
  await setAside(locations.envelopePath);
  return suffix;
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
 * wins. When the system key works but the old one is gone for good (a foreign
 * or damaged envelope, or vaults whose key was lost), the old files are kept
 * beside themselves and a new key is minted; `reset` says so. A keychain that
 * is locked or refuses right now, or a .key-file setup, still refuses.
 *
 * @param {{ configPath: string, safeStorage: VaultSafeStorage,
 *   environment?: NodeJS.ProcessEnv, platform?: string,
 *   additionalVaultPaths?: string[] }} options
 * @returns {Promise<VaultKeyStatus>}
 */
export async function prepareLexorderVaultKey(options) {
  const environment = options.environment ?? process.env;
  const locations = lexorderVaultLocations(options.configPath, environment);
  const platform = options.platform ?? process.platform;
  /** @param {VaultKeySource} source @param {string | null} [notice] @returns {VaultKeyStatus} */
  const status = (source, notice = null) => {
    environment.LEXORDER_VAULT_KEY_SOURCE = source;
    return { source, envelopePath: locations.envelopePath, protectedBySystem: source === "system-keychain", notice, reset: null };
  };
  const prepare = async () => {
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
          throw new LostVaultKey("key-missing", "已有保管库未找到原加密密钥。请恢复原密钥或原环境变量，现有文件未被修改。");
        }
      }
    }
    const available = systemEncryptionAvailable(options.safeStorage, platform);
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
  const operation = async () => {
    if (environment[KEY_VARIABLE]) {
      return status(environment[KEY_VARIABLE] === injectedKeys.get(locations.envelopePath) ? "system-keychain" : "environment");
    }
    try { return await prepare(); }
    catch (error) {
      // Without working system protection nothing better can replace the old key: keep today's refusal.
      if (!(error instanceof LostVaultKey) ||
          !systemEncryptionAvailable(options.safeStorage, platform) || !keychainWorks(options.safeStorage)) throw error;
      const vaults = new Set(locations.vaultPaths.concat(options.additionalVaultPaths ?? []));
      await discoverVaults(locations.configDirectory, vaults, new Set());
      const suffix = await setVaultsAside(locations, vaults);
      let result;
      try { result = await prepare(); }
      catch (retry) { throw retry instanceof LostVaultKey ? new Error(retry.message) : retry; }
      return { ...result, reset: { reason: error.reason, suffix },
        notice: `原保管库密钥无法打开（${error.reason}），旧文件已在原位置改名为 *${suffix} 保留，已生成新密钥。` };
    }
  };
  const previous = locks.get(locations.envelopePath) ?? Promise.resolve();
  const pending = previous.catch(() => undefined).then(operation);
  locks.set(locations.envelopePath, pending);
  try { return await pending; }
  finally { if (locks.get(locations.envelopePath) === pending) locks.delete(locations.envelopePath); }
}
