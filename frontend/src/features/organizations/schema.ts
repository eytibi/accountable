import { z } from "zod";
import { INDUSTRIES } from "../../lib/stages";
import { orNull } from "../../lib/forms";
import type { Organization, OrganizationInput } from "./api";

const WEBSITE = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i;

export const organizationSchema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  website: z
    .string()
    .trim()
    .refine((v) => v === "" || WEBSITE.test(v), "Enter a website such as example.com"),
  industry: z
    .string()
    .refine((v) => v === "" || (INDUSTRIES as readonly string[]).includes(v), "Choose an industry from the list"),
  notes: z.string(),
});

export type OrganizationValues = z.infer<typeof organizationSchema>;
export const ORGANIZATION_FIELDS = ["name", "website", "industry", "notes"] as const;

export function organizationValues(org?: Organization | null): OrganizationValues {
  return { name: org?.name ?? "", website: org?.website ?? "", industry: org?.industry ?? "", notes: org?.notes ?? "" };
}

export function toOrganizationInput(values: OrganizationValues): OrganizationInput {
  return {
    name: values.name.trim(),
    website: orNull(values.website),
    industry: orNull(values.industry),
    notes: orNull(values.notes),
  };
}
