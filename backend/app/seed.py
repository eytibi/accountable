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

from sqlalchemy import Connection, Engine, delete, func, select

from app.core import clock, db
from app.core.tables import activities, contacts, deals, organizations
from app.dashboard.service import add_months, month_start
from app.deals import stages

ORGANIZATIONS = [
    ("Northwind Traders", "Retail", "northwindtraders.com", "Twelve stores across the Midwest. Buys through the head office."),
    ("Halden Logistics", "Logistics", "haldenlogistics.com", "Regional fleet of 140 trucks. Renewal talks every January."),
    ("Brightwell Clinic", "Healthcare", "brightwellclinic.org", "Three sites. Procurement goes through the practice manager."),
    ("Copperline Manufacturing", "Manufacturing", "copperline.com", "Metal parts for the auto industry. Keen on automation."),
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
    "Priya", "Marco", "Amara", "Tom", "Lena", "Daniel", "Sofia", "James", "Hannah", "Omar",
    "Grace", "Lucas", "Mei", "Ethan", "Zara", "Noah", "Isla", "Mateo", "Chloe", "Samuel",
    "Aisha", "Ben", "Nora", "Felix", "Ruth", "Leo", "Maya", "Victor", "Elena", "Kofi",
    "Ingrid", "Raj", "Clara", "Hugo", "Yuki", "Owen", "Fatima", "Paul", "Alice", "Tariq",
]
LAST_NAMES = [
    "Raman", "Ellis", "Okafor", "Whitlock", "Fischer", "Novak", "Marquez", "Carter", "Lindqvist", "Haddad",
    "Byrne", "Moreau", "Chen", "Walsh", "Ahmed", "Fletcher", "Grant", "Rossi", "Dubois", "Adeyemi",
    "Khan", "Turner", "Svensson", "Weber", "Collins", "Martin", "Patel", "Hughes", "Costa", "Mensah",
    "Berg", "Nair", "Schmidt", "Laurent", "Tanaka", "Price", "Saleh", "Reid", "Morgan", "Aziz",
]
JOB_TITLES = [
    "Operations Director", "Head of IT", "Finance Manager", "Chief Executive", "Procurement Lead",
    "Practice Manager", "Office Manager", "Head of Sales", "Plant Manager", "General Counsel",
    "Marketing Director", "IT Lead", "Chief Financial Officer", "Purchasing Manager", "Founder",
]

DEAL_NAMES = [
    "POS upgrade", "Fleet contract", "Clinic renewal", "ERP pilot", "Support plan", "Reporting suite",
    "LMS rollout", "Booking audit", "CRM migration", "Line sensors", "Intake forms", "Data platform",
    "Loyalty program", "Route planning", "Payroll rollout", "Front desk kiosks", "Tablet refresh",
    "Cloud backup", "Security review", "Inventory sync", "Training package", "Analytics add-on",
    "Warehouse scanners", "Patient portal", "Expense tool", "Website rebuild", "Compliance audit",
    "Mobile app", "Scheduling module", "Service renewal",
]

TOPICS = ["pricing", "the rollout plan", "contract terms", "the pilot", "next quarter's budget", "support hours", "the demo", "onboarding"]
CALLS = ["Call with {first} about {topic}", "Intro call with {first}", "Check-in call with {first}", "Call with {first}: questions on {topic}"]
EMAILS = ["Sent {first} a summary of {topic}", "Emailed {first} the proposal", "Sent case study to {first}", "Replied to {first} about {topic}"]
NOTES = ["{first} wants to revisit {topic} next month", "Met {first} at the trade show", "{first} is comparing us with two other vendors", "Budget for {topic} confirmed by {first}", "{first} asked for references"]
FOLLOW_UPS = [
    "Send revised pricing", "Chase signed renewal", "Book a demo with the IT lead", "Confirm intake form fields",
    "Call {first} about fleet terms", "Send case study", "Check budget sign-off", "Share onboarding plan",
    "Ask {first} for a decision date", "Send updated contract", "Follow up on the pilot results",
    "Schedule training session", "Confirm rollout dates", "Send security questionnaire", "Call {first} after the board meeting",
]

N_CONTACTS = 40
N_ACTIVITIES = 60
STATUS_TARGETS = {"customer": 14, "qualified": 10}  # the rest are leads


@dataclass
class SeedDeal:
    name: str
    org: int
    contact: int | None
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
    return rng.choice([2, 3, 4, 5, 6, 8, 9, 12, 14, 15, 18, 22, 24, 27, 30, 31, 34, 42, 48, 56, 64, 72, 85, 96, 120]) * 1000 + rng.choice([0, 0, 0, 500])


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


