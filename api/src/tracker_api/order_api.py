"""The route that arranges the order of the programmes (docs/api.md §3.4). The order itself comes
with the state."""

import sqlite3
from typing import Annotated, Any

from fastapi import Depends, FastAPI

from . import identity, order_store
from .http_errors import ApiError
from .routing import Routing


def register(app: FastAPI, routing: Routing) -> None:
    """Add the order's route to the API."""
    config = routing.config
    Conn = Annotated[sqlite3.Connection, Depends(routing.conn)]
    User = Annotated[identity.SessionUser, Depends(routing.user)]
    Body = Annotated[dict[str, Any], Depends(routing.body, scope="function")]
    SumTurn = Annotated[None, Depends(routing.sum_turn, scope="function")]

    @app.put("/api/order")
    def save_order(body: Body, user: User, conn: Conn, _: SumTurn) -> dict[str, Any]:
        """`{places, rev}` → `{order}`. `places` is seven trackers, null for a rest day, today's
        first; for the account's first order, whose `rev` is null, this week's Monday's first. A
        `rev` that isn't the order's gets 409 `conflict` with the order as it is."""
        try:
            order = order_store.save_order(
                conn,
                user.id,
                body.get("places"),
                body.get("rev"),
                routing.now(),
                quota=config.user_quota_bytes,
            )
        except order_store.OrderMoved as e:
            raise ApiError(409, "conflict", order=e.order) from None
        return {"order": order}
