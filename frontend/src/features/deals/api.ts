import { useMutation, useQuery } from "@tanstack/react-query";
import { del, get, patch, post, type Ref } from "../../api/client";
import { useRefreshAfterDelete, useRefreshAll } from "../../api/invalidate";
import type { StageKey } from "../../lib/stages";
import type { Activity } from "../activities/api";

export interface Deal {
  id: number;
  name: string;
  organization: Ref | null;
  main_contact: Ref | null;
  stage: StageKey;
  value: number;
  probability: number;
  expected_revenue: number;
  close_date: string;
  late: boolean;
  open: boolean;
  furthest_stage: StageKey;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface DealInput {
  name: string;
  organization_id: number | null;
  main_contact_id: number | null;
  stage: StageKey;
  value: number;
  probability: number;
  close_date: string;
}

export interface DealImpact {
  name: string;
  activities_deleted: number;
  activities_kept: number;
}

export interface MoveInput {
  stage: StageKey;
  after_id: number | null;
  before_id: number | null;
}

export interface MoveResult {
  deal: Deal;
  effects: { stage_changed: boolean; promoted_contact_id: number | null };
}

export const dealKeys = {
  all: ["deals"] as const,
  detail: (id: number) => ["deals", id] as const,
  timeline: (id: number) => ["deals", id, "timeline"] as const,
  impact: (id: number) => ["deals", id, "delete-impact"] as const,
};

export function useDeals() {
  return useQuery({ queryKey: dealKeys.all, queryFn: () => get<Deal[]>("/deals") });
}

export function useDeal(id: number) {
  return useQuery({ queryKey: dealKeys.detail(id), queryFn: () => get<Deal>(`/deals/${id}`) });
}

export function useDealTimeline(id: number) {
  return useQuery({ queryKey: dealKeys.timeline(id), queryFn: () => get<Activity[]>(`/deals/${id}/timeline`) });
}

export function useDealDeleteImpact(id: number | null, enabled = true) {
  return useQuery({
    queryKey: dealKeys.impact(id ?? 0),
    queryFn: () => get<DealImpact>(`/deals/${id}/delete-impact`),
    enabled: id !== null && enabled,
    gcTime: 0,
  });
}

export function useSaveDeal() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: Partial<DealInput> }) =>
      id ? patch<Deal>(`/deals/${id}`, data) : post<Deal>("/deals", data),
    onSuccess: refresh,
  });
}

export function useDeleteDeal() {
  const refresh = useRefreshAfterDelete();
  return useMutation({
    mutationFn: (id: number) => del(`/deals/${id}`),
    onSuccess: (_data, id) => refresh(dealKeys.detail(id)),
  });
}

export function moveDeal(id: number, data: MoveInput) {
  return post<MoveResult>(`/deals/${id}/move`, data);
}
