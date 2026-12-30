"""Dashboard figures against a small hand-built fixture: R-DASH-1 to R-DASH-6."""

from datetime import date, datetime

import pytest
from app.core.tables import deals
from app.dashboard.service import dashboard


@pytest.fixture
def figures(conn, make):
    d = date
    won = [
        (30_000, d(2026, 12, 5)),
        (12_000, d(2026, 12, 12)),
        (20_000, d(2026, 11, 10)),
        (5_000, d(2026, 7, 3)),
        (7_000, d(2026, 6, 30)),
    ]
    for value, closed in won:
        make.deal(stage="won", value=value, close_date=closed)
    lost_oct = make.deal(stage="lost", value=9_000, close_date=d(2026, 10, 1))
    conn.execute(deals.update().where(deals.c.id == lost_oct["id"]).values(furthest_stage="proposal"))
    make.deal(stage="lost", value=3_000, close_date=d(2026, 5, 1))
    make.deal(stage="proposal", value=10_000, close_date=d(2027, 1, 15))
    make.deal(stage="negotiation", value=20_000, close_date=d(2027, 2, 10))
    make.deal(stage="new", value=8_000, close_date=d(2026, 12, 1))  # late
    make.deal(stage="qualified", value=4_000, close_date=d(2026, 12, 28))  # this month, not late
    make.deal(stage="new", value=1_000, close_date=d(2027, 4, 2))  # past the forecast

    person = make.contact()
    for due, done in [
        (d(2026, 12, 10), False),
        (d(2026, 12, 17), False),
        (d(2026, 12, 18), False),
        (d(2026, 12, 25), False),
        (d(2026, 12, 26), False),
        (d(2026, 12, 1), True),
    ]:
        make.activity(
            contact_id=person["id"],
            description=f"Follow up {due}",
            follow_up_date=due,
            done=done,
            occurred_at=datetime(2026, 11, 1, 9),
        )
    for day in range(1, 13):
        make.activity(contact_id=person["id"], description=f"Recent {day}", occurred_at=datetime(2026, 12, day, 12))
    make.activity(contact_id=person["id"], description="In the future", occurred_at=datetime(2026, 12, 20, 9))
    return dashboard(conn)


def test_kpis(figures):
    k = figures["kpis"]
    assert (k["open_value"], k["open_count"], k["late_count"]) == (43_000, 5, 1)
    assert k["expected_revenue"] == pytest.approx(4_500 + 14_000 + 400 + 800 + 50)
    assert (k["won_this_month_value"], k["won_this_month_count"]) == (42_000, 2)
    assert k["won_last_month_value"] == 20_000
    assert k["won_change_pct"] == 110
    assert k["last_month"] == "2026-11"
    assert (k["win_rate"], k["win_rate_won"], k["win_rate_lost"]) == (80, 4, 1)


def test_monthly_series(figures):
    assert figures["monthly"] == [
        {"month": "2026-07", "won_value": 5_000, "won_count": 1, "lost_count": 0},
        {"month": "2026-08", "won_value": 0, "won_count": 0, "lost_count": 0},
        {"month": "2026-09", "won_value": 0, "won_count": 0, "lost_count": 0},
        {"month": "2026-10", "won_value": 0, "won_count": 0, "lost_count": 1},
        {"month": "2026-11", "won_value": 20_000, "won_count": 1, "lost_count": 0},
        {"month": "2026-12", "won_value": 42_000, "won_count": 2, "lost_count": 0},
    ]


def test_forecast_leaves_out_late_deals(figures):
    assert figures["forecast"] == [
        {"month": "2026-12", "expected_revenue": 800, "count": 1},
        {"month": "2027-01", "expected_revenue": 4_500, "count": 1},
        {"month": "2027-02", "expected_revenue": 14_000, "count": 1},
        {"month": "2027-03", "expected_revenue": 0, "count": 0},
    ]


def test_forecast_this_month_runs_from_today(conn, make):
    """Today is Fri 18 Dec 2026: due today counts, due yesterday is late, won deals don't."""
    make.deal(stage="proposal", value=10_000, close_date=date(2026, 12, 18))  # today: 4,500
    make.deal(stage="negotiation", value=1_000, close_date=date(2026, 12, 31))  # month end: 700
    make.deal(stage="new", value=50_000, close_date=date(2026, 12, 17))  # late
    make.deal(stage="won", value=9_000, close_date=date(2026, 12, 20))
    make.deal(stage="qualified", value=2_000, close_date=date(2027, 1, 1))  # next month: 400
    result = dashboard(conn)["forecast"]
    assert [f["month"] for f in result] == ["2026-12", "2027-01", "2027-02", "2027-03"]
    assert result[0] == {"month": "2026-12", "expected_revenue": 5_200, "count": 2}
    assert result[1] == {"month": "2027-01", "expected_revenue": 400, "count": 1}


def test_funnel_by_furthest_stage(figures):
    assert [(f["stage"], f["value"], f["count"], f["pct_of_new"]) for f in figures["funnel"]] == [
        ("new", 129_000, 12, 100),
        ("qualified", 117_000, 9, 91),
        ("proposal", 113_000, 8, 88),
        ("negotiation", 94_000, 6, 73),
        ("won", 74_000, 5, 57),
    ]


def test_follow_ups_split_at_today_and_a_week(figures):
    overdue = [a["follow_up_date"] for a in figures["follow_ups"]["overdue"]]
    upcoming = [a["follow_up_date"] for a in figures["follow_ups"]["upcoming"]]
    assert overdue == [date(2026, 12, 10), date(2026, 12, 17)]
    assert upcoming == [date(2026, 12, 18), date(2026, 12, 25)]


def test_recent_activity(figures):
    recent = [a["description"] for a in figures["recent"]]
    assert recent == [f"Recent {day}" for day in range(12, 2, -1)]


def test_empty_database(conn):
    result = dashboard(conn)
    assert result["kpis"]["win_rate"] is None
    assert result["kpis"]["won_change_pct"] is None
    assert result["funnel"][0]["pct_of_new"] == 0


def test_endpoint(client):
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    assert set(response.json()) == {"today", "kpis", "monthly", "forecast", "funnel", "follow_ups", "recent"}
