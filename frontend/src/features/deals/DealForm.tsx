import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "../../components/Field";
import { SidePanel } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { applyServerErrors, useReapplyWhenLoaded } from "../../lib/forms";
import { STAGES, probabilityFor, type StageKey } from "../../lib/stages";
import { useContacts } from "../contacts/api";
import { useOrganizations } from "../organizations/api";
import { useSaveDeal, type Deal } from "./api";
import { DEAL_FIELDS, dealSchema, dealValues, toDealInput, type DealValues } from "./schema";

/** Says why the main contact was cleared. It goes when the form opens, closes or changes deal. */
function useClearedContactNote(open: boolean, deal: Deal | null | undefined) {
  const [note, setNote] = useState<string | null>(null);
  const [shownFor, setShownFor] = useState({ open, deal });
  if (shownFor.open !== open || shownFor.deal !== deal) {
    setShownFor({ open, deal });
    setNote(null);
  }
  return [note, setNote] as const;
}

export function DealForm({
  open,
  onOpenChange,
  deal,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  defaults?: Partial<DealValues>;
}) {
  const mode = deal ? "edit" : "add";
  const save = useSaveDeal();
  const organizations = useOrganizations();
  const contacts = useContacts();
  const toast = useToast();
  const schema = useMemo(() => dealSchema(mode), [mode]);
  const [note, setNote] = useClearedContactNote(open, deal);
  const form = useForm<DealValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: dealValues(deal, defaults),
  });
  const { register, formState, reset, setError, setValue, getValues, control } = form;
  const errors = formState.errors;
  const organizationId = useWatch({ control, name: "organization_id" });
  useReapplyWhenLoaded(form, ["organization_id"], organizations.data);
  useReapplyWhenLoaded(form, ["main_contact_id"], contacts.data);

  // An effect event, because callers pass a new `defaults` object on every render.
  const resetValues = useEffectEvent(() => {
    const initial = dealValues(deal, defaults);
    if (!deal && defaults?.stage && !defaults.probability) initial.probability = String(probabilityFor(defaults.stage));
    reset(initial);
  });
  useEffect(() => {
    if (open) resetValues();
  }, [open, deal]);

  const allContacts = useMemo(() => contacts.data ?? [], [contacts.data]);
  // The main contact must be someone at the deal's organization; with no organization, anyone (concern 6).
  // A main contact who has since left the organization stays linked (concern 6), so keep them
  // listed while the organization is unchanged, saying where they are now.
  const choices = useMemo(() => {
    const atOrg = (c: (typeof allContacts)[number]) => String(c.organization?.id ?? "") === organizationId;
    const list = organizationId ? allContacts.filter(atOrg) : allContacts;
    const sameOrg = organizationId === String(deal?.organization?.id ?? "");
    const stale =
      sameOrg && deal?.main_contact ? allContacts.find((c) => c.id === deal.main_contact!.id && !atOrg(c)) : undefined;
    const options = [...list, ...(organizationId && stale ? [stale] : [])].map((c) => ({
      id: c.id,
      label:
        c === stale
          ? `${c.name} (now ${c.organization ? `at ${c.organization.name}` : "with no organization"})`
          : c.name,
    }));
    return options.sort((a, b) => a.label.localeCompare(b.label));
  }, [allContacts, organizationId, deal]);

  const stageField = register("stage", {
    onChange: (e) => {
      // Choosing a stage fills in its usual probability, which can still be changed (R-REC-3).
      setValue("probability", String(probabilityFor(e.target.value as StageKey)), { shouldValidate: true });
    },
  });

  const organizationField = register("organization_id", {
    onChange: (e) => {
      const contactId = getValues("main_contact_id");
      if (!contactId) return;
      const contact = allContacts.find((c) => String(c.id) === contactId);
      const newOrg = e.target.value as string;
      if (newOrg && contact && String(contact.organization?.id ?? "") !== newOrg) {
        setValue("main_contact_id", "");
        setNote(`${contact.name} isn't at that organization, so the main contact was cleared.`);
      }
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: deal?.id, data: toDealInput(values) });
      toast.success("Deal saved");
      onOpenChange(false);
    } catch (error) {
      applyServerErrors(error, setError, toast.error, DEAL_FIELDS);
    }
  });

  const orgs = [...(organizations.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? "Edit deal" : "Add deal"}
      description={
        deal ? `Change the details of ${deal.name}.` : "A potential sale, with its stage, value and close date."
      }
      onSubmit={onSubmit}
      saving={formState.isSubmitting}
    >
      <Field label="Name" error={errors.name?.message}>
        <input className="input" autoComplete="off" {...register("name")} />
      </Field>
      <Field label="Organization" optional={mode === "edit"} error={errors.organization_id?.message}>
        <select className="select" {...organizationField}>
          <option value="">{mode === "add" ? "Choose an organization" : "No organization"}</option>
          {orgs.map((o) => (
            <option key={o.id} value={String(o.id)}>
              {o.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Main contact" optional error={errors.main_contact_id?.message} hint={note ?? undefined}>
        <select className="select" {...register("main_contact_id", { onChange: () => setNote(null) })}>
          <option value="">No main contact</option>
          {choices.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="field-row">
        <Field label="Stage" error={errors.stage?.message}>
          <select className="select" {...stageField}>
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Probability (%)" error={errors.probability?.message}>
          <input className="input mono" inputMode="numeric" autoComplete="off" {...register("probability")} />
        </Field>
      </div>
      <div className="field-row">
        <Field label="Value (USD)" error={errors.value?.message}>
          <input
            className="input mono"
            inputMode="numeric"
            placeholder="48500"
            autoComplete="off"
            {...register("value")}
          />
        </Field>
        <Field label="Close date" error={errors.close_date?.message}>
          <input className="input mono" type="date" {...register("close_date")} />
        </Field>
      </div>
    </SidePanel>
  );
}
