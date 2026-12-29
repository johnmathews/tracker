"""Passwords, lockout, sessions, guest accounts, invite and reset links, email confirmation and
personal API tokens (docs/api.md §4)."""

import hashlib
import ipaddress
import logging
import re
import secrets
import sqlite3
import threading
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .config import Config
from .db import transaction

#: argon2id at argon2-cffi's defaults (RFC 9106 low-memory: 64 MiB, 3 passes, parallelism 4).
DEFAULT_HASHER = PasswordHasher()
HASHER = DEFAULT_HASHER
# One hash at a time: each takes 64 MiB, and the container's memory limit is sized for one.
_HASHING = threading.Semaphore(1)
# Logins wait for the hasher on a worker thread. Bounding the queue and the wait keeps a flood of
# logins from occupying every thread the API has; the excess gets 503 `busy` instead.
MAX_WAITING = 8
HASH_WAIT = 5.0
_WAITING = threading.BoundedSemaphore(MAX_WAITING)


@dataclass(frozen=True)
class Client:
    """Who a request comes from, as lockout and the hasher queue count it (docs/api.md §4)."""

    #: An IPv4 address, an IPv6 /64, or the peer as the server saw it when it is not an address.
    key: str
    #: True when the key came from the proxy's client header (`CLIENT_IP_HEADER`). Without it,
    #: every request through the proxy looks like the proxy, so the queue does not limit it.
    vouched: bool


#: The client of the request being served. app.py's middleware sets it; endpoints and the OAuth
#: approval read it through `login` and the hasher. None outside a request, as in `tracker-admin`.
CLIENT: ContextVar[Client | None] = ContextVar("tracker_client", default=None)
#: The request's session cookie, if any, set by the same middleware. `login` reads it only when an
#: account's failure budget is spent, to let a browser signed in to that account through.
SESSION: ContextVar[str | None] = ContextVar("tracker_session", default=None)

log = logging.getLogger("tracker_api")
_WARNED_NO_HEADER = False


def _client_key(address: str) -> str | None:
    """The address as one client: IPv4 as is, IPv6 by its /64 (one subscriber usually holds a
    whole /64). None when it is not an address."""
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return None
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return str(ip.ipv4_mapped)
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    return str(ip)


Network = ipaddress.IPv4Network | ipaddress.IPv6Network


def _trusted(peer: str | None, trusted: tuple[Network, ...]) -> bool:
    if peer is None or not trusted:
        return False
    try:
        ip = ipaddress.ip_address(peer)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return any(ip in network for network in trusted)


def client_of(
    peer: str | None, headers: Mapping[str, str], header: str | None, trusted: tuple[Network, ...]
) -> Client:
    """The client of a request from `peer`. `header` names the client-address header that the
    proxy in front sets (Cloudflare's CF-Connecting-IP). It is honoured only when `peer` is one
    of the `trusted` proxies, since any other caller could send it too. A missing or bad header
    falls back to the peer."""
    global _WARNED_NO_HEADER
    if header is not None and _trusted(peer, trusted):
        key = _client_key(headers.get(header.lower(), ""))
        if key is not None:
            return Client(key, vouched=True)
        if not _WARNED_NO_HEADER:
            _WARNED_NO_HEADER = True
            log.warning(
                "a trusted proxy sent no usable %s header; counting it as one client", header
            )
    if peer is None:
        return Client("unknown", vouched=False)
    return Client(_client_key(peer) or peer, vouched=False)


# Clients that hold a place in the hasher queue now. A vouched client holds at most one, so one
# address cannot fill the queue and turn everyone else's sign-in away.
_QUEUED: set[str] = set()
_QUEUED_LOCK = threading.Lock()

