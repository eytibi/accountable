import { z } from "zod";
import { isValidDate } from "../../lib/dates";
import { idOrNull } from "../../lib/forms";
import { STAGE_KEYS, type StageKey } from "../../lib/stages";
import type { Deal, DealInput } from "./api";

/** "$48,500" and "48500" both mean 48500. */
export function parseWhole(value: string): number | null {
  const cleaned = value.replace(/[$,\s]/g, "");
  return /^\d+$/.test(cleaned) ? Number(cleaned) : null;
}

/** The backend's cap (`MAX_VALUE` in `deals/schemas.py`): $1 trillion. */
export const MAX_VALUE = 1_000_000_000_000;

export function dealSchema(mode: "add" | "edit") {
  return z.object({
    name: z.string().trim().min(1, "Enter a name"),
    organization_id: mode === "add" ? z.string().min(1, "Choose an organization") : z.string(),
    main_contact_id: z.string(),
    stage: z.enum(STAGE_KEYS as [StageKey, ...StageKey[]], "Choose a stage"),
    value: z
      .string()
      .refine((v) => parseWhole(v) !== null, "Enter a whole number of dollars, such as 48500")
      .refine((v) => (parseWhole(v) ?? 0) <= MAX_VALUE, "Must be $1,000,000,000,000 or less"),
    probability: z.string().refine((v) => {
      const n = parseWhole(v);
      return n !== null && n <= 100;
    }, "Enter a whole number from 0 to 100"),
    close_date: z.string().refine(isValidDate, "Enter a close date"),
  });
}

export type DealValues = z.infer<ReturnType<typeof dealSchema>>;
export const DEAL_FIELDS = [
  "name",
  "organization_id",
  "main_contact_id",
  "stage",
  "value",
  "probability",
  "close_date",
] as const;

export function dealValues(deal?: Deal | null, defaults: Partial<DealValues> = {}): DealValues {
  return {
    name: deal?.name ?? "",
    organization_id: deal?.organization ? String(deal.organization.id) : "",
    main_contact_id: deal?.main_contact ? String(deal.main_contact.id) : "",
    stage: deal?.stage ?? "new",
    value: deal ? String(deal.value) : "",
    probability: deal ? String(deal.probability) : "5",
    close_date: deal?.close_date ?? "",
    ...defaults,
  };
}

export function toDealInput(values: DealValues): DealInput {
  return {
    name: values.name.trim(),
    organization_id: idOrNull(values.organization_id),
    main_contact_id: idOrNull(values.main_contact_id),
    stage: values.stage,
    value: parseWhole(values.value) ?? 0,
    probability: parseWhole(values.probability) ?? 0,
    close_date: values.close_date,
  };
}
