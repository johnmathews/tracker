"""The HTTP layer: routes, the write checks, and error mapping (docs/api.md §3)."""

import asyncio
import gc
import json
import logging
import re
import sqlite3
from collections import Counter
from collections.abc import AsyncIterator, Awaitable, Callable, Iterable, Iterator
from contextlib import AbstractAsyncContextManager, AsyncExitStack, asynccontextmanager, suppress
from functools import partial
from typing import Annotated, Any
from weakref import WeakValueDictionary

from anthropic import AsyncAnthropic
from fastapi import BackgroundTasks, Depends, FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.routing import Route
from starlette.types import ASGIApp, Receive, Scope, Send
from starlette.types import Message as AsgiMessage

from . import (
    api_tokens,
    ask,
    ask_history,
    auth,
    clients,
    data,
    guests,
    identity,
    links,
    logins,
    oauth,
    oauth_api,
    outbox,
    programme_library,
    run_changes,
    run_store,
    seed,
    sessions,
    store,
    tracker_store,
    transfer,
    week_store,
    work,
)
from .backup import BackupThread, migrate_with_copy
from .config import Config
from .day_values import PlanDaysInvalid
from .db import connect, transaction
from .edits import new_id
from .export_format import ExportError, normalise_title, parse_export
from .item_sections import item_sections_valid
from .mail import Mailer, Message, ResendMailer, send_quietly
from .mcp_server import MCP_PATH, build_mcp
from .mcp_tools import TrackerAccess
from .programme import SCHEMA_PATH, ProgrammeError, ProgrammeInvalid
from .shapes import Invalid, Problem, Tracker, monday_key, week_key
from .validate import (
    check_day,
    check_details_body,
    check_details_id,
    check_item_id,
    check_kind,
    check_plan_body,
    check_rest_body,
    check_tracker_id,
    check_tracker_name,
    check_tracker_patch,
    tick_mark,
    tick_sets,
    week_monday,
)
from .values import parse_json

#: The package's logger; `create_app_from_env` gives it a handler.
log = logging.getLogger("tracker_api")
#: The most a write's body may hold (K463). The largest thing one carries is a programme document,
#: 128 KiB as stored; an agent may send it as a string with every letter escaped, about 3.5 times
#: that. A parsed body takes up to 25 times its size in memory, and the container has 256 MB.
MAX_BODY = 512 << 10
#: The most a sign-in write's body may hold: those routes take one from anybody.
MAX_OPEN_BODY = 8 << 10
OPEN_PATHS = ("/api/auth/", "/api/invites/", "/api/oauth/requests/")
#: An import file may hold a whole account (the 5 MiB quota) with room for JSON's overhead.
MAX_IMPORT_BODY = 6 << 20
#: The most memory an import file may take once parsed, as `parsed_size` counts it. Fifty
#: activities marked and counted every week for twenty years come to 37 MB.
MAX_IMPORT_PARSED = 42_000_000
#: A body over this is parsed and handled one at a time, so the memory they take doesn't add up.
LARGE_BODY = 32 << 10


#: The parts of a JSON text that take memory of their own: a string (with the colon after it when
#: it is a key), a list, an object, and a number of more than one character. A string is read whole,
#: so nothing inside it counts, and one with no end runs to the end of the text.
_PART = re.compile(r'("(?:[^"\\]|\\.)*+"?)(\s*+:)?|(\[)|(\{)|[-\d][-+.\deE]++', re.DOTALL)


def parsed_size(text: str, most: int) -> int:
    """About how many bytes a JSON text takes once parsed, counted before it is. It stops soon after
    `most`. A key is held once however often it is written, as Python does."""
    size = 8 * text.count(",")
    keys: set[str] = set()
    for part in _PART.finditer(text):
        if size > most:
            break
        string, key, a_list, an_object = part.groups()
        if string is None:
            size += 110 if a_list else 230 if an_object else 32
            continue
        if key:
            size += 60
            if string in keys:
                continue
            keys.add(string)
        # One character outside Latin makes every character of its string wider.
        wide = not string.isascii() or "\\u" in string
        size += 60 + len(string) * (4 if wide else 1)
    return size


class AgentCalls:
    """Takes the turns an agent's call needs, as a route does: `turn` for a large body, its
    account's `place`, then `one_sum`. The SDK calls it once the token is checked and the whole
    body has been read, so nobody holds a turn while sending one. An answer is one JSON message,
    made before any of it is sent, so `turn` and `one_sum` go back then."""

    def __init__(
        self,
        app: ASGIApp,
        turn: Callable[[int], AbstractAsyncContextManager[None]],
        place: Callable[[int], AbstractAsyncContextManager[None]],
        one_sum: asyncio.Semaphore,
    ) -> None:
        self.app = app
        self.turn = turn
        self.place = place
        self.one_sum = one_sum

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        first: AsgiMessage | None = await receive()

        async def replay() -> AsgiMessage:
            nonlocal first
            if first is None:
                return await receive()
            message, first = first, None
            return message

        async def answer(message: AsgiMessage) -> None:
            await turns.aclose()
            await send(message)

        assert first is not None
        body, access = first.get("body", b""), scope["user"].access_token
        assert isinstance(access, TrackerAccess)
        try:
            async with AsyncExitStack() as kept, AsyncExitStack() as turns:
                await turns.enter_async_context(self.turn(len(body)))
                await kept.enter_async_context(self.place(access.user.user_id))
                await turns.enter_async_context(self.one_sum)
                await self.app(scope, replay, answer)
        except Busy:
            await agent_busy(body)(scope, receive, send)


def body_limit(path: str) -> int:
    if path == "/api/import":
        return MAX_IMPORT_BODY
    return MAX_OPEN_BODY if path.startswith(OPEN_PATHS) else MAX_BODY


WRITES = frozenset({"POST", "PUT", "PATCH", "DELETE"})
# Query parameters a client might put a token in. nginx and uvicorn log query strings.
TOKEN_PARAMS = frozenset({"token", "access_token"})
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


#: The most large answers one account waits for at once, the one being made included.
#: A week with several programmes reads each run at once, and an agent marks a day's items at once.
MAX_PLACES = 12
#: The most all accounts wait for together. The server takes 40 requests at once (api/Dockerfile),
#: so the rest is for requests that take little. Page loads are counted apart: programmes that
#: wait never keep a page from loading.
MAX_SUMS = 20
MAX_READS = 15


class Busy(Exception):
    """The account waits for MAX_PLACES large answers already, or everybody for MAX_SUMS or
    MAX_READS. The 503 has no error code, which the app reads as offline."""


