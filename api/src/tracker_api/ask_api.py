"""The routes for Ask (docs/api.md §3.2)."""

import sqlite3
from functools import partial
from typing import Annotated, Any

from anthropic import AsyncAnthropic
from fastapi import Depends, FastAPI

from . import (
    ask,
    ask_history,
    data,
    identity,
    order_words,
)
from .export_format import normalise_title
from .http_errors import ApiError
from .routing import Routing


def register(app: FastAPI, routing: Routing, ask_client: AsyncAnthropic | None) -> None:
    """Add Ask's routes to the API."""
    config = routing.config
    now = routing.now
    Conn = Annotated[sqlite3.Connection, Depends(routing.conn)]
    User = Annotated[identity.SessionUser, Depends(routing.user)]
    Body = Annotated[dict[str, Any], Depends(routing.body, scope="function")]
    BriefTurn = Annotated[None, Depends(routing.brief_turn, scope="function")]

    def need_ask(user: identity.SessionUser) -> AsyncAnthropic:
        """Ask's client, for a member's account `tracker-admin ask` let in (§3.2). Off for
        everyone is 503; off for this account alone, or for a guest, is 403."""
        if ask_client is None:
            raise ApiError(503, "ask-off")
        # A guest never asks, whatever its flag says (§4).
        if not user.ask or user.guest_until is not None:
            raise ApiError(403, "ask-not-allowed")
        return ask_client

    @app.get("/api/ask")
    def ask_left(user: User, conn: Conn) -> dict[str, int]:
        need_ask(user)
        return {"remaining": ask.remaining(conn, config, user.id), "limit": config.ask_per_day}

    @app.post("/api/ask")
    def ask_question(body: Body, user: User, conn: Conn, _: BriefTurn) -> ask.EventStream:
        """Refusals come before the stream as JSON; after it starts, as an `error` event."""
        client = need_ask(user)
        try:
            question = ask.parse(body, config.today())
        except ask.AskInvalid:
            raise ApiError(400, "invalid") from None
        # A missing or another account's conversation is refused before the claim: it costs
        # no question.
        cid = question.conversation
        if cid is not None and not ask_history.has_conversation(conn, user.id, cid):
            raise ApiError(404, "not-found")
        start = None
        if cid is None:
            cid = ask.new_conversation_id()
            start = (cid, normalise_title(question.text))
        try:
            left = ask.claim(conn, config, user.id, start)
        except ask.AskLimit as e:
            wait = e.retry_after
            raise ApiError(429, "too-many", {"Retry-After": str(wait)}, retryAfter=wait) from None
        asked_at = config.clock()
        turns = [(t["question"], t["answer"]) for t in ask_history.load_turns(conn, user.id, cid)]
        settings = data.load_settings(conn, user.id)
        goals = "" if settings is None else settings["goals"]
        limits = "" if settings is None else settings["limits"]
        order = order_words.read_order(conn, user.id, now())
        save = ask.saver(config, user.id, cid, question.text, asked_at)
        events = ask.converse(
            client,
            config.ask_model,
            ask.messages(
                question,
                turns,
                goals,
                limits,
                ask.shown_trackers(conn, user.id, question.today),
                ask.programme_runs(conn, user.id, question.today, now()),
                order_words.order_listed(conn, user.id, order),
            ),
            ask.tools_for(config.db_path, user.id, question.today, order),
            save,
            {"remaining": left, "conversation": cid},
            user_id=user.id,
        )
        # A client gone before the first frame never runs `converse`, so the response's close
        # saves the question too; after any earlier save it does nothing.
        return ask.EventStream(ask.frames(events), on_close=partial(save, "", "cancelled"))

    @app.get("/api/ask/conversations")
    def conversations(user: User, conn: Conn) -> dict[str, Any]:
        """Ask's history, newest first. It works with Ask off, so it stays the person's to read
        and to delete."""
        return {"conversations": ask_history.list_conversations(conn, user.id)}

    @app.get("/api/ask/conversations/{conversation_id}")
    def conversation(conversation_id: str, user: User, conn: Conn) -> dict[str, Any]:
        found = ask_history.load_conversation(conn, user.id, conversation_id)
        if found is None:
            raise ApiError(404, "not-found")
        return dict(found)

    @app.delete("/api/ask/conversations/{conversation_id}", status_code=204)
    def delete_conversation(conversation_id: str, user: User, conn: Conn) -> None:
        if not ask_history.delete_conversation(conn, user.id, conversation_id):
            raise ApiError(404, "not-found")

    @app.delete("/api/ask/conversations", status_code=204)
    def delete_conversations(user: User, conn: Conn) -> None:
        ask_history.delete_conversations(conn, user.id)
