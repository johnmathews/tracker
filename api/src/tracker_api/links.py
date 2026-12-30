"""Invite, reset and confirmation links (docs/api.md §4)."""

import secrets
import sqlite3
from typing import Literal

from .auth import MAX_PASSWORD, MIN_PASSWORD, end_credentials, normal_email
from .config import Config
from .db import transaction
from .identity import DAY, HOUR, AuthError, Verified, token_hash
from .logins import forget_failures
from .passwords import hash_password

LinkKind = Literal["invite", "reset"]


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
        forget_failures(config, uid)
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
