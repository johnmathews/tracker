"""Checking a password at sign-in, and what each client and account has left after failed ones
(docs/api.md §4)."""

import logging
import sqlite3
import threading
from dataclasses import dataclass

from .clients import CLIENT, SESSION
from .config import Config
from .db import transaction
from .identity import AuthError, Verified, token_hash
from .passwords import dummy_hash, verify_password

log = logging.getLogger("tracker_api")


@dataclass
class _Failures:
    count: int
    since: int
    locked_until: int | None = None


# Failed sign-ins per database, account and client, in this process: the API runs as one uvicorn
# process, and a restart forgets them, which only lifts locks early. Keyed by client so a stranger
# who fails five times locks only themselves out of that account, never its owner (docs/api.md §4).
Key = tuple[str, int, str]
_FAILURES: dict[Key, _Failures] = {}
# Failures per database and account in the current hour, across all clients: the budget.
_BUDGET: dict[tuple[str, int], _Failures] = {}
# Clients that have signed in to an account since the process started, oldest first. Past the
# budget they may still try, so they hold the account's current password: a reset through the API
# forgets them (`forget_failures`). `tracker-admin` runs in its own process and cannot reach this,
# so revoke-sessions and disable leave it; a disabled account cannot sign in anyway.
_KNOWN: dict[Key, None] = {}
_FAILURES_LOCK = threading.Lock()
#: Entries kept at most, in the failure table and in the known clients. The failure table drops
#: entries whose window and lock have run out, then the oldest that hold no lock; a live lock is
#: never dropped, so a new client is turned away (`busy`) when every entry is one.
MAX_TRACKED = 10_000
BUDGET_WINDOW = 3600


def _lock_left(key: Key, now: int) -> int | None:
    found = _FAILURES.get(key)
    if found is None or found.locked_until is None or found.locked_until <= now:
        return None
    return found.locked_until - now


def _live_lock(f: _Failures, now: int) -> bool:
    return f.locked_until is not None and f.locked_until > now


def _has_room(key: Key, now: int, window: int) -> bool:
    """Whether `key` has, or can be given, an entry, without dropping a live lock."""
    if key in _FAILURES or len(_FAILURES) < MAX_TRACKED:
        return True
    for k, f in list(_FAILURES.items()):
        if now - f.since >= window and not _live_lock(f, now):
            del _FAILURES[k]
    if len(_FAILURES) < MAX_TRACKED:
        return True
    unlocked = sorted(
        (k for k, f in _FAILURES.items() if not _live_lock(f, now)),
        key=lambda k: _FAILURES[k].since,
    )
    for k in unlocked[: len(_FAILURES) - MAX_TRACKED + 1]:
        del _FAILURES[k]
    return len(_FAILURES) < MAX_TRACKED


def _record_failure(key: Key, config: Config, now: int) -> None:
    account = (key[0], key[1])
    spent = _BUDGET.get(account)
    if spent is None or now - spent.since >= BUDGET_WINDOW:
        spent = _BUDGET[account] = _Failures(count=0, since=now)
    spent.count += 1
    window = config.lockout_minutes * 60
    found = _FAILURES.get(key)
    if found is None or now - found.since >= window:
        if not _has_room(key, now, window):
            # Every entry is a live lock: only the budget counts this one. Only a known client gets
            # this far without room (login turns others away first), and it holds the password.
            return
        found = _FAILURES[key] = _Failures(count=0, since=now)
    found.count += 1
    if found.count >= config.lockout_attempts:
        found.count, found.since, found.locked_until = 0, now, now + window


def _budget_left(key: Key, config: Config, now: int) -> int | None:
    """Seconds until the account's budget renews, when this hour's is spent; else None."""
    spent = _BUDGET.get((key[0], key[1]))
    if spent is None or now - spent.since >= BUDGET_WINDOW:
        return None
    if spent.count < config.lockout_account_per_hour:
        return None
    return spent.since + BUDGET_WINDOW - now


def _signed_in_here(conn: sqlite3.Connection, config: Config, user_id: int) -> bool:
    """Whether the request carries a live session cookie for this account. Read only: the
    session's expiry is not moved."""
    token = SESSION.get()
    if not token:
        return False
    row = conn.execute(
        "SELECT 1 FROM sessions WHERE token_hash = ? AND user_id = ? AND expires_at > ?",
        (token_hash(token), user_id, config.clock()),
    ).fetchone()
    return row is not None


