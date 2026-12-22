"""Card positions: R-PIPE-3 and R-PIPE-5."""

from sqlalchemy import select

from app.core.tables import deals
from app.deals import stages


def column(conn, stage):
    return [
        r.id
        for r in conn.execute(
            select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position)
        )
    ]


def place(conn, deal_id, stage, **neighbours):
    position = stages.position_between(conn, stage, deal_id, **neighbours)
    conn.execute(deals.update().where(deals.c.id == deal_id).values(stage=stage, position=position))
    return position


def test_new_deal_goes_on_top(conn, make):
    a = make.deal(stage="new")
    b = make.deal(stage="new")
    c = make.deal(stage="new")
    assert column(conn, "new") == [c["id"], b["id"], a["id"]]


def test_drop_between_two_cards_gets_the_midpoint(conn, make):
    a, b, c = (make.deal(stage="qualified") for _ in range(3))
    top, middle, bottom = column(conn, "qualified")
    pos = {r.id: r.position for r in conn.execute(select(deals.c.id, deals.c.position))}
    mover = make.deal(stage="new")
    result = place(conn, mover["id"], "qualified", after_id=top, before_id=middle)
    assert result == (pos[top] + pos[middle]) / 2
    assert column(conn, "qualified") == [top, mover["id"], middle, bottom]


def test_drop_at_top_and_bottom(conn, make):
    a, b = make.deal(stage="proposal"), make.deal(stage="proposal")
    top, bottom = column(conn, "proposal")
    x = make.deal(stage="new")
    y = make.deal(stage="new")
    place(conn, x["id"], "proposal", before_id=top)
    place(conn, y["id"], "proposal", after_id=bottom)
    assert column(conn, "proposal") == [x["id"], top, bottom, y["id"]]


def test_drop_into_empty_column(conn, make):
    x = make.deal(stage="new")
    place(conn, x["id"], "negotiation")
    assert column(conn, "negotiation") == [x["id"]]


def test_move_within_own_column(conn, make):
    a, b, c = (make.deal(stage="new") for _ in range(3))
    top, middle, bottom = column(conn, "new")
    place(conn, top, "new", after_id=bottom)
    assert column(conn, "new") == [middle, bottom, top]


def test_renumbers_when_gap_too_small_and_keeps_order(conn, make):
    a, b, c = (make.deal(stage="new") for _ in range(3))
    top, middle, bottom = column(conn, "new")
    # Squeeze the first two together.
    conn.execute(deals.update().where(deals.c.id == top).values(position=1.0))
    conn.execute(deals.update().where(deals.c.id == middle).values(position=1.0 + 1e-7))
    conn.execute(deals.update().where(deals.c.id == bottom).values(position=5.0))
    mover = make.deal(stage="qualified")
    place(conn, mover["id"], "new", after_id=top, before_id=middle)
    assert column(conn, "new") == [top, mover["id"], middle, bottom]
    positions = [r.position for r in conn.execute(select(deals.c.position).where(deals.c.stage == "new").order_by(deals.c.position))]
    gaps = [b - a for a, b in zip(positions, positions[1:])]
    assert min(gaps) > 100


def test_many_drops_in_the_same_gap_stay_ordered(conn, make):
    a, b = make.deal(stage="new"), make.deal(stage="new")
    top, bottom = column(conn, "new")
    movers = [make.deal(stage="won")["id"] for _ in range(60)]
    below = bottom
    for m in movers:
        place(conn, m, "new", after_id=top, before_id=below)
        below = m
    assert column(conn, "new") == [top, *reversed(movers), bottom]


def test_neighbour_from_another_column_is_refused(conn, make):
    other = make.deal(stage="won")
    mover = make.deal(stage="new")
    try:
        stages.position_between(conn, "new", mover["id"], after_id=other["id"])
    except stages.BadNeighbour:
        pass
    else:
        raise AssertionError("expected BadNeighbour")
