"""The programme library and the shared one: documents an account keeps, and those published for
everybody (docs/specs/2026-11-17-programmes.md §3.4, docs/specs/2026-11-19-shared-library.md)."""

import hashlib
import json
import sqlite3
from collections.abc import Callable, Container, Mapping
from dataclasses import dataclass
from typing import Any, TypedDict

from .db import transaction
from .programme import Programme, ProgrammeError, ProgrammeInvalid, check_programme, parse_programme
from .store import check_growth, usage
from .validate import MAX_TRACKERS

#: The most programmes one account's library holds: as many as its trackers.
MAX_PROGRAMMES = MAX_TRACKERS
#: The largest programme document as stored (`encode_programme`, UTF-8). The biggest worked
#: example is under 2 KB; this leaves room for long notes on every activity.
MAX_PROGRAMME_BYTES = 128 * 1024


class ProgrammeTooLarge(Exception):
    """A programme document over MAX_PROGRAMME_BYTES as stored; nothing was changed."""


class TooManyProgrammes(Exception):
    """An add would take the library past MAX_PROGRAMMES; nothing was changed."""


class ProgrammeSummary(TypedDict):
    """A library programme as the list shows it, read from its stored document."""

    id: str
    #: The document's name, trimmed as the format reads it.
    name: str
    description: str | None
    kind: str
    weeks: int
    #: How many activities it has.
    activities: int
    rev: int
    #: Unix seconds.
    createdAt: int
    updatedAt: int


class ProgrammeRecord(ProgrammeSummary):
    """One library programme: its summary and the document as it was sent."""

    doc: dict[str, Any]


@dataclass(frozen=True)
class ProgrammeSaved:
    programme: ProgrammeRecord


@dataclass(frozen=True)
class ProgrammeConflict:
    #: The server's copy, its revision in `rev`.
    programme: ProgrammeRecord


def encode_programme(doc: object) -> str:
    """A document as stored: compact JSON, its keys in the order sent."""
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":"))


def _too_large(encoded: str) -> bool:
    return len(encoded.encode()) > MAX_PROGRAMME_BYTES


def programme_problems(doc: object) -> list[ProgrammeError]:
    """Every reason a document can't be stored: each problem `check_programme` finds, then its
    size. [] when an add would take it (the count and the account's quota aside)."""
    errors = check_programme(doc)
    if _too_large(encode_programme(doc)):
        errors.append(
            ProgrammeError("", f"the programme is over {MAX_PROGRAMME_BYTES:,} bytes as stored.")
        )
    return errors


def _checked(doc: object) -> tuple[Programme, str]:
    """A document's programme and its stored text. Raises ProgrammeInvalid with every problem,
    then ProgrammeTooLarge."""
    programme = parse_programme(doc)
    encoded = encode_programme(doc)
    if _too_large(encoded):
        raise ProgrammeTooLarge
    return programme, encoded


_PROGRAMME_COLUMNS = "id, name, doc_json, rev, created_at, updated_at"


class _Described(TypedDict):
    description: str | None
    kind: str
    weeks: int
    activities: int


def _described(doc: Mapping[str, Any]) -> _Described:
    """What a summary reads from a stored document, the library's or the shared library's. Every
    stored document passed the format's check, so its kind, weeks and activities are there.
    `weeks` may have been sent as 8.0."""
    return {
        "description": doc.get("description"),
        "kind": doc["kind"],
        "weeks": int(doc["weeks"]),
        "activities": len(doc["activities"]),
    }