DAY = 86_400
MIN_PASSWORD, MAX_PASSWORD = 10, 256
# Printable ASCII, since the name travels in the X-Expected-User header; length checked apart.
EMAIL_RE = re.compile(r"[!-?A-~]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
MAX_EMAIL = 254
HOUR = 3600

#: A guest's name is this and 16 random URL-safe characters: no `@`, so no mail can go to it, and
#: printable ASCII, so it travels in X-Expected-User.
GUEST_PREFIX = "guest-"
#: A guest's password hash: not a hash argon2 can read, so `verify_password` is always False and
#: nobody signs in to a guest with a password.
GUEST_HASH = "!guest"

LinkKind = Literal["invite", "reset"]
TokenScope = Literal["read", "write"]

TOKEN_PREFIX = "trk_"  # noqa: S105 (a marker that says what the string is, not a secret)
#: How many characters after `trk_` the database keeps, to name a token without revealing it.
PREFIX_CHARS = 8
MAX_TOKEN_NAME = 64
#: Live personal tokens one user may hold through the API. The admin CLI mints without a limit.
MAX_TOKENS = 20
# `trk_` and `secrets.token_urlsafe(32)`: 43 characters of the URL-safe alphabet.
_TOKEN_RE = re.compile(r"trk_[A-Za-z0-9_-]{43}")


#: Every refusal an auth step can raise. `app.AUTH_STATUS` gives each its HTTP status.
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
    """A refused auth step. The API answers it as `{"error": code}` (`app.on_auth_error`)."""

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


@contextmanager
def _one_place(client: Client | None) -> Iterator[None]:
    """Hold the vouched client's one place in the queue, or raise AuthError `busy`."""
    if client is None or not client.vouched:
        yield
        return
    with _QUEUED_LOCK:
        if client.key in _QUEUED:
            raise AuthError("busy", retry_after=1)
        _QUEUED.add(client.key)
    try:
        yield
    finally:
        with _QUEUED_LOCK:
            _QUEUED.discard(client.key)


@contextmanager
def _hashing() -> Iterator[None]:
    """Hold the hasher, or raise AuthError `busy` when the client already has a place in the
    queue, the queue is full or the wait too long."""
    with _one_place(CLIENT.get()):
        if not _WAITING.acquire(blocking=False):
            raise AuthError("busy", retry_after=1)
        try:
            if not _HASHING.acquire(timeout=HASH_WAIT):
                raise AuthError("busy", retry_after=1)
            try:
                yield
            finally:
                _HASHING.release()
        finally:
            _WAITING.release()


def hash_password(password: str) -> str:
    with _hashing():
        return HASHER.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    with _hashing():
        try:
            return HASHER.verify(password_hash, password)
        except (VerificationError, InvalidHashError):
            return False


_dummy_hash: str | None = None


def _dummy() -> str:
    """A real hash to verify against for unknown users, so they cost the same time."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(16))
    return _dummy_hash


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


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
# forgets them (`_forget_failures`). `tracker-admin` runs in its own process and cannot reach this,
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


def _forget_failures(config: Config, user_id: int) -> None:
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
        verify_password(_dummy(), password)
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


def normal_email(email: str) -> str:
    """The email as accounts store it, trimmed and lower-cased; AuthError `email` if not one."""
    email = email.strip().lower()
    if len(email) > MAX_EMAIL or not EMAIL_RE.fullmatch(email):
        raise AuthError("email")
    return email


def _signup_refusal(conn: sqlite3.Connection, config: Config, now: int) -> AuthError | None:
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


def _new_member(
    conn: sqlite3.Connection, config: Config, email: str, password: str
) -> tuple[str, str]:
    """Sign-up's checks on a new member's email and password, then the password's hash; returns
    the email as stored and the hash. AuthError `email`, `password`, `closed`, `too-many` or
    `busy`. The caps are checked before the hash, so a closed sign-up costs nothing; the caller
    checks them again under the write lock."""
    email = normal_email(email)
    if not MIN_PASSWORD <= len(password) <= MAX_PASSWORD:
        raise AuthError("password")
    if refusal := _signup_refusal(conn, config, config.clock()):
        raise refusal
    return email, hash_password(password)


def signup(conn: sqlite3.Connection, config: Config, email: str, password: str) -> int:
    """Create an account named by its email, lower-cased; returns the new user's id."""
    email, password_hash = _new_member(conn, config, email, password)
    now = config.clock()
    with transaction(conn):
        if refusal := _signup_refusal(conn, config, now):
            raise refusal
        try:
            cur = conn.execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                (email, password_hash, now),
            )
        except sqlite3.IntegrityError:
            raise AuthError("exists") from None
        return int(cur.lastrowid or 0)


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
        _forget_failures(config, uid)
    if ids:
        log.info("ended guests deleted: %d", len(ids))
    return len(ids)


