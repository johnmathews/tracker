"""A user's trackers, plans, ticks, rest days, item details, settings and Ask history: reads,
writes, import and export (docs/api.md §3). Also the programme library and its runs: starting a
run, its changes, the weeks it writes, the lock on past days and the evidence (sealed days, mark
events) of docs/specs/2026-11-17-programmes.md §4 to §8."""

import hashlib
import json
import logging
import sqlite3
import time
from collections.abc import Callable, Collection, Container, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, timedelta, tzinfo
from decimal import Decimal
from typing import Any, Literal, NamedTuple, NotRequired, TypedDict, cast
from zoneinfo import ZoneInfo

from .config import DEFAULT_TIMEZONE
from .db import need_transaction, reading, transaction
from .item_sections import normalise_item_sections, with_old_keys
from .programme import (
    MAX_ACTIVITIES,
    MAX_SPAN,
    Activity,
    Programme,
    ProgrammeError,
    ProgrammeInvalid,
    check_programme,
    parse_programme,
    resolve,
    whole_in,
)
from .programme_replay import (
    END_PROGRAMME,
    MAX_START_WEEKS,
    REOPEN_PROGRAMME,
    ActivityDay,
    Change,
    DayPlan,
    Preview,
    Replay,
    Run,
    WeekPlan,
    confirm_token,
    day_from_json,
    day_to_json,
    latest_day,
    most_at_once,
    preview_change,
    replay,
    rev_of,
    start_run,
    too_late,
    week_days,
    week_goal,
    week_items,
)
from .types import SECTION_TYPES, TYPES, PickKey, TypeId
from .validate import (
    COUNT_BITS,
    DEFAULT_REST_COLOUR,
    DEFAULT_REST_LOOK,
    DEFAULT_WEEK_TITLE,
    DEFAULT_WEEK_VIEW,
    EXPORT_FORMAT,
    EXPORT_VERSION,
    MAX_PLAN_ITEMS,
    MAX_REASON,
    MAX_TRACKER_NAME,
    MAX_TRACKERS,
    MEASURED_KINDS,
    SECTIONS,
    WEEKDAYS,
    Conversation,
    CountLog,
    Counts,
    Days,
    Details,
    DetailsByItem,
    DetailsMap,
    ExportData,
    ImportData,
    Invalid,
    Item,
    Log,
    Mark,
    MarkEventFile,
    PlanDays,
    PlanDaysByWeek,
    Plans,
    PlanTooLong,
    Portable,
    ProgrammeFile,
    RestLog,
    RunChangeFile,
    RunFile,
    SectionData,
    Tracked,
    Tracker,
    TrackerChanges,
    TrackerColour,
    TrackerInfo,
    Turn,
    Weekday,
    WeekDetails,
    check_day,
    check_plan_days,
    day_items,
    days_to_masks,
    default_items,
    details_fit,
    details_source,
    encode_details,
    encode_plan_days,
    first_week,
    is_date,
    is_group_layout,
    is_press_animation,
    is_recommended_colour,
    is_rest_colour,
    is_rest_look,
    is_section_look,
    is_text_size,
    is_today_border,
    is_today_width,
    is_tracker_colour,
    is_week_title,
    is_week_view,
    is_wheel_clicks,
    keep_counted,
    keep_measures,
    keep_per_day,
    keeps_count,
    masks_to_days,
    merge_conversations,
    merge_counts,
    merge_settings,
    merge_summary,
    monday_key,
    normalise_details,
    normalise_kind_items,
    normalise_plan_days,
    normalise_portable,
    normalise_reason,
    pack_counts,
    plan_source,
    unpack_counts,
)
from .values import BLANK, parse_json
from .work import plain_activities, plain_weeks, work_for_weeks, work_json

log = logging.getLogger(__name__)

#: What a tick row counts towards the quota: its key and masks, roughly, with the index's share.
TICK_BYTES = 64
#: What a rest row counts (K222): its key and mask, as for a tick.
REST_BYTES = 64
#: What a plan row and an item's details row count besides their JSON (K467), as for a tick.
PLAN_BYTES = 64
DETAILS_BYTES = 64
#: What an Ask conversation or turn row counts besides its text: its key and times, as for a tick.
CONVERSATION_BYTES = 64
TURN_BYTES = 64
#: What a programme run's row, a log entry, a sealed day or a mark event counts besides its JSON
#: and text: its key, dates, times and flags, as for a tick.
RUN_ROW_BYTES = 64


class QuotaExceeded(Exception):
    """A write would take the user over their quota (docs/api.md §3); nothing was changed."""


class DetailsTooLarge(Exception):
    """A details document over MAX_DETAILS_BYTES as stored; nothing was changed."""


class NoTracker(Invalid):
    """A write names a tracker id the user doesn't have; nothing was changed. REST answers it
    `400 invalid`, as it answered a section outside the fixed three."""


class TrackerExists(Exception):
    """A create names an id the user has, for a tracker of another kind; nothing was changed."""


class TooManyTrackers(Exception):
    """A create would take the user past MAX_TRACKERS; nothing was changed."""


#: What a run reads as today: before its start, running, the programme paused, or ended.
type RunStatus = Literal["upcoming", "running", "paused", "ended"]
# The log rows End programme and a re-open write (`END_PROGRAMME`, `REOPEN_PROGRAMME`) are no
# change type. The replay passes an end by unless a re-open follows it (K165); both are in the log
# (P5) and in the log's `rev`.
#: The source of a change or a mark made in the web app. An agent's connection passes its own.
APP = "app"
_DAY = timedelta(days=1)


class ProgrammeTracker(Exception):
    """A generic plan write names a programme tracker, whose plans only the engine writes
    (§11.1); nothing was changed. REST answers it 409 `programme-tracker`."""


class LockedDay(Exception):
    """A mark on a programme tracker's day before yesterday (§8, S6), or from a caller that gave
    no today, so the lock fails closed; nothing was changed. REST answers it 409 `locked-day`."""

    def __init__(self, day: date) -> None:
        super().__init__(day.isoformat())
        self.day = day


class RunEnded(Exception):
    """A change, or a second end, for a run End programme has ended; nothing was changed."""


class CantReopen(Exception):
    """A re-open of a run End programme didn't stop part way (K165): one still going, with no
    end (`finished` False), or one that ran to its last Sunday, was ended before it started, or
    was ended by a restart, whose new run replaces it (`finished` True, and `restarted` True for
    the last, K167). Nothing was changed."""

    def __init__(self, *, finished: bool, restarted: bool = False) -> None:
        super().__init__("restarted" if restarted else "finished" if finished else "going")
        self.finished = finished
        self.restarted = restarted


class RunUnreadable(Exception):
    """A stored run whose document, log or replay fails to read (an engine change since, or a
    bad row). It never takes another tracker down: the state leaves its summary out and logs it,
    and REST answers its own routes 500 `run-unreadable`."""

    def __init__(self, tracker_id: str) -> None:
        super().__init__(tracker_id)
        self.tracker_id = tracker_id


class StaleRun(Exception):
    """A confirmed change whose `rev` isn't its preview's token on the log as it is now: the log
    changed since, or the change, its from day or its reason isn't the one previewed. Nothing was
    changed. `preview` is the change sent, previewed against the log as it is (§7.3). A confirmed
    End programme from an agent (`end_run` with `previewed`) raises it too, with End programme's
    preview."""

    def __init__(self, preview: dict[str, Any]) -> None:
        super().__init__("stale")
        self.preview = preview


@dataclass(frozen=True)
class When:
    """Now in Unix seconds, and the server's time zone (`config.timezone`). Today, the lock and
    the hand-edit markers follow them (spec §2)."""

    now: int
    zone: tzinfo

    @property
    def today(self) -> date:
        return self.local(self.now).date()

    def local(self, t: int) -> datetime:
        return datetime.fromtimestamp(t, self.zone)


@dataclass(frozen=True)
class TrackerRun:
    """A programme tracker and its run, as `run_json` gives it."""

    tracker: Tracker
    run: dict[str, Any]


def usage(conn: sqlite3.Connection, user_id: int) -> int:
    """The bytes of the user's plans' JSON, their day values' included (F18), and of their item
    details' and library programmes' JSON, plus PLAN_BYTES per plan row, DETAILS_BYTES per
    details row, TICK_BYTES per tick row and REST_BYTES per rest row (K218); for the programme
    runs, the bytes of each run's document and parameters, each log entry's change and reason,
    and each sealed day's JSON, plus RUN_ROW_BYTES for each of those rows and each mark event;
    and for Ask's history the bytes of each title, question and answer, plus CONVERSATION_BYTES
    and TURN_BYTES for each row.

    The runs' evidence counts like any data, so a full account refuses a start, a change or a
    library save; sealing and marks never check it (P1)."""
    stored = conn.execute(
        "SELECT"
        " (SELECT coalesce(sum(length(CAST(items_json AS BLOB))"
        "  + coalesce(length(CAST(days_json AS BLOB)), 0) + :plan), 0)"
        "  FROM plans WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(details_json AS BLOB)) + :details), 0)"
        "  FROM item_details WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(doc_json AS BLOB))), 0)"
        "  FROM programmes WHERE user_id = :user)",
        {"user": user_id, "plan": PLAN_BYTES, "details": DETAILS_BYTES},
    ).fetchone()[0]
    runs = conn.execute(
        "SELECT"
        " (SELECT coalesce(sum(length(CAST(doc_json AS BLOB)) + length(CAST(params_json AS BLOB))"
        "  + :row), 0) FROM programme_runs WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(change_json AS BLOB)) + length(CAST(reason AS BLOB))"
        "  + :row), 0) FROM run_changes WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(items_json AS BLOB)) + :row), 0)"
        "  FROM programme_days WHERE user_id = :user)"
        " + (SELECT :row * count(*) FROM mark_events WHERE user_id = :user)",
        {"user": user_id, "row": RUN_ROW_BYTES},
    ).fetchone()[0]
    ticks, rests = conn.execute(
        "SELECT (SELECT count(*) FROM ticks WHERE user_id = :user),"
        " (SELECT count(*) FROM rest_days WHERE user_id = :user)",
        {"user": user_id},
    ).fetchone()
    titles, conversations = conn.execute(
        "SELECT coalesce(sum(length(CAST(title AS BLOB))), 0), count(*)"
        " FROM ask_conversations WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    texts, turns = conn.execute(
        "SELECT coalesce(sum(length(CAST(question AS BLOB)) + length(CAST(answer AS BLOB))), 0),"
        " count(*) FROM ask_turns WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    return (
        int(stored)
        + int(runs)
        + TICK_BYTES * int(ticks)
        + REST_BYTES * int(rests)
        + int(titles)
        + CONVERSATION_BYTES * int(conversations)
        + int(texts)
        + TURN_BYTES * int(turns)
    )


def turn_bytes(turn: Turn) -> int:
    return TURN_BYTES + len(turn["question"].encode()) + len(turn["answer"].encode())


def _check_growth(before: int, after: int, quota: int) -> None:
    # Level or shrinking writes always pass, so a full account can still trim itself.
    if after > before and after > quota:
        raise QuotaExceeded


class ImportResult(TypedDict):
    #: Trackers the file added.
    trackers: int
    weeks: int
    ticks: int
    details: int
    settings: bool
    conversations: int
    #: Rest days the file added (K218): present only when the file carries any.
    rest: NotRequired[int]
    #: Library programmes and runs the file added: present only when the file carries a list.
    programmes: NotRequired[int]
    runs: NotRequired[int]


@dataclass(frozen=True)
class PlanSaved:
    rev: int


@dataclass(frozen=True)
class PlanConflict:
    #: The server's copy; None when the server has no plan for the week.
    items: list[Item] | None
    rev: int
    #: The server's day values for the week, `{}` for none (and for no plan).
    days: PlanDays = field(default_factory=dict)


@dataclass(frozen=True)
class PinnedRow:
    """A row an edit wrote to a neighbouring week so that week keeps what it showed (a pin)."""

    details: Details
    rev: int


@dataclass(frozen=True)
class DetailsSaved:
    rev: int
    #: The pins the write added, by week (`put_details` with `pin`); none without.
    pins: dict[str, PinnedRow] = field(default_factory=dict)


@dataclass(frozen=True)
class DetailsConflict:
    #: The server's copy (`{}` once cleared); None when the item has never had details.
    details: Details | None
    rev: int


# --- trackers (spec §1 to §3) ---------------------------------------------------------------------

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


def _next_position(conn: sqlite3.Connection, user_id: int) -> int:
    row = conn.execute(
        "SELECT coalesce(max(position) + 1, 0) FROM trackers WHERE user_id = ?", (user_id,)
    ).fetchone()
    return int(row[0])


def _insert_tracker(conn: sqlite3.Connection, user_id: int, t: TrackerInfo) -> None:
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
            "position": _next_position(conn, user_id),
            "dailyTarget": TYPES[kind].daily_target,
            "startWeek": week,
            "endWeek": None,
            "rev": 1,
        }
        _insert_tracker(conn, user_id, tracker)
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


def end_tracker(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, week: str, when: When | None = None
) -> Tracker | None:
    """Delete tracker (K122): end it from the week whose Monday is `week`, so it shows in no week
    from it on. Its plans, marks and details stay, and earlier weeks still show it. An ended
    tracker keeps its earlier end: ending never brings a week back. None when the user has no
    such tracker.

    A programme tracker's run ends instead (`end_run`, spec §4) from that Monday or today,
    whichever is later, so its locked days stay in view; one ended before stays as it is. That
    needs `when`: without it, ProgrammeTracker."""
    if has_run(conn, user_id, tracker_id):
        if when is None:
            raise ProgrammeTracker
        on = max(date.fromisoformat(week), when.today)
        try:
            ended = end_run(conn, user_id, tracker_id, on.isoformat(), when=when)
        except RunEnded:
            return load_tracker(conn, user_id, tracker_id)
        assert ended is not None  # it has a run
        return ended.tracker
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


def stored_items(items_json: str) -> list[Item]:
    """A stored plan's items. A plan written before item details still holds its items' notes
    until it is next written; they are the item's details now (migration 7, D3), so they are
    left out here and nothing reads them from the plan."""
    items: list[Any] = json.loads(items_json)
    return [
        {k: v for k, v in item.items() if k != "notes"} if isinstance(item, dict) else item
        for item in items
    ]


def load_details(conn: sqlite3.Connection, user_id: int, section: str) -> DetailsMap:
    """A tracker's item details by item id, then week: every row, cleared (`{}`) ones too, since
    a cleared week is that week's own (D2)."""
    out: DetailsMap = {}
    for r in conn.execute(
        "SELECT item_id, week, details_json FROM item_details"
        " WHERE user_id = ? AND section = ? ORDER BY item_id, week",
        (user_id, section),
    ):
        out.setdefault(r["item_id"], {})[r["week"]] = json.loads(r["details_json"])
    return out


def details_in(rows: DetailsMap, week: str) -> DetailsByItem:
    """Each item's details as `week` shows them (`details_source`), leaving out items
    that show none: the shape of a version 6 file and of the state's older keys (D8)."""
    out: DetailsByItem = {}
    for item_id, weeks in rows.items():
        source = details_source(weeks, week)
        if source is not None and weeks[source]:
            out[item_id] = weeks[source]
    return out


def this_week(when: When) -> str:
    """The Monday of `when`'s today, as a week key."""
    return _monday(when.today).isoformat()


def recommended_days_of(details: DetailsByItem, item_id: str) -> list[Weekday]:
    """An item's recommended days (K415) from its section's details as one week shows them, in
    week order; [] for none."""
    return details.get(item_id, {}).get("recommendedDays", [])


def notes_of(details: DetailsByItem, item_id: str) -> str:
    """An item's notes from its section's details as one week shows them; "" for none."""
    return details.get(item_id, {}).get("notes", "")


def _load_plans(conn: sqlite3.Connection, user_id: int, section: str) -> Plans:
    return {
        r["week"]: stored_items(r["items_json"])
        for r in conn.execute(
            "SELECT week, items_json FROM plans WHERE user_id = ? AND section = ? ORDER BY week",
            (user_id, section),
        )
    }


def load_plan_days(
    conn: sqlite3.Connection, user_id: int, section: str, kind: TypeId, plans: Plans
) -> PlanDaysByWeek:
    """A tracker's day values by week, each week with any, read against its items in `plans` (the
    tracker's, as `_load_plans` gives them) by `normalise_plan_days`: a value for an item the week
    no longer has, or one now equal to the item's own, is not read. Code from before day values
    writes a plan's items alone, so after a rollback the column may hold such values."""
    out: PlanDaysByWeek = {}
    for r in conn.execute(
        "SELECT week, days_json FROM plans WHERE user_id = ? AND section = ?"
        " AND days_json IS NOT NULL ORDER BY week",
        (user_id, section),
    ):
        days = normalise_plan_days(kind, plans.get(r["week"], []), parse_json(r["days_json"]))
        if days:
            out[r["week"]] = days
    return out


def _week_days(row: sqlite3.Row | None, kind: TypeId, items: list[Item] | None) -> PlanDays:
    """One stored plan row's day values read against `items`; `{}` for none or no row."""
    if row is None or row["days_json"] is None or items is None:
        return {}
    return normalise_plan_days(kind, items, parse_json(row["days_json"]))


class OwnPlan(NamedTuple):
    """A week's own plan: its items, its revision and its day values."""

    items: list[Item]
    rev: int
    days: PlanDays


def load_own_plan(
    conn: sqlite3.Connection, user_id: int, section: str, kind: TypeId, week: str
) -> OwnPlan | None:
    """The week's own plan, None for a week without one. It is read in one statement, so its
    items, rev and day values always agree."""
    row = conn.execute(
        "SELECT items_json, rev, days_json FROM plans"
        " WHERE user_id = ? AND section = ? AND week = ?",
        (user_id, section, week),
    ).fetchone()
    if row is None:
        return None
    items = stored_items(row["items_json"])
    return OwnPlan(items, row["rev"], _week_days(row, kind, items))


