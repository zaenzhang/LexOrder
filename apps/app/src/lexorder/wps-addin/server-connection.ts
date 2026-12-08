import { readLegalworkServerSettings, writeLegalworkServerSettings } from "@/app/lib/legalwork-server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function connectionJson(response: Response): Promise<unknown> {
  try { return await response.json(); }
  catch { throw new Error("本机服务返回的连接信息无效，请核对加载项地址后重试。"); }
}

async function localRequest<T>(path: string, read: (response: Response) => T | Promise<T>, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(path, { ...init, signal: controller.signal, cache: "no-store", redirect: "error" })
      .catch(() => { throw new Error("无法连接本机律迹服务，请先启动律迹，并确认加载项地址与本机服务一致。"); });
    return await read(response);
  } finally { window.clearTimeout(timeout); }
}

/** Optional private host handoff. The fragment is removed before any request is made. */
export function consumeLaunchCredential(): string {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const launch = hash.get("office_launch") ?? "";
  if (hash.has("office_launch")) {
    hash.delete("office_launch");
    window.history.replaceState(null, "", window.location.pathname + window.location.search + (hash.size ? "#" + hash.toString() : ""));
  }
  return launch;
}

/** Same bootstrap/session protocol and settings as Word, without importing Word's React entry. */
export async function connectWpsServer(launchCredential = ""): Promise<void> {
  const metadata = await localRequest("/word-addin/bootstrap", response => {
    if (!response.ok) throw new Error("本机加载项服务尚未启用，请按安装说明启用后重试。");
    return connectionJson(response);
  });
  if (!isRecord(metadata) || metadata.app !== "legalwork-server") {
    throw new Error("当前地址不是律迹加载项服务，请核对加载项的安装地址。");
  }
  const settings = readLegalworkServerSettings();
  let token = (!settings.urlOverride || settings.urlOverride === window.location.origin)
    && settings.token?.startsWith("office_") ? settings.token : "";
  if (token) {
    const valid = await localRequest("/whoami", response => response.ok, { headers: { Authorization: `Bearer ${token}` } });
    if (!valid) token = "";
  }
  if (!token) {
    const launch = launchCredential.trim();
    if (!launch) throw new Error("首次使用请填写本机连接码；它由当前电脑的律迹加载项服务提供。");
    if (!/^[A-Za-z0-9_-]{64}$/.test(launch)) throw new Error("本机连接码格式不正确，请复制完整的加载项连接码。");
    const result = await localRequest("/word-addin/session", response => {
      if (!response.ok) {
        throw new Error(response.status === 401 ? "连接码已失效或不属于此本机服务，请重新获取。"
          : response.status === 403 ? "加载项页面与本机服务的地址不一致，请核对协议、主机名和端口。"
          : "本机服务暂时无法建立连接，请稍后重试。");
      }
      return connectionJson(response);
    }, { method: "POST", headers: { "X-Legalwork-Office-Launch": launch } });
    if (!isRecord(result) || typeof result.token !== "string" || !result.token.startsWith("office_")) {
      throw new Error("本机服务返回的连接信息无效，请重试。");
    }
    token = result.token;
  }
  // This also removes any older shared host credential; the installation code is not persisted.
  writeLegalworkServerSettings({ urlOverride: window.location.origin, token });
  if (readLegalworkServerSettings().token !== token) {
    throw new Error("WPS 未能保存连接信息，请允许此加载项使用本机存储后重试。");
  }
}
