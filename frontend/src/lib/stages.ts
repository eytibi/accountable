/** Stage metadata (R-REC-2, concern 3). Matches backend/app/deals/stages.py. */

export type StageKey = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
export type OpenStageKey = Exclude<StageKey, "won" | "lost">;

export interface StageMeta {
  key: StageKey;
  name: string;
  probability: number;
  /** The stage's brand color, for charts and column headers. */
  color: string;
  /** A fill that keeps its text at 4.5:1, for small tags and headers. */
  fill: string;
  textColor: string;
}

export const STAGES: readonly StageMeta[] = [
  {
    key: "new",
    name: "New",
    probability: 5,
    color: "var(--sea-mist)",
    fill: "var(--sea-mist)",
    textColor: "var(--on-fill)",
  },
  {
    key: "qualified",
    name: "Qualified",
    probability: 20,
    color: "var(--cerulean)",
    fill: "var(--cerulean-fill)",
    textColor: "var(--white)",
  },
  {
    key: "proposal",
    name: "Proposal",
    probability: 45,
    color: "var(--marigold)",
    fill: "var(--marigold)",
    textColor: "var(--on-fill)",
  },
  {
    key: "negotiation",
    name: "Negotiation",
    probability: 70,
    color: "var(--coral)",
    fill: "var(--coral)",
    textColor: "var(--on-fill)",
  },
  {
    key: "won",
    name: "Won",
    probability: 100,
    color: "var(--sea-green)",
    fill: "var(--sea-green)",
    textColor: "var(--on-fill)",
  },
  {
    key: "lost",
    name: "Lost",
    probability: 0,
    color: "var(--raspberry)",
    fill: "var(--raspberry-fill)",
    textColor: "var(--white)",
  },
];

export const STAGE_KEYS = STAGES.map((s) => s.key);
export const OPEN_STAGES: readonly OpenStageKey[] = ["new", "qualified", "proposal", "negotiation"];

const byKey = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<StageKey, StageMeta>;

export function stage(key: StageKey): StageMeta {
  return byKey[key];
}

export function stageName(key: StageKey): string {
  return byKey[key].name;
}

export function probabilityFor(key: StageKey): number {
  return byKey[key].probability;
}

export function isOpenStage(key: StageKey): key is OpenStageKey {
  return key !== "won" && key !== "lost";
}

export type ContactStatus = "lead" | "qualified" | "customer";
export const STATUSES: readonly { key: ContactStatus; name: string }[] = [
  { key: "lead", name: "Lead" },
  { key: "qualified", name: "Qualified" },
  { key: "customer", name: "Customer" },
];

export function statusName(key: ContactStatus): string {
  return STATUSES.find((s) => s.key === key)!.name;
}

export const INDUSTRIES = [
  "Software",
  "Manufacturing",
  "Retail",
  "Healthcare",
  "Finance",
  "Logistics",
  "Education",
  "Hospitality",
  "Professional services",
  "Other",
] as const;
