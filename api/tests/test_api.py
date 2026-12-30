"""The HTTP layer through FastAPI's TestClient, against a real SQLite file."""

import asyncio
import copy
import json
import time
from collections.abc import MutableMapping
from dataclasses import replace
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from httpx2 import ASGITransport, AsyncClient

from tracker_api import (
    api_tokens,
    ask_history,
    auth,
    identity,
    links,
    logins,
    oauth_api,
    programme_library,
    store,
    week_store,
)
from tracker_api import app as app_module
from tracker_api.app import create_app
from tracker_api.config import Config
from tracker_api.db import connect
from tracker_api.queues import LARGE_BODY
from tracker_api.request_bodies import MAX_BODY, MAX_IMPORT_PARSED, MAX_OPEN_BODY, parsed_size
from tracker_api.shapes import MARKS, Mark, first_week

from .conftest import ORIGIN, Clock
from .fixtures import read_fixture, setting_values

PASSWORD = "correct horse battery"
DAY = 86_400
WEEK = "2026-10-19"
PUSHUPS = {"id": "pu", "name": "Push-ups", "reps": 10, "target": 4}
QUOTA = 5 * 1024 * 1024
#: A section of `GET /api/state` with nothing in it.
EMPTY: dict[str, dict[str, Any]] = {
    "plans": {},
    "log": {},
    "details": {},
    "revs": {},
    "detailRevs": {},
    "rest": {},
}
#: Each account's first three trackers (spec §3), as the state and the export carry them.
FIRST_TRACKERS: list[dict[str, Any]] = [
    {
        "id": "exercise",
        "name": "Strength",
        "kind": "strength",
        "position": 0,
        "dailyTarget": 3,
        "startWeek": None,
        "endWeek": None,
    },
    {
        "id": "cardio",
        "name": "Cardio",
        "kind": "cardio",
        "position": 1,
        "dailyTarget": None,
        "startWeek": None,
        "endWeek": None,
    },
    {
        "id": "diet",
        "name": "Food",
        "kind": "food",
        "position": 2,
        "dailyTarget": 2,
        "startWeek": None,
        "endWeek": None,
    },
]
FIRSTS = ("exercise", "cardio", "diet")
EMPTY_STATE: dict[str, Any] = {
    "trackers": [{**t, "rev": 1} for t in FIRST_TRACKERS],
    "sections": {s: {"plans": {}, "log": {}, "revs": {}, "rest": {}} for s in FIRSTS},
    "detailsByWeek": {s: {} for s in FIRSTS},
    "detailRevsByWeek": {s: {} for s in FIRSTS},
    "details": {s: {} for s in FIRSTS},
    "detailRevs": {s: {} for s in FIRSTS},
    "exercise": EMPTY,
    "cardio": EMPTY,
    "diet": EMPTY,
    "settings": None,
    #: The conftest clock's day in the server's time zone, and no programme runs.
    "today": "2026-10-23",
    "runs": {},
}


def as_version_7(file: dict[str, Any], trackers: list[dict[str, Any]]) -> dict[str, Any]:
    """A version 5 file as the API exports it once imported: its fixed keys under `sections` and
    `details` by tracker id, beside `trackers`. Each item's document is a row at its tracker's
    first week (D3)."""
    rest = {k: v for k, v in file.items() if k not in FIRSTS}
    sections = {
        s: {"plans": file.get(s, {}).get("plans", {}), "log": file.get(s, {}).get("log", {})}
        for s in FIRSTS
    }
    details = {
        s: {
            item_id: {first_week(sections[s]["plans"], sections[s]["log"]): doc}
            for item_id, doc in file.get(s, {}).get("details", {}).items()
        }
        for s in FIRSTS
    }
    return {**rest, "version": 7, "trackers": trackers, "sections": sections, "details": details}


def invite(config: Config, name: str) -> str:
    conn = connect(config.db_path)
    try:
        return links.mint_link(conn, config, "invite", name)
    finally:
        conn.close()


def sign_up(client: TestClient, config: Config, name: str = "alice@example.com") -> None:
    r = client.post(
        "/api/invites/redeem", json={"token": invite(config, name), "password": PASSWORD}
    )
    assert r.status_code == 200, r.text


def other_client(config: Config) -> TestClient:
    return TestClient(
        create_app(config, run_backups=False), base_url=ORIGIN, headers={"Origin": ORIGIN}
    )


# --- the write guard and error shapes -----------------------------------------------------------


def test_healthz(client: TestClient) -> None:
    r = client.get("/api/healthz")
    assert r.json() == {"ok": True}
    assert r.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("origin", [None, "https://evil.itsa-pizza.com", "http://testserver"])
def test_writes_need_the_public_origin(client: TestClient, origin: str | None) -> None:
    headers = {} if origin is None else {"Origin": origin}
    client.headers.pop("Origin")
    r = client.post("/api/auth/login", json={"username": "a", "password": "b"}, headers=headers)
    assert (r.status_code, r.json()) == (403, {"error": "origin"})
    assert r.headers["cache-control"] == "no-store"


def test_writes_need_a_json_body(client: TestClient) -> None:
    r = client.post("/api/auth/login", content="username=a", headers={"Content-Type": "text/plain"})
    assert (r.status_code, r.json()) == (415, {"error": "content-type"})
    r = client.post(
        "/api/auth/login", content="{oops", headers={"Content-Type": "application/json"}
    )
    assert (r.status_code, r.json()) == (400, {"error": "json"})
    r = client.post(
        "/api/auth/login", content=b"\xff", headers={"Content-Type": "application/json"}
    )
    assert (r.status_code, r.json()) == (400, {"error": "json"})
    r = client.post("/api/auth/login", json=["a", "b"])
    assert (r.status_code, r.json()) == (400, {"error": "json"})
    r = client.post("/api/auth/login", json={"username": 1, "password": "b"})
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})


#: The writes anyone may send, with no session. Every other one needs a session.
OPEN_WRITES = {
    "/api/auth/login",
    "/api/auth/signup",
    "/api/auth/guest",
    "/api/auth/logout",
    "/api/auth/forgot",
    "/api/auth/confirm",
    "/api/invites/lookup",
    "/api/invites/redeem",
    "/api/oauth/requests/{request_id}/approve",
}


#: A write that takes no body at all.
NO_BODY = "/api/oauth/requests/{request_id}/deny"


def write_routes(client: TestClient) -> list[tuple[str, str]]:
    """Every JSON write as (method, path template). A DELETE sends no body, and OAuth's two form
    routes have a limit of their own."""
    app: Any = client.app
    return [
        (method, route.path)
        for route in app.routes
        if isinstance(route, APIRoute)
        for method in sorted((route.methods or set()) & {"POST", "PUT", "PATCH"})
        if route.path not in oauth_api.FORM_PATHS and route.path != NO_BODY
    ]


def test_a_write_reads_no_body_before_it_knows_who_is_asking(client: TestClient) -> None:
    """A body that isn't JSON gets 401 without a session, so it was never read; only the open
    writes read it and say so."""
    routes = write_routes(client)
    assert {path for _, path in routes} >= OPEN_WRITES
    for method, path in routes:
        url = path.replace("{day}", "0")
        r = client.request(method, url, content="{", headers={"Content-Type": "application/json"})
        want = (400, {"error": "json"}) if path in OPEN_WRITES else (401, {"error": "auth"})
        assert (r.status_code, r.json()) == want, (method, path)


def test_an_open_write_takes_only_a_small_body(client: TestClient) -> None:
    """The open writes hold an email, a password or a link's token, so a few KiB hold them all."""
    for method, path in write_routes(client):
        if path not in OPEN_WRITES:
            continue
        big = json.dumps({"username": "a", "password": "x" * MAX_OPEN_BODY})
        r = client.request(method, path, content=big, headers={"Content-Type": "application/json"})
        assert (r.status_code, r.json()) == (413, {"error": "too-large"}), path


def test_the_longest_email_and_password_still_sign_in(client: TestClient) -> None:
    """The small body has room for the longest of each, every character escaped."""
    email, password = "é" * auth.MAX_EMAIL, "é" * auth.MAX_PASSWORD
    r = client.post("/api/auth/login", json={"username": email, "password": password})
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})


def test_bodies_over_the_limit_are_refused(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    big = json.dumps({"goals": "x" * MAX_BODY})
    r = client.put("/api/settings", content=big, headers={"Content-Type": "application/json"})
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})


def test_large_bodies_are_handled_one_at_a_time(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A body over LARGE_BODY waits until the one before it is answered, so the memory they take
    doesn't add up. A small write doesn't wait for them."""
    sign_up(client, config)
    running = 0
    most = {"large": 0, "small": 0}

    def check(doc: Any) -> list[Any]:
        nonlocal running
        running += 1
        most[doc["size"]] = max(most[doc["size"]], running)
        time.sleep(0.1)
        running -= 1
        return []

    monkeypatch.setattr(programme_library, "programme_problems", check)

    async def send(size: str, count: int) -> list[int]:
        pad = "x" * (LARGE_BODY if size == "large" else 0)
        async with AsyncClient(
            transport=ASGITransport(client.app),
            base_url=ORIGIN,
            headers={"Origin": ORIGIN},
            cookies=dict(client.cookies),
        ) as http:
            sends = [
                http.post("/api/programmes/validate", json={"doc": {"size": size, "pad": pad}})
                for _ in range(count)
            ]
            return [r.status_code for r in await asyncio.gather(*sends)]

    assert asyncio.run(send("large", 4)) == [200] * 4
    assert most["large"] == 1
    assert asyncio.run(send("small", 4)) == [200] * 4
    assert most["small"] > 1


def test_a_chunked_body_over_the_limit_is_refused(client: TestClient) -> None:
    """No Content-Length to check up front, so the body's own size is checked after reading."""

    def chunks() -> Any:
        yield b'{"username": "a", "password": "'
        for _ in range(1100):
            yield b"x" * 1024
        yield b'"}'

    r = client.post(
        "/api/auth/login", content=chunks(), headers={"Content-Type": "application/json"}
    )
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})


def test_a_chunked_body_stops_being_read_at_the_limit(config: Config) -> None:
    """Driven at the ASGI level: TestClient drains a streamed body before the app sees it."""
    app = create_app(config, run_backups=False)
    pulled = 0
    sent: list[MutableMapping[str, Any]] = []

    async def receive() -> dict[str, Any]:
        nonlocal pulled
        pulled += 1
        return {"type": "http.request", "body": b"x" * 1024, "more_body": pulled < 64 * 1024}

    async def send(message: MutableMapping[str, Any]) -> None:
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "https",
        "path": "/api/auth/login",
        "raw_path": b"/api/auth/login",
        "query_string": b"",
        "root_path": "",
        "headers": [(b"origin", ORIGIN.encode()), (b"content-type", b"application/json")],
        "client": ("127.0.0.1", 1),
        "server": ("testserver", 443),
    }
    asyncio.run(app(scope, receive, send))
    assert sent[0]["status"] == 413
    assert pulled <= MAX_OPEN_BODY // 1024 + 1  # stopped just past the limit, not after 64 MiB


def test_deeply_nested_json_is_a_400(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    deep = "[" * 100_000 + "]" * 100_000
    r = client.put("/api/settings", content=deep, headers={"Content-Type": "application/json"})
    assert (r.status_code, r.json()) == (400, {"error": "json"})
    assert r.headers["cache-control"] == "no-store"


def test_a_busy_hasher_is_a_503(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    def busy(*_: object) -> bool:
        raise identity.AuthError("busy", retry_after=1)

    monkeypatch.setattr(logins, "verify_password", busy)
    r = client.post("/api/auth/login", json={"username": "a", "password": PASSWORD})
    assert (r.status_code, r.json(), r.headers["retry-after"]) == (
        503,
        {"error": "busy", "retryAfter": 1},
        "1",
    )


def test_unknown_routes_and_methods(client: TestClient) -> None:
    assert client.get("/api/nope").json() == {"error": "not-found"}
    r = client.delete("/api/state", headers={"Content-Type": "application/json"})
    assert (r.status_code, r.json()) == (405, {"error": "method"})
    # The details routes take a PUT, by item or by item and week, and nothing deeper.
    r = client.get(f"/api/details/exercise/pu/{WEEK}")
    assert (r.status_code, r.json()) == (405, {"error": "method"})
    r = client.put(f"/api/details/exercise/pu/{WEEK}/x", json={})
    assert (r.status_code, r.json()) == (404, {"error": "not-found"})
    # The rest route takes a PUT by tracker, week and day, and nothing deeper.
    r = client.get(f"/api/rest/exercise/{WEEK}/0")
    assert (r.status_code, r.json()) == (405, {"error": "method"})
    r = client.put(f"/api/rest/exercise/{WEEK}/0/x", json={"rest": True})
    assert (r.status_code, r.json()) == (404, {"error": "not-found"})


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/auth/me"),
        ("GET", "/api/state"),
        ("GET", "/api/export"),
        ("PUT", f"/api/plans/exercise/{WEEK}"),
        ("PUT", f"/api/ticks/exercise/{WEEK}/pu/0"),
        ("PUT", f"/api/rest/exercise/{WEEK}/0"),
        ("PUT", "/api/details/exercise/pu"),
        ("PUT", f"/api/details/exercise/pu/{WEEK}"),
        ("PUT", "/api/settings"),
        ("POST", "/api/import"),
    ],
)
def test_data_endpoints_need_a_session(client: TestClient, method: str, path: str) -> None:
    r = client.request(method, path, json={})
    assert (r.status_code, r.json()) == (401, {"error": "auth"})


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/state"),
        ("GET", "/api/auth/me"),
        ("PUT", f"/api/plans/exercise/{WEEK}"),
        ("PUT", "/api/settings"),
    ],
)
def test_rest_refuses_a_bearer_token(
    client: TestClient, config: Config, method: str, path: str
) -> None:
    """A personal API token is for /api/mcp only (§3.1): REST reads the session cookie alone."""
    conn = connect(config.db_path)
    try:
        auth.signup(conn, config, "alice@example.com", PASSWORD)
        for scope in ("read", "write"):
            token = api_tokens.create_token(conn, config, "alice@example.com", scope, scope)
            headers = {"Authorization": f"Bearer {token}"}
            r = client.request(method, path, json={"items": [], "rev": 0}, headers=headers)
            assert (r.status_code, r.json()) == (401, {"error": "auth"})
    finally:
        conn.close()


# --- accounts -----------------------------------------------------------------------------------


def test_invite_lookup_redeem_and_cookie(client: TestClient, config: Config) -> None:
    token = invite(config, "alice@example.com")
    assert client.post("/api/invites/lookup", json={"token": token}).json() == {
        "kind": "invite",
        "username": "alice@example.com",
    }
    r = client.post("/api/invites/redeem", json={"token": token, "password": PASSWORD})
    assert r.json() == {"username": "alice@example.com"}
    cookie = r.headers["set-cookie"]
    for part in (
        "__Host-session=",
        "HttpOnly",
        "Secure",
        "SameSite=lax",
        "Path=/",
        f"Max-Age={90 * DAY}",
    ):
        assert part in cookie
    assert "Domain" not in cookie
    assert client.get("/api/auth/me").json() == {"username": "alice@example.com"}
    r = client.post("/api/invites/lookup", json={"token": token})
    assert (r.status_code, r.json()) == (410, {"error": "gone"})


def test_redeem_refusals(client: TestClient, config: Config) -> None:
    token = invite(config, "alice@example.com")
    r = client.post("/api/invites/redeem", json={"token": token, "password": "short"})
    assert (r.status_code, r.json()) == (400, {"error": "password"})
    r = client.post("/api/invites/redeem", json={"token": "nope", "password": PASSWORD})
    assert (r.status_code, r.json()) == (410, {"error": "gone"})


