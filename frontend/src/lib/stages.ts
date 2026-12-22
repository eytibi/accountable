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
  { key: "new", name: "New", probability: 5, color: "#CDD8DB", fill: "#CDD8DB", textColor: "#073B4C" },
  { key: "qualified", name: "Qualified", probability: 20, color: "#118AB2", fill: "#0E7A9E", textColor: "#FFFFFF" },
  { key: "proposal", name: "Proposal", probability: 45, color: "#FFC145", fill: "#FFC145", textColor: "#073B4C" },
  { key: "negotiation", name: "Negotiation", probability: 70, color: "#F78C6B", fill: "#F78C6B", textColor: "#073B4C" },
  { key: "won", name: "Won", probability: 100, color: "#06D6A0", fill: "#06D6A0", textColor: "#073B4C" },
  { key: "lost", name: "Lost", probability: 0, color: "#EF476F", fill: "#D13259", textColor: "#FFFFFF" },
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
