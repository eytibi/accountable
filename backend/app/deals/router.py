from dataclasses import asdict

from fastapi import APIRouter, status

from app.core.db import transaction
from app.core.validation import PathId
from app.deals import service, stages
from app.deals.schemas import DealCreate, DealMove, DealUpdate

router = APIRouter(tags=["deals"])


@router.get("/meta")
def meta():
    """Stages with their probabilities and colors, and the industries list."""
    return {"stages": [asdict(s) for s in stages.STAGES], "industries": list(stages.INDUSTRIES)}


@router.get("/deals")
def list_deals():
    with transaction() as conn:
        return service.list_deals(conn)


@router.post("/deals", status_code=status.HTTP_201_CREATED)
def create_deal(data: DealCreate):
    with transaction() as conn:
        return service.create_deal(conn, data)


@router.get("/deals/{deal_id}")
def get_deal(deal_id: PathId):
    with transaction() as conn:
        return service.get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: PathId, data: DealUpdate):
    with transaction() as conn:
        return service.update_deal(conn, deal_id, data)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: PathId, data: DealMove):
    with transaction() as conn:
        return service.move_deal(conn, deal_id, data)


@router.get("/deals/{deal_id}/timeline")
def timeline(deal_id: PathId):
    with transaction() as conn:
        return service.timeline(conn, deal_id)


@router.get("/deals/{deal_id}/delete-impact")
def delete_impact(deal_id: PathId):
    with transaction() as conn:
        return service.delete_impact(conn, deal_id)


@router.delete("/deals/{deal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_deal(deal_id: PathId):
    with transaction() as conn:
        service.delete_deal(conn, deal_id)
