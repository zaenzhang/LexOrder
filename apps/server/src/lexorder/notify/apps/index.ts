import type { AppConnector, AppCredentials } from "./contracts.js";
import { createDingtalkAppConnector } from "./dingtalk-app.js";
import { createFeishuAppConnector } from "./feishu-app.js";
import { createWecomAppConnector } from "./wecom-app.js";

export type { AppConnector } from "./contracts.js";
export { getAppSettings, patchAppSettings } from "./store.js";
export function createAppConnector(credentials: AppCredentials): AppConnector {
  switch (credentials.platform) {
    case "feishu": return createFeishuAppConnector(credentials);
    case "dingtalk": return createDingtalkAppConnector(credentials);
    case "wecom": return createWecomAppConnector(credentials);
  }
}
