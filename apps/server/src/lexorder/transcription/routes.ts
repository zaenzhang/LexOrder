import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { TokenScope } from "../../types.js";
import { DASHSCOPE_MAX_BASE64_BYTES } from "./dashscope.js";
import type { createCnTranscriptionRegistry } from "./provider.js";

const chunkSchema = z.strictObject({
  provider: z.enum(["dashscope", "iflytek", "tencent"]),
  modelId: z.string().min(1).max(100),
  language: z.enum(["auto", "zh", "en", "de"]),
  audioBase64: z.string().min(1).max(DASHSCOPE_MAX_BASE64_BYTES),
  startMs: z.number().finite().min(0).max(7 * 24 * 60 * 60 * 1000),
});

export function registerCnTranscriptionRoutes(deps: {
  routes: Route[];
  registry: ReturnType<typeof createCnTranscriptionRegistry>;
  jsonResponse: (value: unknown) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<unknown>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
}) {
  const noStore = (value: unknown) => {
    const response = deps.jsonResponse(value);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  addRoute(deps.routes, "GET", "/lexorder/transcription/settings", "client", async ctx => {
    deps.requireClientScope(ctx, "viewer");
    return noStore(await deps.registry.status());
  });
  addRoute(deps.routes, "POST", "/lexorder/transcription/chunk", "client", async ctx => {
    deps.requireClientScope(ctx, "collaborator");
    const input = chunkSchema.safeParse(await deps.readJsonBodyLimited(ctx.request, DASHSCOPE_MAX_BASE64_BYTES + 4096));
    if (!input.success) throw new ApiError(400, "transcription_chunk_invalid", "录音片段参数无效，请从录音页重试。");
    return noStore(await deps.registry.transcribe(input.data, ctx.request.signal));
  });
}
