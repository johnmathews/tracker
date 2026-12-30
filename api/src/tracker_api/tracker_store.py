"""An account's trackers (docs/api.md §3): reading, making, renaming and recolouring them, and
which weeks show each."""

import sqlite3
from dataclasses import dataclass
from typing import cast

from .db import transaction
from .shapes import MAX_TRACKERS, Tracker, TrackerInfo, is_tracker_colour
from .store import NoTracker, TooManyTrackers, TrackerExists
from .types import TYPES, PickKey, TypeId
from .validate import TrackerChanges

#: The settings column each of the first trackers with a daily target keeps it in step with, so a
#: tab on older code still reads it (spec §3), by the settings key that names it.
TARGET_SETTINGS: dict[str, tuple[PickKey, str]] = {
    "exercise": ("dailyPick", "daily_pick"),
    "diet": ("foodPick", "food_pick"),
}
_TRACKER_COLUMNS = "id, kind, name, position, daily_target, start_week, end_week, colour, rev"


def _tracker(row: sqlite3.Row) -> Tracker:
    tracker: Tracker = {
        "id": row["id"],
        "name": row["name"],
        "kind": row["kind"],
        "position": row["position"],
        "dailyTarget": row["daily_target"],
        "startWeek": row["start_week"],
        "endWeek": row["end_week"],
        "rev": row["rev"],
    }
    # Left out for none (K434), and for one this version doesn't know.
    if is_tracker_colour(row["colour"]):
        tracker["colour"] = row["colour"]
    return tracker


def load_trackers(conn: sqlite3.Connection, user_id: int) -> list[Tracker]:
    """The user's trackers, ended ones included, in the week's order: by position, then id."""
    return [
        _tracker(r)
        for r in conn.execute(
            f"SELECT {_TRACKER_COLUMNS} FROM trackers WHERE user_id = ?"  # noqa: S608
            " ORDER BY position, id",
            (user_id,),
        )
    ]


def load_tracker(conn: sqlite3.Connection, user_id: int, tracker_id: str) -> Tracker | None:
    row = conn.execute(
        f"SELECT {_TRACKER_COLUMNS} FROM trackers WHERE user_id = ? AND id = ?",  # noqa: S608
        (user_id, tracker_id),
    ).fetchone()
    return None if row is None else _tracker(row)


def shows_in(tracker: TrackerInfo, week: str) -> bool:
    """Whether a tracker shows in the week whose Monday is `week` (spec §2): from its start
    week, or always without one, up to but not including its end week. The week view, Edit
    plan, print, the Claude tools and Ask all follow it."""
    start, end = tracker["startWeek"], tracker["endWeek"]
    return (start is None or start <= week) and (end is None or end > week)


def trackers_in(conn: sqlite3.Connection, user_id: int, week: str) -> list[Tracker]:
    """The user's trackers that show in `week`, in the week's order."""
    return [t for t in load_trackers(conn, user_id) if shows_in(t, week)]


def tracker_kind(conn: sqlite3.Connection, user_id: int, tracker_id: str) -> TypeId:
    """A tracker's kind, or NoTracker when the user has no tracker with that id."""
    row = conn.execute(
        "SELECT kind FROM trackers WHERE user_id = ? AND id = ?", (user_id, tracker_id)
    ).fetchone()
    if row is None:
        raise NoTracker(f"no tracker {tracker_id!r}")
    kind: TypeId = row["kind"]
    return kind


def next_position(conn: sqlite3.Connection, user_id: int) -> int:
    row = conn.execute(
        "SELECT coalesce(max(position) + 1, 0) FROM trackers WHERE user_id = ?", (user_id,)
    ).fetchone()
    return int(row[0])