def _programme(row: sqlite3.Row) -> ProgrammeRecord:
    doc: dict[str, Any] = json.loads(row["doc_json"])
    described = _described(doc)
    return {
        "id": row["id"],
        "name": row["name"],
        "description": described["description"],
        "kind": described["kind"],
        "weeks": described["weeks"],
        "activities": described["activities"],
        "rev": row["rev"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "doc": doc,
    }


def _summary(record: ProgrammeRecord) -> ProgrammeSummary:
    summary: dict[str, Any] = {k: v for k, v in record.items() if k != "doc"}
    return summary  # type: ignore[return-value]


def _programme_row(conn: sqlite3.Connection, user_id: int, programme_id: str) -> sqlite3.Row | None:
    row: sqlite3.Row | None = conn.execute(
        f"SELECT {_PROGRAMME_COLUMNS} FROM programmes WHERE user_id = ? AND id = ?",  # noqa: S608
        (user_id, programme_id),
    ).fetchone()
    return row


def list_programmes(conn: sqlite3.Connection, user_id: int) -> list[ProgrammeSummary]:
    """The account's library, the programme changed last first."""
    return [
        _summary(_programme(r))
        for r in conn.execute(
            f"SELECT {_PROGRAMME_COLUMNS} FROM programmes WHERE user_id = ?"  # noqa: S608
            " ORDER BY updated_at DESC, created_at DESC, id",
            (user_id,),
        )
    ]


def load_programme(
    conn: sqlite3.Connection, user_id: int, programme_id: str
) -> ProgrammeRecord | None:
    """One of the account's programmes; None for an id it doesn't have, another account's
    included."""
    row = _programme_row(conn, user_id, programme_id)
    return None if row is None else _programme(row)


def add_programme(
    conn: sqlite3.Connection,
    user_id: int,
    doc: object,
    now: int,
    *,
    quota: int,
    make_id: Callable[[Container[str]], str],
) -> ProgrammeRecord:
    """Add a document to the library under an id `make_id` picks from those the account hasn't
    taken (`edits.new_id`), at revision 1. A document with any problem is never stored.

    Raises ProgrammeInvalid with every problem, ProgrammeTooLarge, TooManyProgrammes past
    MAX_PROGRAMMES, or QuotaExceeded."""
    programme, encoded = _checked(doc)
    with transaction(conn):
        taken = {
            r["id"] for r in conn.execute("SELECT id FROM programmes WHERE user_id = ?", (user_id,))
        }
        if len(taken) >= MAX_PROGRAMMES:
            raise TooManyProgrammes
        before = usage(conn, user_id)
        check_growth(before, before + len(encoded.encode()), quota)
        programme_id = make_id(taken)
        conn.execute(
            "INSERT INTO programmes (user_id, id, name, doc_json, rev, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, 1, ?, ?)",
            (user_id, programme_id, programme.name, encoded, now, now),
        )
        row = _programme_row(conn, user_id, programme_id)
    assert row is not None  # written in this transaction
    return _programme(row)


def replace_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    doc: object,
    rev: int,
    now: int,
    *,
    quota: int,
) -> ProgrammeSaved | ProgrammeConflict | None:
    """Replace a programme's document if `rev` is current, by patch_tracker's rules: a stale
    `rev` conflicts unless the programme already holds this document, which is then returned as
    it is. The name follows the document. None when the account has no such programme. Runs
    started from it keep their own copy (spec §4).

    Raises ProgrammeInvalid, ProgrammeTooLarge or QuotaExceeded, checked in that order before
    the revision, so a document with problems is never stored."""
    programme, encoded = _checked(doc)
    with transaction(conn):
        row = _programme_row(conn, user_id, programme_id)
        if row is None:
            return None
        stored = _programme(row)
        if stored["doc"] == json.loads(encoded):
            return ProgrammeSaved(stored)
        if rev != stored["rev"]:
            return ProgrammeConflict(stored)
        before = usage(conn, user_id)
        check_growth(before, before - len(row["doc_json"].encode()) + len(encoded.encode()), quota)
        conn.execute(
            "UPDATE programmes SET name = ?, doc_json = ?, rev = ?, updated_at = ?"
            " WHERE user_id = ? AND id = ?",
            (programme.name, encoded, stored["rev"] + 1, now, user_id, programme_id),
        )
        row = _programme_row(conn, user_id, programme_id)
    assert row is not None  # written in this transaction
    return ProgrammeSaved(_programme(row))