def keep_guest(
    conn: sqlite3.Connection, config: Config, user_id: int, email: str, password: str
) -> None:
    """Make a live guest a member named by its email, with a password (docs/api.md §4). It keeps
    its id, so all its data stays, and its sessions now last `session_days`. Sign-up's checks and
    refusals come first (`_new_member`). Under the write lock: AuthError `not-guest` for a
    member, `auth` for a guest that ended or was deleted meanwhile, then the caps and the taken
    email (`exists`) again. A refusal changes nothing."""
    email, password_hash = _new_member(conn, config, email, password)
    now = config.clock()
    with transaction(conn):
        row = conn.execute("SELECT guest_until FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is not None and row["guest_until"] is None:
            raise AuthError("not-guest")
        if row is None or row["guest_until"] <= now:
            raise AuthError("auth")
        if refusal := _signup_refusal(conn, config, now):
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
    _forget_failures(config, user_id)


def delete_account(conn: sqlite3.Connection, config: Config, user_id: int) -> None:
    """Delete a guest's account with all its rows, as its sign-out does (docs/api.md §4).
    AuthError `not-guest` for a member's, which is never deleted here."""
    with transaction(conn):
        cur = conn.execute("DELETE FROM users WHERE id = ? AND guest_until IS NOT NULL", (user_id,))
        if cur.rowcount == 0:
            raise AuthError("not-guest")
    _forget_failures(config, user_id)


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


def end_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash(token),))


def _user_id(conn: sqlite3.Connection, username: str) -> int:
    row = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
    if row is None:
        raise AuthError("no-user")
    return int(row["id"])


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
    uid = _user_id(conn, username)
    with transaction(conn):
        sessions = conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,)).rowcount
        tokens, connections = end_credentials(conn, uid)
    return sessions, tokens, connections


def set_disabled(conn: sqlite3.Connection, username: str, disabled: bool) -> None:
    """Disable the account, which ends every session, token, connection and unused reset link it
    has, or enable it again."""
    uid = _user_id(conn, username)
    with transaction(conn):
        conn.execute("UPDATE users SET disabled = ? WHERE id = ?", (int(disabled), uid))
        if disabled:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
            conn.execute("DELETE FROM invites WHERE user_id = ? AND used_at IS NULL", (uid,))
            end_credentials(conn, uid)


def set_admin(conn: sqlite3.Connection, username: str, admin: bool) -> None:
    """Set or clear the account's admin flag (`tracker-admin admin`). It takes effect on the
    account's next request: every session reads it afresh."""
    uid = _user_id(conn, username)
    conn.execute("UPDATE users SET admin = ? WHERE id = ?", (int(admin), uid))


def set_ask(conn: sqlite3.Connection, username: str, allowed: bool) -> None:
    """Let the account use Ask, or stop it (`tracker-admin ask`). It takes effect on the account's
    next request: every session reads it afresh."""
    uid = _user_id(conn, username)
    conn.execute("UPDATE users SET ask = ? WHERE id = ?", (int(allowed), uid))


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
        (_user_id(conn, username),),
    ).fetchall()
    return [_token_info(r) for r in rows]


def revoke_token(conn: sqlite3.Connection, username: str, prefix: str) -> TokenInfo:
    """Revoke the user's token with this prefix, given bare or after `trk_`, and return it.

    A prefix is unique per user, so it names one token at most; AuthError `no-token` if none."""
    uid = _user_id(conn, username)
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
    cur = conn.execute("DELETE FROM api_tokens WHERE user_id = ?", (_user_id(conn, username),))
    return cur.rowcount


def link_lifetime(config: Config, kind: LinkKind, *, mailed: bool = False) -> int:
    """How long a new link works, in seconds."""
    if kind == "invite":
        return config.invite_days * DAY
    return config.mail_reset_minutes * 60 if mailed else config.reset_hours * HOUR


