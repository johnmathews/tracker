"""What the MCP tools share: who is calling, the database for one call, reading and writing as them,
and what each tool says it does to the data (docs/api.md §3.1)."""

import sqlite3
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import date
from typing import TypedDict

from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations

from . import api_tokens, edits, insights, store
from .config import Config
from .db import connect

#: What each token scope may do. A write token may also read.
SCOPES: dict[api_tokens.TokenScope, list[str]] = {"read": ["read"], "write": ["read", "write"]}
READ_ONLY = ToolAnnotations(read_only_hint=True, destructive_hint=False, open_world_hint=False)
#: Adds an item: a second call adds a second one.
ADDING = ToolAnnotations(
    read_only_hint=False, destructive_hint=False, idempotent_hint=False, open_world_hint=False
)
#: Sets a value: a second call with the same arguments changes nothing more.
SETTING = ToolAnnotations(
    read_only_hint=False, destructive_hint=False, idempotent_hint=True, open_world_hint=False
)
#: Adds a programme, or replaces one, whose old document is then gone.
REPLACING = ToolAnnotations(
    read_only_hint=False, destructive_hint=True, idempotent_hint=False, open_world_hint=False
)
#: Removes an item. A second call is refused, since the item is gone.
REMOVING = ToolAnnotations(
    read_only_hint=False, destructive_hint=True, idempotent_hint=False, open_world_hint=False
)
NEEDS_WRITE = (
    "scope: this connection is read-only. "
    "To change plans and marks, create a write token in Settings › Connections, "  # noqa: RUF001
    "or reconnect and allow changes."
)
#: A week or date so near the calendar's end that a week around it can't be counted.
OUT_OF_RANGE = "date: a week or date is out of range; use one between 2000 and 2999"


class TrackerAccess(AccessToken):
    """A verified token, personal or OAuth, carrying the account it acts as."""

    user: api_tokens.TokenUser
    #: The connection's name, as Settings › Connections lists it: a personal token's own name,  # noqa: RUF003
    #: or the app an OAuth connection was given to ("Claude"). The source of what it changes.
    source: str


@contextmanager
def connection(config: Config) -> Iterator[sqlite3.Connection]:
    """A database connection for one tool call, closed after it."""
    conn = connect(config.db_path)
    try:
        yield conn
    finally:
        conn.close()


def caller() -> api_tokens.TokenUser:
    """The account the current request's token acts as.

    The SDK verifies the token on every HTTP request, and in stateless mode each request is one
    call, so this is never older than the call. PermissionError outside an authenticated request,
    which the SDK's 401 means a tool never sees."""
    return _access().user


def source() -> str:
    """The current request's connection by name: what a programme change or mark records."""
    return _access().source


def _access() -> TrackerAccess:
    access = get_access_token()
    if not isinstance(access, TrackerAccess):
        raise PermissionError("no API token for this request")
    return access


class Dates(TypedDict):
    """The account's current week and date, as a read's result gives them."""

    this_week: str
    today: str


def write_as_caller[T](config: Config, write: Callable[[sqlite3.Connection, int], T]) -> T:
    """Run an edits operation for the caller, if their token may write. A read token, and an
    `EditError`, become a ToolError whose text says what to do: `field: message`. So does a week
    near the year 9999, as in `read_as_caller`."""
    user = caller()
    if "write" not in SCOPES[user.scope]:
        raise ToolError(NEEDS_WRITE)
    try:
        with connection(config) as conn:
            return write(conn, user.user_id)
    except edits.EditError as e:
        raise ToolError(str(e)) from e
    except OverflowError as e:
        raise ToolError(OUT_OF_RANGE) from e


def read_as_caller[T](
    config: Config, read: Callable[[sqlite3.Connection, int, date], T], today: date | None = None
) -> T:
    """Run an insights reader for the caller, with their `today`. A tool that puts the date in its
    result reads it once and gives it here, so the two agree when a call runs past midnight.

    An `InsightsError` becomes a ToolError, which the SDK reports as `isError: true` with this
    text: `field: message`, and so does a week near the year 1 or 9999 (`OverflowError`). Any
    other exception is a crash, whose text the SDK keeps on the server."""
    user = caller()
    try:
        with connection(config) as conn:
            return read(conn, user.user_id, today or config.today())
    except insights.InsightsError as e:
        raise ToolError(str(e)) from e
    except OverflowError as e:
        raise ToolError(OUT_OF_RANGE) from e


def now(config: Config) -> store.When:
    """Now and the server's time zone: a programme's today, its lock and its sealing follow them
    (programmes spec §2), and so does the order."""
    return store.When(config.clock(), config.timezone)


def dates_of(today: date) -> Dates:
    """The date a read was for and its week, as its result gives them."""
    return {"this_week": insights.monday_of(today).isoformat(), "today": today.isoformat()}


def how_many(n: int, noun: str) -> str:
    return f"{n} {noun}" if n == 1 else f"{n} {noun}s"
