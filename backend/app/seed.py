"""Sample data (spec 2.6, R-RUN-3, R-RUN-4).

Deterministic: `random.Random(42)`, and every date is relative to the day it
runs, so the data never ages. Rows are deleted and reloaded in one
transaction; the database file itself is never removed, so this works while
the app is running.

Run it with `npm run seed` (`uv run python -m app.seed`).
"""

import random
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from itertools import pairwise

from sqlalchemy import Connection, Engine, delete, func, select

from app.core import clock, db
from app.core.tables import activities, contacts, deals, organizations
from app.dashboard.service import add_months, month_start
from app.deals import stages

ORGANIZATIONS = [
    (
        "Northwind Traders",
        "Retail",
        "northwindtraders.com",
        "Twelve stores across the Midwest. Buys through the head office.",
    ),
    (
        "Halden Logistics",
        "Logistics",
        "haldenlogistics.com",
        "Regional fleet of 140 trucks. Renewal talks every January.",
    ),
    (
        "Brightwell Clinic",
        "Healthcare",
        "brightwellclinic.org",
        "Three sites. Procurement goes through the practice manager.",
    ),
    (
        "Copperline Manufacturing",
        "Manufacturing",
        "copperline.com",
        "Metal parts for the auto industry. Keen on automation.",
    ),
    ("Kestrel Software", "Software", "kestrel.io", "Fast-growing SaaS team of 80. Prefers monthly billing."),
    ("Granite Ridge Finance", "Finance", "graniteridge.com", "Wealth management firm. Strict security reviews."),
    ("Lakeside Academy", "Education", "lakesideacademy.edu", "Private school, 900 students. Budget set each spring."),
    ("Fernhill Hotels", "Hospitality", "fernhillhotels.com", "Five boutique hotels. Busy season is summer."),
    ("Sutter & Vale", "Professional services", "suttervale.com", "Law firm, 45 staff. Partners decide together."),
    ("Oakmere Foods", "Manufacturing", "oakmerefoods.com", "Food processing plant. Runs two shifts."),
    ("Elmstead Health", "Healthcare", "elmsteadhealth.com", "Home care provider. New intake process this year."),
    ("Bluepeak Analytics", "Software", "bluepeak.ai", "Data consultancy. Long-standing customer."),
    ("Tallis Retail Group", "Retail", "tallisretail.com", "Owns three fashion brands. Loyalty is their focus."),
    ("Quayside Freight", "Logistics", "quaysidefreight.com", "Port-side warehousing and freight forwarding."),
    ("Marlow & Finch Advisors", "Finance", "marlowfinch.com", "Accounting and tax advisors for small firms."),
]

FIRST_NAMES = [
    "Priya",
    "Marco",
    "Amara",
    "Tom",
    "Lena",
    "Daniel",
    "Sofia",
    "James",
    "Hannah",
    "Omar",
    "Grace",
    "Lucas",
    "Mei",
    "Ethan",
    "Zara",
    "Noah",
    "Isla",
    "Mateo",
    "Chloe",
    "Samuel",
    "Aisha",
    "Ben",
    "Nora",
    "Felix",
    "Ruth",
    "Leo",
    "Maya",
    "Victor",
    "Elena",
    "Kofi",
    "Ingrid",
    "Raj",
    "Clara",
    "Hugo",
    "Yuki",
    "Owen",
    "Fatima",
    "Paul",
    "Alice",
    "Tariq",
]
LAST_NAMES = [
    "Raman",
    "Ellis",
    "Okafor",
    "Whitlock",
    "Fischer",
    "Novak",
    "Marquez",
    "Carter",
    "Lindqvist",
    "Haddad",
    "Byrne",
    "Moreau",
    "Chen",
    "Walsh",
    "Ahmed",
    "Fletcher",
    "Grant",
    "Rossi",
    "Dubois",
    "Adeyemi",
    "Khan",
    "Turner",
    "Svensson",
    "Weber",
    "Collins",
    "Martin",
    "Patel",
    "Hughes",
    "Costa",
    "Mensah",
    "Berg",
    "Nair",
    "Schmidt",
    "Laurent",
    "Tanaka",
    "Price",
    "Saleh",
    "Reid",
    "Morgan",
    "Aziz",
]
JOB_TITLES = [
    "Operations Director",
    "Head of IT",
    "Finance Manager",
    "Chief Executive",
    "Procurement Lead",
    "Practice Manager",
    "Office Manager",
    "Head of Sales",
    "Plant Manager",
    "General Counsel",
    "Marketing Director",
    "IT Lead",
    "Chief Financial Officer",
    "Purchasing Manager",
    "Founder",
]