def test_login_logout(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    client.cookies.clear()
    assert client.get("/api/auth/me").status_code == 401
    r = client.post("/api/auth/login", json={"username": "ALICE@example.com", "password": PASSWORD})
    assert r.json() == {"username": "alice@example.com"}
    assert client.get("/api/auth/me").status_code == 200
    r = client.post("/api/auth/logout", json={})
    assert r.status_code == 204
    assert "Max-Age=0" in r.headers["set-cookie"] or "expires=" in r.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").status_code == 401


def test_signup_signs_in_by_email(client: TestClient) -> None:
    r = client.post("/api/auth/signup", json={"email": "Bob@Example.com", "password": PASSWORD})
    assert (r.status_code, r.json()) == (200, {"username": "bob@example.com"})
    assert client.get("/api/auth/me").json() == {"username": "bob@example.com"}
    headers = {"X-Expected-User": "bob@example.com"}
    assert client.get("/api/state", headers=headers).status_code == 200
    client.post("/api/auth/logout", json={})
    r = client.post("/api/auth/login", json={"username": "BOB@example.com", "password": PASSWORD})
    assert r.json() == {"username": "bob@example.com"}


def test_signup_refusals(client: TestClient, config: Config, clock: Clock) -> None:
    def signup(email: str, password: str = PASSWORD) -> Any:
        return client.post("/api/auth/signup", json={"email": email, "password": password})

    r = signup("bob")
    assert (r.status_code, r.json()) == (400, {"error": "email"})
    r = signup("bob@example.com", "short")
    assert (r.status_code, r.json()) == (400, {"error": "password"})
    assert client.post("/api/auth/signup", json={"email": "b@example.com"}).status_code == 400
    assert signup("bob@example.com").status_code == 200
    r = signup("BOB@example.com")
    assert (r.status_code, r.json()) == (409, {"error": "exists"})
    for i in range(9):
        assert signup(f"u{i}@example.com").status_code == 200
    r = signup("late@example.com")
    assert (r.status_code, r.json()) == (429, {"error": "too-many", "retryAfter": 3600})
    assert r.headers["retry-after"] == "3600"


def test_signup_closed(config: Config) -> None:
    app = create_app(replace(config, max_users=0), run_backups=False)
    with TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN}) as c:
        r = c.post("/api/auth/signup", json={"email": "bob@example.com", "password": PASSWORD})
    assert (r.status_code, r.json()) == (403, {"error": "closed"})


def test_logout_without_a_session_is_harmless(client: TestClient) -> None:
    assert client.post("/api/auth/logout", json={}).status_code == 204


def test_login_lockout_over_http(client: TestClient, config: Config, clock: Clock) -> None:
    sign_up(client, config)
    for _ in range(5):
        r = client.post(
            "/api/auth/login", json={"username": "alice@example.com", "password": "wrong password!"}
        )
        assert (r.status_code, r.json()) == (401, {"error": "invalid"})
    r = client.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
    assert (r.status_code, r.json()) == (423, {"error": "locked", "retryAfter": 900})
    assert r.headers["retry-after"] == "900"
    clock.advance(900)
    assert (
        client.post(
            "/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD}
        ).status_code
        == 200
    )


def test_unknown_user_gets_the_same_answer(client: TestClient) -> None:
    r = client.post("/api/auth/login", json={"username": "nobody", "password": PASSWORD})
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})


def test_session_cookie_is_resent_when_it_slides(
    client: TestClient, config: Config, clock: Clock
) -> None:
    sign_up(client, config)
    assert "set-cookie" not in client.get("/api/auth/me").headers
    clock.advance(DAY + 1)
    assert "__Host-session=" in client.get("/api/auth/me").headers["set-cookie"]


def test_plain_http_config_uses_an_unprefixed_cookie(config: Config, tmp_path: Any) -> None:
    plain = Config(
        data_dir=tmp_path / "p",
        public_origin="http://testserver",
        cookie_secure=False,
        clock=config.clock,
    )
    with TestClient(
        create_app(plain, run_backups=False), headers={"Origin": "http://testserver"}
    ) as c:
        r = c.post(
            "/api/invites/redeem",
            json={"token": invite(plain, "alice@example.com"), "password": PASSWORD},
        )
        cookie = r.headers["set-cookie"]
        assert cookie.startswith("session=") and "Secure" not in cookie
        assert c.get("/api/auth/me").status_code == 200


# --- data ---------------------------------------------------------------------------------------


def test_empty_state(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    assert client.get("/api/state").json() == EMPTY_STATE


def start_a_programme(client: TestClient, config: Config) -> str:
    """Alice with the Push-ups programme started today: its tracker's id."""
    from .test_programmes_api import doc

    sign_up(client, config)
    programme = client.post("/api/programmes", json={"doc": doc("minimal")}).json()["id"]
    r = client.post(f"/api/programmes/{programme}/start", json={})
    assert r.status_code == 201, r.text
    tracker: str = r.json()["tracker"]["id"]
    return tracker


def test_the_generic_plan_write_refuses_a_programme_tracker(
    client: TestClient, config: Config
) -> None:
    """Only the engine writes a programme tracker's plans (spec §11.1), on any week, at any rev:
    the REST write and the data layer the MCP's edits share both refuse it."""
    tracker = start_a_programme(client, config)
    before = client.get("/api/state").json()["sections"][tracker]
    items = before["plans"][WEEK]
    for week, rev in ((WEEK, 1), (WEEK, 0), ("2026-11-30", 0), ("2026-10-12", 0)):
        r = client.put(f"/api/plans/{tracker}/{week}", json={"items": items, "rev": rev})
        assert (r.status_code, r.json()) == (409, {"error": "programme-tracker"})
    assert client.get("/api/state").json()["sections"][tracker] == before
    conn = connect(config.db_path)
    try:
        uid = conn.execute("SELECT id FROM users").fetchone()[0]
        with pytest.raises(store.ProgrammeTracker):
            week_store.put_plan(conn, uid, tracker, WEEK, items, 1, quota=QUOTA)
    finally:
        conn.close()
    # Its items' notes are not plans: they stay the person's to write.
    r = client.put(
        f"/api/details/{tracker}/push-ups", json={"details": {"notes": "Slow."}, "rev": 0}
    )
    assert r.json() == {"rev": 1}


def test_an_ordinary_tracker_takes_every_write_it_did_before(
    client: TestClient, config: Config
) -> None:
    """Beside a programme tracker, an ordinary one plans any week and marks any day, with no
    mark evidence: the lock is the programme tracker's alone."""
    start_a_programme(client, config)
    url = "/api/plans/exercise"
    assert client.put(f"{url}/2026-10-12", json={"items": [PUSHUPS], "rev": 0}).json() == {"rev": 1}
    assert client.put(f"{url}/2026-10-12", json={"items": [], "rev": 1}).json() == {"rev": 2}
    assert client.put(f"{url}/2027-01-04", json={"items": [PUSHUPS], "rev": 0}).json() == {"rev": 1}
    for week, day in (("2026-10-12", 0), ("2020-01-06", 3), ("2027-01-04", 6), (WEEK, 4)):
        r = client.put(f"/api/ticks/exercise/{week}/pu/{day}", json={"mark": "great"})
        assert r.status_code == 200, r.text
    # A week that is no date keeps its old shape-only rule on an ordinary tracker.
    assert (
        client.put("/api/ticks/exercise/2026-13-45/pu/0", json={"mark": "great"}).status_code == 200
    )
    conn = connect(config.db_path)
    try:
        assert conn.execute("SELECT count(*) FROM mark_events").fetchone()[0] == 0
    finally:
        conn.close()


def test_plan_revisions_and_conflicts(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    url = f"/api/plans/exercise/{WEEK}"
    assert client.put(url, json={"items": [PUSHUPS], "rev": 0}).json() == {"rev": 1}
    assert client.put(url, json={"items": [PUSHUPS, PUSHUPS | {"id": "sq"}], "rev": 1}).json() == {
        "rev": 2
    }
    r = client.put(url, json={"items": [], "rev": 1})  # stale
    assert r.status_code == 409
    assert r.json() == {
        "error": "conflict",
        "items": [PUSHUPS, PUSHUPS | {"id": "sq"}],
        "rev": 2,
        "days": {},
    }
    state = client.get("/api/state").json()["exercise"]
    assert state["revs"] == {WEEK: 2}
    assert [i["id"] for i in state["plans"][WEEK]] == ["pu", "sq"]


def test_a_stale_create_with_identical_items_succeeds(client: TestClient, config: Config) -> None:
    """Two devices ticking the same carried-forward week both create its plan from one source."""
    sign_up(client, config)
    url = f"/api/plans/diet/{WEEK}"
    veg = [{"id": "veg", "name": "Vegetables", "target": 7}]
    assert client.put(url, json={"items": veg, "rev": 0}).json() == {"rev": 1}
    assert client.put(url, json={"items": veg, "rev": 0}).json() == {"rev": 1}
    r = client.put(url, json={"items": [], "rev": 0})
    assert (r.status_code, r.json()["rev"]) == (409, 1)


def test_a_stale_rev_for_a_missing_plan_conflicts_with_none(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    r = client.put(f"/api/plans/exercise/{WEEK}", json={"items": [], "rev": 3})
    assert (r.status_code, r.json()) == (
        409,
        {"error": "conflict", "items": None, "rev": 0, "days": {}},
    )


def test_plan_items_are_validated_like_stored_data(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    items = [{"id": "a", "name": "A", "reps": 2.5, "target": 9, "weight": 0.125}, {"name": "no id"}]
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": items, "rev": 0})
    assert client.get("/api/state").json()["exercise"]["plans"][WEEK] == [
        {"id": "a", "name": "A", "reps": 3, "weight": 0.13, "target": 7}
    ]


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/api/plans/other/2026-10-19", {"items": [], "rev": 0}),
        ("/api/plans/exercise/2026-1-19", {"items": [], "rev": 0}),
        ("/api/plans/exercise/2026-10-19", {"items": {}, "rev": 0}),
        ("/api/plans/exercise/2026-10-19", {"items": [], "rev": -1}),
        ("/api/plans/exercise/2026-10-19", {"items": [], "rev": True}),
        ("/api/plans/exercise/2026-10-19", {"items": [], "rev": 1.0}),
        ("/api/ticks/exercise/2026-10-19/pu/7", {"mark": "great"}),
        ("/api/ticks/exercise/2026-10-19/pu/x", {"mark": "great"}),
        ("/api/ticks/diet/not-a-week/veg/0", {"mark": "great"}),
        (f"/api/ticks/exercise/2026-10-19/{'x' * 129}/0", {"mark": "great"}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": "GREAT"}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": "done"}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": True}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": 1}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": ["great"]}),
        # A `mark` key is read first, so a valid `done` beside a bad one does not rescue it.
        ("/api/ticks/exercise/2026-10-19/pu/0", {"mark": "x", "done": True}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"done": 1}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {"done": None}),
        ("/api/ticks/exercise/2026-10-19/pu/0", {}),
    ],
)
def test_bad_writes_are_400(
    client: TestClient, config: Config, path: str, body: dict[str, Any]
) -> None:
    sign_up(client, config)
    r = client.put(path, json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})


