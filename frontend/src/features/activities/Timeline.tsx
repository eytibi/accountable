import { Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "../../components/EmptyState";
import { formatDateTime } from "../../lib/dates";
import { ActivityIcon, activityLabel } from "./ActivityIcon";
import type { Activity } from "./api";
import { FollowUp } from "./FollowUp";

/**
 * A record's activities, newest first (R-PAGE-4). On a contact page each entry
 * links to its deal, and on a deal page to its contact.
 */
export function Timeline({
  activities,
  context,
  onEdit,
  onDelete,
  emptyLine,
}: {
  activities: Activity[];
  context: "contact" | "deal";
  onEdit: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  emptyLine: string;
}) {
  if (!activities.length) return <EmptyState line={emptyLine} />;
  return (
    <ol className="timeline" aria-label="Timeline">
      {activities.map((a) => {
        const other = context === "contact" ? a.deal : a.contact;
        const otherPath = context === "contact" ? "deals" : "contacts";
        return (
          <li key={a.id} className="tl-item" data-activity-id={a.id}>
            <ActivityIcon activity={a} />
            <div>
              <div className="tl-desc">{a.description}</div>
              <div className="tl-meta">
                <span>{activityLabel(a.type)}</span>
                {other && (
                  <>
                    <span aria-hidden>·</span>
                    <Link to={`/${otherPath}/${other.id}`}>{other.name}</Link>
                  </>
                )}
              </div>
              <FollowUp activity={a} />
            </div>
            <div className="tl-side">
              <time className="tl-date" dateTime={a.occurred_at}>
                {formatDateTime(a.occurred_at)}
              </time>
              {!a.system && (
                <div className="tl-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-label={`Edit ${activityLabel(a.type).toLowerCase()}: ${a.description}`}
                    onClick={() => onEdit(a)}
                  >
                    <Pencil size={15} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-label={`Delete ${activityLabel(a.type).toLowerCase()}: ${a.description}`}
                    onClick={() => onDelete(a)}
                  >
                    <Trash2 size={15} aria-hidden />
                  </button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
