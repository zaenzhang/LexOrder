import { DOMParser, type Node } from "@xmldom/xmldom";
import { MailError } from "./schemas.js";

/** Local text extraction only: never render HTML or request images/URLs. */
export function plainMailHtml(html: string): string {
  const document = new DOMParser({ onError: () => undefined }).parseFromString(html.replace(/<!DOCTYPE[^>]*>/gi, ""), "text/html");
  const pending: Array<Node | string> = [document];
  const text: string[] = [];
  let visited = 0;
  while (pending.length) {
    const node = pending.pop();
    if (node === undefined) break;
    if (typeof node === "string") { text.push(node); continue; }
    if (++visited > 200_000) throw new MailError("mail_body_too_complex", "邮件 HTML 结构过于复杂，请在邮箱客户端导出纯文本。");
    const name = node.nodeName.toLowerCase();
    if (["script", "style", "noscript", "iframe", "object", "head"].includes(name)) continue;
    if (node.nodeType === 3 || node.nodeType === 4) { text.push(node.nodeValue ?? ""); continue; }
    if (name === "br") { text.push("\n"); continue; }
    if (["p", "div", "tr", "li", "blockquote", "h1", "h2", "h3", "section"].includes(name)) pending.push("\n");
    for (let index = node.childNodes.length - 1; index >= 0; index--) {
      const child = node.childNodes.item(index);
      if (child) pending.push(child);
    }
  }
  return text.join("").replace(/\n{3,}/g, "\n\n").trim();
}
