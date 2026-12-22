from fastapi import APIRouter

from app.core.db import transaction
from app.dashboard import service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
def dashboard():
    with transaction() as conn:
        return service.dashboard(conn)
