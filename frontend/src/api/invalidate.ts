import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback } from "react";

function startsWith(key: QueryKey, prefix: QueryKey) {
  return prefix.every((part, i) => key[i] === part);
}

/**
 * Records link to each other (lists, record pages, the dashboard), so a change
 * refreshes every query. With about 150 records that's instant.
 */
export function useRefreshAll() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries(), [client]);
}

/**
 * After a delete: forget the deleted record's own queries (its page, timeline
 * and delete counts), which would now be 404s, and refresh everything else.
 */
export function useRefreshAfterDelete() {
  const client = useQueryClient();
  return useCallback(
    (gone: QueryKey) => {
      client.removeQueries({ predicate: (q) => startsWith(q.queryKey, gone) });
      return client.invalidateQueries({ predicate: (q) => !startsWith(q.queryKey, gone) });
    },
    [client],
  );
}
