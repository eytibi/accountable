"""Field rules shared by more than one area's schemas."""

import re

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DOMAIN_RE = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(/\S*)?$", re.IGNORECASE)


def clean_text(value: str | None) -> str | None:
    """Trim; an empty string means no value."""
    if value is None:
        return None
    value = value.strip()
    return value or None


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
