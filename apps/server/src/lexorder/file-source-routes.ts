import { realpath } from "node:fs/promises";
import { z } from "zod";
import { SourceLocatorSchema } from "@legalwork/types/file-source";
import { sourceHash } from "../reviews/evidence.js";
import { ApiError } from "../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../project-storage-paths.js";
import { addRoute } from "../routes/registry.js";
import type { ChronologyRouteOptions } from "./chronology/routes.js";
import { renderFileSourcePage } from "./file-source-page.js";

const input = z.strictObject({ path: z.string().min(1).max(8192), locator: SourceLocatorSchema, page: z.int().positive().optional() });
const hiddenSupport = (path: string) => path.replaceAll("\\", "/").toLowerCase().split("/").some(part => part === ".legalwork" || part === ".opencode");
async function publicSource(workspace: WorkspaceRoots, path: string, expectedSha256: string) {
  if (hiddenSupport(path)) throw new ApiError(403, "source_scope", "Read archived sources through their owning report.");
  const file = resolveWorkspaceFile(workspace, path);
  try {
    const canonical = await realpath(file.path);
    if (hiddenSupport(canonical)) throw new ApiError(403, "source_scope", "Read archived sources through their owning report.");
    const source = await sourceHash(file.root, canonical);
    if (source.hash !== expectedSha256) throw new ApiError(409, "source_changed", "The saved source version changed.");
    return source;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(404, "source_missing", "The saved source is unavailable.");
  }
}
export function registerFileSourceRoutes(options: Pick<ChronologyRouteOptions, "routes" | "config" | "resolveWorkspace" | "requireClientScope" | "jsonResponse" | "readJsonBodyLimited">) {
  addRoute(options.routes, "POST", "/lexorder/workspaces/:id/source-page", "client", async ctx => {
    options.requireClientScope(ctx, "viewer");
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) throw new ApiError(403, "source_scope", "The source belongs to another project.");
    const parsed = input.safeParse(await options.readJsonBodyLimited(ctx.request, 128 * 1024));
    if (!parsed.success) throw new ApiError(400, "source_locator", "Invalid saved source location.");
    const { path, locator } = parsed.data;
    if (locator.archive || hiddenSupport(path)) throw new ApiError(403, "source_scope", "Read archived sources through their owning report.");
    const workspace = await options.resolveWorkspace(options.config, ctx.params.id);
    const source = await publicSource(workspace, path, locator.expectedSha256);
    if (locator.transcript) {
      await publicSource(workspace, locator.transcript.path, locator.transcript.sha256);
    }
    const kind = /\.pdf$/iu.test(path) ? "pdf" : /\.(?:png|jpe?g|webp)$/iu.test(path) ? "image" : null;
    if (!kind) throw new ApiError(400, "source_format", "Use the existing document or text viewer for this source.");
    const page = parsed.data.page ?? locator.page ?? (kind === "image" ? 1 : undefined);
    if (!page) throw new ApiError(422, "source_position", "The source has no verified physical page.");
    const result = await renderFileSourcePage(source.bytes, page, locator.quote, ctx.request.signal, kind);
    const response = options.jsonResponse({ ...result, sha256: source.hash });
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
