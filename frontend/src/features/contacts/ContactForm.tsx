import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent } from "react";
import { useForm } from "react-hook-form";
import { Field } from "../../components/Field";
import { SidePanel } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { applyServerErrors, useReapplyWhenLoaded } from "../../lib/forms";
import { STATUSES } from "../../lib/stages";
import { useOrganizations } from "../organizations/api";
import { useSaveContact, type Contact } from "./api";
import { CONTACT_FIELDS, contactSchema, contactValues, toContactInput, type ContactValues } from "./schema";

export function ContactForm({
  open,
  onOpenChange,
  contact,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  defaults?: Partial<ContactValues>;
}) {
  const save = useSaveContact();
  const organizations = useOrganizations();
  const toast = useToast();
  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    mode: "onTouched",
    defaultValues: contactValues(contact, defaults),
  });
  const { register, formState, reset, setError } = form;
  const errors = formState.errors;
  useReapplyWhenLoaded(form, ["organization_id"], organizations.data);

  // An effect event, because callers pass a new `defaults` object on every render.
  const resetValues = useEffectEvent(() => reset(contactValues(contact, defaults)));
  useEffect(() => {
    if (open) resetValues();
  }, [open, contact]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: contact?.id, data: toContactInput(values) });
      toast.success("Contact saved");
      onOpenChange(false);
    } catch (error) {
      applyServerErrors(error, setError, toast.error, CONTACT_FIELDS);
    }
  });

  const orgs = [...(organizations.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? "Edit contact" : "Add contact"}
      description={
        contact
          ? `Change the details of ${contact.name}.`
          : "A person you deal with: a lead, a qualified contact or a customer."
      }
      onSubmit={onSubmit}
      saving={formState.isSubmitting}
    >
      <div className="field-row">
        <Field label="First name" error={errors.first_name?.message}>
          <input className="input" autoComplete="off" {...register("first_name")} />
        </Field>
        <Field label="Last name" error={errors.last_name?.message}>
          <input className="input" autoComplete="off" {...register("last_name")} />
        </Field>
      </div>
      <Field label="Status" error={errors.status?.message}>
        <select className="select" {...register("status")}>
          {STATUSES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Organization" optional error={errors.organization_id?.message}>
        <select className="select" {...register("organization_id")}>
          <option value="">No organization</option>
          {orgs.map((o) => (
            <option key={o.id} value={String(o.id)}>
              {o.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Job title" optional error={errors.job_title?.message}>
        <input className="input" autoComplete="off" {...register("job_title")} />
      </Field>
      <Field label="Email" optional error={errors.email?.message}>
        <input className="input" type="email" autoComplete="off" {...register("email")} />
      </Field>
      <Field label="Phone" optional error={errors.phone?.message}>
        <input className="input" type="tel" autoComplete="off" {...register("phone")} />
      </Field>
    </SidePanel>
  );
}
