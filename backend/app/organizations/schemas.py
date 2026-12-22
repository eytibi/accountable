from typing import Annotated

from pydantic import AfterValidator, BaseModel, BeforeValidator

from app.core.validation import clean_text, clean_website, required_text
from app.deals.stages import INDUSTRIES

OptionalText = Annotated[str | None, AfterValidator(clean_text)]


def _industry(value: str | None) -> str | None:
    value = clean_text(value)
    if value is not None and value not in INDUSTRIES:
        raise ValueError("Choose an industry from the list")
    return value


class OrganizationFields(BaseModel):
    website: Annotated[str | None, AfterValidator(clean_website)] = None
    industry: Annotated[str | None, BeforeValidator(_industry)] = None
    notes: OptionalText = None


class OrganizationCreate(OrganizationFields):
    name: Annotated[str, BeforeValidator(required_text)]


class OrganizationUpdate(OrganizationFields):
    # Only validated when sent, and then it can't be empty.
    name: Annotated[str | None, BeforeValidator(required_text)] = None