def test_ticks_set_and_clear_single_days(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    _ = None
    assert client.put(f"{url}/0", json={"mark": "great"}).json() == {
        "days": ["great", _, _, _, _, _, _],
        "counts": [0] * 7,
    }
    # Another device marking a different day does not undo the first.
    assert client.put(f"{url}/4", json={"mark": "missed"}).json()["days"] == [
        "great", _, _, _, "missed", _, _
    ]  # fmt: skip
    # Day 0 cycles through every mark and back to empty; day 4 keeps its own throughout.
    for mark in ("partial", "missed", "great", "partial"):
        assert client.put(f"{url}/0", json={"mark": mark}).json()["days"] == [
            mark, _, _, _, "missed", _, _
        ]  # fmt: skip
    for _repeat in range(2):  # clearing an empty day is a no-op
        assert client.put(f"{url}/0", json={"mark": None}).json()["days"] == [
            _, _, _, _, "missed", _, _
        ]  # fmt: skip
    assert client.get("/api/state").json()["exercise"]["log"] == {
        WEEK: {"pu": [_, _, _, _, "missed", _, _]}
    }
    assert ticks_row(config, "pu") == (0b10000, 0, 0b10000)


def test_ticks_keep_each_marks_drawing(client: TestClient, config: Config) -> None:
    """A press steps through every kind in every drawing (K17); the row's masks keep both, and a
    day that changes drawing or kind leaves the other days alone."""
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    _ = None
    client.put(f"{url}/6", json={"mark": "missed-hatch"})
    for mark in MARKS:
        assert client.put(f"{url}/0", json={"mark": mark}).json()["days"] == [
            mark, _, _, _, _, _, "missed-hatch"
        ]  # fmt: skip
    conn = connect(config.db_path)
    try:
        row = conn.execute("SELECT days, partial, missed, solid, hatch FROM ticks").fetchone()
    finally:
        conn.close()
    # Day 0 ended on missed-hatch too.
    assert tuple(row) == (0b1000001, 0, 0b1000001, 0, 0b1000001)
    # A plain mark over a hatched one of the same kind leaves no hatch behind.
    for mark in ("great-hatch", "great"):
        assert client.put(f"{url}/0", json={"mark": mark}).json()["days"][0] == mark
    for bad in ("great-zigzag", "solid", "Great-solid", "great-solid "):
        assert client.put(f"{url}/0", json={"mark": bad}).status_code == 400


def test_ticks_accept_the_old_done_body(client: TestClient, config: Config) -> None:
    """A tab or a queued tick from before marks had kinds sends `{done}`: true is great."""
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    client.put(f"{url}/1", json={"mark": "partial"})
    assert client.put(f"{url}/0", json={"done": True}).json()["days"][:2] == ["great", "partial"]
    # done: true over a partial day makes it great; done: false clears whatever mark it had.
    assert client.put(f"{url}/1", json={"done": True}).json()["days"][:2] == ["great", "great"]
    assert client.put(f"{url}/0", json={"done": False}).json()["days"][:2] == [None, "great"]
    assert ticks_row(config, "pu") == (0b10, 0, 0)


def test_ticks_read_mark_before_done(client: TestClient, config: Config) -> None:
    """The app sends both keys, so an older API still saves the day; this one reads `mark`."""
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    assert client.put(f"{url}/0", json={"mark": "partial", "done": True}).json()["days"][0] == (
        "partial"
    )
    assert client.put(f"{url}/0", json={"mark": None, "done": False}).json()["days"][0] is None


def counts_column(config: Config, item_id: str) -> int:
    """The packed `counts` stored for one item in WEEK's exercise ticks."""
    conn = connect(config.db_path)
    try:
        row = conn.execute(
            "SELECT counts FROM ticks WHERE section = 'exercise' AND week = ? AND item_id = ?",
            (WEEK, item_id),
        ).fetchone()
        return int(row["counts"])
    finally:
        conn.close()


def plan_sets(client: TestClient, week: str = WEEK, rev: int = 0, **sets: int) -> None:
    """Plan `week` on the exercise tracker with Push-ups at 3 sets, or each item id given at its
    sets, so a count on it is kept (JOH-15)."""
    items = [PUSHUPS | {"id": i, "sets": n} for i, n in (sets or {"pu": 3}).items()]
    assert client.put(f"/api/plans/exercise/{week}", json={"items": items, "rev": rev}).is_success


def test_ticks_count_sets_beside_the_mark(client: TestClient, config: Config) -> None:
    """K198: `sets` stores the day's count beside its mark, five bits a day; a tick without it,
    or a cleared day, clears the count, and other days keep theirs."""
    sign_up(client, config)
    plan_sets(client)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    _ = None
    body = {"mark": "partial-solid", "done": True, "sets": 1}
    assert client.put(f"{url}/0", json=body).json() == {
        "days": ["partial-solid", _, _, _, _, _, _],
        "counts": [1, 0, 0, 0, 0, 0, 0],
    }
    r = client.put(f"{url}/6", json={"mark": "great-solid", "sets": 20})
    assert r.json()["counts"] == [1, 0, 0, 0, 0, 0, 20]
    r = client.put(f"{url}/0", json={"mark": "partial-solid", "sets": 2})
    assert r.json()["counts"] == [2, 0, 0, 0, 0, 0, 20]
    assert counts_column(config, "pu") == 2 | 20 << 30
    state = client.get("/api/state").json()
    assert state["sections"]["exercise"]["counts"] == {WEEK: {"pu": [2, 0, 0, 0, 0, 0, 20]}}
    assert state["sections"]["exercise"]["log"][WEEK]["pu"][6] == "great-solid"
    assert "counts" not in state["sections"]["diet"]
    # A mark sent without `sets`, or with null, keeps the mark and drops the count.
    r = client.put(f"{url}/0", json={"mark": "great", "sets": None})
    assert r.json() == {"days": ["great", _, _, _, _, _, "great-solid"], "counts": [0] * 6 + [20]}
    r = client.put(f"{url}/6", json={"mark": "great-solid"})
    assert r.json()["counts"] == [0] * 7
    # Clearing the day clears its count.
    client.put(f"{url}/3", json={"mark": "partial-solid", "sets": 4})
    r = client.put(f"{url}/3", json={"mark": None})
    assert r.json()["counts"] == [0] * 7
    assert counts_column(config, "pu") == 0
    assert "counts" not in client.get("/api/state").json()["sections"]["exercise"]


@pytest.mark.parametrize(
    "body",
    [
        {"mark": "great-solid", "sets": 0},
        {"mark": "great-solid", "sets": 21},
        {"mark": "great-solid", "sets": -1},
        {"mark": "great-solid", "sets": "3"},
        {"mark": "great-solid", "sets": 2.5},
        {"mark": "great-solid", "sets": 3.0},
        {"mark": "great-solid", "sets": True},
        {"mark": "great-solid", "sets": [3]},
        {"mark": None, "sets": 3},
        {"done": False, "sets": 3},
    ],
)
def test_ticks_refuse_a_bad_count(client: TestClient, config: Config, body: Any) -> None:
    sign_up(client, config)
    plan_sets(client)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    client.put(f"{url}/0", json={"mark": "partial-solid", "sets": 2})
    r = client.put(f"{url}/0", json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    assert counts_column(config, "pu") == 2


def test_ticks_keep_a_count_only_on_an_item_that_counts_sets(
    client: TestClient, config: Config
) -> None:
    """JOH-15, K207: a count stays only on a strength or mobility item with 1 or more sets in the
    plan its week shows. On any other item the mark is saved and the count dropped, so a tick queued
    before another device cut the item's sets keeps its mark."""
    sign_up(client, config)
    _ = None
    tick = f"/api/ticks/exercise/{WEEK}"
    body = {"mark": "great-solid", "sets": 2}
    # No plan yet: the default items have no sets.
    r = client.put(f"{tick}/pu/0", json=body)
    assert r.json() == {"days": ["great-solid", _, _, _, _, _, _], "counts": [0] * 7}
    plan_sets(client, pu=3, sq=1, ze=0)
    # One set counts (K207).
    assert client.put(f"{tick}/sq/0", json=body).json()["counts"] == [2, 0, 0, 0, 0, 0, 0]
    # No sets, and an item the week's plan lacks: the mark stays, the count drops.
    assert client.put(f"{tick}/ze/0", json=body).json()["counts"] == [0] * 7
    assert client.put(f"{tick}/be/0", json=body).json()["counts"] == [0] * 7
    assert client.put(f"{tick}/be/0", json=body).json()["days"][0] == "great-solid"
    # Three sets: counted.
    assert client.put(f"{tick}/pu/1", json=body).json()["counts"] == [0, 2, 0, 0, 0, 0, 0]
    # A later week with no plan of its own shows this one, so it counts too.
    r = client.put("/api/ticks/exercise/2026-10-26/pu/0", json=body)
    assert r.json()["counts"] == [2, 0, 0, 0, 0, 0, 0]
    # A food never counts.
    r = client.put(f"/api/ticks/diet/{WEEK}/veg/0", json={"mark": "great", "sets": 2})
    assert r.json() == {"days": ["great", _, _, _, _, _, _], "counts": [0] * 7}
    assert counts_column(config, "ze") == counts_column(config, "be") == 0
    assert counts_column(config, "sq") == 2


def test_ticks_keep_a_runs_count_up_to_4_and_count_steps_as_sets(
    client: TestClient, config: Config
) -> None:
    """K238-K241: a run's count is its recovery days + 1, kept from 1 to 4; a higher one is
    dropped and the mark kept (K200). Steps count sets as reps do. The plan keeps each measure."""
    sign_up(client, config)
    _ = None
    run = {"id": "pr", "name": "Park run", "measure": "run", "sets": 3, "reps": 5, "target": 2}
    lunges = PUSHUPS | {"id": "wl", "name": "Walking lunges", "measure": "steps", "sets": 3}
    items = [run, lunges]
    assert client.put(f"/api/plans/exercise/{WEEK}", json={"items": items, "rev": 0}).is_success
    plan = client.get("/api/state").json()["sections"]["exercise"]["plans"][WEEK]
    assert plan[0] == {"id": "pr", "name": "Park run", "measure": "run", "reps": 0, "target": 2}
    assert plan[1]["measure"] == "steps"
    tick = f"/api/ticks/exercise/{WEEK}"
    for day, n in enumerate((1, 2, 3, 4)):
        r = client.put(f"{tick}/pr/{day}", json={"mark": "great-solid", "sets": n})
        assert r.json()["counts"][day] == n
    r = client.put(f"{tick}/pr/4", json={"mark": "great-solid", "sets": 5})
    assert r.json() == {"days": ["great-solid"] * 5 + [_, _], "counts": [1, 2, 3, 4, 0, 0, 0]}
    r = client.put(f"{tick}/wl/0", json={"mark": "partial-solid", "sets": 2})
    assert r.json()["counts"] == [2, 0, 0, 0, 0, 0, 0]
    assert client.put(f"{tick}/wl/1", json={"mark": "great-solid", "sets": 7}).json()["counts"][1]


def test_import_keeps_a_runs_count_up_to_4(client: TestClient, config: Config) -> None:
    """K238-K241: a file's count on a run stays from 1 to 4, as a tick write keeps it."""
    sign_up(client, config)
    _ = None
    done = ["great-solid", "great-solid", _, _, _, _, _]
    run = {"id": "pr", "name": "Park run", "measure": "run", "target": 2}
    file = {
        "format": "tracker-export",
        "version": 7,
        "trackers": [],
        "sections": {
            "exercise": {
                "plans": {WEEK: [run]},
                "log": {WEEK: {"pr": done}},
                "counts": {WEEK: {"pr": [4, 5, 0, 0, 0, 0, 0]}},
            },
        },
    }
    assert post_import(client, file).json()["ticks"] == 2
    sections = client.get("/api/state").json()["sections"]
    assert sections["exercise"]["counts"] == {WEEK: {"pr": [4, 0, 0, 0, 0, 0, 0]}}
    assert sections["exercise"]["log"][WEEK]["pr"] == done


def ticks_row(config: Config, item_id: str, uid: int = 1) -> tuple[int, int, int]:
    """The (days, partial, missed) masks stored for one item in WEEK's exercise ticks."""
    conn = connect(config.db_path)
    try:
        row = conn.execute(
            "SELECT days, partial, missed FROM ticks"
            " WHERE user_id = ? AND section = 'exercise' AND week = ? AND item_id = ?",
            (uid, WEEK, item_id),
        ).fetchone()
        return (row["days"], row["partial"], row["missed"])
    finally:
        conn.close()


def usage(config: Config, uid: int = 1) -> int:
    conn = connect(config.db_path)
    try:
        return store.usage(conn, uid)
    finally:
        conn.close()


def test_the_quota_refuses_growth_but_never_level_or_shrinking_writes(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    plan = f"/api/plans/exercise/{WEEK}"
    assert client.put(plan, json={"items": [PUSHUPS], "rev": 0}).status_code == 200
    room = usage(config) + 64  # room for exactly one more tick row
    with other_client(replace(config, user_quota_bytes=room)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        ticks = f"/api/ticks/exercise/{WEEK}"
        assert c.put(f"{ticks}/pu/0", json={"mark": "great"}).status_code == 200
        assert usage(config) == room
        r = c.put(f"{ticks}/sq/0", json={"mark": "partial"})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        # A full account still changes the rows it has and keeps or trims its plans.
        assert c.put(f"{ticks}/pu/3", json={"mark": "missed"}).status_code == 200
        assert c.put(f"{ticks}/pu/0", json={"mark": None}).status_code == 200
        r = c.put("/api/plans/exercise/2026-10-26", json={"items": [PUSHUPS], "rev": 0})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert c.put(plan, json={"items": [PUSHUPS], "rev": 1}).json() == {"rev": 2}
        assert c.put(plan, json={"items": [], "rev": 2}).json() == {"rev": 3}
        assert usage(config) < room
        state = c.get("/api/state").json()["exercise"]
    assert "2026-10-26" not in state["plans"]
    assert state["log"] == {WEEK: {"pu": [None, None, None, "missed", None, None, None]}}


def test_an_import_over_the_quota_adds_nothing(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    sample = read_fixture("sample/export.json")
    with other_client(replace(config, user_quota_bytes=len(json.dumps(sample)) // 4)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        r = post_import(c, sample)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert usage(config) == 0


def test_the_quota_is_per_user(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    plan = f"/api/plans/exercise/{WEEK}"
    assert client.put(plan, json={"items": [PUSHUPS], "rev": 0}).status_code == 200
    room = usage(config)
    with other_client(replace(config, user_quota_bytes=room)) as c:
        sign_up(c, config, "bob@example.com")
        assert c.put(plan, json={"items": [PUSHUPS], "rev": 0}).status_code == 200
    assert usage(config, 2) == room


def test_settings_are_normalised(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    assert client.put(
        "/api/settings", json={"accent": "red", "dailyPick": 20, "foodPick": 0, "theme": "dark"}
    ).json() == {
        "accent": "#30d158",
        "dailyPick": 8,
        "foodPick": 1,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.get("/api/state").json()["settings"] == {
        "accent": "#30d158",
        "dailyPick": 8,
        "foodPick": 1,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }


def test_settings_without_a_food_pick_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """A tab still running the app from before foods a day (K57) sends no foodPick."""
    sign_up(client, config)
    assert client.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 4}).json() == {
        "accent": "#bf5af2",
        "dailyPick": 4,
        "foodPick": 2,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    client.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 4, "foodPick": 6})
    assert client.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 3}).json() == {
        "accent": "#bf5af2",
        "dailyPick": 3,
        "foodPick": 6,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }


def test_settings_without_an_accent_or_a_daily_pick_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """A body that leaves out a daily target must not reset it: another device, or Claude, may
    have set it since. The trackers' revisions stay too, so nothing there conflicts."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 6, "foodPick": 4})
    before = client.get("/api/trackers").json()
    saved = client.put("/api/settings", json={"weekTitle": "number"}).json()
    assert (saved["accent"], saved["dailyPick"], saved["foodPick"]) == ("#bf5af2", 6, 4)
    assert client.get("/api/trackers").json() == before


def test_the_first_settings_saved_keep_the_trackers_daily_targets(
    client: TestClient, config: Config
) -> None:
    """With no settings saved, a target set on a tracker is on the tracker alone. The first
    settings to be saved without the targets take them from there."""
    sign_up(client, config)
    client.patch("/api/trackers/exercise", json={"rev": 1, "dailyTarget": 6})
    client.patch("/api/trackers/diet", json={"rev": 1, "dailyTarget": 5})
    before = client.get("/api/trackers").json()
    saved = client.put("/api/settings", json={"accent": "#bf5af2"}).json()
    assert (saved["dailyPick"], saved["foodPick"]) == (6, 5)
    assert client.get("/api/trackers").json() == before


def test_settings_carry_daily_goal_on_by_default(client: TestClient, config: Config) -> None:
    """K85: Daily goal is saved with the account, on until it is turned off, and survives a round
    trip either way with the targets kept."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    mine_out = {
        **mine,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.put("/api/settings", json=mine).json() == {**mine_out, "dailyGoal": True}
    assert client.put("/api/settings", json={**mine, "dailyGoal": False}).json() == {
        **mine_out,
        "dailyGoal": False,
    }
    assert client.get("/api/state").json()["settings"] == {**mine_out, "dailyGoal": False}
    assert client.put("/api/settings", json={**mine, "dailyGoal": True}).json()["dailyGoal"]
    assert client.get("/api/state").json()["settings"] == {**mine_out, "dailyGoal": True}


def test_settings_without_daily_goal_keep_the_saved_one(client: TestClient, config: Config) -> None:
    """A tab still running the app from before Daily goal (K85) sends no dailyGoal (F2): saving
    its settings must not turn Daily goal back on."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2, "goals": ""}
    client.put("/api/settings", json={**mine, "dailyGoal": False})
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert client.put("/api/settings", json=old_tab).json() == {
        **old_tab,
        "goals": "",
        "limits": "",
        "dailyGoal": False,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    # A value that isn't a boolean counts as not sent, as goals that aren't a string do.
    for other in (None, "false", 0):
        assert (
            client.put("/api/settings", json={**old_tab, "dailyGoal": other}).json()["dailyGoal"]
            is False
        ), other
    assert client.get("/api/state").json()["settings"]["dailyGoal"] is False
    assert client.get("/api/export").json()["settings"]["dailyGoal"] is False


def test_import_applies_a_files_daily_goal_only_to_unsaved_settings(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    # Nothing saved and a file from before Daily goal: it reads as on.
    older = {"format": "tracker-export", "version": 5, "settings": {"dailyPick": 4}}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, older).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["dailyGoal"] is True
    file = {"format": "tracker-export", "version": 5, "settings": {"dailyGoal": False}}
    assert post_import(client, file).json()["settings"] is True
    assert client.get("/api/state").json()["settings"]["dailyGoal"] is False
    client.put("/api/settings", json={"dailyGoal": True})
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["dailyGoal"] is True


def test_settings_carry_the_week_title_dates_by_default(client: TestClient, config: Config) -> None:
    """K131, K132: the week title is saved with the account, "dates" until it is set to "number",
    and the state carries it either way."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert client.put("/api/settings", json=mine).json()["weekTitle"] == "dates"
    assert client.put("/api/settings", json={**mine, "weekTitle": "number"}).json() == {
        **mine,
        "dailyGoal": True,
        "weekTitle": "number",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.get("/api/state").json()["settings"]["weekTitle"] == "number"
    assert client.put("/api/settings", json={**mine, "weekTitle": "dates"}).json()["weekTitle"] == (
        "dates"
    )
    assert client.get("/api/state").json()["settings"]["weekTitle"] == "dates"


def test_settings_without_a_week_title_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """A tab from before the week title sends none: saving its settings must not set it back to
    dates. A value other than "dates" or "number" counts as not sent."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2, "goals": ""}
    client.put("/api/settings", json={**mine, "weekTitle": "number"})
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert client.put("/api/settings", json=old_tab).json()["weekTitle"] == "number"
    for other in (None, "weeks", "Number", 46, True, ""):
        assert (
            client.put("/api/settings", json={**old_tab, "weekTitle": other}).json()["weekTitle"]
            == "number"
        ), other
    assert client.get("/api/state").json()["settings"]["weekTitle"] == "number"
    assert client.get("/api/export").json()["settings"]["weekTitle"] == "number"


def test_the_week_title_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries the week title; an import applies it only where no settings are saved,
    and a file without one reads as dates."""
    sign_up(client, config)
    client.put("/api/settings", json={"weekTitle": "number"})
    file = client.get("/api/export").json()
    assert file["settings"]["weekTitle"] == "number"
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["weekTitle"] == "number"
        assert bob.get("/api/export").json()["settings"]["weekTitle"] == "number"
    older = {"format": "tracker-export", "version": 5, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert carol.get("/api/state").json()["settings"]["weekTitle"] == "dates"
    client.put("/api/settings", json={"weekTitle": "dates"})
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["weekTitle"] == "dates"


def test_settings_store_the_press_animation_and_leave_it_unpicked_until_then(
    client: TestClient, config: Config
) -> None:
    """K206: the press animation is saved with the account. Until it is picked the API writes no
    default: the settings, the state and the export leave the key out, so each device can still
    play None under reduced motion."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert "pressAnimation" not in client.put("/api/settings", json=mine).json()
    assert "pressAnimation" not in client.get("/api/state").json()["settings"]
    assert "pressAnimation" not in client.get("/api/export").json()["settings"]
    assert client.put("/api/settings", json={**mine, "pressAnimation": "ripple"}).json() == {
        **mine,
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
        "pressAnimation": "ripple",
    }
    assert client.get("/api/state").json()["settings"]["pressAnimation"] == "ripple"
    for choice in ("pop", "random", "none"):
        put = client.put("/api/settings", json={**mine, "pressAnimation": choice})
        assert put.json()["pressAnimation"] == choice
        assert client.get("/api/state").json()["settings"]["pressAnimation"] == choice


def test_settings_without_a_press_animation_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """A tab from before K206 sends none, and nor does one that hasn't read it: saving their
    settings keeps the saved pick, and keeps an unpicked one unpicked. A value that isn't one of
    the eleven choices counts as not sent."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    client.put("/api/settings", json=old_tab)
    for other in (None, "confetti", "Pop", 3, True, ""):
        put = client.put("/api/settings", json={**old_tab, "pressAnimation": other})
        assert "pressAnimation" not in put.json(), other
    client.put("/api/settings", json={**old_tab, "pressAnimation": "fireworks"})
    assert client.put("/api/settings", json=old_tab).json()["pressAnimation"] == "fireworks"
    for other in (None, "confetti", "Pop", 3, True, ""):
        put = client.put("/api/settings", json={**old_tab, "pressAnimation": other})
        assert put.json()["pressAnimation"] == "fireworks", other
    assert client.get("/api/state").json()["settings"]["pressAnimation"] == "fireworks"
    assert client.get("/api/export").json()["settings"]["pressAnimation"] == "fireworks"


def test_the_press_animation_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries a picked press animation; an import applies it only where no settings are
    saved (saved settings win, K206), and a file without one leaves it unpicked."""
    sign_up(client, config)
    client.put("/api/settings", json={"pressAnimation": "splat"})
    file = client.get("/api/export").json()
    assert file["settings"]["pressAnimation"] == "splat"
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["pressAnimation"] == "splat"
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert "pressAnimation" not in carol.get("/api/state").json()["settings"]
    with other_client(config) as dave:
        sign_up(dave, config, "dave@example.com")
        dave.put("/api/settings", json={"dailyPick": 2})
        assert post_import(dave, file).json()["settings"] is False
        assert "pressAnimation" not in dave.get("/api/state").json()["settings"]
    client.put("/api/settings", json={"pressAnimation": "pop"})
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["pressAnimation"] == "pop"


def test_settings_carry_the_rest_look_and_colour_band_and_green_by_default(
    client: TestClient, config: Config
) -> None:
    """K218: Rest days (Band or Name only) and Rest day colour (Green, Blue, Violet or Sand) are
    saved with the account, Band and Green until they are set, and the state carries them."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    put = client.put("/api/settings", json=mine).json()
    assert (put["restLook"], put["restColour"]) == ("band", "green")
    picked = {**mine, "restLook": "name", "restColour": "violet"}
    assert client.put("/api/settings", json=picked).json() == {
        **picked,
        "dailyGoal": True,
        "weekTitle": "dates",
        "weekView": "week",
    }
    settings = client.get("/api/state").json()["settings"]
    assert (settings["restLook"], settings["restColour"]) == ("name", "violet")
    for look, colour in (("band", "blue"), ("name", "sand"), ("band", "green")):
        put = client.put("/api/settings", json={**mine, "restLook": look, "restColour": colour})
        assert (put.json()["restLook"], put.json()["restColour"]) == (look, colour)
        settings = client.get("/api/state").json()["settings"]
        assert (settings["restLook"], settings["restColour"]) == (look, colour)


def test_settings_without_a_rest_look_or_colour_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """K222: a tab from before K218 sends neither. Saving its settings must not set them back to
    Band and Green. A value that isn't one of the choices counts as not sent."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2, "goals": ""}
    client.put("/api/settings", json={**mine, "restLook": "name", "restColour": "sand"})
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    put = client.put("/api/settings", json=old_tab).json()
    assert (put["restLook"], put["restColour"]) == ("name", "sand")
    for other in (None, "Band", "stripe", "teal", 3, True, ""):
        body = {**old_tab, "restLook": other, "restColour": other}
        put = client.put("/api/settings", json=body).json()
        assert (put["restLook"], put["restColour"]) == ("name", "sand"), other
    # Each keeps its own: sending one leaves the other as saved.
    put = client.put("/api/settings", json={**old_tab, "restColour": "blue"}).json()
    assert (put["restLook"], put["restColour"]) == ("name", "blue")
    put = client.put("/api/settings", json={**old_tab, "restLook": "band"}).json()
    assert (put["restLook"], put["restColour"]) == ("band", "blue")
    settings = client.get("/api/state").json()["settings"]
    assert (settings["restLook"], settings["restColour"]) == ("band", "blue")
    exported = client.get("/api/export").json()["settings"]
    assert (exported["restLook"], exported["restColour"]) == ("band", "blue")


def test_the_rest_look_and_colour_export_and_import_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries both; an import applies them only where no settings are saved, and a file
    without them reads as Band and Green."""
    sign_up(client, config)
    client.put("/api/settings", json={"restLook": "name", "restColour": "violet"})
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        settings = bob.get("/api/state").json()["settings"]
        assert (settings["restLook"], settings["restColour"]) == ("name", "violet")
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        settings = carol.get("/api/state").json()["settings"]
        assert (settings["restLook"], settings["restColour"]) == ("band", "green")
    client.put("/api/settings", json={"restLook": "band", "restColour": "blue"})
    assert post_import(client, file).json()["settings"] is False
    settings = client.get("/api/state").json()["settings"]
    assert (settings["restLook"], settings["restColour"]) == ("band", "blue")


def test_settings_carry_shade_weeks_left_out_until_it_is_set(
    client: TestClient, config: Config
) -> None:
    """Shade even weeks is saved with the account as true or false. Until it is set the key is
    left out, which the app reads as off; the state and the export carry it once set."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert "shadeWeeks" not in client.put("/api/settings", json=mine).json()
    assert "shadeWeeks" not in client.get("/api/state").json()["settings"]
    for shade in (True, False, True):
        put = client.put("/api/settings", json={**mine, "shadeWeeks": shade}).json()
        assert put["shadeWeeks"] is shade
        assert client.get("/api/state").json()["settings"]["shadeWeeks"] is shade
        assert client.get("/api/export").json()["settings"]["shadeWeeks"] is shade


def test_settings_without_shade_weeks_keep_the_saved_one_and_a_non_boolean_is_not_sent(
    client: TestClient, config: Config
) -> None:
    """A tab from before Shade even weeks sends none, and a value that isn't a boolean counts as
    not sent: either keeps the saved one, and drops cleanly where nothing is saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    others: list[Any] = [None, "true", "yes", 1, 0, "", [], {}]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "shadeWeeks": other}).json()
        assert "shadeWeeks" not in put, other
    client.put("/api/settings", json={**old_tab, "shadeWeeks": True})
    assert client.put("/api/settings", json=old_tab).json()["shadeWeeks"] is True
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "shadeWeeks": other}).json()
        assert put["shadeWeeks"] is True, other
    # False is a pick, and it replaces the saved true.
    put = client.put("/api/settings", json={**old_tab, "shadeWeeks": False}).json()
    assert put["shadeWeeks"] is False
    assert client.put("/api/settings", json=old_tab).json()["shadeWeeks"] is False


def test_shade_weeks_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries it; an import applies it only where no settings are saved, and a file
    without it leaves it unset."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#30d158", "dailyPick": 3, "shadeWeeks": True})
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["shadeWeeks"] is True
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert "shadeWeeks" not in carol.get("/api/state").json()["settings"]


def test_settings_carry_section_look_left_out_until_it_is_set(
    client: TestClient, config: Config
) -> None:
    """The Labs tab's Activity sections look is saved with the account as tiles, dividers or
    bands. Until it is set the key is left out, which the app reads as tiles; the state and the
    export carry it once set."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert "sectionLook" not in client.put("/api/settings", json=mine).json()
    assert "sectionLook" not in client.get("/api/state").json()["settings"]
    for look in ("dividers", "bands", "tiles"):
        put = client.put("/api/settings", json={**mine, "sectionLook": look}).json()
        assert put["sectionLook"] == look
        assert client.get("/api/state").json()["settings"]["sectionLook"] == look
        assert client.get("/api/export").json()["settings"]["sectionLook"] == look


def test_settings_without_a_section_look_keep_the_saved_one_and_an_unknown_is_not_sent(
    client: TestClient, config: Config
) -> None:
    """A tab from before the Labs tab sends none, and a value that isn't one of the three looks
    counts as not sent: either keeps the saved one, and drops cleanly where nothing is saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    others: list[Any] = [None, "rows", "Tiles", "", 1, True, [], {}]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "sectionLook": other}).json()
        assert "sectionLook" not in put, other
    client.put("/api/settings", json={**old_tab, "sectionLook": "bands"})
    assert client.put("/api/settings", json=old_tab).json()["sectionLook"] == "bands"
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "sectionLook": other}).json()
        assert put["sectionLook"] == "bands", other
    put = client.put("/api/settings", json={**old_tab, "sectionLook": "tiles"}).json()
    assert put["sectionLook"] == "tiles"