def mint_link(
    conn: sqlite3.Connection,
    config: Config,
    kind: LinkKind,
    username: str,
    *,
    mailed: bool = False,
) -> str:
    """A new invite or reset token. Earlier unused `tracker-admin` links of that kind for the name
    stop working; a mailed reset leaves every other link alone, since anyone can ask for one and
    must not be able to cancel a link already sent.

    A `mailed` reset went to the account's email, so it lasts `mail_reset_minutes` and using it
    confirms the address."""
    # An invite names a new account by its email. A reset names an existing account, which may
    # still have a username from before invites took an email.
    username = normal_email(username) if kind == "invite" else username.strip()
    now = config.clock()
    with transaction(conn):
        existing = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if kind == "invite" and existing is not None:
            raise AuthError("exists")
        if kind == "reset" and existing is None:
            raise AuthError("no-user")
        if not mailed:
            conn.execute(
                "DELETE FROM invites"
                " WHERE username = ? AND kind = ? AND used_at IS NULL AND mailed = 0",
                (username, kind),
            )
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO invites"
            " (token_hash, kind, username, user_id, created_at, expires_at, mailed)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                token_hash(token),
                kind,
                username,
                existing["id"] if existing else None,
                now,
                now + link_lifetime(config, kind, mailed=mailed),
                int(mailed),
            ),
        )
    return token


_LIVE_LINK = (
    "SELECT kind, username, user_id, mailed FROM invites"
    " WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?"
    # A reset for a disabled account does nothing until it is enabled.
    " AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = invites.user_id AND u.disabled)"
)


def link_info(conn: sqlite3.Connection, config: Config, token: str) -> tuple[LinkKind, str] | None:
    row = conn.execute(_LIVE_LINK, (token_hash(token), config.clock())).fetchone()
    return None if row is None else (row["kind"], row["username"])


def redeem(conn: sqlite3.Connection, config: Config, token: str, password: str) -> Verified:
    """Set the password for an invite or reset link, consuming it; returns the account."""
    if not MIN_PASSWORD <= len(password) <= MAX_PASSWORD:
        raise AuthError("password")
    if link_info(conn, config, token) is None:
        raise AuthError("gone")
    password_hash = hash_password(password)
    now = config.clock()
    th = token_hash(token)
    with transaction(conn):
        # Checked again under the write lock: two redemptions of one link must not both succeed.
        row = conn.execute(_LIVE_LINK, (th, now)).fetchone()
        if row is None:
            raise AuthError("gone")
        conn.execute("UPDATE invites SET used_at = ? WHERE token_hash = ?", (now, th))
        if row["kind"] == "invite":
            try:
                cur = conn.execute(
                    "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                    (row["username"], password_hash, now),
                )
            except sqlite3.IntegrityError:
                raise AuthError("exists") from None
            return Verified(int(cur.lastrowid or 0), password_hash)
        uid = int(row["user_id"])
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, uid))
        if row["mailed"]:
            conn.execute(
                "UPDATE users SET email_confirmed_at = coalesce(email_confirmed_at, ?)"
                " WHERE id = ?",
                (now, uid),
            )
        # A reset is how an owner takes a stolen account back, so it ends every credential.
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
        end_credentials(conn, uid)
        _forget_failures(config, uid)
        return Verified(uid, password_hash)


def confirmed(conn: sqlite3.Connection, user_id: int) -> bool | None:
    """Whether the account's email is confirmed; None for an old
    account whose username is no email."""
    row = conn.execute(
        "SELECT username, email_confirmed_at FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    if "@" not in row["username"]:
        return None
    return row["email_confirmed_at"] is not None


def mint_confirmation(conn: sqlite3.Connection, config: Config, user_id: int) -> str:
    """A new confirmation token for the user; their earlier unused ones stop working."""
    token = secrets.token_urlsafe(32)
    now = config.clock()
    with transaction(conn):
        conn.execute("DELETE FROM confirmations WHERE user_id = ? AND used_at IS NULL", (user_id,))
        conn.execute(
            "INSERT INTO confirmations (token_hash, user_id, created_at, expires_at)"
            " VALUES (?, ?, ?, ?)",
            (token_hash(token), user_id, now, now + config.confirm_days * DAY),
        )
    return token


def confirm(conn: sqlite3.Connection, config: Config, token: str) -> int:
    """Use a confirmation link: the address is confirmed; returns the user's id, or `gone`."""
    now = config.clock()
    th = token_hash(token)
    with transaction(conn):
        row = conn.execute(
            "SELECT user_id FROM confirmations"
            " WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
            (th, now),
        ).fetchone()
        if row is None:
            raise AuthError("gone")
        conn.execute("UPDATE confirmations SET used_at = ? WHERE token_hash = ?", (now, th))
        conn.execute(
            "UPDATE users SET email_confirmed_at = coalesce(email_confirmed_at, ?) WHERE id = ?",
            (now, row["user_id"]),
        )
        return int(row["user_id"])