def load_week_days(
    conn: sqlite3.Connection, user_id: int, section: str, kind: TypeId, week: str
) -> PlanDays:
    """One week's own day values, read against its own plan's items: `{}` for a week with none,
    and for a week without a plan of its own, which shows another week's plan all week."""
    row = conn.execute(
        "SELECT items_json, days_json FROM plans WHERE user_id = ? AND section = ? AND week = ?",
        (user_id, section, week),
    ).fetchone()
    return {} if row is None else _week_days(row, kind, stored_items(row["items_json"]))


def load_tracked(conn: sqlite3.Connection, user_id: int, section: str, week: str) -> Tracked:
    """A tracker's plans, log, counted sets, rest days and item details, by its id (the stored
    `section`). The details are as `week` shows them (`details_in`), the caller's week, such as
    `config.this_week()`; `load_details` has every week's rows."""
    return {
        "plans": _load_plans(conn, user_id, section),
        "log": load_log(conn, user_id, section),
        "counts": load_counts(conn, user_id, section),
        "details": details_in(load_details(conn, user_id, section), week),
        "rest": load_rest(conn, user_id, section),
    }


def load_rest(conn: sqlite3.Connection, user_id: int, section: str) -> RestLog:
    """A tracker's rest days (K218): each Monday with any to its mask, Monday in bit 0."""
    return {
        r["week"]: r["days"]
        for r in conn.execute(
            "SELECT week, days FROM rest_days WHERE user_id = ? AND section = ? AND days != 0"
            " ORDER BY week",
            (user_id, section),
        )
    }


