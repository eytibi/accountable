import { useMutation, useQuery } from "@tanstack/react-query";
import { del, get, patch, post, type Ref } from "../../api/client";
import { useRefreshAfterDelete, useRefreshAll } from "../../api/invalidate";
import type { ContactStatus } from "../../lib/stages";
import type { Activity } from "../activities/api";
import type { Deal } from "../deals/api";

export interface Contact {
  id: number;
  first_name: string;
  last_name: string;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  status: ContactStatus;
  organization: Ref | null;
  created_at: string;
  updated_at: string;
}

export interface ContactDetail extends Contact {
  deals: Deal[];
}

export interface ContactInput {
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  status: ContactStatus;
}

export interface ContactImpact {
  name: string;
  deals: number;
  activities_deleted: number;
  activities_kept: number;
}

export const contactKeys = {
  all: ["contacts"] as const,
  detail: (id: number) => ["contacts", id] as const,
  timeline: (id: number) => ["contacts", id, "timeline"] as const,
  impact: (id: number) => ["contacts", id, "delete-impact"] as const,
};

export function useContacts() {
  return useQuery({ queryKey: contactKeys.all, queryFn: () => get<Contact[]>("/contacts") });
}

export function useContact(id: number) {
  return useQuery({ queryKey: contactKeys.detail(id), queryFn: () => get<ContactDetail>(`/contacts/${id}`) });
}

export function useContactTimeline(id: number) {
  return useQuery({ queryKey: contactKeys.timeline(id), queryFn: () => get<Activity[]>(`/contacts/${id}/timeline`) });
}

export function useContactDeleteImpact(id: number | null, enabled = true) {
  return useQuery({
    queryKey: contactKeys.impact(id ?? 0),
    queryFn: () => get<ContactImpact>(`/contacts/${id}/delete-impact`),
    enabled: id !== null && enabled,
    gcTime: 0,
  });
}

export function useSaveContact() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ContactInput }) =>
      id ? patch<Contact>(`/contacts/${id}`, data) : post<Contact>("/contacts", data),
    onSuccess: refresh,
  });
}

export function useDeleteContact() {
  const refresh = useRefreshAfterDelete();
  return useMutation({
    mutationFn: (id: number) => del(`/contacts/${id}`),
    onSuccess: (_data, id) => refresh(contactKeys.detail(id)),
  });
}
