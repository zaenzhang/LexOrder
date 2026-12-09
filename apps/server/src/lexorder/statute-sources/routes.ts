import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type Route } from "../../routes/registry.js";
import type { ServerConfig } from "../../types.js";
import { sourceMarkdownPath } from "./registry.js";
import {
  cancelStatuteSource, deleteStatuteSource, getStatuteSourceStatus, importStatuteSource,
  startStatuteSourceDownload, StatuteDownloadInputSchema, StatuteImportInputSchema,
  type LocalStatuteUpload,
} from "./service.js";

async function jsonInput<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const input: unknown = await request.json();
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_statute_source_input", "Invalid statute source settings", { issues: parsed.error.issues });
  return parsed.data;
}

export function registerStatuteSourceRoutes(routes: Route[], config: ServerConfig): void {
  const path = "/lexorder/statutes/sources/lawrefbook";
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  addRoute(routes, "GET", path, "host", async () => response(await getStatuteSourceStatus(config)));
  addRoute(routes, "POST", `${path}/download`, "host", async ctx =>
    response(await startStatuteSourceDownload(config, await jsonInput(ctx.request, StatuteDownloadInputSchema))));
  addRoute(routes, "POST", `${path}/cancel`, "host", async () => response(await cancelStatuteSource(config)));
  addRoute(routes, "DELETE", path, "host", async () => response(await deleteStatuteSource(config)));
  addRoute(routes, "POST", `${path}/import`, "host", async ctx => {
    if (!ctx.request.headers.get("content-type")?.includes("multipart/form-data")) {
      return response(await importStatuteSource(config, await jsonInput(ctx.request, StatuteImportInputSchema)));
    }
    const form = await ctx.request.formData();
    const files: LocalStatuteUpload[] = [];
    for (const [field, value] of form.entries()) {
      const file: unknown = value;
      if (!(file instanceof File)) continue;
      const name = field.startsWith("files:") ? field.slice(6) : file.name;
      if (!/\.zip$/iu.test(name) && !sourceMarkdownPath(name)) continue;
      files.push({ name, bytes: new Uint8Array(await file.arrayBuffer()) });
    }
    if (!files.length) throw new ApiError(400, "lexorder_statute_source_files", "Choose a ZIP archive or a statute source folder");
    return response(await importStatuteSource(config, { files }));
  });
}
