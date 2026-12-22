import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, get, patch, type Ref } from "../../api/client";
import { useRefreshAll } from "../../api/invalidate";
import { useToast } from "../../components/Toast";
import type { StageKey } from "../../lib/stages";
import type { Activity } from "../activities/api";

export interface Dashboard {
  today: string;
  kpis: {
    open_value: number;
    open_count: number;
    late_count: number;
    expected_revenue: number;
    won_this_month_value: number;
    won_this_month_count: number;
    won_last_month_value: number;
    won_change_pct: number | null;
    last_month: string;
    win_rate: number | null;
    win_rate_won: number;
    win_rate_lost: number;
  };
  monthly: { month: string; won_value: number; won_count: number; lost_count: number }[];
  forecast: { month: string; expected_revenue: number; count: number }[];
  funnel: { stage: StageKey; value: number; count: number; pct_of_new: number }[];
  follow_ups: { overdue: Activity[]; upcoming: Activity[] };
  recent: Activity[];
}

export type { Ref };

export const dashboardKey = ["dashboard"] as const;

/** Fetched again every time the dashboard opens (R-DASH-7). */
export function useDashboard() {
  return useQuery({ queryKey: dashboardKey, queryFn: () => get<Dashboard>("/dashboard"), refetchOnMount: "always" });
}

/**
 * "Mark done" takes the follow-up off the list straight away (R-DASH-5).
 * The toasts live here, not in `mutate()` callbacks: the row unmounts at once,
 * and TanStack Query skips those callbacks for an unmounted caller.
 */
export function useMarkDone() {
  const client = useQueryClient();
  const refresh = useRefreshAll();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => patch<Activity>(`/activities/${id}`, { done: true }),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: dashboardKey });
      const previous = client.getQueryData<Dashboard>(dashboardKey);
      if (previous) {
        client.setQueryData<Dashboard>(dashboardKey, {
          ...previous,
          follow_ups: {
            overdue: previous.follow_ups.overdue.filter((a) => a.id !== id),
            upcoming: previous.follow_ups.upcoming.filter((a) => a.id !== id),
          },
        });
      }
      return { previous };
    },
    onSuccess: () => toast.success("Follow-up marked done"),
    onError: (error, _id, context) => {
      if (context?.previous) client.setQueryData(dashboardKey, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: () => refresh(),
  });
}
