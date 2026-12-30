"""The MCP endpoint at /api/mcp: the SDK server and its token check (docs/api.md §3.1).

`build_mcp` returns the server and the ASGI app that `app.py` routes the exact path to. Every
request is stateless: one JSON-RPC message in, one JSON response out, with the token checked
again each time. The tools are in `log_tools` and `programme_tools`, and `_add_tools` registers
them in the order an agent sees. A tool finds its account with `caller()`, the connection's name
with `source()`, and opens the database with `connection(config)`, all in `mcp_tools`."""

import json
import logging
import sqlite3
from dataclasses import dataclass
from urllib.parse import urlsplit

import anyio.to_thread
from mcp.server import MCPServer
from mcp.server.auth.provider import TokenVerifier
from mcp.server.auth.settings import AuthSettings
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import (
    api_tokens,
    identity,
    oauth,
)
from .config import Config
from .log_tools import TRACKERS_HELP, add_log_reads, add_log_writes
from .mcp_tools import (
    SCOPES,
    TrackerAccess,
    connection,
)
from .programme_replay import CHANGE_TYPES
from .programme_tools import CHANGES_DO, PROGRAMMES_HELP, add_programme_reads, add_programme_writes

MCP_PATH = "/api/mcp"

log = logging.getLogger(__name__)


class VerifierUnavailable(Exception):
    """The token could not be checked: the database failed, not the token. `Unavailable` turns
    it into a 503, since a 401 would tell Claude the connection is gone."""


class Unavailable:
    """Answers 503 `busy` when the token verifier fails. Added with `add_middleware`, so it sits
    inside the SDK app's error handling and outside its authentication, which calls the
    verifier (family-finances 8910878)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        started = False

        async def watch(message: Message) -> None:
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, receive, watch)
        except VerifierUnavailable:
            if started:  # pragma: no cover (the verifier runs before any response)
                raise
            body = json.dumps({"error": "busy"}).encode()
            await send(
                {
                    "type": "http.response.start",
                    "status": 503,
                    "headers": [
                        (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode()),
                        (b"retry-after", b"5"),
                    ],
                }
            )
            await send({"type": "http.response.body", "body": body})


class Tokens(TokenVerifier):
    """Looks a bearer token up by its prefix (D8), on a worker thread, as REST's sync routes do:
    the lookup may wait for SQLite's write lock.

    - `trk_`, a personal token: `api_tokens.token_user`, for this server's own resource.
    - `tka_`, an OAuth access token: `oauth.access_user`, for the resource its grant was issued
      for, which the SDK then compares with this server's (F5).
    - Anything else is no token: a 401.

    `expires_at` stays None, so the SDK's wall-clock check never runs: both lookups end a token
    on `config.clock` themselves (F9). A lookup that fails raises VerifierUnavailable, a 503."""

    def __init__(self, config: Config, resource: str) -> None:
        self.config = config
        self.resource = resource

    def _lookup(self, token: str) -> tuple[api_tokens.TokenUser, str, str] | None:
        with connection(self.config) as conn:
            if token.startswith(api_tokens.TOKEN_PREFIX):
                user = api_tokens.token_user(conn, self.config, token)
                if user is None:
                    return None
                row = conn.execute(
                    "SELECT name FROM api_tokens WHERE token_hash = ?",
                    (identity.token_hash(token),),
                ).fetchone()
                return user, self.resource, _named(row)
            if token.startswith(oauth.ACCESS_PREFIX):
                access = oauth.access_user(conn, self.config, token)
                if access is None:
                    return None
                user = api_tokens.TokenUser(access.user_id, access.username, access.scope)
                row = conn.execute(
                    "SELECT client_name FROM oauth_grants WHERE id = ?", (access.grant_id,)
                ).fetchone()
                return user, access.resource, _named(row)
            return None

    async def verify_token(self, token: str) -> TrackerAccess | None:
        try:
            found = await anyio.to_thread.run_sync(self._lookup, token)
        except Exception as e:
            log.exception("the MCP token check failed")  # the traceback holds no token
            raise VerifierUnavailable from e
        if found is None:
            return None
        user, resource, name = found
        # The hash stands in for the token, so no repr of this object can leak it.
        return TrackerAccess(
            token=identity.token_hash(token),
            client_id=f"user-{user.user_id}",
            subject=str(user.user_id),
            scopes=SCOPES[user.scope],
            expires_at=None,
            resource=resource,
            user=user,
            source=name,
        )


def _named(row: sqlite3.Row | None) -> str:
    """A connection's name from its row, read just after the token was checked."""
    if row is None:  # pragma: no cover (removed between the two reads: still a connection)
        return "a connection"
    return str(row[0])


@dataclass(frozen=True)
class McpEndpoint:
    server: MCPServer
    #: Serves `MCP_PATH`. Its session manager runs inside the API's lifespan, not this app's.
    app: Starlette


def build_mcp(config: Config, max_body: int) -> McpEndpoint:
    origin = config.public_origin
    resource = origin + MCP_PATH
    server = MCPServer(
        "tracker",
        instructions="A weekly training tracker: the person's own trackers, each a weekly plan "
        "of items and the days marked against them. " + TRACKERS_HELP + " The other tools take a "
        "tracker's id or name. " + PROGRAMMES_HELP,
        token_verifier=Tokens(config, resource),
        # Strings, not AnyHttpUrl(...): that adds a slash to a bare origin, and the issuer must
        # match the authorization server's metadata exactly (F8). The 401's `resource_metadata`
        # is built from `resource_server_url`:
        # {origin}/.well-known/oauth-protected-resource/api/mcp.
        auth=AuthSettings.model_validate(
            {
                "issuer_url": origin,
                "resource_server_url": resource,
                "validate_token_resource": True,
            }
        ),
        # `subscriptions/listen` is a stream the client keeps open for minutes, whatever
        # `json_response` says, and it would hold the account's place in the queue
        # (`queues.AgentCalls`) all that time. The tools never change, so it has nothing to say.
        subscriptions=False,
        # The SDK calls logging.basicConfig at this level. WARNING is Python's own default, so the
        # API logs what it did before, and no per-request INFO line from the SDK.
        log_level="WARNING",
    )
    _add_tools(server, config)
    # nginx forwards `$host`, the public host without a port.
    host = urlsplit(origin).hostname or ""
    app = server.streamable_http_app(
        streamable_http_path=MCP_PATH,
        stateless_http=True,
        json_response=True,
        max_request_body_size=max_body,
        transport_security=TransportSecuritySettings(
            allowed_hosts=[host, "localhost:*", "127.0.0.1:*"],
            allowed_origins=[origin],
        ),
    )
    app.add_middleware(Unavailable)
    return McpEndpoint(server, app)


assert list(CHANGES_DO) == list(CHANGE_TYPES)


def _add_tools(server: MCPServer, config: Config) -> None:
    """Every tool the endpoint offers. A sync tool runs on a worker thread, where `caller()` still
    works, since the SDK copies the request's context to it. A tool that reads or writes data
    opens `connection(config)` for the call."""

    add_log_reads(server, config)
    add_programme_reads(server, config)
    add_log_writes(server, config)
    add_programme_writes(server, config)
