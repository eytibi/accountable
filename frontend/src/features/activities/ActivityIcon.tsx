import { Mail, MoveRight, Phone, StickyNote, Trophy, UserCheck, XCircle, type LucideIcon } from "lucide-react";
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

interface Badge {
  background: string;
  color: string;
  Icon: LucideIcon;
}

const MIDNIGHT = "#073B4C";
const WHITE = "#FFFFFF";
const SEA_MIST = "#CDD8DB";

const BADGES: Record<Exclude<Activity["type"], "stage_change">, Badge> = {
  note: { background: SEA_MIST, color: MIDNIGHT, Icon: StickyNote },
  call: { background: "#118AB2", color: WHITE, Icon: Phone },
  email: { background: "#FFC145", color: MIDNIGHT, Icon: Mail },
  status_change: { background: "#06D6A0", color: MIDNIGHT, Icon: UserCheck },
};

/** A stage change takes the color of the stage it moved to. */
function stageBadge(to: Activity["to_stage"]): Badge {
  const background = to ? stage(to).color : SEA_MIST;
  if (to === "won") return { background, color: MIDNIGHT, Icon: Trophy };
  if (to === "lost") return { background, color: WHITE, Icon: XCircle };
  return { background, color: to === "qualified" ? WHITE : MIDNIGHT, Icon: MoveRight };
}

/** A type icon in a soft round badge (spec 2.4, Timeline). */
export function ActivityIcon({
  activity,
  size = 32,
}: {
  activity: Pick<Activity, "type" | "to_stage">;
  size?: number;
}) {
  const { background, color, Icon } =
    activity.type === "stage_change" ? stageBadge(activity.to_stage) : BADGES[activity.type];
  return (
    <span
      className="tl-icon"
      style={{ background, color, width: size, height: size }}
      role="img"
      aria-label={LABELS[activity.type]}
    >
      <Icon size={Math.round(size * 0.44)} strokeWidth={2} aria-hidden />
    </span>
  );
}
