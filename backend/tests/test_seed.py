"""Sample data: R-RUN-4, spec 2.6."""

from collections import Counter
from datetime import date, timedelta

import pytest
from app.dashboard.service import add_months, month_start
from app.deals import stages
from app.seed import build

DATES = [
    date(2026, 12, 18),
    date(2027, 1, 1),
    date(2026, 10, 31),
    date(2027, 3, 31),
    date(2028, 2, 29),
    date(2027, 7, 1),
]


@pytest.fixture(params=DATES, ids=str)
def sample(request):
    return request.param, build(request.param)


def test_counts(sample):
    _, data = sample
    assert len(data["organizations"]) == 15
    assert len(data["contacts"]) == 40
    assert len(data["deals"]) == 30
    user = [a for a in data["activities"] if a["type"] in ("note", "call", "email")]
    assert len(user) == 60
    assert len({o["industry"] for o in data["organizations"]}) >= 7
    assert sum(1 for c in data["contacts"] if c["organization_id"] is None) == 3
    statuses = Counter(c["status"] for c in data["contacts"])
    assert statuses == {"lead": 16, "qualified": 10, "customer": 14}


def test_deals(sample):
    today, data = sample
    deals = data["deals"]
    by_stage = Counter(d["stage"] for d in deals)
    assert set(by_stage) == {s.key for s in stages.STAGES}
    assert (by_stage["won"], by_stage["lost"]) == (12, 5)
    assert sum(1 for d in deals if stages.is_late(d["stage"], d["close_date"], today)) == 3
    assert all(2_000 <= d["value"] <= 120_500 for d in deals)
    assert all(d["organization_id"] is not None for d in deals)
    for d in deals:
        if d["stage"] in stages.CLOSED_STAGES:
            assert d["close_date"] <= today
    # Won revenue in each of the last 6 months.
    this_month = month_start(today)
    for back in range(6):
        first = add_months(this_month, -back)
        nxt = add_months(first, 1)
        assert any(d["stage"] == "won" and first <= d["close_date"] < nxt for d in deals), first
    # Open, not late deals close within the next 3 months.
    horizon = add_months(this_month, 4)
    for d in deals:
        if stages.is_open(d["stage"]) and not stages.is_late(d["stage"], d["close_date"], today):
            assert today <= d["close_date"] < horizon


def test_won_main_contacts_are_customers(sample):
    _, data = sample
    status = {c["id"]: c["status"] for c in data["contacts"]}
    org_of = {c["id"]: c["organization_id"] for c in data["contacts"]}
    for d in data["deals"]:
        if d["stage"] == "won":
            assert d["main_contact_id"] is not None
            assert status[d["main_contact_id"]] == "customer"
        if d["main_contact_id"] is not None:
            assert org_of[d["main_contact_id"]] == d["organization_id"]


def test_furthest_stage_matches_history(sample):
    _, data = sample
    changes: dict[int, list[dict]] = {}
    for a in data["activities"]:
        if a["type"] == "stage_change":
            changes.setdefault(a["deal_id"], []).append(a)
    for d in data["deals"]:
        history = sorted(changes.get(d["id"], []), key=lambda a: a["occurred_at"])
        start = history[0]["from_stage"] if history else d["stage"]
        furthest = stages.furthest_after(None, start)
        current = start
        for entry in history:
            assert entry["from_stage"] == current
            current = entry["to_stage"]
            furthest = stages.furthest_after(furthest, current)
        assert current == d["stage"]
        assert furthest == d["furthest_stage"], d["name"]


def test_no_activity_in_the_future(sample):
    today, data = sample
    end_of_today = today + timedelta(days=1)
    assert all(a["occurred_at"].date() < end_of_today for a in data["activities"])
    assert all(a["contact_id"] or a["deal_id"] for a in data["activities"])


def test_follow_ups(sample):
    today, data = sample
    follow = [a for a in data["activities"] if a["follow_up_date"] is not None]
    assert 13 <= len(follow) <= 17
    pending = [a for a in follow if not a["done"]]
    overdue = [a for a in pending if a["follow_up_date"] < today]
    upcoming = [a for a in pending if today <= a["follow_up_date"] <= today + timedelta(days=7)]
    later = [a for a in pending if a["follow_up_date"] > today + timedelta(days=7)]
    assert 4 <= len(overdue) <= 5
    assert 5 <= len(upcoming) <= 6
    assert later and any(a["done"] for a in follow)


def test_same_output_for_the_same_date():
    assert build(date(2026, 12, 18)) == build(date(2026, 12, 18))
    assert build(date(2026, 12, 18)) != build(date(2026, 12, 19))


def test_deal_activities_happen_while_the_deal_is_open(sample):
    _, data = sample
    closed = {d["id"]: d["close_date"] for d in data["deals"] if d["stage"] in stages.CLOSED_STAGES}
    for a in data["activities"]:
        if a["deal_id"] in closed and a["type"] != "status_change":
            assert a["occurred_at"].date() <= closed[a["deal_id"]], a["description"]
