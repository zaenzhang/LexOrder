import { ApiError } from "../../errors.js";

/** Keep opaque IDs unchanged; URL encoding alone does not protect dot segments. */
export function requireOaRemoteId(id: string, status: 400 | 502 = 400): string {
  if (!id.trim() || id.length > 500) {
    throw new ApiError(status, "lexorder_oa_remote_id", "OA 案件缺少有效的记录编号。");
  }
  // Both literal dots and %2E are normalized by URL. Reject the two dot IDs
  // before encoding rather than attempting to escape them a second time.
  if (id === "." || id === "..") {
    throw new ApiError(status, "lexorder_oa_remote_id",
      "OA 记录编号不能是路径点段（. 或 ..），请检查远端编号或接口映射。");
  }
  return id;
}