DEAL_NAMES = [
    "POS upgrade",
    "Fleet contract",
    "Clinic renewal",
    "ERP pilot",
    "Support plan",
    "Reporting suite",
    "LMS rollout",
    "Booking audit",
    "CRM migration",
    "Line sensors",
    "Intake forms",
    "Data platform",
    "Loyalty program",
    "Route planning",
    "Payroll rollout",
    "Front desk kiosks",
    "Tablet refresh",
    "Cloud backup",
    "Security review",
    "Inventory sync",
    "Training package",
    "Analytics add-on",
    "Warehouse scanners",
    "Patient portal",
    "Expense tool",
    "Website rebuild",
    "Compliance audit",
    "Mobile app",
    "Scheduling module",
    "Service renewal",
]

TOPICS = [
    "pricing",
    "the rollout plan",
    "contract terms",
    "the pilot",
    "next quarter's budget",
    "support hours",
    "the demo",
    "onboarding",
]
CALLS = [
    "Call with {first} about {topic}",
    "Intro call with {first}",
    "Check-in call with {first}",
    "Call with {first}: questions on {topic}",
]
EMAILS = [
    "Sent {first} a summary of {topic}",
    "Emailed {first} the proposal",
    "Sent case study to {first}",
    "Replied to {first} about {topic}",
]
NOTES = [
    "{first} wants to revisit {topic} next month",
    "Met {first} at the trade show",
    "{first} is comparing us with two other vendors",
    "Budget for {topic} confirmed by {first}",
    "{first} asked for references",
]
FOLLOW_UPS = [
    "Send revised pricing",
    "Chase signed renewal",
    "Book a demo with the IT lead",
    "Confirm intake form fields",
    "Call {first} about fleet terms",
    "Send case study",
    "Check budget sign-off",
    "Share onboarding plan",
    "Ask {first} for a decision date",
    "Send updated contract",
    "Follow up on the pilot results",
    "Schedule training session",
    "Confirm rollout dates",
    "Send security questionnaire",
    "Call {first} after the board meeting",
]

N_CONTACTS = 40
N_ACTIVITIES = 60
STATUS_TARGETS = {"customer": 14, "qualified": 10}  # the rest are leads


@dataclass
class SeedOrganization:
    id: int
    name: str
    industry: str
    site: str
    notes: str
    created: date


@dataclass
class SeedPerson:
    id: int
    org: int | None
    first: str
    last: str
    email: str
    phone: str
    job: str
    created: date
    status: str = "lead"


@dataclass
class SeedDeal:
    id: int
    name: str
    org: int
    contact: SeedPerson | None
    stage: str
    value: int
    close: date
    created: date
    history: list[tuple[str, str, date]] = field(default_factory=list)
    furthest: str = "new"


def _at(day: date, rng: random.Random, today: date) -> datetime:
    """A working-hours time on `day`. Events today come at midnight, so they're never in the future."""
    if day >= today:
        return datetime.combine(today, time(0, 0))
    return datetime.combine(day, time(rng.randint(8, 17), rng.choice([0, 10, 15, 20, 30, 40, 45, 50])))


def _random_day(rng: random.Random, start: date, end: date) -> date:
    """A day from start to end, inclusive."""
    return start + timedelta(days=rng.randint(0, max(0, (end - start).days)))


def _month_end(first: date) -> date:
    return add_months(first, 1) - timedelta(days=1)


def _value(rng: random.Random) -> int:
    return rng.choice(
        [2, 3, 4, 5, 6, 8, 9, 12, 14, 15, 18, 22, 24, 27, 30, 31, 34, 42, 48, 56, 64, 72, 85, 96, 120]
    ) * 1000 + rng.choice([0, 0, 0, 500])


def _path_to(final: str, rng: random.Random) -> list[str]:
    """The stages a deal went through to reach `final`, starting at New or a little later."""
    order = list(stages.OPEN_STAGES)
    if final == "won":
        start = rng.choice([0, 0, 0, 1])
        return [*order[start:], "won"]
    if final == "lost":
        reached = rng.randint(0, 3)
        start = rng.randint(0, min(reached, 1))
        return [*order[start : reached + 1], "lost"]
    end = order.index(final)
    start = rng.randint(0, min(end, 1))
    return order[start : end + 1]