def test_section_look_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries it; an import applies it only where no settings are saved, and a file
    without it leaves it unset."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#30d158", "dailyPick": 3, "sectionLook": "bands"})
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["sectionLook"] == "bands"
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert "sectionLook" not in carol.get("/api/state").json()["settings"]


def test_settings_carry_group_layout_left_out_until_it_is_set(
    client: TestClient, config: Config
) -> None:
    """The Labs tab's Activity group (K407, K408) is saved with the account as `name` or
    `section`. Until it is set the key is left out, which the app reads as the name line; the
    state and the export carry it once set."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert "groupLayout" not in client.put("/api/settings", json=mine).json()
    assert "groupLayout" not in client.get("/api/state").json()["settings"]
    for layout in ("section", "name"):
        put = client.put("/api/settings", json={**mine, "groupLayout": layout}).json()
        assert put["groupLayout"] == layout
        assert client.get("/api/state").json()["settings"]["groupLayout"] == layout
        assert client.get("/api/export").json()["settings"]["groupLayout"] == layout


def test_settings_without_a_group_layout_keep_the_saved_one_and_an_unknown_is_not_sent(
    client: TestClient, config: Config
) -> None:
    """A tab from before Activity group sends none, and a value that isn't one of the two
    layouts counts as not sent: either keeps the saved one, and drops cleanly where nothing is
    saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    others: list[Any] = [None, "Section", "tiles", "", 1, True, [], {}]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "groupLayout": other}).json()
        assert "groupLayout" not in put, other
    client.put("/api/settings", json={**old_tab, "groupLayout": "section"})
    assert client.put("/api/settings", json=old_tab).json()["groupLayout"] == "section"
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "groupLayout": other}).json()
        assert put["groupLayout"] == "section", other
    put = client.put("/api/settings", json={**old_tab, "groupLayout": "name"}).json()
    assert put["groupLayout"] == "name"


def test_group_layout_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries it; an import applies it only where no settings are saved, and a file
    without it leaves it unset."""
    sign_up(client, config)
    client.put(
        "/api/settings", json={"accent": "#30d158", "dailyPick": 3, "groupLayout": "section"}
    )
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["groupLayout"] == "section"
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert "groupLayout" not in carol.get("/api/state").json()["settings"]


def test_settings_carry_the_recommended_colour_and_keep_it_when_none_is_sent(
    client: TestClient, config: Config
) -> None:
    """Recommended days' colour (K416) is saved with the account. Until it is set the key is left
    out, which the app reads as Violet; the state and the export carry it once set. A tab that
    sends none, or a value that isn't one of the choices, keeps the saved one."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    others: list[Any] = [None, "green", "Violet", "dark green", "", 1, True, [], {}]
    assert "recommendedColour" not in client.put("/api/settings", json=mine).json()
    for other in others:
        put = client.put("/api/settings", json={**mine, "recommendedColour": other}).json()
        assert "recommendedColour" not in put, other
    for colour in setting_values("recommendedColour"):
        put = client.put("/api/settings", json={**mine, "recommendedColour": colour}).json()
        assert put["recommendedColour"] == colour
        assert client.get("/api/state").json()["settings"]["recommendedColour"] == colour
        assert client.get("/api/export").json()["settings"]["recommendedColour"] == colour
    assert client.put("/api/settings", json=mine).json()["recommendedColour"] == "light-green"
    for other in others:
        put = client.put("/api/settings", json={**mine, "recommendedColour": other}).json()
        assert put["recommendedColour"] == "light-green", other
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["recommendedColour"] == "light-green"


def test_settings_carry_icon_names_left_out_until_it_is_set(
    client: TestClient, config: Config
) -> None:
    """Names under the icons (the Labs tab) is saved with the account as true or false. Until it
    is set the key is left out, which the app reads as icons only; the state and the export carry
    it once set, and a second session reads what the first saved."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert "iconNames" not in client.put("/api/settings", json=mine).json()
    assert "iconNames" not in client.get("/api/state").json()["settings"]
    for named in (True, False, True):
        put = client.put("/api/settings", json={**mine, "iconNames": named}).json()
        assert put["iconNames"] is named
        assert client.get("/api/state").json()["settings"]["iconNames"] is named
        assert client.get("/api/export").json()["settings"]["iconNames"] is named
    # The other Labs and Appearance picks travel beside it, each on its own.
    put = client.put(
        "/api/settings",
        json={**mine, "iconNames": False, "shadeWeeks": True, "sectionLook": "bands"},
    ).json()
    assert (put["iconNames"], put["shadeWeeks"], put["sectionLook"]) == (False, True, "bands")


def test_settings_without_icon_names_keep_the_saved_one_and_a_non_boolean_is_not_sent(
    client: TestClient, config: Config
) -> None:
    """A tab from before Names under the icons sends none, and a value that isn't a boolean
    counts as not sent: either keeps the saved one, and drops cleanly where nothing is saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    others: list[Any] = [None, "true", "on", 1, 0, "", [], {}]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "iconNames": other}).json()
        assert "iconNames" not in put, other
    client.put("/api/settings", json={**old_tab, "iconNames": True})
    assert client.put("/api/settings", json=old_tab).json()["iconNames"] is True
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "iconNames": other}).json()
        assert put["iconNames"] is True, other
    # False is a pick, and it replaces the saved true.
    put = client.put("/api/settings", json={**old_tab, "iconNames": False}).json()
    assert put["iconNames"] is False
    assert client.put("/api/settings", json=old_tab).json()["iconNames"] is False


