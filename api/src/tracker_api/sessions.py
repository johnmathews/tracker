"""Sign-in sessions: starting, reading and ending them (docs/api.md §4)."""

import secrets
import sqlite3

from .config import Config
from .db import transaction
from .identity import DAY, SessionUser, Verified, token_hash
from .logins import check_current


def _session_end(config: Config, now: int, guest_until: int | None) -> int:
    """When a session used now expires: `session_days` on, but never past a guest's end."""
    end = now + config.session_days * DAY
    return end if guest_until is None else min(end, guest_until)


def create_session(conn: sqlite3.Connection, config: Config, user_id: int) -> str:
    """A session for an account made in this request, a guest's or a sign-up's. After a password
    check or a link, use `start_session`."""
    token = secrets.token_urlsafe(32)
    now = config.clock()
    (guest_until,) = conn.execute(
        "SELECT guest_until FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (token_hash(token), user_id, now, now, _session_end(config, now, guest_until)),
    )
    return token


def start_session(conn: sqlite3.Connection, config: Config, who: Verified) -> str:
    """A session for an account whose password was just checked or set, or AuthError `invalid` if
    the password has changed since or the account is disabled. The check and the insert share one
    write transaction, so a reset or a disable ends the session or stops it being made."""
    with transaction(conn):
        check_current(conn, config, who)
        return create_session(conn, config, who.user_id)


def session_user(conn: sqlite3.Connection, config: Config, token: str) -> SessionUser | None:
    """The session's user, sliding its expiry when the last refresh is over a day old. A guest's
    session ends at `guest_until` and never slides past it (docs/api.md §4)."""
    now = config.clock()
    th = token_hash(token)
    row = conn.execute(
        "SELECT s.user_id, s.last_seen, s.expires_at, u.username, u.disabled, u.admin, u.ask,"
        " u.guest_until FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
        (th,),
    ).fetchone()
    if row is None:
        return None
    guest_until: int | None = row["guest_until"]
    ended = guest_until is not None and guest_until <= now
    if row["expires_at"] <= now or row["disabled"] or ended:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (th,))
        return None
    refreshed = now - row["last_seen"] > DAY
    if refreshed:
        conn.execute(
            "UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?",
            (now, _session_end(config, now, guest_until), th),
        )
    return SessionUser(
        int(row["user_id"]),
        row["username"],
        refreshed,
        bool(row["admin"]),
        bool(row["ask"]),
        guest_until,
    )


def session_may_ask(conn: sqlite3.Connection, config: Config, token: str) -> bool:
    """Whether the session is live and its account may use Ask. Only reads: it neither slides
    the expiry nor ends a stale session, so `GET /auth/options` changes nothing."""
    row = conn.execute(
        "SELECT s.expires_at, u.disabled, u.ask FROM sessions s JOIN users u ON u.id = s.user_id"
        " WHERE s.token_hash = ? AND u.guest_until IS NULL",
        (token_hash(token),),
    ).fetchone()
    if row is None or row["disabled"]:
        return False
    return row["expires_at"] > config.clock() and bool(row["ask"])


def end_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash(token),))