def busy_response() -> Response:
    return Response("busy", 503, {"Retry-After": "5"}, media_type="text/plain")


AGENT_BUSY = "the server is busy, so nothing was done. Send this call again in a few seconds."


def agent_busy(body: bytes) -> Response:
    """Busy for an agent's call. An MCP client shows a JSON-RPC error's words and hides a 503's,
    so a call with an id gets the error. A large body isn't parsed here: no turn is held."""
    try:
        sent = json.loads(body) if len(body) <= LARGE_BODY else None
    except ValueError:
        sent = None
    call_id = sent.get("id") if isinstance(sent, dict) else None
    if not isinstance(call_id, str | int):
        return busy_response()
    error = {"code": -32000, "message": AGENT_BUSY}
    return JSONResponse({"jsonrpc": "2.0", "id": call_id, "error": error})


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


def create_app(
    config: Config,
    run_backups: bool = True,
    mailer: Mailer | None = None,
    ask_client: AsyncAnthropic | None = None,
    fetch: oauth.Fetch = oauth.fetch_document,
) -> FastAPI:
    """The API. Mail goes through `mailer`, by default Resend's when the config turns mail on;
    Ask goes through `ask_client`, by default one made with the config's Anthropic key. OAuth
    clients' metadata documents are fetched with `fetch`."""
    if not config.mail_enabled:
        mailer = None
    elif mailer is None:
        mailer = ResendMailer(config.resend_api_key or "", config.mail_from)
    owns_ask_client = config.ask_enabled and ask_client is None
    if not config.ask_enabled:
        ask_client = None
    elif ask_client is None:
        # The key is passed explicitly, so the SDK reads no credentials from the environment.
        ask_client = AsyncAnthropic(api_key=config.anthropic_api_key)

    one_large = asyncio.Semaphore(1)
    imports = asyncio.Semaphore(1)
    one_sum = asyncio.Semaphore(1)
    one_read = asyncio.Semaphore(1)
    own_places: WeakValueDictionary[int, asyncio.Semaphore] = WeakValueDictionary()
    #: How many of its MAX_PLACES each account has taken.
    places: Counter[int] = Counter()
    #: How many page loads (True) and other large answers (False) everybody has waiting.
    waiting: Counter[bool] = Counter()

    @asynccontextmanager
    async def turn(size: int) -> AsyncIterator[None]:
        """Held while a body is parsed and its write runs. One over LARGE_BODY waits for the one
        before. A refused request's exception keeps its parsed body until a garbage collection, so
        what the last one left goes first."""
        if size <= LARGE_BODY:
            yield
            return
        async with one_large:
            gc.collect()
            yield

    @asynccontextmanager
    async def place(user_id: int, *, reads: bool = False) -> AsyncIterator[None]:
        """An account's place in the queue for an answer that can take much memory: a programme's
        weeks, a Work chart, an import, an account's whole data. Held until the answer is sent, so
        an account has one such answer in memory at a time. Raises Busy past MAX_PLACES, or past
        everybody's MAX_SUMS, or MAX_READS for a page load (`reads`).

        The order is always `turn`, `place`, then `one_sum` or `one_read`, so no two requests wait
        for each other."""
        most = MAX_READS if reads else MAX_SUMS
        if places[user_id] >= MAX_PLACES or waiting[reads] >= most:
            raise Busy
        places[user_id] += 1
        waiting[reads] += 1
        try:
            async with own_places.setdefault(user_id, asyncio.Semaphore(1)):
                yield
        finally:
            waiting[reads] -= 1
            places[user_id] -= 1
            if not places[user_id]:
                del places[user_id]

    mcp = build_mcp(config, MAX_BODY)
    limiter = mcp.server.session_manager.asgi_app
    limiter.app = AgentCalls(limiter.app, turn, place, one_sum)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        conn = connect(config.db_path)
        migrate_with_copy(conn, config)
        conn.close()
        backups = BackupThread(config) if run_backups else None
        if backups:
            backups.start()
        # The MCP app is routed, not mounted, so its own lifespan never runs: start it here.
        async with mcp.server.session_manager.run():
            yield
        if backups:
            backups.stop()
        if owns_ask_client and ask_client is not None:
            await ask_client.close()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.mailer = mailer
    app.state.ask_client = ask_client

    def too_large(request: Request) -> bool:
        length = request.headers.get("content-length", "0")
        return not length.isdigit() or int(length) > body_limit(request.url.path)

    def rest_refusal(request: Request) -> Response | None:
        """Origin plus SameSite=Lax is REST's CSRF defence, so every write must carry both."""
        if request.method not in WRITES:
            return None
        if request.headers.get("origin") != config.public_origin:
            return error_response(403, "origin")
        content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
        if content_type != "application/json":
            return error_response(415, "content-type")
        if too_large(request):
            return error_response(413, "too-large")
        return None

    def mcp_refusal(request: Request) -> Response | None:
        """An agent sends no Origin and no cookie, only a bearer token, which no browser attaches
        on its own, so a missing Origin passes. A wrong one is refused, the MCP spec's rule
        against DNS rebinding. The SDK checks Content-Type and Host (docs/api.md §3.1)."""
        if TOKEN_PARAMS & {name.lower() for name in request.query_params}:
            return error_response(400, "token-in-url")
        origin = request.headers.get("origin")
        if origin is not None and origin != config.public_origin:
            return error_response(403, "origin")
        if request.method in WRITES and too_large(request):
            return error_response(413, "too-large")
        return None

    @app.middleware("http")
    async def guard(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        path = request.scope["path"]
        if path == MCP_PATH:
            refusal = mcp_refusal(request)
        elif path in oauth_api.FORM_PATHS:
            refusal = oauth_api.form_refusal(request, config.public_origin)
        else:
            refusal = rest_refusal(request)
        if refusal is not None:
            return refusal
        # Set before call_next, so the endpoint (run on a worker thread with a copy of this
        # context) sees it: lockout and the hasher queue count by it (clients.CLIENT).
        peer = request.client.host if request.client else None
        clients.CLIENT.set(
            clients.client_of(
                peer, request.headers, config.client_ip_header, config.trusted_proxies
            )
        )
        clients.SESSION.set(request.cookies.get(config.cookie_name))
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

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

    def now() -> store.When:
        """Now and the server's time zone: today, the lock and sealing follow them."""
        return store.When(config.clock(), config.timezone)

    def get_conn() -> Iterator[sqlite3.Connection]:
        conn = connect(config.db_path)
        try:
            yield conn
        finally:
            conn.close()

    Conn = Annotated[sqlite3.Connection, Depends(get_conn)]

    def set_session_cookie(response: Response, token: str, guest_until: int | None = None) -> None:
        """The session cookie, kept `session_days`, or for a guest only until it ends (§4)."""
        max_age = config.session_days * identity.DAY
        if guest_until is not None:
            max_age = max(0, min(max_age, guest_until - config.clock()))
        response.set_cookie(
            config.cookie_name,
            token,
            max_age=max_age,
            path="/",
            secure=config.cookie_secure,
            httponly=True,
            samesite="lax",
        )

    def current_user(request: Request, response: Response, conn: Conn) -> identity.SessionUser:
        token = request.cookies.get(config.cookie_name)
        user = sessions.session_user(conn, config, token) if token else None
        if user is None:
            raise ApiError(401, "auth")
        # A tab still showing one user sends their name; if the cookie now belongs to someone
        # else (they signed out and another person signed in), refuse rather than mix accounts.
        expected = request.headers.get("x-expected-user")
        if expected is not None and expected.casefold() != user.username.casefold():
            raise ApiError(401, "auth")
        if user.refreshed:
            set_session_cookie(response, token or "", user.guest_until)
        return user

    User = Annotated[identity.SessionUser, Depends(current_user)]

    async def body_text(request: Request) -> str:
        # Counted as it arrives: a chunked body has no Content-Length for the guard to check, and
        # reading it whole first would let one request exhaust the container's memory.
        raw = bytearray()
        limit = body_limit(request.url.path)
        async for chunk in request.stream():
            raw += chunk
            if len(raw) > limit:
                raise ApiError(413, "too-large")
        try:
            # utf-8-sig drops a byte-order mark, as the browser's File.text() does.
            return raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise ApiError(400, "json") from None

    def json_object(text: str) -> dict[str, Any]:
        parsed = parse_json(text)
        if not isinstance(parsed, dict):
            raise ApiError(400, "json")
        return parsed

    async def open_json(request: Request) -> dict[str, Any]:
        return json_object(await body_text(request))

    async def signed_in_json(request: Request, _: User) -> AsyncIterator[dict[str, Any]]:
        text = await body_text(request)
        async with turn(len(text)):
            yield json_object(text)

    async def import_text(request: Request, user: User) -> AsyncIterator[str]:
        need_member(user)
        # One file at a time from here: unread, the next one takes no memory while it waits. nginx
        # reads a whole body before it passes it on, so a slow sender doesn't hold this.
        async with imports:
            text = await body_text(request)
            if await run_in_threadpool(parsed_size, text, MAX_IMPORT_PARSED) > MAX_IMPORT_PARSED:
                raise ApiError(413, "too-large")
            async with turn(len(text)):
                yield text

    async def own_place(user: User) -> AsyncIterator[None]:
        async with place(user.id):
            yield

    async def sum_turn(_: Annotated[None, Depends(own_place)]) -> AsyncIterator[None]:
        async with one_sum:
            yield

    # For a route whose answer can take much memory: `place` until it is sent, and `one_sum`, held
    # by one request of all, until it is made. It comes after the route's body, so nobody holds
    # either while sending one. nginx reads an answer whole, so a slow reader holds neither.
    SumTurn = Annotated[None, Depends(sum_turn, scope="function")]

    async def read_place(user: User) -> AsyncIterator[None]:
        async with place(user.id, reads=True):
            yield

    async def read_turn(_: Annotated[None, Depends(read_place)]) -> AsyncIterator[None]:
        async with one_read:
            yield

    # `SumTurn` for the read every open page makes: a line of its own, so that nobody's page waits
    # for somebody else's programme.
    ReadTurn = Annotated[None, Depends(read_turn, scope="function")]

    async def brief_turn(user: User) -> AsyncIterator[None]:
        async with place(user.id), one_sum:
            yield

    # Both given back before the answer is sent: Ask's streams for as long as Claude writes.
    BriefTurn = Annotated[None, Depends(brief_turn, scope="function")]

    # A write's body. `Body` needs a session, checked before any of the body is read. `OpenBody`
    # is for the writes anybody may send. "function" gives the turn back once the route returns,
    # so an answer Ask streams doesn't hold it.
    Body = Annotated[dict[str, Any], Depends(signed_in_json, scope="function")]
    OpenBody = Annotated[dict[str, Any], Depends(open_json)]

    def strings(body: dict[str, Any], *names: str) -> list[str]:
        values = [body.get(n) for n in names]
        if not all(isinstance(v, str) for v in values):
            raise ApiError(400, "invalid")
        return values  # type: ignore[return-value]

    def account(conn: sqlite3.Connection, uid: int) -> dict[str, Any]:
        """Who is signed in: the username; `admin: true` for an admin only (shared library §3);
        with mail on, whether its email is confirmed (no flag for an old username that is no
        email);
        and for a guest, `guest: {until}`, when it ends (§4)."""
        row = conn.execute(
            "SELECT username, admin, guest_until FROM users WHERE id = ?", (uid,)
        ).fetchone()
        state = links.confirmed(conn, uid) if mailer is not None else None
        return (
            {"username": row["username"]}
            | ({"admin": True} if row["admin"] else {})
            | ({} if state is None else {"confirmed": state})
            | ({} if row["guest_until"] is None else {"guest": {"until": row["guest_until"]}})
        )

    def deliver(background: BackgroundTasks, message: Message) -> None:
        # After the response: Resend's latency never shows, so timing can't tell who has an account.
        assert mailer is not None
        background.add_task(send_quietly, mailer, message)

    def first_confirmation(conn: sqlite3.Connection, uid: int, background: BackgroundTasks) -> None:
        """Send a confirm link to an unconfirmed account that has never been sent one: a new
        sign-up, a redeemed invite, or an account from before mail was on. Over a limit, none;
        the banner's "Send it again" can ask later."""
        if mailer is None or links.confirmed(conn, uid) is not False:
            return
        if conn.execute("SELECT 1 FROM confirmations WHERE user_id = ?", (uid,)).fetchone():
            return
        with suppress(identity.AuthError):
            deliver(background, outbox.confirmation(conn, config, uid))

    def need_member(user: identity.SessionUser) -> None:
        """Guests get no tokens, import or email (§4). Checked before anything else the route
        checks, so a guest learns nothing else from it."""
        if user.guest_until is not None:
            raise ApiError(403, "guest")

    def need_mail() -> Mailer:
        if mailer is None:
            raise ApiError(503, "mail-off")
        return mailer

    @app.get("/api/healthz")
    def healthz(conn: Conn) -> dict[str, bool]:
        conn.execute("SELECT 1").fetchone()
        return {"ok": True}

    @app.post("/api/auth/login")
    def login(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        username, password = strings(body, "username", "password")
        who = logins.login(conn, config, username, password)
        session = sessions.start_session(conn, config, who)
        set_session_cookie(response, session)
        first_confirmation(conn, who.user_id, background)
        return account(conn, who.user_id)

    @app.post("/api/auth/signup")
    def signup(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        email, password = strings(body, "email", "password")
        uid = auth.signup(conn, config, email, password)
        set_session_cookie(response, sessions.create_session(conn, config, uid))
        first_confirmation(conn, uid, background)
        return account(conn, uid)

    @app.post("/api/auth/guest", status_code=201)
    def guest(_: OpenBody, response: Response, conn: Conn) -> dict[str, Any]:
        """A guest account filled with the demo data, and its session (§4). The account, its seed
        and its session commit together, so a failure part way leaves no guest behind."""
        with transaction(conn):
            uid = guests.create_guest(conn, config)
            seed.seed_guest(conn, config, uid)
            token = sessions.create_session(conn, config, uid)
        body = account(conn, uid)
        set_session_cookie(response, token, body["guest"]["until"])
        return body

    @app.post("/api/auth/keep")
    def keep(
        body: Body,
        user: User,
        request: Request,
        response: Response,
        background: BackgroundTasks,
        conn: Conn,
    ) -> dict[str, Any]:
        """A guest becomes a member under `{email, password}`, keeping its id, its data and this
        session, now for `session_days` (§4). With mail on, the address gets its confirm link,
        as after sign-up."""
        if user.guest_until is None:
            raise ApiError(403, "not-guest")
        email, password = strings(body, "email", "password")
        guests.keep_guest(conn, config, user.id, email, password)
        set_session_cookie(response, request.cookies.get(config.cookie_name) or "")
        first_confirmation(conn, user.id, background)
        return account(conn, user.id)

    @app.post("/api/auth/logout", status_code=204)
    def logout(_: OpenBody, request: Request, response: Response, conn: Conn) -> None:
        """Ends this session. A guest's sign-out deletes the guest, since nobody could reach it
        again (§4)."""
        token = request.cookies.get(config.cookie_name)
        user = sessions.session_user(conn, config, token) if token else None
        deleted = False
        if user is not None and user.guest_until is not None:
            try:
                auth.delete_account(conn, config, user.id)
                deleted = True
            except identity.AuthError:
                pass  # kept by another tab meanwhile: a member now, so only this session ends
        if token and not deleted:
            sessions.end_session(conn, token)
        response.delete_cookie(
            config.cookie_name, path="/", secure=config.cookie_secure, httponly=True, samesite="lax"
        )

    @app.get("/api/auth/me")
    def me(user: User, conn: Conn) -> dict[str, Any]:
        return account(conn, user.id)

    def token_json(info: api_tokens.TokenInfo) -> dict[str, Any]:
        """A token as the Connections list shows it: never its hash or the token itself."""
        return {
            "name": info.name,
            "prefix": info.prefix,
            "scope": info.scope,
            "createdAt": info.created_at,
            "lastUsedAt": info.last_used_at,
        }

    @app.get("/api/tokens")
    def tokens(user: User, conn: Conn) -> dict[str, Any]:
        need_member(user)
        return {"tokens": [token_json(t) for t in api_tokens.list_tokens(conn, user.username)]}

    @app.post("/api/tokens", status_code=201)
    def create_token(body: Body, user: User, request: Request, conn: Conn) -> dict[str, Any]:
        need_member(user)
        name, given = strings(body, "name", "scope")
        scope: api_tokens.TokenScope
        if given == "read":
            scope = "read"
        elif given == "write":
            scope = "write"
        else:
            raise ApiError(400, "invalid")
        token = api_tokens.create_token(
            conn,
            config,
            user.username,
            name,
            scope,
            limit=api_tokens.MAX_TOKENS,
            session=request.cookies.get(config.cookie_name),
        )
        # The one response that carries the token; only its hash is stored.
        return {"token": token, "info": token_json(api_tokens.token_info(conn, token))}

    @app.delete("/api/tokens/{prefix}", status_code=204)
    def delete_token(prefix: str, user: User, conn: Conn) -> None:
        need_member(user)
        api_tokens.revoke_token(conn, user.username, prefix)

    @app.get("/api/auth/options")
    def options(request: Request, conn: Conn) -> dict[str, bool]:
        """`ask` is true only when Ask is on and the request's session may use it (§3.2), so
        the app shows Ask to those accounts alone; signed out, it is false. `demo` is whether
        this API makes guest accounts (§4): false at `MAX_GUESTS` 0."""
        token = request.cookies.get(config.cookie_name)
        may_ask = token is not None and sessions.session_may_ask(conn, config, token)
        return {
            "mail": mailer is not None,
            "ask": ask_client is not None and may_ask,
            "demo": config.max_guests > 0,
        }

    @app.post("/api/auth/forgot", status_code=202)
    def forgot(body: OpenBody, background: BackgroundTasks, conn: Conn) -> dict[str, str]:
        need_mail()
        (email,) = strings(body, "email")
        message = outbox.reset(conn, config, email)
        if message is not None:
            deliver(background, message)
        return {}

    @app.post("/api/auth/confirm")
    def confirm(body: OpenBody, request: Request, conn: Conn) -> dict[str, Any]:
        """Anyone may use a link, signed in or out, but not from a live guest's session (§4)."""
        session = request.cookies.get(config.cookie_name)
        if session and guests.session_guest(conn, config, session):
            raise ApiError(403, "guest")
        (token,) = strings(body, "token")
        uid = links.confirm(conn, config, token)
        return account(conn, uid)

    @app.post("/api/auth/confirm/resend", status_code=202)
    def resend(_: Body, user: User, background: BackgroundTasks, conn: Conn) -> dict[str, str]:
        need_member(user)
        need_mail()
        deliver(background, outbox.confirmation(conn, config, user.id))
        return {}

    @app.post("/api/invites/lookup")
    def lookup(body: OpenBody, conn: Conn) -> dict[str, str]:
        (token,) = strings(body, "token")
        info = links.link_info(conn, config, token)
        if info is None:
            raise ApiError(410, "gone")
        return {"kind": info[0], "username": info[1]}

    @app.post("/api/invites/redeem")
    def redeem(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        token, password = strings(body, "token", "password")
        who = links.redeem(conn, config, token, password)
        session = sessions.start_session(conn, config, who)
        set_session_cookie(response, session)
        first_confirmation(conn, who.user_id, background)
        return account(conn, who.user_id)

    @app.get("/api/state")
    def get_state(user: User, conn: Conn, _: ReadTurn) -> dict[str, Any]:
        return data.state(conn, user.id, now())

    @app.get("/api/trackers")
    def trackers(user: User, conn: Conn) -> dict[str, list[Tracker]]:
        return {"trackers": tracker_store.load_trackers(conn, user.id)}

    @app.post("/api/trackers", status_code=201)
    def create_tracker(body: Body, user: User, response: Response, conn: Conn) -> Tracker:
        """A new tracker, last in the week, empty, from the week of `week` (today's without it).
        A client that made the id itself (`newId`) sends it, so an outbox sending the create
        again gets the same tracker back, with 200."""
        name, kind = check_tracker_name(body.get("name")), check_kind(body.get("kind"))
        week = week_monday(body.get("week"), config.today())
        given = body.get("id")
        if given is None:
            taken = {t["id"] for t in tracker_store.load_trackers(conn, user.id)}
            tracker_id = new_id(taken)
        else:
            tracker_id = check_tracker_id(given)
        try:
            tracker, added = tracker_store.create_tracker(
                conn, user.id, tracker_id, name, kind, week
            )
        except store.TrackerExists:
            raise ApiError(409, "exists") from None
        except store.TooManyTrackers:
            raise ApiError(409, "too-many") from None
        if not added:
            response.status_code = 200
        return tracker

    @app.patch("/api/trackers/{tracker_id}")
    def patch_tracker(tracker_id: str, body: Body, user: User, conn: Conn) -> Tracker:
        stored = tracker_store.load_tracker(conn, user.id, tracker_id)
        if stored is None:
            raise ApiError(404, "not-found")
        changes, rev = check_tracker_patch(body, stored["kind"])
        result = tracker_store.patch_tracker(conn, user.id, tracker_id, changes, rev)
        if result is None:
            raise ApiError(404, "not-found")
        if isinstance(result, tracker_store.TrackerConflict):
            raise ApiError(409, "conflict", tracker=result.tracker, rev=result.tracker["rev"])
        return result.tracker

    @app.post("/api/trackers/{tracker_id}/end")
    def end_tracker(tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn) -> Tracker:
        """Delete tracker (K122): it ends from the week of `week`, the one on screen (today's
        without it), and keeps its history. A programme tracker's run ends from that Monday or
        today, whichever is later (End programme, `POST /api/runs/{tracker}/end`)."""
        week = week_monday(body.get("week"), config.today())
        tracker = data.end_tracker(conn, user.id, tracker_id, week, now())
        if tracker is None:
            raise ApiError(404, "not-found")
        return tracker

    @app.get("/api/trackers/{tracker_id}/work")
    def tracker_work(
        tracker_id: str,
        user: User,
        conn: Conn,
        _: SumTurn,
        weeks: Annotated[int, Query(ge=1, le=work.MAX_WEEKS)] = work.DEFAULT_WEEKS,
    ) -> Response:
        """A plain tracker's work, `{total, activities}`, over its last `weeks` weeks up to this
        one (work-charts spec §7, K289). `weeks` outside 1 to 156 is 400 `invalid`; a programme
        tracker is 409 `programme-tracker`, its work being its run's."""
        found = run_store.tracker_work(conn, user.id, tracker_id, weeks, now())
        if found is None:
            raise ApiError(404, "not-found")
        # Text once made: a large account's takes far more to make (K465).
        text = json.dumps(found, ensure_ascii=False, separators=(",", ":"))
        return Response(text, media_type="application/json")

    @app.put("/api/plans/{section}/{week}")
    def put_plan(section: str, week: str, body: Body, user: User, conn: Conn) -> dict[str, int]:
        """A week's plan, `{items, rev, days?}`: `days`, the week's day values, left out keeps the
        saved ones (docs/api.md §3, Day values). A 409 carries the server's `days` too."""
        items, rev, days = check_plan_body(body)
        result = week_store.put_plan(
            conn,
            user.id,
            section,
            week_key(week),
            items,
            rev,
            quota=config.user_quota_bytes,
            raw_days=days,
        )
        if isinstance(result, week_store.PlanConflict):
            raise ApiError(409, "conflict", items=result.items, rev=result.rev, days=result.days)
        return {"rev": result.rev}

    def save_details(
        section: str,
        item_id: str,
        week: str,
        body: dict[str, Any],
        user_id: int,
        conn: sqlite3.Connection,
    ) -> dict[str, Any]:
        """Write one week's row. With `pin`, the server also writes the edit's pins from its own
        rows (`week_store.put_details`), and the reply lists them under `pins`, `{}` for none;
        without it, the reply is `{rev}` alone, as before (JOH-9). The pins go by `current`, the
        week the edit was made in as the device showed it, or the server's week when it is absent
        (K195)."""
        details, rev, pin, current = check_details_body(body)
        item_id = check_details_id(item_id)
        result = week_store.put_details(
            conn,
            user_id,
            section,
            item_id,
            details,
            rev,
            quota=config.user_quota_bytes,
            week=week,
            pin=pin,
            current_week=current or config.this_week(),
        )
        if isinstance(result, week_store.DetailsConflict):
            raise ApiError(409, "conflict", details=result.details, rev=result.rev)
        if not pin:
            return {"rev": result.rev}
        pins = {w: {"details": p.details, "rev": p.rev} for w, p in result.pins.items()}
        return {"rev": result.rev, "pins": pins}

    @app.put("/api/details/{section}/{item_id}/{week}")
    def put_week_details(
        section: str, item_id: str, week: str, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """An item's details for one week, a Monday (D1); `rev` is that week's own row's."""
        return save_details(section, item_id, monday_key(week), body, user.id, conn)

    @app.put("/api/details/{section}/{item_id}")
    def put_details(
        section: str, item_id: str, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """The current week's row, for a tab on older code (D8)."""
        return save_details(section, item_id, config.this_week(), body, user.id, conn)

    @app.put("/api/ticks/{section}/{week}/{item_id}/{day}")
    def put_tick(
        section: str,
        week: str,
        item_id: str,
        day: int,
        body: Body,
        user: User,
        conn: Conn,
    ) -> dict[str, list[Any]]:
        """`{mark, done, sets?}` → the week's seven marks and seven counted sets (K198)."""
        mark = tick_mark(body)
        tick = week_store.set_tick(
            conn,
            user.id,
            section,
            week_key(week),
            check_item_id(item_id),
            check_day(day),
            mark,
            quota=config.user_quota_bytes,
            when=now(),
            sets=tick_sets(body, mark),
        )
        return {"days": tick.days, "counts": tick.counts}

    @app.put("/api/rest/{section}/{week}/{day}")
    def put_rest(
        section: str, week: str, day: int, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """`{rest}` makes one day of the week a rest day, or clears it (K218), and answers `{}`.
        The week is a Monday (K222), unlike a tick's, and the day 0 (Monday) to 6. A tracker the
        user has no id for is 400 `invalid`, as for ticks, so a 404 here means only an API without
        the route; a programme tracker's locked day is 409 `locked-day`, as for ticks (K220)."""
        rest = check_rest_body(body)
        week, day = monday_key(week), check_day(day)
        week_store.set_rest(
            conn, user.id, section, week, day, rest, quota=config.user_quota_bytes, when=now()
        )
        return {}

    @app.put("/api/settings")
    def put_settings(body: Body, user: User, conn: Conn) -> dict[str, Any]:
        # Left out, the saved arrangement stays (an older tab); sent, its shape must be one the
        # app writes (P29). Within that shape it normalises, as the other settings do.
        if "itemSections" in body and not item_sections_valid(body["itemSections"]):
            raise ApiError(400, "invalid")
        with transaction(conn):
            stored = data.put_settings(conn, user.id, body)
        return data.for_older_tabs(stored) or {}

    @app.get("/api/export")
    def export(user: User, conn: Conn, response: Response, _: SumTurn) -> dict[str, Any]:
        run_store.seal_runs(conn, user.id, now())
        file = transfer.export_file(conn, user.id, config.clock())
        day = file["exportedAt"][:10]
        response.headers["Content-Disposition"] = f'attachment; filename="tracker-{day}.json"'
        return file

    @app.post("/api/import")
    def import_(
        text: Annotated[str, Depends(import_text, scope="function")],
        user: User,
        conn: Conn,
        _: SumTurn,
    ) -> dict[str, Any]:
        try:
            # A file from before details had weeks puts a tracker's documents at this week when
            # the tracker has no plans or log (D3).
            parsed = parse_export(text, week=config.this_week())
        except ExportError as e:
            raise ApiError(400, e.code) from None
        result = transfer.import_data(
            conn, user.id, parsed, quota=config.user_quota_bytes, when=now()
        )
        return dict(result)

    # --- the programme library (docs/specs/2026-11-17-programmes.md §3.4, §11.2) ----------------

    schema = SCHEMA_PATH.read_bytes()

    @app.get("/api/programme.schema.json")
    def programme_schema() -> Response:
        """The format's JSON Schema, the committed file. Public: an agent reads the format
        before it has a token."""
        return Response(schema, media_type="application/schema+json")

    @app.get("/api/programmes")
    def programmes(user: User, conn: Conn) -> dict[str, Any]:
        """The library, the programme changed last first, without the documents. For an admin,
        each summary carries `shared`: the shared programme it was published as, `{id,
        updatedAt}`, or null. Nobody else's summaries carry the field."""
        summaries = programme_library.list_programmes(conn, user.id)
        if not user.admin:
            return {"programmes": summaries}
        refs = programme_library.shared_refs(conn, user.id)
        return {"programmes": [{**s, "shared": refs.get(s["id"])} for s in summaries]}

    @app.post("/api/programmes", status_code=201)
    def add_programme(body: Body, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        """`{doc}` → the stored programme with a new id, at rev 1. A document with problems gets
        400 `invalid` with every one in `errors` and is not stored; one over the size cap 413
        `too-large`; past the library's cap 409 `too-many`; past the account's quota 413
        `quota`."""
        return programme_library.add_programme(
            conn,
            user.id,
            body.get("doc"),
            config.clock(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )

    @app.post("/api/programmes/validate")
    def validate_programme(body: Body, user: User) -> dict[str, list[dict[str, str]]]:
        """`{doc}` → `{errors}`, every problem an add would refuse it for ([] for none). Stores
        nothing."""
        return {"errors": problems_json(programme_library.programme_problems(body.get("doc")))}

    @app.post("/api/programmes/draft")
    def draft_programme(body: Body, user: User, _: SumTurn) -> dict[str, Any]:
        """`{doc}` → `{errors, plan}`: validate's errors, and the weeks a start today would write
        at the document's own values, as the shared preview's `plan`. A cell over a week limit
        carries `limits`; any other problem makes `plan` null. Stores nothing (builder spec S1,
        S2)."""
        errors, plan = run_changes.draft_programme(body.get("doc"), when=now())
        return {"errors": problems_json(errors), "plan": plan}

    @app.get("/api/programmes/{programme_id}")
    def programme(programme_id: str, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        found = programme_library.load_programme(conn, user.id, programme_id)
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.put("/api/programmes/{programme_id}")
    def replace_programme(
        programme_id: str, body: Body, user: User, conn: Conn
    ) -> programme_library.ProgrammeRecord:
        """`{doc, rev}` → the programme at its next rev. The document's problems come before
        the revision: a stale `rev` gets 409 `{"error": "conflict", "programme": p, "rev": n}`
        with the server's copy, unless that copy already holds the document sent."""
        rev = body.get("rev")
        if type(rev) is not int or rev < 0:
            raise ApiError(400, "invalid")
        result = programme_library.replace_programme(
            conn,
            user.id,
            programme_id,
            body.get("doc"),
            rev,
            config.clock(),
            quota=config.user_quota_bytes,
        )
        if result is None:
            raise ApiError(404, "not-found")
        if isinstance(result, programme_library.ProgrammeConflict):
            raise ApiError(409, "conflict", programme=result.programme, rev=result.programme["rev"])
        return result.programme

    @app.delete("/api/programmes/{programme_id}", status_code=204)
    def delete_programme(programme_id: str, user: User, conn: Conn) -> None:
        """Runs started from it keep their own copy."""
        if not programme_library.delete_programme(conn, user.id, programme_id):
            raise ApiError(404, "not-found")

    # --- programme runs (docs/specs/2026-11-17-programmes.md §4 to §8, §11.2) --------------------

    def preview_flag(body: dict[str, Any]) -> bool:
        flag = body.get("preview", True)
        if not isinstance(flag, bool):
            raise ProgrammeInvalid([ProgrammeError("preview", "give true or false.")])
        return flag

    @app.post("/api/programmes/{programme_id}/preview")
    def preview_programme(
        programme_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{params?, start?}` → what starting it would write, writing nothing: `{start, end,
        weeks, params, endsShort, grid}`. Problems as a start's."""
        found = run_changes.preview_programme(
            conn,
            user.id,
            programme_id,
            start=body.get("start"),
            params=body.get("params"),
            when=now(),
        )
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/programmes/{programme_id}/start", status_code=201)
    def start_programme(
        programme_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{params?, start?, name?}` → 201 `{tracker, run}`: a new tracker of the programme's
        kind, its run and every week written. The start is today or later (today without it),
        the name the programme's without one. Problems get 400 `invalid` with every one in
        `errors`; past the tracker cap 409 `too-many`; past the quota 413 `quota`."""
        started = run_changes.start_programme(
            conn,
            user.id,
            programme_id,
            start=body.get("start"),
            params=body.get("params"),
            name=body.get("name"),
            when=now(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )
        if started is None:
            raise ApiError(404, "not-found")
        return {"tracker": started.tracker, "run": started.run}

    @app.get("/api/runs/{tracker_id}")
    def read_run(tracker_id: str, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """The run: its state, clocks, log, what ends short, and the grid. 404 for a tracker
        that isn't a programme tracker of the account."""
        found = run_store.read_run(conn, user.id, tracker_id, now())
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/runs/{tracker_id}/changes")
    def change_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{change, from, reason?, preview?, rev?}` (§7.3). A preview (the default) writes
        nothing and returns `{preview: true, rev, change, cells, blocking, endsShort, undoes,
        deletes, grid}`. `preview: false` with the preview's `rev` applies it and returns
        `{preview: false, change, run}`. A stale `rev` gets 409 `{"error": "conflict", rev,
        preview}` with the change previewed again; a run ended by End programme 409 `ended`;
        problems 400 `invalid` with `errors`, the change's own at `change.…`."""
        confirm = not preview_flag(body)
        try:
            result = run_changes.change_run(
                conn,
                user.id,
                tracker_id,
                body.get("change"),
                body.get("from"),
                reason=body.get("reason"),
                confirm=confirm,
                rev=body.get("rev"),
                when=now(),
                quota=config.user_quota_bytes,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if result is None:
            raise ApiError(404, "not-found")
        return result

    @app.post("/api/runs/{tracker_id}/end")
    def end_run(tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """End programme: `{from?, reason?}` → `{tracker, run}`. From today (the default) or a
        later day; the run's history stays. A second end gets 409 `ended`."""
        ended = run_changes.end_run(
            conn, user.id, tracker_id, body.get("from"), reason=body.get("reason"), when=now()
        )
        if ended is None:
            raise ApiError(404, "not-found")
        return {"tracker": ended.tracker, "run": ended.run}

    @app.post("/api/runs/{tracker_id}/restart")
    def restart_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{start?, name?, preview?, rev?}` (K164, K167). A preview (the default) writes nothing
        and returns `{preview: true, rev, restart}`. `preview: false` with the preview's `rev`
        starts the run again from week 1 as a new tracker, ends the old run from the new start
        when it is still going then, and returns `{preview: false, tracker, run, old}`: the new
        tracker and run, and the old tracker. A stale `rev` gets 409 `{"error": "conflict", rev,
        preview}`; problems 400 `invalid`; past the tracker cap 409 `too-many`; past the quota
        413 `quota`."""
        confirm = not preview_flag(body)
        start, name, when = body.get("start"), body.get("name"), now()
        try:
            if not confirm:
                preview = run_changes.preview_restart(
                    conn, user.id, tracker_id, start=start, name=name, when=when
                )
                if preview is None:
                    raise ApiError(404, "not-found")
                return preview
            out = run_changes.restart_run(
                conn,
                user.id,
                tracker_id,
                start=start,
                name=name,
                rev=body.get("rev"),
                when=when,
                quota=config.user_quota_bytes,
                make_id=new_id,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return {"preview": False, "tracker": out.new.tracker, "run": out.new.run, "old": out.old}

    @app.post("/api/runs/{tracker_id}/reopen")
    def reopen_run(
        tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn
    ) -> dict[str, Any]:
        """`{from?, reason?, preview?, rev?}` (K165, K167). A preview (the default) writes nothing
        and returns `{preview: true, rev, reopen}`. `preview: false` with the preview's `rev`
        carries the run on from the day and returns `{preview: false, tracker, run}`. A run End
        programme didn't stop part way gets 409 `{"error": "cant-reopen", finished, restarted}`;
        a stale `rev` 409 `{"error": "conflict", rev, preview}`; problems 400 `invalid`; past the
        quota 413 `quota`."""
        confirm = not preview_flag(body)
        on, reason, when = body.get("from"), body.get("reason"), now()
        try:
            if not confirm:
                preview = run_changes.preview_reopen(
                    conn, user.id, tracker_id, on, reason=reason, when=when
                )
                if preview is None:
                    raise ApiError(404, "not-found")
                return preview
            out = run_changes.reopen_run(
                conn,
                user.id,
                tracker_id,
                on,
                reason=reason,
                rev=body.get("rev"),
                when=when,
                quota=config.user_quota_bytes,
            )
        except store.StaleRun as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return {"preview": False, "tracker": out.tracker, "run": out.run}

    # --- the shared library (docs/specs/2026-11-19-shared-library.md §5) -----------------------

    def need_admin(user: identity.SessionUser) -> None:
        """S1: the account's flag, read with the session on this request. Checked before the id,
        so a non-admin learns nothing about which ids exist."""
        if not user.admin:
            raise ApiError(403, "not-admin")

    @app.get("/api/shared-programmes")
    def shared_programmes(
        user: User, conn: Conn
    ) -> dict[str, list[programme_library.SharedSummary]]:
        """`{programmes}`, the newest publish first, without the documents. No owner (S2)."""
        return {"programmes": programme_library.list_shared(conn)}

    @app.get("/api/shared-programmes/{shared_id}")
    def shared_programme(
        shared_id: str, user: User, conn: Conn
    ) -> dict[str, programme_library.SharedRecord]:
        found = programme_library.load_shared(conn, shared_id)
        if found is None:
            raise ApiError(404, "not-found")
        return {"programme": found}

    @app.get("/api/shared-programmes/{shared_id}/preview")
    def shared_preview(shared_id: str, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """`{programme, plan}`: the shared programme with its document, and its plan as a
        start's preview at its own values from today (K173). Writes nothing; no owner (S2)."""
        found = run_changes.preview_shared(conn, shared_id, when=now())
        if found is None:
            raise ApiError(404, "not-found")
        return found

    @app.post("/api/shared-programmes/{shared_id}/copy", status_code=201)
    def copy_shared(shared_id: str, user: User, conn: Conn) -> programme_library.ProgrammeRecord:
        """201 with the new library programme, as `POST /api/programmes` answers: past the
        library's cap 409 `too-many`, past the account's quota 413 `quota`."""
        copied = programme_library.copy_shared(
            conn,
            user.id,
            shared_id,
            config.clock(),
            quota=config.user_quota_bytes,
            make_id=new_id,
        )
        if copied is None:
            raise ApiError(404, "not-found")
        return copied

    @app.post("/api/programmes/{programme_id}/publish")
    def publish_programme(programme_id: str, body: Body, user: User, conn: Conn) -> dict[str, Any]:
        """Admin only. `{preview?, rev?}`. A preview (the default) writes nothing and returns
        `{preview: true, rev, publish: {programme, replaces}}`. `preview: false` with the
        preview's `rev` publishes the snapshot and returns `{preview: false, shared: {id,
        updatedAt}}`. A stale `rev` gets 409 `{"error": "conflict", rev, preview}`."""
        need_admin(user)
        confirm = not preview_flag(body)
        try:
            out = programme_library.publish_programme(
                conn,
                user.id,
                programme_id,
                confirm=confirm,
                rev=body.get("rev"),
                now=config.clock(),
                make_id=new_id,
            )
        except programme_library.StalePublish as e:
            raise ApiError(409, "conflict", rev=e.preview["rev"], preview=e.preview) from None
        if out is None:
            raise ApiError(404, "not-found")
        return out

    @app.delete("/api/shared-programmes/{shared_id}", status_code=204)
    def unpublish(shared_id: str, user: User, conn: Conn) -> None:
        """Admin only. Copies already made stay."""
        need_admin(user)
        if not programme_library.unpublish(conn, shared_id):
            raise ApiError(404, "not-found")

    def need_ask(user: identity.SessionUser) -> AsyncAnthropic:
        """Ask's client, for a member's account `tracker-admin ask` let in (§3.2). Off for
        everyone is 503; off for this account alone, or for a guest, is 403."""
        if ask_client is None:
            raise ApiError(503, "ask-off")
        # A guest never asks, whatever its flag says (§4).
        if not user.ask or user.guest_until is not None:
            raise ApiError(403, "ask-not-allowed")
        return ask_client

    @app.get("/api/ask")
    def ask_left(user: User, conn: Conn) -> dict[str, int]:
        need_ask(user)
        return {"remaining": ask.remaining(conn, config, user.id), "limit": config.ask_per_day}

    @app.post("/api/ask")
    def ask_question(body: Body, user: User, conn: Conn, _: BriefTurn) -> ask.EventStream:
        """Refusals come before the stream as JSON; after it starts, as an `error` event."""
        client = need_ask(user)
        try:
            question = ask.parse(body, config.today())
        except ask.AskInvalid:
            raise ApiError(400, "invalid") from None
        # A missing or another account's conversation is refused before the claim: it costs
        # no question.
        cid = question.conversation
        if cid is not None and not ask_history.has_conversation(conn, user.id, cid):
            raise ApiError(404, "not-found")
        start = None
        if cid is None:
            cid = ask.new_conversation_id()
            start = (cid, normalise_title(question.text))
        try:
            left = ask.claim(conn, config, user.id, start)
        except ask.AskLimit as e:
            wait = e.retry_after
            raise ApiError(429, "too-many", {"Retry-After": str(wait)}, retryAfter=wait) from None
        asked_at = config.clock()
        turns = [(t["question"], t["answer"]) for t in ask_history.load_turns(conn, user.id, cid)]
        settings = data.load_settings(conn, user.id)
        goals = "" if settings is None else settings["goals"]
        limits = "" if settings is None else settings["limits"]
        save = ask.saver(config, user.id, cid, question.text, asked_at)
        events = ask.converse(
            client,
            config.ask_model,
            ask.messages(
                question,
                turns,
                goals,
                limits,
                ask.shown_trackers(conn, user.id, question.today),
                ask.programme_runs(conn, user.id, question.today, now()),
            ),
            ask.tools_for(config.db_path, user.id, question.today),
            save,
            {"remaining": left, "conversation": cid},
            user_id=user.id,
        )
        # A client gone before the first frame never runs `converse`, so the response's close
        # saves the question too; after any earlier save it does nothing.
        return ask.EventStream(ask.frames(events), on_close=partial(save, "", "cancelled"))

    @app.get("/api/ask/conversations")
    def conversations(user: User, conn: Conn) -> dict[str, Any]:
        """Ask's history, newest first. It works with Ask off, so it stays the person's to read
        and to delete."""
        return {"conversations": ask_history.list_conversations(conn, user.id)}

    @app.get("/api/ask/conversations/{conversation_id}")
    def conversation(conversation_id: str, user: User, conn: Conn) -> dict[str, Any]:
        found = ask_history.load_conversation(conn, user.id, conversation_id)
        if found is None:
            raise ApiError(404, "not-found")
        return dict(found)

    @app.delete("/api/ask/conversations/{conversation_id}", status_code=204)
    def delete_conversation(conversation_id: str, user: User, conn: Conn) -> None:
        if not ask_history.delete_conversation(conn, user.id, conversation_id):
            raise ApiError(404, "not-found")

    @app.delete("/api/ask/conversations", status_code=204)
    def delete_conversations(user: User, conn: Conn) -> None:
        ask_history.delete_conversations(conn, user.id)

    oauth_api.register(
        app,
        config,
        oauth.ClientResolver(config.oauth_client_hosts, config.clock, fetch),
        oauth_api.Routing(conn=get_conn, user=current_user, body=open_json, fail=ApiError),
    )

    # The exact path: a Mount would answer `/api/mcp` with a 307 to `/api/mcp/`, whose Location
    # says http:// behind nginx. The SDK app routes the same path, so it gets the request as it
    # came and reads only the Authorization header, never the session cookie. POST only: in
    # stateless mode the SDK would still hold a GET open as an SSE stream that never carries
    # anything, and the spec lets a server without one answer 405.
    app.router.routes.append(Route(MCP_PATH, mcp.app, methods=["POST"]))

    return app


def create_app_from_env() -> FastAPI:
    """The uvicorn entry point: `uvicorn --factory tracker_api.app:create_app_from_env`."""
    # uvicorn configures only its own loggers, so without a handler the API's info lines (Ask's
    # usage, the daily backup) would be dropped.
    if not log.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(levelname)s:  %(name)s %(message)s"))
        log.addHandler(handler)
        log.setLevel(logging.INFO)
    # The MCP SDK's server calls logging.basicConfig, which gives the root logger a plain
    # handler of its own; passing lines on to it as well would print each one twice.
    log.propagate = False
    return create_app(Config.from_env())
