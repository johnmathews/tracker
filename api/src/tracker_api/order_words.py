"""The order of the programmes in the words an agent reads and sends: a programme by its tracker's
name, "rest" for a rest day, and the days as weekdays and dates
(docs/specs/2027-01-01-programme-order.md §8). `places_listed` writes them, and `places_sent` reads
them back. The order itself is `order_store`'s."""

import hashlib
import json
import logging
import sqlite3
from collections.abc import Mapping, Sequence
from datetime import date
from typing import Any, NamedTuple, TypedDict

from . import order_store
from .programme import ProgrammeError, ProgrammeInvalid
from .programme_order import PLACES
from .run_store import run_summaries
from .shapes import WEEKDAYS, Tracker, Weekday
from .store import When
from .tracker_store import has_run, load_trackers
from .week_store import load_plans

log = logging.getLogger(__name__)

#: How a rest day is written, in a place read or sent.
REST = "rest"


class PlaceListed(TypedDict):
    """One of the order's seven places."""

    #: The programme's tracker by name, or "rest", as `set_programme_order` takes it.
    place: str
    #: The tracker's id; None for a rest day.
    tracker: str | None
    #: Its session's activities, by name.
    activities: list[str]
    #: A rest day, or a programme with nothing to do then: paused, ended or not started.
    rest: bool
    #: The next day it comes, when each session is done on its day; None once it is passed over.
    day: Weekday | None
    date: str | None
    #: The day its session was done out of turn, so the place is passed over once.
    done: str | None


def read_order(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any] | None:
    """`order_store.read_order` for a reader that answers about more than the order: one that
    can't be worked out is logged and reads as none, as the state leaves it out."""
    try:
        return order_store.read_order(conn, user_id, when)
    except sqlite3.Error:
        raise
    except Exception:
        log.exception("the order can't be read, so the tools leave it out")
        return None


def order_planning(
    conn: sqlite3.Connection, user_id: int, tracker: str, when: When
) -> dict[str, Any] | None:
    """`read_order` for a reader of one tracker: None at once for one that follows no programme,
    since working the order out replays every programme in it."""
    return read_order(conn, user_id, when) if has_run(conn, user_id, tracker) else None


def places_listed(
    conn: sqlite3.Connection, user_id: int, order_rows: Sequence[order_store.OrderRow]
) -> list[PlaceListed]:
    """The places as an agent reads them, today's first."""
    trackers = {t["id"]: t["name"] for t in load_trackers(conn, user_id)}
    activities = {
        t: _activities(conn, user_id, t) for r in order_rows if (t := r["tracker"]) is not None
    }

    def listed(row: order_store.OrderRow) -> PlaceListed:
        tracker, on = row["tracker"], row["date"]
        names = {} if tracker is None else activities[tracker]
        return {
            "place": REST if tracker is None else trackers[tracker],
            "tracker": tracker,
            "activities": [names.get(i, i) for i in row["items"]],
            "rest": not row["runs"],
            "day": None if on is None else WEEKDAYS[date.fromisoformat(on).weekday()],
            "date": on,
            "done": row["done"],
        }

    return [listed(r) for r in order_rows]


def order_listed(
    conn: sqlite3.Connection, user_id: int, order: Mapping[str, Any] | None
) -> list[PlaceListed] | None:
    """An order's places as an agent reads them, or None for no order."""
    return None if order is None else places_listed(conn, user_id, order["rows"])


def _activities(conn: sqlite3.Connection, user_id: int, tracker: str) -> dict[str, str]:
    """A programme's activities, each id's name in the latest week that has it."""
    # By week, the earliest first.
    plans = load_plans(conn, user_id, tracker)
    return {it["id"]: it["name"] for items in plans.values() for it in items}


class Preview(NamedTuple):
    """An order as it would be, unsaved."""

    rows: list[order_store.OrderRow]
    #: The rev of the order it changes, which the save checks; None for the account's first.
    made_on: str | None
    #: What confirms it: these places, on that order, giving these rows. The rows have the days,
    #: so it ends with the day, and with a mark that moves a first order, which has no rev.
    rev: str


