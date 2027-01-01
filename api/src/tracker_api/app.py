"""The HTTP layer: the write checks, the session, the turns a request takes, and the files whose
routes it serves (docs/api.md §3)."""

import logging
import sqlite3
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import asynccontextmanager
from typing import Annotated, Any

from anthropic import AsyncAnthropic
from fastapi import Depends, FastAPI, Request, Response
from starlette.concurrency import run_in_threadpool
from starlette.routing import Route

from . import (
    account_api,
    ask_api,
    clients,
    http_errors,
    identity,
    log_api,
    oauth,
    oauth_api,
    order_api,
    programme_api,
    sessions,
    store,
)
from .backup import BackupThread, migrate_with_copy
from .config import Config
from .db import connect
from .http_errors import ApiError, error_response
from .mail import Mailer, ResendMailer
from .mcp_server import MCP_PATH, build_mcp
from .queues import AgentCalls, open_queues
from .request_bodies import MAX_BODY, MAX_IMPORT_PARSED, body_limit, parsed_size
from .routing import Routing, need_member
from .values import parse_json

#: The package's logger; `create_app_from_env` gives it a handler.
log = logging.getLogger("tracker_api")
WRITES = frozenset({"POST", "PUT", "PATCH", "DELETE"})
# Query parameters a client might put a token in. nginx and uvicorn log query strings.
TOKEN_PARAMS = frozenset({"token", "access_token"})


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

    queues = open_queues()
    turn, place, one_sum = queues.turn, queues.place, queues.one_sum
    imports, one_read = queues.imports, queues.one_read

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

    http_errors.register(app)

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

    # For a route whose answer can take much memory: `place` until it is sent, and `one_sum`, held
    # by one request of all, until it is made. It comes after the route's body, so nobody holds
    # either while sending one. nginx reads an answer whole, so a slow reader holds neither.
    async def sum_turn(_: Annotated[None, Depends(own_place)]) -> AsyncIterator[None]:
        async with one_sum:
            yield

    async def read_place(user: User) -> AsyncIterator[None]:
        async with place(user.id, reads=True):
            yield

    # `sum_turn` for the read every open page makes: a line of its own, so that nobody's page waits
    # for somebody else's programme.
    async def read_turn(_: Annotated[None, Depends(read_place)]) -> AsyncIterator[None]:
        async with one_read:
            yield

    # Both given back before the answer is sent: Ask's streams for as long as Claude writes.
    async def brief_turn(user: User) -> AsyncIterator[None]:
        async with place(user.id), one_sum:
            yield

    routing = Routing(
        config=config,
        now=now,
        conn=get_conn,
        user=current_user,
        open_body=open_json,
        body=signed_in_json,
        import_text=import_text,
        sum_turn=sum_turn,
        read_turn=read_turn,
        brief_turn=brief_turn,
        set_session_cookie=set_session_cookie,
    )
    account_api.register(app, routing, mailer, asks=ask_client is not None)
    log_api.register(app, routing)
    programme_api.register(app, routing)
    order_api.register(app, routing)
    ask_api.register(app, routing, ask_client)
    oauth_api.register(
        app,
        config,
        oauth.ClientResolver(config.oauth_client_hosts, config.clock, fetch),
        oauth_api.Routing(conn=get_conn, user=current_user, open_body=open_json, fail=ApiError),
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