def delete_programme(conn: sqlite3.Connection, user_id: int, programme_id: str) -> bool:
    """Delete a library programme; False when the account has no such programme. Runs started
    from it keep their copy, and their `programme_id` then names nothing."""
    cur = conn.execute(
        "DELETE FROM programmes WHERE user_id = ? AND id = ?", (user_id, programme_id)
    )
    return cur.rowcount > 0


# -- the shared library --
#
# Programmes every signed-in user can see and copy, which only an admin publishes. A shared
# programme is a snapshot of an admin's library programme in a table of its own (S3), and no
# shared read names anyone (S2): `published_by` and `source_id` only find the row a publish
# replaces, and only the admin's own library summaries show the link (`shared_refs`). The shared
# library is no account's data, so no quota, export or import counts it.


class SharedSummary(TypedDict):
    """A shared programme as the shared list shows it: a library summary with no `rev`, no
    `createdAt` and no owner."""

    id: str
    name: str
    description: str | None
    kind: str
    weeks: int
    activities: int
    #: Unix seconds: the last publish.
    updatedAt: int


class SharedRecord(SharedSummary):
    doc: dict[str, Any]


class SharedRef(TypedDict):
    """Which shared programme an admin's library programme was published as, and when."""

    id: str
    updatedAt: int


class StalePublish(Exception):
    """A confirmed publish whose `rev` isn't the token of the publish as it is now: the library
    programme or the shared copy it replaces changed since the preview. Nothing was changed.
    `preview` is the publish previewed again."""

    def __init__(self, preview: dict[str, Any]) -> None:
        super().__init__("stale")
        self.preview = preview


_SHARED_COLUMNS = "id, name, doc_json, rev, updated_at"


def _shared(row: sqlite3.Row) -> SharedRecord:
    doc: dict[str, Any] = json.loads(row["doc_json"])
    described = _described(doc)
    return {
        "id": row["id"],
        "name": row["name"],
        "description": described["description"],
        "kind": described["kind"],
        "weeks": described["weeks"],
        "activities": described["activities"],
        "updatedAt": row["updated_at"],
        "doc": doc,
    }


def list_shared(conn: sqlite3.Connection) -> list[SharedSummary]:
    """The shared library, the newest publish first, without the documents."""
    out: list[SharedSummary] = []
    for row in conn.execute(
        f"SELECT {_SHARED_COLUMNS} FROM shared_programmes"  # noqa: S608
        " ORDER BY updated_at DESC, published_at DESC, id"
    ):
        summary: dict[str, Any] = {k: v for k, v in _shared(row).items() if k != "doc"}
        out.append(summary)  # type: ignore[arg-type]
    return out


def load_shared(conn: sqlite3.Connection, shared_id: str) -> SharedRecord | None:
    row = conn.execute(
        f"SELECT {_SHARED_COLUMNS} FROM shared_programmes WHERE id = ?",  # noqa: S608
        (shared_id,),
    ).fetchone()
    return None if row is None else _shared(row)


def copy_shared(
    conn: sqlite3.Connection,
    user_id: int,
    shared_id: str,
    now: int,
    *,
    quota: int,
    make_id: Callable[[Container[str]], str],
) -> ProgrammeRecord | None:
    """Copy a shared programme into the account's library through `add_programme`, so the cap
    and the quota apply: a plain copy with a new id and the shared name, and no link back (S4).
    None for an unknown id. Raises as `add_programme` does."""
    found = load_shared(conn, shared_id)
    if found is None:
        return None
    return add_programme(conn, user_id, found["doc"], now, quota=quota, make_id=make_id)


def shared_refs(conn: sqlite3.Connection, user_id: int) -> dict[str, SharedRef]:
    """The account's published library programmes, by library id: for the admin's own list."""
    return {
        r["source_id"]: {"id": r["id"], "updatedAt": r["updated_at"]}
        for r in conn.execute(
            "SELECT id, source_id, updated_at FROM shared_programmes"
            " WHERE published_by = ? AND source_id IS NOT NULL",
            (user_id,),
        )
    }