def test_icon_names_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries it; an import applies it only where no settings are saved, and a file
    without it leaves it unset."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#30d158", "dailyPick": 3, "iconNames": True})
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["iconNames"] is True
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert "iconNames" not in carol.get("/api/state").json()["settings"]
    # A file whose settings say off sets off where nothing is saved, and leaves a saved pick be.
    off = {**file, "settings": {**file["settings"], "iconNames": False}}
    with other_client(config) as dave:
        sign_up(dave, config, "dave@example.com")
        assert post_import(dave, off).json()["settings"] is True
        assert dave.get("/api/state").json()["settings"]["iconNames"] is False
    assert post_import(client, off).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["iconNames"] is True


#: The header experiment's three Labs settings (K350, K352, K353), each with a value to set.
HEADER_LABS: dict[str, list[Any]] = {
    "nameTitle": [True, False, True],
    "todayBorder": ["orange", "none", "pale-red", "ink", "violet", "sand"],
    "todayFill": [True, False, True],
}


def test_settings_carry_the_header_labs_settings_left_out_until_each_is_set(
    client: TestClient, config: Config
) -> None:
    """Tracker name as the title, Today's border and Fill today's name (the Labs tab) are saved
    with the account, each on its own. Until one is set its key is left out, which the app reads
    as off (None for the border); the state and the export carry each once set."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    put = client.put("/api/settings", json=mine).json()
    state = client.get("/api/state").json()["settings"]
    for key, values in HEADER_LABS.items():
        assert key not in put and key not in state, key
        for value in values:
            put = client.put("/api/settings", json={**mine, key: value}).json()
            assert put[key] == value, key
            assert client.get("/api/state").json()["settings"][key] == value, key
            assert client.get("/api/export").json()["settings"][key] == value, key
    # All three travel beside the other Labs picks, each keeping its own value.
    put = client.put(
        "/api/settings",
        json={
            **mine,
            "nameTitle": False,
            "todayBorder": "violet",
            "todayFill": True,
            "iconNames": True,
            "sectionLook": "bands",
        },
    ).json()
    assert (
        put["nameTitle"],
        put["todayBorder"],
        put["todayFill"],
        put["iconNames"],
        put["sectionLook"],
    ) == (False, "violet", True, True, "bands")


def test_settings_without_the_header_labs_settings_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """A tab from before the experiment sends none of the three, and a value that isn't one of a
    setting's choices counts as not sent: either keeps the saved one, and drops cleanly where
    nothing is saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    bad: dict[str, list[Any]] = {
        "nameTitle": [None, "true", 1, 0, "", [], {}],
        "todayBorder": [None, "green", "Orange", "pale red", 1, True, "", [], {}],
        "todayFill": [None, "true", 1, 0, "", [], {}],
    }
    for key, others in bad.items():
        for other in others:
            put = client.put("/api/settings", json={**old_tab, key: other}).json()
            assert key not in put, (key, other)
    picks = {"nameTitle": True, "todayBorder": "sand", "todayFill": True}
    client.put("/api/settings", json={**old_tab, **picks})
    put = client.put("/api/settings", json=old_tab).json()
    assert {k: put[k] for k in picks} == picks
    for key, others in bad.items():
        for other in others:
            put = client.put("/api/settings", json={**old_tab, key: other}).json()
            assert put[key] == picks[key], (key, other)
    # Off and None are picks, and each replaces its saved value on its own.
    put = client.put("/api/settings", json={**old_tab, "todayBorder": "none"}).json()
    assert (put["nameTitle"], put["todayBorder"], put["todayFill"]) == (True, "none", True)
    put = client.put("/api/settings", json={**old_tab, "nameTitle": False, "todayFill": False})
    assert (put.json()["nameTitle"], put.json()["todayFill"]) == (False, False)
    put = client.put("/api/settings", json=old_tab).json()
    assert (put["nameTitle"], put["todayBorder"], put["todayFill"]) == (False, "none", False)


def test_header_labs_settings_export_and_import_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries the three; an import applies them only where no settings are saved, and a
    file without them leaves them unset."""
    sign_up(client, config)
    picks = {"nameTitle": True, "todayBorder": "pale-red", "todayFill": True}
    client.put("/api/settings", json={"accent": "#30d158", "dailyPick": 3, **picks})
    file = client.get("/api/export").json()
    assert {k: file["settings"][k] for k in picks} == picks
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        settings = bob.get("/api/state").json()["settings"]
        assert {k: settings[k] for k in picks} == picks
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        settings = carol.get("/api/state").json()["settings"]
        assert not set(picks) & set(settings)
    # A file that says off sets off where nothing is saved, and leaves a saved pick be.
    off = {
        **file,
        "settings": {**file["settings"], "nameTitle": False, "todayBorder": "none"},
    }
    with other_client(config) as dave:
        sign_up(dave, config, "dave@example.com")
        assert post_import(dave, off).json()["settings"] is True
        settings = dave.get("/api/state").json()["settings"]
        assert (settings["nameTitle"], settings["todayBorder"]) == (False, "none")
    assert post_import(client, off).json()["settings"] is False
    settings = client.get("/api/state").json()["settings"]
    assert {k: settings[k] for k in picks} == picks


def test_settings_carry_the_text_sizes_and_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """The activity names' and the sidebar's text sizes (the Labs tab, K391) are saved with the
    account, each on its own. Unset, a key is left out; a body without one, or with a size out of
    range, keeps the saved one; the export carries them and an import applies them only where no
    settings are saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    put = client.put("/api/settings", json={**old_tab, "nameSize": 60}).json()
    assert not {"nameSize", "sidebarSize"} & set(put)
    put = client.put("/api/settings", json={**old_tab, "nameSize": 85}).json()
    assert put["nameSize"] == 85 and "sidebarSize" not in put
    put = client.put("/api/settings", json={**old_tab, "sidebarSize": 100}).json()
    assert (put["nameSize"], put["sidebarSize"]) == (85, 100)
    others: list[Any] = [None, 65, 115, 90.5, "90", True]
    for other in others:
        body = {**old_tab, "nameSize": other, "sidebarSize": other}
        put = client.put("/api/settings", json=body).json()
        assert (put["nameSize"], put["sidebarSize"]) == (85, 100), other
    state = client.get("/api/state").json()["settings"]
    assert (state["nameSize"], state["sidebarSize"]) == (85, 100)
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        settings = bob.get("/api/state").json()["settings"]
        assert (settings["nameSize"], settings["sidebarSize"]) == (85, 100)
    file["settings"]["nameSize"] = 70
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["nameSize"] == 85


def test_settings_carry_the_interface_size_and_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """The interface's size (the Labs tab, K410) is saved with the account. Unset, the key is left
    out; a body without it, or with a size out of range, keeps the saved one; the export carries it
    and an import applies it only where no settings are saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert "uiSize" not in client.put("/api/settings", json={**old_tab, "uiSize": 60}).json()
    assert client.put("/api/settings", json={**old_tab, "uiSize": 75}).json()["uiSize"] == 75
    assert client.put("/api/settings", json=old_tab).json()["uiSize"] == 75
    others: list[Any] = [None, 65, 115, 90.5, "90", True]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "uiSize": other}).json()
        assert put["uiSize"] == 75, other
    assert client.get("/api/state").json()["settings"]["uiSize"] == 75
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["uiSize"] == 75
    file["settings"]["uiSize"] = 110
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["uiSize"] == 75


def test_settings_carry_the_today_width_and_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """The width of Today's tiles (the Labs tab, K440) is saved with the account. Unset, the key is
    left out; a body without it, or with anything else, keeps the saved one; the export carries it
    and an import applies it only where no settings are saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert "todayWidth" not in client.put("/api/settings", json=old_tab).json()
    for width in (50, 75):
        put = client.put("/api/settings", json={**old_tab, "todayWidth": width}).json()
        assert put["todayWidth"] == width
    others: list[Any] = [None, 60, "50", "above", True]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "todayWidth": other}).json()
        assert put["todayWidth"] == 75, other
    assert client.put("/api/settings", json=old_tab).json()["todayWidth"] == 75
    assert client.get("/api/state").json()["settings"]["todayWidth"] == 75
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["todayWidth"] == 75
    file["settings"]["todayWidth"] = 50
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["todayWidth"] == 75


def test_settings_carry_the_today_columns_and_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """The columns of Today's planned tile (the Labs tab, K509) are saved with the account. Unset,
    the key is left out; a body without it, or with anything else, keeps the saved one; the export
    carries it and an import applies it only where no settings are saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert "todayColumns" not in client.put("/api/settings", json=old_tab).json()
    for columns in (1, 2):
        put = client.put("/api/settings", json={**old_tab, "todayColumns": columns}).json()
        assert put["todayColumns"] == columns
    others: list[Any] = [None, 0, 3, "1", 1.0, True]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "todayColumns": other}).json()
        assert put["todayColumns"] == 2, other
    assert client.put("/api/settings", json=old_tab).json()["todayColumns"] == 2
    assert client.get("/api/state").json()["settings"]["todayColumns"] == 2
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["todayColumns"] == 2
    file["settings"]["todayColumns"] = 1
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["todayColumns"] == 2


def test_settings_carry_the_wheel_clicks_and_keep_the_saved_ones(
    client: TestClient, config: Config
) -> None:
    """The mouse wheel's clicks to the next tracker (the Labs tab, K420) are saved with the account.
    Unset, the key is left out; a body without it, or with a count out of range, keeps the saved
    one; the export carries it and an import applies it only where no settings are saved."""
    sign_up(client, config)
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert "wheelClicks" not in client.put("/api/settings", json=old_tab).json()
    put = client.put("/api/settings", json={**old_tab, "wheelClicks": 2}).json()
    assert put["wheelClicks"] == 2
    others: list[Any] = [None, 0, 7, 2.5, "3", True]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "wheelClicks": other}).json()
        assert put["wheelClicks"] == 2, other
    assert client.put("/api/settings", json=old_tab).json()["wheelClicks"] == 2
    assert client.get("/api/state").json()["settings"]["wheelClicks"] == 2
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["wheelClicks"] == 2
    file["settings"]["wheelClicks"] = 5
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["wheelClicks"] == 2


def test_settings_carry_the_week_view_mon_to_sun_by_default(
    client: TestClient, config: Config
) -> None:
    """Week view (Mon-Sun, Last 7 days or Last 14 days) is saved with the account, Mon-Sun until it
    is set, and the state carries it, so a pick on one device shows on another."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 5, "foodPick": 4, "goals": "", "limits": ""}
    assert client.put("/api/settings", json=mine).json()["weekView"] == "week"
    assert client.get("/api/state").json()["settings"]["weekView"] == "week"
    for view in ("last14", "last7", "week"):
        put = client.put("/api/settings", json={**mine, "weekView": view}).json()
        assert put == {
            **mine,
            "dailyGoal": True,
            "weekTitle": "dates",
            "restLook": "band",
            "restColour": "green",
            "weekView": view,
        }
        assert client.get("/api/state").json()["settings"]["weekView"] == view


