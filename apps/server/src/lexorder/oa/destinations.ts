import type { DestinationTarget } from "../destinations.js";
import { oaEndpoint, readOaSettings, type OaConfig } from "./settings.js";

/** Display-only projection; no probing, credential values, allowlist or approval flow. */
export async function readOaDestinations(config: Pick<OaConfig, "configPath">): Promise<DestinationTarget[]> {
  try {
    const settings = await readOaSettings(config);
    const push: DestinationTarget = {
      id: "lexorder-oa:push", channel: "connector", label: "律所 OA · 推送",
      endpoint: settings.baseUrl ? oaEndpoint(settings, "push").origin : null,
      state: !settings.baseUrl ? "not-configured" : settings.enabled && settings.pushEnabled ? "configured" : "disabled",
      dataTypes: ["映射指定的案件信息与台账字段", "OA 记录编号", "鉴权请求"],
      note: "案件变更或手动推送时由当前律迹服务端发往所配置的 OA；本表只显示域名，不推断服务器地域。",
    };
    const pull: DestinationTarget = {
      id: "lexorder-oa:pull", channel: "connector", label: "律所 OA · 拉取",
      endpoint: settings.baseUrl ? oaEndpoint(settings, "pull").origin : null,
      state: !settings.baseUrl ? "not-configured" : settings.enabled ? "configured" : "disabled",
      dataTypes: ["清单查询及分页游标", "鉴权请求"],
      note: settings.pullEnabled ? "定时、手动拉取或推送前核对时请求 OA 案件清单，响应保存到本地；冲突保留双方值。"
        : "定时拉取已关闭；手动拉取及推送前核对仍会请求 OA 清单。响应保存到本地，冲突保留双方值。",
    };
    return [push, pull];
  } catch {
    return [{ id: "lexorder-oa:unknown", channel: "connector", label: "律所 OA", endpoint: null,
      state: "unknown", dataTypes: ["案件信息与台账字段", "鉴权请求"],
      note: "OA 配置无法读取，目的域名待核；此处未发起网络请求。" }];
  }
}
