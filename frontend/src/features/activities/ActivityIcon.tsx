import { Mail, MoveRight, Phone, StickyNote, Trophy, UserCheck, XCircle } from "lucide-react";
import { stage } from "../../lib/stages";
import type { Activity } from "./api";

const LABELS: Record<Activity["type"], string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  stage_change: "Stage change",
  status_change: "Status change",
};

export function activityLabel(type: Activity["type"]) {
  return LABELS[type];
}

/** A type icon in a soft round badge (spec 2.4, Timeline). */
export function ActivityIcon({ activity, size = 32 }: { activity: Pick<Activity, "type" | "to_stage">; size?: number }) {
  let background = "#CDD8DB";
  let color = "#073B4C";
  let Icon = StickyNote;
  switch (activity.type) {
    case "call":
      background = "#118AB2";
      color = "#FFFFFF";
      Icon = Phone;
      break;
    case "email":
      background = "#FFC145";
      Icon = Mail;
      break;
    case "status_change":
      background = "#06D6A0";
      Icon = UserCheck;
      break;
    case "stage_change": {
      const to = activity.to_stage ? stage(activity.to_stage) : null;
      background = to?.color ?? "#CDD8DB";
      color = to?.key === "qualified" || to?.key === "lost" ? "#FFFFFF" : "#073B4C";
      Icon = to?.key === "won" ? Trophy : to?.key === "lost" ? XCircle : MoveRight;
      break;
    }
  }
  return (
    <span className="tl-icon" style={{ background, color, width: size, height: size }} role="img" aria-label={LABELS[activity.type]}>
      <Icon size={Math.round(size * 0.44)} strokeWidth={2} aria-hidden />
    </span>
  );
}