def load_settings(conn: sqlite3.Connection, user_id: int) -> Portable | None:
    row = conn.execute(
        "SELECT accent, daily_pick, food_pick, goals, limits, daily_goal, week_title,"
        " press_animation, rest_look, rest_colour, week_view, shade_weeks, section_look,"
        " icon_names, name_title, today_border, today_fill, name_size, sidebar_size,"
        " item_sections, group_layout, ui_size, recommended_colour, wheel_clicks, today_width"
        " FROM settings"
        " WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        return None
    settings: Portable = {
        "accent": row["accent"],
        "dailyPick": row["daily_pick"],
        "foodPick": row["food_pick"],
        "goals": row["goals"],
        "limits": row["limits"],
        "dailyGoal": bool(row["daily_goal"]),
        "weekTitle": row["week_title"],
        # The columns have no CHECK (K222): a value this version doesn't know reads as the default.
        "restLook": row["rest_look"] if is_rest_look(row["rest_look"]) else DEFAULT_REST_LOOK,
        "restColour": (
            row["rest_colour"] if is_rest_colour(row["rest_colour"]) else DEFAULT_REST_COLOUR
        ),
        # The column's CHECK takes the three views only, as `week_title`'s takes its two.
        "weekView": row["week_view"],
    }
    # NULL is not set: the key is left out, which the app reads as off.
    if row["shade_weeks"] is not None:
        settings["shadeWeeks"] = bool(row["shade_weeks"])
    # NULL is not set: the key is left out, which the app reads as tiles.
    if row["section_look"] is not None:
        settings["sectionLook"] = row["section_look"]
    # NULL is not set: the key is left out, which the app reads as the name line (K407).
    if row["group_layout"] is not None:
        settings["groupLayout"] = row["group_layout"]
    # NULL is not set: the key is left out, which the app reads as off (icons only).
    if row["icon_names"] is not None:
        settings["iconNames"] = bool(row["icon_names"])
    # The header experiment (K350, K352, K353) the same way: NULL is off, None and off. The
    # border's column has no CHECK (K222), so a value this version doesn't know is not set.
    if row["name_title"] is not None:
        settings["nameTitle"] = bool(row["name_title"])
    if is_today_border(row["today_border"]):
        settings["todayBorder"] = row["today_border"]
    # Recommended days' colour (K416) the same way: NULL is Violet, the app's own default.
    if is_recommended_colour(row["recommended_colour"]):
        settings["recommendedColour"] = row["recommended_colour"]
    if row["today_fill"] is not None:
        settings["todayFill"] = bool(row["today_fill"])
    # The text sizes (K391): NULL, or a size this version doesn't take, is not set.
    if is_text_size(row["name_size"]):
        settings["nameSize"] = row["name_size"]
    if is_text_size(row["sidebar_size"]):
        settings["sidebarSize"] = row["sidebar_size"]
    # The interface's size (K410) the same way.
    if is_text_size(row["ui_size"]):
        settings["uiSize"] = row["ui_size"]
    # The wheel's clicks (K420) the same way.
    if is_wheel_clicks(row["wheel_clicks"]):
        settings["wheelClicks"] = row["wheel_clicks"]
    # NULL is not set, and so is a width this version doesn't know (K440).
    if is_today_width(row["today_width"]):
        settings["todayWidth"] = row["today_width"]
    # NULL is unpicked (K206): the key is left out, so each device chooses by reduced motion.
    if is_press_animation(row["press_animation"]):
        settings["pressAnimation"] = row["press_animation"]
    # Normalised on the way out too, so a type this version's registry lacks drops (P29).
    stored = row["item_sections"]
    item_sections = normalise_item_sections(parse_json(stored) if stored is not None else None)
    if item_sections:
        settings["itemSections"] = item_sections
    return settings


def _revs(
    conn: sqlite3.Connection, user_id: int, section: str
) -> tuple[dict[str, int], dict[str, dict[str, int]]]:
    """A tracker's plans' revisions by week, and its details' by item id, then week (cleared
    ones too)."""
    key = (user_id, section)
    revs = {
        r["week"]: r["rev"]
        for r in conn.execute("SELECT week, rev FROM plans WHERE user_id = ? AND section = ?", key)
    }
    detail_revs: dict[str, dict[str, int]] = {}
    for r in conn.execute(
        "SELECT item_id, week, rev FROM item_details WHERE user_id = ? AND section = ?"
        " ORDER BY item_id, week",
        key,
    ):
        detail_revs.setdefault(r["item_id"], {})[r["week"]] = r["rev"]
    return revs, detail_revs


def state(conn: sqlite3.Connection, user_id: int, when: When | None = None) -> dict[str, Any]:
    """Everything the client renders: the trackers, ended ones included; per tracker id its plans,
    log and plan revisions by week (`sections`, with `counts` when a day has counted sets,
    K198, `rest`, its rest days by Monday, K218, and `days`, its plans' day values by week, when
    a week has any), its item details by item id and week
    (`detailsByWeek`, cleared weeks included) and their revisions (`detailRevsByWeek`); settings;
    `today` in the server's time zone, which the app locks past days by (programmes spec §8); and
    each programme run's summary by its tracker's id (`runs`, `run_summaries`), every run sealed
    up to yesterday first. `when` defaults to the system clock in the default time zone; the
    API passes its own.

    For a tab on older code (D8), `details` holds each item's details as today's week shows them
    (`details_in`), and `detailRevs` the revision of each item's own row in today's week, 0 for an
    item with rows in other weeks only: what `PUT /api/details/{section}/{item}` compares. The
    first three trackers' data also goes under the keys of version 5 (`exercise`, `cardio`,
    `diet`, each `{plans, log, details, revs, detailRevs}`), and an arrangement of the strength
    kind's pages under its old key too, so a tab still running that code keeps working.

    Everything but the runs is read at one moment (`reading`), so a document always comes with its
    own revision. The runs are read before it, since the day's first read of them writes; a change
    between the two shows in the runs at the next read."""
    when = when or When(int(time.time()), ZoneInfo(DEFAULT_TIMEZONE))
    week = this_week(when)
    runs = run_summaries(conn, user_id, when)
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
            revs, detail_revs = _revs(conn, user_id, tracker_id)
            plans = _load_plans(conn, user_id, tracker_id)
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


def put_plan(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    week: str,
    raw_items: list[Any],
    rev: int,
    *,
    quota: int,
    raw_days: Mapping[str, object] | None = None,
) -> PlanSaved | PlanConflict:
    """Store a week's plan as a client sent it, if `rev` is current. A stale `rev` conflicts
    unless the items match, and the day values too when they are sent. An item with no `measure`
    key keeps its saved one, since a tab on code from before measures sends none (K427)."""
    with transaction(conn):
        return put_plan_locked(
            conn,
            user_id,
            section,
            week,
            raw_items,
            rev,
            quota=quota,
            raw_days=raw_days,
            from_client=True,
        )


def _plan_bytes(items_json: str, days_json: str | None) -> int:
    """A plan row's share of the quota: its items' JSON, its day values' and PLAN_BYTES."""
    days = 0 if days_json is None else len(days_json.encode())
    return PLAN_BYTES + len(items_json.encode()) + days


def put_plan_locked(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    week: str,
    raw_items: list[Any],
    rev: int,
    *,
    quota: int,
    raw_days: Mapping[str, object] | None = None,
    from_client: bool = False,
) -> PlanSaved | PlanConflict:
    """`put_plan` for a caller already inside `transaction`, so that one transaction can hold
    more writes (edits.py: a plan and an item's notes). The items are validated by the tracker's
    kind; NoTracker when the user has no tracker `section`, and ProgrammeTracker for a programme
    tracker, whose plans only its run writes (programmes spec §11.1), at any week and any rev.
    Every generic plan write comes through here: REST's PUT, and the MCP's edits.

    `raw_days` is the week's day values as sent (docs/api.md §3, Day values), read against the
    items by `check_plan_days`, which raises PlanDaysInvalid before anything is read or written.
    Sent, they replace the saved ones; None (left out, as an older tab and the MCP's edits send
    a week) keeps the saved ones, read again against the new items, so an item the write removes
    loses its day values (D4, F9). A stale `rev` with the stored items is no conflict only when
    the day values sent, if any, are the stored ones too (F10); a conflict carries the stored
    ones. Only a write that saves checks the quota, day values included (F18).

    `from_client` is a write from the app (`put_plan`), which may be a tab on older code: a food
    or a habit with no `measure` key keeps the measure, number a day and unit the week shows for
    it (`keep_measures`, K427), and its saved numbers by day when `raw_days` is sent. Everything
    after reads the kept items, the conflict's comparison included. The MCP's edits send whole
    items, where no `measure` is yes or no."""
    need_transaction(conn)
    kind = tracker_kind(conn, user_id, section)
    if has_run(conn, user_id, section):
        raise ProgrammeTracker
    if from_client and kind in MEASURED_KINDS:
        shown, shown_days = _shown_plan(conn, user_id, section, kind, week)
        raw_items, kept = keep_measures(kind, raw_items, shown)
        if raw_days is not None:
            raw_days = keep_per_day(raw_days, shown_days, kept)
    items = normalise_kind_items(kind, raw_items)
    if len(items) > MAX_PLAN_ITEMS:
        shown, _ = _shown_plan(conn, user_id, section, kind, week)
        if len(items) > len(shown):
            raise PlanTooLong
    sent_days = None if raw_days is None else check_plan_days(kind, items, raw_days)
    encoded = json.dumps(items)
    row = conn.execute(
        "SELECT items_json, days_json, rev FROM plans"
        " WHERE user_id = ? AND section = ? AND week = ?",
        (user_id, section, week),
    ).fetchone()
    current = 0 if row is None else int(row["rev"])
    if rev == current:
        days = sent_days if sent_days is not None else _week_days(row, kind, items)
        days_encoded = encode_plan_days(days)
        before = usage(conn, user_id)
        old_size = 0 if row is None else _plan_bytes(row["items_json"], row["days_json"])
        _check_growth(before, before - old_size + _plan_bytes(encoded, days_encoded), quota)
        conn.execute(
            "INSERT INTO plans (user_id, section, week, items_json, days_json, rev)"
            " VALUES (?, ?, ?, ?, ?, ?)"
            " ON CONFLICT (user_id, section, week) DO UPDATE SET"
            " items_json = excluded.items_json, days_json = excluded.days_json,"
            " rev = excluded.rev",
            (user_id, section, week, encoded, days_encoded, current + 1),
        )
        return PlanSaved(current + 1)
    stored = None if row is None else stored_items(row["items_json"])
    stored_days = _week_days(row, kind, stored)
    # Two devices creating the same carried-forward week send identical items: not a conflict.
    # Day values sent must match too, or the write would lose the other device's (F10).
    if stored is not None and stored == items and sent_days in (None, stored_days):
        return PlanSaved(current)
    return PlanConflict(stored, current, stored_days)


def put_details(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    item_id: str,
    raw: dict[str, Any],
    rev: int,
    *,
    quota: int,
    week: str,
    pin: bool = False,
    current_week: str | None = None,
) -> DetailsSaved | DetailsConflict:
    """Store an item's details for `week`, a Monday, if `rev` is that week's own row's, by
    put_plan's rules: a stale `rev` conflicts unless the week's stored document already equals
    the sent one after validation. A week without a row of its own reads one by
    `details_source`. An empty document is stored too, so
    the revision keeps counting and a device holding an older one conflicts. Raises
    DetailsTooLarge for a document over MAX_DETAILS_BYTES, QuotaExceeded past the quota, and
    NoTracker when the user has no tracker `section`.

    A document without a `recommendedDays` key comes from a tab on code older than K415, which
    drops the days it read: the write keeps the days the week shows. An empty list clears them.

    With `pin` (the app's edits, K194), a write that saves also writes, in the same transaction,
    the pins that keep the other weeks as they showed (`_pin_neighbours`), from the server's rows
    before the edit and by `current_week`: the week the edit was made in as the device showed
    it, or the server's (`config.this_week()`) when the device didn't say (K195); they are in
    the result. Pinning here rather than in the browser keeps a device with a stale cache
    from pinning a week with an old note that hides a newer one (JOH-9). A conflict, or a stale
    write of the stored document, saves nothing and pins nothing. Without `pin`, only the week's
    row is written, as an older tab expects."""
    if pin and current_week is None:
        raise ValueError("pinning needs the server's current_week")
    with transaction(conn):
        tracker_kind(conn, user_id, section)
        row = _details_row(conn, user_id, section, item_id, week)
        rows = _item_rows(conn, user_id, section, item_id)
        if "recommendedDays" not in raw:
            shown = details_in({item_id: rows}, week).get(item_id, {})
            raw = {**raw, "recommendedDays": shown.get("recommendedDays")}
        details = normalise_details(raw)
        assert details is not None  # `raw` is an object
        if not details_fit(details):
            raise DetailsTooLarge
        current = 0 if row is None else int(row["rev"])
        if rev == current:
            pins: dict[str, PinnedRow] = {}
            if pin:
                pins = _pin_neighbours(
                    conn, user_id, section, item_id, week, rows, quota, current_week
                )
            saved = _write_details(conn, user_id, section, item_id, week, details, row, quota)
            return DetailsSaved(saved, pins)
        stored: Details | None = None if row is None else json.loads(row["details_json"])
        if stored is not None and stored == details:
            return DetailsSaved(current)
        return DetailsConflict(stored, current)


def _item_rows(conn: sqlite3.Connection, user_id: int, section: str, item_id: str) -> WeekDetails:
    """Every row of one item's details, by week, cleared ones too."""
    return {
        r["week"]: json.loads(r["details_json"])
        for r in conn.execute(
            "SELECT week, details_json FROM item_details"
            " WHERE user_id = ? AND section = ? AND item_id = ?",
            (user_id, section, item_id),
        )
    }


def _pin_neighbours(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    item_id: str,
    week: str,
    rows: WeekDetails,
    quota: int,
    current_week: str | None,
) -> dict[str, PinnedRow]:
    """Write the pins an edit of `week` needs (K194), each with what its week showed in `rows`,
    the item's rows before the edit (`{}` when it had none), inside the caller's transaction:

    - the week before, when no row is earlier than `week`: the earliest-row fallback would
      otherwise carry the edit to every earlier week;
    - the week after, when `week` is before `current_week` and the week after has no row of its
      own, so an edit on an earlier week changes only that week. None pins nothing after.

    The app's `editWeek` (src/lib/weekDetails.ts) is the same rule, for display until the
    server's reply arrives. Neither week has a row, so each pin is a new one. The pins written,
    by week; QuotaExceeded when one doesn't fit."""
    weeks: list[str] = []
    if all(w >= week for w in rows):  # none earlier, or none at all: it showed {}
        weeks.append(_weeks_from(week, -1))
    after = _weeks_from(week, 1)
    if current_week is not None and week < current_week and after not in rows:
        weeks.append(after)
    pins: dict[str, PinnedRow] = {}
    for w in weeks:
        shown = details_in({item_id: rows}, w).get(item_id, {})
        rev = _write_details(conn, user_id, section, item_id, w, shown, None, quota)
        pins[w] = PinnedRow(shown, rev)
    return pins


def _weeks_from(week: str, weeks: int) -> str:
    """The Monday `weeks` weeks from `week`'s."""
    return (date.fromisoformat(week) + timedelta(weeks=weeks)).isoformat()


def set_details_locked(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    item_id: str,
    *,
    week: str,
    quota: int,
    notes: str | None = None,
    recommended_days: Sequence[str] | None = None,
    pin: bool = True,
) -> Details:
    """Set an item's notes (blank text clears them), its recommended days (K415, none clears
    them) or both for `week`, keeping the rest of what that week shows: the details store's
    `setNotes` and `setRecommendedDays` (src/stores/details.ts), for a caller already inside
    `transaction`. The week's own row is written; a week without one starts from the row it
    reads (`details_source`), so the weeks after it that have no row follow it. Earlier
    weeks never change: when no row is earlier than `week`, the week before it is written with
    what it showed (a pin, `_pin_neighbours`, as `put_details` with `pin`), or the
    earliest-row fallback would carry the edit to every earlier week. A new item's details pass
    `pin` false, as the details store's `add`: no plan before it holds the item.

    The document is validated as `put_details` validates it, at the week's stored revision, so
    the write never conflicts; it moves that revision on, so a device holding the older copy gets
    a 409 on its next write and adopts this one. Returns the week's document now, and writes
    nothing when it already read so. Raises DetailsTooLarge or QuotaExceeded."""
    need_transaction(conn)
    row = _details_row(conn, user_id, section, item_id, week)
    rows = _item_rows(conn, user_id, section, item_id)
    stored: Details = details_in({item_id: rows}, week).get(item_id, {})
    raw: dict[str, object] = {**stored}
    if notes is not None:
        raw["notes"] = notes
    if recommended_days is not None:
        raw["recommendedDays"] = list(recommended_days)
    details = normalise_details(raw)
    assert details is not None  # an object
    if details == stored:
        return details
    if not details_fit(details):
        raise DetailsTooLarge
    if pin:  # the week before alone: the asker's week is the current one, with nothing after
        _pin_neighbours(conn, user_id, section, item_id, week, rows, quota, None)
    _write_details(conn, user_id, section, item_id, week, details, row, quota)
    return details


def _details_row(
    conn: sqlite3.Connection, user_id: int, section: str, item_id: str, week: str
) -> sqlite3.Row | None:
    """The week's own row of the item's details, or None."""
    row: sqlite3.Row | None = conn.execute(
        "SELECT details_json, rev FROM item_details"
        " WHERE user_id = ? AND section = ? AND item_id = ? AND week = ?",
        (user_id, section, item_id, week),
    ).fetchone()
    return row


def _write_details(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    item_id: str,
    week: str,
    details: Details,
    row: sqlite3.Row | None,
    quota: int,
) -> int:
    """Store a validated document as the week's row, over `row` (that row, read in this
    transaction) at the next revision, within the quota; the new revision."""
    encoded = encode_details(details)
    current = 0 if row is None else int(row["rev"])
    before = usage(conn, user_id)
    old_size = 0 if row is None else DETAILS_BYTES + len(row["details_json"].encode())
    size = DETAILS_BYTES + len(encoded.encode())
    _check_growth(before, before - old_size + size, quota)
    conn.execute(
        "INSERT INTO item_details (user_id, section, item_id, week, details_json, rev)"
        " VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, section, item_id, week)"
        " DO UPDATE SET details_json = excluded.details_json, rev = excluded.rev",
        (user_id, section, item_id, week, encoded, current + 1),
    )
    return current + 1


class Tick(NamedTuple):
    """One item's week after a tick: its seven marks and its seven counted sets (K198)."""

    days: Days
    counts: Counts


def _week_item(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    kind: TypeId,
    week: str,
    day: int,
    item_id: str,
) -> Item | None:
    """The item as the plan `week` shows has it on `day` (`_shown_plan`, and `day_items` with the
    week's own day values, D6), or None when that plan lacks it or nothing is planned (the
    defaults have no sets)."""
    items, days = _shown_plan(conn, user_id, section, kind, week)
    return next((it for it in day_items(items, days, day) if it["id"] == item_id), None)


def _shown_plan(
    conn: sqlite3.Connection, user_id: int, section: str, kind: TypeId, week: str
) -> tuple[list[Item], PlanDays]:
    """The plan `week` shows, by `plan_source`'s rule read in SQL, and the week's own day values:
    a week carried forward has none. Nothing planned is no items, not the defaults."""
    row = (
        conn.execute(
            "SELECT week, items_json, days_json FROM plans"
            " WHERE user_id = ? AND section = ? AND week <= ? ORDER BY week DESC LIMIT 1",
            (user_id, section, week),
        ).fetchone()
        or conn.execute(
            "SELECT week, items_json, days_json FROM plans WHERE user_id = ? AND section = ?"
            " ORDER BY week LIMIT 1",
            (user_id, section),
        ).fetchone()
    )
    if row is None:
        return [], {}
    items = stored_items(row["items_json"])
    return items, _week_days(row, kind, items) if row["week"] == week else {}


def set_tick(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    week: str,
    item_id: str,
    day: int,
    mark: Mark | None,
    *,
    quota: int,
    when: When | None = None,
    source: str = APP,
    sets: int = 0,
) -> Tick:
    """Set or clear one day's mark for one item in one upsert; returns the item's seven marks
    and seven counts.

    `sets` is the day's counted sets (K198), 1 to 20 beside a mark, or 0 for none. It replaces
    the day's count, so a tick without one clears it, and clearing the mark clears it too. It is
    kept only on an item that counts on that day in the plan the week shows (`counted_sets`, by
    the day's own sets, D6, or a food's or habit's number a day, K424), and on a
    run only from 1 to 4, its recovery days + 1 (`keeps_count`, K238-K241): on any other item,
    or above that on a run, the mark is saved and the count dropped (JOH-15).

    Only a tick that adds a row can exceed the quota, so only that case pays for the check.
    NoTracker when the user has no tracker `section`.

    On a programme tracker the day must be today or later, or yesterday, which is recorded as
    late (programmes spec §8, S6); an earlier one raises LockedDay, as does any day when `when`
    is None, so a caller that doesn't say what today is can't get past the lock. Each mark there
    also goes into `mark_events`, with `source` (`app`, or an agent's connection), whatever the
    quota. Invalid for a week that is no date. An ordinary tracker takes any day, as before.
    """
    bit = 1 << day
    days, partial, missed, solid, hatch = days_to_masks(
        [mark if i == day else None for i in range(7)]
    )
    key = (user_id, section, week, item_id)
    with transaction(conn):
        kind = tracker_kind(conn, user_id, section)
        count = sets if mark is not None else 0
        if count and not keeps_count(
            kind, _week_item(conn, user_id, section, kind, week, day, item_id), count
        ):
            count = 0
        counts = pack_counts([count if i == day else 0 for i in range(7)])
        on = _locked_day_check(conn, user_id, section, week, day, when)
        exists = conn.execute(
            "SELECT 1 FROM ticks WHERE user_id = ? AND section = ? AND week = ? AND item_id = ?",
            key,
        ).fetchone()
        if exists is None:
            before = usage(conn, user_id)
            _check_growth(before, before + TICK_BYTES, quota)
        # The day's bit is cleared in every mask, then set in the ones its new mark belongs to;
        # its five bits of `counts` likewise.
        row = conn.execute(
            "INSERT INTO ticks"
            " (user_id, section, week, item_id, days, partial, missed, solid, hatch, counts)"
            " VALUES (:user, :section, :week, :item, :days, :partial, :missed, :solid, :hatch,"
            " :counts)"
            " ON CONFLICT (user_id, section, week, item_id) DO UPDATE SET"
            " days = (days & ~:bit) | excluded.days,"
            " partial = (partial & ~:bit) | excluded.partial,"
            " missed = (missed & ~:bit) | excluded.missed,"
            " solid = (solid & ~:bit) | excluded.solid,"
            " hatch = (hatch & ~:bit) | excluded.hatch,"
            " counts = (counts & ~:count_bits) | excluded.counts"
            " RETURNING days, partial, missed, solid, hatch, counts",
            {
                "user": user_id,
                "section": section,
                "week": week,
                "item": item_id,
                "days": days,
                "partial": partial,
                "missed": missed,
                "solid": solid,
                "hatch": hatch,
                "bit": bit,
                "counts": counts,
                "count_bits": ((1 << COUNT_BITS) - 1) << (COUNT_BITS * day),
            },
        ).fetchone()
        if on is not None:
            assert when is not None  # checked by the lock
            late = on == when.today - timedelta(days=1)
            event: MarkEventFile = {
                "date": on.isoformat(),
                "item": item_id,
                "mark": mark,
                "enteredAt": when.now,
                "source": source,
                "late": late,
            }
            if count:
                event["sets"] = count
            _insert_mark_events(conn, user_id, section, [event])
    return Tick(
        masks_to_days(
            int(row["days"]),
            int(row["partial"]),
            int(row["missed"]),
            int(row["solid"]),
            int(row["hatch"]),
        ),
        unpack_counts(int(row["counts"])),
    )


def set_rest(
    conn: sqlite3.Connection,
    user_id: int,
    section: str,
    week: str,
    day: int,
    rest: bool,
    *,
    quota: int,
    when: When | None = None,
) -> int:
    """Make one day of one tracker's week a rest day, or clear it (K218); returns the week's
    rest mask after the write, Monday in bit 0. Setting a day already set, or clearing one
    already clear, changes nothing. A week left with no rest day loses its row.

    `week` must be a Monday (`monday_key`) and `day` 0 to 6, else Invalid. NoTracker when the
    user has no tracker `section`. On a programme tracker the day follows the marks' lock (K220,
    `_locked_day_check`): today, yesterday and any later day are open, an earlier one raises
    LockedDay, and so does any day when `when` is None. A rest day writes no mark event.

    A rest write never touches the week's plan (K220): it doesn't give the week its own plan, so
    the week goes on showing the plan it showed. Only a write that adds a row can exceed the
    quota (REST_BYTES, K222), so only that case pays for the check."""
    week, bit = monday_key(week), 1 << check_day(day)
    key = (user_id, section, week)
    with transaction(conn):
        tracker_kind(conn, user_id, section)
        _locked_day_check(conn, user_id, section, week, day, when)
        row = conn.execute(
            "SELECT days FROM rest_days WHERE user_id = ? AND section = ? AND week = ?", key
        ).fetchone()
        had: int = row["days"] if row is not None else 0
        days = had | bit if rest else had & ~bit
        if days == had:
            return days
        if row is None:
            before = usage(conn, user_id)
            _check_growth(before, before + REST_BYTES, quota)
            conn.execute("INSERT INTO rest_days VALUES (?, ?, ?, ?)", (*key, days))
        elif days:
            conn.execute(
                "UPDATE rest_days SET days = ? WHERE user_id = ? AND section = ? AND week = ?",
                (days, *key),
            )
        else:
            conn.execute(
                "DELETE FROM rest_days WHERE user_id = ? AND section = ? AND week = ?", key
            )
    return days


def _locked_day_check(
    conn: sqlite3.Connection, user_id: int, section: str, week: str, day: int, when: When | None
) -> date | None:
    """The date a mark on a programme tracker is for, once the lock lets it through; None for an
    ordinary tracker, which has no lock."""
    if not has_run(conn, user_id, section):
        return None
    try:
        on = date.fromisoformat(week) + timedelta(days=day)
    except ValueError:
        raise Invalid("week must be a date such as 2026-10-19") from None
    if when is None or on < when.today - timedelta(days=1):
        raise LockedDay(on)
    return on


def put_settings(conn: sqlite3.Connection, user_id: int, raw: dict[str, Any]) -> Portable:
    """Store the settings, and the daily targets on the `exercise` and `diet` trackers with them,
    in one transaction."""
    with transaction(conn):
        return _write_settings(conn, user_id, raw)


def _write_settings(conn: sqlite3.Connection, user_id: int, raw: dict[str, Any]) -> Portable:
    # A daily target left out is not a change: it stays as the trackers have it, whichever device
    # or agent set it last, with or without settings saved. A missing accent keeps the saved one.
    # A tab from before arranging the item page (K66) sends no itemSections, one from before My
    # goals no goals, one from before Daily goal (K85) no dailyGoal, one from before the limits
    # note (K107) no limits, and one from before the week title (K131) no weekTitle; keep the
    # saved ones rather than reset them. The app sends `itemSections: {}` for the default
    # arrangement. Goals or limits
    # that aren't a string count as not sent, and a tab never sends a note it hasn't read (F1); a
    # dailyGoal that isn't a boolean likewise (F2), and a weekTitle that isn't "dates" or
    # "number". The result always has dailyGoal, on when nothing gave one, and weekTitle, dates
    # when nothing gave one. A pressAnimation (K206) that isn't one of the choices keeps the saved
    # one too, but nothing gives it a default: unpicked stays unpicked (NULL). A restLook or
    # restColour (K218) that isn't one of its choices keeps the saved one (K222), each on its own;
    # the result always has both, Band and Green when nothing gave them. A weekView that isn't
    # one of the three views keeps the saved one too; the result always has it, Mon-Sun when
    # nothing gave one. A shadeWeeks that isn't a boolean keeps the saved one too, but nothing
    # gives it a default: unset stays unset (NULL), which reads as off. A sectionLook that isn't
    # one of the three looks keeps the saved one the same way; unset reads as tiles. A groupLayout
    # that isn't one of the two layouts keeps the saved one too; unset reads as the name line
    # (K407). An iconNames
    # that isn't a boolean keeps the saved one as shadeWeeks does; unset reads as icons only.
    # A nameTitle or todayFill that isn't a boolean, or a todayBorder that isn't one of its
    # choices, keeps the saved one the same way, each on its own; unset reads as off, None and off.
    # A recommendedColour (K416) that isn't one of its choices does too; unset reads as Violet.
    # A nameSize, sidebarSize or uiSize that isn't a whole percent in range keeps the saved one too,
    # as does a wheelClicks (K420) that isn't a whole number in range, and a todayWidth (K440) that
    # isn't one of its three.
    for tracker_id, (key, _) in TARGET_SETTINGS.items():
        if key not in raw:
            tracker = load_tracker(conn, user_id, tracker_id)
            raw = {**raw, key: None if tracker is None else tracker["dailyTarget"]}
    saved = load_settings(conn, user_id)
    if saved is not None:
        if "accent" not in raw:
            raw = {**raw, "accent": saved["accent"]}
        if not isinstance(raw.get("dailyGoal"), bool):
            raw = {**raw, "dailyGoal": saved["dailyGoal"]}
        if not is_week_title(raw.get("weekTitle")):
            raw = {**raw, "weekTitle": saved["weekTitle"]}
        if not is_press_animation(raw.get("pressAnimation")):
            raw = {**raw, "pressAnimation": saved.get("pressAnimation")}
        if not is_rest_look(raw.get("restLook")):
            raw = {**raw, "restLook": saved.get("restLook")}
        if not is_rest_colour(raw.get("restColour")):
            raw = {**raw, "restColour": saved.get("restColour")}
        if not is_week_view(raw.get("weekView")):
            raw = {**raw, "weekView": saved.get("weekView")}
        if not isinstance(raw.get("shadeWeeks"), bool):
            raw = {**raw, "shadeWeeks": saved.get("shadeWeeks")}
        if not is_section_look(raw.get("sectionLook")):
            raw = {**raw, "sectionLook": saved.get("sectionLook")}
        if not is_group_layout(raw.get("groupLayout")):
            raw = {**raw, "groupLayout": saved.get("groupLayout")}
        if not isinstance(raw.get("iconNames"), bool):
            raw = {**raw, "iconNames": saved.get("iconNames")}
        if not isinstance(raw.get("nameTitle"), bool):
            raw = {**raw, "nameTitle": saved.get("nameTitle")}
        if not is_today_border(raw.get("todayBorder")):
            raw = {**raw, "todayBorder": saved.get("todayBorder")}
        if not is_recommended_colour(raw.get("recommendedColour")):
            raw = {**raw, "recommendedColour": saved.get("recommendedColour")}
        if not isinstance(raw.get("todayFill"), bool):
            raw = {**raw, "todayFill": saved.get("todayFill")}
        if not is_text_size(raw.get("nameSize")):
            raw = {**raw, "nameSize": saved.get("nameSize")}
        if not is_text_size(raw.get("sidebarSize")):
            raw = {**raw, "sidebarSize": saved.get("sidebarSize")}
        if not is_text_size(raw.get("uiSize")):
            raw = {**raw, "uiSize": saved.get("uiSize")}
        if not is_wheel_clicks(raw.get("wheelClicks")):
            raw = {**raw, "wheelClicks": saved.get("wheelClicks")}
        if not is_today_width(raw.get("todayWidth")):
            raw = {**raw, "todayWidth": saved.get("todayWidth")}
        if "itemSections" not in raw:
            raw = {**raw, "itemSections": saved.get("itemSections", {})}
        if not isinstance(raw.get("goals"), str):
            raw = {**raw, "goals": saved["goals"]}
        if not isinstance(raw.get("limits"), str):
            raw = {**raw, "limits": saved["limits"]}
    settings = normalise_portable(raw)
    settings.setdefault("dailyGoal", True)
    settings.setdefault("weekTitle", DEFAULT_WEEK_TITLE)
    settings.setdefault("restLook", DEFAULT_REST_LOOK)
    settings.setdefault("restColour", DEFAULT_REST_COLOUR)
    settings.setdefault("weekView", DEFAULT_WEEK_VIEW)
    item_sections = settings.get("itemSections")
    conn.execute(
        "INSERT INTO settings"
        " (user_id, accent, daily_pick, food_pick, goals, limits, daily_goal, week_title,"
        " press_animation, rest_look, rest_colour, week_view, shade_weeks, section_look,"
        " icon_names, name_title, today_border, today_fill, name_size, sidebar_size,"
        " item_sections, group_layout, ui_size, recommended_colour, wheel_clicks, today_width)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        " ON CONFLICT (user_id) DO UPDATE SET accent = excluded.accent,"
        " daily_pick = excluded.daily_pick, food_pick = excluded.food_pick,"
        " goals = excluded.goals, limits = excluded.limits, daily_goal = excluded.daily_goal,"
        " week_title = excluded.week_title, press_animation = excluded.press_animation,"
        " rest_look = excluded.rest_look, rest_colour = excluded.rest_colour,"
        " week_view = excluded.week_view, shade_weeks = excluded.shade_weeks,"
        " section_look = excluded.section_look, icon_names = excluded.icon_names,"
        " name_title = excluded.name_title, today_border = excluded.today_border,"
        " today_fill = excluded.today_fill, name_size = excluded.name_size,"
        " sidebar_size = excluded.sidebar_size, item_sections = excluded.item_sections,"
        " group_layout = excluded.group_layout, ui_size = excluded.ui_size,"
        " recommended_colour = excluded.recommended_colour,"
        " wheel_clicks = excluded.wheel_clicks, today_width = excluded.today_width",
        (
            user_id,
            settings["accent"],
            settings["dailyPick"],
            settings["foodPick"],
            settings["goals"],
            settings["limits"],
            int(settings["dailyGoal"]),
            settings["weekTitle"],
            settings.get("pressAnimation"),
            settings["restLook"],
            settings["restColour"],
            settings["weekView"],
            None if "shadeWeeks" not in settings else int(settings["shadeWeeks"]),
            settings.get("sectionLook"),
            None if "iconNames" not in settings else int(settings["iconNames"]),
            None if "nameTitle" not in settings else int(settings["nameTitle"]),
            settings.get("todayBorder"),
            None if "todayFill" not in settings else int(settings["todayFill"]),
            settings.get("nameSize"),
            settings.get("sidebarSize"),
            json.dumps(item_sections, separators=(",", ":")) if item_sections else None,
            settings.get("groupLayout"),
            settings.get("uiSize"),
            settings.get("recommendedColour"),
            settings.get("wheelClicks"),
            settings.get("todayWidth"),
        ),
    )
    # The `exercise` and `diet` trackers hold the daily targets now; a tab on older code still
    # sends them here, so they move in step (spec §3). A change moves the revision on.
    for tracker_id, (key, _) in TARGET_SETTINGS.items():
        conn.execute(
            "UPDATE trackers SET daily_target = :target, rev = rev + 1"
            " WHERE user_id = :user AND id = :id AND daily_target IS NOT :target",
            {"target": settings[key], "user": user_id, "id": tracker_id},
        )
    return settings


# --- the programme library (docs/specs/2026-11-17-programmes.md §3.4, §11) -----------------------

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
        _check_growth(before, before + len(encoded.encode()), quota)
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
        _check_growth(before, before - len(row["doc_json"].encode()) + len(encoded.encode()), quota)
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


# --- the shared library (docs/specs/2026-11-19-shared-library.md) --------------------------------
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


# --- programme runs (docs/specs/2026-11-17-programmes.md §4 to §8, §11) --------------------------
#
# A run is a tracker of its programme's kind with a row in `programme_runs`: the run's own copy of
# the document, the parameters it started with and its start date. Its log (`run_changes`) is the
# source of truth (§5). Every write replays the log (`programme_replay`) and rewrites today's
# calendar week and every later one into `plans`, never an earlier one. Days up to yesterday are
# copied into `programme_days` before any write and on the first read each day (§8), and the
# replay reads those sealed days rather than its own output, so no later change or engine fix can
# rewrite what a past day planned (P1). Each activity's item id is its key, unique within the run.
#
# A week of plans holds one value per item, so the current week's row carries Sunday's values. Its
# days before today keep theirs in `programme_days`, which the run's grid reads. Its goal counts its
# days (§6.2, K163): `week_goal`, which the plans and the grid both use.


def _monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _week_after(day: date) -> str:
    """The first Monday after `day`: the week a tracker whose last day is `day` no longer shows
    in (K122)."""
    return (_monday(day) + timedelta(weeks=1)).isoformat()


def _number(n: Decimal) -> int | float:
    return int(n) if n == n.to_integral_value() else float(n)


def _iso(day: date | None) -> str | None:
    return None if day is None else day.isoformat()


def _parse_day(v: object, path: str, errors: list[ProgrammeError]) -> date | None:
    if not is_date(v):
        errors.append(ProgrammeError(path, "give a date written YYYY-MM-DD."))
        return None
    return date.fromisoformat(v)


def _parse_reason(v: object, errors: list[ProgrammeError]) -> str | None:
    if v is not None and not isinstance(v, str):
        errors.append(ProgrammeError("reason", "give the reason as text."))
        return None
    if isinstance(v, str) and len(v.strip(BLANK)) > MAX_REASON:
        errors.append(ProgrammeError("reason", f"a reason is at most {MAX_REASON} characters."))
        return None
    return normalise_reason(v)


@dataclass(frozen=True)
class _Ending:
    """End programme: the change that ended the run, its first day without the programme, and
    why; `restarted` when a restart wrote it (K164), so the new run replaces this one (K167)."""

    seq: int
    from_date: date
    reason: str | None
    restarted: bool = False


@dataclass(frozen=True)
class _Loaded:
    """A run as stored: its row, its log and its sealed days, ready to replay."""

    tracker_id: str
    programme_id: str | None
    doc: dict[str, Any]
    params: dict[str, Any]
    run: Run
    changes: tuple[Change, ...]
    #: Each change's source and its time in Unix seconds, by seq.
    sources: Mapping[int, str]
    made: Mapping[int, int]
    sealed: Mapping[date, DayPlan]
    #: The latest End programme no re-open follows (K165).
    ending: _Ending | None
    #: The status last stored: what the run read as at its last write or seal.
    stored_status: str
    #: For a file's run: a replay raises on the first day with more activities at once.
    most: int | None = None

    def replay(self, until: date | None = None) -> Replay:
        return replay(self.run, self.changes, sealed=self.sealed, until=until, most=self.most)

    @property
    def ended_after(self) -> date | None:
        """The day before End programme's, or None for a run not ended that way (or re-opened
        since, K165). The replay passes the end by, so its days from the end read as running:
        the weeks cut them here."""
        return None if self.ending is None else self.ending.from_date - _DAY

    def last_day(self, rp: Replay) -> date | None:
        """The run's last day: the replay's, or the day before End programme's."""
        cut = self.ended_after
        if cut is None:
            return rp.end
        return cut if rp.end is None else min(rp.end, cut)

    def status(self, rp: Replay, today: date) -> RunStatus:
        if self.ending is not None and self.ending.from_date <= today:
            return "ended"
        if today < self.run.start:
            return "upcoming"
        if rp.end is not None and today > rp.end:
            return "ended"
        day = _day_of(rp, today)
        return "paused" if day is not None and day.status == "paused" else "running"


def _day_of(rp: Replay, day: date) -> DayPlan | None:
    try:
        return rp.day(day)
    except KeyError:
        return None


def has_run(conn: sqlite3.Connection, user_id: int, tracker_id: str) -> bool:
    """Whether the tracker is a programme tracker: one with a run."""
    row = conn.execute(
        "SELECT 1 FROM programme_runs WHERE user_id = ? AND tracker_id = ?", (user_id, tracker_id)
    ).fetchone()
    return row is not None


def _stored_run(doc: object, params: Mapping[str, object], start: str) -> Run:
    """A run as stored, without checking each week's value against the item's limits: it was
    checked when it started, and an engine change since must not stop it loading (P1). Its
    parameters are still read as the document says."""
    programme = parse_programme(doc, check_ranges=False)
    return Run(
        resolved=resolve(programme, params, check_ranges=False), start=date.fromisoformat(start)
    )


def _ending_of(changes: Sequence[Change]) -> _Ending | None:
    """The latest End programme in a log, in `seq` order, that no re-open follows (K165)."""
    ending = None
    for c in changes:
        kind = c.body.get("type")
        if kind == END_PROGRAMME:
            ending = _Ending(c.seq, c.from_date, c.reason, c.body.get("restarted") is True)
        elif kind == REOPEN_PROGRAMME:
            ending = None
    return ending


def _load_run(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> _Loaded | None:
    key = (user_id, tracker_id)
    row = conn.execute(
        "SELECT programme_id, doc_json, params_json, start_date, status FROM programme_runs"
        " WHERE user_id = ? AND tracker_id = ?",
        key,
    ).fetchone()
    if row is None:
        return None
    doc: dict[str, Any] = json.loads(row["doc_json"])
    params: dict[str, Any] = json.loads(row["params_json"])
    run = _stored_run(doc, params, row["start_date"])
    changes: list[Change] = []
    sources: dict[int, str] = {}
    made: dict[int, int] = {}
    for r in conn.execute(
        "SELECT seq, made_at, from_date, change_json, reason, source, undone_by FROM run_changes"
        " WHERE user_id = ? AND tracker_id = ? ORDER BY seq",
        key,
    ):
        changes.append(
            Change(
                seq=r["seq"],
                from_date=date.fromisoformat(r["from_date"]),
                made_at=when.local(r["made_at"]),
                body=json.loads(r["change_json"]),
                reason=r["reason"] or None,
                undone_by=r["undone_by"],
            )
        )
        sources[r["seq"]], made[r["seq"]] = r["source"], r["made_at"]
    ending = _ending_of(changes)
    if (
        ending is not None
        and not ending.restarted
        and _restarted_before_marker(conn, user_id, tracker_id, ending, doc, params)
    ):
        ending = replace(ending, restarted=True)
    sealed = {
        date.fromisoformat(r["date"]): day_from_json(json.loads(r["items_json"]))
        for r in conn.execute(
            "SELECT date, items_json FROM programme_days WHERE user_id = ? AND tracker_id = ?"
            " ORDER BY date",
            key,
        )
    }
    return _Loaded(
        tracker_id=tracker_id,
        programme_id=row["programme_id"],
        doc=doc,
        params=params,
        run=run,
        changes=tuple(changes),
        sources=sources,
        made=made,
        sealed=sealed,
        ending=ending,
        stored_status=row["status"],
    )


def _restarted_before_marker(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    ending: _Ending,
    doc: dict[str, Any],
    params: dict[str, Any],
) -> bool:
    """Whether an end without the `restarted` marker is a restart's from before the marker
    (K167). A restart gave its end the reason RESTARTED, from the new run's first day, and started
    the new run from this run's own document and parameters. The reason alone is text a person
    can type, so the new run must be there too: another run of the account with the same document
    and parameters, starting on the end's day."""
    if ending.reason != RESTARTED:
        return False
    return any(
        json.loads(r["doc_json"]) == doc and json.loads(r["params_json"]) == params
        for r in conn.execute(
            "SELECT doc_json, params_json FROM programme_runs"
            " WHERE user_id = ? AND tracker_id != ? AND start_date = ?",
            (user_id, tracker_id, ending.from_date.isoformat()),
        )
    )


def _seal_span(loaded: _Loaded, when: When) -> tuple[date, date]:
    """The days a seal would copy: from the first unsealed day to yesterday, or to the day
    before End programme's. After a re-open (K165) the run has no end, so the next seal copies
    the days from the end's day on, which the replay reads as paused."""
    stop = when.today - _DAY
    if loaded.ending is not None:
        stop = min(stop, loaded.ending.from_date - _DAY)
    first = max(loaded.sealed) + _DAY if loaded.sealed else _monday(loaded.run.start)
    return first, stop


def _unsealed(loaded: _Loaded, when: When) -> dict[date, tuple[int | None, str]]:
    """Every unsealed day of the run up to yesterday (§8), as `programme_days` holds it: its
    programme week and its plan's JSON, from the replay with the days sealed before it. Days
    after the run's last, and from End programme's on, are no longer the run's and stay out."""
    first, stop = _seal_span(loaded, when)
    if first > stop:
        return {}
    rp = loaded.replay(until=stop)
    out: dict[date, tuple[int | None, str]] = {}
    day = first
    while day <= stop and (plan := _day_of(rp, day)) is not None:
        text = json.dumps(day_to_json(plan), ensure_ascii=False, separators=(",", ":"))
        out[day] = (plan.programme_week, text)
        day += _DAY
    return out


def _with_days(loaded: _Loaded, days: Mapping[date, tuple[int | None, str]]) -> _Loaded:
    """The run with `days` sealed. They are read back as a later read will, so what the replay
    sees now is what it sees then."""
    added = {day: day_from_json(json.loads(text)) for day, (_, text) in days.items()}
    return replace(loaded, sealed={**loaded.sealed, **added})


def _insert_days(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    days: Mapping[date, tuple[int | None, str]],
    now: int,
) -> None:
    conn.executemany(
        "INSERT INTO programme_days"
        " (user_id, tracker_id, date, programme_week, items_json, sealed_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        [
            (user_id, tracker_id, day.isoformat(), week, text, now)
            for day, (week, text) in days.items()
        ],
    )


def _seal(conn: sqlite3.Connection, user_id: int, loaded: _Loaded, when: When) -> _Loaded:
    """Copy the run's `_unsealed` days into `programme_days`: the plan in force each day with its
    programme and activity weeks. Inside the caller's transaction. It never checks the quota
    (P1). Returns the run with the new days."""
    days = _unsealed(loaded, when)
    _insert_days(conn, user_id, loaded.tracker_id, days, when.now)
    return _with_days(loaded, days)


def _set_status(conn: sqlite3.Connection, user_id: int, tracker_id: str, status: str) -> None:
    conn.execute(
        "UPDATE programme_runs SET status = ? WHERE user_id = ? AND tracker_id = ?",
        (status, user_id, tracker_id),
    )


def _store_status(
    conn: sqlite3.Connection, user_id: int, loaded: _Loaded, rp: Replay, today: date
) -> None:
    _set_status(conn, user_id, loaded.tracker_id, loaded.status(rp, today))


def _sealed_run(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> tuple[_Loaded, Replay] | None:
    """The run with every day up to yesterday sealed first, and its replay to today; None when
    the tracker has no run. Raises RunUnreadable when the run fails to load, seal or replay, for
    any reason but the database's own: nothing is sealed from a failed replay."""
    try:
        return _seal_and_replay(conn, user_id, tracker_id, when)
    except sqlite3.Error:
        raise
    except Exception as e:
        raise RunUnreadable(tracker_id) from e


def _seal_and_replay(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> tuple[_Loaded, Replay] | None:
    """`_sealed_run`'s work. Only a read with a day to seal, or a status to store, takes the
    write lock: the first read each day, not every read. That write also rewrites today's week
    and the later ones (`_write_weeks`), so a week written before a rule changed, such as a goal
    under Q1's Sunday rule before K163, reads the rule now; a week that reads the same keeps its
    rev."""
    loaded = _load_run(conn, user_id, tracker_id, when)
    if loaded is None:
        return None
    rp = loaded.replay(until=when.today)
    first, stop = _seal_span(loaded, when)
    due = first <= stop and _day_of(rp, first) is not None
    if not due and loaded.stored_status == loaded.status(rp, when.today):
        return loaded, rp
    with transaction(conn):
        fresh = _load_run(conn, user_id, tracker_id, when)
        assert fresh is not None  # runs are never deleted
        loaded = _seal(conn, user_id, fresh, when)
        rp = loaded.replay(until=when.today)
        _store_status(conn, user_id, loaded, rp, when.today)
        _write_weeks(conn, user_id, tracker_id, rp, when.today, ended_after=loaded.ended_after)
    return loaded, rp


def seal_runs(conn: sqlite3.Connection, user_id: int, when: When) -> None:
    """Seal every run of the account up to yesterday: the first read each day does it. A run
    that can't be read is logged and passed over."""
    for tracker_id in _run_ids(conn, user_id):
        try:
            _sealed_run(conn, user_id, tracker_id, when)
        except RunUnreadable:
            log.exception("run %s can't be read, so it isn't sealed", tracker_id)


def _run_ids(conn: sqlite3.Connection, user_id: int) -> list[str]:
    return [
        r["tracker_id"]
        for r in conn.execute(
            "SELECT tracker_id FROM programme_runs WHERE user_id = ? ORDER BY tracker_id",
            (user_id,),
        )
    ]


@dataclass(frozen=True)
class _Weeks:
    """What `plans` holds of a run from the week `first`: each week's items as JSON. Weeks from
    `stop` on, when there is one, are not the run's to write."""

    first: str
    stop: str | None
    items: Mapping[str, str]


def _run_weeks(
    rp: Replay, today: date, *, ended_after: date | None = None, hidden: date | None = None
) -> _Weeks:
    """Today's calendar week and every later week of the run, from the replay (§5), never an
    earlier one. After End programme, `ended_after` is the day before its day: the days after it
    count 0 in a goal (K163), and only the weeks up to it are written; the weeks after them stay
    as they are (K122). A re-open (K165) passes `hidden`, the first week the end hid: the weeks
    from it are written too, since no reader showed them."""
    first = _monday(today if hidden is None else min(today, hidden)).isoformat()
    stop = None if ended_after is None else _week_after(ended_after)
    ids = {a.key: a.key for a in rp.activities}
    items = {
        week: json.dumps(week_items(rp, w, ids, last=ended_after))
        for w in rp.weeks
        if (week := w.monday.isoformat()) >= first and (stop is None or week < stop)
    }
    return _Weeks(first, stop, items)


def _store_weeks(conn: sqlite3.Connection, user_id: int, tracker_id: str, weeks: _Weeks) -> None:
    """Write the run's weeks into `plans`. A week whose items read as stored keeps its rev. A
    later week the run no longer has (it now ends sooner) is deleted. Inside the caller's
    transaction."""
    stored: dict[str, tuple[str, int]] = {
        r["week"]: (r["items_json"], int(r["rev"]))
        for r in conn.execute(
            "SELECT week, items_json, rev FROM plans WHERE user_id = ? AND section = ?"
            " AND week >= ?",
            (user_id, tracker_id, weeks.first),
        )
        if weeks.stop is None or r["week"] < weeks.stop
    }
    for week, text in weeks.items.items():
        old = stored.get(week)
        if old is not None and (old[0] == text or json.loads(old[0]) == json.loads(text)):
            continue
        conn.execute(
            "INSERT INTO plans (user_id, section, week, items_json, rev) VALUES (?, ?, ?, ?, ?)"
            " ON CONFLICT (user_id, section, week)"
            " DO UPDATE SET items_json = excluded.items_json, rev = excluded.rev",
            (user_id, tracker_id, week, text, 1 if old is None else old[1] + 1),
        )
    for week in stored.keys() - weeks.items.keys():
        conn.execute(
            "DELETE FROM plans WHERE user_id = ? AND section = ? AND week = ?",
            (user_id, tracker_id, week),
        )


def _write_weeks(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    rp: Replay,
    today: date,
    *,
    ended_after: date | None = None,
    hidden: date | None = None,
) -> None:
    """Store the weeks `_run_weeks` finds in the replay. Inside the caller's transaction."""
    weeks = _run_weeks(rp, today, ended_after=ended_after, hidden=hidden)
    _store_weeks(conn, user_id, tracker_id, weeks)


def _write_activity_details(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, activity: Activity, week: str
) -> None:
    """An activity's notes, link and recommended days (K415) as its item's details (§3.1) at
    `week`. A start writes them at the run's first week, a change at its first week (D9), so every
    later week reads them, and so does every week before.

    They replace any rows the item has (K458): an add that was undone leaves its own behind, and
    the activity added now is a new one. The new row's revision goes on from the old rows', and a
    week that lost its row is at 0, so a device that still holds an old row conflicts."""
    raw: dict[str, Any] = {}
    if activity.notes:
        raw["notes"] = activity.notes
    if activity.link:
        raw["fields"] = {"link": activity.link}
    if activity.recommended_days:
        raw["recommendedDays"] = list(activity.recommended_days)
    details = normalise_details(raw)
    item = (user_id, tracker_id, activity.key)
    old = conn.execute(
        "SELECT max(rev) AS rev FROM item_details"
        " WHERE user_id = ? AND section = ? AND item_id = ?",
        item,
    ).fetchone()["rev"]
    conn.execute("DELETE FROM item_details WHERE user_id = ? AND section = ? AND item_id = ?", item)
    if details:
        conn.execute(
            "INSERT INTO item_details (user_id, section, item_id, week, details_json, rev)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (*item, week, encode_details(details), (old or 0) + 1),
        )


def _set_end_week(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, last_day: date | None
) -> None:
    """The tracker shows in no week after the run's last day (§4); with no last day (an
    open-ended pause), in every week. A change moves the tracker's rev on. After a re-open the
    week moves later (K165)."""
    week = None if last_day is None else _week_after(last_day)
    conn.execute(
        "UPDATE trackers SET end_week = ?, rev = rev + 1"
        " WHERE user_id = ? AND id = ? AND end_week IS NOT ?",
        (week, user_id, tracker_id, week),
    )


# -- the run as JSON --


def _marks_of(log: Log, monday: date, key: str) -> Days:
    return list(log.get(monday.isoformat(), {}).get(key, [None] * 7))


def _hand_json(act: ActivityDay) -> dict[str, Any]:
    return {
        name: {"change": m.seq, "madeOn": m.made_on.isoformat(), "rule": m.rule}
        for name, m in act.hand.items()
    }


def _cell_json(
    days: list[ActivityDay],
    splits: dict[str, list[dict[str, Any]]],
    marks: Days | None,
    counted: list[ActivityDay],
    *,
    back_on: date | None = None,
) -> dict[str, Any]:
    """One activity's cell for a week, as `week_items` writes its item: Sunday's values when it
    runs on Sunday, else the last values it had, and the week's goal from the days in `counted`
    (`week_goal`, K163)."""
    running = [a for a in days if a.state == "running"]
    present = [a for a in days if a.state in ("running", "paused") and a.values is not None]
    sunday = days[-1]
    source = sunday if sunday.state == "running" else (running or present or [sunday])[-1]
    target = week_goal(counted)
    state = "running" if running else "paused" if present else sunday.state
    paused = [a for a in days if a.state == "paused"]
    hand: dict[str, Any] = {}
    for act in days:
        hand.update(_hand_json(act))
    cell: dict[str, Any] = {
        "state": state,
        "activityWeek": source.activity_week,
        "values": source.values,
        "target": target,
        "splits": splits,
        "hand": hand,
        "until": _iso(back_on or paused[-1].until) if paused else None,
        "reason": paused[-1].reason if paused else None,
    }
    if marks is not None:
        cell["marks"] = marks
    return cell


def _back_on(week: WeekPlan, key: str) -> date | None:
    """The day an activity runs again after its last paused day in the week, or None. A sealed
    paused day keeps the "until" it was planned with; a resume later in the week ends that pause
    sooner, and the week's cell says so (W6)."""
    dated = [(d.date, d.activities[key].state) for d in week.days if key in d.activities]
    last = max((i for i, (_, state) in enumerate(dated) if state == "paused"), default=None)
    if last is None:
        return None
    return next((day for day, state in dated[last + 1 :] if state == "running"), None)


def _off_days(week: WeekPlan, key: str, last_day: date | None) -> list[str]:
    """The days of a week an activity isn't running, as its goal leaves them out (`week_goal`,
    K163): before it starts, paused, ended, or after the run's last day. The app draws no
    recommended colour on them (K415)."""
    return [
        WEEKDAYS[d.date.weekday()]
        for d in week.days
        if key not in d.activities
        or d.activities[key].state != "running"
        or (last_day is not None and d.date > last_day)
    ]


def _week_json(
    rp: Replay, week: WeekPlan, today: date, log: Log, last_day: date | None
) -> dict[str, Any]:
    sunday = week.monday + timedelta(days=6)
    cells: dict[str, Any] = {}
    for activity in rp.activities:
        days = [d.activities[activity.key] for d in week.days if activity.key in d.activities]
        if not days:
            continue
        fields = dict.fromkeys(name for a in days if a.values for name in a.values)
        splits = {
            name: [{"from": d.isoformat(), "value": v} for d, v in found]
            for name in fields
            if len(found := week.splits(activity.key, name)) > 1
        }
        marks = _marks_of(log, week.monday, activity.key)
        counted = week_days(week, activity.key, last_day)
        cells[activity.key] = _cell_json(
            days, splits, marks, counted, back_on=_back_on(week, activity.key)
        )
        if off := _off_days(week, activity.key, last_day):
            cells[activity.key]["off"] = off
    labels = [d.label for d in week.days if d.label is not None]
    return {
        "monday": week.monday.isoformat(),
        "programmeWeeks": list(week.programme_weeks),
        "label": labels[-1] if labels else None,
        "current": week.monday <= today <= sunday,
        "locked": sunday < today,
        "days": [
            {
                "date": d.date.isoformat(),
                "status": d.status,
                "programmeWeek": d.programme_week,
                "sealed": d.sealed,
            }
            for d in week.days
        ],
        "cells": cells,
    }


def _grid_weeks(rp: Replay, last_day: date | None) -> list[WeekPlan]:
    """The calendar weeks the grid shows: each up to the one holding the run's last day. After an
    open-ended pause the weeks when resumed have no dates and are not among them."""
    cut = None if last_day is None else _week_after(last_day)
    return [w for w in rp.weeks if cut is None or w.monday.isoformat() < cut]


def _grid_json(rp: Replay, today: date, log: Log, last_day: date | None) -> dict[str, Any]:
    """The overview grid (§9.2): a column per calendar week up to the run's last day, a cell per
    activity, and the weeks after an open-ended pause as they will run when resumed. A goal
    counts no day after `last_day` (K163). A week when resumed holds its Sunday's plan, which runs
    all seven days."""
    return {
        "activities": [
            {
                "key": a.key,
                "name": a.name,
                "addedOn": a.added_on.isoformat(),
                "addedBy": a.added_by,
                "endedOn": _iso(a.ended_on),
            }
            for a in rp.activities
            if not a.deleted
        ],
        "weeks": [_week_json(rp, w, today, log, last_day) for w in _grid_weeks(rp, last_day)],
        "whenResumed": [
            {
                "programmeWeek": w.programme_week,
                "label": w.label,
                "cells": {
                    key: _cell_json([act], {}, None, [act] * 7) for key, act in w.activities.items()
                },
            }
            for w in rp.when_resumed
        ],
    }


def _ends_short_json(rp: Replay) -> list[dict[str, Any]]:
    return [
        {"key": e.key, "name": e.name, "week": e.week, "of": e.of, "message": e.message}
        for e in rp.ends_short
    ]


def _change_json(loaded: _Loaded, c: Change, rp: Replay, today: date) -> dict[str, Any]:
    """A log entry. Undo shows on a change whose effect starts today or later (§9.2) while the
    run hasn't been ended; never on an undo, on End programme or on a re-open (K165)."""
    undone_by = rp.undone.get(c.seq, c.undone_by)
    undoable = (
        loaded.ending is None
        and c.body.get("type") not in ("undo", END_PROGRAMME, REOPEN_PROGRAMME)
        and undone_by is None
        and c.from_date >= today
    )
    return {
        "seq": c.seq,
        "madeAt": loaded.made[c.seq],
        "from": c.from_date.isoformat(),
        "change": dict(c.body),
        "reason": c.reason,
        "source": loaded.sources[c.seq],
        "undoneBy": undone_by,
        "undoable": undoable,
    }


def _clock_json(day: DayPlan | None) -> dict[str, Any]:
    if day is None:
        return {
            "programmeWeek": None,
            "status": None,
            "until": None,
            "reason": None,
            "activities": {},
        }
    return {
        "programmeWeek": day.programme_week,
        "status": day.status,
        "until": _iso(day.until),
        "reason": day.reason,
        "activities": {
            key: {
                "state": act.state,
                "activityWeek": act.activity_week,
                "until": _iso(act.until),
                "reason": act.reason,
            }
            for key, act in day.activities.items()
        },
    }


def load_log(conn: sqlite3.Connection, user_id: int, section: str) -> Log:
    """A tracker's marks by week and item id."""
    log: Log = {}
    for r in conn.execute(
        "SELECT week, item_id, days, partial, missed, solid, hatch FROM ticks"
        " WHERE user_id = ? AND section = ? ORDER BY week",
        (user_id, section),
    ):
        log.setdefault(r["week"], {})[r["item_id"]] = masks_to_days(
            r["days"], r["partial"], r["missed"], r["solid"], r["hatch"]
        )
    return log


def load_counts(conn: sqlite3.Connection, user_id: int, section: str) -> CountLog:
    """A tracker's counted sets (K198) by week and item id: only rows with a count."""
    counts: CountLog = {}
    for r in conn.execute(
        "SELECT week, item_id, counts FROM ticks"
        " WHERE user_id = ? AND section = ? AND counts != 0 ORDER BY week",
        (user_id, section),
    ):
        counts.setdefault(r["week"], {})[r["item_id"]] = unpack_counts(r["counts"])
    return counts


def _run_json(
    conn: sqlite3.Connection, user_id: int, loaded: _Loaded, rp: Replay, when: When
) -> dict[str, Any]:
    """The run (`GET /api/runs/{tracker}`): its programme, parameters in force, dates, status and
    clocks today, the log newest first, what ends short, the grid, and the work planned and done
    week by week (`work_json`, K179). `canReopen` says whether a re-open applies today
    (`_reopenable`, K167), whatever the status: an end set for a later day leaves the run
    `running`, and it can be re-opened."""
    today = when.today
    programme = loaded.run.programme
    status = loaded.status(rp, today)
    day = _day_of(rp, today) if status in ("running", "paused") else None
    last = loaded.last_day(rp)
    pause = rp.open_pause
    ending = loaded.ending
    log = load_log(conn, user_id, loaded.tracker_id)
    return {
        "tracker": loaded.tracker_id,
        "programmeId": loaded.programme_id,
        "name": programme.name,
        "kind": programme.kind,
        "doc": loaded.doc,
        "params": {key: _number(value) for key, value in rp.params.items()},
        "start": loaded.run.start.isoformat(),
        "end": _iso(last),
        "status": status,
        "today": today.isoformat(),
        "week": None if day is None else day.programme_week,
        "weeks": programme.weeks,
        "rev": rp.rev,
        "openPause": None
        if pause is None
        else {
            "since": pause.since.isoformat(),
            "programmeWeek": pause.programme_week,
            "reason": pause.reason,
        },
        "endsShort": _ends_short_json(rp),
        "ended": None
        if ending is None
        else {
            "from": ending.from_date.isoformat(),
            "reason": ending.reason,
            "seq": ending.seq,
            "restarted": ending.restarted,
        },
        "canReopen": _can_reopen(loaded, rp, today),
        "clock": _clock_json(day),
        "log": [_change_json(loaded, c, rp, today) for c in reversed(loaded.changes)],
        "grid": _grid_json(rp, today, log, last),
        "work": work_json(
            rp,
            _grid_weeks(rp, last),
            today=today,
            log=log,
            last_day=last,
            counts=load_counts(conn, user_id, loaded.tracker_id),
        ),
    }


def _can_reopen(loaded: _Loaded, rp: Replay, today: date) -> bool:
    try:
        _reopenable(loaded, rp, today)
    except CantReopen:
        return False
    return True


def _paused_since(rp: Replay, today: date) -> date:
    """The first day of the programme pause that holds `today`: the days before it, back to the
    first one the programme ran (or the run's start), aren't paused."""
    since = today
    while (before := _day_of(rp, since - _DAY)) is not None and before.status == "paused":
        since -= _DAY
    return since


def _summary_json(loaded: _Loaded, rp: Replay, today: date) -> dict[str, Any]:
    """A run as the state lists it (§9.1): "Week 4 of 8", and paused or running; paused, since
    when, until when and why ("Paused since Mon 7 Dec. A cold.", §8.8)."""
    status = loaded.status(rp, today)
    day = _day_of(rp, today) if status in ("running", "paused") else None
    paused = day if day is not None and status == "paused" else None
    return {
        "programmeId": loaded.programme_id,
        "name": loaded.run.programme.name,
        "status": status,
        "week": None if day is None else day.programme_week,
        "weeks": loaded.run.programme.weeks,
        "start": loaded.run.start.isoformat(),
        "end": _iso(loaded.last_day(rp)),
        "pausedUntil": None if paused is None else _iso(paused.until),
        "pausedSince": None if paused is None else _paused_since(rp, today).isoformat(),
        "pauseReason": None if paused is None else paused.reason,
        "rev": rp.rev,
    }


def run_summaries(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any]:
    """Each run's summary by its tracker's id, every day up to yesterday sealed first. A run that
    can't be read is logged and left out, so the state still answers with every tracker."""
    out: dict[str, Any] = {}
    for tracker_id in _run_ids(conn, user_id):
        try:
            found = _sealed_run(conn, user_id, tracker_id, when)
        except RunUnreadable:
            log.exception("run %s can't be read, so its summary is left out", tracker_id)
            continue
        assert found is not None  # listed just now; runs are never deleted
        out[tracker_id] = _summary_json(*found, when.today)
    return out


def read_run(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> dict[str, Any] | None:
    """The run, sealed up to yesterday first; None when the tracker has no run."""
    found = _sealed_run(conn, user_id, tracker_id, when)
    return None if found is None else _run_json(conn, user_id, *found, when)


def _work_mondays(tracker: Tracker, plans: Plans, log: Log, weeks: int, today: date) -> list[date]:
    """The Mondays of a plain tracker's Work chart (work-charts spec §7): the last `weeks` up to
    today's, none to come, from its start week (for the first three, which have none, its first
    plan or mark's, so none before either) and before its end week."""
    start = tracker["startWeek"] or first_week(plans, log)
    if start is None:
        return []
    last = _monday(today)
    if tracker["endWeek"] is not None:
        last = min(last, date.fromisoformat(tracker["endWeek"]) - timedelta(weeks=1))
    first = max(last - timedelta(weeks=weeks - 1), date.fromisoformat(start))
    return [first + timedelta(weeks=i) for i in range((last - first).days // 7 + 1)]


def tracker_work(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, weeks: int, when: When
) -> dict[str, Any] | None:
    """A plain tracker's `work` over its last `weeks` weeks (work-charts spec §7, K289), as a
    run's: each week reads the plan it shows (`plan_source`, carried forward or the defaults) and
    its own day values. None when the user has no such tracker; ProgrammeTracker for a programme
    tracker, whose run carries its work."""
    tracker = load_tracker(conn, user_id, tracker_id)
    if tracker is None:
        return None
    if has_run(conn, user_id, tracker_id):
        raise ProgrammeTracker
    kind = tracker["kind"]
    plans = _load_plans(conn, user_id, tracker_id)
    log = load_log(conn, user_id, tracker_id)
    plan_days = load_plan_days(conn, user_id, tracker_id, kind, plans)
    # A plan is read once, however many weeks it is carried to.
    lists = {week: items[:MAX_PLAN_ITEMS] for week, items in plans.items()}
    defaults = default_items(tracker_id)
    shown = [
        (
            monday,
            defaults
            if (source := plan_source(plans, monday.isoformat())) is None
            else lists[source],
            plan_days.get(monday.isoformat(), {}),
        )
        for monday in _work_mondays(tracker, plans, log, weeks, when.today)
    ]
    return work_for_weeks(
        plain_activities(kind, [items for _, items, _ in shown]),
        plain_weeks(shown),
        today=when.today,
        log=log,
        counts=load_counts(conn, user_id, tracker_id),
    )


# -- starting a run (§4) --


def _start_inputs(
    programme: Programme, *, start: object, params: object, name: object, today: date
) -> tuple[Run, str]:
    """The run a start makes and the tracker's name. Raises ProgrammeInvalid with every problem:
    the start (today or later, default today), the name (default the programme's) and each
    parameter."""
    errors: list[ProgrammeError] = []
    day = today if start is None else _parse_day(start, "start", errors)
    if day is not None and day < today:
        errors.append(ProgrammeError("start", "a programme starts today or later."))
    if day is not None and day > (latest := latest_day(today, MAX_START_WEEKS)):
        errors.append(ProgrammeError("start", too_late("a programme starts", latest)))
        day = today
    title = programme.name if name is None else name.strip(BLANK) if isinstance(name, str) else ""
    if not 1 <= len(title) <= MAX_TRACKER_NAME:
        errors.append(ProgrammeError("name", f"give a name of 1 to {MAX_TRACKER_NAME} characters."))
    try:
        run = start_run(programme, params, day or today)  # type: ignore[arg-type]
    except ProgrammeInvalid as e:
        errors.extend(e.errors)
    if errors:
        raise ProgrammeInvalid(errors)
    return run, title


def preview_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    *,
    start: object = None,
    params: object = None,
    when: When,
) -> dict[str, Any] | None:
    """What starting the programme would write (`POST /api/programmes/{id}/preview`), writing
    nothing: the dates, the parameters, what ends short and the grid. None when the account has
    no such programme. Raises ProgrammeInvalid as a start does."""
    record = load_programme(conn, user_id, programme_id)
    if record is None:
        return None
    run, _ = _start_inputs(
        parse_programme(record["doc"]), start=start, params=params, name=None, today=when.today
    )
    return _plan_json(run, when.today)


def _plan_json(run: Run, today: date) -> dict[str, Any]:
    """A run as a start's preview shows it before anything is written: `{start, end, weeks,
    params, endsShort, grid}`. The library's preview, the shared one and the builder's draft."""
    rp = replay(run, [], until=today)
    return {
        "start": run.start.isoformat(),
        "end": _iso(rp.end),
        "weeks": run.programme.weeks,
        "params": {key: _number(value) for key, value in rp.params.items()},
        "endsShort": _ends_short_json(rp),
        "grid": _grid_json(rp, today, {}, rp.end),
    }


def preview_shared(
    conn: sqlite3.Connection, shared_id: str, *, when: When
) -> dict[str, Any] | None:
    """A shared programme and its plan, for anyone to look at before copying it (`GET
    /api/shared-programmes/{id}/preview`, K173): `{programme, plan}`, the plan as a start's
    preview at the programme's own values from today. Writes nothing. None for an unknown id."""
    found = load_shared(conn, shared_id)
    if found is None:
        return None
    run, _ = _start_inputs(
        parse_programme(found["doc"]), start=None, params=None, name=None, today=when.today
    )
    return {"programme": found, "plan": _plan_json(run, when.today)}


def draft_programme(
    doc: object, *, when: When
) -> tuple[list[ProgrammeError], dict[str, Any] | None]:
    """An unsaved document's problems and weeks, for the builder (`POST /api/programmes/draft`,
    spec 2026-11-20 S1, S2). Stores nothing.

    The problems are `programme_problems`', as validate gives them. The plan is a start's preview
    at the document's own values from today, as the shared library shows it (K173). A document
    whose only problems are week limits still has its plan: each cell over a limit gains
    `limits`, its field's name to the problem's path. A limit names programme weeks, which a
    rest moves away from the activity weeks (K192). Any other problem gives no plan."""
    errors = programme_problems(doc)
    if any(e.limit is None for e in errors):
        return errors, None
    programme = parse_programme(doc, check_ranges=False)
    run = Run(resolved=resolve(programme, check_ranges=False), start=when.today)
    plan = _plan_json(run, when.today)
    for error in errors:
        limit = error.limit
        assert limit is not None and limit.activity is not None
        for week in plan["grid"]["weeks"]:
            cell = week["cells"].get(limit.activity)
            if cell is not None and set(week["programmeWeeks"]) & set(limit.weeks):
                cell.setdefault("limits", {})[limit.field] = error.path
    return errors, plan


def start_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    *,
    start: object = None,
    params: object = None,
    name: object = None,
    when: When,
    quota: int,
    make_id: Callable[[Container[str]], str],
) -> TrackerRun | None:
    """Start a library programme (§4): a new tracker of its kind, last in the week, from the
    start date's Monday, with the document's daily target, ending after the run's last Sunday.
    The run keeps its own copy of the document. Every week of the run is written, each
    activity's notes and link become its item's details, and the start week's days before
    today are sealed. None when the account has no such programme.

    Raises ProgrammeInvalid with every problem, TooManyTrackers past MAX_TRACKERS, or
    QuotaExceeded; any of them writes nothing."""
    record = load_programme(conn, user_id, programme_id)
    if record is None:
        return None
    programme = parse_programme(record["doc"])
    run, title = _start_inputs(programme, start=start, params=params, name=name, today=when.today)
    with transaction(conn):
        before = usage(conn, user_id)
        tracker, loaded = _new_run(
            conn,
            user_id,
            programme_id,
            record["doc"],
            params,
            run,
            title,
            when=when,
            make_id=make_id,
        )
        _check_growth(before, usage(conn, user_id), quota)
    return TrackerRun(tracker, _run_json(conn, user_id, loaded, loaded.replay(when.today), when))


def _new_run(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str | None,
    doc: object,
    params: object,
    run: Run,
    title: str,
    *,
    when: When,
    make_id: Callable[[Container[str]], str],
    colour: TrackerColour | None = None,
) -> tuple[Tracker, _Loaded]:
    """A start's writes (§4), for Start programme and a restart (K164): the tracker, last in the
    week, from the start date's Monday, with the document's daily target, ending after the run's
    last Sunday; the run with its own copy of `doc` and `params`; each activity's notes and link
    as its item's details; every week of the run; and the start week's days before today, sealed.
    A restart gives the old tracker's `colour` (K434). Inside the caller's transaction. Raises
    TooManyTrackers past MAX_TRACKERS."""
    trackers = load_trackers(conn, user_id)
    if len(trackers) >= MAX_TRACKERS:
        raise TooManyTrackers
    programme = run.programme
    rp = replay(run, [], until=when.today)
    tracker_id = make_id({t["id"] for t in trackers})
    daily = programme.daily_target
    start_week = _monday(run.start).isoformat()
    tracker: Tracker = {
        "id": tracker_id,
        "name": title,
        "kind": programme.kind,
        "position": _next_position(conn, user_id),
        "dailyTarget": TYPES[programme.kind].daily_target if daily is None else daily,
        "startWeek": start_week,
        "endWeek": None if rp.end is None else _week_after(rp.end),
        "rev": 1,
    }
    if colour is not None:
        tracker["colour"] = colour
    _insert_tracker(conn, user_id, tracker)
    conn.execute(
        "INSERT INTO programme_runs"
        " (user_id, tracker_id, programme_id, doc_json, params_json, start_date, status, rev)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
        (
            user_id,
            tracker_id,
            programme_id,
            encode_programme(doc),
            json.dumps(params or {}),
            run.start.isoformat(),
            "upcoming" if when.today < run.start else "running",
        ),
    )
    for activity in programme.activities:
        _write_activity_details(conn, user_id, tracker_id, activity, start_week)
    _write_weeks(conn, user_id, tracker_id, rp, when.today)
    loaded = _load_run(conn, user_id, tracker_id, when)
    assert loaded is not None  # written just now
    return tracker, _seal(conn, user_id, loaded, when)


# -- changes (§7) --


def _in_change(error: ProgrammeError) -> ProgrammeError:
    """An engine problem at its path in the request: the change's own keys under `change`, the
    from day at `from`."""
    path = error.path
    if path == "from":
        return error
    if not path:
        return ProgrammeError("change", error.message)
    return ProgrammeError("change" + (path if path.startswith("[") else "." + path), error.message)


def _preview(loaded: _Loaded, body: object, on: date, reason: str | None, when: When) -> Preview:
    try:
        return preview_change(
            loaded.run,
            loaded.changes,
            body,
            from_date=on,
            today=when.today,
            made_at=when.local(when.now),
            reason=reason,
            sealed=loaded.sealed,
        )
    except ProgrammeInvalid as e:
        raise ProgrammeInvalid([_in_change(error) for error in e.errors]) from None


def _preview_json(
    conn: sqlite3.Connection, user_id: int, loaded: _Loaded, p: Preview, when: When
) -> dict[str, Any]:
    """A change's preview (§7.3): each cell it changes, before and after; the hand-edits that
    block it; what ends short; the token to confirm it with (`rev`, `confirm_token`: the log's rev
    and this change); and the grid as it would be."""
    log = load_log(conn, user_id, loaded.tracker_id)
    return {
        "preview": True,
        "rev": p.token,
        "change": {
            "seq": p.change.seq,
            "from": p.change.from_date.isoformat(),
            "change": dict(p.change.body),
            "reason": p.change.reason,
        },
        "cells": [
            {
                "monday": c.monday.isoformat(),
                "key": c.key,
                "field": c.field,
                "before": c.before,
                "after": c.after,
                "starts": c.starts.isoformat(),
                "programmeWeek": c.programme_week,
            }
            for c in p.cells
        ],
        "blocking": [
            {
                "change": b.seq,
                "key": b.key,
                "field": b.field,
                "programmeWeek": b.programme_week,
                "value": _number(b.value),
                "madeOn": b.made_on.isoformat(),
                "message": b.message,
            }
            for b in p.blocking
        ],
        "endsShort": [
            {"key": e.key, "name": e.name, "week": e.week, "of": e.of, "message": e.message}
            for e in p.ends_short
        ],
        "undoes": p.undoes,
        "deletes": p.deletes,
        "grid": _grid_json(p.after, when.today, log, loaded.last_day(p.after)),
    }


def change_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    body: object,
    from_day: object,
    *,
    reason: object = None,
    confirm: bool = False,
    rev: object = None,
    when: When,
    quota: int,
    source: str = APP,
) -> dict[str, Any] | None:
    """Preview a change to a run, or with `confirm` apply it (§7, §7.3). `body` is the change
    (`programme_replay`'s format), `from_day` its first day (today or later), `source` who made
    it: `app`, or an agent's connection.

    A preview writes nothing beyond sealing. An apply needs the preview's `rev`, a token for the
    log as it was and for this change, its from day and its reason (`confirm_token`): it appends the
    change to the log, marks an undone change, writes an added activity's details, rewrites
    today's week and every later one, and moves the tracker's end. An activity ended before it had
    a day leaves the plan, and its details stay stored, unseen, so an undo brings them back (K458).
    None when the tracker has no run.

    Raises ProgrammeInvalid with every problem (the change's own at `change.…`), RunEnded after
    End programme, StaleRun for a `rev` that isn't this change's token on the log as it is (the
    run's own rev never is), or QuotaExceeded."""
    errors: list[ProgrammeError] = []
    on = _parse_day(from_day, "from", errors)
    why = _parse_reason(reason, errors)
    if confirm and not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    if found[0].ending is not None:
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    if not confirm:
        return _preview_json(conn, user_id, found[0], _preview(found[0], body, on, why, when), when)
    with transaction(conn):
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        if loaded.ending is not None:  # pragma: no cover (ended since the check above)
            raise RunEnded
        loaded = _seal(conn, user_id, loaded, when)
        p = _preview(loaded, body, on, why, when)
        if rev != p.token:
            raise StaleRun(_preview_json(conn, user_id, loaded, p, when))
        before = usage(conn, user_id)
        new = p.change
        key = (user_id, tracker_id)
        conn.execute(
            "INSERT INTO run_changes"
            " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                *key,
                new.seq,
                when.now,
                new.from_date.isoformat(),
                json.dumps(new.body, ensure_ascii=False),
                new.reason or "",
                source,
            ),
        )
        if p.undoes is not None:
            conn.execute(
                "UPDATE run_changes SET undone_by = ? WHERE user_id = ? AND tracker_id = ?"
                " AND seq = ?",
                (new.seq, *key, p.undoes),
            )
        for added in p.after.activities:
            if added.added_by == new.seq:
                week = _monday(new.from_date).isoformat()
                _write_activity_details(conn, user_id, tracker_id, added.activity, week)
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None
        rp = loaded.replay(until=when.today)
        _write_weeks(conn, user_id, tracker_id, rp, when.today)
        _set_end_week(conn, user_id, tracker_id, loaded.last_day(rp))
        _store_status(conn, user_id, loaded, rp, when.today)
        conn.execute(
            "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?", key
        )
        _check_growth(before, usage(conn, user_id), quota)
    entry = next(c for c in loaded.changes if c.seq == new.seq)
    return {
        "preview": False,
        "change": _change_json(loaded, entry, rp, when.today),
        "run": _run_json(conn, user_id, loaded, rp, when),
    }


def _row_token(
    loaded: _Loaded, body: Mapping[str, Any], on: date, why: str | None, when: When
) -> str:
    """The token a preview of a log row that isn't a change gives, and its confirm sends back
    (§7.3, P2): `confirm_token` over the log's rev and the row's body, from day and reason, as a
    change's own is. End programme's preview uses it. A row written to the log since, or another
    day or reason, gives another token."""
    row = Change(
        seq=max((c.seq for c in loaded.changes), default=0) + 1,
        from_date=on,
        made_at=when.local(when.now),
        body=body,
        reason=why,
    )
    return confirm_token(rev_of(loaded.changes), row)


def _end_args(
    from_day: object, reason: object, today: date, errors: list[ProgrammeError]
) -> tuple[date | None, str | None]:
    """End programme's from day (today, the default, or later) and its reason."""
    on = today if from_day is None else _parse_day(from_day, "from", errors)
    if on is not None and on < today:
        errors.append(ProgrammeError("from", "the programme ends today or later."))
    if on is not None and on > latest_day(today):
        errors.append(ProgrammeError("from", too_late("the programme ends", latest_day(today))))
    return on, _parse_reason(reason, errors)


def _end_preview_json(
    loaded: _Loaded, rp: Replay, on: date, why: str | None, when: When
) -> dict[str, Any]:
    """End programme's preview (P2): its token (`_row_token`), its from day and reason, and the
    Monday of the last week the tracker would show, None when it would show in no week."""
    last = on - _DAY
    if (run_last := loaded.last_day(rp)) is not None:
        last = min(last, run_last)
    week = _monday(last)
    return {
        "preview": True,
        "rev": _row_token(loaded, {"type": END_PROGRAMME}, on, why, when),
        "end": {
            "from": on.isoformat(),
            "reason": why,
            "lastWeek": None if week < _monday(loaded.run.start) else week.isoformat(),
        },
    }


def preview_end(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
) -> dict[str, Any] | None:
    """End programme previewed, for an agent (P2): what `end_run` with `previewed` would do, and
    the token that confirms it. Writes nothing beyond sealing. None when the tracker has no run.

    Raises ProgrammeInvalid, or RunEnded for a run ended before or run to its last day."""
    errors: list[ProgrammeError] = []
    on, why = _end_args(from_day, reason, when.today, errors)
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    if loaded.ending is not None or loaded.status(rp, when.today) == "ended":
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    return _end_preview_json(loaded, rp, on, why, when)


def end_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
    source: str = APP,
    previewed: bool = False,
    rev: object = None,
) -> TrackerRun | None:
    """End programme (§4): end the run from a day, today (the default) or later, as Delete
    tracker does (K122). The tracker shows in no week after the one before that day, so the week
    holding it still shows unless the day is a Monday; its weeks, marks, notes and log stay, and
    the weeks up to the end count no day from it in a goal (K163). The end goes into the log; no
    change follows it, and days from it on are never sealed. None when the tracker has no run.

    `previewed` is an agent's confirm of `preview_end` (P2). It ends the run only when `rev` is
    the preview's token on the log as it is now, checked inside the write's transaction, and
    otherwise raises StaleRun with a fresh preview. It also refuses a run that ran to its last day.

    Raises ProgrammeInvalid, or RunEnded for a run ended before."""
    errors: list[ProgrammeError] = []
    on, why = _end_args(from_day, reason, when.today, errors)
    if previewed and not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    if found[0].ending is not None:
        raise RunEnded
    if previewed and found[0].status(found[1], when.today) == "ended":
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    with transaction(conn):
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        if loaded.ending is not None:  # pragma: no cover (ended since the check above)
            raise RunEnded
        if previewed and rev != _row_token(loaded, {"type": END_PROGRAMME}, on, why, when):
            rp = loaded.replay(until=when.today)
            raise StaleRun(_end_preview_json(loaded, rp, on, why, when))
        loaded, rp = _write_end(conn, user_id, loaded, on, why, when=when, source=source)
    tracker = load_tracker(conn, user_id, tracker_id)
    assert tracker is not None
    return TrackerRun(tracker, _run_json(conn, user_id, loaded, rp, when))


def _write_end(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: _Loaded,
    on: date,
    why: str | None,
    *,
    when: When,
    source: str,
    restarted: bool = False,
) -> tuple[_Loaded, Replay]:
    """End programme's writes, for `end_run` and a restart (K164): the `end-programme` row, the
    tracker's end week moved earlier (never later, K122), the weeks up to the end rewritten and the
    status stored. A restart's row carries `restarted`, so the run can't be re-opened beside the
    new one (K167). Inside the caller's transaction. Returns the run as it now is."""
    tracker_id = loaded.tracker_id
    week = _week_after(on - _DAY)
    conn.execute(
        "INSERT INTO run_changes"
        " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            user_id,
            tracker_id,
            max((c.seq for c in loaded.changes), default=0) + 1,
            when.now,
            on.isoformat(),
            json.dumps(
                {"type": END_PROGRAMME, "restarted": True} if restarted else {"type": END_PROGRAMME}
            ),
            why or "",
            source,
        ),
    )
    # An end never brings a week back (K122).
    conn.execute(
        "UPDATE trackers SET end_week = ?, rev = rev + 1"
        " WHERE user_id = ? AND id = ? AND (end_week IS NULL OR end_week > ?)",
        (week, user_id, tracker_id, week),
    )
    ended = _load_run(conn, user_id, tracker_id, when)
    assert ended is not None
    rp = ended.replay(until=when.today)
    # The week holding the end counts only its days before it (K163).
    _write_weeks(conn, user_id, tracker_id, rp, when.today, ended_after=ended.ended_after)
    _store_status(conn, user_id, ended, rp, when.today)
    conn.execute(
        "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
        (user_id, tracker_id),
    )
    return ended, rp


