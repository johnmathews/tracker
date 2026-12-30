"""Guest accounts (docs/api.md §4): the visitor demo's short-lived accounts, their caps apart
from sign-up's, and sessions that end with the account."""

import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import replace
from datetime import timedelta

import httpx2
import pytest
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
    seed,
    sessions,
)
from tracker_api.app import create_app
from tracker_api.config import Config
from tracker_api.identity import AuthError

from .conftest import ORIGIN, Clock, RecordingMailer

DAY = 86_400
HOUR = 3600
PASSWORD = "correct horse battery"
GUEST_NAME = re.compile(r"guest-[A-Za-z0-9_-]{16}")


@contextmanager
def app_client(config: Config) -> Iterator[TestClient]:
    with TestClient(
        create_app(config, run_backups=False), base_url=ORIGIN, headers={"Origin": ORIGIN}
    ) as c:
        yield c


@contextmanager
def from_client(key: str) -> Iterator[None]:
    """Run as one client, the way app.py's middleware sets it for a request."""
    token = clients.CLIENT.set(clients.Client(key, vouched=False))
    try:
        yield
    finally:
        clients.CLIENT.reset(token)


def start_demo(client: TestClient) -> dict[str, object]:
    r = client.post("/api/auth/guest", json={})
    assert r.status_code == 201, r.text
    body: dict[str, object] = r.json()
    return body


def guest_row(conn: sqlite3.Connection, username: str) -> sqlite3.Row:
    row: sqlite3.Row = conn.execute(
        "SELECT * FROM users WHERE username = ?", (username,)
    ).fetchone()
    return row


def max_age(set_cookie: str) -> int:
    found = re.search(r"Max-Age=(\d+)", set_cookie, re.IGNORECASE)
    assert found is not None, set_cookie
    return int(found.group(1))


# --- configuration ------------------------------------------------------------------------------


def test_guest_caps_default_to_twenty_live_and_three_an_hour_per_client() -> None:
    config = Config.from_env({"PUBLIC_ORIGIN": ORIGIN})
    assert (config.max_guests, config.guests_per_client_hour, config.guest_hours) == (20, 3, 24)


def test_guest_caps_come_from_the_environment() -> None:
    env = {"PUBLIC_ORIGIN": ORIGIN, "MAX_GUESTS": "0", "GUESTS_PER_CLIENT_HOUR": "7"}
    config = Config.from_env(env)
    assert (config.max_guests, config.guests_per_client_hour) == (0, 7)


@pytest.mark.parametrize(
    ("name", "value"),
    [("MAX_GUESTS", "-1"), ("MAX_GUESTS", "lots"), ("GUESTS_PER_CLIENT_HOUR", "0")],
)
def test_bad_guest_caps_stop_the_api(name: str, value: str) -> None:
    with pytest.raises(ValueError, match=name):
        Config.from_env({"PUBLIC_ORIGIN": ORIGIN, name: value})


# --- creating a guest ---------------------------------------------------------------------------


