"""Every dashboard figure, worked out from the current data (R-DASH-1 to R-DASH-7)."""

from collections.abc import Sequence
from datetime import date, timedelta

from sqlalchemy import Connection, Row, and_, select

from app.activities.service import list_activities
from app.core import clock
from app.core.tables import activities, deals
from app.deals import stages

HISTORY_MONTHS = 6
FORECAST_MONTHS = 3
RECENT_LIMIT = 10
UPCOMING_DAYS = 7


def month_start(day: date) -> date:
    return day.replace(day=1)


def add_months(first_of_month: date, n: int) -> date:
    index = first_of_month.year * 12 + first_of_month.month - 1 + n
    return date(index // 12, index % 12 + 1, 1)


def _key(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def kpis(rows: Sequence[Row], today: date) -> dict:
    open_deals = [d for d in rows if stages.is_open(d.stage)]
    this_month = month_start(today)
    last_month = add_months(this_month, -1)
    window_start = add_months(this_month, -(HISTORY_MONTHS - 1))
    next_month = add_months(this_month, 1)

    def won_between(start: date, end: date) -> list:
        return [d for d in rows if d.stage == "won" and start <= d.close_date < end]

    won_now = won_between(this_month, next_month)
    won_before = won_between(last_month, this_month)
    won_now_value = sum(d.value for d in won_now)
    won_before_value = sum(d.value for d in won_before)
    change = None if won_before_value == 0 else round((won_now_value - won_before_value) / won_before_value * 100)

    closed = [d for d in rows if d.stage in stages.CLOSED_STAGES and window_start <= d.close_date < next_month]
    won_count = sum(1 for d in closed if d.stage == "won")
    return {
        "open_value": sum(d.value for d in open_deals),
        "open_count": len(open_deals),
        "late_count": sum(1 for d in open_deals if stages.is_late(d.stage, d.close_date, today)),
        "expected_revenue": sum(stages.expected_revenue(d.value, d.probability) for d in open_deals),
        "won_this_month_value": won_now_value,
        "won_this_month_count": len(won_now),
        "won_last_month_value": won_before_value,
        "won_change_pct": change,
        "last_month": _key(last_month),
        "win_rate": None if not closed else round(won_count / len(closed) * 100),
        "win_rate_won": won_count,
        "win_rate_lost": len(closed) - won_count,
    }


def monthly(rows: Sequence[Row], today: date) -> list[dict]:
    """The last 6 months including this one: revenue won, and won and lost counts, by close date."""
    this_month = month_start(today)
    months = []
    for i in range(HISTORY_MONTHS - 1, -1, -1):
        start = add_months(this_month, -i)
        end = add_months(start, 1)
        in_month = [d for d in rows if start <= d.close_date < end]
        won = [d for d in in_month if d.stage == "won"]
        months.append(
            {
                "month": _key(start),
                "won_value": sum(d.value for d in won),
                "won_count": len(won),
                "lost_count": sum(1 for d in in_month if d.stage == "lost"),
            }
        )
    return months


def forecast(rows: Sequence[Row], today: date) -> list[dict]:
    """The rest of this month, then the next 3: value × probability of the open deals closing in each.

    This month counts the open deals closing from today to its end; the chart
    adds them to the revenue already won, so its dashed line starts where this
    month is expected to finish. Late deals aren't here, since their close date
    has passed (R-DASH-2).
    """
    this_month = month_start(today)
    result = []
    for i in range(FORECAST_MONTHS + 1):
        start = today if i == 0 else add_months(this_month, i)
        end = add_months(this_month, i + 1)
        due = [d for d in rows if stages.is_open(d.stage) and start <= d.close_date < end]
        result.append(
            {
                "month": _key(start),
                "expected_revenue": sum(stages.expected_revenue(d.value, d.probability) for d in due),
                "count": len(due),
            }
        )
    return result


def funnel(rows: Sequence[Row]) -> list[dict]:
    """Value that reached each open stage and Won, by furthest stage (concern 4)."""
    result = []
    top_value = None
    for stage in stages.FUNNEL_STAGES:
        rank = stages.funnel_rank(stage)
        reached = [d for d in rows if stages.funnel_rank(d.furthest_stage) >= rank]
        value = sum(d.value for d in reached)
        if top_value is None:
            top_value = value
        result.append(
            {
                "stage": stage,
                "value": value,
                "count": len(reached),
                "pct_of_new": round(value / top_value * 100) if top_value else 0,
            }
        )
    return result


def follow_ups(conn: Connection, today: date) -> dict:
    """Not done, split at today and today + 7 (R-DASH-5)."""
    pending = and_(activities.c.follow_up_date.is_not(None), activities.c.done.is_(False))
    overdue = list_activities(conn, pending, activities.c.follow_up_date < today)
    upcoming = list_activities(
        conn,
        pending,
        activities.c.follow_up_date >= today,
        activities.c.follow_up_date <= today + timedelta(days=UPCOMING_DAYS),
    )

    def by_due(activity: dict) -> tuple[date, int]:
        return activity["follow_up_date"], activity["id"]

    return {"overdue": sorted(overdue, key=by_due), "upcoming": sorted(upcoming, key=by_due)}


def dashboard(conn: Connection) -> dict:
    today = clock.today()
    rows = conn.execute(select(deals)).all()
    return {
        "today": today,
        "kpis": kpis(rows, today),
        "monthly": monthly(rows, today),
        "forecast": forecast(rows, today),
        "funnel": funnel(rows),
        "follow_ups": follow_ups(conn, today),
        "recent": list_activities(conn, activities.c.occurred_at <= clock.now(), limit=RECENT_LIMIT),
    }
