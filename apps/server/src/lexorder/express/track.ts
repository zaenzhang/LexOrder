import { createHash } from "node:crypto";
import {
  ExpressCompanySchema, ExpressTrackingInputSchema, type ExpressCompany, type ExpressTrackingInput,
  type ExpressTrackingResult, type ExpressTrackingSuccess,
} from "@legalwork/types/lexorder-service";
import { z } from "zod";
import { expressProviderCode, findExpressCompany, guessExpressCompany, type ExpressProvider } from "./companies.js";

const kdniaoEndpoint = "https://api.kdniao.com/Ebusiness/EbusinessOrderHandle.aspx";
const kdniaoRecognitionSource = "https://v2.kdniao.com/api-recognise";
const kdniaoQuerySources = {
  "1002": "https://www.kdniao.com/api-track",
  "8001": "https://www.kdniao.com/api-monitor",
  "8002": "https://www.kdniao.com/api-trackexpress",
};
const kuaidi100Endpoint = "https://poll.kuaidi100.com/poll/query.do";
const kuaidi100RecognitionEndpoint = "https://www.kuaidi100.com/autonumber/auto";
const kuaidi100RecognitionSource = "https://api.kuaidi100.com/document/5f1106542977d50a94e10241.html";
const kuaidi100QuerySource = "https://api.kuaidi100.com/document/5f0ffb5ebc8da837cbd8aefc.html";

type KdniaoQueryType = keyof typeof kdniaoQuerySources;
type KdniaoConfig = { businessId: string; apiKey: string; requestType?: KdniaoQueryType; jdCustomerCode?: string };
type Kuaidi100Config = { customer: string; key: string };
type DeliveryStatus = ExpressTrackingSuccess["deliveryStatus"];
type Track = ExpressTrackingSuccess["tracks"][number];

export type TrackExpressOptions = {
  mode?: "manual" | "scheduled";
  signal?: AbortSignal;
  kdniao?: KdniaoConfig;
  kuaidi100?: Kuaidi100Config;
};

function configuredKdniao(): KdniaoConfig | undefined {
  const businessId = process.env.KDNIAO_EBUSINESS_ID?.trim();
  const apiKey = process.env.KDNIAO_API_KEY?.trim();
  const requestType = process.env.KDNIAO_TRACK_REQUEST_TYPE?.trim();
  const jdCustomerCode = process.env.KDNIAO_JD_CUSTOMER_CODE?.trim();
  return businessId && apiKey ? {
    businessId, apiKey, requestType: requestType === "1002" || requestType === "8001" ? requestType : "8002", jdCustomerCode,
  } : undefined;
}

function configuredKuaidi100(): Kuaidi100Config | undefined {
  const customer = process.env.KUAIDI100_CUSTOMER?.trim();
  const key = process.env.KUAIDI100_KEY?.trim();
  return customer && key ? { customer, key } : undefined;
}

