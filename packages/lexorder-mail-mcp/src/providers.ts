import { randomUUID } from "node:crypto";
import {
  MailAccountInputSchema, MailAccountSecretSchema, MailAccountSummarySchema, MailError,
  type MailAccountInput, type MailAccountSecret, type MailProvider,
} from "./schemas.js";

export type MailProviderPreset = {
  id: MailProvider; label: string;
  imap: { host: string; port: number; security: "tls" | "starttls" };
  smtp: { host: string; port: number; security: "tls" | "starttls" };
  helpUrls: string[]; notes: string;
};
const neteaseHelp = "https://help.mail.126.com/faqDetail.do?code=d7a5dc8471cd0c0e8b4b8f4f8e49998b374173cfe9171305fa1ce630d7f67ac25c12dcb3d46222b6";
const neteaseAuthorization = "https://help.mail.126.com/faqDetail.do?code=d7a5dc8471cd0c0e8b4b8f4f8e49998b374173cfe9171305fa1ce630d7f67ac286624f309a1a7089";
export const providerPresets: MailProviderPreset[] = [
  { id: "163", label: "网易 163 邮箱", imap: { host: "imap.163.com", port: 993, security: "tls" },
    smtp: { host: "smtp.163.com", port: 465, security: "tls" }, helpUrls: [neteaseHelp, neteaseAuthorization],
    notes: "先在邮箱设置开启 IMAP/SMTP 服务，使用客户端授权码；登录名填写完整邮箱地址。" },
  { id: "126", label: "网易 126 邮箱", imap: { host: "imap.126.com", port: 993, security: "tls" },
    smtp: { host: "smtp.126.com", port: 465, security: "tls" }, helpUrls: [neteaseHelp, neteaseAuthorization],
    notes: "先开启 IMAP/SMTP 服务，使用客户端授权码；登录名填写完整邮箱地址。" },
  { id: "qq", label: "QQ 邮箱", imap: { host: "imap.qq.com", port: 993, security: "tls" },
    smtp: { host: "smtp.qq.com", port: 465, security: "tls" },
    helpUrls: ["https://help.mail.qq.com/detail/108/1089", "https://help.mail.qq.com/detail/106/985"],
    notes: "在账号设置开启 IMAP/SMTP，生成第三方客户端授权码；登录名填写完整邮箱地址。" },
  { id: "aliyun", label: "阿里邮箱企业版", imap: { host: "imap.qiye.aliyun.com", port: 993, security: "tls" },
    smtp: { host: "smtp.qiye.aliyun.com", port: 465, security: "tls" },
    helpUrls: ["https://help.aliyun.com/zh/document_detail/36576.html", "https://help.aliyun.com/zh/document_detail/444269.html"],
    notes: "使用完整邮箱地址与三方客户端安全密码。企业管理员需开放相关协议；官方 SMTP 587 端口暂未开通。" },
  { id: "tencent", label: "腾讯企业邮箱", imap: { host: "imap.exmail.qq.com", port: 993, security: "tls" },
    smtp: { host: "smtp.exmail.qq.com", port: 465, security: "tls" },
    helpUrls: ["https://main.qcloudimg.com/raw/document/product/pdf/613_46019_cn.pdf"],
    notes: "使用完整邮箱地址；开启安全登录的账号使用客户端专用密码，并由管理员开放客户端服务。只采用 SSL 加密端口。" },
];

/** Called only by trusted settings code; the authorization code never enters MCP arguments. */
export function createAccount(input: MailAccountInput, previous?: MailAccountSecret): MailAccountSecret {
  const parsed = MailAccountInputSchema.parse(input);
  if (previous && parsed.id && parsed.id !== previous.id) throw new MailError("account_mismatch", "更新的邮箱账号不一致。");
  const preset = providerPresets.find(item => item.id === parsed.provider);
  const imap = parsed.imap ?? preset?.imap;
  const smtp = parsed.smtp ?? preset?.smtp;
  if (!imap || !smtp) throw new MailError("mail_server_required", "请填写 IMAP 和 SMTP 服务器、端口与加密方式。");
  return MailAccountSecretSchema.parse({ ...parsed, id: previous?.id ?? parsed.id ?? randomUUID(),
    username: parsed.username ?? parsed.email, imap, smtp, createdAt: previous?.createdAt ?? new Date().toISOString() });
}

export function accountSummary(account: MailAccountSecret) {
  const { authorizationCode: _secret, ...summary } = account;
  return MailAccountSummarySchema.parse(summary);
}