def _replaced(conn: sqlite3.Connection, user_id: int, programme_id: str) -> sqlite3.Row | None:
    """The shared copy a publish of this library programme replaces, if it has one."""
    row: sqlite3.Row | None = conn.execute(
        "SELECT id, rev, updated_at FROM shared_programmes"
        " WHERE published_by = ? AND source_id = ?",
        (user_id, programme_id),
    ).fetchone()
    return row


def _publish_preview(
    record: ProgrammeRecord, replaces: sqlite3.Row | None, now: int
) -> dict[str, Any]:
    """A publish's preview (S5, P2): the programme as every user will see it, what it replaces,
    and the token its confirm sends back. The token is a hash of the library programme's id and
    rev and of the shared copy's id and rev, so an edit of either since gives another."""
    covered = {
        "programme": record["id"],
        "rev": record["rev"],
        "replaces": None if replaces is None else [replaces["id"], replaces["rev"]],
    }
    text = json.dumps(covered, sort_keys=True, separators=(",", ":"))
    ref: SharedRef | None = (
        None if replaces is None else {"id": replaces["id"], "updatedAt": replaces["updated_at"]}
    )
    return {
        "preview": True,
        "rev": hashlib.sha256(text.encode()).hexdigest()[:16],
        "publish": {
            "programme": {
                # A first publish has no shared id until it is confirmed.
                "id": None if ref is None else ref["id"],
                "name": record["name"],
                "description": record["description"],
                "kind": record["kind"],
                "weeks": record["weeks"],
                "activities": record["activities"],
                "updatedAt": now,
                "doc": record["doc"],
            },
            "replaces": ref,
        },
    }


def publish_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    *,
    confirm: bool,
    rev: object,
    now: int,
    make_id: Callable[[Container[str]], str],
) -> dict[str, Any] | None:
    """Preview a publish of one of the account's library programmes, or with `confirm` publish
    it. The caller has checked the admin flag (S1). None for a programme the account doesn't
    have.

    A preview writes nothing and returns `{preview: true, rev, publish: {programme, replaces}}`.
    A confirm needs the preview's `rev` and checks it under the write lock. It adds the shared
    copy, or replaces the one this programme was published as before, keeping its id and first
    publish and moving its rev and time on. It returns `{preview: false, shared: {id,
    updatedAt}}`. Raises ProgrammeInvalid for a confirm without a rev, and StalePublish for a
    stale one."""
    if not confirm:
        row = _programme_row(conn, user_id, programme_id)
        if row is None:
            return None
        return _publish_preview(_programme(row), _replaced(conn, user_id, programme_id), now)
    with transaction(conn):
        row = _programme_row(conn, user_id, programme_id)
        if row is None:
            return None
        if not isinstance(rev, str):
            raise ProgrammeInvalid([ProgrammeError("rev", "give the rev of the preview.")])
        replaces = _replaced(conn, user_id, programme_id)
        preview = _publish_preview(_programme(row), replaces, now)
        if rev != preview["rev"]:
            raise StalePublish(preview)
        if replaces is None:
            taken = {r["id"] for r in conn.execute("SELECT id FROM shared_programmes")}
            shared_id = make_id(taken)
            conn.execute(
                "INSERT INTO shared_programmes (id, name, doc_json, rev, published_by, source_id,"
                " published_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)",
                (shared_id, row["name"], row["doc_json"], user_id, programme_id, now, now),
            )
        else:
            shared_id = replaces["id"]
            conn.execute(
                "UPDATE shared_programmes SET name = ?, doc_json = ?, rev = rev + 1,"
                " updated_at = ? WHERE id = ?",
                (row["name"], row["doc_json"], now, shared_id),
            )
    return {"preview": False, "shared": {"id": shared_id, "updatedAt": now}}


def unpublish(conn: sqlite3.Connection, shared_id: str) -> bool:
    """Take a programme out of the shared library; False for an unknown id. Copies already made
    are their accounts' own and stay."""
    cur = conn.execute("DELETE FROM shared_programmes WHERE id = ?", (shared_id,))
    return cur.rowcount > 0
