from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator

from app.core.validation import required_text

# System types are accepted here so the service can refuse them with a 409.
ActivityType = Literal["note", "call", "email", "stage_change", "status_change"]
USER_TYPES = ("note", "call", "email")


class ActivityCreate(BaseModel):
    type: ActivityType
    contact_id: int | None = None
    deal_id: int | None = None
    description: Annotated[str, BeforeValidator(required_text)]
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool = False


class ActivityUpdate(BaseModel):
    type: ActivityType | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    description: Annotated[str | None, BeforeValidator(required_text)] = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool | None = None
