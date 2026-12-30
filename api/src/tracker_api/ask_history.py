"""Ask's conversations and their turns (docs/api.md §3.2)."""

import sqlite3
from typing import Literal, TypedDict

from .db import transaction
from .store import QuotaExceeded, check_growth, turn_bytes, usage
from .validate import Conversation, Turn


class ConversationSummary(TypedDict):
    id: str
    title: str
    updatedAt: int
    #: How many turns it has.
    turns: int


#: What became of a turn: kept, refused by the quota, or its conversation was deleted meanwhile.
type Saved = Literal["saved", "full", "gone"]


def create_conversation(
    conn: sqlite3.Connection, user_id: int, conversation_id: str, title: str, now: int
) -> None:
    conn.execute(
        "INSERT INTO ask_conversations (user_id, id, title, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (user_id, conversation_id, title, now, now),
    )


def has_conversation(conn: sqlite3.Connection, user_id: int, conversation_id: str) -> bool:
    row = conn.execute(
        "SELECT 1 FROM ask_conversations WHERE user_id = ? AND id = ?", (user_id, conversation_id)
    ).fetchone()
    return row is not None


def load_turns(conn: sqlite3.Connection, user_id: int, conversation_id: str) -> list[Turn]:
    """A conversation's turns, oldest first."""
    return [
        {
            "question": r["question"],
            "answer": r["answer"],
            "stop": r["stop"],
            "askedAt": r["asked_at"],
        }
        for r in conn.execute(
            "SELECT question, answer, stop, asked_at FROM ask_turns"
            " WHERE user_id = ? AND conversation_id = ? ORDER BY seq",
            (user_id, conversation_id),
        )
    ]


def save_turn(
    conn: sqlite3.Connection,
    user_id: int,
    conversation_id: str,
    turn: Turn,
    now: int,
    *,
    quota: int,
) -> Saved:
    """Add a turn at the end of a conversation and mark it updated, unless the conversation is
    gone or the turn would take the account over its quota. A conversation refused its first turn
    is removed too, so a full account keeps nothing of the question."""
    with transaction(conn):
        if not has_conversation(conn, user_id, conversation_id):
            return "gone"
        key = (user_id, conversation_id)
        seq = conn.execute(
            "SELECT count(*), coalesce(max(seq) + 1, 0) FROM ask_turns"
            " WHERE user_id = ? AND conversation_id = ?",
            key,
        ).fetchone()
        before = usage(conn, user_id)
        try:
            check_growth(before, before + turn_bytes(turn), quota)
        except QuotaExceeded:
            if seq[0] == 0:
                conn.execute("DELETE FROM ask_conversations WHERE user_id = ? AND id = ?", key)
            return "full"
        conn.execute(
            "INSERT INTO ask_turns"
            " (user_id, conversation_id, seq, question, answer, stop, asked_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (*key, seq[1], turn["question"], turn["answer"], turn["stop"], turn["askedAt"]),
        )
        conn.execute(
            "UPDATE ask_conversations SET updated_at = ? WHERE user_id = ? AND id = ?",
            (now, *key),
        )
    return "saved"


def list_conversations(conn: sqlite3.Connection, user_id: int) -> list[ConversationSummary]:
    """The account's conversations, the one updated last first."""
    return [
        {"id": r["id"], "title": r["title"], "updatedAt": r["updated_at"], "turns": r["turns"]}
        for r in conn.execute(
            "SELECT c.id, c.title, c.updated_at,"
            " (SELECT count(*) FROM ask_turns t WHERE t.user_id = c.user_id"
            " AND t.conversation_id = c.id) AS turns"
            " FROM ask_conversations c WHERE c.user_id = ?"
            " ORDER BY c.updated_at DESC, c.created_at DESC, c.id",
            (user_id,),
        )
    ]


def load_conversations(conn: sqlite3.Connection, user_id: int) -> list[Conversation]:
    """Every conversation with its turns, as an export carries them: the one updated last first."""
    turns: dict[str, list[Turn]] = {}
    for r in conn.execute(
        "SELECT conversation_id, question, answer, stop, asked_at FROM ask_turns"
        " WHERE user_id = ? ORDER BY conversation_id, seq",
        (user_id,),
    ):
        turns.setdefault(r["conversation_id"], []).append(
            {
                "question": r["question"],
                "answer": r["answer"],
                "stop": r["stop"],
                "askedAt": r["asked_at"],
            }
        )
    return [
        {
            "id": r["id"],
            "title": r["title"],
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
            "turns": turns.get(r["id"], []),
        }
        for r in conn.execute(
            "SELECT id, title, created_at, updated_at FROM ask_conversations WHERE user_id = ?"
            " ORDER BY updated_at DESC, created_at DESC, id",
            (user_id,),
        )
    ]


def load_conversation(
    conn: sqlite3.Connection, user_id: int, conversation_id: str
) -> Conversation | None:
    row = conn.execute(
        "SELECT id, title, created_at, updated_at FROM ask_conversations"
        " WHERE user_id = ? AND id = ?",
        (user_id, conversation_id),
    ).fetchone()
    if row is None:
        return None
    return {
        "id": row["id"],
        "title": row["title"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "turns": load_turns(conn, user_id, conversation_id),
    }


def delete_conversation(conn: sqlite3.Connection, user_id: int, conversation_id: str) -> bool:
    """Delete a conversation and its turns; False when the account has no such conversation."""
    cur = conn.execute(
        "DELETE FROM ask_conversations WHERE user_id = ? AND id = ?", (user_id, conversation_id)
    )
    return cur.rowcount > 0


def delete_conversations(conn: sqlite3.Connection, user_id: int) -> None:
    """Delete every conversation of the account, and with them every turn."""
    conn.execute("DELETE FROM ask_conversations WHERE user_id = ?", (user_id,))


def insert_conversation(conn: sqlite3.Connection, user_id: int, c: Conversation) -> None:
    conn.execute(
        "INSERT INTO ask_conversations (user_id, id, title, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (user_id, c["id"], c["title"], c["createdAt"], c["updatedAt"]),
    )
    conn.executemany(
        "INSERT INTO ask_turns (user_id, conversation_id, seq, question, answer, stop, asked_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (user_id, c["id"], seq, t["question"], t["answer"], t["stop"], t["askedAt"])
            for seq, t in enumerate(c["turns"])
        ],
    )