def test_a_visitor_gets_a_filled_guest_account_for_24_hours(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    now = config.clock()
    r = client.post("/api/auth/guest", json={})
    assert r.status_code == 201, r.text
    body = r.json()
    assert set(body) == {"username", "guest"}
    assert GUEST_NAME.fullmatch(body["username"])
    assert body["guest"] == {"until": now + 24 * HOUR}
    # The session cookie ends with the account, not 90 days on.
    assert config.cookie_name in r.cookies
    assert max_age(r.headers["set-cookie"]) == 24 * HOUR
    # The three demo trackers, marked, and the 5x5 run in its fourth week.
    trackers = client.get("/api/trackers").json()["trackers"]
    assert {t["id"] for t in trackers} == {"exercise", "cardio", "diet", seed.DEMO_RUN}
    uid = guest_row(conn, body["username"])["id"]
    for section in ("exercise", "cardio", "diet"):
        marked = conn.execute(
            "SELECT count(*) FROM ticks WHERE user_id = ? AND section = ? AND days > 0",
            (uid, section),
        ).fetchone()[0]
        assert marked > 0, section
    run = client.get(f"/api/runs/{seed.DEMO_RUN}").json()
    assert (run["status"], run["week"]) == ("running", 4)
    assert client.get("/api/auth/me").json() == body


def test_a_guest_row_holds_its_end_and_client_and_no_usable_password(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    body = start_demo(client)
    row = guest_row(conn, str(body["username"]))
    assert row["guest_until"] == config.clock() + 24 * HOUR
    assert row["guest_client"] == "testclient"  # TestClient's peer, as lockout counts it
    assert row["password_hash"] == auth.GUEST_HASH
    assert passwords.verify_password(auth.GUEST_HASH, "") is False
    assert passwords.verify_password(auth.GUEST_HASH, PASSWORD) is False
    assert (row["admin"], row["ask"], row["email_confirmed_at"]) == (0, 0, None)


def test_nobody_signs_in_to_a_guest_with_a_password(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    name = str(start_demo(client)["username"])
    with pytest.raises(AuthError) as e:
        logins.login(conn, config, name, "anything at all")
    assert e.value.code == "invalid"
    r = client.post("/api/auth/login", json={"username": name, "password": auth.GUEST_HASH})
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})


def test_each_guest_is_its_own_account(client: TestClient, conn: sqlite3.Connection) -> None:
    first = start_demo(client)["username"]
    second = start_demo(client)["username"]
    assert first != second
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 2


def test_a_guest_needs_the_origin_like_every_write(config: Config) -> None:
    with TestClient(create_app(config, run_backups=False), base_url=ORIGIN) as c:
        r = c.post("/api/auth/guest", json={}, headers={"Origin": "https://evil.example"})
    assert (r.status_code, r.json()) == (403, {"error": "origin"})


def test_a_failed_seed_leaves_no_guest(
    client: TestClient, conn: sqlite3.Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Creation, the seed and the session are one transaction (F12)."""

    def broken(*_: object, **__: object) -> None:
        raise RuntimeError("seed failed")

    monkeypatch.setattr(seed, "_seed_programme", broken)
    with pytest.raises(RuntimeError, match="seed failed"):
        client.post("/api/auth/guest", json={})
    for table in ("users", "sessions", "trackers", "plans", "ticks", "item_details", "settings"):
        assert conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0, table  # noqa: S608


def test_making_a_guest_leaves_the_shared_library_alone(
    client: TestClient, conn: sqlite3.Connection
) -> None:
    assert conn.execute("SELECT count(*) FROM shared_programmes").fetchone()[0] == 0
    start_demo(client)
    assert conn.execute("SELECT count(*) FROM shared_programmes").fetchone()[0] == 0


# --- the caps -----------------------------------------------------------------------------------


def test_the_demo_is_off_at_max_guests_zero(config: Config, conn: sqlite3.Connection) -> None:
    with app_client(replace(config, max_guests=0)) as c:
        r = c.post("/api/auth/guest", json={})
        assert (r.status_code, r.json()) == (403, {"error": "demo-off"})
        assert "retry-after" not in r.headers
        assert c.get("/api/auth/options").json()["demo"] is False
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 0


def test_options_say_the_demo_is_on(client: TestClient) -> None:
    assert client.get("/api/auth/options").json()["demo"] is True


def test_the_twenty_first_live_guest_is_refused_and_sign_up_still_works(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    # Sign-up's own caps at their tightest: guests must count towards neither.
    config = replace(config, guests_per_client_hour=100, max_users=1, signups_per_hour=1)
    first_until = clock.now + 24 * HOUR
    for i in range(20):
        with from_client(f"10.0.0.{i}"):
            guests.create_guest(conn, config)
        clock.advance(60)
    with app_client(config) as c:
        r = c.post("/api/auth/guest", json={})
        wait = first_until - clock.now
        assert (r.status_code, r.json()) == (403, {"error": "demo-full", "retryAfter": wait})
        assert r.headers["retry-after"] == str(wait)
        r = c.post("/api/auth/signup", json={"email": "real@example.com", "password": PASSWORD})
        assert r.status_code == 200, r.text
        assert "guest" not in r.json()
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 21


def test_an_expired_guest_frees_its_place_before_any_sweep(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    config = replace(config, max_guests=1)
    with from_client("10.0.0.1"):
        guests.create_guest(conn, config)
    with pytest.raises(AuthError) as e, from_client("10.0.0.2"):
        guests.create_guest(conn, config)
    assert e.value.code == "demo-full"
    clock.advance(24 * HOUR)
    with from_client("10.0.0.2"):
        guests.create_guest(conn, config)


def test_a_fourth_guest_from_one_client_in_an_hour_is_refused(
    client: TestClient, conn: sqlite3.Connection, clock: Clock, config: Config
) -> None:
    for _ in range(3):
        start_demo(client)
        clock.advance(60)
    r = client.post("/api/auth/guest", json={})
    assert (r.status_code, r.json()) == (429, {"error": "too-many", "retryAfter": HOUR - 180})
    assert r.headers["retry-after"] == str(HOUR - 180)
    # Another client is not held up.
    with from_client("192.0.2.7"):
        guests.create_guest(conn, config)
    # Once the first leaves the hour, the client may make one more.
    clock.advance(HOUR - 180)
    start_demo(client)


def test_signing_out_gives_no_place_back_in_the_clients_hour(
    client: TestClient, clock: Clock
) -> None:
    """A guest counts in its client's hour from when it was made, deleted or not: otherwise a
    loop of Try the demo and sign out would never reach the limit."""
    for _ in range(3):
        start_demo(client)
        assert client.post("/api/auth/logout", json={}).status_code == 204
        clock.advance(60)
    r = client.post("/api/auth/guest", json={})
    assert (r.status_code, r.json()["error"]) == (429, "too-many")


def test_guests_from_no_known_client_share_one_hour(
    conn: sqlite3.Connection, config: Config
) -> None:
    for _ in range(3):
        guests.create_guest(conn, config)
    with pytest.raises(AuthError) as e:
        guests.create_guest(conn, config)
    assert e.value.code == "too-many"


def test_parallel_guests_cannot_pass_the_cap(conn: sqlite3.Connection, config: Config) -> None:
    """The cap is checked again under the write lock: a guest made after the first check, by
    another request, counts."""
    config = replace(config, max_guests=1)
    real = guests._guest_refusal
    calls: list[int] = []

    def racing(c: sqlite3.Connection, cfg: Config, now: int, key: str | None) -> AuthError | None:
        calls.append(now)
        if len(calls) == 1:
            refusal = real(c, cfg, now, key)
            # Another request takes the place between the first check and the write lock.
            c.execute(
                "INSERT INTO users (username, password_hash, created_at, guest_until)"
                " VALUES ('guest-other', ?, ?, ?)",
                (auth.GUEST_HASH, now, now + DAY),
            )
            return refusal
        return real(c, cfg, now, key)

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(guests, "_guest_refusal", racing)
        with pytest.raises(AuthError) as e, from_client("10.0.0.1"):
            guests.create_guest(conn, config)
    assert e.value.code == "demo-full"
    assert len(calls) == 2
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 1


# --- sessions -----------------------------------------------------------------------------------


def test_an_expired_guests_cookie_gets_401_before_any_sweep(
    client: TestClient, conn: sqlite3.Connection, clock: Clock
) -> None:
    name = str(start_demo(client)["username"])
    clock.advance(24 * HOUR - 1)
    assert client.get("/api/auth/me").status_code == 200
    clock.advance(1)
    r = client.get("/api/auth/me")
    assert (r.status_code, r.json()) == (401, {"error": "auth"})
    # The account is still there: only the session ended.
    assert guest_row(conn, name) is not None


def test_a_guest_session_ends_at_guest_until(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    name = str(start_demo(client)["username"])
    row = guest_row(conn, name)
    (expires,) = conn.execute(
        "SELECT expires_at FROM sessions WHERE user_id = ?", (row["id"],)
    ).fetchone()
    assert expires == row["guest_until"]


def test_a_guest_session_never_slides_past_guest_until(
    client: TestClient, conn: sqlite3.Connection, clock: Clock
) -> None:
    name = str(start_demo(client)["username"])
    row = guest_row(conn, name)
    # A session last refreshed over a day ago slides on its next use, but not past the guest.
    conn.execute(
        "UPDATE sessions SET last_seen = last_seen - 2 * 86400 WHERE user_id = ?", (row["id"],)
    )
    clock.advance(12 * HOUR)
    r = client.get("/api/auth/me")
    assert r.status_code == 200
    assert max_age(r.headers["set-cookie"]) == 12 * HOUR
    (expires,) = conn.execute(
        "SELECT expires_at FROM sessions WHERE user_id = ?", (row["id"],)
    ).fetchone()
    assert expires == row["guest_until"]


def test_session_user_names_a_guests_end_and_refuses_it_after(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    with from_client("10.0.0.1"):
        uid = guests.create_guest(conn, config)
    token = sessions.create_session(conn, config, uid)
    # Even a session row that outlives the guest (as one made before the cap would) ends.
    conn.execute("UPDATE sessions SET expires_at = expires_at + 90 * 86400")
    user = sessions.session_user(conn, config, token)
    assert user is not None and user.guest_until == clock.now + 24 * HOUR
    clock.advance(24 * HOUR)
    assert sessions.session_user(conn, config, token) is None
    assert conn.execute("SELECT count(*) FROM sessions").fetchone()[0] == 0


def test_a_members_account_has_no_guest_key(client: TestClient) -> None:
    r = client.post("/api/auth/signup", json={"email": "m@example.com", "password": PASSWORD})
    assert "guest" not in r.json()
    assert "guest" not in client.get("/api/auth/me").json()


def test_a_members_session_user_has_no_guest_end(conn: sqlite3.Connection, config: Config) -> None:
    uid = auth.signup(conn, config, "m@example.com", PASSWORD)
    user = sessions.session_user(conn, config, sessions.create_session(conn, config, uid))
    assert user is not None and user.guest_until is None


def test_a_guests_demo_weeks_end_this_week(client: TestClient, config: Config) -> None:
    start_demo(client)
    weeks = sorted(client.get("/api/state").json()["sections"]["exercise"]["plans"])
    assert weeks[-1] == config.this_week()
    monday = config.today() - timedelta(days=config.today().weekday())
    assert weeks[0] == (monday - timedelta(weeks=2)).isoformat()


# --- deleting guests (docs/api.md §4) -----------------------------------------------------------


def owned_rows(conn: sqlite3.Connection, uid: int) -> dict[str, int]:
    """How many rows each table with a `user_id` holds for the account."""
    counts: dict[str, int] = {}
    for (table,) in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall():
        names = [c[1] for c in conn.execute(f"PRAGMA table_info({table})")]
        if "user_id" in names:
            sql = f"SELECT count(*) FROM {table} WHERE user_id = ?"  # noqa: S608
            counts[table] = conn.execute(sql, (uid,)).fetchone()[0]
    return counts


def make_guest(conn: sqlite3.Connection, config: Config, key: str = "10.0.0.1") -> int:
    with from_client(key):
        return guests.create_guest(conn, config)


def name_of(conn: sqlite3.Connection, uid: int) -> str:
    (name,) = conn.execute("SELECT username FROM users WHERE id = ?", (uid,)).fetchone()
    return str(name)


def user_ids(conn: sqlite3.Connection) -> set[int]:
    return {r[0] for r in conn.execute("SELECT id FROM users")}


def test_a_guests_sign_out_deletes_the_account_and_all_its_rows(
    client: TestClient, conn: sqlite3.Connection
) -> None:
    uid = guest_row(conn, str(start_demo(client)["username"]))["id"]
    before = owned_rows(conn, uid)
    assert before["sessions"] == 1 and before["ticks"] > 0 and before["programme_runs"] == 1
    r = client.post("/api/auth/logout", json={})
    assert r.status_code == 204
    assert user_ids(conn) == set()
    assert set(owned_rows(conn, uid).values()) == {0}
    assert client.get("/api/auth/me").status_code == 401


def test_a_sign_out_racing_a_keep_ends_the_session_and_deletes_nothing(
    client: TestClient, conn: sqlite3.Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Another tab keeps the account between the sign-out's read of the session and the delete:
    the account is a member now, so it stays, and this sign-out ends its session as a member's."""
    uid = guest_row(conn, str(start_demo(client)["username"]))["id"]
    real = auth.delete_account

    def kept_meanwhile(c: sqlite3.Connection, cfg: Config, user_id: int) -> None:
        c.execute("UPDATE users SET guest_until = NULL WHERE id = ?", (user_id,))
        real(c, cfg, user_id)

    monkeypatch.setattr(auth, "delete_account", kept_meanwhile)
    r = client.post("/api/auth/logout", json={})
    assert r.status_code == 204
    assert "max-age=0" in r.headers["set-cookie"].lower()
    assert user_ids(conn) == {uid}
    assert owned_rows(conn, uid)["sessions"] == 0


def test_a_members_sign_out_deletes_nothing(client: TestClient, conn: sqlite3.Connection) -> None:
    r = client.post("/api/auth/signup", json={"email": "m@example.com", "password": PASSWORD})
    assert r.status_code == 200
    (uid,) = user_ids(conn)
    client.post("/api/trackers", json={"name": "Mine", "kind": "strength"})
    trackers = owned_rows(conn, uid)["trackers"]
    assert trackers > 0
    assert client.post("/api/auth/logout", json={}).status_code == 204
    assert user_ids(conn) == {uid}
    rows = owned_rows(conn, uid)
    assert (rows["sessions"], rows["trackers"]) == (0, trackers)


def test_delete_account_refuses_a_member_and_deletes_nothing(
    conn: sqlite3.Connection, config: Config
) -> None:
    uid = auth.signup(conn, config, "m@example.com", PASSWORD)
    with pytest.raises(AuthError) as e:
        auth.delete_account(conn, config, uid)
    assert e.value.code == "not-guest"
    assert user_ids(conn) == {uid}


def test_delete_account_deletes_a_guest(conn: sqlite3.Connection, config: Config) -> None:
    auth.delete_account(conn, config, make_guest(conn, config))
    assert user_ids(conn) == set()


def test_one_sweep_deletes_an_ended_guest_and_leaves_members_and_live_guests(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    """A member made the same second as the ended guest stays: only `guest_until` decides."""
    member = auth.signup(conn, config, "m@example.com", PASSWORD)
    make_guest(conn, config)
    clock.advance(12 * HOUR)
    live = make_guest(conn, config)
    clock.advance(12 * HOUR - 1)
    assert logins.delete_guests(conn, config, clock.now) == 0
    clock.advance(1)
    assert logins.delete_guests(conn, config, clock.now) == 1
    assert user_ids(conn) == {member, live}
    assert logins.delete_guests(conn, config, clock.now) == 0


def test_a_sweep_logs_how_many_it_deleted_and_no_names(
    conn: sqlite3.Connection, config: Config, clock: Clock, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level("INFO", logger="tracker_api")
    names = [name_of(conn, make_guest(conn, config, f"10.0.0.{i}")) for i in range(2)]
    clock.advance(24 * HOUR)
    logins.delete_guests(conn, config, clock.now)
    assert [r.getMessage() for r in caplog.records] == ["ended guests deleted: 2"]
    assert not any(n in caplog.text for n in names)
    caplog.clear()
    logins.delete_guests(conn, config, clock.now)
    assert caplog.records == []


def test_making_a_guest_sweeps_ended_ones(
    client: TestClient, conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    make_guest(conn, config)
    clock.advance(24 * HOUR)
    name = str(start_demo(client)["username"])
    assert user_ids(conn) == {guest_row(conn, name)["id"]}


def test_signing_in_sweeps_ended_guests(
    client: TestClient, conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    member = auth.signup(conn, config, "m@example.com", PASSWORD)
    make_guest(conn, config)
    clock.advance(24 * HOUR)
    r = client.post("/api/auth/login", json={"username": "m@example.com", "password": PASSWORD})
    assert r.status_code == 200
    assert user_ids(conn) == {member}


@pytest.mark.parametrize("how", ["sweep", "sign-out"])
def test_a_deleted_guests_id_reused_carries_no_lockout(
    conn: sqlite3.Connection, config: Config, clock: Clock, how: str
) -> None:
    """F5: SQLite gives the next account a deleted one's id, and lockout is kept by id."""
    uid = make_guest(conn, config)
    name = name_of(conn, uid)
    with from_client("10.0.0.9"):
        for _ in range(config.lockout_attempts):
            with pytest.raises(AuthError):
                logins.login(conn, config, name, "a wrong password")
        with pytest.raises(AuthError) as e:
            logins.login(conn, config, name, "a wrong password")
        assert e.value.code == "locked"
    if how == "sweep":
        clock.advance(24 * HOUR)
        assert logins.delete_guests(conn, config, clock.now) == 1
    else:
        auth.delete_account(conn, config, uid)
    assert auth.signup(conn, config, "new@example.com", PASSWORD) == uid
    with from_client("10.0.0.9"):
        assert logins.login(conn, config, "new@example.com", PASSWORD).user_id == uid


# --- what a guest can't do (docs/api.md §4) -----------------------------------------------------

JSON = {"Content-Type": "application/json"}
# The member-only routes, and a request a member's account answers without a 403.
MEMBER_ONLY = [
    ("GET", "/api/tokens", None, 200),
    ("POST", "/api/tokens", {"name": "laptop", "scope": "read"}, 201),
    ("DELETE", "/api/tokens/abcdefgh", None, 404),
    ("POST", "/api/import", "EXPORT", 200),
    ("POST", "/api/auth/confirm/resend", {}, 503),  # mail is off
    ("POST", "/api/auth/confirm", {"token": "not-a-link"}, 410),
]


def send(client: TestClient, method: str, path: str, body: object) -> httpx2.Response:
    if body == "EXPORT":
        body = client.get("/api/export").json()
    if body is None:
        return client.request(method, path, headers=JSON)
    return client.request(method, path, json=body)


@pytest.mark.parametrize(("method", "path", "body", "_"), MEMBER_ONLY)
def test_a_guest_gets_403_guest_from_member_only_routes(
    client: TestClient, conn: sqlite3.Connection, method: str, path: str, body: object, _: int
) -> None:
    start_demo(client)
    r = send(client, method, path, body)
    assert (r.status_code, r.json()) == (403, {"error": "guest"})
    assert conn.execute("SELECT count(*) FROM api_tokens").fetchone()[0] == 0


@pytest.mark.parametrize(("method", "path", "body", "status"), MEMBER_ONLY)
def test_a_member_gets_the_member_only_routes_as_before(
    client: TestClient, method: str, path: str, body: object, status: int
) -> None:
    r = client.post("/api/auth/signup", json={"email": "m@example.com", "password": PASSWORD})
    assert r.status_code == 200
    assert send(client, method, path, body).status_code == status


def test_a_guest_gets_403_guest_from_resend_with_mail_on(
    mail_client: TestClient, mailer: RecordingMailer
) -> None:
    start_demo(mail_client)
    r = mail_client.post("/api/auth/confirm/resend", json={})
    assert (r.status_code, r.json()) == (403, {"error": "guest"})
    assert mailer.sent == []


def test_a_live_guest_session_cannot_use_a_confirm_link_and_the_link_stays(
    client: TestClient, conn: sqlite3.Connection, config: Config
) -> None:
    uid = auth.signup(conn, config, "m@example.com", PASSWORD)
    link = links.mint_confirmation(conn, config, uid)
    start_demo(client)
    r = client.post("/api/auth/confirm", json={"token": link})
    assert (r.status_code, r.json()) == (403, {"error": "guest"})
    assert links.confirmed(conn, uid) is False
    # Signed out, the same link works, as it does on any device.
    client.cookies.clear()
    r = client.post("/api/auth/confirm", json={"token": link})
    assert r.status_code == 200 and r.json()["username"] == "m@example.com"


def test_an_ended_guests_cookie_does_not_stop_a_confirm_link(
    client: TestClient, conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    start_demo(client)
    clock.advance(24 * HOUR)
    uid = auth.signup(conn, config, "m@example.com", PASSWORD)
    link = links.mint_confirmation(conn, config, uid)
    assert client.post("/api/auth/confirm", json={"token": link}).status_code == 200


def test_a_guest_can_export(client: TestClient) -> None:
    start_demo(client)
    r = client.get("/api/export")
    assert r.status_code == 200
    assert len(r.json()["trackers"]) == 4


def test_no_token_is_made_for_a_guest(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_guest(conn, config)
    with pytest.raises(identity.AuthError) as e:
        api_tokens.create_token(conn, config, name_of(conn, uid), "agent", "write")
    assert e.value.code == "guest"
    assert conn.execute("SELECT count(*) FROM api_tokens").fetchone()[0] == 0


def test_a_token_on_a_guests_account_is_refused(conn: sqlite3.Connection, config: Config) -> None:
    """Belt and braces: a token that somehow sits on a guest's account never works."""
    uid = make_guest(conn, config)
    conn.execute("UPDATE users SET guest_until = NULL WHERE id = ?", (uid,))
    token = api_tokens.create_token(conn, config, name_of(conn, uid), "agent", "write")
    assert api_tokens.token_user(conn, config, token) is not None
    conn.execute("UPDATE users SET guest_until = ? WHERE id = ?", (config.clock() + 3600, uid))
    assert api_tokens.token_user(conn, config, token) is None


def test_a_guest_never_asks_whatever_the_flag(config: Config, conn: sqlite3.Connection) -> None:
    from anthropic import AsyncAnthropic

    ask_config = replace(config, anthropic_api_key="sk-test")
    app = create_app(ask_config, run_backups=False, ask_client=AsyncAnthropic(api_key="sk-test"))
    with TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN}) as c:
        name = str(start_demo(c)["username"])
        conn.execute("UPDATE users SET ask = 1 WHERE username = ?", (name,))
        assert c.get("/api/auth/options").json()["ask"] is False
        r = c.get("/api/ask")
        assert (r.status_code, r.json()) == (403, {"error": "ask-not-allowed"})
        r = c.post("/api/ask", json={"question": "How was my week?"})
        assert (r.status_code, r.json()) == (403, {"error": "ask-not-allowed"})
        # The same flag on a member lets it ask: only the guest is refused.
        conn.execute("UPDATE users SET guest_until = NULL WHERE username = ?", (name,))
        assert c.get("/api/auth/options").json()["ask"] is True
        assert c.get("/api/ask").status_code == 200


# --- keeping a guest (docs/api.md §4) -----------------------------------------------------------

EMAIL = "new@example.com"


def keep(client: TestClient, email: str = EMAIL, password: str = PASSWORD) -> httpx2.Response:
    return client.post("/api/auth/keep", json={"email": email, "password": password})


def snapshot(conn: sqlite3.Connection, uid: int) -> tuple[object, ...]:
    row = conn.execute(
        "SELECT username, password_hash, created_at, guest_until, guest_client FROM users"
        " WHERE id = ?",
        (uid,),
    ).fetchone()
    return (*row, owned_rows(conn, uid))


def test_a_guest_keeps_the_account_under_a_free_email(
    client: TestClient, conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    uid = guest_row(conn, str(start_demo(client)["username"]))["id"]
    before = owned_rows(conn, uid)
    clock.advance(HOUR)
    r = keep(client, " New@Example.com ")
    assert r.status_code == 200, r.text
    assert r.json() == {"username": EMAIL}
    assert max_age(r.headers["set-cookie"]) == config.session_days * DAY
    assert client.get("/api/auth/me", headers={"X-Expected-User": EMAIL}).json() == {
        "username": EMAIL
    }
    row = guest_row(conn, EMAIL)
    assert row["id"] == uid
    assert (row["created_at"], row["guest_until"], row["guest_client"]) == (clock.now, None, None)
    assert passwords.verify_password(row["password_hash"], PASSWORD)
    # The same trackers and marks, and the session carries on for a member's 90 days.
    after = owned_rows(conn, uid)
    assert {k: v for k, v in after.items() if k != "sessions"} == {
        k: v for k, v in before.items() if k != "sessions"
    }
    (expires,) = conn.execute(
        "SELECT expires_at FROM sessions WHERE user_id = ?", (uid,)
    ).fetchone()
    assert expires == clock.now + config.session_days * DAY


def test_a_kept_account_gets_its_confirm_link_with_mail_on(
    mail_client: TestClient, mailer: RecordingMailer
) -> None:
    start_demo(mail_client)
    r = keep(mail_client)
    assert r.json() == {"username": EMAIL, "confirmed": False}
    (sent,) = mailer.sent
    assert (sent.to, sent.kind) == (EMAIL, "confirm")


def test_no_sweep_deletes_a_kept_account(
    client: TestClient, conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    start_demo(client)
    assert keep(client).status_code == 200
    clock.advance(25 * HOUR)
    assert logins.delete_guests(conn, config, clock.now) == 0
    assert client.get("/api/auth/me").json() == {"username": EMAIL}
    assert user_ids(conn) == {guest_row(conn, EMAIL)["id"]}


def test_the_new_email_and_password_sign_in(client: TestClient, config: Config) -> None:
    start_demo(client)
    keep(client)
    with app_client(config) as other:
        r = other.post("/api/auth/login", json={"username": EMAIL, "password": PASSWORD})
        assert (r.status_code, r.json()) == (200, {"username": EMAIL})


@pytest.mark.parametrize(
    ("change", "email", "password", "status", "code"),
    [
        ("taken", EMAIL, PASSWORD, 409, "exists"),
        ("", "TAKEN@example.com", PASSWORD, 200, ""),
        ("", EMAIL, "short", 400, "password"),
        ("", "not an email", PASSWORD, 400, "email"),
        ("full", EMAIL, PASSWORD, 403, "closed"),
        ("hour", EMAIL, PASSWORD, 429, "too-many"),
    ],
)
def test_keeping_refuses_as_sign_up_does_and_leaves_the_guest(
    config: Config,
    conn: sqlite3.Connection,
    change: str,
    email: str,
    password: str,
    status: int,
    code: str,
) -> None:
    if change == "full":
        config = replace(config, max_users=1)
    if change == "hour":
        config = replace(config, signups_per_hour=1)
    with app_client(config) as c:
        if change:
            r = c.post(
                "/api/auth/signup", json={"email": "taken@example.com", "password": PASSWORD}
            )
            assert r.status_code == 200
            c.post("/api/auth/logout", json={})
        uid = guest_row(conn, str(start_demo(c)["username"]))["id"]
        if change == "taken":
            email = "Taken@Example.com"
        before = snapshot(conn, uid)
        r = keep(c, email, password)
        assert r.status_code == status
        if not code:
            return
        assert r.json()["error"] == code
        assert snapshot(conn, uid) == before
        assert "guest" in c.get("/api/auth/me").json()


def test_a_members_keep_gets_403_not_guest(client: TestClient, conn: sqlite3.Connection) -> None:
    r = client.post("/api/auth/signup", json={"email": "m@example.com", "password": PASSWORD})
    assert r.status_code == 200
    for body in ({"email": EMAIL, "password": PASSWORD}, {}):
        r = client.post("/api/auth/keep", json=body)
        assert (r.status_code, r.json()) == (403, {"error": "not-guest"})
    assert client.get("/api/auth/me").json() == {"username": "m@example.com"}


def test_keep_needs_a_session(client: TestClient) -> None:
    r = keep(client)
    assert (r.status_code, r.json()) == (401, {"error": "auth"})


def test_keep_guest_checks_again_under_the_write_lock(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The guest may end, be deleted or be kept while the password hashes: nothing changes."""
    member = auth.signup(conn, config, "m@example.com", PASSWORD)
    with pytest.raises(AuthError) as e:
        guests.keep_guest(conn, config, member, EMAIL, PASSWORD)
    assert e.value.code == "not-guest"
    uid = make_guest(conn, config)
    real = passwords.hash_password

    def sign_out_meanwhile(password: str) -> str:
        auth.delete_account(conn, config, uid)
        return real(password)

    monkeypatch.setattr(auth, "hash_password", sign_out_meanwhile)
    with pytest.raises(AuthError) as e:
        guests.keep_guest(conn, config, uid, EMAIL, PASSWORD)
    assert e.value.code == "auth"
    assert user_ids(conn) == {member}


def test_keep_guest_checks_the_cap_again_under_the_write_lock(
    conn: sqlite3.Connection, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A sign-up that takes the last place while the password hashes leaves the guest a guest."""
    config = replace(config, max_users=1)
    uid = make_guest(conn, config)
    before = snapshot(conn, uid)
    real = passwords.hash_password

    def sign_up_meanwhile(password: str) -> str:
        conn.execute(
            "INSERT INTO users (username, password_hash, created_at) VALUES ('m', 'h', ?)",
            (config.clock(),),
        )
        return real(password)

    monkeypatch.setattr(auth, "hash_password", sign_up_meanwhile)
    with pytest.raises(AuthError) as e:
        guests.keep_guest(conn, config, uid, EMAIL, PASSWORD)
    assert e.value.code == "closed"
    assert snapshot(conn, uid) == before


def test_an_ended_guest_cannot_be_kept(
    conn: sqlite3.Connection, config: Config, clock: Clock
) -> None:
    uid = make_guest(conn, config)
    before = snapshot(conn, uid)
    clock.advance(24 * HOUR)
    with pytest.raises(AuthError) as e:
        guests.keep_guest(conn, config, uid, EMAIL, PASSWORD)
    assert e.value.code == "auth"
    assert snapshot(conn, uid) == before


def test_a_kept_account_counts_towards_max_users(config: Config, conn: sqlite3.Connection) -> None:
    config = replace(config, max_users=1)
    guests.keep_guest(conn, config, make_guest(conn, config), EMAIL, PASSWORD)
    with pytest.raises(AuthError) as e:
        auth.signup(conn, config, "other@example.com", PASSWORD)
    assert e.value.code == "closed"


def test_a_kept_account_starts_with_no_lockout(conn: sqlite3.Connection, config: Config) -> None:
    uid = make_guest(conn, config)
    with from_client("10.0.0.9"):
        for _ in range(config.lockout_attempts):
            with pytest.raises(AuthError):
                logins.login(conn, config, name_of(conn, uid), "a wrong password")
    guests.keep_guest(conn, config, uid, EMAIL, PASSWORD)
    with from_client("10.0.0.9"):
        assert logins.login(conn, config, EMAIL, PASSWORD).user_id == uid
