"""The routes for trackers, plans, details, marks, rest days, settings, export and import
(docs/api.md §3)."""

import json
import sqlite3
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Query, Response

from . import (
    data,
    identity,
    run_store,
    store,
    tracker_store,
    transfer,
    week_store,
    work,
)
from .db import transaction
from .edits import new_id
from .export_format import ExportError, parse_export
from .http_errors import ApiError
from .item_sections import item_sections_valid
from .routing import Routing
from .shapes import Tracker, monday_key, week_key
from .validate import (
    check_day,
    check_details_body,
    check_details_id,
    check_item_id,
    check_kind,
    check_plan_body,
    check_rest_body,
    check_tracker_id,
    check_tracker_name,
    check_tracker_patch,
    tick_mark,
    tick_sets,
    week_monday,
)


def register(app: FastAPI, routing: Routing) -> None:
    """Add the routes for the weeks and what they hold to the API."""
    config = routing.config
    now = routing.now
    Conn = Annotated[sqlite3.Connection, Depends(routing.conn)]
    User = Annotated[identity.SessionUser, Depends(routing.user)]
    Body = Annotated[dict[str, Any], Depends(routing.body, scope="function")]
    SumTurn = Annotated[None, Depends(routing.sum_turn, scope="function")]
    ReadTurn = Annotated[None, Depends(routing.read_turn, scope="function")]

    @app.get("/api/state")
    def get_state(user: User, conn: Conn, _: ReadTurn) -> dict[str, Any]:
        return data.state(conn, user.id, now())

    @app.get("/api/trackers")
    def trackers(user: User, conn: Conn) -> dict[str, list[Tracker]]:
        return {"trackers": tracker_store.load_trackers(conn, user.id)}

    @app.post("/api/trackers", status_code=201)
    def create_tracker(body: Body, user: User, response: Response, conn: Conn) -> Tracker:
        """A new tracker, last in the week, empty, from the week of `week` (today's without it).
        A client that made the id itself (`newId`) sends it, so an outbox sending the create
        again gets the same tracker back, with 200."""
        name, kind = check_tracker_name(body.get("name")), check_kind(body.get("kind"))
        week = week_monday(body.get("week"), config.today())
        given = body.get("id")
        if given is None:
            taken = {t["id"] for t in tracker_store.load_trackers(conn, user.id)}
            tracker_id = new_id(taken)
        else:
            tracker_id = check_tracker_id(given)
        try:
            tracker, added = tracker_store.create_tracker(
                conn, user.id, tracker_id, name, kind, week
            )
        except store.TrackerExists:
            raise ApiError(409, "exists") from None
        except store.TooManyTrackers:
            raise ApiError(409, "too-many") from None
        if not added:
            response.status_code = 200
        return tracker

    @app.patch("/api/trackers/{tracker_id}")
    def patch_tracker(tracker_id: str, body: Body, user: User, conn: Conn) -> Tracker:
        stored = tracker_store.load_tracker(conn, user.id, tracker_id)
        if stored is None:
            raise ApiError(404, "not-found")
        changes, rev = check_tracker_patch(body, stored["kind"])
        result = tracker_store.patch_tracker(conn, user.id, tracker_id, changes, rev)
        if result is None:
            raise ApiError(404, "not-found")
        if isinstance(result, tracker_store.TrackerConflict):
            raise ApiError(409, "conflict", tracker=result.tracker, rev=result.tracker["rev"])
        return result.tracker

    @app.post("/api/trackers/{tracker_id}/end")
    def end_tracker(tracker_id: str, body: Body, user: User, conn: Conn, _: SumTurn) -> Tracker:
        """Delete tracker (K122): it ends from the week of `week`, the one on screen (today's
        without it), and keeps its history. A programme tracker's run ends from that Monday or
        today, whichever is later (End programme, `POST /api/runs/{tracker}/end`), and the tracker
        comes off the whole week holding that day (K510)."""
        week = week_monday(body.get("week"), config.today())
        tracker = data.end_tracker(conn, user.id, tracker_id, week, now())
        if tracker is None:
            raise ApiError(404, "not-found")
        return tracker

    @app.get("/api/trackers/{tracker_id}/work")
    def tracker_work(
        tracker_id: str,
        user: User,
        conn: Conn,
        _: SumTurn,
        weeks: Annotated[int, Query(ge=1, le=work.MAX_WEEKS)] = work.DEFAULT_WEEKS,
    ) -> Response:
        """A plain tracker's work, `{total, activities}`, over its last `weeks` weeks up to this
        one (work-charts spec §7, K289). `weeks` outside 1 to 156 is 400 `invalid`; a programme
        tracker is 409 `programme-tracker`, its work being its run's."""
        found = run_store.tracker_work(conn, user.id, tracker_id, weeks, now())
        if found is None:
            raise ApiError(404, "not-found")
        # Text once made: a large account's takes far more to make (K465).
        text = json.dumps(found, ensure_ascii=False, separators=(",", ":"))
        return Response(text, media_type="application/json")

    @app.put("/api/plans/{section}/{week}")
    def put_plan(section: str, week: str, body: Body, user: User, conn: Conn) -> dict[str, int]:
        """A week's plan, `{items, rev, days?}`: `days`, the week's day values, left out keeps the
        saved ones (docs/api.md §3, Day values). A 409 carries the server's `days` too."""
        items, rev, days = check_plan_body(body)
        result = week_store.put_plan(
            conn,
            user.id,
            section,
            week_key(week),
            items,
            rev,
            quota=config.user_quota_bytes,
            raw_days=days,
        )
        if isinstance(result, week_store.PlanConflict):
            raise ApiError(409, "conflict", items=result.items, rev=result.rev, days=result.days)
        return {"rev": result.rev}

    def save_details(
        section: str,
        item_id: str,
        week: str,
        body: dict[str, Any],
        user_id: int,
        conn: sqlite3.Connection,
    ) -> dict[str, Any]:
        """Write one week's row. With `pin`, the server also writes the edit's pins from its own
        rows (`week_store.put_details`), and the reply lists them under `pins`, `{}` for none;
        without it, the reply is `{rev}` alone, as before (JOH-9). The pins go by `current`, the
        week the edit was made in as the device showed it, or the server's week when it is absent
        (K195)."""
        details, rev, pin, current = check_details_body(body)
        item_id = check_details_id(item_id)
        result = week_store.put_details(
            conn,
            user_id,
            section,
            item_id,
            details,
            rev,
            quota=config.user_quota_bytes,
            week=week,
            pin=pin,
            current_week=current or config.this_week(),
        )
        if isinstance(result, week_store.DetailsConflict):
            raise ApiError(409, "conflict", details=result.details, rev=result.rev)
        if not pin:
            return {"rev": result.rev}
        pins = {w: {"details": p.details, "rev": p.rev} for w, p in result.pins.items()}
        return {"rev": result.rev, "pins": pins}

    @app.put("/api/details/{section}/{item_id}/{week}")
    def put_week_details(
        section: str, item_id: str, week: str, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """An item's details for one week, a Monday (D1); `rev` is that week's own row's."""
        return save_details(section, item_id, monday_key(week), body, user.id, conn)

    @app.put("/api/details/{section}/{item_id}")
    def put_details(
        section: str, item_id: str, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """The current week's row, for a tab on older code (D8)."""
        return save_details(section, item_id, config.this_week(), body, user.id, conn)

    @app.put("/api/ticks/{section}/{week}/{item_id}/{day}")
    def put_tick(
        section: str,
        week: str,
        item_id: str,
        day: int,
        body: Body,
        user: User,
        conn: Conn,
    ) -> dict[str, list[Any]]:
        """`{mark, done, sets?}` → the week's seven marks and seven counted sets (K198)."""
        mark = tick_mark(body)
        tick = week_store.set_tick(
            conn,
            user.id,
            section,
            week_key(week),
            check_item_id(item_id),
            check_day(day),
            mark,
            quota=config.user_quota_bytes,
            when=now(),
            sets=tick_sets(body, mark),
        )
        return {"days": tick.days, "counts": tick.counts}

    @app.put("/api/rest/{section}/{week}/{day}")
    def put_rest(
        section: str, week: str, day: int, body: Body, user: User, conn: Conn
    ) -> dict[str, Any]:
        """`{rest}` makes one day of the week a rest day, or clears it (K218), and answers `{}`.
        The week is a Monday (K222), unlike a tick's, and the day 0 (Monday) to 6. A tracker the
        user has no id for is 400 `invalid`, as for ticks, so a 404 here means only an API without
        the route; a programme tracker's locked day is 409 `locked-day`, as for ticks (K220)."""
        rest = check_rest_body(body)
        week, day = monday_key(week), check_day(day)
        week_store.set_rest(
            conn, user.id, section, week, day, rest, quota=config.user_quota_bytes, when=now()
        )
        return {}

    @app.put("/api/settings")
    def put_settings(body: Body, user: User, conn: Conn) -> dict[str, Any]:
        # Left out, the saved arrangement stays (an older tab); sent, its shape must be one the
        # app writes (P29). Within that shape it normalises, as the other settings do.
        if "itemSections" in body and not item_sections_valid(body["itemSections"]):
            raise ApiError(400, "invalid")
        with transaction(conn):
            stored = data.put_settings(conn, user.id, body)
        return data.for_older_tabs(stored) or {}

    @app.get("/api/export")
    def export(user: User, conn: Conn, response: Response, _: SumTurn) -> dict[str, Any]:
        run_store.seal_runs(conn, user.id, now())
        file = transfer.export_file(conn, user.id, config.clock())
        day = file["exportedAt"][:10]
        response.headers["Content-Disposition"] = f'attachment; filename="tracker-{day}.json"'
        return file

    @app.post("/api/import")
    def import_(
        text: Annotated[str, Depends(routing.import_text, scope="function")],
        user: User,
        conn: Conn,
        _: SumTurn,
    ) -> dict[str, Any]:
        try:
            # A file from before details had weeks puts a tracker's documents at this week when
            # the tracker has no plans or log (D3).
            parsed = parse_export(text, week=config.this_week())
        except ExportError as e:
            raise ApiError(400, e.code) from None
        result = transfer.import_data(
            conn, user.id, parsed, quota=config.user_quota_bytes, when=now()
        )
        return dict(result)
