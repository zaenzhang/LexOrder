import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/react-app/design-system/surface";
import { OaSettings } from "./oa-settings-fixui3a";

export function OaOperationsPage({ client, onBack }: { client: LegalworkServerClient; onBack: () => void }) {
  return <div className="h-full min-h-0 overflow-y-auto @container">
    <div className="lw-page-content space-y-6">
      <SectionHeading size="page" title="律所 OA 案件同步"
        description="核对目标案件、字段差异和同步记录。地址、凭据、字段映射及调度在集成中配置。"
        action={<Button variant="outline" size="sm" onClick={onBack}>返回原位置</Button>} />
      <OaSettings client={client} presentation="operations" />
    </div>
  </div>;
}