# -- restarting a run (K164) --


def _write_restart_marker(
    conn: sqlite3.Connection, user_id: int, loaded: _Loaded, *, when: When, source: str
) -> None:
    """A restart's mark on a run End programme had already ended (K167): an `end-programme` row
    with `restarted`, from the same day as that end and with the reason RESTARTED, so the run
    reads as ended by the restart and can't be re-opened beside the new one. The end's day is
    unchanged, so the run's weeks, marks, notes and sealed days stay as they are: only its log and
    its rev move. Inside the caller's transaction."""
    assert loaded.ending is not None
    conn.execute(
        "INSERT INTO run_changes"
        " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            user_id,
            loaded.tracker_id,
            max(c.seq for c in loaded.changes) + 1,
            when.now,
            loaded.ending.from_date.isoformat(),
            json.dumps({"type": END_PROGRAMME, "restarted": True}),
            RESTARTED,
            source,
        ),
    )
    conn.execute(
        "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
        (user_id, loaded.tracker_id),
    )


#: The reason a restart gives the end it writes on the run it replaces.
RESTARTED = "Restarted from week 1."


@dataclass(frozen=True)
class RunRestarted:
    """A restart's new tracker and run, and the old tracker as it now is."""

    new: TrackerRun
    old: Tracker


def _restart_args(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: _Loaded,
    *,
    start: object,
    name: object,
    today: date,
    errors: list[ProgrammeError],
) -> tuple[Run, str] | None:
    """The new run a restart makes and its tracker's name: from the run's own copy of the
    document and the parameters it started with, never the library's (F5). The name defaults to
    the old tracker's. Each problem goes into `errors`."""
    old = load_tracker(conn, user_id, loaded.tracker_id)
    assert old is not None  # a run's tracker is never deleted
    try:
        return _start_inputs(
            parse_programme(loaded.doc),
            start=start,
            params=loaded.params,
            name=old["name"] if name is None else name,
            today=today,
        )
    except ProgrammeInvalid as e:
        errors.extend(e.errors)
        return None


