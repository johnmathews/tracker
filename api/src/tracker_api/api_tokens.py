"""Personal API tokens (docs/api.md §4)."""

import re
import secrets
import sqlite3
from dataclasses import dataclass
from typing import Literal

from .config import Config
from .db import transaction
from .identity import DAY, AuthError, id_of, token_hash

TokenScope = Literal["read", "write"]
TOKEN_PREFIX = "trk_"  # noqa: S105 (a marker that says what the string is, not a secret)
#: How many characters after `trk_` the database keeps, to name a token without revealing it.
PREFIX_CHARS = 8
MAX_TOKEN_NAME = 64
#: Live personal tokens one user may hold through the API. The admin CLI mints without a limit.
MAX_TOKENS = 20
# `trk_` and `secrets.token_urlsafe(32)`: 43 characters of the URL-safe alphabet.
_TOKEN_RE = re.compile(r"trk_[A-Za-z0-9_-]{43}")


@dataclass(frozen=True)
class TokenUser:
    """Who a personal API token acts as, and what it may do."""

    user_id: int
    username: str
    scope: TokenScope


@dataclass(frozen=True)
class TokenInfo:
    """A token as `tracker-admin token list` shows it: never its hash."""

    name: str
    #: The 8 characters after `trk_`.
    prefix: str
    scope: TokenScope
    created_at: int
    last_used_at: int | None


def create_token(
    conn: sqlite3.Connection,
    config: Config,
    username: str,
    name: str,
    scope: TokenScope,
    limit: int | None = None,
    session: str | None = None,
) -> str:
    """A new personal API token for the user, returned this once: only its hash is kept.

    AuthError `token-name` for a name that is not 1 to 64 printable characters once trimmed,
    `no-user`, `disabled` or `guest`, since a disabled account's or a guest's tokens would not
    work. With a `limit`, `too-many-tokens` when the user already holds that many; the count and
    the insert share one write transaction, so two requests cannot both take the last place.
    With the `session` that asks for it, `auth` when that session has ended meanwhile."""
    name = name.strip()
    if not 1 <= len(name) <= MAX_TOKEN_NAME or not name.isprintable():
        raise AuthError("token-name")
    with transaction(conn):
        user = conn.execute(
            "SELECT id, disabled, guest_until FROM users WHERE username = ?", (username,)
        ).fetchone()
        if user is None:
            raise AuthError("no-user")
        if user["disabled"]:
            raise AuthError("disabled")
        if user["guest_until"] is not None:
            raise AuthError("guest")
        if session is not None:
            live = conn.execute(
                "SELECT 1 FROM sessions WHERE token_hash = ? AND user_id = ?",
                (token_hash(session), user["id"]),
            ).fetchone()
            if live is None:
                raise AuthError("auth")
        if limit is not None:
            held = conn.execute(
                "SELECT COUNT(*) FROM api_tokens WHERE user_id = ?", (user["id"],)
            ).fetchone()[0]
            if held >= limit:
                raise AuthError("too-many-tokens")
        # Drawn again on the rare prefix the account already has, so a prefix names one token.
        while True:
            token = TOKEN_PREFIX + secrets.token_urlsafe(32)
            prefix = token[len(TOKEN_PREFIX) :][:PREFIX_CHARS]
            taken = conn.execute(
                "SELECT 1 FROM api_tokens WHERE user_id = ? AND prefix = ?", (user["id"], prefix)
            ).fetchone()
            if taken is None:
                break
        conn.execute(
            "INSERT INTO api_tokens (token_hash, user_id, name, prefix, scope, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (token_hash(token), user["id"], name, prefix, scope, config.clock()),
        )
    return token


def token_user(conn: sqlite3.Connection, config: Config, token: str) -> TokenUser | None:
    """The user a personal API token acts as, or None for an unknown, malformed or disabled one,
    or one on a guest's account: guests get no tokens (docs/api.md §4), and the CLI, which can
    mint one for any account, cannot make one work.

    It never raises on what a client sends. `last_used_at` moves on the first use, then at most
    once a day, as a session's refresh does."""
    if not isinstance(token, str) or not _TOKEN_RE.fullmatch(token):
        return None
    now = config.clock()
    th = token_hash(token)
    row = conn.execute(
        "SELECT t.user_id, t.scope, t.last_used_at, u.username, u.disabled"
        " FROM api_tokens t JOIN users u ON u.id = t.user_id"
        " WHERE t.token_hash = ? AND u.guest_until IS NULL",
        (th,),
    ).fetchone()
    if row is None or row["disabled"]:
        return None
    if row["last_used_at"] is None or now - row["last_used_at"] > DAY:
        conn.execute("UPDATE api_tokens SET last_used_at = ? WHERE token_hash = ?", (now, th))
    return TokenUser(int(row["user_id"]), row["username"], row["scope"])


_LISTING = "SELECT name, prefix, scope, created_at, last_used_at FROM api_tokens"


def _token_info(row: sqlite3.Row) -> TokenInfo:
    return TokenInfo(
        row["name"], row["prefix"], row["scope"], row["created_at"], row["last_used_at"]
    )


def token_info(conn: sqlite3.Connection, token: str) -> TokenInfo:
    """A token just made, as the lists show it; AuthError `no-token` if it is gone already."""
    row = conn.execute(f"{_LISTING} WHERE token_hash = ?", (token_hash(token),)).fetchone()
    if row is None:
        raise AuthError("no-token")
    return _token_info(row)


def list_tokens(conn: sqlite3.Connection, username: str) -> list[TokenInfo]:
    """The user's tokens, oldest first."""
    rows = conn.execute(
        f"{_LISTING} WHERE user_id = ? ORDER BY created_at, rowid",
        (id_of(conn, username),),
    ).fetchall()
    return [_token_info(r) for r in rows]


def revoke_token(conn: sqlite3.Connection, username: str, prefix: str) -> TokenInfo:
    """Revoke the user's token with this prefix, given bare or after `trk_`, and return it.

    A prefix is unique per user, so it names one token at most; AuthError `no-token` if none."""
    uid = id_of(conn, username)
    if len(prefix) == len(TOKEN_PREFIX) + PREFIX_CHARS:
        prefix = prefix.removeprefix(TOKEN_PREFIX)
    with transaction(conn):
        row = conn.execute(
            f"{_LISTING} WHERE user_id = ? AND prefix = ?",
            (uid, prefix),
        ).fetchone()
        if row is None:
            raise AuthError("no-token")
        conn.execute("DELETE FROM api_tokens WHERE user_id = ? AND prefix = ?", (uid, prefix))
    return _token_info(row)


def revoke_tokens(conn: sqlite3.Connection, username: str) -> int:
    """Revoke every token of the user; returns how many there were."""
    cur = conn.execute("DELETE FROM api_tokens WHERE user_id = ?", (id_of(conn, username),))
    return cur.rowcount