def _client_of_account(config: Config, user_id: int) -> Key:
    """The request's client, as the failure counts and the known clients name it."""
    client = CLIENT.get()
    return str(config.db_path), user_id, client.key if client else ""


def _remember(key: Key) -> None:
    _KNOWN.pop(key, None)
    _KNOWN[key] = None
    while len(_KNOWN) > MAX_TRACKED:
        del _KNOWN[next(iter(_KNOWN))]


def forget_failures(config: Config, user_id: int) -> None:
    """A reset unlocks the account for every client, renews its budget and forgets which
    clients signed in, since one may have used the password the reset replaces."""
    db = str(config.db_path)
    with _FAILURES_LOCK:
        for key in [k for k in _FAILURES if k[0] == db and k[1] == user_id]:
            del _FAILURES[key]
        for key in [k for k in _KNOWN if k[0] == db and k[1] == user_id]:
            del _KNOWN[key]
        _BUDGET.pop((db, user_id), None)


def login(conn: sqlite3.Connection, config: Config, username: str, password: str) -> Verified:
    """The account the password is right for, or AuthError `invalid`, `locked` or `busy`
    (docs/api.md §4).

    - Five failures from one client (`CLIENT`) in `lockout_minutes` lock that client out of the
      account.
    - Past `lockout_account_per_hour` failures on the account from all clients, only clients that
      signed in to it since the process started, or that carry a session for it, may try.

    Ended guests are swept first (`delete_guests`).
    """
    now = config.clock()
    delete_guests(conn, config, now)
    row = conn.execute(
        "SELECT id, password_hash FROM users WHERE username = ?", (username,)
    ).fetchone()
    if row is None:
        verify_password(dummy_hash(), password)
        raise AuthError("invalid")
    uid = int(row["id"])
    key = _client_of_account(config, uid)
    window = config.lockout_minutes * 60
    with _FAILURES_LOCK:
        left = _lock_left(key, now)
        spent = _budget_left(key, config, now)
        known = key in _KNOWN
        room = _has_room(key, now, window)
    if left is not None:
        raise AuthError("locked", retry_after=left)
    if spent is not None and not known and not _signed_in_here(conn, config, uid):
        raise AuthError("locked", retry_after=spent)
    if not room and not known:
        raise AuthError("busy", retry_after=60)
    ok = verify_password(row["password_hash"], password)
    disabled = conn.execute("SELECT disabled FROM users WHERE id = ?", (uid,)).fetchone()
    with _FAILURES_LOCK:
        # Checked again: a lock set by requests that finished while this one waited for the
        # hasher must hold, or a burst of parallel guesses would get around it.
        left = _lock_left(key, now)
        if left is not None:
            raise AuthError("locked", retry_after=left)
        if ok and not disabled["disabled"]:
            _FAILURES.pop(key, None)
            _remember(key)
            return Verified(uid, row["password_hash"])
        _record_failure(key, config, now)
    raise AuthError("invalid")


def check_current(conn: sqlite3.Connection, config: Config, who: Verified) -> None:
    """AuthError `invalid` unless the account is enabled and its password is still the one `who`
    was verified with. Call it in the transaction that makes something from `who`. A client
    refused here is no longer a known one, since the password it holds is not the current one."""
    row = conn.execute(
        "SELECT password_hash, disabled FROM users WHERE id = ?", (who.user_id,)
    ).fetchone()
    if row is not None and row["password_hash"] == who.password_hash and not row["disabled"]:
        return
    with _FAILURES_LOCK:
        _KNOWN.pop(_client_of_account(config, who.user_id), None)
    raise AuthError("invalid")


def delete_guests(conn: sqlite3.Connection, config: Config, now: int) -> int:
    """Delete every guest that has ended (`guest_until` set and not after `now`), with all its
    rows, which cascade from `users`; returns how many. A member is never deleted: its
    `guest_until` is NULL. Run when a guest is made, at sign-in and hourly (docs/api.md §4)."""
    ended = "FROM users WHERE guest_until IS NOT NULL AND guest_until <= ?"
    # A read first, so a sweep with nothing to do never takes the write lock.
    if conn.execute(f"SELECT 1 {ended} LIMIT 1", (now,)).fetchone() is None:
        return 0
    with transaction(conn):
        ids = [r[0] for r in conn.execute(f"DELETE {ended} RETURNING id", (now,)).fetchall()]
    for uid in ids:
        # SQLite gives a later account the same id: it must not inherit this one's lockout.
        forget_failures(config, uid)
    if ids:
        log.info("ended guests deleted: %d", len(ids))
    return len(ids)