async function requestJson(url: string | URL, signal: AbortSignal | undefined, form?: URLSearchParams): Promise<unknown> {
  const timeout = AbortSignal.timeout(6000);
  const response = await fetch(url, {
    method: form ? "POST" : "GET",
    headers: { Accept: "application/json" },
    body: form,
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error("物流平台返回 HTTP 错误。");
  return response.json();
}

function md5(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex");
}

function kdniaoRequest(
  config: KdniaoConfig, type: KdniaoQueryType | "2002", data: Record<string, string>, signal?: AbortSignal,
) {
  const requestData = JSON.stringify(data);
  return requestJson(kdniaoEndpoint, signal, new URLSearchParams({
    RequestType: type,
    EBusinessID: config.businessId,
    RequestData: requestData,
    DataSign: Buffer.from(md5(requestData + config.apiKey), "utf8").toString("base64"),
    DataType: "2",
  }));
}

function carrier(code: string | undefined, name?: string): ExpressCompany | undefined {
  if (!code) return undefined;
  const known = findExpressCompany(code);
  const parsed = ExpressCompanySchema.safeParse({ code: known?.code ?? code, name: known?.name ?? (name?.trim() || code) });
  return parsed.data;
}

function uniqueCarriers(companies: Array<ExpressCompany | undefined>): ExpressCompany[] {
  const unique = new Map<string, ExpressCompany>();
  for (const company of companies) if (company && !unique.has(company.code)) unique.set(company.code, company);
  return [...unique.values()];
}

function lookupCarrier(input: ExpressTrackingInput): ExpressCompany | undefined {
  return input.companyCode ? carrier(input.companyCode) : guessExpressCompany(input.trackingNumber);
}

function sameNumber(returned: string | undefined, expected: string): boolean {
  return !returned || returned.trim().toUpperCase() === expected;
}

function orderedTracks(tracks: Track[]): Track[] {
  const unique = new Map<string, Track>();
  for (const track of tracks) {
    const time = track.time.trim().replace(/^(\d{4}-\d{2}-\d{2})T(?=\d)/, "$1 ");
    const description = track.description.trim();
    if (time && description) unique.set(JSON.stringify([time, description]), { time, description });
  }
  return [...unique.values()].sort((a, b) => b.time.localeCompare(a.time) || a.description.localeCompare(b.description));
}

function unknownCompany(input: ExpressTrackingInput, companies: ExpressCompany[], sourceUrl: string): ExpressTrackingResult {
  return {
    status: "unknown_company", trackingNumber: input.trackingNumber, checkedAt: new Date().toISOString(), companies, sourceUrl,
    message: companies.length > 1 ? "该运单号对应多个快递公司，请按面单选择。" : "无法自动识别快递公司，请按面单填写公司编码。",
  };
}

function failure(
  input: ExpressTrackingInput, status: "not_configured" | "not_found" | "error", message: string, sourceUrl?: string,
): ExpressTrackingResult {
  return { status, trackingNumber: input.trackingNumber, companyCode: input.companyCode, message, sourceUrl, checkedAt: new Date().toISOString() };
}

function success(
  input: ExpressTrackingInput, provider: ExpressProvider, companyCode: string, deliveryStatus: DeliveryStatus,
  tracks: Track[], sourceUrl: string,
): ExpressTrackingSuccess {
  const basis = provider === "kdniao" ? "快递鸟返回的物流状态和轨迹。" : "快递100返回的物流状态和轨迹。";
  return {
    status: "ok", trackingNumber: input.trackingNumber, checkedAt: new Date().toISOString(),
    provider, companyCode, deliveryStatus, tracks: orderedTracks(tracks), basis, sourceUrl, message: "已获取物流轨迹。",
  };
}

const kdniaoRecognition = z.object({
  Success: z.boolean(),
  LogisticCode: z.string().optional(),
  Shippers: z.array(z.object({ ShipperCode: z.string(), ShipperName: z.string().optional() })).optional(),
});

async function identifyKdniao(config: KdniaoConfig, trackingNumber: string, signal?: AbortSignal): Promise<ExpressCompany[]> {
  const response = kdniaoRecognition.parse(await kdniaoRequest(config, "2002", { LogisticCode: trackingNumber }, signal));
  if (!response.Success || !sameNumber(response.LogisticCode, trackingNumber)) return [];
  return uniqueCarriers((response.Shippers ?? []).map(item => carrier(item.ShipperCode, item.ShipperName)));
}

const stateCode = z.union([z.string(), z.number()]).transform(value => String(value));
const kdniaoResponse = z.object({
  Success: z.boolean(),
  Reason: z.string().optional(),
  LogisticCode: z.string().optional(),
  ShipperCode: z.string().optional(),
  State: stateCode.optional(),
  Traces: z.array(z.object({ AcceptTime: z.string(), AcceptStation: z.string() })).optional(),
});

async function fetchKdniaoTrace(
  input: ExpressTrackingInput, config: KdniaoConfig, type: KdniaoQueryType,
  company: ExpressCompany | undefined, signal?: AbortSignal,
) {
  const params: Record<string, string> = { LogisticCode: input.trackingNumber };
  if (company) params.ShipperCode = expressProviderCode(company.code, "kdniao");
  const lastFour = input.phoneLastFour ?? input.phoneNumber?.slice(-4);
  if (lastFour && (!company || company.code === "SF")) params.CustomerName = lastFour;
  if (company?.code === "JD" && config.jdCustomerCode) params.CustomerName = config.jdCustomerCode;
  const result = kdniaoResponse.parse(await kdniaoRequest(config, type, params, signal));
  if (!sameNumber(result.LogisticCode, input.trackingNumber)) throw new Error("运单号不一致。");
  return result;
}

async function queryKdniao(
  input: ExpressTrackingInput, config: KdniaoConfig, type: KdniaoQueryType, signal?: AbortSignal,
): Promise<ExpressTrackingResult> {
  const sourceUrl = kdniaoQuerySources[type];
  try {
    let company = lookupCarrier(input);
    if (!company && type !== "8002") {
      const candidates = await identifyKdniao(config, input.trackingNumber, signal);
      if (candidates.length !== 1) return unknownCompany(input, candidates, kdniaoRecognitionSource);
      company = candidates[0];
    }
    let result = await fetchKdniaoTrace(input, config, type, company, signal);
    const companyRequired = !result.Success && /快递公司|物流公司|识别/.test(result.Reason ?? "");
    if (!company && !result.ShipperCode && (companyRequired || result.State === "0")) {
      const candidates = await identifyKdniao(config, input.trackingNumber, signal).catch(() => {
        signal?.throwIfAborted();
        return [];
      });
      if (candidates.length === 1) {
        company = candidates[0];
        result = await fetchKdniaoTrace(input, config, type, company, signal);
      } else if (companyRequired || candidates.length > 1) {
        return unknownCompany(input, candidates, kdniaoRecognitionSource);
      }
    }
    if (!result.Success) {
      if (/手机号|手机号码|后四位|后4位/.test(result.Reason ?? "")) {
        return failure(input, "error", "快递鸟需要寄件人或收件人的手机号后四位。", sourceUrl);
      }
      if (!/暂无轨迹|无轨迹|查无记录/.test(result.Reason ?? "")) {
        return failure(input, "error", "快递鸟查询失败，请检查服务权限、运单号及快递公司后重试。", sourceUrl);
      }
    }
    if (!result.Success || result.State === "0" || (!result.Traces?.length && result.State !== "3" && result.State !== "4")) {
      return failure(input, "not_found", "快递鸟暂未查到物流轨迹。", sourceUrl);
    }
    const resolved = carrier(result.ShipperCode) ?? company;
    if (!resolved) return unknownCompany(input, [], kdniaoRecognitionSource);
    if (input.companyCode && company?.code !== resolved.code) throw new Error("快递公司不一致。");
    const state = result.State;
    const status = state === "3" ? "signed" : state === "4" ? "exception" : state === "1" || state === "2" ? "in_transit" : "unknown";
    return success(input, "kdniao", resolved.code, status,
      (result.Traces ?? []).map(track => ({ time: track.AcceptTime, description: track.AcceptStation })), sourceUrl);
  } catch {
    signal?.throwIfAborted();
    return failure(input, "error", "暂时无法访问快递鸟，请稍后重试。", sourceUrl);
  }
}

const kuaidi100Recognition = z.array(z.object({ comCode: z.string(), name: z.string().optional() }));
const kuaidi100Response = z.object({
  status: stateCode.optional(),
  state: stateCode.optional(),
  nu: z.string().optional(),
  com: z.string().optional(),
  message: z.string().optional(),
  returnCode: stateCode.optional(),
  data: z.array(z.object({ time: z.string(), context: z.string() })).optional(),
});

function kuaidi100Status(state: string | undefined): DeliveryStatus {
  if (!state) return "unknown";
  if (state === "3" || /^30[1-4]$/.test(state)) return "signed";
  if (["2", "4", "6", "13", "14", "401"].includes(state) || /^(?:20[1-9]|210)$/.test(state)) return "exception";
  if (["0", "1", "5", "7", "8", "10", "11", "12", "501"].includes(state)) return "in_transit";
  return "unknown";
}

async function queryKuaidi100(input: ExpressTrackingInput, config: Kuaidi100Config, signal?: AbortSignal): Promise<ExpressTrackingResult> {
  try {
    let company = lookupCarrier(input);
    if (!company) {
      const url = new URL(kuaidi100RecognitionEndpoint);
      url.search = new URLSearchParams({ num: input.trackingNumber, key: config.key }).toString();
      const rows = kuaidi100Recognition.safeParse(await requestJson(url, signal));
      if (!rows.success) {
        return failure(input, "error", "快递100单号识别失败，请填写快递公司编码或检查接口权限。", kuaidi100RecognitionSource);
      }
      const candidates = uniqueCarriers(rows.data.map(item => carrier(item.comCode, item.name)));
      if (candidates.length !== 1) return unknownCompany(input, candidates, kuaidi100RecognitionSource);
      company = candidates[0];
    }
    if ((company.code === "SF" || company.code === "ZTO") && !input.phoneNumber) {
      return failure(input, "error", "快递100查询此快递需要寄件人或收件人的完整手机号。", kuaidi100QuerySource);
    }
    const param = JSON.stringify({ com: expressProviderCode(company.code, "kuaidi100"), num: input.trackingNumber, phone: input.phoneNumber });
    const sign = md5(param + config.key + config.customer).toUpperCase();
    const result = kuaidi100Response.parse(await requestJson(kuaidi100Endpoint, signal, new URLSearchParams({
      customer: config.customer, sign, param,
    })));
    if (!sameNumber(result.nu, input.trackingNumber) || (result.com && carrier(result.com)?.code !== company.code)) {
      throw new Error("运单号或快递公司不一致。");
    }
    if (result.status !== "200") {
      if (result.returnCode === "500" && /查询无结果|未查询到|暂无记录/.test(result.message ?? "")) {
        return failure(input, "not_found", "快递100暂未查到物流轨迹。", kuaidi100QuerySource);
      }
      return failure(input, "error", "快递100查询失败，请检查服务权限、运单号及快递公司后重试。", kuaidi100QuerySource);
    }
    const status = kuaidi100Status(result.state);
    if (!result.data?.length && status !== "signed" && status !== "exception") {
      return failure(input, "not_found", "快递100暂未查到物流轨迹。", kuaidi100QuerySource);
    }
    return success(input, "kuaidi100", company.code, status,
      (result.data ?? []).map(track => ({ time: track.time, description: track.context })), kuaidi100QuerySource);
  } catch {
    signal?.throwIfAborted();
    return failure(input, "error", "暂时无法访问快递100，请稍后重试。", kuaidi100QuerySource);
  }
}

export async function trackExpress(request: ExpressTrackingInput, options: TrackExpressOptions = {}): Promise<ExpressTrackingResult> {
  const input = ExpressTrackingInputSchema.parse(request);
  const { mode, signal } = options;
  const primary = options.kdniao ?? configuredKdniao();
  // 快递100实时查询只在用户主动发起时调用。自动检查使用快递鸟在途监控。
  const fallback = mode === "scheduled" ? undefined : options.kuaidi100 ?? configuredKuaidi100();
  if (!primary && !fallback) {
    const message = mode === "scheduled" ? "自动物流检查需要配置快递鸟在途监控服务。" : "物流查询尚未配置，请在服务端配置快递鸟或快递100。";
    return failure(input, "not_configured", message);
  }
  signal?.throwIfAborted();
  const first = primary
    ? await queryKdniao(input, primary, mode === "scheduled" ? "8001" : primary.requestType ?? "8002", signal)
    : undefined;
  if (first?.status === "ok") return first;
  if (fallback) {
    const second = await queryKuaidi100(input, fallback, signal);
    if (second.status !== "error" || !first || first.status === "error") return second;
  }
  return first ?? failure(input, "error", "物流查询失败，请稍后重试。");
}
