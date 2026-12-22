import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { errorMessage } from "../../api/client";
import { useRefreshAll } from "../../api/invalidate";
import { useToast } from "../../components/Toast";
import { dealKeys, moveDeal, type Deal, type MoveInput } from "../deals/api";
import { applyMove } from "./board";

/**
 * Moves a card. The deals list changes at once, so every total updates on
 * drop (R-PIPE-4); if the server refuses, the list goes back and a toast says why.
 */
export function useMoveDeal() {
  const client = useQueryClient();
  const refresh = useRefreshAll();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: ({ id, move }: { id: number; move: MoveInput; previous: Deal[] | undefined }) => moveDeal(id, move),
    onError: (error, { previous }) => {
      if (previous) client.setQueryData(dealKeys.all, previous);
      toast.error(`The move wasn't saved. ${errorMessage(error)}`);
    },
    onSettled: () => refresh(),
  });

  return useCallback(
    (id: number, move: MoveInput) => {
      const previous = client.getQueryData<Deal[]>(dealKeys.all);
      // Synchronous, so the board never shows the old order between drop and save.
      void client.cancelQueries({ queryKey: dealKeys.all });
      if (previous) client.setQueryData(dealKeys.all, applyMove(previous, id, move));
      mutation.mutate({ id, move, previous });
    },
    [client, mutation],
  );
}