def test_settings_without_a_week_view_keep_the_saved_one(
    client: TestClient, config: Config
) -> None:
    """A tab from before Week view sends none. Saving its settings must not set the saved view back
    to Mon-Sun. A value that isn't one of the three counts as not sent."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#30d158", "dailyPick": 3, "weekView": "last14"})
    old_tab = {"accent": "#0a84ff", "dailyPick": 6, "foodPick": 2}
    assert client.put("/api/settings", json=old_tab).json()["weekView"] == "last14"
    others: list[Any] = [None, "Week", "last", "last21", "fortnight", 7, True, "", [], {}]
    for other in others:
        put = client.put("/api/settings", json={**old_tab, "weekView": other}).json()
        assert put["weekView"] == "last14", other
    assert client.get("/api/state").json()["settings"]["weekView"] == "last14"
    assert client.get("/api/export").json()["settings"]["weekView"] == "last14"
    # Sent, it changes; the other picks stay as saved.
    put = client.put("/api/settings", json={**old_tab, "weekView": "last7"}).json()
    assert (put["weekView"], put["accent"]) == ("last7", "#0a84ff")


def test_the_week_view_exports_and_imports_into_unsaved_settings_only(
    client: TestClient, config: Config
) -> None:
    """Export carries it; an import applies it only where no settings are saved, and a file
    without it reads as Mon-Sun."""
    sign_up(client, config)
    client.put("/api/settings", json={"weekView": "last14"})
    file = client.get("/api/export").json()
    assert file["settings"]["weekView"] == "last14"
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["weekView"] == "last14"
    older = {"format": "tracker-export", "version": 7, "settings": {"dailyPick": 4}}
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, older).json()["settings"] is True
        assert carol.get("/api/state").json()["settings"]["weekView"] == "week"
    client.put("/api/settings", json={"weekView": "last7"})
    assert post_import(client, file).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["weekView"] == "last7"


def test_settings_without_goals_keep_the_saved_ones(client: TestClient, config: Config) -> None:
    """A tab still running the app from before My goals sends no `goals` (F1): it must not erase
    the saved text, and neither must a value that isn't a string."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2}
    assert client.put("/api/settings", json={**mine, "goals": "Lose 3 kg."}).json() == {
        **mine,
        "goals": "Lose 3 kg.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    old_tab = {"accent": "#30d158", "dailyPick": 5, "foodPick": 2}
    kept = {
        **old_tab,
        "goals": "Lose 3 kg.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.put("/api/settings", json=old_tab).json() == kept
    assert client.put("/api/settings", json={**old_tab, "goals": None}).json()["goals"] == (
        "Lose 3 kg."
    )
    assert client.get("/api/state").json()["settings"] == kept
    # Clearing them on purpose is a string too.
    assert client.put("/api/settings", json={**old_tab, "goals": "  "}).json()["goals"] == ""


def test_goals_are_normalised_like_notes(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    # Without any saved settings, no goals reads as none.
    assert client.put("/api/settings", json={"dailyPick": 3}).json()["goals"] == ""
    # Trimmed of spaces, tabs and line breaks, and cut at 1,000 code points (an emoji is one).
    text = "\n\t Run 5 km.\n" + "🥦" * 1200
    saved = client.put("/api/settings", json={"goals": text}).json()["goals"]
    assert saved == "Run 5 km.\n" + "🥦" * (1000 - len("Run 5 km.\n"))
    assert len(saved) == 1000


def test_settings_store_limits_and_keep_them_when_a_body_omits_them(
    client: TestClient, config: Config
) -> None:
    """The limits note (K107) is stored and read back with the rest. A tab that sends no `limits`,
    or a value that isn't a string, keeps the saved note, as it keeps My goals."""
    sign_up(client, config)
    mine = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2, "goals": "Run 5 km."}
    stored = client.put("/api/settings", json={**mine, "limits": "Bad left knee."}).json()
    assert stored == {
        **mine,
        "limits": "Bad left knee.",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.get("/api/state").json()["settings"] == stored
    old_tab = {"accent": "#0a84ff", "dailyPick": 5, "foodPick": 2}
    kept = {
        **old_tab,
        "goals": "Run 5 km.",
        "limits": "Bad left knee.",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert client.put("/api/settings", json=old_tab).json() == kept
    for other in (None, 0, ["x"], {"a": 1}):
        sent = {**old_tab, "limits": other}
        assert client.put("/api/settings", json=sent).json()["limits"] == "Bad left knee.", other
    assert client.get("/api/state").json()["settings"] == kept
    # Clearing it on purpose is a string too, and leaves My goals alone.
    cleared = client.put("/api/settings", json={**old_tab, "limits": " \n"}).json()
    assert (cleared["limits"], cleared["goals"]) == ("", "Run 5 km.")


def test_limits_are_normalised_like_goals(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    # Without any saved settings, no limits reads as none.
    assert client.put("/api/settings", json={"dailyPick": 3}).json()["limits"] == ""
    # Trimmed of spaces, tabs and line breaks, and cut at 1,000 code points (an emoji is one).
    text = "\n\t No running.\n" + "🦵" * 1200
    saved = client.put("/api/settings", json={"limits": text}).json()["limits"]
    assert saved == "No running.\n" + "🦵" * (1000 - len("No running.\n"))
    assert len(saved) == 1000
    assert client.get("/api/export").json()["settings"]["limits"] == saved


#: An exercise page with Details hidden and Recent weeks first (K66), Group before Notes (K408).
ARRANGED = {"order": ["history", "group", "notes", "details", "plan"], "hidden": ["details"]}
SETTINGS = {
    "accent": "#bf5af2",
    "dailyPick": 4,
    "foodPick": 3,
    "goals": "",
    "limits": "",
    "dailyGoal": True,
    "weekTitle": "dates",
    "restLook": "band",
    "restColour": "green",
    "weekView": "week",
}


def test_settings_carry_each_types_item_page_arrangement(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    sent = {
        **SETTINGS,
        "itemSections": {
            # Saved before Group (K408): it goes back just before Notes.
            "strength": {
                "order": ["history", "map", "notes", "notes", "details", "plan"],
                "hidden": ["details"],
            },
            "food": {"order": ["plan", "notes", "details", "history"], "hidden": []},
        },
    }
    # The strength kind's arrangement goes under its old key too, for a tab on older code.
    saved = {**SETTINGS, "itemSections": {"strength": ARRANGED, "exercise": ARRANGED}}
    assert client.put("/api/settings", json=sent).json() == saved
    assert client.get("/api/state").json()["settings"] == saved
    # Back to the default: the key goes, as for an account that never arranged a page.
    assert client.put("/api/settings", json={**SETTINGS, "itemSections": {}}).json() == SETTINGS
    assert client.get("/api/state").json()["settings"] == SETTINGS


def test_the_left_column_round_trips_and_a_default_one_is_left_out(
    client: TestClient, config: Config
) -> None:
    """The columns of a laptop (K327) are kept as `left`, known keys in the default order, and
    left out while the left column is the plan alone."""
    sign_up(client, config)
    columns = {**ARRANGED, "left": ["history", "plan", "map", "plan"]}
    kept = {**ARRANGED, "left": ["plan", "history"]}
    saved = {**SETTINGS, "itemSections": {"strength": kept, "exercise": kept}}
    assert (
        client.put("/api/settings", json={**SETTINGS, "itemSections": {"strength": columns}}).json()
        == saved
    )
    assert client.get("/api/state").json()["settings"] == saved
    assert client.get("/api/export").json()["settings"]["itemSections"] == {"strength": kept}
    stored = connect(config.db_path)
    try:
        row = stored.execute("SELECT item_sections FROM settings").fetchone()[0]
    finally:
        stored.close()
    assert json.loads(row) == {"strength": kept}
    # Back to the plan alone: `left` goes, and an arrangement that is otherwise default goes too.
    plan_only = {"order": ["plan", "notes", "details", "history"], "hidden": [], "left": ["plan"]}
    assert (
        client.put("/api/settings", json={**SETTINGS, "itemSections": {"food": plan_only}}).json()
        == SETTINGS
    )
    # A `left` that is not a list is ignored, as an unusable value is elsewhere.
    odd = {**ARRANGED, "left": "notes"}
    expected = {**SETTINGS, "itemSections": {"strength": ARRANGED, "exercise": ARRANGED}}
    assert (
        client.put("/api/settings", json={**SETTINGS, "itemSections": {"strength": odd}}).json()
        == expected
    )


def test_settings_without_item_sections_keep_the_saved_arrangement(
    client: TestClient, config: Config
) -> None:
    """A tab still running the app from before arranging (K66) sends no itemSections."""
    sign_up(client, config)
    assert client.put("/api/settings", json=SETTINGS).json() == SETTINGS
    client.put("/api/settings", json={**SETTINGS, "itemSections": {"strength": ARRANGED}})
    old_tab = {**SETTINGS, "dailyPick": 6}
    saved = {**old_tab, "itemSections": {"strength": ARRANGED, "exercise": ARRANGED}}
    assert client.put("/api/settings", json=old_tab).json() == saved
    assert client.get("/api/state").json()["settings"] == saved


def test_a_tab_on_older_code_keeps_the_strength_arrangement(
    client: TestClient, config: Config
) -> None:
    """A tab from before the kind rename (K123) reads and sends the `exercise` key: it reads the
    strength kind's arrangement there, and what it sends back is stored as strength's."""
    sign_up(client, config)
    client.put("/api/settings", json={**SETTINGS, "itemSections": {"strength": ARRANGED}})
    old = client.get("/api/state").json()["settings"]["itemSections"]["exercise"]
    assert old == ARRANGED
    # It knows no Group (K408) either: Group goes back just before Notes.
    moved = {"order": ["notes", "plan", "details", "history"], "hidden": []}
    kept = {"order": ["group", "notes", "plan", "details", "history"], "hidden": []}
    client.put("/api/settings", json={**SETTINGS, "itemSections": {"exercise": moved}})
    stored = connect(config.db_path)
    try:
        row = stored.execute("SELECT item_sections FROM settings").fetchone()[0]
    finally:
        stored.close()
    assert json.loads(row) == {"strength": kept}
    assert client.get("/api/export").json()["settings"]["itemSections"] == {"strength": kept}


@pytest.mark.parametrize(
    "item_sections",
    [
        None,
        [],
        "history",
        {"swimming": ARRANGED},
        {"diet": ARRANGED},
        {"strength": ["history"]},
        {"strength": {"order": ["history"]}},
        {"exercise": {"order": "history", "hidden": []}},
        {"strength": {"order": ["history", 2], "hidden": []}},
    ],
)
def test_a_malformed_arrangement_is_refused(
    client: TestClient, config: Config, item_sections: object
) -> None:
    sign_up(client, config)
    client.put("/api/settings", json={**SETTINGS, "itemSections": {"food": ARRANGED}})
    r = client.put(
        "/api/settings", json={**SETTINGS, "dailyPick": 7, "itemSections": item_sections}
    )
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    # Nothing changed, the other settings included.
    assert client.get("/api/state").json()["settings"] == {
        **SETTINGS,
        "itemSections": {"food": ARRANGED},
    }


def test_a_stored_arrangement_reads_without_types_it_does_not_know(
    client: TestClient, config: Config
) -> None:
    """A row written by a newer version, with a type this one lacks, still reads."""
    sign_up(client, config)
    client.put("/api/settings", json=SETTINGS)
    conn = connect(config.db_path)
    try:
        conn.execute(
            "UPDATE settings SET item_sections = ?",
            (json.dumps({"swimming": ARRANGED, "strength": ARRANGED}),),
        )
    finally:
        conn.close()
    assert client.get("/api/export").json()["settings"] == {
        **SETTINGS,
        "itemSections": {"strength": ARRANGED},
    }


def test_the_arrangement_exports_and_imports_into_an_empty_account(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    client.put("/api/settings", json={**SETTINGS, "itemSections": {"strength": ARRANGED}})
    exported = client.get("/api/export").json()
    assert exported["settings"] == {**SETTINGS, "itemSections": {"strength": ARRANGED}}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, exported).json()["settings"] is True
        assert bob.get("/api/export").json()["settings"] == exported["settings"]
        # Saved settings win: a second file's arrangement doesn't apply.
        other = {**exported, "settings": {**SETTINGS, "itemSections": {"food": ARRANGED}}}
        assert post_import(bob, other).json()["settings"] is False
        assert bob.get("/api/export").json()["settings"] == exported["settings"]


def test_users_cannot_see_or_change_each_others_data(client: TestClient, config: Config) -> None:
    sign_up(client, config, "alice@example.com")
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [PUSHUPS], "rev": 0})
    client.put(f"/api/ticks/exercise/{WEEK}/pu/0", json={"mark": "partial"})
    client.put("/api/settings", json={"accent": "#0a84ff", "dailyPick": 5, "foodPick": 4})
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert bob.get("/api/state").json() == EMPTY_STATE
        bobs = bob.get("/api/export").json()
        assert (bobs["sections"]["exercise"], bobs["details"]["exercise"]) == (
            {"plans": {}, "log": {}},
            {},
        )
        # Bob's writes to the same week create his own rows, not edits of Alice's.
        assert bob.put(f"/api/plans/exercise/{WEEK}", json={"items": [], "rev": 0}).json() == {
            "rev": 1
        }
        assert (
            bob.put(f"/api/ticks/exercise/{WEEK}/pu/1", json={"mark": "great"}).json()["days"][0]
            is None
        )
        bob.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 2})
        bob.post(
            "/api/import",
            content=json.dumps(read_fixture("sample/export.json")),
            headers={"Content-Type": "application/json"},
        )
    alice = client.get("/api/state").json()
    assert alice["exercise"]["plans"] == {WEEK: [PUSHUPS]}
    assert alice["exercise"]["log"] == {WEEK: {"pu": ["partial"] + [None] * 6}}
    assert alice["diet"] == EMPTY
    assert alice["settings"] == {
        "accent": "#0a84ff",
        "dailyPick": 5,
        "foodPick": 4,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }


def test_one_accounts_writes_never_reach_another_with_the_same_ids(
    client: TestClient, config: Config
) -> None:
    """Every first tracker and the sample items have the same ids in each account, so a write
    that forgot whose row it changes would land in the other account's."""
    before, after = "2026-10-12", "2026-10-26"
    sign_up(client, config, "alice@example.com")
    client.put("/api/settings", json={"accent": "#0a84ff", "dailyPick": 5, "foodPick": 4})
    counted = {**PUSHUPS, "sets": 3}
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [counted], "rev": 0})
    client.put(f"/api/ticks/exercise/{WEEK}/pu/0", json={"mark": "partial-solid", "sets": 2})
    for week in (before, WEEK, after):
        r = client.put(
            f"/api/details/exercise/pu/{week}",
            json={"details": {"notes": f"Alice's {week}"}, "rev": 0},
        )
        assert r.status_code == 200, r.text
    for day in (0, 1):
        client.put(f"/api/rest/exercise/{WEEK}/{day}", json={"rest": True})
    trackers, state = client.get("/api/trackers").json(), client.get("/api/state").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        # Nothing planned here, so a count has nothing to count, in a week with a plan of Alice's
        # and in one before it.
        for week in (WEEK, before):
            tick = bob.put(
                f"/api/ticks/exercise/{week}/pu/1", json={"mark": "partial-solid", "sets": 2}
            ).json()
            assert tick["counts"] == [0] * 7, week
        # A first note pins the week before it empty, not with Alice's.
        r = bob.put(
            f"/api/details/exercise/pu/{WEEK}",
            json={"details": {"notes": "Bob's"}, "rev": 0, "pin": True},
        )
        assert {w: p["details"] for w, p in r.json()["pins"].items()} == {before: {}}
        mine = bob.get("/api/trackers").json()["trackers"][0]
        r = bob.patch(
            "/api/trackers/exercise",
            json={"rev": mine["rev"], "name": "Bob's", "dailyTarget": 2, "colour": "teal"},
        )
        assert r.status_code == 200, r.text
        bob.put("/api/settings", json={"accent": "#bf5af2", "dailyPick": 3, "foodPick": 1})
        # Two set, then one cleared, then the row gone: an insert, two updates and a delete.
        for day, rest in ((0, True), (2, True), (0, False), (2, False)):
            r = bob.put(f"/api/rest/exercise/{WEEK}/{day}", json={"rest": rest})
            assert r.status_code == 200
    assert client.get("/api/trackers").json() == trackers
    assert client.get("/api/state").json() == state


# --- import and export --------------------------------------------------------------------------


def post_import(client: TestClient, payload: Any) -> Any:
    text = payload if isinstance(payload, str) else json.dumps(payload)
    return client.post("/api/import", content=text, headers={"Content-Type": "application/json"})


def padded_export(size: int) -> str:
    """An export file of about `size` bytes: the sample, with a long goals text as padding."""
    sample = copy.deepcopy(read_fixture("sample/export.json"))
    sample["settings"]["goals"] = "x" * size
    return json.dumps(sample)


def test_an_import_may_be_up_to_six_mebibytes(client: TestClient, config: Config) -> None:
    """A full account (5 MiB quota) must round-trip through Export and Import, so /api/import
    takes up to 6 MiB; every other write takes far less."""
    sign_up(client, config)
    r = post_import(client, padded_export(3 << 20))
    assert r.status_code == 200
    assert r.json()["weeks"] == 7


def test_a_chunked_import_over_a_mebibyte_is_read(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    text = padded_export(2 << 20).encode()

    def chunks() -> Any:
        for i in range(0, len(text), 64 * 1024):
            yield text[i : i + 64 * 1024]

    r = client.post("/api/import", content=chunks(), headers={"Content-Type": "application/json"})
    assert r.status_code == 200


def test_an_import_over_six_mebibytes_is_refused(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    r = post_import(client, padded_export(6 << 20))
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})


def test_an_import_has_a_limit_on_the_memory_it_takes_once_parsed(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    sign_up(client, config)
    sample = json.dumps(read_fixture("sample/export.json"))
    size = parsed_size(sample, MAX_IMPORT_PARSED)
    monkeypatch.setattr(app_module, "MAX_IMPORT_PARSED", size - 1)
    r = post_import(client, sample)
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})
    monkeypatch.setattr(app_module, "MAX_IMPORT_PARSED", size)
    assert post_import(client, sample).status_code == 200


@pytest.mark.parametrize(
    ("text", "size"),
    [
        ("[]", 110),
        ('{"a":[{}]}', 230 + 60 + 63 + 110 + 230),
        ('["ab","cd"]', 110 + 8 + 2 * 64),
        ("[1000,1.5,-7]", 110 + 2 * 8 + 3 * 32),
        ("[null,true,false,7, 7 ,0]", 110 + 5 * 8),
        # A key written again takes only its place.
        ('[{"a":0},{"a" :0}]', 110 + 8 + 2 * 230 + 2 * 60 + 63),
        # Each of many keys counts, whatever its value.
        ('{"a":0,"b":0,"c":0}', 230 + 2 * 8 + 3 * (60 + 63)),
        # Nothing inside a string counts as anything but its characters.
        ('["0] [{ 12 \\" 0]"]', 110 + 60 + 16),
        ('["é"]', 110 + 60 + 3 * 4),
        ('["\\u00e9"]', 110 + 60 + 8 * 4),
        ('["no end', 110 + 60 + 7),
    ],
)
def test_the_parsed_size_counts_each_part_that_takes_memory(text: str, size: int) -> None:
    assert parsed_size(text, 10_000) == size


def test_the_parsed_size_stops_soon_after_the_most() -> None:
    assert 1000 < parsed_size("[" * 1_000_000, 1000) < 1200


def test_twenty_years_of_fifty_activities_is_under_that_limit() -> None:
    """A week holds two lists for each activity, its marks and its counted sets."""
    marks = {
        f"item-{i}": [None, "great", "great-solid", None, "okay", None, None] for i in range(50)
    }
    counts = {f"item-{i}": [0, 3, 12, 0, 2, 0, 0] for i in range(50)}
    weeks = {f"week-{i}": {"marks": marks, "counts": counts} for i in range(20 * 52)}
    assert parsed_size(json.dumps(weeks), 2 * MAX_IMPORT_PARSED) < MAX_IMPORT_PARSED