def _sample_organizations(today: date) -> list[SeedOrganization]:
    return [
        SeedOrganization(i + 1, name, industry, site, notes, created=today - timedelta(days=300 + i * 7))
        for i, (name, industry, site, notes) in enumerate(ORGANIZATIONS)
    ]


def _sample_people(rng: random.Random, today: date, orgs: list[SeedOrganization]) -> list[SeedPerson]:
    """Contacts: 37 at organizations (2 or 3 each), 3 with none."""
    firsts = FIRST_NAMES[:]
    lasts = LAST_NAMES[:]
    rng.shuffle(firsts)
    rng.shuffle(lasts)
    per_org = [3] * 7 + [2] * 8  # 37
    employers: list[SeedOrganization | None] = [org for org, n in zip(orgs, per_org, strict=True) for _ in range(n)]
    employers += [None] * (N_CONTACTS - len(employers))
    return [
        SeedPerson(
            id=i + 1,
            org=org.id if org else None,
            first=firsts[i],
            last=lasts[i],
            email=f"{firsts[i].lower()}.{lasts[i].lower()}@{org.site if org else 'mail.com'}",
            phone=f"+1 555 {rng.randint(100, 999)} {rng.randint(1000, 9999)}",
            job=rng.choice(JOB_TITLES),
            created=today - timedelta(days=rng.randint(155, 260)),
        )
        for i, org in enumerate(employers)
    ]


def _plan_closed(rng: random.Random, today: date, stage: str, months_back: int) -> tuple[str, date]:
    """A deal closed on a random day of the month `months_back` ago, up to today."""
    first = add_months(month_start(today), -months_back)
    last = today if months_back == 0 else _month_end(first)
    return stage, _random_day(rng, first, last)