def _old_ends_from(loaded: _Loaded, rp: Replay, start: date) -> date | None:
    """The day a restart ends the old run from: the new run's start, when the old one is still
    going then (not ended, or ending later); None when it has ended by then."""
    last = loaded.last_day(rp)
    return None if last is not None and last < start else start


def _restart_token(
    conn: sqlite3.Connection, user_id: int, loaded: _Loaded, run: Run, title: str, when: When
) -> str:
    """The token a restart's preview gives (P2, `_row_token`): over the old run's log, the start,
    the name and the account's trackers, so a confirm sent twice previews again."""
    trackers = sorted(t["id"] for t in load_trackers(conn, user_id))
    body = {"type": "restart-programme", "name": title, "trackers": trackers}
    return _row_token(loaded, body, run.start, None, when)


def _restart_preview_json(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: _Loaded,
    rp: Replay,
    run: Run,
    title: str,
    when: When,
) -> dict[str, Any]:
    """A restart's preview: its token, the new tracker's name, its first day, week 1's days, the
    programme's weeks, the new run's last day, and the day the old run ends from (None when it has
    ended by then)."""
    new = replay(run, [], until=when.today)
    return {
        "preview": True,
        "rev": _restart_token(conn, user_id, loaded, run, title, when),
        "restart": {
            "name": title,
            "start": run.start.isoformat(),
            "firstWeek": {
                "from": run.start.isoformat(),
                "to": (_monday(run.start) + timedelta(days=6)).isoformat(),
            },
            "weeks": run.programme.weeks,
            "end": _iso(new.end),
            "oldEndsFrom": _iso(_old_ends_from(loaded, rp, run.start)),
        },
    }


