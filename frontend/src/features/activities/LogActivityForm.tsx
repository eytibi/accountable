import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent } from "react";
import { useForm } from "react-hook-form";
import { Field } from "../../components/Field";
import { SidePanel } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { nowLocalInput } from "../../lib/dates";
import { applyServerErrors, useReapplyWhenLoaded } from "../../lib/forms";
import { useContacts } from "../contacts/api";
import { useDeals, type Deal } from "../deals/api";
import { useSaveActivity, type Activity } from "./api";
import { ACTIVITY_FIELDS, activitySchema, activityValues, toActivityInput, type ActivityValues } from "./schema";

export type ActivityContext =
  | { kind: "contact"; id: number; name: string; deals: Deal[] }
  | { kind: "deal"; id: number; name: string; organizationId: number | null; mainContactId: number | null };

const TYPES = [
  { key: "note", name: "Note" },
  { key: "call", name: "Call" },
  { key: "email", name: "Email" },
] as const;

/** Log or edit a note, call or email from a contact or deal page (R-PAGE-5). */
export function LogActivityForm({
  open,
  onOpenChange,
  context,
  activity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: ActivityContext;
  activity?: Activity | null;
}) {
  const save = useSaveActivity();
  const toast = useToast();
  const contacts = useContacts();
  const deals = useDeals();

  const defaults = (): Partial<ActivityValues> =>
    context.kind === "contact"
      ? { contact_id: String(context.id), deal_id: "", occurred_at: nowLocalInput() }
      : {
          deal_id: String(context.id),
          contact_id: context.mainContactId ? String(context.mainContactId) : "",
          occurred_at: nowLocalInput(),
        };

  const form = useForm<ActivityValues>({
    resolver: zodResolver(activitySchema),
    mode: "onTouched",
    defaultValues: activityValues(activity, defaults()),
  });
  const { register, formState, reset, setError } = form;
  const errors = formState.errors;
  useReapplyWhenLoaded(form, ["contact_id"], contacts.data);
  useReapplyWhenLoaded(form, ["deal_id"], deals.data);

  // An effect event, because callers pass a new `context` object on every render.
  const resetValues = useEffectEvent(() => reset(activityValues(activity, defaults())));
  useEffect(() => {
    if (open) resetValues();
  }, [open, activity]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: activity?.id, data: toActivityInput(values) });
      toast.success(activity ? "Activity saved" : "Activity logged");
      onOpenChange(false);
    } catch (error) {
      applyServerErrors(error, setError, toast.error, ACTIVITY_FIELDS);
    }
  });

  const linkField =
    context.kind === "contact" ? (
      <Field label="Deal" optional error={errors.deal_id?.message}>
        <select className="select" {...register("deal_id")}>
          <option value="">No deal</option>
          {context.deals.length > 0 && (
            <optgroup label={`${context.name}'s deals`}>
              {context.deals.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="All deals">
            {[...(deals.data ?? [])]
              .filter((d) => !context.deals.some((own) => own.id === d.id))
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                  {d.organization ? ` (${d.organization.name})` : ""}
                </option>
              ))}
          </optgroup>
        </select>
      </Field>
    ) : (
      <Field label="Contact" optional error={errors.contact_id?.message}>
        <select className="select" {...register("contact_id")}>
          <option value="">No contact</option>
          {(() => {
            const all = [...(contacts.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
            const atOrg = all.filter(
              (c) => context.organizationId !== null && c.organization?.id === context.organizationId,
            );
            const others = all.filter((c) => !atOrg.includes(c));
            return (
              <>
                {atOrg.length > 0 && (
                  <optgroup label="At this organization">
                    {atOrg.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                        {c.id === context.mainContactId ? " (main contact)" : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="All contacts">
                  {others.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                      {c.organization ? ` (${c.organization.name})` : ""}
                    </option>
                  ))}
                </optgroup>
              </>
            );
          })()}
        </select>
      </Field>
    );

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? "Edit activity" : "Log activity"}
      description={activity ? "Change what happened, or its follow-up." : `A note, call or email with ${context.name}.`}
      onSubmit={onSubmit}
      saving={formState.isSubmitting}
      saveLabel={activity ? "Save" : "Log activity"}
    >
      <fieldset className="field" style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
        <legend className="label" style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
          Type
        </legend>
        <div className="chips">
          {TYPES.map((t) => (
            <label key={t.key} className="chip" style={{ cursor: "pointer" }}>
              <input
                type="radio"
                value={t.key}
                {...register("type")}
                style={{ accentColor: "var(--sea-green-ink)", margin: 0 }}
              />
              {t.name}
            </label>
          ))}
        </div>
        {errors.type && <span className="field-error">{errors.type.message}</span>}
      </fieldset>
      <Field label="Description" error={errors.description?.message}>
        <textarea className="textarea" rows={4} {...register("description")} />
      </Field>
      <Field label="When it happened" error={errors.occurred_at?.message}>
        <input className="input mono" type="datetime-local" {...register("occurred_at")} />
      </Field>
      <Field
        label="Follow-up date"
        optional
        error={errors.follow_up_date?.message}
        hint="It shows on the dashboard until it's marked done."
      >
        <input className="input mono" type="date" {...register("follow_up_date")} />
      </Field>
      {linkField}
    </SidePanel>
  );
}
