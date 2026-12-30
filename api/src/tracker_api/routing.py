"""What `app.py` lends each file of routes: its dependencies and the clock.

Each file names them `Conn`, `User`, `Body` and so on. A dependency with the scope "function" is
given back once the route returns, so an answer Ask streams holds no turn."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from . import identity, store
from .config import Config
from .http_errors import ApiError


@dataclass(frozen=True)
class Routing:
    config: Config
    #: Now and the server's time zone.
    now: Callable[[], store.When]
    #: A database connection for the request.
    conn: Callable[..., Any]
    #: The signed-in user, or 401 `auth`.
    user: Callable[..., identity.SessionUser]
    #: The JSON object body of a write anybody may send.
    open_body: Callable[..., Any]
    #: The JSON object body of a signed-in write. The session is checked before any of it is read.
    body: Callable[..., Any]
    #: An import file's text.
    import_text: Callable[..., Any]
    #: The turns of an answer that can take much memory (`queues`). `create_app` says what each
    #: holds.
    sum_turn: Callable[..., Any]
    read_turn: Callable[..., Any]
    brief_turn: Callable[..., Any]
    set_session_cookie: Callable[..., None]


def need_member(user: identity.SessionUser) -> None:
    """Guests get no tokens, import or email (§4). Checked before anything else the route
    checks, so a guest learns nothing else from it."""
    if user.guest_until is not None:
        raise ApiError(403, "guest")
