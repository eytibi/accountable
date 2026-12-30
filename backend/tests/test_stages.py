"""Stage rules: R-REC-2 to R-REC-6, concerns 4 and 5."""

from datetime import date

import pytest
from app.core.tables import activities, contacts
from app.deals import stages
from app.deals.schemas import DealUpdate
from app.deals.service import get_deal, update_deal
from conftest import TODAY
from sqlalchemy import select


@pytest.mark.parametrize(
    "stage, probability",
    [("new", 5), ("qualified", 20), ("proposal", 45), ("negotiation", 70), ("won", 100), ("lost", 0)],
)
def test_new_deal_takes_its_stage_probability(make, stage, probability):
    assert make.deal(stage=stage)["probability"] == probability


def test_new_deal_can_set_its_own_probability(make):
    assert make.deal(stage="proposal", probability=60)["probability"] == 60


def stage_changes(conn, deal_id):
    return (
        conn.execute(select(activities).where(activities.c.deal_id == deal_id, activities.c.type == "stage_change"))
        .mappings()
        .all()
    )


def test_stage_change_resets_probability_and_logs_it(conn, make):
    deal = make.deal(stage="proposal", probability=60)
    stages.apply_stage_change(conn, deal["id"], "negotiation")
    after = get_deal(conn, deal["id"])
    assert after["stage"] == "negotiation"
    assert after["probability"] == 70
    [entry] = stage_changes(conn, deal["id"])
    assert entry["description"] == "Moved from Proposal to Negotiation"
    assert entry["contact_id"] is None
    assert (entry["from_stage"], entry["to_stage"]) == ("proposal", "negotiation")
    assert entry["occurred_at"].date() == TODAY


def test_same_stage_does_nothing(conn, make):
    deal = make.deal(stage="proposal", probability=60)
    effects = stages.apply_stage_change(conn, deal["id"], "proposal")
    assert not effects.stage_changed
    assert get_deal(conn, deal["id"])["probability"] == 60
    assert stage_changes(conn, deal["id"]) == []


def test_furthest_stage_moves_forward_only(conn, make):
    deal = make.deal(stage="qualified")
    assert get_deal(conn, deal["id"])["furthest_stage"] == "qualified"
    stages.apply_stage_change(conn, deal["id"], "negotiation")
    assert get_deal(conn, deal["id"])["furthest_stage"] == "negotiation"
    stages.apply_stage_change(conn, deal["id"], "proposal")
    assert get_deal(conn, deal["id"])["furthest_stage"] == "negotiation"
    stages.apply_stage_change(conn, deal["id"], "lost")
    assert get_deal(conn, deal["id"])["furthest_stage"] == "negotiation"


def test_furthest_stage_for_won_lost_and_late_starters(make):
    assert make.deal(stage="proposal")["furthest_stage"] == "proposal"
    assert make.deal(stage="won")["furthest_stage"] == "won"
    assert make.deal(stage="lost")["furthest_stage"] == "new"


def test_reopened_won_deal_still_counts_as_won(conn, make):
    deal = make.deal(stage="negotiation")
    stages.apply_stage_change(conn, deal["id"], "won")
    stages.apply_stage_change(conn, deal["id"], "negotiation")
    assert get_deal(conn, deal["id"])["furthest_stage"] == "won"


@pytest.mark.parametrize("closed", ["won", "lost"])
def test_won_or_lost_sets_close_date_to_today(conn, make, closed):
    deal = make.deal(stage="negotiation", close_date=date(2027, 2, 1))
    effects = stages.apply_stage_change(conn, deal["id"], closed)
    assert get_deal(conn, deal["id"])["close_date"] == TODAY
    assert effects.close_date_set == TODAY


def test_reopening_keeps_close_date_and_customer(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"])
    deal = make.deal(stage="negotiation", organization_id=org["id"], main_contact_id=person["id"])
    stages.apply_stage_change(conn, deal["id"], "won")
    stages.apply_stage_change(conn, deal["id"], "proposal")
    after = get_deal(conn, deal["id"])
    assert after["close_date"] == TODAY
    assert after["probability"] == 45
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == person["id"])).scalar_one()
    assert status == "customer"
    assert len(stage_changes(conn, deal["id"])) == 2


def test_won_promotes_main_contact_with_timeline_entry(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"], status="qualified")
    deal = make.deal(name="Acme renewal", stage="negotiation", organization_id=org["id"], main_contact_id=person["id"])
    effects = stages.apply_stage_change(conn, deal["id"], "won")
    assert effects.promoted_contact_id == person["id"]
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == person["id"])).scalar_one()
    assert status == "customer"
    [entry] = conn.execute(select(activities).where(activities.c.type == "status_change")).mappings().all()
    assert entry["contact_id"] == person["id"]
    assert entry["deal_id"] is None
    assert entry["description"] == "Became a customer when Acme renewal was won"


def test_won_does_not_repeat_for_an_existing_customer(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"], status="customer")
    deal = make.deal(stage="negotiation", organization_id=org["id"], main_contact_id=person["id"])
    effects = stages.apply_stage_change(conn, deal["id"], "won")
    assert effects.promoted_contact_id is None
    rows = conn.execute(select(activities).where(activities.c.type == "status_change")).all()
    assert rows == []


def test_hand_set_probability_kept_until_stage_changes(conn, make):
    deal = make.deal(stage="proposal")
    update_deal(conn, deal["id"], DealUpdate(probability=80))
    update_deal(conn, deal["id"], DealUpdate(value=50_000))
    assert get_deal(conn, deal["id"])["probability"] == 80
    update_deal(conn, deal["id"], DealUpdate(stage="negotiation"))
    assert get_deal(conn, deal["id"])["probability"] == 70


def test_edit_can_choose_probability_with_the_stage(conn, make):
    deal = make.deal(stage="proposal")
    update_deal(conn, deal["id"], DealUpdate(stage="negotiation", probability=65))
    after = get_deal(conn, deal["id"])
    assert (after["stage"], after["probability"]) == ("negotiation", 65)
    assert len(stage_changes(conn, deal["id"])) == 1


def test_late_and_open():
    assert stages.is_late("proposal", date(2026, 12, 17), TODAY)
    assert not stages.is_late("proposal", TODAY, TODAY), "due today is not late"
    assert not stages.is_late("proposal", date(2026, 12, 19), TODAY)
    assert not stages.is_late("won", date(2026, 1, 1), TODAY)
    assert not stages.is_late("lost", date(2026, 1, 1), TODAY)
    assert stages.is_open("negotiation") and not stages.is_open("won") and not stages.is_open("lost")


def test_deal_late_flag(make):
    assert make.deal(stage="qualified", close_date=date(2026, 12, 10))["late"]
    assert not make.deal(stage="qualified", close_date=TODAY)["late"]


def test_expected_revenue_is_exact():
    assert stages.expected_revenue(10_001, 5) == 500.05
    assert stages.expected_revenue(48_000, 45) == 21_600
