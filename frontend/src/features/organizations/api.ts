import { useMutation, useQuery } from "@tanstack/react-query";
import { del, get, patch, post } from "../../api/client";
import { useRefreshAfterDelete, useRefreshAll } from "../../api/invalidate";
import type { Contact } from "../contacts/api";
import type { Deal } from "../deals/api";

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationRow extends Organization {
  contact_count: number;
  open_deal_count: number;
  open_value: number;
}

export interface OrganizationDetail extends Organization {
  contacts: Contact[];
  deals: Deal[];
}

export interface OrganizationInput {
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
}

export const organizationKeys = {
  all: ["organizations"] as const,
  detail: (id: number) => ["organizations", id] as const,
  impact: (id: number) => ["organizations", id, "delete-impact"] as const,
};

export function useOrganizations() {
  return useQuery({ queryKey: organizationKeys.all, queryFn: () => get<OrganizationRow[]>("/organizations") });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: organizationKeys.detail(id),
    queryFn: () => get<OrganizationDetail>(`/organizations/${id}`),
  });
}

export function useOrganizationDeleteImpact(id: number | null, enabled = true) {
  return useQuery({
    queryKey: organizationKeys.impact(id ?? 0),
    queryFn: () => get<{ name: string; contacts: number; deals: number }>(`/organizations/${id}/delete-impact`),
    enabled: id !== null && enabled,
    gcTime: 0,
  });
}

export function useSaveOrganization() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: OrganizationInput }) =>
      id ? patch<Organization>(`/organizations/${id}`, data) : post<Organization>("/organizations", data),
    onSuccess: refresh,
  });
}

export function useDeleteOrganization() {
  const refresh = useRefreshAfterDelete();
  return useMutation({
    mutationFn: (id: number) => del(`/organizations/${id}`),
    onSuccess: (_data, id) => refresh(organizationKeys.detail(id)),
  });
}
