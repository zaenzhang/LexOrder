import type { ModelInfo, OpenCodeClient, ProviderInfo, SessionInfo } from "@opencode/client";
import type { RedactionDestination } from "@legalwork/types/lexorder-redaction";
import { ApiError } from "../../errors.js";
import type { NameModelCatalog } from "./names.js";

function endpoint(model: ModelInfo, provider: ProviderInfo): string | undefined {
  const value: unknown = model.settings?.baseURL ?? provider.settings?.baseURL;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    // The destination disclosure must never disclose embedded credentials or query tokens.
    return url.origin;
  } catch { return undefined; }
}
function isLocal(address: string | undefined) {
  if (!address) return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(address).hostname.toLowerCase());
}
const optionId = (model: ModelInfo) => encodeURIComponent(model.providerID) + ":" + encodeURIComponent(model.id);

/** Reuses the configured engine transport. No credentials, endpoints or transcript are copied into requests. */
export function createRedactionNameModelCatalog(client: OpenCodeClient, location: { directory: string }, currentSession?: SessionInfo): NameModelCatalog {
  const discover = async (signal: AbortSignal) => {
    const { data: models } = await client.model.list({ location }, { signal });
    const { data: providers } = await client.provider.list({ location }, { signal });
    return models.flatMap(model => {
      const provider = providers.find(item => item.id === model.providerID && item.activation !== "disabled");
      if (!provider || model.enabled === false || model.status === "deprecated" || !model.capabilities.input.includes("text") || !model.capabilities.output.includes("text") || /embed/iu.test(`${model.family ?? ""} ${model.id}`)) return [];
      const address = endpoint(model, provider), local = isLocal(address);
      const current = currentSession?.model?.providerID === model.providerID && currentSession.model.id === model.id;
      const destination: RedactionDestination = {
        id: optionId(model), label: `${current ? "当前对话：" : local ? "本地模型：" : "已连接模型："}${provider.name} / ${model.name}`,
        execution: local ? "local" : "remote", destination: address ?? `${provider.name}（服务地址由当前引擎管理，未公开地址）`, model: model.id,
      };
      return [{ model, destination, current }];
    }).sort((a, b) => Number(b.current) - Number(a.current) || Number(b.destination.execution === "local") - Number(a.destination.execution === "local"));
  };
  return {
    list: async signal => (await discover(signal)).map(item => item.destination),
    resolve: async (id, signal) => {
      const selected = (await discover(signal)).find(item => item.destination.id === id);
      if (!selected) throw new ApiError(409, "lexorder_redaction_model_missing", "所选姓名识别模型已不可用，请重新选择。" );
      return {
        destination: selected.destination,
        generate: async (prompt, outerSignal) => {
          const signal = AbortSignal.any([outerSignal, AbortSignal.timeout(180_000)]);
          const session = await client.session.create({ location, title: "材料脱敏名称识别",
            model: { providerID: selected.model.providerID, id: selected.model.id },
            metadata: { legalworkInternal: "lexorder-redaction" },
            permissions: [{ action: "*", resource: "*", effect: "deny" }],
          }, { signal });
          try { return (await client.session.generate({ sessionID: session.id, prompt }, { signal })).text; }
          finally { await client.session.remove({ sessionID: session.id }, { signal: AbortSignal.timeout(10_000) }); }
        },
      };
    },
  };
}
