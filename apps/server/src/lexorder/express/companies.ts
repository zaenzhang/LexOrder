export type ExpressProvider = "kdniao" | "kuaidi100";

// 快递鸟编码表 https://www.kdniao.com/message/detail/116110
// 快递100编码表 https://api.kuaidi100.com/document/Kdlist
export const EXPRESS_COMPANIES = [
  { code: "SF", name: "顺丰速运", kuaidi100: "shunfeng" },
  { code: "EMS", name: "邮政 EMS", kuaidi100: "ems" },
  { code: "YZPY", name: "邮政快递包裹", kuaidi100: "youzhengguonei" },
  { code: "JD", name: "京东快递", kuaidi100: "jingdong" },
  { code: "ZTO", name: "中通快递", kuaidi100: "zhongtong" },
  { code: "STO", name: "申通快递", kuaidi100: "shentong" },
  { code: "YTO", name: "圆通速递", kuaidi100: "yuantong" },
  { code: "YD", name: "韵达速递", kuaidi100: "yunda" },
  { code: "JTSD", name: "极兔速递", kuaidi100: "jtexpress" },
  { code: "DBL", name: "德邦快递", kuaidi100: "debangkuaidi" },
  { code: "ZJS", name: "宅急送", kuaidi100: "zhaijisong" },
  { code: "ANEKY", name: "安能快运", kuaidi100: "annengwuliu" },
] satisfies Array<{ code: string; name: string; kuaidi100: string }>;

export function findExpressCompany(code: string) {
  const normalized = code.trim().toUpperCase();
  return EXPRESS_COMPANIES.find(company => company.code === normalized || company.kuaidi100.toUpperCase() === normalized);
}

export function expressProviderCode(code: string, provider: ExpressProvider): string {
  const company = findExpressCompany(code);
  return provider === "kdniao" ? company?.code ?? code.toUpperCase() : company?.kuaidi100 ?? code.toLowerCase();
}

export function guessExpressCompany(trackingNumber: string) {
  const number = trackingNumber.normalize("NFKC").replace(/\s+/gu, "").toUpperCase();
  // Shared numeric ranges are left to the carrier recognition APIs.
  const prefixes: Array<[RegExp, string]> = [
    [/^SF\d{10,15}(?:LC)?$/, "SF"],
    [/^JD[A-Z]?\d{10,18}$/, "JD"],
    [/^JT\d{10,18}$/, "JTSD"],
    [/^E[A-Z]\d{9}CN$/, "EMS"],
  ];
  const match = prefixes.find(([pattern]) => pattern.test(number));
  return match ? findExpressCompany(match[1]) : undefined;
}
