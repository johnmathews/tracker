"""The API's one shape for a refusal, and which error becomes which answer (docs/api.md §3)."""

import logging
from collections.abc import Iterable

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import (
    identity,
    programme_library,
    store,
)
from .day_values import PlanDaysInvalid
from .programme import ProgrammeError, ProgrammeInvalid
from .queues import Busy, busy_response
from .shapes import Invalid, Problem

log = logging.getLogger("tracker_api")

# The HTTP status for each refusal code an auth step can raise, every one of `identity.AuthCode`.
AUTH_STATUS: dict[identity.AuthCode, int] = {
    "invalid": 401,
    "locked": 423,
    "busy": 503,
    "password": 400,
    "gone": 410,
    "exists": 409,
    "email": 400,
    "closed": 403,
    "demo-off": 403,
    "demo-full": 403,
    "not-guest": 403,
    # The session ended meanwhile: a guest's while it was being kept, or any while making a token.
    "auth": 401,
    "too-many": 429,
    "too-soon": 429,
    "confirmed": 409,
    "no-email": 409,
    "token-name": 400,
    "no-token": 404,
    "disabled": 403,
    "no-request": 404,
    "no-connection": 404,
    "no-user": 404,
    "guest": 403,
    "too-many-tokens": 409,
    "too-many-connections": 409,
}
# Refusals the app tells apart by their status alone: both are `too-many` in the answer.
AUTH_ANSWER: dict[identity.AuthCode, str] = {
    "too-many-tokens": "too-many",
    "too-many-connections": "too-many",
}


class ApiError(Exception):
    """An error response, `{"error": code, **extra}`. Raising it drops headers set on the injected
    Response, so any header the error needs travels here."""

    def __init__(
        self, status: int, code: str, headers: dict[str, str] | None = None, **extra: object
    ) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.headers = headers or {}
        self.extra = extra


def error_response(
    status: int, code: str, headers: dict[str, str] | None = None, **extra: object
) -> JSONResponse:
    return JSONResponse(
        {"error": code, **extra},
        status_code=status,
        headers={**(headers or {}), "Cache-Control": "no-store"},
    )


def problems_json(errors: Iterable[ProgrammeError | Problem]) -> list[dict[str, str]]:
    """A programme's problems, or a plan's day values', as REST sends them: `[{path, message}]`,
    in document order."""
    return [{"path": e.path, "message": e.message} for e in errors]


def register(app: FastAPI) -> None:
    """Add the handlers that turn an error into its answer."""

    @app.exception_handler(ApiError)
    async def on_api_error(_: Request, e: ApiError) -> JSONResponse:
        return error_response(e.status, e.code, e.headers, **e.extra)

    @app.exception_handler(Busy)
    async def on_busy(_: Request, __: Busy) -> Response:
        return busy_response()

    @app.exception_handler(identity.AuthError)
    async def on_auth_error(_: Request, e: identity.AuthError) -> JSONResponse:
        status, code = AUTH_STATUS[e.code], AUTH_ANSWER.get(e.code, e.code)
        if e.retry_after is None:
            return error_response(status, code)
        wait = e.retry_after
        return error_response(status, code, {"Retry-After": str(wait)}, retryAfter=wait)

    @app.exception_handler(store.QuotaExceeded)
    async def on_quota(_: Request, __: store.QuotaExceeded) -> JSONResponse:
        return error_response(413, "quota")

    @app.exception_handler(store.DetailsTooLarge)
    async def on_details_too_large(_: Request, __: store.DetailsTooLarge) -> JSONResponse:
        return error_response(413, "too-large")

    @app.exception_handler(ProgrammeInvalid)
    async def on_programme_invalid(_: Request, e: ProgrammeInvalid) -> JSONResponse:
        return error_response(400, "invalid", errors=problems_json(e.errors))

    @app.exception_handler(PlanDaysInvalid)
    async def on_plan_days_invalid(_: Request, e: PlanDaysInvalid) -> JSONResponse:
        """A plan write's `days` it can't take: 400, as for every bad body, with every problem
        and its JSON path."""
        return error_response(400, "invalid", errors=problems_json(e.problems))

    @app.exception_handler(programme_library.ProgrammeTooLarge)
    async def on_programme_too_large(
        _: Request, __: programme_library.ProgrammeTooLarge
    ) -> JSONResponse:
        return error_response(413, "too-large")

    @app.exception_handler(programme_library.TooManyProgrammes)
    async def on_too_many_programmes(
        _: Request, __: programme_library.TooManyProgrammes
    ) -> JSONResponse:
        return error_response(409, "too-many")

    @app.exception_handler(store.ProgrammeTracker)
    async def on_programme_tracker(_: Request, __: store.ProgrammeTracker) -> JSONResponse:
        """A generic plan write to a programme tracker, whose plans only its run writes."""
        return error_response(409, "programme-tracker")

    @app.exception_handler(store.LockedDay)
    async def on_locked_day(_: Request, e: store.LockedDay) -> JSONResponse:
        """A mark on a programme tracker's day before yesterday: `date` names it."""
        return error_response(409, "locked-day", date=e.day.isoformat())

    @app.exception_handler(store.RunUnreadable)
    async def on_run_unreadable(_: Request, e: store.RunUnreadable) -> JSONResponse:
        """A stored run that fails to load or replay: the server's fault, logged with its cause,
        and kept apart from the 400s a request's own problems get."""
        log.error("run %s can't be read", e.tracker_id, exc_info=e)
        return error_response(500, "run-unreadable")

    @app.exception_handler(store.RunEnded)
    async def on_run_ended(_: Request, __: store.RunEnded) -> JSONResponse:
        return error_response(409, "ended")

    @app.exception_handler(store.CantReopen)
    async def on_cant_reopen(_: Request, e: store.CantReopen) -> JSONResponse:
        """A re-open of a run End programme didn't stop part way: `finished` False for one not
        ended, True for one that ran to its end, was ended before it started or was restarted
        (`restarted`, K167)."""
        return error_response(409, "cant-reopen", finished=e.finished, restarted=e.restarted)

    @app.exception_handler(store.TooManyTrackers)
    async def on_too_many_trackers(_: Request, __: store.TooManyTrackers) -> JSONResponse:
        return error_response(409, "too-many")

    @app.exception_handler(RequestValidationError)
    async def on_invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return error_response(400, "invalid")

    @app.exception_handler(Invalid)
    async def on_bad_request(_: Request, __: Invalid) -> JSONResponse:
        return error_response(400, "invalid")

    @app.exception_handler(StarletteHTTPException)
    async def on_http(_: Request, e: StarletteHTTPException) -> JSONResponse:
        return error_response(
            e.status_code, {404: "not-found", 405: "method"}.get(e.status_code, "error")
        )
