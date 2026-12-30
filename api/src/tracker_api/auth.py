"""Accounts: the email and password one needs, signing up and its caps, deleting one, and what an
admin sets on it (docs/api.md §4)."""

import re
import sqlite3

from .config import Config
from .db import transaction
from .identity import HOUR, AuthError, id_of
from .logins import forget_failures
from .passwords import hash_password

MIN_PASSWORD, MAX_PASSWORD = 10, 256
# Printable ASCII, since the name travels in the X-Expected-User header; length checked apart.
EMAIL_RE = re.compile(r"[!-?A-~]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
MAX_EMAIL = 254

#: A guest's name is this and 16 random URL-safe characters: no `@`, so no mail can go to it, and
#: printable ASCII, so it travels in X-Expected-User.
GUEST_PREFIX = "guest-"
#: A guest's password hash: not a hash argon2 can read, so `verify_password` is always False and
#: nobody signs in to a guest with a password.
GUEST_HASH = "!guest"


def normal_email(email: str) -> str:
    """The email as accounts store it, trimmed and lower-cased; AuthError `email` if not one."""
    email = email.strip().lower()
    if len(email) > MAX_EMAIL or not EMAIL_RE.fullmatch(email):
        raise AuthError("email")
    return email


def signup_refusal(conn: sqlite3.Connection, config: Config, now: int) -> AuthError | None:
    """Why sign-up is shut right now: the account cap, or the hourly limit with its wait. Guests
    count towards neither: they have caps of their own (`_guest_refusal`)."""
    members = conn.execute("SELECT count(*) FROM users WHERE guest_until IS NULL").fetchone()[0]
    if members >= config.max_users:
        return AuthError("closed")
    # Only sign-ups count towards the hour: an account made from a used invite does not.
    recent = conn.execute(
        "SELECT created_at FROM users u WHERE created_at > ? AND guest_until IS NULL"
        " AND NOT EXISTS"
        " (SELECT 1 FROM invites i WHERE i.kind = 'invite' AND i.used_at IS NOT NULL"
        " AND i.username = u.username) ORDER BY created_at",
        (now - HOUR,),
    ).fetchall()
    if len(recent) >= config.signups_per_hour:
        first = recent[len(recent) - config.signups_per_hour]["created_at"]
        return AuthError("too-many", retry_after=first + HOUR - now)
    return None


def new_member(
    conn: sqlite3.Connection, config: Config, email: str, password: str
) -> tuple[str, str]:
    """Sign-up's checks on a new member's email and password, then the password's hash; returns
    the email as stored and the hash. AuthError `email`, `password`, `closed`, `too-many` or
    `busy`. The caps are checked before the hash, so a closed sign-up costs nothing; the caller
    checks them again under the write lock."""
    email = normal_email(email)
    if not MIN_PASSWORD <= len(password) <= MAX_PASSWORD:
        raise AuthError("password")
    if refusal := signup_refusal(conn, config, config.clock()):
        raise refusal
    return email, hash_password(password)


def signup(conn: sqlite3.Connection, config: Config, email: str, password: str) -> int:
    """Create an account named by its email, lower-cased; returns the new user's id."""
    email, password_hash = new_member(conn, config, email, password)
    now = config.clock()
    with transaction(conn):
        if refusal := signup_refusal(conn, config, now):
            raise refusal
        try:
            cur = conn.execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                (email, password_hash, now),
            )
        except sqlite3.IntegrityError:
            raise AuthError("exists") from None
        return int(cur.lastrowid or 0)


def delete_account(conn: sqlite3.Connection, config: Config, user_id: int) -> None:
    """Delete a guest's account with all its rows, as its sign-out does (docs/api.md §4).
    AuthError `not-guest` for a member's, which is never deleted here."""
    with transaction(conn):
        cur = conn.execute("DELETE FROM users WHERE id = ? AND guest_until IS NOT NULL", (user_id,))
        if cur.rowcount == 0:
            raise AuthError("not-guest")
    forget_failures(config, user_id)


def end_credentials(conn: sqlite3.Connection, user_id: int) -> tuple[int, int]:
    """Revoke every personal token and end every OAuth connection of the user; returns how many
    of each. A connection's codes, access tokens and retired refresh tokens go with it (the
    tables cascade). Callers run it inside their own transaction, beside what else they change,
    so a failure ends nothing (P37)."""
    tokens = conn.execute("DELETE FROM api_tokens WHERE user_id = ?", (user_id,)).rowcount
    grants = conn.execute("DELETE FROM oauth_grants WHERE user_id = ?", (user_id,)).rowcount
    return tokens, grants


def revoke_sessions(conn: sqlite3.Connection, username: str) -> tuple[int, int, int]:
    """End every session of the user, revoke their API tokens and end their OAuth connections;
    returns how many sessions, tokens and connections."""
    uid = id_of(conn, username)
    with transaction(conn):
        sessions = conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,)).rowcount
        tokens, connections = end_credentials(conn, uid)
    return sessions, tokens, connections


def set_disabled(conn: sqlite3.Connection, username: str, disabled: bool) -> None:
    """Disable the account, which ends every session, token, connection and unused reset link it
    has, or enable it again."""
    uid = id_of(conn, username)
    with transaction(conn):
        conn.execute("UPDATE users SET disabled = ? WHERE id = ?", (int(disabled), uid))
        if disabled:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
            conn.execute("DELETE FROM invites WHERE user_id = ? AND used_at IS NULL", (uid,))
            end_credentials(conn, uid)


def set_admin(conn: sqlite3.Connection, username: str, admin: bool) -> None:
    """Set or clear the account's admin flag (`tracker-admin admin`). It takes effect on the
    account's next request: every session reads it afresh."""
    uid = id_of(conn, username)
    conn.execute("UPDATE users SET admin = ? WHERE id = ?", (int(admin), uid))


def set_ask(conn: sqlite3.Connection, username: str, allowed: bool) -> None:
    """Let the account use Ask, or stop it (`tracker-admin ask`). It takes effect on the account's
    next request: every session reads it afresh."""
    uid = id_of(conn, username)
    conn.execute("UPDATE users SET ask = ? WHERE id = ?", (int(allowed), uid))