def preview(
    conn: sqlite3.Connection,
    user_id: int,
    order: Mapping[str, Any] | None,
    places: list[str | None],
    when: When,
) -> Preview:
    """What saving `places` would give, in place of `order`, the one just read. It stores nothing
    of them."""
    made_on = _rev(order)
    try:
        rows = order_store.preview_order(conn, user_id, places, made_on, when)
    except order_store.OrderMoved as e:
        # Another device changed it since that read: this previews the places on its order.
        made_on = _rev(e.order)
        rows = order_store.preview_order(conn, user_id, places, made_on, when)
    seen = json.dumps([made_on, places, rows], sort_keys=True)
    return Preview(rows, made_on, hashlib.sha256(seen.encode()).hexdigest()[:16])


def _rev(order: Mapping[str, Any] | None) -> str | None:
    return None if order is None else order["rev"]


def places_sent(
    conn: sqlite3.Connection,
    user_id: int,
    order: Mapping[str, Any] | None,
    sent: Sequence[str],
    when: When,
) -> list[str | None]:
    """The places an agent sends to go in place of `order`, each a programme's tracker by id or by
    name without regard to case, or "rest", as `order_store` takes them. Only the account's own
    trackers are looked up. Raises ProgrammeInvalid with every place that can't be had, and what
    to send instead."""
    if len(sent) != PLACES:
        message = (
            f"the order has seven places, and this has {len(sent)}; send all seven, each a "
            'programme\'s tracker by name or id, or "rest".'
        )
        raise ProgrammeInvalid([ProgrammeError("places", message)])
    placed = set() if order is None else {r["tracker"] for r in order["rows"]}
    trackers = load_trackers(conn, user_id)
    runs = run_summaries(conn, user_id, when)
    live = [t for t in trackers if t["id"] in runs and runs[t["id"]]["status"] != "ended"]

    def why_not(found: Sequence[Tracker], ref: str) -> str:
        if not ref:
            return "this place is blank"
        if not found:
            return f"no programme has the id or name {ref!r}"
        name, tracker_id = found[0]["name"], found[0]["id"]
        if tracker_id in runs:
            return f"{name} has ended, so it can't have a place"
        if has_run(conn, user_id, tracker_id):
            return f"{name}'s programme can't be read right now"
        return f"{name} is a tracker without a programme, so it can't have a place"

    def place(ref: str) -> str | None:
        """The tracker `ref` names, or None for a rest day; ValueError says what is wrong."""
        named = [t for t in trackers if t["id"] == ref]
        if not named and ref.casefold() == REST:
            return None
        named = named or [t for t in trackers if t["name"].strip().casefold() == ref.casefold()]
        # A restart's new tracker has the old one's name, so a running programme comes first. One
        # that has ended can only keep a place it has.
        able = [t for t in named if t in live] or [t for t in named if t["id"] in placed]
        if len(able) > 1:
            ids = ", ".join(t["id"] for t in able)
            raise ValueError(
                f"{len(able)} programmes are named {able[0]['name']}; send the id of one: {ids}."
            )
        if not able:
            raise ValueError(f"{why_not(named, ref)}; {_to_send(live)}")
        return able[0]["id"]

    out: list[str | None] = []
    errors: list[ProgrammeError] = []
    for n, ref in enumerate(sent):
        try:
            out.append(place(ref.strip()))
        except ValueError as e:
            errors.append(ProgrammeError(f"places[{n}]", str(e)))
    if errors:
        raise ProgrammeInvalid(errors)
    return out


def _to_send(live: Sequence[Tracker]) -> str:
    """What a place can be, for a refusal."""
    if not live:
        return 'none is running: start one with start_programme, or send "rest" for a rest day.'
    names = list(dict.fromkeys(t["name"] for t in live))
    listed = " or ".join([", ".join(names[:-1]), names[-1]] if len(names) > 1 else names)
    return f'send {listed}, or "rest" for a rest day.'
