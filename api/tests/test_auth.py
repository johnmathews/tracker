import ipaddress
import logging
import re
import sqlite3
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import fields, replace
from pathlib import Path
from typing import Any, get_args

import pytest
from argon2 import PasswordHasher, profiles
from fastapi.testclient import TestClient

from tracker_api import (
    api_tokens,
    auth,
    clients,
    guests,
    identity,
    links,
    logins,
    passwords,
    sessions,
)
from tracker_api.app import create_app
from tracker_api.config import Config
from tracker_api.db import connect, migrate
from tracker_api.http_errors import AUTH_STATUS
from tracker_api.identity import AuthError

from .conftest import ORIGIN, Clock

PASSWORD = "correct horse battery"
DAY = 86_400


def make_user(conn: sqlite3.Connection, config: Config, name: str = "alice@example.com") -> int:
    token = links.mint_link(conn, config, "invite", name)
    return links.redeem(conn, config, token, PASSWORD).user_id


def test_production_hasher_uses_argon2_cffi_defaults() -> None:
    # The conftest swaps in a cheap hasher; the module's own default must be the RFC 9106 profile.
    fresh = PasswordHasher()
    assert fresh.memory_cost == profiles.RFC_9106_LOW_MEMORY.memory_cost == 65536
    assert passwords.DEFAULT_HASHER.memory_cost == fresh.memory_cost
    assert passwords.DEFAULT_HASHER.time_cost == fresh.time_cost


