import { isYesterday } from "date-fns";
import { Link } from "react-router";
import { followUpDue, formatDate, formatLongDay, formatTime, parseDate } from "../../lib/dates";
import { ActivityIcon } from "../activities/ActivityIcon";
import type { Activity } from "../activities/api";
import { useMarkDone, type Dashboard } from "./api";

function Linked({ activity }: { activity: Activity }) {
  const parts = [];
  if (activity.deal)
    parts.push(
      <Link key="d" to={`/deals/${activity.deal.id}`}>
        {activity.deal.name}
      </Link>,
    );
  if (activity.contact)
    parts.push(
      <Link key="c" to={`/contacts/${activity.contact.id}`}>
        {activity.contact.name}
      </Link>,
    );
  return <span className="linked">{parts.flatMap((p, i) => (i ? [<span key={`s${i}`}>, </span>, p] : [p]))}</span>;
}

function Task({ activity, kind, today }: { activity: Activity; kind: "over" | "soon"; today: string }) {
  const markDone = useMarkDone();
  const due = followUpDue(activity.follow_up_date!, today);
  return (
    <li className={`task ${kind}`} data-activity-id={activity.id}>
      <input
        type="checkbox"
        aria-label={`Mark done: ${activity.description}`}
        onChange={() => markDone.mutate(activity.id)}
      />
      <div>
        <div className="t">{activity.description}</div>
        <div className="s">
          <Linked activity={activity} />
          <span className="d" title={formatDate(activity.follow_up_date!)}>
            {due}
            {kind === "over" && <span className="visually-hidden"> overdue</span>}
          </span>
        </div>
      </div>
    </li>
  );
}

function when(occurredAt: string, today: string) {
  const day = occurredAt.slice(0, 10);
  if (day === today) return formatTime(occurredAt);
  if (isYesterday(parseDate(occurredAt))) return "Yesterday";
  return formatDate(occurredAt);
}

/** Follow-ups that are overdue or due within 7 days (R-DASH-5), and recent activity (R-DASH-6). */
export function TodayPanel({ dashboard }: { dashboard: Dashboard }) {
  const { overdue, upcoming } = dashboard.follow_ups;
  return (
    <aside className="today" aria-label="Today">
      <div>
        <div className="date">{formatLongDay(dashboard.today)}</div>
        <h2>Today</h2>
      </div>
      <section className="group" aria-labelledby="overdue-title">
        <h3 id="overdue-title">
          Overdue{" "}
          <b className="count over" aria-label={`${overdue.length} overdue`}>
            {overdue.length}
          </b>
        </h3>
        {overdue.length ? (
          <ul>
            {overdue.map((a) => (
              <Task key={a.id} activity={a} kind="over" today={dashboard.today} />
            ))}
          </ul>
        ) : (
          <p className="none">Nothing overdue.</p>
        )}
      </section>
      <section className="group" aria-labelledby="upcoming-title">
        <h3 id="upcoming-title">
          Next 7 days{" "}
          <b className="count" aria-label={`${upcoming.length} in the next 7 days`}>
            {upcoming.length}
          </b>
        </h3>
        {upcoming.length ? (
          <ul>
            {upcoming.map((a) => (
              <Task key={a.id} activity={a} kind="soon" today={dashboard.today} />
            ))}
          </ul>
        ) : (
          <p className="none">Nothing due this week.</p>
        )}
      </section>
      <section className="group" aria-labelledby="recent-title">
        <h3 id="recent-title">Recent activity</h3>
        <ul>
          {dashboard.recent.map((a) => (
            <li className="act" key={a.id}>
              <ActivityIcon activity={a} size={28} />
              <div>
                <div className="t">{a.description}</div>
                <div className="s">
                  <Linked activity={a} />
                  {(a.deal || a.contact) && ", "}
                  {when(a.occurred_at, dashboard.today)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