def _plan_deals(rng: random.Random, today: date) -> list[tuple[str, date]]:
    """Stage and close date: 12 won (2 a month over the last 6 months), 5 lost, 13 open, 3 of them late."""
    plan = [_plan_closed(rng, today, "won", back) for back in range(5, -1, -1) for _ in range(2)]
    plan += [_plan_closed(rng, today, "lost", rng.randint(0, 5)) for _ in range(5)]
    late_stages = ("qualified", "proposal", "negotiation")
    plan += [(stage, today - timedelta(days=rng.randint(2, 12))) for stage in late_stages]
    # Spread over today + 1 to the end of the third month ahead.
    span = (_month_end(add_months(month_start(today), 3)) - today).days
    open_stages = ["new"] * 3 + ["qualified"] * 3 + ["proposal"] * 2 + ["negotiation"] * 2
    for i, stage in enumerate(open_stages):
        lo = 1 + span * i // len(open_stages)
        hi = max(lo, span * (i + 1) // len(open_stages))
        plan.append((stage, today + timedelta(days=rng.randint(lo, hi))))
    return plan


def _add_history(rng: random.Random, deal: SeedDeal, end: date) -> None:
    """Move the deal through its stages, spread evenly from its creation to `end`."""
    path = _path_to(deal.stage, rng)
    deal.furthest = stages.furthest_after(None, path[0])
    steps = len(path) - 1
    span = max(1, (end - deal.created).days)
    for step, (from_stage, to_stage) in enumerate(pairwise(path), start=1):
        when = end if step == steps else deal.created + timedelta(days=span * step // steps)
        deal.history.append((from_stage, to_stage, when))
        deal.furthest = stages.furthest_after(deal.furthest, to_stage)


def _sample_deals(rng: random.Random, today: date, people: list[SeedPerson]) -> list[SeedDeal]:
    names = DEAL_NAMES[:]
    rng.shuffle(names)
    org_cycle = list(range(1, 16)) * 2
    rng.shuffle(org_cycle)
    deals_made = []
    for i, (stage, close) in enumerate(_plan_deals(rng, today)):
        org_id = org_cycle[i]
        staff = [person for person in people if person.org == org_id]
        contact = rng.choice(staff) if stage == "won" or rng.random() < 0.85 else None
        if stage in stages.CLOSED_STAGES:
            created = close - timedelta(days=rng.randint(25, 80))
            history_end = close
        else:
            created = today - timedelta(days=rng.randint(10, 70))
            history_end = min(today - timedelta(days=1), close)
        deal = SeedDeal(i + 1, names[i], org_id, contact, stage, _value(rng), close, created)
        _add_history(rng, deal, history_end)
        deals_made.append(deal)
    return deals_made


def _assign_statuses(rng: random.Random, people: list[SeedPerson], seed_deals: list[SeedDeal]) -> None:
    """Every won deal's main contact is a customer, then fill to the targets."""
    for deal in seed_deals:
        if deal.stage == "won" and deal.contact:
            deal.contact.status = "customer"
    leads = [person for person in people if person.status == "lead"]
    rng.shuffle(leads)
    customers_left = STATUS_TARGETS["customer"] - (len(people) - len(leads))
    for person in leads[:customers_left]:
        person.status = "customer"
    for person in leads[customers_left : customers_left + STATUS_TARGETS["qualified"]]:
        person.status = "qualified"


def _positions(rng: random.Random, seed_deals: list[SeedDeal]) -> dict[int, float]:
    """Each column in a shuffled order, by deal id."""
    positions: dict[int, float] = {}
    for stage in stages.STAGES:
        column = [deal.id for deal in seed_deals if deal.stage == stage.key]
        rng.shuffle(column)
        for rank, deal_id in enumerate(column, start=1):
            positions[deal_id] = rank * stages.POSITION_STEP
    return positions


def _deal_rows(rng: random.Random, today: date, seed_deals: list[SeedDeal]) -> list[dict]:
    positions = _positions(rng, seed_deals)
    return [
        {
            "id": d.id,
            "name": d.name,
            "organization_id": d.org,
            "main_contact_id": d.contact.id if d.contact else None,
            "stage": d.stage,
            "value": d.value,
            "probability": stages.probability_for(d.stage),
            "close_date": d.close,
            "furthest_stage": d.furthest,
            "position": positions[d.id],
            "created_at": _at(d.created, rng, today),
            "updated_at": _at(d.history[-1][2] if d.history else d.created, rng, today),
        }
        for d in seed_deals
    ]


def _stage_changes(rng: random.Random, today: date, seed_deals: list[SeedDeal]) -> list[dict]:
    return [
        {
            "type": "stage_change",
            "deal_id": d.id,
            "contact_id": None,
            "description": f"Moved from {stages.stage_name(from_stage)} to {stages.stage_name(to_stage)}",
            "occurred_at": _at(when, rng, today),
            "from_stage": from_stage,
            "to_stage": to_stage,
        }
        for d in seed_deals
        for from_stage, to_stage, when in d.history
    ]


def _promotions(rng: random.Random, today: date, seed_deals: list[SeedDeal]) -> list[dict]:
    """The "became a customer" entry for each contact's first won deal."""
    rows = []
    promoted: set[int] = set()
    for d in sorted(seed_deals, key=lambda deal: deal.close):
        if d.stage == "won" and d.contact and d.contact.id not in promoted:
            promoted.add(d.contact.id)
            rows.append(
                {
                    "type": "status_change",
                    "deal_id": None,
                    "contact_id": d.contact.id,
                    "description": f"Became a customer when {d.name} was won",
                    "occurred_at": _at(d.close, rng, today),
                }
            )
    return rows


def _plan_follow_ups(rng: random.Random) -> list[tuple[int, bool]]:
    """Days from today and whether it's done, for 15 follow-ups."""
    return (
        [(-rng.randint(1, 12), False) for _ in range(5)]  # overdue
        + [(0, False)]
        + [(rng.randint(1, 7), False) for _ in range(5)]  # next 7 days
        + [(rng.randint(10, 25), False) for _ in range(2)]  # later
        + [(-rng.randint(3, 20), True) for _ in range(2)]  # done
    )


def _activity_day(rng: random.Random, today: date, deal: SeedDeal | None) -> date:
    """A past day, while the deal was open if there is one."""
    if deal is None:
        return today - timedelta(days=rng.randint(1, 150))
    last = min(today - timedelta(days=1), deal.close if deal.stage in stages.CLOSED_STAGES else today)
    return _random_day(rng, min(deal.created, last), last)


def _user_activities(
    rng: random.Random, today: date, people: list[SeedPerson], seed_deals: list[SeedDeal]
) -> list[dict]:
    """60 notes, calls and emails, the first 15 with a follow-up."""
    follow_up_plan = _plan_follow_ups(rng)
    follow_ups = FOLLOW_UPS[:]
    rng.shuffle(follow_ups)
    with_contacts = [(d, d.contact) for d in seed_deals if d.contact]
    open_with_contacts = [(d, contact) for d, contact in with_contacts if stages.is_open(d.stage)]
    rows = []
    for n in range(N_ACTIVITIES):
        has_follow_up = n < len(follow_up_plan)
        links = n % 3  # 0 contact only, 1 deal only, 2 both
        if links == 0:
            deal, person = None, rng.choice(people)
        else:
            # Follow-ups go on open deals; other activities on any deal, while it was open.
            deal, person = rng.choice(open_with_contacts if has_follow_up else with_contacts)
        kind = rng.choice(["note", "call", "call", "email", "email"])
        follow_up_date = None
        done = False
        if has_follow_up:
            offset, done = follow_up_plan[n]
            follow_up_date = today + timedelta(days=offset)
            occurred = min(today - timedelta(days=1), follow_up_date - timedelta(days=rng.randint(2, 10)))
            description = follow_ups[n].format(first=person.first)
        else:
            occurred = _activity_day(rng, today, deal)
            template = rng.choice({"note": NOTES, "call": CALLS, "email": EMAILS}[kind])
            description = template.format(first=person.first, topic=rng.choice(TOPICS))
        rows.append(
            {
                "type": kind,
                "deal_id": deal.id if deal else None,
                "contact_id": None if links == 1 else person.id,
                "description": description,
                "occurred_at": _at(occurred, rng, today),
                "follow_up_date": follow_up_date,
                "done": done,
            }
        )
    return rows


def _activity_rows(rng: random.Random, today: date, people: list[SeedPerson], seed_deals: list[SeedDeal]) -> list[dict]:
    rows = [
        *_stage_changes(rng, today, seed_deals),
        *_promotions(rng, today, seed_deals),
        *_user_activities(rng, today, people, seed_deals),
    ]
    for row in rows:
        row.setdefault("follow_up_date", None)
        row.setdefault("done", False)
        row.setdefault("from_stage", None)
        row.setdefault("to_stage", None)
        row["created_at"] = row["occurred_at"]
        row["updated_at"] = row["occurred_at"]
    return sorted(rows, key=lambda row: row["occurred_at"])


def _organization_rows(rng: random.Random, today: date, orgs: list[SeedOrganization]) -> list[dict]:
    return [
        {
            "id": o.id,
            "name": o.name,
            "website": f"https://{o.site}",
            "industry": o.industry,
            "notes": o.notes,
            "created_at": _at(o.created, rng, today),
            "updated_at": _at(o.created, rng, today),
        }
        for o in orgs
    ]


def _contact_rows(rng: random.Random, today: date, people: list[SeedPerson]) -> list[dict]:
    return [
        {
            "id": p.id,
            "first_name": p.first,
            "last_name": p.last,
            "email": p.email,
            "phone": p.phone,
            "job_title": p.job,
            "organization_id": p.org,
            "status": p.status,
            "created_at": _at(p.created, rng, today),
            "updated_at": _at(p.created, rng, today),
        }
        for p in people
    ]


def build(today: date) -> dict:
    """The sample data for `today`, as plain rows, without touching the database.

    Every step draws from the same `rng`, so changing their order changes the data.
    """
    rng = random.Random(42)
    orgs = _sample_organizations(today)
    people = _sample_people(rng, today, orgs)
    seed_deals = _sample_deals(rng, today, people)
    _assign_statuses(rng, people, seed_deals)
    deal_rows = _deal_rows(rng, today, seed_deals)
    activity_rows = _activity_rows(rng, today, people, seed_deals)
    return {
        "organizations": _organization_rows(rng, today, orgs),
        "contacts": _contact_rows(rng, today, people),
        "deals": deal_rows,
        "activities": activity_rows,
    }


def seed(conn: Connection, today: date | None = None) -> dict:
    """Delete every row and load the sample data, in the caller's transaction."""
    data = build(today or clock.today())
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))
    conn.execute(organizations.insert(), data["organizations"])
    conn.execute(contacts.insert(), data["contacts"])
    conn.execute(deals.insert(), data["deals"])
    conn.execute(activities.insert(), data["activities"])
    return {name: len(data[name]) for name in ("organizations", "contacts", "deals", "activities")}


def is_empty(conn: Connection) -> bool:
    return all(
        conn.execute(select(func.count()).select_from(table)).scalar_one() == 0
        for table in (organizations, contacts, deals, activities)
    )


def seed_if_empty(engine: Engine) -> bool:
    """R-RUN-3: load the sample data into a new or empty database. True if it did."""
    with engine.begin() as conn:
        if not is_empty(conn):
            return False
        seed(conn)
        return True


def main() -> None:
    engine = db.get_engine()
    db.create_all(engine)
    with engine.begin() as conn:
        counts = seed(conn)
    print(
        f"Loaded sample data into {db.database_path()}: "
        f"{counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals, {counts['activities']} activities."
    )


if __name__ == "__main__":
    main()