def test_hashing_runs_one_at_a_time(monkeypatch: pytest.MonkeyPatch) -> None:
    running = 0
    peak = 0
    lock = threading.Lock()

    class Slow:
        def hash(self, password: str) -> str:
            nonlocal running, peak
            with lock:
                running += 1
                peak = max(peak, running)
            time.sleep(0.02)
            with lock:
                running -= 1
            return "h"

    monkeypatch.setattr(passwords, "HASHER", Slow())
    threads = [threading.Thread(target=passwords.hash_password, args=("pw",)) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert peak == 1


def test_invite_then_login(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    assert logins.login(conn, config, "alice@example.com", PASSWORD).user_id == uid
    assert (
        logins.login(conn, config, "ALICE@example.com", PASSWORD).user_id == uid
    )  # usernames ignore case


@pytest.mark.parametrize(
    ("name", "password"), [("alice@example.com", "wrong password!"), ("nobody", PASSWORD)]
)
def test_wrong_password_and_unknown_user_look_the_same(
    conn: sqlite3.Connection,
    config: Config,
    name: str,
    password: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    make_user(conn, config)
    verified: list[str] = []
    real = passwords.verify_password

    def counting(password_hash: str, password: str) -> bool:
        verified.append(password_hash)
        return real(password_hash, password)

    monkeypatch.setattr(logins, "verify_password", counting)
    with pytest.raises(AuthError) as e:
        logins.login(conn, config, name, password)
    assert e.value.code == "invalid"
    assert len(verified) == 1  # an unknown user still costs one hash


def test_five_failures_lock_the_account_for_fifteen_minutes(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    make_user(conn, config)
    for _ in range(5):
        with pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    with pytest.raises(AuthError) as e:
        logins.login(conn, config, "alice@example.com", PASSWORD)  # right password, still locked
    assert e.value.code == "locked"
    assert e.value.retry_after == 15 * 60
    clock.advance(15 * 60)
    assert logins.login(conn, config, "alice@example.com", PASSWORD)


def test_failures_older_than_the_window_do_not_count(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    make_user(conn, config)
    for _ in range(4):
        with pytest.raises(AuthError):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    clock.advance(15 * 60 + 1)
    with pytest.raises(AuthError, match="invalid"):
        logins.login(conn, config, "alice@example.com", "wrong password!")
    assert logins.login(conn, config, "alice@example.com", PASSWORD)


def test_success_resets_the_failure_count(conn: sqlite3.Connection, config: Config) -> None:
    make_user(conn, config)
    for _ in range(4):
        with pytest.raises(AuthError):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    logins.login(conn, config, "alice@example.com", PASSWORD)
    for _ in range(4):
        with pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    assert logins.login(conn, config, "alice@example.com", PASSWORD)


def test_a_disabled_user_cannot_log_in_and_loses_sessions(
    conn: sqlite3.Connection, config: Config
) -> None:
    uid = make_user(conn, config)
    token = sessions.create_session(conn, config, uid)
    auth.set_disabled(conn, "alice@example.com", True)
    assert sessions.session_user(conn, config, token) is None
    with pytest.raises(AuthError, match="invalid"):
        logins.login(conn, config, "alice@example.com", PASSWORD)
    auth.set_disabled(conn, "alice@example.com", False)
    assert logins.login(conn, config, "alice@example.com", PASSWORD).user_id == uid


def test_a_session_made_for_a_disabled_account_is_refused(
    conn: sqlite3.Connection, config: Config
) -> None:
    """Disabling deletes the account's sessions; the flag alone refuses one made after that."""
    uid = make_user(conn, config)
    auth.set_disabled(conn, "alice@example.com", True)
    token = sessions.create_session(conn, config, uid)
    assert sessions.session_user(conn, config, token) is None
    auth.set_disabled(conn, "alice@example.com", False)
    assert sessions.session_user(conn, config, token) is None  # the refusal ended it


def test_sessions_slide_and_expire(conn: sqlite3.Connection, config: Config, clock: Clock) -> None:
    uid = make_user(conn, config)
    token = sessions.create_session(conn, config, uid)
    user = sessions.session_user(conn, config, token)
    assert user is not None and (user.id, user.username, user.refreshed) == (
        uid,
        "alice@example.com",
        False,
    )
    clock.advance(DAY + 1)
    user = sessions.session_user(conn, config, token)
    assert user is not None and user.refreshed  # more than a day since the last refresh
    clock.advance(89 * DAY)
    assert (
        sessions.session_user(conn, config, token) is not None
    )  # 90 days from the refresh, not the start
    clock.advance(90 * DAY)
    assert sessions.session_user(conn, config, token) is None
    assert conn.execute("SELECT count(*) FROM sessions").fetchone()[0] == 0


def test_sessions_are_stored_hashed(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    token = sessions.create_session(conn, config, uid)
    stored = [r[0] for r in conn.execute("SELECT token_hash FROM sessions")]
    assert token not in stored and stored == [identity.token_hash(token)]
    assert sessions.session_user(conn, config, "not-a-token") is None


def test_ending_sessions(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    a, b = sessions.create_session(conn, config, uid), sessions.create_session(conn, config, uid)
    sessions.end_session(conn, a)
    assert sessions.session_user(conn, config, a) is None
    assert sessions.session_user(conn, config, b) is not None
    # (sessions, tokens, connections)
    assert auth.revoke_sessions(conn, "alice@example.com") == (1, 0, 0)
    assert sessions.session_user(conn, config, b) is None


def test_invite_links_are_single_use_and_expire(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    token = links.mint_link(conn, config, "invite", "bob@example.com")
    assert links.link_info(conn, config, token) == ("invite", "bob@example.com")
    links.redeem(conn, config, token, PASSWORD)
    assert links.link_info(conn, config, token) is None
    with pytest.raises(AuthError, match="gone"):
        links.redeem(conn, config, token, PASSWORD)
    late = links.mint_link(conn, config, "invite", "carol@example.com")
    clock.advance(7 * DAY)
    assert links.link_info(conn, config, late) is None
    with pytest.raises(AuthError, match="gone"):
        links.redeem(conn, config, late, PASSWORD)


def test_a_new_link_revokes_the_earlier_one(conn: sqlite3.Connection, config: Config) -> None:
    first = links.mint_link(conn, config, "invite", "bob@example.com")
    second = links.mint_link(conn, config, "invite", "Bob@example.com")
    assert links.link_info(conn, config, first) is None
    assert links.link_info(conn, config, second) == ("invite", "bob@example.com")


def test_cannot_invite_an_existing_user_or_reset_a_missing_one(
    conn: sqlite3.Connection, config: Config
) -> None:
    make_user(conn, config)
    with pytest.raises(AuthError, match="exists"):
        links.mint_link(conn, config, "invite", "Alice@example.com")
    with pytest.raises(AuthError, match="no-user"):
        links.mint_link(conn, config, "reset", "nobody")


@pytest.mark.parametrize(
    "name", ["", "alice", "a b@example.com", "ál@example.com", "x" * 243 + "@example.com"]
)
def test_invites_name_an_email(conn: sqlite3.Connection, config: Config, name: str) -> None:
    with pytest.raises(AuthError, match="email"):
        links.mint_link(conn, config, "invite", name)


def test_an_invite_is_for_the_email_trimmed_and_lower_cased(
    conn: sqlite3.Connection, config: Config
) -> None:
    token = links.mint_link(conn, config, "invite", " Dana@Example.COM ")
    assert links.link_info(conn, config, token) == ("invite", "dana@example.com")
    assert links.redeem(conn, config, token, PASSWORD)
    assert logins.login(conn, config, "dana@example.com", PASSWORD)


def test_a_legacy_username_account_still_signs_in(conn: sqlite3.Connection, config: Config) -> None:
    """Accounts invited before invites took an email keep their name and their sign-in."""
    conn.execute(
        "INSERT INTO users (username, password_hash, created_at) VALUES ('john', ?, 0)",
        (passwords.hash_password(PASSWORD),),
    )
    assert logins.login(conn, config, "john", PASSWORD)
    assert links.link_info(conn, config, links.mint_link(conn, config, "reset", "john"))


def test_reset_sets_the_password_ends_sessions_and_unlocks(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    uid = make_user(conn, config)
    session = sessions.create_session(conn, config, uid)
    for _ in range(5):
        with pytest.raises(AuthError):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    token = links.mint_link(conn, config, "reset", "alice@example.com")
    assert links.link_info(conn, config, token) == ("reset", "alice@example.com")
    assert links.redeem(conn, config, token, "a brand new password").user_id == uid
    assert sessions.session_user(conn, config, session) is None
    assert logins.login(conn, config, "alice@example.com", "a brand new password").user_id == uid
    with pytest.raises(AuthError, match="invalid"):
        logins.login(conn, config, "alice@example.com", PASSWORD)


def test_reset_links_last_a_day(conn: sqlite3.Connection, config: Config, clock: Clock) -> None:
    make_user(conn, config)
    token = links.mint_link(conn, config, "reset", "alice@example.com")
    clock.advance(DAY - 1)
    assert links.link_info(conn, config, token) is not None
    clock.advance(1)
    assert links.link_info(conn, config, token) is None


@pytest.mark.parametrize("password", ["short", "x" * 9, "x" * 257])
def test_passwords_are_10_to_256_characters(
    conn: sqlite3.Connection, config: Config, password: str
) -> None:
    token = links.mint_link(conn, config, "invite", "bob@example.com")
    with pytest.raises(AuthError, match="password"):
        links.redeem(conn, config, token, password)
    assert links.link_info(conn, config, token) is not None  # a rejected password keeps the link


def test_a_name_taken_after_the_invite_was_minted(conn: sqlite3.Connection, config: Config) -> None:
    token = links.mint_link(conn, config, "invite", "bob@example.com")
    conn.execute(
        "INSERT INTO users (username, password_hash, created_at) VALUES ('BOB@example.com', 'h', 0)"
    )
    with pytest.raises(AuthError, match="exists"):
        links.redeem(conn, config, token, PASSWORD)
    assert links.link_info(conn, config, token) is not None  # rolled back, link still live


def meet_at_the_hash(monkeypatch: pytest.MonkeyPatch) -> None:
    """Hold two requests at the hash until both are there, so both have passed the checks before
    it, and only the checks under the write lock are left to stop one."""
    barrier = threading.Barrier(2)
    real = passwords.hash_password

    def hash_together(password: str) -> str:
        barrier.wait(timeout=10)
        return real(password)

    monkeypatch.setattr(auth, "hash_password", hash_together)


def test_two_redemptions_race_and_only_one_wins(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    token = links.mint_link(conn, config, "invite", "bob@example.com")
    second = connect(config.db_path)
    results: list[Any] = []
    meet_at_the_hash(monkeypatch)

    def go(c: sqlite3.Connection) -> None:
        try:
            results.append(links.redeem(c, config, token, PASSWORD).user_id)
        except AuthError as e:
            results.append(e.code)

    threads = [threading.Thread(target=go, args=(c,)) for c in (conn, second)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    second.close()
    assert sorted(map(str, results))[1] == "gone"
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 1


def test_a_lock_set_while_hashing_wins_over_a_correct_password(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Requests already waiting for the hasher when a lock lands must not slip past or clear it."""
    make_user(conn, config)
    real = passwords.verify_password
    locked = False

    def lock_meanwhile(password_hash: str, password: str) -> bool:
        nonlocal locked
        if not locked:
            locked = True  # five failures from this client finish while this request hashes
            for _ in range(5):
                with pytest.raises(AuthError, match="invalid"):
                    logins.login(conn, config, "alice@example.com", "wrong password!")
        return real(password_hash, password)

    monkeypatch.setattr(logins, "verify_password", lock_meanwhile)
    with pytest.raises(AuthError) as e:
        logins.login(conn, config, "alice@example.com", PASSWORD)
    assert (e.value.code, e.value.retry_after) == ("locked", 15 * 60)
    with pytest.raises(AuthError, match="locked"):
        logins.login(conn, config, "alice@example.com", "wrong password!")


def test_logins_beyond_the_queue_are_turned_away(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(passwords, "_WAITING", threading.BoundedSemaphore(1))
    assert passwords._WAITING.acquire(blocking=False)
    try:
        with pytest.raises(AuthError) as e:
            passwords.hash_password("pw")
        assert (e.value.code, e.value.retry_after) == ("busy", 1)
    finally:
        passwords._WAITING.release()


def test_a_login_that_waits_too_long_for_the_hasher_is_turned_away(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(passwords, "HASH_WAIT", 0.01)
    monkeypatch.setattr(passwords, "_HASHING", threading.Semaphore(0))  # someone else is hashing
    with pytest.raises(AuthError, match="busy"):
        passwords.verify_password("h", "pw")
    assert passwords._WAITING.acquire(blocking=False)  # the queue slot was given back
    passwords._WAITING.release()


# --- per-client lockout and hasher queue ------------------------------------------------------


@contextmanager
def from_client(key: str, vouched: bool = False) -> Iterator[None]:
    """Run as one client, the way app.py's middleware sets it for a request."""
    token = clients.CLIENT.set(clients.Client(key, vouched))
    try:
        yield
    finally:
        clients.CLIENT.reset(token)


def fail_five(conn: sqlite3.Connection, config: Config) -> None:
    for _ in range(5):
        with pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")


def test_failures_from_one_client_leave_the_account_usable_from_another(
    conn: sqlite3.Connection, config: Config
) -> None:
    uid = make_user(conn, config)
    with from_client("203.0.113.7"):
        fail_five(conn, config)
        with pytest.raises(AuthError, match="locked"):
            logins.login(conn, config, "alice@example.com", PASSWORD)
    with from_client("198.51.100.4"):
        assert logins.login(conn, config, "alice@example.com", PASSWORD).user_id == uid
    with from_client("203.0.113.7"), pytest.raises(AuthError, match="locked"):
        logins.login(conn, config, "alice@example.com", PASSWORD)  # still locked there


def test_a_success_clears_only_its_own_client(conn: sqlite3.Connection, config: Config) -> None:
    make_user(conn, config)
    with from_client("a"):
        for _ in range(4):
            with pytest.raises(AuthError, match="invalid"):
                logins.login(conn, config, "alice@example.com", "wrong password!")
    with from_client("b"):
        assert logins.login(conn, config, "alice@example.com", PASSWORD)
    with from_client("a"):
        with pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")
        with pytest.raises(AuthError, match="locked"):
            logins.login(conn, config, "alice@example.com", PASSWORD)


def test_a_reset_unlocks_every_client(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    for name in ("a", "b"):
        with from_client(name):
            fail_five(conn, config)
    token = links.mint_link(conn, config, "reset", "alice@example.com")
    links.redeem(conn, config, token, "a brand new password")
    for name in ("a", "b"):
        with from_client(name):
            assert (
                logins.login(conn, config, "alice@example.com", "a brand new password").user_id
                == uid
            )


def test_a_reset_link_does_nothing_while_the_account_is_disabled(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    make_user(conn, config)
    before = links.mint_link(conn, config, "reset", "alice@example.com")
    auth.set_disabled(conn, "alice@example.com", True)
    during = links.mint_link(conn, config, "reset", "alice@example.com")
    for token in (before, during):
        assert client.post("/api/invites/lookup", json={"token": token}).status_code == 410
        body = {"token": token, "password": "a brand new password"}
        r = client.post("/api/invites/redeem", json=body)
        assert (r.status_code, r.json()) == (410, {"error": "gone"})
        assert "set-cookie" not in r.headers
    # Enabled again: the old password still works, the link from before is gone for good, and the
    # one made for it since works.
    auth.set_disabled(conn, "alice@example.com", False)
    assert logins.login(conn, config, "alice@example.com", PASSWORD)
    assert links.link_info(conn, config, before) is None
    assert links.redeem(conn, config, during, "a brand new password")


def test_disabling_leaves_another_accounts_links_alone(
    conn: sqlite3.Connection, config: Config
) -> None:
    make_user(conn, config)
    make_user(conn, config, "bob@example.com")
    link = links.mint_link(conn, config, "reset", "bob@example.com")
    auth.set_disabled(conn, "alice@example.com", True)
    assert links.link_info(conn, config, link) is not None


def test_every_refusal_has_a_status() -> None:
    assert set(AUTH_STATUS) == set(get_args(identity.AuthCode))


def test_two_databases_keep_separate_lockouts(
    conn: sqlite3.Connection, config: Config, tmp_path: Path
) -> None:
    make_user(conn, config)
    fail_five(conn, config)
    other = replace(config, data_dir=tmp_path / "other")
    other.data_dir.mkdir()
    second = connect(other.db_path)
    migrate(second)
    make_user(second, other)
    assert logins.login(second, other, "alice@example.com", PASSWORD)
    second.close()


def test_the_failure_table_stays_bounded(
    conn: sqlite3.Connection, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(logins, "_FAILURES", {})  # the table is the process's, shared by tests
    monkeypatch.setattr(logins, "MAX_TRACKED", 3)
    make_user(conn, config)
    with from_client("old"):
        fail_five(conn, config)  # a lock that will have run out
    clock.advance(15 * 60 + 1)
    for name in ("a", "b", "c", "d"):
        with from_client(name), pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    tracked = [key[2] for key in logins._FAILURES if key[0] == str(config.db_path)]
    assert len(tracked) <= 3
    assert "old" not in tracked
    assert "d" in tracked  # the newest failure is always kept


class Blocking:
    """A hasher whose verify waits until the test lets it go."""

    def __init__(self) -> None:
        self.entered = threading.Event()
        self.release = threading.Event()

    def verify(self, password_hash: str, password: str) -> bool:
        self.entered.set()
        assert self.release.wait(5)
        return False

    def hash(self, password: str) -> str:
        return "h"


def hold_the_hasher(
    monkeypatch: pytest.MonkeyPatch, client: clients.Client
) -> tuple[Blocking, threading.Thread]:
    blocking = Blocking()
    monkeypatch.setattr(passwords, "HASHER", blocking)

    def run() -> None:
        clients.CLIENT.set(client)
        passwords.verify_password("h", "pw")

    holder = threading.Thread(target=run)
    holder.start()
    assert blocking.entered.wait(5)
    return blocking, holder


def test_a_vouched_client_holds_one_place_in_the_hasher_queue(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    blocking, holder = hold_the_hasher(monkeypatch, clients.Client("203.0.113.7", vouched=True))
    try:
        with from_client("203.0.113.7", vouched=True), pytest.raises(AuthError) as e:
            passwords.verify_password("h", "pw")
        assert (e.value.code, e.value.retry_after) == ("busy", 1)
        # Another client still queues, and gets its turn once the first is done.
        threading.Timer(0.05, blocking.release.set).start()
        with from_client("198.51.100.4", vouched=True):
            assert passwords.verify_password("h", "pw") is False
    finally:
        blocking.release.set()
        holder.join()
    with from_client("203.0.113.7", vouched=True):  # its place was given back
        assert passwords.verify_password("h", "pw") is False


def test_clients_known_only_by_the_peer_share_the_queue(monkeypatch: pytest.MonkeyPatch) -> None:
    """Behind a proxy with no client header, every request looks like the proxy: refusing a
    second one from it would let only one person sign in at a time."""
    blocking, holder = hold_the_hasher(monkeypatch, clients.Client("172.18.0.5", vouched=False))
    try:
        threading.Timer(0.05, blocking.release.set).start()
        with from_client("172.18.0.5"):
            assert passwords.verify_password("h", "pw") is False
    finally:
        blocking.release.set()
        holder.join()


PROXY = (ipaddress.ip_network("172.18.0.0/16"),)
CF = {"cf-connecting-ip": "203.0.113.7"}


@pytest.mark.parametrize(
    ("peer", "headers", "header", "trusted", "expected"),
    [
        ("172.18.0.5", {}, None, PROXY, clients.Client("172.18.0.5", False)),
        ("172.18.0.5", CF, None, PROXY, clients.Client("172.18.0.5", False)),
        ("172.18.0.5", CF, "CF-Connecting-IP", PROXY, clients.Client("203.0.113.7", True)),
        (
            "172.18.0.5",
            {"cf-connecting-ip": "2001:db8:1:2:3:4:5:6"},
            "CF-Connecting-IP",
            PROXY,
            clients.Client("2001:db8:1:2::/64", True),
        ),
        (
            "172.18.0.5",
            {"cf-connecting-ip": "::ffff:203.0.113.7"},
            "CF-Connecting-IP",
            PROXY,
            clients.Client("203.0.113.7", True),
        ),
        (
            "172.18.0.5",
            {"cf-connecting-ip": "nonsense"},
            "CF-Connecting-IP",
            PROXY,
            clients.Client("172.18.0.5", False),
        ),
        ("172.18.0.5", {}, "CF-Connecting-IP", PROXY, clients.Client("172.18.0.5", False)),
        # A peer outside the trusted proxies: anyone can send the header, so it counts as itself.
        ("192.168.2.50", CF, "CF-Connecting-IP", PROXY, clients.Client("192.168.2.50", False)),
        # An IPv4 peer written as IPv6 (a dual-stack socket) is still that IPv4 address.
        ("::ffff:172.18.0.5", CF, "CF-Connecting-IP", PROXY, clients.Client("203.0.113.7", True)),
        # No trusted proxies: the header is never honoured.
        ("172.18.0.5", CF, "CF-Connecting-IP", (), clients.Client("172.18.0.5", False)),
        ("testclient", CF, "CF-Connecting-IP", PROXY, clients.Client("testclient", False)),
        (None, {}, None, PROXY, clients.Client("unknown", False)),
    ],
)
def test_client_of(
    peer: str | None,
    headers: dict[str, str],
    header: str | None,
    trusted: tuple[ipaddress.IPv4Network, ...],
    expected: clients.Client,
) -> None:
    assert clients.client_of(peer, headers, header, trusted) == expected


def test_a_trusted_peer_without_the_header_is_logged_once(
    caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(clients, "_WARNED_NO_HEADER", False)
    with caplog.at_level(logging.WARNING, logger="tracker_api"):
        for _ in range(3):
            clients.client_of("172.18.0.5", {}, "CF-Connecting-IP", PROXY)
    warnings = [r for r in caplog.records if "CF-Connecting-IP" in r.getMessage()]
    assert len(warnings) == 1


def test_the_client_header_comes_from_the_environment() -> None:
    env = {"PUBLIC_ORIGIN": "https://tracker.example"}
    assert Config.from_env(env).client_ip_header is None
    assert Config.from_env({**env, "CLIENT_IP_HEADER": ""}).client_ip_header is None
    assert (
        Config.from_env({**env, "CLIENT_IP_HEADER": "CF-Connecting-IP"}).client_ip_header
        == "CF-Connecting-IP"
    )
    with pytest.raises(ValueError, match="CLIENT_IP_HEADER"):
        Config.from_env({**env, "CLIENT_IP_HEADER": "X Bad: header"})
    assert Config.from_env(env).trusted_proxies == ()
    assert Config.from_env(
        {**env, "TRUSTED_PROXIES": " 172.18.0.0/16 , 10.0.0.1 "}
    ).trusted_proxies == (
        ipaddress.ip_network("172.18.0.0/16"),
        ipaddress.ip_network("10.0.0.1/32"),
    )
    with pytest.raises(ValueError, match="TRUSTED_PROXIES"):
        Config.from_env({**env, "TRUSTED_PROXIES": "not-a-network"})
    assert Config.from_env(env).lockout_account_per_hour == 50
    assert Config.from_env({**env, "LOCKOUT_ACCOUNT_PER_HOUR": "80"}).lockout_account_per_hour == 80
    with pytest.raises(ValueError, match="LOCKOUT_ACCOUNT_PER_HOUR"):
        Config.from_env({**env, "LOCKOUT_ACCOUNT_PER_HOUR": "0"})


def test_http_lockout_follows_the_client_header(config: Config) -> None:
    trusting = replace(
        config,
        client_ip_header="CF-Connecting-IP",
        trusted_proxies=(ipaddress.ip_network("172.18.0.0/16"),),
    )
    app = create_app(trusting, run_backups=False)
    with TestClient(
        app, base_url=ORIGIN, headers={"Origin": ORIGIN}, client=("172.18.0.5", 50000)
    ) as http:
        sign_up = {"email": "alice@example.com", "password": PASSWORD}
        assert http.post("/api/auth/signup", json=sign_up).status_code == 200
        http.cookies.clear()
        wrong = {"username": "alice@example.com", "password": "wrong password!"}
        right = {"username": "alice@example.com", "password": PASSWORD}
        a = {"CF-Connecting-IP": "203.0.113.7"}
        for _ in range(5):
            assert http.post("/api/auth/login", json=wrong, headers=a).status_code == 401
        assert http.post("/api/auth/login", json=right, headers=a).status_code == 423
        b = {"CF-Connecting-IP": "198.51.100.4"}
        assert http.post("/api/auth/login", json=right, headers=b).status_code == 200


def test_http_ignores_the_header_from_an_untrusted_peer(config: Config) -> None:
    trusting = replace(
        config,
        client_ip_header="CF-Connecting-IP",
        trusted_proxies=(ipaddress.ip_network("172.18.0.0/16"),),
    )
    app = create_app(trusting, run_backups=False)
    with TestClient(
        app, base_url=ORIGIN, headers={"Origin": ORIGIN}, client=("192.168.2.50", 50000)
    ) as http:
        sign_up = {"email": "alice@example.com", "password": PASSWORD}
        assert http.post("/api/auth/signup", json=sign_up).status_code == 200
        http.cookies.clear()
        wrong = {"username": "alice@example.com", "password": "wrong password!"}
        for n in range(5):
            # A new claimed address every time still counts as the one peer.
            spoof = {"CF-Connecting-IP": f"203.0.113.{n}"}
            assert http.post("/api/auth/login", json=wrong, headers=spoof).status_code == 401
        right = {"username": "alice@example.com", "password": PASSWORD}
        spoof = {"CF-Connecting-IP": "198.51.100.4"}
        assert http.post("/api/auth/login", json=right, headers=spoof).status_code == 423


# --- a full table, and the account-wide budget ------------------------------------------------


def test_a_full_table_never_forgets_a_live_lock(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(logins, "_FAILURES", {})  # the table is the process's, shared by tests
    monkeypatch.setattr(logins, "MAX_TRACKED", 3)
    make_user(conn, config)
    with from_client("locked"):
        fail_five(conn, config)
    for name in ("b", "c", "d", "e"):  # each new failing client needs a place
        with from_client(name), pytest.raises(AuthError, match="invalid"):
            logins.login(conn, config, "alice@example.com", "wrong password!")
    with from_client("locked"), pytest.raises(AuthError, match="locked"):
        logins.login(conn, config, "alice@example.com", PASSWORD)


def test_a_table_full_of_live_locks_turns_new_clients_away_before_hashing(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(logins, "_FAILURES", {})  # the table is the process's, shared by tests
    monkeypatch.setattr(logins, "MAX_TRACKED", 2)
    uid = make_user(conn, config)
    for name in ("a", "b"):
        with from_client(name):
            fail_five(conn, config)
    hashed: list[str] = []
    real = passwords.verify_password

    def counting(password_hash: str, password: str) -> bool:
        hashed.append(password)
        return real(password_hash, password)

    monkeypatch.setattr(logins, "verify_password", counting)
    with from_client("c"), pytest.raises(AuthError) as e:
        logins.login(conn, config, "alice@example.com", "wrong password!")
    assert e.value.code == "busy"
    assert hashed == []
    # A client already in the table still gets its answer, and one that has signed in before
    # is never refused room for its own count.
    with from_client("a"), pytest.raises(AuthError, match="locked"):
        logins.login(conn, config, "alice@example.com", PASSWORD)
    assert uid


def test_a_known_client_still_counts_against_the_budget_when_the_table_is_full(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    budget = replace(config, lockout_account_per_hour=6)
    make_user(conn, budget)
    with from_client("owner"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD)
    monkeypatch.setattr(logins, "_FAILURES", {})  # the table is the process's, shared by tests
    monkeypatch.setattr(logins, "MAX_TRACKED", 1)
    with from_client("a"):
        fail_five(conn, budget)  # the table's one place is a live lock
    # The owner's failure finds no place of its own, but still spends the sixth of the budget.
    with from_client("owner"), pytest.raises(AuthError, match="invalid"):
        logins.login(conn, budget, "alice@example.com", "wrong password!")
    assert "owner" not in {key[2] for key in logins._FAILURES}
    with from_client("b"), pytest.raises(AuthError, match="locked"):
        logins.login(conn, budget, "alice@example.com", PASSWORD)  # the budget is spent


def test_known_clients_stay_bounded(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(logins, "_KNOWN", {})
    monkeypatch.setattr(logins, "_FAILURES", {})
    monkeypatch.setattr(logins, "MAX_TRACKED", 2)
    make_user(conn, config)
    for name in ("a", "b", "c", "a"):
        with from_client(name):
            assert logins.login(conn, config, "alice@example.com", PASSWORD)
    assert [key[2] for key in logins._KNOWN] == ["c", "a"]  # most recent last, oldest dropped


@pytest.fixture
def budget(config: Config) -> Config:
    return replace(config, lockout_account_per_hour=6)


def spend_budget(conn: sqlite3.Connection, config: Config) -> None:
    """Six failures from two clients, neither locked: the account's hour is spent."""
    for name, times in (("x1", 4), ("x2", 2)):
        with from_client(name):
            for _ in range(times):
                with pytest.raises(AuthError, match="invalid"):
                    logins.login(conn, config, "alice@example.com", "wrong password!")


def test_past_the_account_budget_a_new_client_is_refused(
    conn: sqlite3.Connection, budget: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_user(conn, budget)
    clock.advance(600)
    spend_budget(conn, budget)
    hashed: list[str] = []
    real = passwords.verify_password

    def counting(password_hash: str, password: str) -> bool:
        hashed.append(password)
        return real(password_hash, password)

    monkeypatch.setattr(logins, "verify_password", counting)
    with from_client("x3"), pytest.raises(AuthError) as e:
        logins.login(conn, budget, "alice@example.com", PASSWORD)  # even the right password
    assert (e.value.code, e.value.retry_after) == ("locked", 3600)
    assert hashed == []  # refused before the hash
    clock.advance(3600)
    with from_client("x3"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD)


def test_the_budget_holds_again_after_its_first_hour(
    conn: sqlite3.Connection, budget: Config, clock: Clock
) -> None:
    make_user(conn, budget)
    for _ in range(3):
        spend_budget(conn, budget)
        with from_client("x3"), pytest.raises(AuthError, match="locked"):
            logins.login(conn, budget, "alice@example.com", PASSWORD)
        clock.advance(3600)


def test_past_the_budget_a_client_that_signed_in_before_still_can(
    conn: sqlite3.Connection, budget: Config
) -> None:
    uid = make_user(conn, budget)
    with from_client("owner"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD).user_id == uid
    spend_budget(conn, budget)
    with from_client("owner"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD).user_id == uid
        # It keeps its own per-client limit.
        fail_five(conn, budget)
        with pytest.raises(AuthError, match="locked"):
            logins.login(conn, budget, "alice@example.com", PASSWORD)


def test_past_the_budget_a_browser_signed_in_to_the_account_still_can(
    conn: sqlite3.Connection, budget: Config
) -> None:
    """A restart forgets which clients signed in, but not the sessions: a browser that holds one
    for this account (the OAuth consent screen, signed in) is still let through."""
    uid = make_user(conn, budget)
    session = sessions.create_session(conn, budget, uid)
    other = make_user(conn, budget, "bob@example.com")
    others = sessions.create_session(conn, budget, other)
    spend_budget(conn, budget)
    with from_client("new"), with_session(others), pytest.raises(AuthError, match="locked"):
        logins.login(conn, budget, "alice@example.com", PASSWORD)
    lapsed = sessions.create_session(conn, budget, uid)
    conn.execute(
        "UPDATE sessions SET expires_at = ? WHERE token_hash = ?",
        (budget.clock(), identity.token_hash(lapsed)),
    )
    with from_client("new"), with_session(lapsed), pytest.raises(AuthError, match="locked"):
        logins.login(conn, budget, "alice@example.com", PASSWORD)
    with from_client("new"), with_session(session):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD).user_id == uid


def test_http_a_signed_in_browser_gets_past_a_spent_budget(budget: Config) -> None:
    """The cookie reaches the check: signed out, the same browser is refused."""
    app = create_app(budget, run_backups=False)
    headers = {"Origin": ORIGIN}
    right = {"username": "alice@example.com", "password": PASSWORD}
    with TestClient(app, base_url=ORIGIN, headers=headers, client=("10.0.0.1", 1)) as browser:
        sign_up = {"email": "alice@example.com", "password": PASSWORD}
        assert browser.post("/api/auth/signup", json=sign_up).status_code == 200
        wrong = right | {"password": "wrong password!"}
        for address in ("10.0.0.2", "10.0.0.3"):
            stranger = TestClient(app, base_url=ORIGIN, headers=headers, client=(address, 1))
            for _ in range(3):
                assert stranger.post("/api/auth/login", json=wrong).status_code == 401
        signed_out = TestClient(app, base_url=ORIGIN, headers=headers, client=("10.0.0.1", 1))
        assert signed_out.post("/api/auth/login", json=right).status_code == 423
        assert browser.post("/api/auth/login", json=right).status_code == 200


def test_a_reset_restores_the_budget(conn: sqlite3.Connection, budget: Config) -> None:
    uid = make_user(conn, budget)
    spend_budget(conn, budget)
    links.redeem(
        conn, budget, links.mint_link(conn, budget, "reset", "alice@example.com"), PASSWORD
    )
    with from_client("x3"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD).user_id == uid


def test_a_reset_forgets_which_clients_signed_in(conn: sqlite3.Connection, budget: Config) -> None:
    """A client that signed in with a stolen password must not keep its way past the budget."""
    make_user(conn, budget)
    with from_client("thief"):
        assert logins.login(conn, budget, "alice@example.com", PASSWORD)
    links.redeem(
        conn,
        budget,
        links.mint_link(conn, budget, "reset", "alice@example.com"),
        "a brand new password",
    )
    spend_budget(conn, budget)
    with from_client("thief"), pytest.raises(AuthError, match="locked"):
        logins.login(conn, budget, "alice@example.com", "a brand new password")


def test_the_budget_is_per_account(conn: sqlite3.Connection, budget: Config) -> None:
    make_user(conn, budget)
    bob = make_user(conn, budget, "bob@example.com")
    spend_budget(conn, budget)
    with from_client("x3"):
        assert logins.login(conn, budget, "bob@example.com", PASSWORD).user_id == bob


@contextmanager
def with_session(token: str) -> Iterator[None]:
    reset = clients.SESSION.set(token)
    try:
        yield
    finally:
        clients.SESSION.reset(reset)


# --- sign-up ------------------------------------------------------------------------------------


def test_signup_stores_the_email_lower_cased_and_signs_in_by_it(
    conn: sqlite3.Connection, config: Config
) -> None:
    uid = auth.signup(conn, config, "  Bob@Example.COM ", PASSWORD)
    row = conn.execute("SELECT username FROM users WHERE id = ?", (uid,)).fetchone()
    assert row["username"] == "bob@example.com"
    assert logins.login(conn, config, "bob@example.com", PASSWORD).user_id == uid
    assert logins.login(conn, config, "BOB@example.com", PASSWORD).user_id == uid


@pytest.mark.parametrize(
    "email",
    [
        "",
        "bob",
        "bob@",
        "@example.com",
        "bob@example",
        "bob@.com",
        "bob@example..com",
        "b ob@example.com",
        "bob@exa_mple.com",
        "a@b@example.com",
        "jö@example.com",  # Latin-1: a header could carry it, but the rule is ASCII
        "用户@example.com",  # beyond Latin-1: fetch cannot send it in X-Expected-User
        "a" * 243 + "@example.com",  # 255 characters
    ],
)
def test_signup_refuses_what_is_not_an_ascii_email(
    conn: sqlite3.Connection, config: Config, email: str
) -> None:
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, email, PASSWORD)
    assert e.value.code == "email"


def test_signup_accepts_a_254_character_email(conn: sqlite3.Connection, config: Config) -> None:
    email = "a" * 242 + "@example.com"
    assert len(email) == 254
    auth.signup(conn, config, email, PASSWORD)


@pytest.mark.parametrize("password", ["x" * 9, "x" * 257])
def test_signup_password_length(conn: sqlite3.Connection, config: Config, password: str) -> None:
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "bob@example.com", password)
    assert e.value.code == "password"


def test_signup_refuses_a_taken_email_in_any_case(conn: sqlite3.Connection, config: Config) -> None:
    auth.signup(conn, config, "bob@example.com", PASSWORD)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "Bob@Example.com", PASSWORD)
    assert e.value.code == "exists"


@pytest.mark.parametrize("max_users", [0, 1])
def test_signup_closes_at_max_users_counting_invited_accounts(
    conn: sqlite3.Connection, config: Config, max_users: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    config = replace(config, max_users=max_users)
    if max_users:
        make_user(conn, config)  # an invited account takes the one place
    hashed: list[str] = []

    def counting(password: str) -> str:
        hashed.append(password)
        return "h"

    monkeypatch.setattr(auth, "hash_password", counting)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "bob@example.com", PASSWORD)
    assert e.value.code == "closed"
    assert hashed == []  # refused before paying for a hash


def test_signup_allows_ten_an_hour(conn: sqlite3.Connection, config: Config, clock: Clock) -> None:
    for i in range(10):
        auth.signup(conn, config, f"u{i}@example.com", PASSWORD)
        clock.advance(60)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "late@example.com", PASSWORD)
    assert e.value.code == "too-many"
    assert e.value.retry_after == 3600 - 600  # until the first of the ten leaves the hour
    clock.advance(3600 - 600)
    auth.signup(conn, config, "late@example.com", PASSWORD)


def test_invited_accounts_do_not_count_towards_the_hourly_limit(
    conn: sqlite3.Connection, config: Config
) -> None:
    for i in range(10):
        make_user(conn, config, f"friend{i}@example.com")
    auth.signup(conn, config, "bob@example.com", PASSWORD)


def test_guests_do_not_count_towards_max_users(conn: sqlite3.Connection, config: Config) -> None:
    """Guests have caps of their own (docs/api.md §4), so a full demo never closes sign-up."""
    config = replace(config, max_users=1, guests_per_client_hour=10)
    with from_client("10.0.0.1"):
        for _ in range(3):
            guests.create_guest(conn, config)
    auth.signup(conn, config, "bob@example.com", PASSWORD)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "carol@example.com", PASSWORD)
    assert e.value.code == "closed"


def test_guests_do_not_count_towards_the_hourly_limit(
    conn: sqlite3.Connection, config: Config
) -> None:
    config = replace(config, signups_per_hour=1, guests_per_client_hour=10)
    with from_client("10.0.0.1"):
        for _ in range(5):
            guests.create_guest(conn, config)
    auth.signup(conn, config, "bob@example.com", PASSWORD)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "carol@example.com", PASSWORD)
    assert e.value.code == "too-many"


def test_a_guest_cannot_sign_in_and_the_attempt_does_not_crash(
    conn: sqlite3.Connection, config: Config
) -> None:
    with from_client("10.0.0.1"):
        uid = guests.create_guest(conn, config)
        (name,) = conn.execute("SELECT username FROM users WHERE id = ?", (uid,)).fetchone()
        for password in ("", PASSWORD, auth.GUEST_HASH):
            with pytest.raises(AuthError) as e:
                logins.login(conn, config, name, password)
            assert e.value.code == "invalid"


def test_parallel_signups_cannot_pass_the_cap(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    config = replace(config, max_users=1)
    second = connect(config.db_path)
    results: list[Any] = []
    meet_at_the_hash(monkeypatch)

    def go(c: sqlite3.Connection, email: str) -> None:
        try:
            results.append(auth.signup(c, config, email, PASSWORD))
        except AuthError as e:
            results.append(e.code)

    threads = [
        threading.Thread(target=go, args=(c, e))
        for c, e in ((conn, "a@example.com"), (second, "b@example.com"))
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    second.close()
    assert sorted(map(str, results))[1] == "closed"
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 1


def test_parallel_signups_for_one_email_make_one_account(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    second = connect(config.db_path)
    results: list[Any] = []
    meet_at_the_hash(monkeypatch)

    def go(c: sqlite3.Connection) -> None:
        try:
            results.append(auth.signup(c, config, "bob@example.com", PASSWORD))
        except AuthError as e:
            results.append(e.code)

    threads = [threading.Thread(target=go, args=(c,)) for c in (conn, second)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    second.close()
    assert sorted(map(str, results))[1] == "exists"
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 1


def test_a_signed_up_account_can_be_reset_but_not_invited(
    conn: sqlite3.Connection, config: Config
) -> None:
    auth.signup(conn, config, "bob@example.com", PASSWORD)
    token = links.mint_link(conn, config, "reset", "bob@example.com")
    assert links.link_info(conn, config, token) == ("reset", "bob@example.com")
    with pytest.raises(AuthError) as e:
        links.mint_link(conn, config, "invite", "BOB@example.com")
    assert e.value.code == "exists"


# --- API tokens ---------------------------------------------------------------------------------

TOKEN_RE = re.compile(r"trk_[A-Za-z0-9_-]{43}")


def _token_rows(conn: sqlite3.Connection, uid: int) -> int:
    return int(
        conn.execute("SELECT count(*) FROM api_tokens WHERE user_id = ?", (uid,)).fetchone()[0]
    )


def test_a_token_names_its_user_and_scope(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    read = api_tokens.create_token(conn, config, "Alice@example.com", "laptop", "read")
    write = api_tokens.create_token(conn, config, "alice@example.com", "agent", "write")
    assert TOKEN_RE.fullmatch(read) and TOKEN_RE.fullmatch(write) and read != write
    assert api_tokens.token_user(conn, config, read) == api_tokens.TokenUser(
        uid, "alice@example.com", "read"
    )
    assert api_tokens.token_user(conn, config, write) == api_tokens.TokenUser(
        uid, "alice@example.com", "write"
    )


def test_a_session_token_is_not_an_api_token(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    token = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    session = sessions.create_session(conn, config, uid)
    assert api_tokens.token_user(conn, config, session) is None
    assert sessions.session_user(conn, config, token) is None


@pytest.mark.parametrize(
    "bad",
    [
        "",
        "trk_",
        "not-a-token",
        "trk_" + "a" * 43,  # well formed, but nobody's
        "trk_" + "é" * 43,
        "trk_" + "\ud800" * 43,  # a lone surrogate cannot even be encoded
        "Bearer trk_" + "a" * 43,
        "x" * 100_000,
        None,
        43,
    ],
)
def test_a_bad_token_finds_nobody_and_never_raises(
    conn: sqlite3.Connection, config: Config, bad: Any
) -> None:
    make_user(conn, config)
    api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    assert api_tokens.token_user(conn, config, bad) is None


def test_a_changed_token_finds_nobody(conn: sqlite3.Connection, config: Config) -> None:
    make_user(conn, config)
    token = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    flipped = token[:-1] + ("A" if token[-1] != "A" else "B")
    assert api_tokens.token_user(conn, config, flipped) is None
    assert api_tokens.token_user(conn, config, token + "x") is None
    assert api_tokens.token_user(conn, config, token[:-1]) is None


def test_the_database_holds_no_plaintext_token(conn: sqlite3.Connection, config: Config) -> None:
    make_user(conn, config)
    token = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "write")
    api_tokens.token_user(conn, config, token)
    secret = token.removeprefix("trk_")[8:]  # all but the stored prefix
    dump = "\n".join(conn.iterdump())
    assert token not in dump and secret not in dump
    row = conn.execute("SELECT token_hash, prefix FROM api_tokens").fetchone()
    assert (row["token_hash"], row["prefix"]) == (identity.token_hash(token), token[4:12])


def test_a_disabled_account_s_tokens_stop_working(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    token = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    # Set the flag alone, as a row edited by hand would: the lookup itself must refuse.
    conn.execute("UPDATE users SET disabled = 1 WHERE id = ?", (uid,))
    assert api_tokens.token_user(conn, config, token) is None
    with pytest.raises(AuthError, match="disabled"):
        api_tokens.create_token(conn, config, "alice@example.com", "another", "read")
    conn.execute("UPDATE users SET disabled = 0 WHERE id = ?", (uid,))
    assert api_tokens.token_user(conn, config, token) is not None


def _reset(conn: sqlite3.Connection, config: Config) -> None:
    link = links.mint_link(conn, config, "reset", "alice@example.com")
    links.redeem(conn, config, link, "a brand new password")


def _mailed_reset(conn: sqlite3.Connection, config: Config) -> None:
    link = links.mint_link(conn, config, "reset", "alice@example.com", mailed=True)
    links.redeem(conn, config, link, "a brand new password")


def _disable(conn: sqlite3.Connection, config: Config) -> None:
    auth.set_disabled(conn, "alice@example.com", True)
    auth.set_disabled(conn, "alice@example.com", False)  # enabling again brings nothing back


def _revoke_sessions(conn: sqlite3.Connection, config: Config) -> None:
    assert auth.revoke_sessions(conn, "alice@example.com") == (1, 2, 0)


@pytest.mark.parametrize("action", [_reset, _mailed_reset, _disable, _revoke_sessions])
def test_a_reset_disable_or_revoke_sessions_kills_tokens_minted_before(
    conn: sqlite3.Connection, config: Config, action: Any
) -> None:
    uid = make_user(conn, config)
    other = make_user(conn, config, "bob@example.com")
    sessions.create_session(conn, config, uid)
    tokens = [
        api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read"),
        api_tokens.create_token(conn, config, "alice@example.com", "agent", "write"),
    ]
    bobs = api_tokens.create_token(conn, config, "bob@example.com", "laptop", "write")
    assert all(api_tokens.token_user(conn, config, t) is not None for t in tokens)
    action(conn, config)
    assert [api_tokens.token_user(conn, config, t) for t in tokens] == [None, None]
    assert _token_rows(conn, uid) == 0
    # Someone else's tokens are not touched.
    assert api_tokens.token_user(conn, config, bobs) == api_tokens.TokenUser(
        other, "bob@example.com", "write"
    )


def test_last_used_moves_at_most_once_a_day(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    make_user(conn, config)
    token = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    created = clock()

    def last_used() -> int | None:
        return api_tokens.list_tokens(conn, "alice@example.com")[0].last_used_at

    assert last_used() is None
    clock.advance(60)
    api_tokens.token_user(conn, config, token)
    assert last_used() == created + 60  # the first use is always written
    clock.advance(DAY)
    api_tokens.token_user(conn, config, token)
    assert last_used() == created + 60  # exactly a day later: not yet
    clock.advance(1)
    api_tokens.token_user(conn, config, token)
    assert last_used() == created + 60 + DAY + 1


def test_listing_tokens_shows_no_hash(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    make_user(conn, config)
    make_user(conn, config, "bob@example.com")
    assert api_tokens.list_tokens(conn, "alice@example.com") == []
    first = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    clock.advance(1)
    second = api_tokens.create_token(conn, config, "alice@example.com", "agent", "write")
    api_tokens.create_token(conn, config, "bob@example.com", "bob's", "read")
    listed = api_tokens.list_tokens(conn, "Alice@example.com")
    assert listed == [
        api_tokens.TokenInfo("laptop", first[4:12], "read", clock() - 1, None),
        api_tokens.TokenInfo("agent", second[4:12], "write", clock(), None),
    ]
    assert "token_hash" not in {f.name for f in fields(api_tokens.TokenInfo)}
    with pytest.raises(AuthError, match="no-user"):
        api_tokens.list_tokens(conn, "nobody")


def test_revoking_one_token_by_its_prefix(conn: sqlite3.Connection, config: Config) -> None:
    make_user(conn, config)
    make_user(conn, config, "bob@example.com")
    keep = api_tokens.create_token(conn, config, "alice@example.com", "laptop", "read")
    drop = api_tokens.create_token(conn, config, "alice@example.com", "agent", "write")
    bobs = api_tokens.create_token(conn, config, "bob@example.com", "laptop", "read")
    # Another account's prefix, a part of one, the whole token and nothing name none of hers.
    for wrong in (bobs[4:12], drop[4:10], drop, ""):
        with pytest.raises(AuthError, match="no-token"):
            api_tokens.revoke_token(conn, "alice@example.com", wrong)
    revoked = api_tokens.revoke_token(conn, "alice@example.com", drop[4:12])
    assert (revoked.name, revoked.prefix, revoked.scope) == ("agent", drop[4:12], "write")
    assert api_tokens.token_user(conn, config, drop) is None
    assert api_tokens.token_user(conn, config, keep) is not None
    assert api_tokens.token_user(conn, config, bobs) is not None
    # The prefix with `trk_` in front works too.
    api_tokens.revoke_token(conn, "alice@example.com", keep[:12])
    assert api_tokens.token_user(conn, config, keep) is None
    with pytest.raises(AuthError, match="no-user"):
        api_tokens.revoke_token(conn, "nobody", "abcdefgh")


def test_revoking_every_token(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_user(conn, config)
    session = sessions.create_session(conn, config, uid)
    for name in ("a", "b", "c"):
        api_tokens.create_token(conn, config, "alice@example.com", name, "read")
    assert api_tokens.revoke_tokens(conn, "alice@example.com") == 3
    assert api_tokens.revoke_tokens(conn, "alice@example.com") == 0
    assert _token_rows(conn, uid) == 0
    assert sessions.session_user(conn, config, session) is not None  # sessions are left alone
    with pytest.raises(AuthError, match="no-user"):
        api_tokens.revoke_tokens(conn, "nobody")


def test_a_prefix_the_account_already_has_is_drawn_again(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_user(conn, config)
    draws = iter(["a" * 8 + "x" * 35, "a" * 8 + "y" * 35, "b" * 8 + "z" * 35])
    monkeypatch.setattr("tracker_api.api_tokens.secrets.token_urlsafe", lambda n: next(draws))
    first = api_tokens.create_token(conn, config, "alice@example.com", "one", "read")
    second = api_tokens.create_token(conn, config, "alice@example.com", "two", "read")
    # The second draw had the first's prefix, so it was drawn again: a prefix names one token.
    assert (first, second) == ("trk_" + "a" * 8 + "x" * 35, "trk_" + "b" * 8 + "z" * 35)
    assert [t.prefix for t in api_tokens.list_tokens(conn, "alice@example.com")] == [
        "a" * 8,
        "b" * 8,
    ]


@pytest.mark.parametrize("name", ["", "   ", "x" * 65, "two\nlines", "bell\a"])
def test_a_token_name_is_1_to_64_printable_characters(
    conn: sqlite3.Connection, config: Config, name: str
) -> None:
    make_user(conn, config)
    with pytest.raises(AuthError, match="token-name"):
        api_tokens.create_token(conn, config, "alice@example.com", name, "read")


def test_a_token_name_is_trimmed_and_needs_an_account(
    conn: sqlite3.Connection, config: Config
) -> None:
    make_user(conn, config)
    api_tokens.create_token(conn, config, "alice@example.com", "  " + "x" * 64 + " ", "read")
    assert api_tokens.list_tokens(conn, "alice@example.com")[0].name == "x" * 64
    with pytest.raises(AuthError, match="no-user"):
        api_tokens.create_token(conn, config, "nobody", "laptop", "read")
