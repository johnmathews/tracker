"""What every part of the store shares: how much an account may hold (`usage`, `check_growth`),
the refusals a write can raise, and now in the server's time zone (`When`)."""

import sqlite3
from dataclasses import dataclass
from datetime import date, datetime, timedelta, tzinfo
from decimal import Decimal
from typing import Any, Literal

from .shapes import Invalid, Tracker, Turn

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
ONE_DAY = timedelta(days=1)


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
    the same for the programmes' order and each of its planned days;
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
        " + (SELECT :row * count(*) FROM mark_events WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(state_json AS BLOB))"
        "  + length(CAST(edits_json AS BLOB)) + length(CAST(spans_json AS BLOB)) + :row), 0)"
        "  FROM programme_orders WHERE user_id = :user)"
        " + (SELECT coalesce(sum(length(CAST(items_json AS BLOB)) + :row), 0)"
        "  FROM programme_order_days WHERE user_id = :user)",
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


def check_growth(before: int, after: int, quota: int) -> None:
    # Level or shrinking writes always pass, so a full account can still trim itself.
    if after > before and after > quota:
        raise QuotaExceeded


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def week_after(day: date) -> str:
    """The first Monday after `day`: the week a tracker whose last day is `day` no longer shows
    in (K122)."""
    return (week_start(day) + timedelta(weeks=1)).isoformat()


def plain_number(n: Decimal) -> int | float:
    return int(n) if n == n.to_integral_value() else float(n)


def iso_day(day: date | None) -> str | None:
    return None if day is None else day.isoformat()
