from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field

from app.core.validation import required_text

StageKey = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Name = Annotated[str, BeforeValidator(required_text)]
Value = Annotated[int, Field(ge=0, strict=False)]
Probability = Annotated[int, Field(ge=0, le=100)]


class DealCreate(BaseModel):
    name: Name
    organization_id: int
    main_contact_id: int | None = None
    stage: StageKey
    value: Value
    probability: Probability | None = None
    close_date: date


class DealUpdate(BaseModel):
    """Every field is optional; one that is sent can't be emptied unless it says so."""

    name: Annotated[str | None, BeforeValidator(required_text)] = None
    organization_id: int | None = None  # may be cleared when editing
    main_contact_id: int | None = None
    stage: StageKey | None = None
    value: Value | None = None
    probability: Probability | None = None
    close_date: date | None = None


class DealMove(BaseModel):
    stage: StageKey
    after_id: int | None = None
    before_id: int | None = None