def preview_restart(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    *,
    start: object = None,
    name: object = None,
    when: When,
) -> dict[str, Any] | None:
    """A restart previewed, for an agent (P2): what `restart_run` would do, and the token that
    confirms it. Writes nothing beyond sealing. None when the tracker has no run. Raises
    ProgrammeInvalid with every problem."""
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    errors: list[ProgrammeError] = []
    args = _restart_args(
        conn, user_id, loaded, start=start, name=name, today=when.today, errors=errors
    )
    if args is None:
        raise ProgrammeInvalid(errors)
    return _restart_preview_json(conn, user_id, loaded, rp, *args, when)


def restart_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    *,
    start: object = None,
    name: object = None,
    rev: object,
    when: When,
    quota: int,
    make_id: Callable[[Container[str]], str],
    source: str = APP,
) -> RunRestarted | None:
    """Restart a run from week 1 (K164), as a confirm of `preview_restart`: a new tracker and run
    from `start` (today or later, default today) through Start programme's writes, from the old
    run's own copy of the document and its parameters. An old run still going on that day is
    ended from it in the same transaction, as End programme ends it, with the reason RESTARTED and
    the `restarted` marker (K167). An old run End programme had already ended gains only the
    marker, from its end's own day (`_write_restart_marker`). None when the tracker has no run.

    `rev` must be the preview's token on the run and the trackers as they are now, checked inside
    the write's transaction; otherwise it raises StaleRun with a fresh preview. Raises
    ProgrammeInvalid with every problem, TooManyTrackers past MAX_TRACKERS, or QuotaExceeded; any
    of them writes nothing."""
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    errors: list[ProgrammeError] = []
    args = _restart_args(
        conn, user_id, found[0], start=start, name=name, today=when.today, errors=errors
    )
    if not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    if args is None or errors:
        raise ProgrammeInvalid(errors)
    run, title = args
    with transaction(conn):
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        was = load_tracker(conn, user_id, tracker_id)
        assert was is not None  # it has a run
        loaded = _seal(conn, user_id, loaded, when)
        rp = loaded.replay(until=when.today)
        if rev != _restart_token(conn, user_id, loaded, run, title, when):
            raise StaleRun(_restart_preview_json(conn, user_id, loaded, rp, run, title, when))
        before = usage(conn, user_id)
        on = _old_ends_from(loaded, rp, run.start)
        if on is not None:
            _write_end(
                conn, user_id, loaded, on, RESTARTED, when=when, source=source, restarted=True
            )
        elif loaded.ending is not None and not loaded.ending.restarted:
            _write_restart_marker(conn, user_id, loaded, when=when, source=source)
        tracker, new = _new_run(
            conn,
            user_id,
            loaded.programme_id,
            loaded.doc,
            loaded.params,
            run,
            title,
            when=when,
            make_id=make_id,
            colour=was.get("colour"),
        )
        _check_growth(before, usage(conn, user_id), quota)
    old = load_tracker(conn, user_id, tracker_id)
    assert old is not None
    return RunRestarted(
        TrackerRun(tracker, _run_json(conn, user_id, new, new.replay(when.today), when)), old
    )


