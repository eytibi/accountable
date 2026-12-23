from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator

from app.core.validation import RecordId, clean_email, clean_text, required_text

Status = Literal["lead", "qualified", "customer"]
OptionalText = Annotated[str | None, AfterValidator(clean_text)]
Email = Annotated[str | None, AfterValidator(clean_email)]


class ContactCreate(BaseModel):
    first_name: Annotated[str, BeforeValidator(required_text)]
    last_name: Annotated[str, BeforeValidator(required_text)]
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: RecordId | None = None
    status: Status = "lead"


class ContactUpdate(BaseModel):
    first_name: Annotated[str | None, BeforeValidator(required_text)] = None
    last_name: Annotated[str | None, BeforeValidator(required_text)] = None
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: RecordId | None = None
    status: Status | None = None
