import { z } from "zod";
import { isValidDate } from "../../lib/dates";
import { idOrNull } from "../../lib/forms";
import type { Activity, ActivityInput, UserActivityType } from "./api";

export const activitySchema = z
  .object({
    type: z.enum(["note", "call", "email"], "Choose note, call or email"),
    description: z.string().trim().min(1, "Describe what happened"),
    occurred_at: z.string().refine((v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v), "Enter when it happened"),
    follow_up_date: z.string().refine((v) => v === "" || isValidDate(v), "Enter a follow-up date, or leave it empty"),
    contact_id: z.string(),
    deal_id: z.string(),
  })
  .refine((v) => v.contact_id !== "" || v.deal_id !== "", {
    path: ["contact_id"],
    message: "Link it to a contact or a deal",
  });

export type ActivityValues = z.infer<typeof activitySchema>;
export const ACTIVITY_FIELDS = [
  "type",
  "description",
  "occurred_at",
  "follow_up_date",
  "contact_id",
  "deal_id",
] as const;

export function activityValues(
  activity: Activity | null | undefined,
  defaults: Partial<ActivityValues>,
): ActivityValues {
  return {
    type: (activity && !activity.system ? activity.type : "call") as UserActivityType,
    description: activity?.description ?? "",
    occurred_at: activity ? activity.occurred_at.slice(0, 16) : "",
    follow_up_date: activity?.follow_up_date ?? "",
    contact_id: activity?.contact ? String(activity.contact.id) : "",
    deal_id: activity?.deal ? String(activity.deal.id) : "",
    ...(activity ? {} : defaults),
  };
}

export function toActivityInput(values: ActivityValues): ActivityInput {
  return {
    type: values.type,
    description: values.description.trim(),
    occurred_at: values.occurred_at.length === 16 ? `${values.occurred_at}:00` : values.occurred_at,
    follow_up_date: values.follow_up_date || null,
    contact_id: idOrNull(values.contact_id),
    deal_id: idOrNull(values.deal_id),
  };
}