def build(today: date) -> dict:
    """The sample data for `today`, as plain rows, without touching the database."""
    rng = random.Random(42)

    # Organizations
    orgs = []
    for i, (name, industry, site, notes) in enumerate(ORGANIZATIONS):
        created = today - timedelta(days=300 + i * 7)
        orgs.append({"id": i + 1, "name": name, "industry": industry, "website": f"https://{site}", "notes": notes, "created": created})

    # Contacts: 37 at organizations (2 or 3 each), 3 with none.
    firsts = FIRST_NAMES[:]
    lasts = LAST_NAMES[:]
    rng.shuffle(firsts)
    rng.shuffle(lasts)
    per_org = [3] * 7 + [2] * 8  # 37
    people = []
    for org_index, n in enumerate(per_org):
        for _ in range(n):
            people.append({"org": org_index + 1})
    people += [{"org": None} for _ in range(N_CONTACTS - len(people))]
    domains = {o["id"]: o["website"].removeprefix("https://") for o in orgs}
    for i, person in enumerate(people):
        person["id"] = i + 1
        person["first"] = firsts[i]
        person["last"] = lasts[i]
        domain = domains.get(person["org"], "mail.com")
        person["email"] = f"{firsts[i].lower()}.{lasts[i].lower()}@{domain}"
        person["phone"] = f"+1 555 {rng.randint(100, 999)} {rng.randint(1000, 9999)}"
        person["job"] = rng.choice(JOB_TITLES)
        person["status"] = None
        person["created"] = today - timedelta(days=rng.randint(155, 260))
    by_org: dict[int, list[dict]] = {}
    for person in people:
        if person["org"] is not None:
            by_org.setdefault(person["org"], []).append(person)

    # Deals: 12 won (2 a month over the last 6 months), 5 lost, 13 open, 3 of them late.
    this_month = month_start(today)
    names = DEAL_NAMES[:]
    rng.shuffle(names)
    org_cycle = list(range(1, 16)) * 2
    rng.shuffle(org_cycle)
    plan: list[tuple[str, date]] = []
    for back in range(5, -1, -1):
        first = add_months(this_month, -back)
        last = today if back == 0 else _month_end(first)
        for _ in range(2):
            plan.append(("won", _random_day(rng, first, last)))
    for _ in range(5):
        back = rng.randint(0, 5)
        first = add_months(this_month, -back)
        last = today if back == 0 else _month_end(first)
        plan.append(("lost", _random_day(rng, first, last)))
    for stage in ("qualified", "proposal", "negotiation"):  # late
        plan.append((stage, today - timedelta(days=rng.randint(2, 12))))
    forecast_end = _month_end(add_months(this_month, 3))
    open_stages = ["new"] * 3 + ["qualified"] * 3 + ["proposal"] * 2 + ["negotiation"] * 2
    for i, stage in enumerate(open_stages):
        # Spread over today + 1 to the end of the third month ahead.
        span = (forecast_end - today).days
        lo = 1 + span * i // len(open_stages)
        hi = max(lo, span * (i + 1) // len(open_stages))
        plan.append((stage, today + timedelta(days=rng.randint(lo, hi))))

    seed_deals: list[SeedDeal] = []
    for i, (stage, close) in enumerate(plan):
        org_id = org_cycle[i]
        staff = by_org.get(org_id, [])
        contact = rng.choice(staff)["id"] if staff and (stage == "won" or rng.random() < 0.85) else None
        if stage in stages.CLOSED_STAGES:
            created = close - timedelta(days=rng.randint(25, 80))
            history_end = close
        else:
            created = today - timedelta(days=rng.randint(10, 70))
            history_end = min(today - timedelta(days=1), close)
        deal = SeedDeal(names[i], org_id, contact, stage, _value(rng), close, created)
        path = _path_to(stage, rng)
        deal.furthest = stages.furthest_after(None, path[0])
        steps = len(path) - 1
        for step in range(steps):
            # Spread the moves evenly from creation to the close (or yesterday).
            span = max(1, (history_end - created).days)
            when = created + timedelta(days=span * (step + 1) // steps) if step < steps - 1 else history_end
            deal.history.append((path[step], path[step + 1], when))
            deal.furthest = stages.furthest_after(deal.furthest, path[step + 1])
        seed_deals.append(deal)

    # Statuses: every won deal's main contact is a customer, then fill to the targets.
    for deal in seed_deals:
        if deal.stage == "won" and deal.contact is not None:
            people[deal.contact - 1]["status"] = "customer"
    unassigned = [p for p in people if p["status"] is None]
    rng.shuffle(unassigned)
    customers_left = STATUS_TARGETS["customer"] - sum(1 for p in people if p["status"] == "customer")
    for p in unassigned[:customers_left]:
        p["status"] = "customer"
    for p in unassigned[customers_left : customers_left + STATUS_TARGETS["qualified"]]:
        p["status"] = "qualified"
    for p in unassigned[customers_left + STATUS_TARGETS["qualified"] :]:
        p["status"] = "lead"

    # Positions: each column in a shuffled order.
    positions: dict[int, float] = {}
    for stage in stages.STAGES:
        column = [i for i, d in enumerate(seed_deals) if d.stage == stage.key]
        rng.shuffle(column)
        for rank, index in enumerate(column):
            positions[index] = (rank + 1) * stages.POSITION_STEP

    deal_rows = []
    for i, d in enumerate(seed_deals):
        last_change = d.history[-1][2] if d.history else d.created
        deal_rows.append(
            {
                "id": i + 1,
                "name": d.name,
                "organization_id": d.org,
                "main_contact_id": d.contact,
                "stage": d.stage,
                "value": d.value,
                "probability": stages.probability_for(d.stage),
                "close_date": d.close,
                "furthest_stage": d.furthest,
                "position": positions[i],
                "created_at": _at(d.created, rng, today),
                "updated_at": _at(last_change, rng, today),
            }
        )

    # System entries: stage changes, and the "became a customer" entries for won deals.
    activity_rows: list[dict] = []
    promoted: set[int] = set()
    for i, d in enumerate(seed_deals):
        for from_stage, to_stage, when in d.history:
            activity_rows.append(
                {
                    "type": "stage_change",
                    "deal_id": i + 1,
                    "contact_id": None,
                    "description": f"Moved from {stages.stage_name(from_stage)} to {stages.stage_name(to_stage)}",
                    "occurred_at": _at(when, rng, today),
                    "from_stage": from_stage,
                    "to_stage": to_stage,
                }
            )
    for i, d in sorted(enumerate(seed_deals), key=lambda pair: pair[1].close):
        if d.stage == "won" and d.contact is not None and d.contact not in promoted:
            promoted.add(d.contact)
            activity_rows.append(
                {
                    "type": "status_change",
                    "deal_id": None,
                    "contact_id": d.contact,
                    "description": f"Became a customer when {d.name} was won",
                    "occurred_at": _at(d.close, rng, today),
                }
            )

    # 60 notes, calls and emails: 15 with a follow-up.
    follow_up_plan: list[tuple[int, bool]] = (
        [(-rng.randint(1, 12), False) for _ in range(5)]  # overdue
        + [(0, False)]
        + [(rng.randint(1, 7), False) for _ in range(5)]  # next 7 days
        + [(rng.randint(10, 25), False) for _ in range(2)]  # later
        + [(-rng.randint(3, 20), True) for _ in range(2)]  # done
    )
    follow_ups = FOLLOW_UPS[:]
    rng.shuffle(follow_ups)
    deals_with_contacts = [(i + 1, d) for i, d in enumerate(seed_deals) if d.contact is not None]
    open_with_contacts = [(i, d) for i, d in deals_with_contacts if stages.is_open(d.stage)]
    for n in range(N_ACTIVITIES):
        kind = n % 3  # 0 contact only, 1 deal only, 2 both
        if kind == 0:
            person = rng.choice(people)
            contact_id, deal_id = person["id"], None
        else:
            # Follow-ups go on open deals; other activities on any deal, while it was open.
            pool = open_with_contacts if n < len(follow_up_plan) else deals_with_contacts
            deal_id, d = rng.choice(pool)
            person = people[d.contact - 1]
            contact_id = person["id"] if kind == 2 else None
        kind_type = rng.choice(["note", "call", "call", "email", "email"])
        follow_up_date = None
        done = False
        if n < len(follow_up_plan):
            offset, done = follow_up_plan[n]
            follow_up_date = today + timedelta(days=offset)
            occurred = min(today - timedelta(days=1), follow_up_date - timedelta(days=rng.randint(2, 10)))
            description = follow_ups[n].format(first=person["first"])
        elif deal_id is not None:
            d = seed_deals[deal_id - 1]
            last = min(today - timedelta(days=1), d.close if d.stage in stages.CLOSED_STAGES else today)
            occurred = _random_day(rng, min(d.created, last), last)
            template = rng.choice({"note": NOTES, "call": CALLS, "email": EMAILS}[kind_type])
            description = template.format(first=person["first"], topic=rng.choice(TOPICS))
        else:
            occurred = today - timedelta(days=rng.randint(1, 150))
            template = rng.choice({"note": NOTES, "call": CALLS, "email": EMAILS}[kind_type])
            description = template.format(first=person["first"], topic=rng.choice(TOPICS))
        activity_rows.append(
            {
                "type": kind_type,
                "deal_id": deal_id,
                "contact_id": contact_id,
                "description": description,
                "occurred_at": _at(occurred, rng, today),
                "follow_up_date": follow_up_date,
                "done": done,
            }
        )

    for row in activity_rows:
        row.setdefault("follow_up_date", None)
        row.setdefault("done", False)
        row.setdefault("from_stage", None)
        row.setdefault("to_stage", None)
        row["created_at"] = row["occurred_at"]
        row["updated_at"] = row["occurred_at"]

    return {
        "organizations": [
            {
                "id": o["id"],
                "name": o["name"],
                "website": o["website"],
                "industry": o["industry"],
                "notes": o["notes"],
                "created_at": _at(o["created"], rng, today),
                "updated_at": _at(o["created"], rng, today),
            }
            for o in orgs
        ],
        "contacts": [
            {
                "id": p["id"],
                "first_name": p["first"],
                "last_name": p["last"],
                "email": p["email"],
                "phone": p["phone"],
                "job_title": p["job"],
                "organization_id": p["org"],
                "status": p["status"],
                "created_at": _at(p["created"], rng, today),
                "updated_at": _at(p["created"], rng, today),
            }
            for p in people
        ],
        "deals": deal_rows,
        "activities": sorted(activity_rows, key=lambda a: a["occurred_at"]),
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
