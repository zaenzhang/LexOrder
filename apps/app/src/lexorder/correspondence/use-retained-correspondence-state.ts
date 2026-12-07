import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

/** Session memory only: closing a panel must not discard an in-flight write's receipt. */
export function useRetainedCorrespondenceState<T extends object>(key: QueryKey, initial: () => T) {
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: initial,
    initialData: initial,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const state: T = query.data ?? initial();
  const read = () => queries.getQueryData<T>(key) ?? state;
  const update = (change: (current: T) => T) => {
    // A late response must not recreate state after the connection cache was cleared.
    queries.setQueryData<T>(key, current => current === undefined ? undefined : change(current));
  };
  return { state, read, update };
}
