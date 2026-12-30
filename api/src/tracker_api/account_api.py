"""The routes for signing in and up, guests, links, email and personal tokens (docs/api.md §4)."""

import sqlite3
from contextlib import suppress
from typing import Annotated, Any

from fastapi import BackgroundTasks, Depends, FastAPI, Request, Response

from . import (
    api_tokens,
    auth,
    guests,
    identity,
    links,
    logins,
    outbox,
    seed,
    sessions,
)
from .db import transaction
from .http_errors import ApiError
from .mail import Mailer, Message, send_quietly
from .routing import Routing, need_member


def register(app: FastAPI, routing: Routing, mailer: Mailer | None, asks: bool) -> None:
    """Add the account routes to the API."""
    config = routing.config
    set_session_cookie = routing.set_session_cookie
    Conn = Annotated[sqlite3.Connection, Depends(routing.conn)]
    User = Annotated[identity.SessionUser, Depends(routing.user)]
    OpenBody = Annotated[dict[str, Any], Depends(routing.open_body)]
    Body = Annotated[dict[str, Any], Depends(routing.body, scope="function")]

    def strings(body: dict[str, Any], *names: str) -> list[str]:
        values = [body.get(n) for n in names]
        if not all(isinstance(v, str) for v in values):
            raise ApiError(400, "invalid")
        return values  # type: ignore[return-value]

    def account(conn: sqlite3.Connection, uid: int) -> dict[str, Any]:
        """Who is signed in: the username; `admin: true` for an admin only (shared library §3);
        with mail on, whether its email is confirmed (no flag for an old username that is no
        email);
        and for a guest, `guest: {until}`, when it ends (§4)."""
        row = conn.execute(
            "SELECT username, admin, guest_until FROM users WHERE id = ?", (uid,)
        ).fetchone()
        state = links.confirmed(conn, uid) if mailer is not None else None
        return (
            {"username": row["username"]}
            | ({"admin": True} if row["admin"] else {})
            | ({} if state is None else {"confirmed": state})
            | ({} if row["guest_until"] is None else {"guest": {"until": row["guest_until"]}})
        )

    def deliver(background: BackgroundTasks, message: Message) -> None:
        # After the response: Resend's latency never shows, so timing can't tell who has an account.
        assert mailer is not None
        background.add_task(send_quietly, mailer, message)

    def first_confirmation(conn: sqlite3.Connection, uid: int, background: BackgroundTasks) -> None:
        """Send a confirm link to an unconfirmed account that has never been sent one: a new
        sign-up, a redeemed invite, or an account from before mail was on. Over a limit, none;
        the banner's "Send it again" can ask later."""
        if mailer is None or links.confirmed(conn, uid) is not False:
            return
        if conn.execute("SELECT 1 FROM confirmations WHERE user_id = ?", (uid,)).fetchone():
            return
        with suppress(identity.AuthError):
            deliver(background, outbox.confirmation(conn, config, uid))

    def need_mail() -> Mailer:
        if mailer is None:
            raise ApiError(503, "mail-off")
        return mailer

    @app.get("/api/healthz")
    def healthz(conn: Conn) -> dict[str, bool]:
        conn.execute("SELECT 1").fetchone()
        return {"ok": True}

    @app.post("/api/auth/login")
    def login(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        username, password = strings(body, "username", "password")
        who = logins.login(conn, config, username, password)
        session = sessions.start_session(conn, config, who)
        set_session_cookie(response, session)
        first_confirmation(conn, who.user_id, background)
        return account(conn, who.user_id)

    @app.post("/api/auth/signup")
    def signup(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        email, password = strings(body, "email", "password")
        uid = auth.signup(conn, config, email, password)
        set_session_cookie(response, sessions.create_session(conn, config, uid))
        first_confirmation(conn, uid, background)
        return account(conn, uid)

    @app.post("/api/auth/guest", status_code=201)
    def guest(_: OpenBody, response: Response, conn: Conn) -> dict[str, Any]:
        """A guest account filled with the demo data, and its session (§4). The account, its seed
        and its session commit together, so a failure part way leaves no guest behind."""
        with transaction(conn):
            uid = guests.create_guest(conn, config)
            seed.seed_guest(conn, config, uid)
            token = sessions.create_session(conn, config, uid)
        body = account(conn, uid)
        set_session_cookie(response, token, body["guest"]["until"])
        return body

    @app.post("/api/auth/keep")
    def keep(
        body: Body,
        user: User,
        request: Request,
        response: Response,
        background: BackgroundTasks,
        conn: Conn,
    ) -> dict[str, Any]:
        """A guest becomes a member under `{email, password}`, keeping its id, its data and this
        session, now for `session_days` (§4). With mail on, the address gets its confirm link,
        as after sign-up."""
        if user.guest_until is None:
            raise ApiError(403, "not-guest")
        email, password = strings(body, "email", "password")
        guests.keep_guest(conn, config, user.id, email, password)
        set_session_cookie(response, request.cookies.get(config.cookie_name) or "")
        first_confirmation(conn, user.id, background)
        return account(conn, user.id)

    @app.post("/api/auth/logout", status_code=204)
    def logout(_: OpenBody, request: Request, response: Response, conn: Conn) -> None:
        """Ends this session. A guest's sign-out deletes the guest, since nobody could reach it
        again (§4)."""
        token = request.cookies.get(config.cookie_name)
        user = sessions.session_user(conn, config, token) if token else None
        deleted = False
        if user is not None and user.guest_until is not None:
            try:
                auth.delete_account(conn, config, user.id)
                deleted = True
            except identity.AuthError:
                pass  # kept by another tab meanwhile: a member now, so only this session ends
        if token and not deleted:
            sessions.end_session(conn, token)
        response.delete_cookie(
            config.cookie_name, path="/", secure=config.cookie_secure, httponly=True, samesite="lax"
        )

    @app.get("/api/auth/me")
    def me(user: User, conn: Conn) -> dict[str, Any]:
        return account(conn, user.id)

    def token_json(info: api_tokens.TokenInfo) -> dict[str, Any]:
        """A token as the Connections list shows it: never its hash or the token itself."""
        return {
            "name": info.name,
            "prefix": info.prefix,
            "scope": info.scope,
            "createdAt": info.created_at,
            "lastUsedAt": info.last_used_at,
        }

    @app.get("/api/tokens")
    def tokens(user: User, conn: Conn) -> dict[str, Any]:
        need_member(user)
        return {"tokens": [token_json(t) for t in api_tokens.list_tokens(conn, user.username)]}

    @app.post("/api/tokens", status_code=201)
    def create_token(body: Body, user: User, request: Request, conn: Conn) -> dict[str, Any]:
        need_member(user)
        name, given = strings(body, "name", "scope")
        scope: api_tokens.TokenScope
        if given == "read":
            scope = "read"
        elif given == "write":
            scope = "write"
        else:
            raise ApiError(400, "invalid")
        token = api_tokens.create_token(
            conn,
            config,
            user.username,
            name,
            scope,
            limit=api_tokens.MAX_TOKENS,
            session=request.cookies.get(config.cookie_name),
        )
        # The one response that carries the token; only its hash is stored.
        return {"token": token, "info": token_json(api_tokens.token_info(conn, token))}

    @app.delete("/api/tokens/{prefix}", status_code=204)
    def delete_token(prefix: str, user: User, conn: Conn) -> None:
        need_member(user)
        api_tokens.revoke_token(conn, user.username, prefix)

    @app.get("/api/auth/options")
    def options(request: Request, conn: Conn) -> dict[str, bool]:
        """`ask` is true only when Ask is on and the request's session may use it (§3.2), so
        the app shows Ask to those accounts alone; signed out, it is false. `demo` is whether
        this API makes guest accounts (§4): false at `MAX_GUESTS` 0."""
        token = request.cookies.get(config.cookie_name)
        may_ask = token is not None and sessions.session_may_ask(conn, config, token)
        return {
            "mail": mailer is not None,
            "ask": asks and may_ask,
            "demo": config.max_guests > 0,
        }

    @app.post("/api/auth/forgot", status_code=202)
    def forgot(body: OpenBody, background: BackgroundTasks, conn: Conn) -> dict[str, str]:
        need_mail()
        (email,) = strings(body, "email")
        message = outbox.reset(conn, config, email)
        if message is not None:
            deliver(background, message)
        return {}

    @app.post("/api/auth/confirm")
    def confirm(body: OpenBody, request: Request, conn: Conn) -> dict[str, Any]:
        """Anyone may use a link, signed in or out, but not from a live guest's session (§4)."""
        session = request.cookies.get(config.cookie_name)
        if session and guests.session_guest(conn, config, session):
            raise ApiError(403, "guest")
        (token,) = strings(body, "token")
        uid = links.confirm(conn, config, token)
        return account(conn, uid)

    @app.post("/api/auth/confirm/resend", status_code=202)
    def resend(_: Body, user: User, background: BackgroundTasks, conn: Conn) -> dict[str, str]:
        need_member(user)
        need_mail()
        deliver(background, outbox.confirmation(conn, config, user.id))
        return {}

    @app.post("/api/invites/lookup")
    def lookup(body: OpenBody, conn: Conn) -> dict[str, str]:
        (token,) = strings(body, "token")
        info = links.link_info(conn, config, token)
        if info is None:
            raise ApiError(410, "gone")
        return {"kind": info[0], "username": info[1]}

    @app.post("/api/invites/redeem")
    def redeem(
        body: OpenBody, response: Response, background: BackgroundTasks, conn: Conn
    ) -> dict[str, Any]:
        token, password = strings(body, "token", "password")
        who = links.redeem(conn, config, token, password)
        session = sessions.start_session(conn, config, who)
        set_session_cookie(response, session)
        first_confirmation(conn, who.user_id, background)
        return account(conn, who.user_id)
