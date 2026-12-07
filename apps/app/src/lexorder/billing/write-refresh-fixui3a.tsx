import { useState } from "react";

type RefreshFailure = { revision: number; error: unknown };

/** A successful write stays successful even when its follow-up GET fails. */
export function useBillingWriteRefresh(revision: number, onSaved: () => Promise<void>) {
  const [failure, setFailure] = useState<RefreshFailure | null>(null);
  const refresh = async () => {
    setFailure(null);
    try { await onSaved(); }
    catch (error) { setFailure({ revision, error }); }
  };
  return { refresh, failure: failure && revision <= failure.revision ? failure : null };
}

export function BillingWriteRefreshError({ failure }: { failure: RefreshFailure | null }) {
  return failure ? <p role="alert" className="text-sm text-destructive">
    本次写入已完成，但随后读取账务失败。可使用上方“刷新账务”核对最新记录。
    {failure.error instanceof Error && `详细信息：${failure.error.message}`}
  </p> : null;
}
