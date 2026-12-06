import type { DestinationTarget } from "../../destinations.js";
import type { ServerConfig } from "../../../types.js";
import { getAppSettings } from "./store.js";

/** Display-only source for P7A. Reading destinations never contacts a provider. */
export async function imAppDestinationTargets(config: Pick<ServerConfig, "configPath">): Promise<DestinationTarget[]> {
  const view = await getAppSettings(config);
  return view.channels.flatMap(channel => {
    const state = !channel.configured ? "not-configured" : channel.enabled ? "configured" : "disabled";
    const name = channel.platform === "feishu" ? "飞书" : channel.platform === "dingtalk" ? "钉钉" : "企业微信";
    const api = channel.platform === "feishu" ? "https://open.feishu.cn"
      : channel.platform === "dingtalk" ? "https://api.dingtalk.com" : "https://qyapi.weixin.qq.com";
    const auth = channel.platform === "feishu" ? "https://accounts.feishu.cn" : api;
    const note = "应用凭证保存在现有加密保管库，令牌仅在服务端缓存。数据按用户操作发送；目的地只展示，不拦截。服务器地点不能仅凭域名后缀判断。";
    return [
      { id: `im-app:${channel.platform}:auth`, channel: "connector", label: `${name}自建应用认证`,
        endpoint: auth, state, dataTypes: ["应用编号、应用密钥", "令牌申请请求"],
        note: note + "测试连接只取令牌，不发送消息。停用同步时仍可手动测试已保存凭证。" },
      { id: `im-app:${channel.platform}:api`, channel: "connector", label: `${name}自建应用业务接口`,
        endpoint: api, state, dataTypes: ["已选择的案件名称、事项标题、日期与时区", "待办负责人或日程管理员的平台标识", "用户填写的详情页地址", "群标识、查询时间范围及分页参数；返回的群消息可保存到案件"],
        note: note + (channel.capabilities.readGroupMessages.supported ? "仅抓取用户选择的群消息页，不下载媒体。" : channel.capabilities.readGroupMessages.detail) },
    ] satisfies DestinationTarget[];
  });
}
