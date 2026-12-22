"""Errors the services raise, turned into HTTP responses in main.py."""


class NotFound(Exception):
    def __init__(self, what: str):
        super().__init__(f"{what} not found")


class FieldErrors(Exception):
    """A 422 with errors by field, the same shape as request validation."""

    def __init__(self, errors: dict[str, str]):
        super().__init__("Validation failed")
        self.errors = errors


class Conflict(Exception):
    """A 409: the request is valid but the record can't be changed that way."""
