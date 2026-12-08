import feishu from "@/assets/brands/feishu.svg";
import dingtalk from "@/assets/brands/dingtalk.png";
import wecom from "@/assets/brands/wecom.png";
import { cn } from "@/lib/utils";

export type ServiceBrand = "feishu" | "dingtalk" | "wecom";
const brands = {
  feishu: { src: feishu, name: "飞书" },
  dingtalk: { src: dingtalk, name: "钉钉" },
  wecom: { src: wecom, name: "企业微信" },
};

/** Local, unmodified official-site assets; provenance lives in docs/nango-connectors.md. */
export function resolveServiceBrandIcon(service: string): string | undefined {
  return service === "feishu" || service === "dingtalk" || service === "wecom" ? brands[service].src : undefined;
}

export function ServiceBrandIcon({ service, className, decorative = true }: {
  service: ServiceBrand; className?: string; decorative?: boolean;
}) {
  const brand = brands[service];
  return <img src={brand.src} alt={decorative ? "" : brand.name} aria-hidden={decorative ? true : undefined}
    className={cn("size-5 shrink-0 object-contain", className)} />;
}