# -- re-opening a run (K165) --


def _reopen_args(
    from_day: object, reason: object, today: date, errors: list[ProgrammeError]
) -> tuple[date | None, str | None]:
    """A re-open's day (today, the default, or later) and its reason."""
    on = today if from_day is None else _parse_day(from_day, "from", errors)
    if on is not None and on < today:
        errors.append(ProgrammeError("from", "the programme re-opens today or later."))
    if on is not None and on > latest_day(today):
        errors.append(ProgrammeError("from", too_late("the programme re-opens", latest_day(today))))
    return on, _parse_reason(reason, errors)


def _reopenable(loaded: _Loaded, rp: Replay, today: date) -> _Ending:
    """The end a re-open lifts: one End programme wrote, not a restart (K167), that stopped the
    run part way, from its start or later and no later than its last day. Raises CantReopen for
    any other run."""
    ending = loaded.ending
    if ending is None:
        raise CantReopen(finished=loaded.status(rp, today) == "ended")
    if ending.restarted:
        raise CantReopen(finished=True, restarted=True)
    if ending.from_date < loaded.run.start or (rp.end is not None and ending.from_date > rp.end):
        raise CantReopen(finished=True)
    return ending


def _reopen_preview_json(
    loaded: _Loaded, ending: _Ending, on: date, why: str | None, when: When
) -> dict[str, Any]:
    """A re-open's preview (P2): its token (`_row_token`), its day and reason, the programme
    week it resumes at, the paused days from the end to the day before it (None when it re-opens
    on the end's own day), and the run's new last day and the Monday of its week."""
    body = {"type": REOPEN_PROGRAMME}
    row = Change(
        seq=max(c.seq for c in loaded.changes) + 1,
        from_date=on,
        made_at=when.local(when.now),
        body=body,
        reason=why,
    )
    after = replay(loaded.run, [*loaded.changes, row], sealed=loaded.sealed, until=when.today)
    last = after.end
    gap = ending.from_date < on
    return {
        "preview": True,
        "rev": _row_token(loaded, body, on, why, when),
        "reopen": {
            "from": on.isoformat(),
            "reason": why,
            "week": after.day(on).programme_week,
            "paused": {"from": ending.from_date.isoformat(), "to": (on - _DAY).isoformat()}
            if gap
            else None,
            "end": _iso(last),
            "lastWeek": None if last is None else _monday(last).isoformat(),
        },
    }


def _reopen_checked(
    loaded: _Loaded, rp: Replay, on: date | None, errors: list[ProgrammeError], today: date
) -> tuple[_Ending, date]:
    """The end a re-open lifts and its day, once the run is one to re-open and the day is no
    earlier than the end's own. Raises CantReopen, or ProgrammeInvalid with every problem."""
    ending = _reopenable(loaded, rp, today)
    if on is not None and today <= on < ending.from_date:
        errors.append(
            ProgrammeError(
                "from",
                f"the programme ends from {ending.from_date.isoformat()}, so it re-opens from that "
                "day or later.",
            )
        )
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    return ending, on


def preview_reopen(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
) -> dict[str, Any] | None:
    """A re-open previewed, for an agent (P2): what `reopen_run` would do, and the token that
    confirms it. Writes nothing beyond sealing. None when the tracker has no run.

    Raises CantReopen, or ProgrammeInvalid with every problem."""
    errors: list[ProgrammeError] = []
    on, why = _reopen_args(from_day, reason, when.today, errors)
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    ending, on = _reopen_checked(loaded, rp, on, errors, when.today)
    return _reopen_preview_json(loaded, ending, on, why, when)


def reopen_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    rev: object,
    when: When,
    quota: int,
    source: str = APP,
) -> TrackerRun | None:
    """Re-open a run End programme stopped part way (K165), as a confirm of `preview_reopen`:
    from a day, today (the default) or later, and no earlier than the end's own. It appends a
    `reopen-programme` row; the replay then reads the days from the end to the day before as a
    pause of the whole programme, resumed at the paused week. It seals those days up to yesterday,
    writes the weeks the end hid and today's week and every later one, moves the tracker's end
    week to the run's new last day (later: K122's one exception), and stores the status. None when
    the tracker has no run.

    `rev` must be the preview's token on the log as it is now, checked inside the write's
    transaction; otherwise it raises StaleRun with a fresh preview. Raises CantReopen,
    ProgrammeInvalid with every problem, or QuotaExceeded; any of them writes nothing."""
    errors: list[ProgrammeError] = []
    on, why = _reopen_args(from_day, reason, when.today, errors)
    if not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = _sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    _, on = _reopen_checked(*found, on, errors, when.today)
    with transaction(conn):
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        loaded = _seal(conn, user_id, loaded, when)
        if loaded.ending is None:  # pragma: no cover (re-opened since the check above)
            raise CantReopen(finished=False)
        if rev != _row_token(loaded, {"type": REOPEN_PROGRAMME}, on, why, when):
            raise StaleRun(_reopen_preview_json(loaded, loaded.ending, on, why, when))
        before = usage(conn, user_id)
        ended = load_tracker(conn, user_id, tracker_id)
        assert ended is not None and ended["endWeek"] is not None  # an end always sets it
        conn.execute(
            "INSERT INTO run_changes"
            " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_id,
                tracker_id,
                max(c.seq for c in loaded.changes) + 1,
                when.now,
                on.isoformat(),
                json.dumps({"type": REOPEN_PROGRAMME}),
                why or "",
                source,
            ),
        )
        loaded = _load_run(conn, user_id, tracker_id, when)
        assert loaded is not None
        # The days from the end to yesterday, never sealed while it was ended, read as paused.
        loaded = _seal(conn, user_id, loaded, when)
        rp = loaded.replay(until=when.today)
        hidden = date.fromisoformat(ended["endWeek"])
        _write_weeks(conn, user_id, tracker_id, rp, when.today, hidden=hidden)
        _set_end_week(conn, user_id, tracker_id, loaded.last_day(rp))
        _store_status(conn, user_id, loaded, rp, when.today)
        conn.execute(
            "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
            (user_id, tracker_id),
        )
        _check_growth(before, usage(conn, user_id), quota)
    tracker = load_tracker(conn, user_id, tracker_id)
    assert tracker is not None
    return TrackerRun(tracker, _run_json(conn, user_id, loaded, rp, when))


# -- export and import --


def _export_programmes(conn: sqlite3.Connection, user_id: int) -> list[dict[str, Any]]:
    return [
        {
            "id": r["id"],
            "doc": json.loads(r["doc_json"]),
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
        }
        for r in conn.execute(
            "SELECT id, doc_json, created_at, updated_at FROM programmes WHERE user_id = ?"
            " ORDER BY created_at, id",
            (user_id,),
        )
    ]


def _event_json(r: sqlite3.Row) -> MarkEventFile:
    """One mark event as a file carries it; `sets` only when the day had a count (K198)."""
    event: MarkEventFile = {
        "date": r["date"],
        "item": r["item_id"],
        "mark": r["mark"],
        "enteredAt": r["entered_at"],
        "source": r["source"],
        "late": bool(r["late"]),
    }
    if r["sets"]:
        event["sets"] = r["sets"]
    return event


def _export_runs(conn: sqlite3.Connection, user_id: int) -> list[RunFile]:
    runs: list[RunFile] = []
    for row in conn.execute(
        "SELECT tracker_id, programme_id, doc_json, params_json, start_date FROM programme_runs"
        " WHERE user_id = ? ORDER BY tracker_id",
        (user_id,),
    ).fetchall():
        key = (user_id, row["tracker_id"])
        runs.append(
            {
                "tracker": row["tracker_id"],
                "programmeId": row["programme_id"],
                "doc": json.loads(row["doc_json"]),
                "params": json.loads(row["params_json"]),
                "start": row["start_date"],
                "changes": [
                    {
                        "seq": r["seq"],
                        "madeAt": r["made_at"],
                        "from": r["from_date"],
                        "change": json.loads(r["change_json"]),
                        "reason": r["reason"] or None,
                        "source": r["source"],
                        "undoneBy": r["undone_by"],
                    }
                    for r in conn.execute(
                        "SELECT seq, made_at, from_date, change_json, reason, source, undone_by"
                        " FROM run_changes WHERE user_id = ? AND tracker_id = ? ORDER BY seq",
                        key,
                    )
                ],
                "days": [
                    {
                        "date": r["date"],
                        "programmeWeek": r["programme_week"],
                        "plan": json.loads(r["items_json"]),
                        "sealedAt": r["sealed_at"],
                    }
                    for r in conn.execute(
                        "SELECT date, programme_week, items_json, sealed_at FROM programme_days"
                        " WHERE user_id = ? AND tracker_id = ? ORDER BY date",
                        key,
                    )
                ],
                "marks": [
                    _event_json(r)
                    for r in conn.execute(
                        "SELECT date, item_id, mark, entered_at, source, late, sets"
                        " FROM mark_events WHERE user_id = ? AND tracker_id = ? ORDER BY id",
                        key,
                    )
                ],
            }
        )
    return runs


def _import_programmes(
    conn: sqlite3.Connection, user_id: int, programmes: list[ProgrammeFile]
) -> int:
    """Add the file's library programmes the account has no id for, up to MAX_PROGRAMMES, each
    with its times. One the format refuses, or over the size cap, is passed over."""
    taken = {
        r["id"] for r in conn.execute("SELECT id FROM programmes WHERE user_id = ?", (user_id,))
    }
    added = 0
    for p in programmes:
        if p["id"] in taken or len(taken) >= MAX_PROGRAMMES or programme_problems(p["doc"]):
            continue
        conn.execute(
            "INSERT INTO programmes (user_id, id, name, doc_json, rev, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, 1, ?, ?)",
            (
                user_id,
                p["id"],
                parse_programme(p["doc"]).name,
                encode_programme(p["doc"]),
                p["createdAt"],
                p["updatedAt"],
            ),
        )
        taken.add(p["id"])
        added += 1
    return added


#: No run is older than this: the app had no programmes before November 2026.
FIRST_RUN = date(2026, 1, 1)
#: The changes a file's run may have, each hand-edit a change drops counted as one more.
MAX_RUN_LOG = 2000


def _change_fits(body: Mapping[str, object], weeks: int) -> bool:
    """Whether a file's change has the weeks one made in the app has: a pause's 1 to MAX_SPAN,
    or none given, and a programme week from 1 to the programme's `weeks`."""
    kind = body.get("type")
    if kind in ("pause-programme", "pause-activity") and "weeks" in body:
        return whole_in(body["weeks"], 1, MAX_SPAN) is not None
    if kind in ("go-to-week", "edit-week"):
        return whole_in(body.get("week"), 1, weeks) is not None
    return True


def _reopens_fit(changes: list[RunChangeFile]) -> bool:
    """Whether each re-open in a file's log can lift its end: none is undone, and none is from a
    day before its end's (K165). The app makes no other."""
    undone = {c["seq"] for c in changes if c["undoneBy"] is not None}
    undone |= {c["change"]["change"] for c in changes if c["change"].get("type") == "undo"}
    end: str | None = None
    for c in sorted(changes, key=lambda c: c["seq"]):
        kind = c["change"].get("type")
        if kind == END_PROGRAMME:
            end = c["from"]
        elif kind == REOPEN_PROGRAMME:
            if c["seq"] in undone or (end is not None and c["from"] < end):
                return False
            end = None
    return True


