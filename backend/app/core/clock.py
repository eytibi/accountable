"""The one place the app reads the clock, so tests can fix the date.

"Today" is the date on the computer Accountable runs on (spec concern 9).
Times are naive local times, to the second.
"""

from datetime import date, datetime

_fixed: datetime | None = None


def now() -> datetime:
    if _fixed is not None:
        return _fixed
    return datetime.now().replace(microsecond=0)


def today() -> date:
    return now().date()


def set_now(value: datetime | None) -> None:
    """Fix the clock at `value`, or let it run again with None. For tests."""
    global _fixed
    _fixed = value
