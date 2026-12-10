import type { CustomProviderApiType } from "@/react-app/domains/connections/provider-auth/store";
import { t } from "@/i18n";

type Region = "mainland" | "beijing" | "guangzhou";

type CnProviderTemplate = {
  id: string;
  nameKey: string;
  baseUrl: string;
  apiType: CustomProviderApiType;
  model: string;
  maxContext: number | null;
  toolCalls: boolean | null;
  reasoning: boolean;
  region: Region | null;
  checkedOn: string;
  sources: string[];
};

// Limits and capabilities describe the model prefilled for each endpoint.
const checkedOn = "2026-12-06";
export const cnProviderTemplates: CnProviderTemplate[] = [
  {
    id: "lexorder-deepseek",
    nameKey: "deepseek",
    baseUrl: "https://api.deepseek.com",
    apiType: "chat",
    model: "deepseek-flash",
    maxContext: 1_000_000,
    toolCalls: true,
    reasoning: true,
    region: "mainland",
    checkedOn,
    sources: [
      "https://api-docs.deepseek.com/quick_start/pricing/",
      "https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html",
    ],
  },
  {
    id: "lexorder-dashscope",
    nameKey: "dashscope",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiType: "chat",
    model: "qwen3.7-plus",
    maxContext: 1_000_000,
    toolCalls: true,
    reasoning: true,
    region: "beijing",
    checkedOn,
    sources: [
      "https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope",
      "https://help.aliyun.com/zh/model-studio/qwen3-7-plus",
    ],
  },
  {
    id: "lexorder-zhipu",
    nameKey: "zhipu",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    apiType: "chat",
    model: "glm-4.7",
    maxContext: 200_000,
    toolCalls: true,
    reasoning: true,
    region: null,
    checkedOn,
    sources: [
      "https://docs.bigmodel.cn/cn/guide/start/quick-start",
      "https://docs.bigmodel.cn/cn/guide/models/text/glm-4.7",
    ],
  },
  {
    id: "lexorder-moonshot",
    nameKey: "moonshot",
    baseUrl: "https://api.moonshot.cn/v1",
    apiType: "chat",
    model: "kimi-k3.1-pro",
    maxContext: 1_000_000,
    toolCalls: true,
    reasoning: true,
    region: null,
    checkedOn,
    sources: ["https://platform.kimi.com/docs/guide/kimi-k3-1-pro-quickstart"],
  },
  {
    id: "lexorder-volcengine",
    nameKey: "volcengine",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    apiType: "chat",
    model: "doubao-seed-2-1-pro-260915",
    maxContext: 1_024_000,
    toolCalls: true,
    reasoning: true,
    region: "beijing",
    checkedOn,
    sources: [
      "https://docs.volcengine.com/docs/ark/model-list?lang=en",
      "https://docs.volcengine.com/docs/ark/chat-api?lang=zh",
    ],
  },
  {
    id: "lexorder-qianfan",
    nameKey: "qianfan",
    baseUrl: "https://qianfan.baidubce.com/v2",
    apiType: "chat",
    model: "ernie-4.5-turbo-128k",
    maxContext: 128_000,
    toolCalls: true,
    reasoning: false,
    region: null,
    checkedOn,
    sources: [
      "https://qianfan.cloud.baidu.com/qianfandev/topic/686132",
      "https://cloud.baidu.com/doc/qianfan/s/Jmh4sttph",
      "https://cloud.baidu.com/doc/qianfan-api/s/3mwbl46km",
    ],
  },
  {
    id: "lexorder-hunyuan",
    nameKey: "hunyuan",
    baseUrl: "https://tokenhub.tencentmaas.com/v1",
    apiType: "chat",
    model: "hy3",
    maxContext: 256_000,
    toolCalls: true,
    reasoning: true,
    region: "guangzhou",
    checkedOn,
    sources: [
      "https://cloud.tencent.com/document/product/1823/130078",
      "https://cloud.tencent.com/document/product/1823/130051",
    ],
  },
  {
    id: "lexorder-siliconflow",
    nameKey: "siliconflow",
    baseUrl: "https://api.siliconflow.cn/v1",
    apiType: "chat",
    model: "deepseek-ai/DeepSeek-V4.1-Flash",
    maxContext: null,
    toolCalls: true,
    reasoning: true,
    region: null,
    checkedOn,
    sources: [
      "https://docs.siliconflow.cn/docs/userguide/capabilities/text-generation",
      "https://docs.siliconflow.cn/docs/usercases/use-siliconcloud-in-edadesk",
      "https://docs.siliconflow.cn/docs/release-notes/overview?release=model-upgrade-deepseek-v41-flash-upgraded-to-deepseek-v41-flash-1017",
    ],
  },
];

export function cnProviderTemplate(id?: string) {
  return cnProviderTemplates.find(template => template.id === id);
}

export function cnProviderDestination(template: CnProviderTemplate) {
  const region = t("lexorder.provider_region." + (template.region ?? "unknown"));
  return new URL(template.baseUrl).host + " · " + region;
}

export function cnBrandedProviderTemplates() {
  return cnProviderTemplates.map(template => ({
    id: template.id,
    name: t("lexorder.provider." + template.nameKey),
    apiType: template.apiType,
    baseUrlDefault: template.baseUrl,
    baseUrlPlaceholder: template.baseUrl,
    description: cnProviderDestination(template) + " · " + t("lexorder.provider_model_details", {
      model: template.model,
      context: template.maxContext?.toLocaleString() ?? t("lexorder.provider_pending"),
      tools: t(template.toolCalls === null ? "lexorder.provider_pending" : template.toolCalls ? "lexorder.provider_supported" : "lexorder.provider_unsupported"),
      date: template.checkedOn,
    }),
  }));
}

export function cnProviderModelDrafts(id?: string) {
  const template = cnProviderTemplate(id);
  return template ? [{
    id: template.model,
    toolCall: template.toolCalls === true,
    reasoning: template.reasoning,
    contextLimit: template.maxContext === null ? "" : String(template.maxContext),
    outputLimit: "",
  }] : [];
}

/** models.dev entries for the same services as the templates above; the list hides them so each service appears once. */
const cnDuplicateProviderIds = new Set([
  "deepseek", "moonshotai", "moonshotai-cn", "zhipuai", "alibaba-cn", "siliconflow", "siliconflow-cn", "volcengine", "tencent-tokenhub",
]);

export const isCnDuplicateProviderId = (id: string) => cnDuplicateProviderIds.has(id.trim().toLowerCase());
