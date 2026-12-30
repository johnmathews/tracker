"""What the account files share: a refusal and its code, the signed-in user, and the hash a secret
is kept as (docs/api.md §4)."""

import hashlib
import sqlite3
from dataclasses import dataclass
from typing import Literal

DAY = 86_400
HOUR = 3600
#: Every refusal an auth step can raise. `http_errors.AUTH_STATUS` gives each its HTTP status.
AuthCode = Literal[
    "auth",
    "busy",
    "closed",
    "confirmed",
    "demo-full",
    "demo-off",
    "disabled",
    "email",
    "exists",
    "gone",
    "guest",
    "invalid",
    "locked",
    "no-connection",
    "no-email",
    "no-request",
    "no-token",
    "no-user",
    "not-guest",
    "password",
    "token-name",
    "too-many",
    "too-many-connections",
    "too-many-tokens",
    "too-soon",
]


class AuthError(Exception):
    """A refused auth step. The API answers it as `{"error": code}` (`http_errors`)."""

    def __init__(self, code: AuthCode, retry_after: int | None = None) -> None:
        super().__init__(code)
        self.code: AuthCode = code
        self.retry_after = retry_after


@dataclass(frozen=True)
class SessionUser:
    id: int
    username: str
    #: True when this request moved the expiry forward, so the cookie should be sent again.
    refreshed: bool
    #: The account's admin flag, read with the session on every request (shared library §3).
    admin: bool
    #: Whether the account may use Ask (`tracker-admin ask`), read the same way (docs/api.md §3.2).
    ask: bool = False
    #: When a guest account ends, in Unix seconds; None for a member (docs/api.md §4).
    guest_until: int | None = None


@dataclass(frozen=True)
class Verified:
    """An account whose password was just checked or set, and the hash it had then. Hashing runs
    outside any transaction, so what is made from it (a session, an OAuth connection) first asks
    `check_current` under the write lock."""

    user_id: int
    password_hash: str


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def id_of(conn: sqlite3.Connection, username: str) -> int:
    row = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
    if row is None:
        raise AuthError("no-user")
    return int(row["id"])
