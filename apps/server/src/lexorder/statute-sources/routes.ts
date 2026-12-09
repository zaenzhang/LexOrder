import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type Route } from "../../routes/registry.js";
import type { ServerConfig } from "../../types.js";
import { statuteSource, statuteSources, type StatuteSource } from "./registry.js";
import {
  cancelStatuteSource, deleteStatuteSource, getStatuteSourceStatus, importStatuteSource,
  startStatuteSourceDownload, StatuteDownloadInputSchema, StatuteImportInputSchema,
  type LocalStatuteUpload, type SourceKind,
} from "./service.js";

async function jsonInput<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const input: unknown = await request.json();
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_statute_source_input", "Invalid statute source settings", { issues: parsed.error.issues });
  return parsed.data;
}

function sourceFor(id: string | undefined, kind: SourceKind): StatuteSource {
  const source = statuteSource(id);
  if (!source || (kind === "cases" && source.format !== "prebuilt-json")) {
    throw new ApiError(404, "lexorder_statute_source_unknown", "Unknown data source", { id });
  }
  return source;
}

/** Statute sources at /lexorder/statutes/sources/:id; case data at /lexorder/cases/sources/:id. */
export function registerStatuteSourceRoutes(routes: Route[], config: ServerConfig): void {
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  addRoute(routes, "GET", "/lexorder/statutes/sources", "host", async () =>
    response(await Promise.all(statuteSources.map(source => getStatuteSourceStatus(config, source)))));
  for (const kind of ["statutes", "cases"] as const) {
    const path = `/lexorder/${kind}/sources/:id`;
    addRoute(routes, "GET", path, "host", async ctx => response(await getStatuteSourceStatus(config, sourceFor(ctx.params.id, kind), kind)));
    addRoute(routes, "POST", `${path}/download`, "host", async ctx => response(await startStatuteSourceDownload(
      config, await jsonInput(ctx.request, StatuteDownloadInputSchema), sourceFor(ctx.params.id, kind), kind)));
    addRoute(routes, "POST", `${path}/cancel`, "host", async ctx => response(await cancelStatuteSource(config, sourceFor(ctx.params.id, kind), kind)));
    addRoute(routes, "DELETE", path, "host", async ctx => response(await deleteStatuteSource(config, sourceFor(ctx.params.id, kind), kind)));
    addRoute(routes, "POST", `${path}/import`, "host", async ctx => {
      const source = sourceFor(ctx.params.id, kind);
      if (!ctx.request.headers.get("content-type")?.includes("multipart/form-data")) {
        return response(await importStatuteSource(config, await jsonInput(ctx.request, StatuteImportInputSchema), source, kind));
      }
      const form = await ctx.request.formData();
      const files: LocalStatuteUpload[] = [];
      for (const [field, value] of form.entries()) {
        const file: unknown = value;
        if (!(file instanceof File)) continue;
        const name = field.startsWith("files:") ? field.slice(6) : file.name;
        files.push({ name, bytes: new Uint8Array(await file.arrayBuffer()) });
      }
      if (!files.length) throw new ApiError(400, "lexorder_statute_source_files", "Choose a ZIP or tar.gz archive or a statute source folder");
      return response(await importStatuteSource(config, { files }, source, kind));
    });
  }
}