def insert_tracker(conn: sqlite3.Connection, user_id: int, t: TrackerInfo) -> None:
    conn.execute(
        "INSERT INTO trackers"
        " (user_id, id, kind, name, position, daily_target, start_week, end_week, colour, rev)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
        (
            user_id,
            t["id"],
            t["kind"],
            t["name"],
            t["position"],
            t["dailyTarget"],
            t["startWeek"],
            t["endWeek"],
            t.get("colour"),
        ),
    )


def create_tracker(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, name: str, kind: TypeId, week: str
) -> tuple[Tracker, bool]:
    """Add a tracker after the user's others, empty, starting in `week` with its kind's default
    daily target; and whether it was added. An id the user already has for a tracker of the same
    kind is a create sent again (an outbox replaying it): the stored tracker comes back as it is.
    Raises TrackerExists for another kind, and TooManyTrackers past MAX_TRACKERS."""
    with transaction(conn):
        existing = load_tracker(conn, user_id, tracker_id)
        if existing is not None:
            if existing["kind"] != kind:
                raise TrackerExists
            return existing, False
        count = conn.execute(
            "SELECT count(*) FROM trackers WHERE user_id = ?", (user_id,)
        ).fetchone()[0]
        if count >= MAX_TRACKERS:
            raise TooManyTrackers
        tracker: Tracker = {
            "id": tracker_id,
            "name": name,
            "kind": kind,
            "position": next_position(conn, user_id),
            "dailyTarget": TYPES[kind].daily_target,
            "startWeek": week,
            "endWeek": None,
            "rev": 1,
        }
        insert_tracker(conn, user_id, tracker)
    return tracker, True


@dataclass(frozen=True)
class TrackerSaved:
    tracker: Tracker


@dataclass(frozen=True)
class TrackerConflict:
    #: The server's copy, its revision in `rev`.
    tracker: Tracker


def _sync_setting(conn: sqlite3.Connection, user_id: int, tracker_id: str, target: int) -> None:
    """Write a first tracker's daily target to the settings column kept in step with it. With no
    settings saved there is nothing to keep in step: the tracker holds it alone."""
    if tracker_id in TARGET_SETTINGS:
        column = TARGET_SETTINGS[tracker_id][1]
        conn.execute(
            f"UPDATE settings SET {column} = ? WHERE user_id = ?",  # noqa: S608
            (target, user_id),
        )


def patch_tracker(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, changes: TrackerChanges, rev: int
) -> TrackerSaved | TrackerConflict | None:
    """Change a tracker's name, position, daily target or colour if `rev` is current, by put_plan's
    rules: a stale `rev` conflicts unless the tracker already reads so. None when the user has
    no such tracker. The `exercise` and `diet` trackers' targets go to the settings too."""
    with transaction(conn):
        stored = load_tracker(conn, user_id, tracker_id)
        if stored is None:
            return None
        merged = cast(Tracker, {**stored, **changes})
        # None is no colour (K434), which a stored tracker words by leaving it out.
        if merged.get("colour") is None:
            merged.pop("colour", None)
        if merged == stored:
            return TrackerSaved(stored)
        if rev != stored["rev"]:
            return TrackerConflict(stored)
        merged["rev"] = stored["rev"] + 1
        conn.execute(
            "UPDATE trackers SET name = ?, position = ?, daily_target = ?, colour = ?, rev = ?"
            " WHERE user_id = ? AND id = ?",
            (
                merged["name"],
                merged["position"],
                merged["dailyTarget"],
                merged.get("colour"),
                merged["rev"],
                user_id,
                tracker_id,
            ),
        )
        target = merged["dailyTarget"]
        if target is not None and target != stored["dailyTarget"]:
            _sync_setting(conn, user_id, tracker_id, target)
    return TrackerSaved(merged)


def has_run(conn: sqlite3.Connection, user_id: int, tracker_id: str) -> bool:
    """Whether the tracker is a programme tracker: one with a run."""
    row = conn.execute(
        "SELECT 1 FROM programme_runs WHERE user_id = ? AND tracker_id = ?", (user_id, tracker_id)
    ).fetchone()
    return row is not None
