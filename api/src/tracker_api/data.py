"""An account as a whole: its state, which the app reads (`state`), its settings, and the end of a
tracker, which on a programme's tracker ends the run (docs/api.md §3). The parts are in modules of
their own: `tracker_store`, `week_store`, `programme_library`, `run_store`, `run_changes`,
`ask_history` and `transfer`, on what `store` holds for all of them."""

import sqlite3
import time
from contextlib import suppress
from datetime import date
from typing import Any
from zoneinfo import ZoneInfo

from .config import DEFAULT_TIMEZONE
from .db import reading, transaction
from .item_sections import with_old_keys
from .order_store import state_keys
from .run_changes import end_run
from .run_store import (
    run_summaries,
)
from .settings import (
    SETTINGS,
    Portable,
    settings_columns,
    settings_from_row,
    settings_to_save,
)
from .shapes import Tracker
from .store import (
    ProgrammeTracker,
    RunEnded,
    When,
    week_start,
)
from .tracker_store import (
    TARGET_SETTINGS,
    has_run,
    load_tracker,
    load_trackers,
)
from .types import SECTION_TYPES, SECTIONS, TypeId
from .week_store import (
    details_in,
    load_counts,
    load_details,
    load_log,
    load_plan_days,
    load_plans,
    load_rest,
    load_revs,
    this_week,
)


def end_tracker(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, week: str, when: When | None = None
) -> Tracker | None:
    """Delete tracker (K122): end it from the week whose Monday is `week`, so it shows in no week
    from it on. Its plans, marks and details stay, and earlier weeks still show it. An ended
    tracker keeps its earlier end: ending never brings a week back. None when the user has no
    such tracker.

    A programme tracker's run ends too (`end_run`, spec §4), from that Monday or today, whichever
    is later; one ended by then keeps its end. The tracker comes off the whole week that holds
    that day, as any other does, and never an earlier one, so its locked weeks stay in view (K510).
    That needs `when`: without it, ProgrammeTracker."""
    if has_run(conn, user_id, tracker_id):
        if when is None:
            raise ProgrammeTracker
        on = max(date.fromisoformat(week), when.today)
        with suppress(RunEnded):
            end_run(conn, user_id, tracker_id, on.isoformat(), when=when, sooner=True)
        # End programme alone leaves the tracker in the week the run ends in.
        week = week_start(on).isoformat()
    with transaction(conn):
        stored = load_tracker(conn, user_id, tracker_id)
        if stored is None:
            return None
        end = stored["endWeek"]
        if end is not None and end <= week:
            return stored
        conn.execute(
            "UPDATE trackers SET end_week = ?, rev = rev + 1 WHERE user_id = ? AND id = ?",
            (week, user_id, tracker_id),
        )
    return {**stored, "endWeek": week, "rev": stored["rev"] + 1}


#: The settings' columns, as the table of them names each (settings.py), never a caller's words.
_SETTING_COLUMNS = tuple(s.column for s in SETTINGS)
_SAVE_SETTINGS = (
    f"INSERT INTO settings (user_id, {', '.join(_SETTING_COLUMNS)})"  # noqa: S608
    f" VALUES (:user_id, {', '.join(f':{c}' for c in _SETTING_COLUMNS)})"
    " ON CONFLICT (user_id) DO UPDATE SET "
    + ", ".join(f"{c} = excluded.{c}" for c in _SETTING_COLUMNS)
)


def load_settings(conn: sqlite3.Connection, user_id: int) -> Portable | None:
    row = conn.execute(
        f"SELECT {', '.join(_SETTING_COLUMNS)} FROM settings WHERE user_id = ?",  # noqa: S608
        (user_id,),
    ).fetchone()
    return None if row is None else settings_from_row(row)


