from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator

from app.core.validation import RecordId, local_datetime, required_text

# System types are accepted here so the service can refuse them with a 409.
ActivityType = Literal["note", "call", "email", "stage_change", "status_change"]
USER_TYPES = ("note", "call", "email")
LocalDateTime = Annotated[datetime, AfterValidator(local_datetime)]


class ActivityCreate(BaseModel):
    type: ActivityType
    contact_id: RecordId | None = None
    deal_id: RecordId | None = None
    description: Annotated[str, BeforeValidator(required_text)]
    occurred_at: LocalDateTime | None = None
    follow_up_date: date | None = None
    done: bool = False


class ActivityUpdate(BaseModel):
    type: ActivityType | None = None
    contact_id: RecordId | None = None
    deal_id: RecordId | None = None
    description: Annotated[str | None, BeforeValidator(required_text)] = None
    occurred_at: LocalDateTime | None = None
    follow_up_date: date | None = None
    done: bool | None = None