def test_sample_import_then_export_round_trips(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    sample = read_fixture("sample/export.json")
    r = post_import(client, sample)
    # The same counts the browser's confirm step shows for this file (App.spec.ts).
    assert r.json() == {
        "trackers": 0,
        # Six weeks of exercise and food plans and one of cardio (K90).
        "weeks": 7,
        "ticks": 108,
        "details": 3,
        "settings": True,
        "conversations": 0,
    }
    exported = client.get("/api/export")
    assert (sample["version"], exported.json()["version"]) == (5, 7)
    assert (
        exported.headers["content-disposition"] == 'attachment; filename="tracker-2026-10-23.json"'
    )
    # The sample is from before Daily goal (K85) and the week title (K131): its settings read as
    # on and as dates, and export so. Its daily targets are the first trackers' now.
    assert "dailyGoal" not in sample["settings"]
    assert "weekTitle" not in sample["settings"]
    picks = (sample["settings"]["dailyPick"], sample["settings"]["foodPick"])
    trackers = copy.deepcopy(FIRST_TRACKERS)
    trackers[0]["dailyTarget"], trackers[2]["dailyTarget"] = picks
    expected = {
        **as_version_7(sample, trackers),
        "exportedAt": "2026-10-23T08:00:00.000Z",
        "settings": {
            **sample["settings"],
            "dailyGoal": True,
            "weekTitle": "dates",
            "restLook": "band",
            "restColour": "green",
            "weekView": "week",
        },
        "conversations": [],
    }
    assert exported.json() == expected
    assert post_import(client, sample).json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }
    assert client.get("/api/export").json() == expected


def test_a_version_7_round_trip_keeps_each_weeks_notes(client: TestClient, config: Config) -> None:
    """October's and November's notes differ, and a later week is cleared: export and import
    into another account keep each row at its week, and every week shows what it showed."""
    sign_up(client, config)
    pu = "/api/details/exercise/pu"
    rows = {
        "2026-10-05": {"notes": "October.", "fields": {"equipment": "Mat"}},
        "2026-11-02": {"notes": "November."},
        "2026-11-16": {},
    }
    for week, doc in rows.items():
        assert client.put(f"{pu}/{week}", json={"details": doc, "rev": 0}).status_code == 200
    exported = client.get("/api/export").json()
    assert exported["details"]["exercise"] == {"pu": rows}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, exported).json()["details"] == 1
        assert bob.get("/api/state").json()["detailsByWeek"]["exercise"] == {"pu": rows}
        again = bob.get("/api/export").json()
        assert {**again, "exportedAt": ""} == {**exported, "exportedAt": ""}


def test_import_merges_without_deleting(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [PUSHUPS], "rev": 0})
    client.put(f"/api/ticks/exercise/{WEEK}/pu/0", json={"mark": "missed"})
    client.put("/api/settings", json={"accent": "#ff9f0a", "dailyPick": 2})
    squats = {"id": "sq", "name": "Squats", "reps": 15, "target": 4}
    r = post_import(
        client,
        {
            "format": "fitness-planner-export",
            "version": 1,
            "exercise": {
                "plans": {WEEK: [squats], "2026-10-12": [squats]},
                "log": {WEEK: {"pu": [False, True, False, False, False, False, False]}},
            },
            "settings": {"accent": "#0a84ff", "dailyPick": 4},
        },
    )
    assert r.json() == {
        "trackers": 0,
        "weeks": 1,
        "ticks": 1,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }
    state = client.get("/api/state").json()
    assert state["exercise"]["plans"] == {"2026-10-12": [squats], WEEK: [PUSHUPS]}
    assert state["exercise"]["revs"] == {"2026-10-12": 1, WEEK: 1}
    # A version 1 file's true day reads as great; the day already marked keeps its mark.
    assert state["exercise"]["log"][WEEK]["pu"][:2] == ["missed", "great"]
    assert state["settings"] == {
        "accent": "#ff9f0a",
        "dailyPick": 2,
        "foodPick": 2,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }


def test_import_fills_empty_goals_only(client: TestClient, config: Config) -> None:
    """A file's goals fill an account's empty goals; goals already saved stay (F17)."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#ff9f0a", "dailyPick": 2})
    settings = {"accent": "#0a84ff", "dailyPick": 4, "goals": "Run 5 km by March."}
    file = {"format": "tracker-export", "version": 5, "settings": settings}
    assert post_import(client, file).json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": True,
        "conversations": 0,
    }
    # Only the goals came from the file: the saved picks stay.
    assert client.get("/api/state").json()["settings"] == {
        "accent": "#ff9f0a",
        "dailyPick": 2,
        "foodPick": 2,
        "goals": "Run 5 km by March.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    again = {**file, "settings": {**settings, "goals": "Something else."}}
    assert post_import(client, again).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["goals"] == "Run 5 km by March."


def test_import_fills_empty_limits_only(client: TestClient, config: Config) -> None:
    """A file's limits note fills an account's empty one; a note already saved stays, as with My
    goals. Each note fills on its own."""
    sign_up(client, config)
    client.put("/api/settings", json={"accent": "#ff9f0a", "dailyPick": 2, "goals": "Mine."})
    settings = {"accent": "#0a84ff", "goals": "Theirs.", "limits": "Only 30 minutes a day."}
    file = {"format": "tracker-export", "version": 5, "settings": settings}
    assert post_import(client, file).json()["settings"] is True
    assert client.get("/api/state").json()["settings"] == {
        "accent": "#ff9f0a",
        "dailyPick": 2,
        "foodPick": 2,
        "goals": "Mine.",
        "limits": "Only 30 minutes a day.",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    again = {**file, "settings": {**settings, "limits": "Something else."}}
    assert post_import(client, again).json()["settings"] is False
    assert client.get("/api/state").json()["settings"]["limits"] == "Only 30 minutes a day."
    # The export carries it, and a fresh account takes it from that file.
    exported = client.get("/api/export").json()
    assert exported["settings"]["limits"] == "Only 30 minutes a day."
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, exported).json()["settings"] is True
        assert bob.get("/api/state").json()["settings"]["limits"] == "Only 30 minutes a day."


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        ("{oops", "json"),
        ("null", "json"),
        ('{"format": "fitness-planner-export", "version": 1, "x": NaN}', "json"),
        ({"plans": {}}, "format"),
        ({"format": "fitness-planner-export", "version": 8}, "version"),
        ({"format": "fitness-planner-export", "version": 0}, "version"),
    ],
)
def test_import_rejects_bad_files_and_changes_nothing(
    client: TestClient, config: Config, payload: Any, code: str
) -> None:
    sign_up(client, config)
    r = post_import(client, payload)
    assert (r.status_code, r.json()) == (400, {"error": code})
    assert client.get("/api/state").json() == EMPTY_STATE


def test_import_keeps_existing_marks_and_fills_empty_days(
    client: TestClient, config: Config
) -> None:
    """Per day, a stored mark beats the file's and an empty day takes it, in one upsert."""
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    client.put(f"{url}/0", json={"mark": "partial"})
    client.put(f"{url}/1", json={"mark": "missed"})
    client.put(f"{url}/2", json={"mark": "great"})
    _ = None
    incoming = ["great", "partial", "missed", "partial", "missed", "great", _]
    r = post_import(
        client,
        {
            "format": "fitness-planner-export",
            "version": 2,
            "exercise": {"log": {WEEK: {"pu": incoming, "sq": ["missed", _, _, _, _, _, _]}}},
        },
    )
    assert r.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 4,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }
    log = client.get("/api/state").json()["exercise"]["log"]
    assert log == {
        WEEK: {
            "pu": ["partial", "missed", "great", "partial", "missed", "great", _],
            "sq": ["missed", _, _, _, _, _, _],
        }
    }
    # partial and missed stay disjoint subsets of days.
    assert ticks_row(config, "pu") == (0b0111111, 0b0001001, 0b0010010)
    # The same file again adds nothing.
    assert post_import(
        client, {"format": "fitness-planner-export", "version": 2, "exercise": {"log": log}}
    ).json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }


def counted_file(log: Any, counts: Any) -> dict[str, Any]:
    """A version 7 file with the exercise tracker's log and counted sets (K198)."""
    return {
        "format": "tracker-export",
        "version": 7,
        "trackers": [],
        "sections": {"exercise": {"plans": {}, "log": log, "counts": counts}},
    }


def test_counted_sets_export_and_import_into_an_empty_account(
    client: TestClient, config: Config
) -> None:
    """K198: the export carries `counts` beside the log, only for a section with any, at the
    same version; an empty account takes them back whole."""
    sign_up(client, config)
    plan_sets(client)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    client.put(f"{url}/0", json={"mark": "partial-solid", "sets": 1})
    client.put(f"{url}/2", json={"mark": "great-solid", "sets": 3})
    client.put(f"{url}/4", json={"mark": "great"})
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["exercise"]["counts"] == {WEEK: {"pu": [1, 0, 3, 0, 0, 0, 0]}}
    assert "counts" not in exported["sections"]["diet"]
    sign_up(client, config, "bob@example.com")
    assert post_import(client, exported).json()["ticks"] == 3
    section = client.get("/api/state").json()["sections"]["exercise"]
    assert section["counts"] == {WEEK: {"pu": [1, 0, 3, 0, 0, 0, 0]}}
    assert section["log"][WEEK]["pu"][:3] == ["partial-solid", None, "great-solid"]
    assert client.get("/api/export").json()["sections"]["exercise"] == {
        **exported["sections"]["exercise"]
    }


def test_import_keeps_a_marked_days_count_and_fills_empty_days(
    client: TestClient, config: Config
) -> None:
    """A day the account has marked keeps its mark and its count (or none); an empty day takes
    the file's mark and count. A count on a day the file doesn't mark, or one that is no count,
    drops."""
    sign_up(client, config)
    plan_sets(client, pu=3, sq=3)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    client.put(f"{url}/0", json={"mark": "great"})
    client.put(f"{url}/1", json={"mark": "partial-solid", "sets": 2})
    _ = None
    log = {
        WEEK: {
            "pu": ["partial-solid", "great-solid", "great-solid", _, "partial-solid", _, _],
            "sq": ["great-solid", _, _, _, _, _, _],
        }
    }
    counts = {
        WEEK: {"pu": [1, 3, 3, 5, "2", 0, 0], "sq": [21, 0, 0, 0, 0, 0, 0], "row": [1] * 7},
        "not-a-week": {"pu": [1] * 7},
    }
    r = post_import(client, counted_file(log, counts))
    assert r.json()["ticks"] == 3
    section = client.get("/api/state").json()["sections"]["exercise"]
    assert section["log"][WEEK]["pu"] == [
        "great", "partial-solid", "great-solid", _, "partial-solid", _, _
    ]  # fmt: skip
    assert section["counts"] == {WEEK: {"pu": [0, 2, 3, 0, 0, 0, 0]}}
    # The same file again changes nothing.
    assert post_import(client, counted_file(log, counts)).json()["ticks"] == 0
    assert client.get("/api/state").json()["sections"]["exercise"] == section


def test_import_keeps_a_marked_days_drawing(client: TestClient, config: Config) -> None:
    """The file's drawing goes with the file's mark, so it never lands on a day marked here."""
    sign_up(client, config)
    url = f"/api/ticks/exercise/{WEEK}/pu"
    _ = None
    for day, mark in enumerate(("great", "great-hatch", "great-solid")):
        client.put(f"{url}/{day}", json={"mark": mark})
    log = {WEEK: {"pu": ["great-hatch", "great-solid", "great-hatch", "great-hatch", _, _, _]}}
    post_import(client, counted_file(log, {}))
    assert client.get("/api/state").json()["exercise"]["log"][WEEK]["pu"] == [
        "great", "great-hatch", "great-solid", "great-hatch", _, _, _
    ]  # fmt: skip


def test_import_keeps_a_count_only_on_an_item_that_counts_sets(
    client: TestClient, config: Config
) -> None:
    """JOH-15: an imported count stays only on an item that counts sets in the plan its week
    shows once merged: the account's plan for a week it has, else the file's. A 1-set item
    counts (K207). The marks all come in."""
    sign_up(client, config)
    # The account's plan for WEEK has Push-ups at no sets, so the file's 3 sets don't count there.
    plan_sets(client, pu=0)
    _ = None
    later = "2026-10-26"
    done = ["great-solid", _, _, _, _, _, _]
    file = {
        "format": "tracker-export",
        "version": 7,
        "trackers": [],
        "sections": {
            "exercise": {
                "plans": {
                    WEEK: [PUSHUPS | {"sets": 3}],
                    later: [PUSHUPS | {"sets": 3}, PUSHUPS | {"id": "sq", "sets": 1}],
                },
                "log": {WEEK: {"pu": done}, later: {"pu": done, "sq": done, "be": done}},
                "counts": {
                    WEEK: {"pu": [3, 0, 0, 0, 0, 0, 0]},
                    later: {
                        "pu": [3, 0, 0, 0, 0, 0, 0],
                        "sq": [2, 0, 0, 0, 0, 0, 0],
                        "be": [2, 0, 0, 0, 0, 0, 0],
                    },
                },
            },
            "diet": {
                "plans": {},
                "log": {WEEK: {"veg": ["great", _, _, _, _, _, _]}},
                "counts": {WEEK: {"veg": [2, 0, 0, 0, 0, 0, 0]}},
            },
        },
    }
    assert post_import(client, file).json()["ticks"] == 5
    sections = client.get("/api/state").json()["sections"]
    assert sections["exercise"]["counts"] == {
        later: {"pu": [3, 0, 0, 0, 0, 0, 0], "sq": [2, 0, 0, 0, 0, 0, 0]}
    }
    assert sections["exercise"]["log"][WEEK]["pu"] == done
    assert sections["exercise"]["log"][later]["sq"] == done
    assert "counts" not in sections["diet"]


def test_import_never_drops_a_count_the_account_holds(client: TestClient, config: Config) -> None:
    """An import filters only the file's counts (K200): a count the account stored before its
    plan cut the item's sets stays, even when the file's log touches the same row."""
    sign_up(client, config)
    plan_sets(client)
    _ = None
    client.put(f"/api/ticks/exercise/{WEEK}/pu/0", json={"mark": "great-solid", "sets": 3})
    plan_sets(client, rev=1, pu=0)
    file = counted_file(
        {WEEK: {"pu": [_, "great-solid", _, _, _, _, _]}},
        {WEEK: {"pu": [0, 2, 0, 0, 0, 0, 0]}},
    )
    assert post_import(client, file).json()["ticks"] == 1
    section = client.get("/api/state").json()["sections"]["exercise"]
    assert section["log"][WEEK]["pu"][:2] == ["great-solid", "great-solid"]
    # The account's count stays; the file's, on an item now at 1 set, drops.
    assert section["counts"] == {WEEK: {"pu": [3, 0, 0, 0, 0, 0, 0]}}


# --- rest days (K218) ---------------------------------------------------------------------------


def rest_rows(config: Config) -> list[tuple[Any, ...]]:
    """Every stored rest row, as (user, tracker, week, days)."""
    conn = connect(config.db_path)
    try:
        return [tuple(r) for r in conn.execute("SELECT * FROM rest_days ORDER BY 1, 2, 3")]
    finally:
        conn.close()


def rest(client: TestClient, section: str, week: str, day: int, on: Any = True) -> Any:
    return client.put(f"/api/rest/{section}/{week}/{day}", json={"rest": on})