def state(conn: sqlite3.Connection, user_id: int, when: When | None = None) -> dict[str, Any]:
    """Everything the client renders: the trackers, ended ones included; per tracker id its plans,
    log and plan revisions by week (`sections`, with `counts` when a day has counted sets,
    K198, `rest`, its rest days by Monday, K218, and `days`, its plans' day values by week, when
    a week has any), its item details by item id and week
    (`detailsByWeek`, cleared weeks included) and their revisions (`detailRevsByWeek`); settings;
    `today` in the server's time zone, which the app locks past days by (programmes spec §8); and
    each programme run's summary by its tracker's id (`runs`, `run_summaries`), every run sealed
    up to yesterday first; and the programmes' `order`, or the `orderOffer` of an account with
    none (`order_store.state_keys`). `when` defaults to the system clock in the default time
    zone; the API passes its own.

    For a tab on older code (D8), `details` holds each item's details as today's week shows them
    (`details_in`), and `detailRevs` the revision of each item's own row in today's week, 0 for an
    item with rows in other weeks only: what `PUT /api/details/{section}/{item}` compares. The
    first three trackers' data also goes under the keys of version 5 (`exercise`, `cardio`,
    `diet`, each `{plans, log, details, revs, detailRevs}`), and an arrangement of the strength
    kind's pages under its old key too, so a tab still running that code keeps working.

    Everything but the runs and the order is read at one moment (`reading`), so a document always
    comes with its own revision. Those two are read before it, since the day's first read
    of them writes; a change in between shows in them at the next read."""
    when = when or When(int(time.time()), ZoneInfo(DEFAULT_TIMEZONE))
    week = this_week(when)
    runs = run_summaries(conn, user_id, when)
    order = state_keys(conn, user_id, when)
    with reading(conn):
        trackers = load_trackers(conn, user_id)
        ids = [t["id"] for t in trackers]
        kinds: dict[str, TypeId] = {s: t.id for s, t in SECTION_TYPES.items()}
        kinds.update({t["id"]: t["kind"] for t in trackers})
        out: dict[str, Any] = {
            "trackers": trackers,
            "sections": {},
            "detailsByWeek": {},
            "detailRevsByWeek": {},
            "details": {},
            "detailRevs": {},
        }
        for tracker_id in ids + [s for s in SECTIONS if s not in ids]:
            rows = load_details(conn, user_id, tracker_id)
            revs, detail_revs = load_revs(conn, user_id, tracker_id)
            plans = load_plans(conn, user_id, tracker_id)
            out["sections"][tracker_id] = {
                "plans": plans,
                "log": load_log(conn, user_id, tracker_id),
                "revs": revs,
                "rest": load_rest(conn, user_id, tracker_id),
            }
            counts = load_counts(conn, user_id, tracker_id)
            if counts:
                out["sections"][tracker_id]["counts"] = counts
            days = load_plan_days(conn, user_id, tracker_id, kinds[tracker_id], plans)
            if days:
                out["sections"][tracker_id]["days"] = days
            out["detailsByWeek"][tracker_id] = rows
            out["detailRevsByWeek"][tracker_id] = detail_revs
            out["details"][tracker_id] = details_in(rows, week)
            out["detailRevs"][tracker_id] = {
                item_id: weeks.get(week, 0) for item_id, weeks in detail_revs.items()
            }
        for section in SECTIONS:
            out[section] = {
                **out["sections"][section],
                "details": out["details"][section],
                "detailRevs": out["detailRevs"][section],
            }
        out["settings"] = for_older_tabs(load_settings(conn, user_id))
    out["today"] = when.today.isoformat()
    out["runs"] = runs
    out.update(order)
    return out


def for_older_tabs(settings: Portable | None) -> dict[str, Any] | None:
    """Settings as the state and `PUT /api/settings` send them: an arrangement of a renamed kind
    goes under its old key too (`item_sections.with_old_keys`)."""
    if settings is None:
        return None
    out: dict[str, Any] = dict(settings)
    if "itemSections" in settings:
        out["itemSections"] = with_old_keys(settings["itemSections"])
    return out


def put_settings(conn: sqlite3.Connection, user_id: int, raw: dict[str, Any]) -> Portable:
    """Store the settings, and the daily targets on the `exercise` and `diet` trackers with them,
    in one transaction."""
    with transaction(conn):
        return _write_settings(conn, user_id, raw)


def _write_settings(conn: sqlite3.Connection, user_id: int, raw: dict[str, Any]) -> Portable:
    targets: dict[str, int | None] = {}
    for tracker_id, (key, _) in TARGET_SETTINGS.items():
        tracker = load_tracker(conn, user_id, tracker_id)
        targets[key] = None if tracker is None else tracker["dailyTarget"]
    settings = settings_to_save(raw, load_settings(conn, user_id), targets)
    conn.execute(_SAVE_SETTINGS, {"user_id": user_id, **settings_columns(settings)})
    # The `exercise` and `diet` trackers hold the daily targets now; a tab on older code still
    # sends them here, so they move in step (spec §3). A change moves the revision on.
    for tracker_id, (key, _) in TARGET_SETTINGS.items():
        conn.execute(
            "UPDATE trackers SET daily_target = :target, rev = rev + 1"
            " WHERE user_id = :user AND id = :id AND daily_target IS NOT :target",
            {"target": settings[key], "user": user_id, "id": tracker_id},
        )
    return settings