@dataclass(frozen=True)
class _FileRun:
    """A file's run that passed `_file_run`, with the rows an import writes for it. It holds
    their text and never the replay they come from, which is many times larger."""

    run: RunFile
    status: str
    #: The past days the import seals.
    days: Mapping[date, tuple[int | None, str]]
    weeks: _Weeks

    @property
    def size(self) -> int:
        """The new days' and the weeks' share of the quota, as `usage` counts them."""
        days = sum(len(text.encode()) + RUN_ROW_BYTES for _, text in self.days.values())
        return days + sum(_plan_bytes(text, None) for text in self.weeks.items.values())


def _file_run(run: RunFile, kind: str, when: When) -> _FileRun | None:
    """A file's run ready to store, or None for one that can't be: its dates are ones a run can
    have, its log no longer than MAX_RUN_LOG, its document passes the format and has the tracker's
    kind, its parameters fit, its changes are ones the app could have made, every sealed day
    reads, and its log replays. The replay comes last, on a run the checks before it keep to a few
    years."""
    first, last = FIRST_RUN.isoformat(), latest_day(when.today).isoformat()
    log_rows = run["changes"]
    dates = [run["start"], *(c["from"] for c in log_rows), *(d["date"] for d in run["days"])]
    if not all(first <= day <= last for day in dates):
        log.info("a run in an import has a date no run can have, so it is passed over")
        return None
    try:
        if sum(1 + len(c["change"].get("dropHandEdits") or ()) for c in log_rows) > MAX_RUN_LOG:
            raise ValueError
        started = _stored_run(run["doc"], run["params"], run["start"])
        programme = started.programme
        if programme.kind != kind or not _reopens_fit(log_rows):
            raise ValueError
        if not all(_change_fits(c["change"], programme.weeks) for c in log_rows):
            raise ValueError
        sealed = {date.fromisoformat(d["date"]): day_from_json(d["plan"]) for d in run["days"]}
        for d in run["days"]:
            plan = sealed[date.fromisoformat(d["date"])]
            if plan.programme_week != d["programmeWeek"] or plan.date.isoformat() != d["date"]:
                raise ValueError
        changes = tuple(
            Change(
                seq=c["seq"],
                from_date=date.fromisoformat(c["from"]),
                made_at=when.local(c["madeAt"]),
                body=c["change"],
                reason=c["reason"],
                undone_by=c["undoneBy"],
            )
            for c in sorted(log_rows, key=lambda c: c["seq"])
        )
        loaded = _Loaded(
            tracker_id=run["tracker"],
            programme_id=run["programmeId"],
            doc=run["doc"],
            params=run["params"],
            run=started,
            changes=changes,
            sources={c["seq"]: c["source"] for c in log_rows},
            made={c["seq"]: c["madeAt"] for c in log_rows},
            sealed=sealed,
            ending=_ending_of(changes),
            stored_status="running",
            most=MAX_ACTIVITIES,
        )
        days = _unsealed(loaded, when)
        loaded = _with_days(loaded, days)
        rp = loaded.replay(until=when.today)
        if most_at_once(rp) > MAX_ACTIVITIES:
            raise ValueError
        weeks = _run_weeks(rp, when.today, ended_after=loaded.ended_after)
        return _FileRun(run, loaded.status(rp, when.today), days, weeks)
    except Exception as e:  # whatever a file holds, a run that doesn't read costs only itself
        # The error's class alone: its message can quote the file.
        log.info("a run in an import doesn't read (%s), so it is passed over", type(e).__name__)
        return None


def _file_runs(
    runs: list[RunFile], kinds: Mapping[str, str], when: When, quota: int
) -> list[_FileRun]:
    """A file's runs ready to store, for the trackers of `kinds`. Raises QuotaExceeded as soon as
    their days and weeks alone are over the quota, so the runs after that are never replayed."""
    out: list[_FileRun] = []
    size = 0
    for run in runs:
        if run["tracker"] not in kinds:
            continue
        ready = _file_run(run, kinds[run["tracker"]], when)
        if ready is not None:
            out.append(ready)
            size += ready.size
            _check_growth(0, size, quota)
    return out


def _import_run(conn: sqlite3.Connection, user_id: int, run: RunFile) -> None:
    key = (user_id, run["tracker"])
    conn.execute(
        "INSERT INTO programme_runs"
        " (user_id, tracker_id, programme_id, doc_json, params_json, start_date, status, rev)"
        " VALUES (?, ?, ?, ?, ?, ?, 'running', 1)",
        (
            *key,
            run["programmeId"],
            encode_programme(run["doc"]),
            json.dumps(run["params"]),
            run["start"],
        ),
    )
    conn.executemany(
        "INSERT INTO run_changes (user_id, tracker_id, seq, made_at, from_date, change_json,"
        " reason, source, undone_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                *key,
                c["seq"],
                c["madeAt"],
                c["from"],
                json.dumps(c["change"], ensure_ascii=False),
                c["reason"] or "",
                c["source"],
                c["undoneBy"],
            )
            for c in run["changes"]
        ],
    )
    conn.executemany(
        "INSERT INTO programme_days (user_id, tracker_id, date, programme_week, items_json,"
        " sealed_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (
                *key,
                d["date"],
                d["programmeWeek"],
                json.dumps(d["plan"], ensure_ascii=False, separators=(",", ":")),
                d["sealedAt"],
            )
            for d in run["days"]
        ],
    )
    _insert_mark_events(conn, user_id, run["tracker"], run["marks"])


def _insert_mark_events(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, marks: list[MarkEventFile]
) -> None:
    conn.executemany(
        "INSERT INTO mark_events"
        " (user_id, tracker_id, date, item_id, mark, entered_at, source, late, sets)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                user_id,
                tracker_id,
                m["date"],
                m["item"],
                m["mark"],
                m["enteredAt"],
                m["source"],
                int(m["late"]),
                m.get("sets"),
            )
            for m in marks
        ],
    )


# --- Ask's history (docs/api.md §3.2) -------------------------------------------------------------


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
            _check_growth(before, before + turn_bytes(turn), quota)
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


def _insert_conversation(conn: sqlite3.Connection, user_id: int, c: Conversation) -> None:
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


# --- export and import ---------------------------------------------------------------------------


def export_file(conn: sqlite3.Connection, user_id: int, now: int) -> dict[str, Any]:
    """The file Settings → Export writes, version 7: the trackers, ended ones included, each
    tracker's plans and log under `sections` and its items' details under `details`, both by
    tracker id; the settings; Ask's conversations, which only the server holds; and, when the
    account has any, the programme library (`programmes`) and the runs (`runs`), each with its
    log, sealed days and mark events. Seal the runs first (`seal_runs`): an export is a read, all of
    it at one moment (`reading`).

    Version 7 holds every row of each item's details by week (`load_details`), a cleared week's
    `{}` included, without revisions."""
    with reading(conn):
        trackers: list[TrackerInfo] = []
        sections: dict[str, Any] = {}
        details: dict[str, DetailsMap] = {}
        for t in load_trackers(conn, user_id):
            info: dict[str, Any] = {k: v for k, v in t.items() if k != "rev"}
            trackers.append(info)  # type: ignore[arg-type]
            plans = _load_plans(conn, user_id, t["id"])
            sections[t["id"]] = {"plans": plans, "log": load_log(conn, user_id, t["id"])}
            # Counted sets (K198) take no new version: only a section with any carries them. Rest
            # days (K218) and the plans' day values (`planDays`) likewise.
            counts = load_counts(conn, user_id, t["id"])
            if counts:
                sections[t["id"]]["counts"] = counts
            rest = load_rest(conn, user_id, t["id"])
            if rest:
                sections[t["id"]]["rest"] = rest
            plan_days = load_plan_days(conn, user_id, t["id"], t["kind"], plans)
            if plan_days:
                sections[t["id"]]["planDays"] = plan_days
            details[t["id"]] = load_details(conn, user_id, t["id"])
        file: dict[str, Any] = {
            "format": EXPORT_FORMAT,
            "version": EXPORT_VERSION,
            # JavaScript's toISOString shape, milliseconds included.
            "exportedAt": datetime.fromtimestamp(now, UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "trackers": trackers,
            "sections": sections,
            "details": details,
            "settings": load_settings(conn, user_id),
            "conversations": load_conversations(conn, user_id),
        }
        # The library and the runs come with no new version, and only when the account has any, so
        # a file without them reads as it did.
        programmes, runs = _export_programmes(conn, user_id), _export_runs(conn, user_id)
        if programmes:
            file["programmes"] = programmes
        if runs:
            file["runs"] = runs
    return file


def _new_trackers(have: Collection[str], data: ExportData) -> list[TrackerInfo]:
    """The file's trackers that an account with the ids `have` takes: those it has no id for, in
    the file's order, up to MAX_TRACKERS in all."""
    new = [t for t in data["trackers"] if t["id"] not in have]
    return sorted(new, key=lambda t: t["position"])[: max(0, MAX_TRACKERS - len(have))]


def _add_trackers(conn: sqlite3.Connection, user_id: int, data: ExportData) -> dict[str, TypeId]:
    """Add the file's trackers the user has no id for, after the user's own in the file's order,
    up to MAX_TRACKERS; each keeps its name, kind, daily target, weeks and colour. A
    tracker the user has is never changed, and never ended. Returns the kind of every tracker the
    user now has."""
    have = {t["id"]: t["kind"] for t in load_trackers(conn, user_id)}
    position = _next_position(conn, user_id)
    for t in _new_trackers(have, data):
        _insert_tracker(conn, user_id, {**t, "position": position})
        have[t["id"]] = t["kind"]
        position += 1
    return have


def import_data(
    conn: sqlite3.Connection,
    user_id: int,
    data: ExportData,
    *,
    quota: int,
    when: When | None = None,
) -> ImportResult:
    """Merge a parsed export in, never deleting (architecture.md §4); returns what it added.

    The file's trackers the user lacks come first (`_add_trackers`). Then each tracker's data
    merges by id: a file from before version 6 has only the first three. Data for a tracker the
    user doesn't have, or has with another kind, is passed over.

    Programmes (docs/specs/2026-11-17-programmes.md §11.2): the file's library programmes the
    account has no id for are added. A run comes whole, with its log, sealed days and mark
    events, and only with a tracker this import adds; one the app could not have made, or whose
    document, parameters, days or log don't read, is passed over (`_file_run`), and its tracker
    comes in as an ordinary one. A programme tracker the account already has takes nothing from a
    file: its plans are its run's, and its past days are locked. `when` is today and the time zone
    the log's times are read in; it defaults as `state`'s does.

    The runs are checked, and what each one stores worked out, before the transaction: a replay
    takes time, and other people's writes would wait for it. A stored run has its days up to
    yesterday sealed and its weeks written here, not at the next read, so the quota counts all of
    it (K459).

    Details merge by item. An item with any rows keeps them all. A cleared row
    (`{}`) is the account's own, so an item whose rows are all cleared takes nothing (F6). An item
    with no rows takes every row of the file's, each at revision 1. The file's rows already have
    their weeks: `parse_export` puts a version 6 file's documents at each tracker's first week
    (D3).

    Rest days (K218) add up, per week and day: an import never clears one. The
    result counts the days added under `rest` when the file carries any. Their rows count
    towards the quota, as every row the import adds does.

    A plan's day values come only with a week the import adds, as its plan does, so a week the
    account has keeps its own, none included. A run that is stored takes its tracker's day values
    off again: a programme tracker's plans hold none."""
    weeks = ticks = details = rest_added = 0
    when = when or When(int(time.time()), ZoneInfo(DEFAULT_TIMEZONE))
    kinds: dict[str, TypeId] = {s: t.id for s, t in SECTION_TYPES.items()}
    kinds.update({t["id"]: t["kind"] for t in data["trackers"]})
    full = cast(ImportData, data)
    ours = {t["id"] for t in load_trackers(conn, user_id)}
    new = {t["id"]: t["kind"] for t in _new_trackers(ours, data)}
    ready = _file_runs(full.get("runs", []), new, when, quota)
    with_run = {r.run["tracker"] for r in ready}
    with transaction(conn):
        before = usage(conn, user_id)
        had = {t["id"] for t in load_trackers(conn, user_id)}
        locked = set(_run_ids(conn, user_id))
        have = _add_trackers(conn, user_id, data)
        for section, incoming in data["sections"].items():
            if have.get(section) != kinds.get(section) or section in locked:
                continue
            existing: SectionData = {
                "plans": _load_plans(conn, user_id, section),
                "log": load_log(conn, user_id, section),
                "details": load_details(conn, user_id, section),
                "counts": load_counts(conn, user_id, section),
                "rest": load_rest(conn, user_id, section),
            }
            # A day's count goes with the mark it keeps (K198). The file's counts stay only on an
            # item that counts sets on that day in the plan its week shows once merged: the
            # account's plan and day values for a week it has, else the file's (K200, D6). A
            # stored run keeps them on an activity that has ended since, too. The account's own
            # counts are never filtered, so an import deletes nothing.
            merged_days = {
                w: d for w, d in incoming.get("planDays", {}).items() if w not in existing["plans"]
            } | load_plan_days(conn, user_id, section, kinds[section], existing["plans"])
            file_side: SectionData = {
                **incoming,
                "counts": keep_counted(
                    incoming.get("counts", {}),
                    kinds[section],
                    {**incoming["plans"], **existing["plans"]},
                    merged_days,
                    gone=section in with_run,
                ),
            }
            counts = merge_counts(existing, file_side)
            summary = merge_summary(existing, incoming)
            weeks += summary["weeks"]
            ticks += summary["ticks"]
            details += summary["details"]
            rest_added += summary.get("rest", 0)
            # The file's rest days are OR-ed into the account's, so a day set stays set.
            conn.executemany(
                "INSERT INTO rest_days (user_id, section, week, days) VALUES (?, ?, ?, ?)"
                " ON CONFLICT (user_id, section, week) DO UPDATE SET days = days | excluded.days",
                [(user_id, section, w, days) for w, days in incoming.get("rest", {}).items()],
            )
            plan_days = incoming.get("planDays", {})
            for plan_week, items in incoming["plans"].items():
                if plan_week not in existing["plans"]:
                    conn.execute(
                        "INSERT INTO plans (user_id, section, week, items_json, days_json, rev)"
                        " VALUES (?, ?, ?, ?, ?, 1)",
                        (
                            user_id,
                            section,
                            plan_week,
                            json.dumps(items),
                            encode_plan_days(plan_days.get(plan_week, {})),
                        ),
                    )
            for log_week, entries in incoming["log"].items():
                for item_id, days in entries.items():
                    # An all-empty row is kept too, so an export of the result matches the file.
                    # A marked day keeps its mark: SET reads the old row, so `~days` masks off
                    # the days already marked before the file's are OR-ed in. The counts are
                    # merged above, the row's own on its marked days and the file's elsewhere.
                    row_counts = counts.get(log_week, {}).get(item_id, [])
                    conn.execute(
                        "INSERT INTO ticks (user_id, section, week, item_id,"
                        " days, partial, missed, solid, hatch, counts)"
                        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
                        " ON CONFLICT (user_id, section, week, item_id) DO UPDATE SET"
                        " days = days | excluded.days,"
                        " partial = partial | (excluded.partial & ~days),"
                        " missed = missed | (excluded.missed & ~days),"
                        " solid = solid | (excluded.solid & ~days),"
                        " hatch = hatch | (excluded.hatch & ~days),"
                        " counts = excluded.counts",
                        (
                            user_id,
                            section,
                            log_week,
                            item_id,
                            *days_to_masks(days),
                            pack_counts(row_counts),
                        ),
                    )
            # An item with any rows keeps them all, a cleared one too (F6); one with none takes
            # every row of the file's.
            conn.executemany(
                "INSERT INTO item_details (user_id, section, item_id, week, details_json, rev)"
                " VALUES (?, ?, ?, ?, ?, 1)",
                [
                    (user_id, section, item_id, row_week, encode_details(doc))
                    for item_id, by_week in incoming["details"].items()
                    if item_id not in existing["details"]
                    for row_week, doc in by_week.items()
                ],
            )
        # Saved settings stay, but the file's goals and limits fill empty ones (merge_settings).
        saved = load_settings(conn, user_id)
        merged = merge_settings(saved, data["settings"])
        applied = False
        if merged is not None and merged != saved:
            put_settings(conn, user_id, dict(merged))
            applied = True
        # Conversations the account has stay as they are; the file's others are added.
        kept = load_conversations(conn, user_id)
        added = merge_conversations(kept, data.get("conversations", []))[len(kept) :]
        for conversation in added:
            _insert_conversation(conn, user_id, conversation)
        result: ImportResult = {
            "trackers": len(have) - len(had),
            "weeks": weeks,
            "ticks": ticks,
            "details": details,
            "settings": applied,
            "conversations": len(added),
        }
        if any("rest" in s for s in data["sections"].values()):
            result["rest"] = rest_added
        if "programmes" in full:
            result["programmes"] = _import_programmes(conn, user_id, full["programmes"])
        if "runs" in full:
            result["runs"] = 0
            for found in ready:
                tracker = found.run["tracker"]
                if tracker in had or tracker not in have:
                    continue
                _import_run(conn, user_id, found.run)
                _insert_days(conn, user_id, tracker, found.days, when.now)
                # The plans came in with the tracker's data, before the run was read.
                conn.execute(
                    "UPDATE plans SET days_json = NULL WHERE user_id = ? AND section = ?",
                    (user_id, tracker),
                )
                _set_status(conn, user_id, tracker, found.status)
                _store_weeks(conn, user_id, tracker, found.weeks)
                result["runs"] += 1
        # Raising inside the transaction rolls the whole merge back.
        _check_growth(before, usage(conn, user_id), quota)
    return result
