"""Guest accounts: making one, and keeping it as an account of your own (docs/api.md §4)."""

import secrets
import sqlite3
import threading

from .auth import GUEST_HASH, GUEST_PREFIX, new_member, signup_refusal
from .clients import CLIENT
from .config import Config
from .db import transaction
from .identity import DAY, HOUR, AuthError, token_hash
from .logins import MAX_TRACKED, delete_guests, forget_failures

# When each client made its guests in the last hour, per database, in this process. Counted here
# rather than from `users`, because a guest's sign-out deletes its row: a loop of Try the demo and
# sign out must still reach the limit. A client the API cannot name shares the "" bucket. A restart
# forgets it, which only lifts the limit early, as it does lockout.
_GUESTS_MADE: dict[tuple[str, str], list[int]] = {}
_GUESTS_LOCK = threading.Lock()


def _guests_made(config: Config, client: str | None, now: int) -> list[int]:
    """The times this client made a guest within the hour, oldest first."""
    with _GUESTS_LOCK:
        key = (str(config.db_path), client or "")
        made = [t for t in _GUESTS_MADE.get(key, []) if t > now - HOUR]
        if made:
            _GUESTS_MADE[key] = made
        else:
            _GUESTS_MADE.pop(key, None)
        return made


def _note_guest_made(config: Config, client: str | None, now: int) -> None:
    with _GUESTS_LOCK:
        if len(_GUESTS_MADE) >= MAX_TRACKED:
            for k, times in list(_GUESTS_MADE.items()):
                if times[-1] <= now - HOUR:
                    del _GUESTS_MADE[k]
        _GUESTS_MADE.setdefault((str(config.db_path), client or ""), []).append(now)


def _guest_refusal(
    conn: sqlite3.Connection, config: Config, now: int, client: str | None
) -> AuthError | None:
    """Why no guest can be made right now: the demo is off, every place is taken (with the wait
    until the first live guest ends), or this client has made its hourly share (with the wait
    until the oldest of them leaves the hour; `_GUESTS_MADE`, so a deleted guest still counts).
    Only live guests take a place: one past its `guest_until` is gone for every purpose but the
    disk."""
    if config.max_guests == 0:
        return AuthError("demo-off")
    live = conn.execute(
        "SELECT guest_until FROM users WHERE guest_until > ? ORDER BY guest_until", (now,)
    ).fetchall()
    if len(live) >= config.max_guests:
        first = live[len(live) - config.max_guests]["guest_until"]
        return AuthError("demo-full", retry_after=first - now)
    recent = _guests_made(config, client, now)
    if len(recent) >= config.guests_per_client_hour:
        first = recent[len(recent) - config.guests_per_client_hour]
        return AuthError("too-many", retry_after=first + HOUR - now)
    return None


def create_guest(conn: sqlite3.Connection, config: Config) -> int:
    """Create a guest account for the request's client (`CLIENT`), ending `guest_hours` from now;
    returns its id. AuthError `demo-off`, `demo-full` or `too-many`, checked first and again
    under the write lock with the insert, so parallel requests cannot pass the caps. It hashes
    nothing, so it never waits for the hasher. A caller inside a transaction (the endpoint, which
    seeds the guest too) makes the insert part of it."""
    found = CLIENT.get()
    client = found.key if found else None
    if refusal := _guest_refusal(conn, config, config.clock(), client):
        raise refusal
    now = config.clock()
    with transaction(conn):
        delete_guests(conn, config, now)
        if refusal := _guest_refusal(conn, config, now, client):
            raise refusal
        cur = conn.execute(
            "INSERT INTO users (username, password_hash, created_at, guest_until, guest_client)"
            " VALUES (?, ?, ?, ?, ?)",
            (
                GUEST_PREFIX + secrets.token_urlsafe(12),
                GUEST_HASH,
                now,
                now + config.guest_hours * HOUR,
                client,
            ),
        )
        # Counted even if the caller's transaction rolls back (a failed seed): the attempt still
        # held the write lock.
        _note_guest_made(config, client, now)
        return int(cur.lastrowid or 0)


def keep_guest(
    conn: sqlite3.Connection, config: Config, user_id: int, email: str, password: str
) -> None:
    """Make a live guest a member named by its email, with a password (docs/api.md §4). It keeps
    its id, so all its data stays, and its sessions now last `session_days`. Sign-up's checks and
    refusals come first (`new_member`). Under the write lock: AuthError `not-guest` for a
    member, `auth` for a guest that ended or was deleted meanwhile, then the caps and the taken
    email (`exists`) again. A refusal changes nothing."""
    email, password_hash = new_member(conn, config, email, password)
    now = config.clock()
    with transaction(conn):
        row = conn.execute("SELECT guest_until FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is not None and row["guest_until"] is None:
            raise AuthError("not-guest")
        if row is None or row["guest_until"] <= now:
            raise AuthError("auth")
        if refusal := signup_refusal(conn, config, now):
            raise refusal
        try:
            conn.execute(
                "UPDATE users SET username = ?, password_hash = ?, created_at = ?,"
                " guest_until = NULL, guest_client = NULL WHERE id = ?",
                (email, password_hash, now, user_id),
            )
        except sqlite3.IntegrityError:
            raise AuthError("exists") from None
        conn.execute(
            "UPDATE sessions SET last_seen = ?, expires_at = ? WHERE user_id = ?",
            (now, now + config.session_days * DAY, user_id),
        )
    # Failures counted against the guest's name must not lock the member out.
    forget_failures(config, user_id)


def session_guest(conn: sqlite3.Connection, config: Config, token: str) -> bool:
    """Whether the session is a live guest's (docs/api.md §4). Only reads, as `session_may_ask`:
    for a route anyone may call, such as a confirm link, that a guest's session may not."""
    now = config.clock()
    row = conn.execute(
        "SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id"
        " WHERE s.token_hash = ? AND s.expires_at > ? AND u.guest_until > ?",
        (token_hash(token), now, now),
    ).fetchone()
    return row is not None
