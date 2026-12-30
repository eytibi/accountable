"""Field rules shared by more than one area's schemas."""

import re
from datetime import datetime
from typing import Annotated

from fastapi import Path
from pydantic import AfterValidator

# SQLite stores integers in 64 bits; a larger one can't even be looked up.
MAX_ID = 2**63 - 1

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DOMAIN_RE = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(/\S*)?$", re.IGNORECASE)


def clean_text(value: object) -> str | None:
    """Trim; an empty string means no value."""
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip() or None
    # These checks run before Pydantic's own type check, and only a ValueError becomes a 422.
    raise ValueError("Enter text")


def required_text(value: str | None) -> str:
    value = clean_text(value)
    if value is None:
        raise ValueError("Required")
    return value


def clean_email(value: str | None) -> str | None:
    value = clean_text(value)
    if value is not None and not EMAIL_RE.match(value):
        raise ValueError("Enter a valid email address")
    return value


def clean_website(value: str | None) -> str | None:
    """A URL, with https:// added if it's missing."""
    value = clean_text(value)
    if value is None:
        return None
    if not re.match(r"^https?://", value, re.IGNORECASE):
        value = "https://" + value
    host = re.sub(r"^https?://", "", value, flags=re.IGNORECASE)
    if not DOMAIN_RE.match(host):
        raise ValueError("Enter a website such as example.com")
    return value


def _record_id(value: int) -> int:
    """Out of SQLite's range, so no record has it. In range, the service checks it exists."""
    if not -MAX_ID <= value <= MAX_ID:
        raise ValueError("That record doesn't exist")
    return value


# An id in a request body: another record to link to.
RecordId = Annotated[int, AfterValidator(_record_id)]
# An id in the path: the record the request is about.
PathId = Annotated[int, Path(ge=1, le=MAX_ID)]


def local_datetime(value: datetime) -> datetime:
    """Naive local time to the second; a time with an offset is converted first."""
    if value.tzinfo is not None:
        try:
            value = value.astimezone().replace(tzinfo=None)
        except OverflowError:
            raise ValueError("Enter a date and time") from None
    return value.replace(microsecond=0)