def test_rest_sets_and_clears_single_days_and_the_state_shows_them(
    client: TestClient, config: Config
) -> None:
    """A rest PUT sets or clears one day's bit (Monday is bit 0) and answers `{}`. Each section of
    the state carries its rest days by Monday; a week with none is absent, and its row is gone."""
    sign_up(client, config)
    r = rest(client, "exercise", WEEK, 2)
    assert (r.status_code, r.json()) == (200, {})
    state = client.get("/api/state").json()
    assert state["sections"]["exercise"]["rest"] == {WEEK: 0b100}
    assert state["sections"]["diet"]["rest"] == {}
    # The keys of version 5 carry them too, as they carry the log.
    assert state["exercise"]["rest"] == {WEEK: 0b100}
    # Another device setting another day does not undo the first; setting it again is a no-op.
    assert rest(client, "exercise", WEEK, 0).json() == {}
    assert rest(client, "exercise", WEEK, 0).json() == {}
    assert rest(client, "exercise", "2026-10-26", 6).json() == {}
    assert client.get("/api/state").json()["sections"]["exercise"]["rest"] == {
        WEEK: 0b101,
        "2026-10-26": 0b1000000,
    }
    assert rest(client, "exercise", WEEK, 2, False).json() == {}
    assert rest(client, "exercise", WEEK, 2, False).json() == {}
    assert rest_rows(config) == [(1, "exercise", WEEK, 1), (1, "exercise", "2026-10-26", 64)]
    # Clearing a week's last rest day deletes its row; clearing a week with none stores nothing.
    assert rest(client, "exercise", WEEK, 0, False).json() == {}
    assert rest(client, "diet", WEEK, 3, False).json() == {}
    assert rest_rows(config) == [(1, "exercise", "2026-10-26", 64)]
    assert client.get("/api/state").json()["sections"]["exercise"]["rest"] == {"2026-10-26": 64}


def test_rest_leaves_the_marks_and_the_plan_alone(client: TestClient, config: Config) -> None:
    """A rest day keeps its marks (K218), and a rest write never gives the week its own plan
    (K220): the week goes on showing the earlier plan, at the same revision."""
    sign_up(client, config)
    client.put("/api/plans/exercise/2026-10-12", json={"items": [PUSHUPS], "rev": 0})
    client.put(f"/api/ticks/exercise/{WEEK}/pu/3", json={"mark": "great"})
    before = client.get("/api/state").json()["sections"]["exercise"]
    assert rest(client, "exercise", WEEK, 3).json() == {}
    after = client.get("/api/state").json()["sections"]["exercise"]
    assert after == {**before, "rest": {WEEK: 0b1000}}
    assert list(after["plans"]) == ["2026-10-12"]
    # A mark still goes in on a rest day.
    assert client.put(f"/api/ticks/exercise/{WEEK}/pu/3", json={"mark": None}).status_code == 200
    r = client.put(f"/api/ticks/exercise/{WEEK}/pu/3", json={"mark": "partial"})
    assert r.json()["days"][3] == "partial"
    assert client.get("/api/state").json()["sections"]["exercise"]["rest"] == {WEEK: 0b1000}


@pytest.mark.parametrize(
    ("path", "body"),
    [
        # The week must be a Monday written YYYY-MM-DD (K222), unlike a tick's.
        ("/api/rest/exercise/2026-10-21/0", {"rest": True}),
        ("/api/rest/exercise/2026-13-45/0", {"rest": True}),
        ("/api/rest/exercise/2026-1-19/0", {"rest": True}),
        ("/api/rest/exercise/2026-10-19/7", {"rest": True}),
        ("/api/rest/exercise/2026-10-19/-1", {"rest": True}),
        ("/api/rest/exercise/2026-10-19/x", {"rest": True}),
        ("/api/rest/exercise/2026-10-19/0", {}),
        ("/api/rest/exercise/2026-10-19/0", {"rest": None}),
        ("/api/rest/exercise/2026-10-19/0", {"rest": 1}),
        ("/api/rest/exercise/2026-10-19/0", {"rest": "true"}),
    ],
)
def test_bad_rest_writes_are_400(
    client: TestClient, config: Config, path: str, body: dict[str, Any]
) -> None:
    sign_up(client, config)
    r = client.put(path, json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    assert rest_rows(config) == []


def test_rest_on_a_tracker_the_user_lacks_is_400(client: TestClient, config: Config) -> None:
    """A tracker the user has no id for, made up or another user's, answers 400 `invalid`, as a
    tick, plan or details write does. A 404 on the rest route then means only an API without the
    route, which the app keeps queued. Nothing is stored."""
    sign_up(client, config)
    mine = client.post("/api/trackers", json={"name": "Upper", "kind": "strength"}).json()["id"]
    r = rest(client, "nope", WEEK, 0)
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = rest(bob, mine, WEEK, 0)
        assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    assert rest_rows(config) == []


def test_rest_on_a_programme_tracker_follows_the_marks_lock(
    client: TestClient, config: Config
) -> None:
    """K220: today and yesterday are open, and so is any later day (a rest day planned ahead); an
    earlier day is locked, set or cleared, with 409 `locked-day` and its date. A rest day writes
    no mark event."""
    tracker = start_a_programme(client, config)  # today is Friday 2026-10-23
    for day in (0, 2):
        r = rest(client, tracker, WEEK, day)
        on = f"2026-10-{19 + day}"
        assert (r.status_code, r.json()) == (409, {"error": "locked-day", "date": on})
        r = rest(client, tracker, WEEK, day, False)
        assert (r.status_code, r.json()) == (409, {"error": "locked-day", "date": on})
    for week, day in ((WEEK, 3), (WEEK, 4), (WEEK, 6), ("2026-11-30", 1)):
        assert rest(client, tracker, week, day).status_code == 200, (week, day)
    assert client.get("/api/state").json()["sections"][tracker]["rest"] == {
        WEEK: 0b1011000,
        "2026-11-30": 0b10,
    }
    conn = connect(config.db_path)
    try:
        assert conn.execute("SELECT count(*) FROM mark_events").fetchone()[0] == 0
        uid = conn.execute("SELECT id FROM users").fetchone()[0]
        # A caller that doesn't say what today is can't get past the lock; an ordinary tracker
        # needs no today.
        with pytest.raises(store.LockedDay):
            week_store.set_rest(conn, uid, tracker, WEEK, 6, False, quota=QUOTA)
        assert week_store.set_rest(conn, uid, "exercise", WEEK, 0, True, quota=QUOTA) == 1
    finally:
        conn.close()


def test_rest_past_the_quota_is_refused(client: TestClient, config: Config) -> None:
    """K222: a rest row counts REST_BYTES towards the quota. A full account can't add a week's row,
    but still changes and clears the rows it has."""
    sign_up(client, config)
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [PUSHUPS], "rev": 0})
    room = usage(config) + store.REST_BYTES  # room for exactly one rest row
    with other_client(replace(config, user_quota_bytes=room)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        assert rest(c, "exercise", WEEK, 0).status_code == 200
        assert usage(config) == room
        r = rest(c, "exercise", "2026-10-26", 0)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        r = rest(c, "diet", WEEK, 0)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert rest(c, "exercise", WEEK, 5).status_code == 200
        assert rest(c, "exercise", WEEK, 0, False).status_code == 200
        assert rest(c, "exercise", WEEK, 5, False).status_code == 200
        assert usage(config) == room - store.REST_BYTES
    assert rest_rows(config) == []


def test_rest_days_export_and_import_into_a_fresh_account(
    client: TestClient, config: Config
) -> None:
    """K218: the export carries `rest` beside the log, only for a section with any, at the same
    version; a fresh account takes them back whole, and a second import adds nothing. An
    account's own rest days stay, and the file's are added to them."""
    sign_up(client, config)
    upper = client.post("/api/trackers", json={"name": "Upper", "kind": "strength"}).json()["id"]
    rest(client, "exercise", WEEK, 2)
    rest(client, "exercise", WEEK, 6)
    rest(client, upper, "2026-10-26", 0)
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["exercise"]["rest"] == {WEEK: 0b1000100}
    assert exported["sections"][upper]["rest"] == {"2026-10-26": 1}
    assert "rest" not in exported["sections"]["diet"]
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        result = post_import(bob, exported).json()
        assert (result["trackers"], result["rest"]) == (1, 3)
        sections = bob.get("/api/state").json()["sections"]
        assert sections["exercise"]["rest"] == {WEEK: 0b1000100}
        assert sections[upper]["rest"] == {"2026-10-26": 1}
        assert bob.get("/api/export").json()["sections"] == exported["sections"]
        assert post_import(bob, exported).json()["rest"] == 0
    # Into an account with rest days of its own: kept, and the file's added.
    rest(client, "exercise", WEEK, 2, False)
    rest(client, "exercise", WEEK, 0)
    assert post_import(client, exported).json()["rest"] == 1
    assert client.get("/api/state").json()["sections"]["exercise"]["rest"] == {WEEK: 0b1000101}
    # A file without rest days says nothing about them.
    assert "rest" not in post_import(client, {"format": "tracker-export", "version": 7}).json()


def test_an_import_of_rest_days_over_the_quota_adds_nothing(
    client: TestClient, config: Config
) -> None:
    """The import's quota check counts the rest rows it would add, and refuses them all."""
    sign_up(client, config)
    mondays = [(date(2026, 1, 5) + timedelta(weeks=n)).isoformat() for n in range(10)]
    file = {
        "format": "tracker-export",
        "version": 7,
        "trackers": [],
        "sections": {"exercise": {"plans": {}, "log": {}, "rest": dict.fromkeys(mondays, 1)}},
    }
    with other_client(replace(config, user_quota_bytes=store.REST_BYTES)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        r = post_import(c, file)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert rest_rows(config) == []
    assert usage(config) == 0


def test_a_version_1_import_exports_as_version_7(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    old = {
        "format": "fitness-planner-export",
        "version": 1,
        "exercise": {"log": {WEEK: {"pu": [True, False, True, False, False, False, False]}}},
        "diet": {"log": {WEEK: {"veg": [False] * 7}}},
    }
    assert post_import(client, old).json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 2,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["exercise"]["log"] == {
        WEEK: {"pu": ["great", None, "great", None, None, None, None]}
    }
    # An all-empty row is kept, so the export matches the file.
    assert exported["sections"]["diet"]["log"] == {WEEK: {"veg": [None] * 7}}


def test_import_accepts_a_byte_order_mark(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    body = "\ufeff" + json.dumps({"format": "fitness-planner-export", "version": 1})
    r = client.post(
        "/api/import", content=body.encode(), headers={"Content-Type": "application/json"}
    )
    assert r.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }


def test_ticks_on_different_days_from_many_connections_all_land(
    config: Config, client: TestClient
) -> None:
    """Seven writers, one per day, at once: a read-modify-write tick would lose some of them."""
    import threading

    sign_up(client, config)
    uid = 1
    conns = [connect(config.db_path) for _ in range(7)]
    barrier = threading.Barrier(7)

    marks: list[Mark] = ["great", "partial", "missed", "great", "partial", "missed", "great"]

    def tick(day: int) -> None:
        barrier.wait()
        for _ in range(20):
            week_store.set_tick(
                conns[day], uid, "exercise", WEEK, "pu", day, marks[day], quota=QUOTA
            )

    threads = [threading.Thread(target=tick, args=(d,)) for d in range(7)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    for c in conns:
        c.close()
    assert client.get("/api/state").json()["exercise"]["log"] == {WEEK: {"pu": marks}}


def test_import_rejects_invalid_utf8(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    r = client.post(
        "/api/import", content=b"\xff\xfe", headers={"Content-Type": "application/json"}
    )
    assert (r.status_code, r.json()) == (400, {"error": "json"})


def test_create_app_from_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Any) -> None:
    from tracker_api.app import create_app_from_env

    monkeypatch.setenv("PUBLIC_ORIGIN", ORIGIN)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    app = create_app_from_env()
    with TestClient(app, base_url=ORIGIN) as c:
        assert c.get("/api/healthz").json() == {"ok": True}
    assert (tmp_path / "fitness.db").exists()
    assert (tmp_path / "backup").is_dir()  # the backup thread ran once at startup


def test_a_request_for_another_user_is_refused(client: TestClient, config: Config) -> None:
    """A tab still showing alice must not read or write bob's data with bob's cookie."""
    sign_up(client, config, "bob@example.com")
    alice = {"X-Expected-User": "alice@example.com"}
    assert client.get("/api/state", headers=alice).json() == {"error": "auth"}
    r = client.put(f"/api/ticks/exercise/{WEEK}/pu/0", json={"mark": "great"}, headers=alice)
    assert (r.status_code, r.json()) == (401, {"error": "auth"})
    assert client.get("/api/state").json()["exercise"]["log"] == {}
    # The right user, in any case, is fine; so is no header at all.
    assert (
        client.get("/api/state", headers={"X-Expected-User": "BOB@example.com"}).status_code == 200
    )
    assert client.get("/api/auth/me").json() == {"username": "bob@example.com"}


# --- Ask's history in export and import -----------------------------------------------------------

CONVERSATION: dict[str, Any] = {
    "id": "Kq3xL0aZ-9_bQ2mR",
    "title": "How was my week?",
    "createdAt": 1_792_742_400,
    "updatedAt": 1_792_742_460,
    "turns": [
        {
            "question": "How was my week?",
            "answer": "Four of five goals, and push-ups on three days.",
            "stop": "end_turn",
            "askedAt": 1_792_742_400,
        },
        {"question": "And my food?", "answer": "", "stop": "refused", "askedAt": 1_792_742_460},
    ],
}


def add_conversation(config: Config, uid: int, conversation: dict[str, Any]) -> None:
    """A conversation saved as Ask saves one: the row, then each turn as its answer ends."""
    conn = connect(config.db_path)
    try:
        cid = conversation["id"]
        ask_history.create_conversation(
            conn, uid, cid, conversation["title"], conversation["createdAt"]
        )
        for turn in conversation["turns"]:
            saved = ask_history.save_turn(
                conn, uid, cid, turn, conversation["updatedAt"], quota=QUOTA
            )
            assert saved == "saved"
    finally:
        conn.close()


def export_file(conversations: list[Any]) -> dict[str, Any]:
    return {"format": "tracker-export", "version": 6, "conversations": conversations}


def test_export_then_import_round_trips_conversations(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    add_conversation(config, 1, CONVERSATION)
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["conversations"] == [CONVERSATION]
    nothing = {"trackers": 0, "weeks": 0, "ticks": 0, "details": 0, "settings": False}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        # Ids belong to an account: the same id in Bob's is a conversation of his own.
        assert post_import(bob, exported).json() == {**nothing, "conversations": 1}
        assert bob.get("/api/export").json()["conversations"] == [CONVERSATION]
        assert bob.get(f"/api/ask/conversations/{CONVERSATION['id']}").json() == CONVERSATION
        assert post_import(bob, exported).json() == {**nothing, "conversations": 0}
    # Alice's own file adds nothing to her account.
    assert post_import(client, exported).json() == {**nothing, "conversations": 0}
    assert client.get("/api/export").json()["conversations"] == [CONVERSATION]


def test_import_never_changes_a_conversation_the_account_has(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    add_conversation(config, 1, CONVERSATION)
    changed = {
        **CONVERSATION,
        "title": "Changed",
        "turns": [{"question": "Other", "answer": "Other.", "stop": "end_turn", "askedAt": 1}],
    }
    new = {**CONVERSATION, "id": "a-new-one", "updatedAt": 1_792_742_999}
    invalid = {**CONVERSATION, "id": "has a space"}
    r = post_import(client, export_file([changed, invalid, new]))
    assert r.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": False,
        "conversations": 1,
    }
    # Newest first, as the list shows them.
    assert client.get("/api/export").json()["conversations"] == [new, CONVERSATION]


def test_an_import_of_conversations_over_the_quota_adds_nothing(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    with other_client(replace(config, user_quota_bytes=100)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        r = post_import(c, export_file([CONVERSATION]))
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert usage(config) == 0
    assert client.get("/api/export").json()["conversations"] == []
