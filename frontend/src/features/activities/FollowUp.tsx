import { useState } from "react";
import { OverdueTag, UpcomingTag } from "../../components/Tag";
import { useToast } from "../../components/Toast";
import { errorMessage } from "../../api/client";
import { formatDate, relativeDue } from "../../lib/dates";
import { useSetDone, type Activity } from "./api";

/** A follow-up's date, its overdue or upcoming state, and "Mark done" (R-PAGE-4). */
export function FollowUp({ activity }: { activity: Activity }) {
  const setDone = useSetDone();
  const toast = useToast();
  // Show the new state at once, while the change is saved.
  const [pending, setPending] = useState<boolean | null>(null);
  if (!activity.follow_up_date) return null;
  const done = pending ?? activity.done;
  const relative = relativeDue(activity.follow_up_date);
  return (
    <div className="tl-follow">
      <span className="muted">
        Follow-up <span className="mono">{formatDate(activity.follow_up_date)}</span>
      </span>
      {done ? (
        <span className="tag tag-upcoming">Done</span>
      ) : activity.follow_up_state === "overdue" ? (
        <OverdueTag label={relative} />
      ) : (
        <UpcomingTag label={relative} />
      )}
      <label className="checkbox">
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => {
            const checked = e.target.checked;
            setPending(checked);
            setDone.mutate(
              { id: activity.id, done: checked },
              {
                onSuccess: (saved) => toast.success(saved.done ? "Follow-up marked done" : "Follow-up open again"),
                onError: (error) => toast.error(errorMessage(error)),
                onSettled: () => setPending(null),
              },
            );
          }}
        />
        Mark done
      </label>
    </div>
  );
}
