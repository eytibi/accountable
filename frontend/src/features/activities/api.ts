import { useMutation } from "@tanstack/react-query";
import { del, patch, post, type Ref } from "../../api/client";
import { useRefreshAll } from "../../api/invalidate";
import type { StageKey } from "../../lib/stages";

export type UserActivityType = "note" | "call" | "email";
export type ActivityType = UserActivityType | "stage_change" | "status_change";

export interface Activity {
  id: number;
  type: ActivityType;
  system: boolean;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean;
  follow_up_state: "overdue" | "upcoming" | "later" | null;
  from_stage: StageKey | null;
  to_stage: StageKey | null;
  contact: Ref | null;
  deal: Ref | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityInput {
  type: UserActivityType;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  contact_id: number | null;
  deal_id: number | null;
}

export function useSaveActivity() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: Partial<ActivityInput> }) =>
      id ? patch<Activity>(`/activities/${id}`, data) : post<Activity>("/activities", data),
    onSuccess: refresh,
  });
}

export function useSetDone() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) => patch<Activity>(`/activities/${id}`, { done }),
    onSettled: refresh,
  });
}

export function useDeleteActivity() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: (id: number) => del(`/activities/${id}`), onSuccess: refresh });
}
