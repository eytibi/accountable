import { z } from "zod";
import { idOrNull, orNull } from "../../lib/forms";
import type { Contact, ContactInput } from "./api";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const contactSchema = z.object({
  first_name: z.string().trim().min(1, "Enter a first name"),
  last_name: z.string().trim().min(1, "Enter a last name"),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || EMAIL.test(v), "Enter a valid email address"),
  phone: z.string(),
  job_title: z.string(),
  organization_id: z.string(),
  status: z.enum(["lead", "qualified", "customer"], "Choose a status"),
});

export type ContactValues = z.infer<typeof contactSchema>;
export const CONTACT_FIELDS = [
  "first_name",
  "last_name",
  "email",
  "phone",
  "job_title",
  "organization_id",
  "status",
] as const;

const NEW_CONTACT: ContactValues = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  job_title: "",
  organization_id: "",
  status: "lead",
};

export function contactValues(contact?: Contact | null, defaults: Partial<ContactValues> = {}): ContactValues {
  if (!contact) return { ...NEW_CONTACT, ...defaults };
  return {
    first_name: contact.first_name,
    last_name: contact.last_name,
    email: contact.email ?? "",
    phone: contact.phone ?? "",
    job_title: contact.job_title ?? "",
    organization_id: contact.organization ? String(contact.organization.id) : "",
    status: contact.status,
    ...defaults,
  };
}

export function toContactInput(values: ContactValues): ContactInput {
  return {
    first_name: values.first_name.trim(),
    last_name: values.last_name.trim(),
    email: orNull(values.email),
    phone: orNull(values.phone),
    job_title: orNull(values.job_title),
    organization_id: idOrNull(values.organization_id),
    status: values.status,
  };
}
