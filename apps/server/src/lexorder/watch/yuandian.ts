import type { MatterFacts } from "@legalwork/types/lexorder-matter";
import { z } from "zod";
import { normalizeCourtCaseNumber } from "../sms/parser.js";

const api = "https://open.chineselaw.com";
const library = "https://ydzk.chineselaw.com";
const caseDocs = api + "/api-docs/rh_ptal_search.html";
const companyDocs = api + "/api-docs/rh_enterpriseSearch.html";
const litigationDocs = api + "/api-square/31/";
const maxCases = 50;
const maxLitigationPages = 2;

const envelope = z.object({
  status: z.string().optional(),
  code: z.number().optional(),
  data: z.unknown(),
});
const casesSchema = z.object({
  total: z.union([z.number(), z.object({ value: z.number() })]).optional(),
  lst: z.array(z.object({
    id: z.string().min(1),
    ah: z.string().optional(),
    title: z.string().optional(),
    jbdw: z.string().optional(),
    cprq: z.string().optional(),
    content: z.string().optional(),
    url: z.string().optional(),
  })),
});
const companiesSchema = z.array(z.object({
  id: z.string().min(1),
  企业名称: z.string(),
}));
const litigationSchema = z.object({
  hasMore: z.boolean(),
  list: z.array(z.object({
    文书id: z.string().min(1),
    标题: z.string().optional(),
    案号: z.string().optional(),
    时间: z.string().optional(),
  })),
});

export type YuandianFinding = {
  id: string;
  kind: "judgment" | "enterprise-litigation";
  title: string;
  caseNumber?: string;
  court?: string;
  decisionDate?: string;
  status: "draft";
  basis: string[];
  sourceLinks: string[];
  notes: string[];
};

function normalizedName(name: string) {
  return name.normalize("NFKC").replace(/\s+/gu, "");
}

function caseNumberKey(value: string) {
  return normalizeCourtCaseNumber(value) ?? normalizedName(value);
}

function dateOnly(value: string | undefined) {
  const parsed = z.iso.date().safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function detailLink(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value, library);
    if (url.origin === library && url.pathname.startsWith("/ydzk/caseDetail/case/")) return url.href;
  } catch {
    return undefined;
  }
}

