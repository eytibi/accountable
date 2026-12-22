"""The FastAPI app: every area's router under /api, error shapes, and startup."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.activities.router import router as activities_router
from app.contacts.router import router as contacts_router
from app.core import db
from app.core.errors import Conflict, FieldErrors, NotFound
from app.dashboard.router import router as dashboard_router
from app.deals.router import router as deals_router
from app.organizations.router import router as organizations_router

FRIENDLY = {
    "missing": "Required",
    "int_parsing": "Enter a whole number",
    "int_from_float": "Enter a whole number",
    "date_from_datetime_parsing": "Enter a date",
    "date_parsing": "Enter a date",
    "datetime_from_date_parsing": "Enter a date and time",
    "datetime_parsing": "Enter a date and time",
    "literal_error": "Choose one of the options",
    "greater_than_equal": "Must be {ge} or more",
    "less_than_equal": "Must be {le} or less",
}


def prepare_database() -> None:
    """R-RUN-3: create the tables, and load the sample data into an empty database."""
    from app.seed import seed_if_empty

    db.create_all()
    seed_if_empty(db.get_engine())


@asynccontextmanager
async def lifespan(_app: FastAPI):
    prepare_database()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan)


def field_message(error: dict) -> str:
    template = FRIENDLY.get(error["type"])
    if template:
        return template.format(**(error.get("ctx") or {}))
    message = error["msg"]
    return message.removeprefix("Value error, ")


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError):
    errors: dict[str, str] = {}
    for error in exc.errors():
        loc = [str(part) for part in error["loc"] if part != "body"]
        field = loc[0] if loc else "_body"
        errors.setdefault(field, field_message(error))
    return JSONResponse(status_code=422, content={"detail": "Check the highlighted fields", "errors": errors})


@app.exception_handler(FieldErrors)
async def field_errors(_request: Request, exc: FieldErrors):
    return JSONResponse(status_code=422, content={"detail": "Check the highlighted fields", "errors": exc.errors})


@app.exception_handler(NotFound)
async def not_found(_request: Request, exc: NotFound):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(Conflict)
async def conflict(_request: Request, exc: Conflict):
    return JSONResponse(status_code=409, content={"detail": str(exc)})


for router in (organizations_router, contacts_router, deals_router, activities_router, dashboard_router):
    app.include_router(router, prefix="/api")
