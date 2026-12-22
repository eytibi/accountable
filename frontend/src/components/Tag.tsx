import { AlertTriangle, Clock } from "lucide-react";
import type { ContactStatus, StageKey } from "../lib/stages";
import { stageName, statusName } from "../lib/stages";

export function StageTag({ stage }: { stage: StageKey }) {
  return <span className={`tag tag-${stage}`}>{stageName(stage)}</span>;
}

export function StatusTag({ status }: { status: ContactStatus }) {
  return <span className={`tag tag-${status}`}>{statusName(status)}</span>;
}

/** Raspberry with an icon and a word, so color is never the only signal (R-GEN-6). */
export function LateTag() {
  return (
    <span className="tag tag-late">
      <AlertTriangle size={12} strokeWidth={2.2} aria-hidden />
      Late
    </span>
  );
}

export function OverdueTag({ label = "Overdue" }: { label?: string }) {
  return (
    <span className="tag tag-overdue">
      <AlertTriangle size={12} strokeWidth={2.2} aria-hidden />
      {label}
    </span>
  );
}

export function UpcomingTag({ label }: { label: string }) {
  return (
    <span className="tag tag-upcoming">
      <Clock size={12} strokeWidth={2.2} aria-hidden />
      {label}
    </span>
  );
}
