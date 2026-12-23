from fastapi import APIRouter, status

from app.activities import service
from app.activities.schemas import ActivityCreate, ActivityUpdate
from app.core.db import transaction
from app.core.validation import PathId

router = APIRouter(prefix="/activities", tags=["activities"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_activity(data: ActivityCreate):
    with transaction() as conn:
        return service.create_activity(conn, data)


@router.patch("/{activity_id}")
def update_activity(activity_id: PathId, data: ActivityUpdate):
    with transaction() as conn:
        return service.update_activity(conn, activity_id, data)


@router.delete("/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(activity_id: PathId):
    with transaction() as conn:
        service.delete_activity(conn, activity_id)
