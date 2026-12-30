"""A session, a connection and a token are made only for the password and session the account has
at that moment (docs/api.md §4)."""

import sqlite3
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from tracker_api import api_tokens, auth, links, logins, oauth, passwords
from tracker_api.app import create_app
from tracker_api.config import Config

from .conftest import ORIGIN
from .test_oauth import CLAUDE_AI, CLAUDE_AI_REDIRECT, RESOURCE, StubFetch, pkce

EMAIL = "alice@example.com"
PASSWORD = "correct horse battery"
NEW_PASSWORD = "a brand new password"


@pytest.fixture
def uid(conn: sqlite3.Connection, config: Config) -> int:
    return auth.signup(conn, config, EMAIL, PASSWORD)


def set_new_password(conn: sqlite3.Connection, config: Config) -> None:
    links.redeem(conn, config, links.mint_link(conn, config, "reset", EMAIL), NEW_PASSWORD)


def count(conn: sqlite3.Connection, table: str) -> int:
    return int(conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0])  # noqa: S608


@pytest.fixture
def once_verified(monkeypatch: pytest.MonkeyPatch) -> Callable[[Callable[[], None]], None]:
    """Run something once, right after the next password check, before anything is made from it."""

    def arm(change: Callable[[], None]) -> None:
        real = passwords.verify_password
        pending = [change]

        def verify(password_hash: str, password: str) -> bool:
            ok = real(password_hash, password)
            if pending:
                pending.pop()()
            return ok

        monkeypatch.setattr(logins, "verify_password", verify)

    return arm


def test_sign_in_makes_a_session_only_for_the_current_password(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    once_verified: Callable[[Callable[[], None]], None],
) -> None:
    once_verified(lambda: set_new_password(conn, config))
    r = client.post("/api/auth/login", json={"username": EMAIL, "password": PASSWORD})
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})
    assert "set-cookie" not in r.headers
    assert count(conn, "sessions") == 0
    r = client.post("/api/auth/login", json={"username": EMAIL, "password": NEW_PASSWORD})
    assert r.status_code == 200, r.text


def test_sign_in_makes_no_session_for_an_account_disabled_meanwhile(
    client: TestClient,
    conn: sqlite3.Connection,
    uid: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    real = logins.login

    def login(*args: object) -> object:
        found = real(*args)  # type: ignore[arg-type]
        auth.set_disabled(conn, EMAIL, True)
        return found

    monkeypatch.setattr(logins, "login", login)
    r = client.post("/api/auth/login", json={"username": EMAIL, "password": PASSWORD})
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})
    assert count(conn, "sessions") == 0


def test_a_client_refused_that_way_is_not_remembered_as_signed_in(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    once_verified: Callable[[Callable[[], None]], None],
) -> None:
    once_verified(lambda: set_new_password(conn, config))
    client.post("/api/auth/login", json={"username": EMAIL, "password": PASSWORD})
    assert not [key for key in logins._KNOWN if key[:2] == (str(config.db_path), uid)]


def test_approval_makes_a_connection_only_for_the_current_password(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    once_verified: Callable[[Callable[[], None]], None],
) -> None:
    app = create_app(config, run_backups=False, fetch=StubFetch())
    with TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN}) as browser:
        client = oauth.ClientResolver(["claude.ai"], config.clock, StubFetch()).resolve(CLAUDE_AI)
        rid = oauth.create_request(
            conn,
            config,
            client,
            redirect_uri=CLAUDE_AI_REDIRECT,
            code_challenge=pkce()[1],
            resource=RESOURCE,
            scope=None,
            state=None,
        )
        once_verified(lambda: set_new_password(conn, config))
        body = {"email": EMAIL, "password": PASSWORD, "write": True}
        r = browser.post(f"/api/oauth/requests/{rid}/approve", json=body)
        assert (r.status_code, r.json()) == (401, {"error": "invalid"})
        assert count(conn, "oauth_grants") == 0
        # The refusal leaves the request for another try, with the password as it is now.
        body["password"] = NEW_PASSWORD
        r = browser.post(f"/api/oauth/requests/{rid}/approve", json=body)
        assert r.status_code == 200, r.text


def test_a_link_makes_a_session_only_for_the_password_it_set(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    first = links.mint_link(conn, config, "reset", EMAIL, mailed=True)
    real = links.redeem

    def redeem(*args: object) -> object:
        monkeypatch.setattr(links, "redeem", real)
        found = real(*args)  # type: ignore[arg-type]
        set_new_password(conn, config)
        return found

    monkeypatch.setattr(links, "redeem", redeem)
    body = {"token": first, "password": "set by the first link"}
    r = client.post("/api/invites/redeem", json=body)
    assert (r.status_code, r.json()) == (401, {"error": "invalid"})
    assert count(conn, "sessions") == 0


def test_a_token_is_made_only_while_its_session_lives(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    r = client.post("/api/auth/login", json={"username": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    real = api_tokens.create_token

    def create_token(*args: object, **kwargs: object) -> object:
        set_new_password(conn, config)
        return real(*args, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr(api_tokens, "create_token", create_token)
    r = client.post("/api/tokens", json={"name": "script", "scope": "write"})
    assert (r.status_code, r.json()) == (401, {"error": "auth"})
    assert count(conn, "api_tokens") == 0