export function yuandianWatchClient(options: {
  apiKey?: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
} = {}) {
  const apiKey = (options.apiKey ?? process.env.YUANDIAN_API_KEY)?.trim();
  const fetcher = options.fetcher ?? fetch;
  const resultCache = new Map<string, Promise<unknown>>();

  async function request<T extends z.ZodType>(
    path: string, schema: T, params: Record<string, string>, body?: Record<string, unknown>,
  ): Promise<z.output<T>> {
    options.signal?.throwIfAborted();
    const url = new URL(path, api);
    url.search = new URLSearchParams(params).toString();
    const key = JSON.stringify([url.href, body]);
    let response = resultCache.get(key);
    if (!response) {
      response = (async () => {
        const timeout = AbortSignal.timeout(10_000);
        const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
        const reply = await fetcher(url, {
          method: body ? "POST" : "GET",
          headers: {
            "X-API-Key": apiKey ?? "",
            Accept: "application/json",
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          body: body && JSON.stringify(body),
          signal,
          redirect: "error",
        });
        if (!reply.ok) throw new Error(`元典接口返回 HTTP ${reply.status}。`);
        const parsed = envelope.safeParse(await reply.json());
        if (!parsed.success) throw new Error("元典返回了无法识别的响应。");
        const result = parsed.data;
        if (!(result.code === 200 || (result.code === undefined && result.status === "success"))
          || (result.status !== undefined && result.status !== "success")) {
          throw new Error("元典未完成查询，请检查密钥权限、积分或服务状态。");
        }
        return result.data;
      })();
      resultCache.set(key, response);
    }
    const data = await response.finally(() => {
      // Case responses can include full text. Share in-flight calls without retaining it for the whole run.
      if (body && resultCache.get(key) === response) resultCache.delete(key);
    });
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new Error("元典返回的文书列表格式无法识别。");
    return parsed.data;
  }

  return {
    enabled: Boolean(apiKey),
    async query(facts: Pick<MatterFacts, "caseNumber" | "parties">, since: string) {
      const findings = new Map<string, YuandianFinding>();
      const notes = new Set<string>();
      if (!apiKey) return { findings: [], notes: ["尚未配置元典密钥，未查询外部案件信息。"] };
      const caseNumber = facts.caseNumber.trim();
      const enterpriseNames = [...new Set(facts.parties.flatMap(party =>
        party.type === "organization" ? [party.organizationName.trim()] : []).filter(Boolean))];
      const people = [...new Set(facts.parties.flatMap(party =>
        party.type === "person" ? [party.name.trim()] : []).filter(Boolean))];

      type CaseQuery = { ah: string } | { ssqy: string } | { qw: string };
      const queries: CaseQuery[] = caseNumber ? [{ ah: caseNumber }] : [
        ...enterpriseNames.map(ssqy => ({ ssqy })),
        ...people.map(qw => ({ qw })),
      ];
      for (const query of queries) {
        options.signal?.throwIfAborted();
        try {
          const result = await request("/open/rh_ptal_search", casesSchema, {}, {
            ...query, top_k: maxCases, ...("ah" in query ? {} : { ja_start: since }),
          });
          const total = typeof result.total === "number" ? result.total : result.total?.value;
          if (result.lst.length === maxCases || (total !== undefined && total > result.lst.length)) {
            notes.add("元典裁判文书检索达到了单次返回上限。");
          }
          for (const item of result.lst) {
            if ("ah" in query && (!item.ah || caseNumberKey(item.ah) !== caseNumberKey(query.ah))) continue;
            if ("qw" in query && !normalizedName(`${item.title ?? ""}${item.content ?? ""}`).includes(normalizedName(query.qw))) continue;
            const id = `judgment:${item.id}`;
            const link = detailLink(item.url);
            findings.set(id, {
              id, kind: "judgment", title: item.title?.trim() || item.ah?.trim() || "元典裁判文书",
              caseNumber: item.ah, court: item.jbdw, decisionDate: dateOnly(item.cprq), status: "draft",
              basis: [
                "ah" in query ? "元典普通案例关键词检索，案号一致" : "元典普通案例关键词检索，当事人关键词命中",
                `元典案例 ID ${item.id}`,
              ],
              sourceLinks: link ? [link, caseDocs] : [caseDocs],
              notes: "ah" in query ? [] : ["按名称检索的线索，需核对当事人身份和案件关联。"],
            });
          }
        } catch {
          options.signal?.throwIfAborted();
          notes.add("元典裁判文书查询失败，请检查密钥权限、积分或网络。");
        }
      }

      for (const name of enterpriseNames) {
        options.signal?.throwIfAborted();
        try {
          const companies = await request("/open/rh_enterpriseSearch", companiesSchema, { name, top_k: "50" });
          const exact = companies.filter(company => normalizedName(company.企业名称) === normalizedName(name));
          const ids = [...new Set(exact.map(company => company.id))];
          if (ids.length !== 1) {
            notes.add(`元典未能按全名唯一定位企业「${name}」，已跳过企业涉诉查询。`);
            continue;
          }
          for (let page = 1; page <= maxLitigationPages; page++) {
            const result = await request("/open/rh_enterpriseWritList", litigationSchema, { id: ids[0], pageNo: String(page) });
            for (const item of result.list) {
              if (findings.has(`judgment:${item.文书id}`)) continue;
              const id = `enterprise-litigation:${item.文书id}`;
              findings.set(id, {
                id, kind: "enterprise-litigation", title: item.标题?.trim() || item.案号?.trim() || "元典企业涉诉文书",
                caseNumber: item.案号, decisionDate: dateOnly(item.时间), status: "draft",
                basis: [`元典企业涉诉文书列表，企业全名匹配「${name}」`, `元典涉诉文书 ID ${item.文书id}`],
                sourceLinks: [litigationDocs, companyDocs],
                notes: ["此条为企业涉诉摘要，需核对与当前案件的关联。"],
              });
            }
            if (!result.hasMore) break;
            if (page === maxLitigationPages) notes.add(`元典企业「${name}」涉诉列表仅检查前 ${maxLitigationPages} 页，仍有其他结果。`);
          }
        } catch {
          options.signal?.throwIfAborted();
          notes.add("元典企业涉诉查询失败，请检查密钥权限、积分或网络。");
        }
      }
      return { findings: [...findings.values()], notes: [...notes] };
    },
  };
}
