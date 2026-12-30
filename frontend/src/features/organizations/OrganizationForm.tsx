import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Field } from "../../components/Field";
import { SidePanel } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { applyServerErrors } from "../../lib/forms";
import { INDUSTRIES } from "../../lib/stages";
import { useSaveOrganization, type Organization } from "./api";
import {
  ORGANIZATION_FIELDS,
  organizationSchema,
  organizationValues,
  toOrganizationInput,
  type OrganizationValues,
} from "./schema";

export function OrganizationForm({
  open,
  onOpenChange,
  organization,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization | null;
}) {
  const save = useSaveOrganization();
  const toast = useToast();
  const form = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    mode: "onTouched",
    defaultValues: organizationValues(organization),
  });
  const { register, formState, reset, setError } = form;
  const errors = formState.errors;

  useEffect(() => {
    if (open) reset(organizationValues(organization));
  }, [open, organization, reset]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: organization?.id, data: toOrganizationInput(values) });
      toast.success("Organization saved");
      onOpenChange(false);
    } catch (error) {
      applyServerErrors(error, setError, toast.error, ORGANIZATION_FIELDS);
    }
  });

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? "Edit organization" : "Add organization"}
      description={organization ? `Change the details of ${organization.name}.` : "A company you do business with."}
      onSubmit={onSubmit}
      saving={formState.isSubmitting}
    >
      <Field label="Name" error={errors.name?.message}>
        <input className="input" autoComplete="off" {...register("name")} />
      </Field>
      <Field label="Website" optional error={errors.website?.message}>
        <input className="input" placeholder="example.com" autoComplete="off" {...register("website")} />
      </Field>
      <Field label="Industry" optional error={errors.industry?.message}>
        <select className="select" {...register("industry")}>
          <option value="">No industry</option>
          {INDUSTRIES.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Notes" optional error={errors.notes?.message}>
        <textarea className="textarea" rows={4} {...register("notes")} />
      </Field>
    </SidePanel>
  );
}
