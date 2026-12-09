import type { z } from "zod";
import {
  ChronologyManagerSnapshotSchema, ChronologyManagerEventsPageSchema,
  type ChronologyManagerEventsInputSchema, type ChronologyManagerTopicPutSchema, type ChronologyManagerTopicDeleteSchema,
  type ChronologyManagerScopeSchema, type ChronologyManagerAckSchema,
  type ChronologyManagerRegisterMaterialsSchema,
} from "@legalwork/types/lexorder-chronology-manager";
import type { ChronologyScope } from "./chronology-client";

export const chronologyManagerKey = ({ client, workspaceId }: ChronologyScope) => ["chronology-manager", client.baseUrl, client.credentialScope, workspaceId];
const path = ({ workspaceId }: ChronologyScope) => `/workspaces/${encodeURIComponent(workspaceId)}/chronology/manager`;

export async function getChronologyManager(scope: ChronologyScope, signal?: AbortSignal) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope), { signal }));
}
export async function getManagerEvents(scope: ChronologyScope, body: z.input<typeof ChronologyManagerEventsInputSchema>, signal?: AbortSignal) {
  return ChronologyManagerEventsPageSchema.parse(await scope.client.lexorder(path(scope) + "/events", { method: "POST", body, signal }));
}
export async function putChronologyTopic(scope: ChronologyScope, viewId: string, body: z.input<typeof ChronologyManagerTopicPutSchema>) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope) + `/topics/${encodeURIComponent(viewId)}`, { method: "PUT", body }));
}
export async function deleteChronologyTopic(scope: ChronologyScope, viewId: string, body: z.input<typeof ChronologyManagerTopicDeleteSchema>) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope) + `/topics/${encodeURIComponent(viewId)}/delete`, { method: "POST", body }));
}
export async function setChronologyMaterialScope(scope: ChronologyScope, body: z.input<typeof ChronologyManagerScopeSchema>) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope) + "/material-scope", { method: "POST", body }));
}
export async function acknowledgeChronologyItem(scope: ChronologyScope, body: z.input<typeof ChronologyManagerAckSchema>) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope) + "/ack", { method: "POST", body }));
}
export async function registerChronologyMaterials(scope: ChronologyScope, body: z.input<typeof ChronologyManagerRegisterMaterialsSchema>) {
  return ChronologyManagerSnapshotSchema.parse(await scope.client.lexorder(path(scope) + "/materials", { method: "POST", body }));
}
