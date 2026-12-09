import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { MatterFeedResponseSchema } from "@legalwork/types/lexorder-watch";

export type { MatterFeedEvent, MatterFeedResponse } from "@legalwork/types/lexorder-watch";

export async function getMatterFeed(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return MatterFeedResponseSchema.parse(await client.lexorder("/workspaces/" + encodeURIComponent(workspaceId) + "/watch/feed", { signal }));
}
