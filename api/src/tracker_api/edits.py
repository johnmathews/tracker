"""The MCP write tools' rules: change one item, one day's mark, one rest day or the daily targets,
as the web app's stores do (docs/api.md §3.1).

Each operation mirrors a store action in src/stores/planner.ts, src/stores/cardio.ts and
src/stores/diet.ts:

- **A tracker is the user's own** (spec §1, §2). Each operation names one by its id, or its name
  without regard to case (`insights.find_tracker`), and refuses one the user doesn't have. Its
  kind decides the item's fields and marks. A week the tracker doesn't show in is refused: one
  before it started, or one from its end on. Its earlier weeks still take changes.

- **A week is owned before it changes** (`own_week`, the stores' `own()`). A week with no plan of
  its own first gets a copy of the plan it shows, so the change never reaches the week it was
  carried from. The copy is a create at `rev` 0, which P7 makes safe to repeat.
- **Items are checked strictly** (`validate.strict_item`, plus the ranges the app's forms allow),
  and refused by name rather than clamped or dropped. A refusal changes nothing.
- **Plan writes go through `data.put_plan`'s rules** (`put_plan_locked`). A newer `rev` on the
  server means another device saved the week since it was read: the operation re-reads the week
  and runs again, up to `MAX_TRIES` times in all.
- **A change to an item counts from a day** (`update_item`, docs/api.md §3.1): today by default
  in the current week, Monday (the whole week) in any other. The fields it gives that follow the
  day (`validate.DAY_FIELDS`) take their new values from that day to Sunday, Sunday's in the
  week's items; the days before keep theirs as the week's day values, sent with the items so the
  stored days are exactly the change (`_change_from`, the app's `changeFrom`). Adding and removing
  an item stay weekly: they send no day values, so the week keeps its own (D4).
- **A note is the item's notes for this week and the weeks after it**: its details, as its row
  and its page in the app read them. `recommended_days` (K415) are in the same details and follow
  every rule of a note. Both go to `data.set_details_locked` at today's week
  (`config.this_week()`, the asker's), whatever week the call names, so the weeks after it without
  a row of their own follow it and earlier weeks keep theirs. It runs in the same transaction as
  the plan write, so a refused note leaves the plan as it was. A note alone changes no plan, so it
  copies no week. Results give each item's notes as today's week shows them: the ones a note
  replaces.
- **A programme tracker's plan is its programme's** (programmes spec §11.1, §11.3). Adding,
  changing or removing one of its items is refused with a pointer to `change_programme`; a note
  alone still goes through, since it changes no plan. Its marks follow the lock (§8): today's and
  yesterday's are open, yesterday's is recorded as late, an earlier day's is refused by date. Its
  weeks are never owned here: the engine writes every one of them.
- **A rest day is the day's, not an item's** (K218, K220). Setting or clearing one never owns the
  week, so a carried week goes on following its source, and it writes no mark event. On a
  programme tracker it follows the marks' lock; a later day can be set, to plan one ahead.

Tools speak the app's words (`times_a_week`, `seconds`, `note` …); `WORDS` maps them to the stored
keys, and results come back in the same words, the items with their notes, so an agent can undo a
change by hand from what the call returned. Every operation raises `EditError`, a `ValueError`
whose `field` names what to fix.
"""

import copy
import json
import math
import secrets
import sqlite3
import time
from collections.abc import Callable, Container, Mapping
from datetime import date, timedelta
from typing import Any, NamedTuple, NotRequired, TypedDict

from . import data
from .config import Config
from .data import (
    APP,
    DetailsTooLarge,
    LockedDay,
    PlanSaved,
    QuotaExceeded,
    When,
    has_run,
    load_rest,
    load_settings,
    load_tracked,
)
from .db import transaction
from .insights import (
    InsightsError,
    daily_goal,
    default_items,
    find_tracker,
    is_monday,
    monday_of,
    not_shown,
    plan_source,
    rest_in,
    week_items,
)
from .types import CARDIO, FOOD, HABIT, MOBILITY, STRENGTH, TYPES, TypeId
from .validate import (
    ANSWER_MEASURES,
    BLANK,
    COUNTED_KINDS,
    DAY_FIELDS,
    MARK_KINDS,
    MAX_CARDIO_DURATION,
    MAX_COUNT,
    MAX_DAILY_PICK,
    MAX_DETAILS_NOTES,
    MAX_DISTANCE,
    MAX_DURATION,
    MAX_GROUP,
    MAX_ITEM_ID,
    MAX_PER_DAY,
    MAX_RECOVERY_COUNT,
    MAX_SETS,
    MAX_TARGET,
    MAX_UNIT,
    MAX_WEIGHT,
    MEASURED_KINDS,
    MEASURES,
    MIN_DAILY_PICK,
    MIN_PER_DAY,
    MIN_TARGET,
    RECOVERY_MAX,
    WEEKDAYS,
    YES_MEASURE,
    AnswerMeasure,
    Counts,
    Days,
    DayValues,
    Details,
    Item,
    Mark,
    MarkKind,
    Measure,
    PlanDays,
    Tracked,
    Tracker,
    Weekday,
    counted_sets,
    day_items,
    day_value,
    is_mark,
    is_recovery,
    is_week,
    is_word,
    js_trim,
    normalise_group,
    normalise_kind_items,
    normalise_plan_days,
    normalise_weekdays,
    parse_json,
    recovery_days,
    strict_kind_item,
    week_goal_of,
)

#: The tools' words for an item's fields, and the key each is stored under: in the week's plan,
#: but `notes` and `recommendedDays` in the item's details.
WORDS: dict[str, str] = {
    "name": "name",
    "measure": "measure",
    "sets": "sets",
    "reps": "reps",
    "seconds": "duration",
    "per_side": "perSide",
    "weight_kg": "weight",
    "distance_km": "distance",
    "per_day": "perDay",
    "unit": "unit",
    "times_a_week": "target",
    "group": "group",
    "note": "notes",
    "recommended_days": "recommendedDays",
}
#: The fields kept in an item's details, not in the week's plan.
DETAIL_WORDS = ("note", "recommended_days")
KEYS: dict[str, str] = {key: word for word, key in WORDS.items()}
#: The fields a food or a habit has (K424): `per_day` and `unit` only when its measure is a count.
ANSWERED_WORDS = ("name", "measure", "per_day", "unit", "times_a_week", *DETAIL_WORDS)
#: The fields a cardio item has (K90): `seconds` is the whole session's, not a set's.
CARDIO_WORDS = ("name", "seconds", "distance_km", "times_a_week", *DETAIL_WORDS)
#: The fields an exercise has: a mobility item's are these without `weight_kg`.
EXERCISE_WORDS = tuple(w for w in WORDS if w not in ("distance_km", "per_day", "unit"))
#: Each type's fields, and the words its refusals use for one item of it.
TYPE_WORDS: dict[TypeId, tuple[str, ...]] = {
    STRENGTH.id: EXERCISE_WORDS,
    CARDIO.id: CARDIO_WORDS,
    FOOD.id: ANSWERED_WORDS,
    MOBILITY.id: tuple(w for w in EXERCISE_WORDS if w != "weight_kg"),
    HABIT.id: ANSWERED_WORDS,
}
AN_ITEM: dict[TypeId, str] = {
    STRENGTH.id: "an exercise",
    CARDIO.id: "a cardio item",
    FOOD.id: "a food",
    MOBILITY.id: "a mobility item",
    HABIT.id: "a habit",
}
#: What an exercise counts, in the tools' words (K238-K241): reps and time are stored as no
#: `measure` at all, time read from the seconds; steps and run as their `measure`.
TOOL_MEASURES = ("reps", "time", "steps", "run")
#: How a food or a habit is answered, in the tools' words (K424): yes or no is stored as no
#: `measure` at all.
TOOL_ANSWERS = (YES_MEASURE, *ANSWER_MEASURES)
#: The mark kinds a food's or a habit's measure has, besides a count's, which takes a number.
ANSWER_MARKS: dict[str, tuple[MarkKind, ...]] = {
    YES_MEASURE: ("great", "missed"),
    "light": MARK_KINDS,
}
#: The app's Reps field takes four digits.
MAX_REPS = 9999
#: Whole-number fields and their bounds: the app's forms allow no more. 0 clears sets and seconds.
WHOLE: dict[str, tuple[int, int]] = {
    "sets": (0, MAX_SETS),
    "reps": (0, MAX_REPS),
    "seconds": (0, MAX_DURATION),
    "per_day": (MIN_PER_DAY, MAX_PER_DAY),
    "times_a_week": (MIN_TARGET, MAX_TARGET),
}
#: How many times a plan edit runs before a run of conflicts makes it give up.
MAX_TRIES = 3
_BASE36 = "0123456789abcdefghijklmnopqrstuvwxyz"

type Words = dict[str, Any]


class EditError(ValueError):
    """A change refused, with `field` naming what to fix; nothing was written. The text reads
    `field: message`, as `insights.InsightsError`'s does."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(f"{field}: {message}")
        self.field = field


def account_full(done: str) -> str:
    """Why a write past the account's quota was refused, and what frees space (`data.usage`):
    `done` is what it would have done, such as "changed"."""
    return (
        f"the account is full, so nothing was {done}. To free space, delete old Ask conversations "
        "or library programmes in the app, or shorten long notes"
    )


class Owned(TypedDict):
    """A week's own plan, in stored keys, and its `rev`."""

    items: list[Item]
    rev: int
    #: The week whose plan was copied in, `defaults`, or None when the week had its own already.
    copied_from: str | None


class PlanEdit(TypedDict):
    #: The tracker's id.
    tracker: str
    week: str
    #: The item added or updated, as stored now; or the item removed.
    item: Words
    #: The items the week showed before the change, and its items after.
    before: list[Words]
    after: list[Words]
    rev: int
    copied_from: str | None


#: What `update_item` adds to a plan edit (W6). `from` is a Python keyword, so the class is built
#: by call, as `insights.Stretch` is.
_FromDay = TypedDict("_FromDay", {"from": str, "week_goal": int})


class ItemUpdate(PlanEdit, _FromDay):
    """An item changed from a day, `from` (YYYY-MM-DD): the days from it to Sunday have the new
    values and the days before keep theirs. `item`, `before` and `after` are as they stand on
    `from`. `week_goal` is the item's times-a-week goal for the week after the change: each day's
    goal, their sum over 7, rounded up, as the reads' `target` counts it."""


class _Edited(NamedTuple):
    """A plan edit's result, and the week after it as stored: Sunday's items and the day values."""

    edit: PlanEdit
    items: list[Item]
    days: PlanDays


class MarkEdit(TypedDict):
    #: The tracker's id.
    tracker: str
    date: str
    week: str
    #: 0 is Monday.
    day: int
    item_id: str
    before: Mark | None
    after: Mark | None
    #: The item's seven marks in the week, Monday first.
    days: Days
    rev: int
    copied_from: str | None
    #: The item's measure, when it has one (`insights.measure_of`): what `counts` or
    #: `recovery_days` count, or that the marks are a traffic light's.
    measure: NotRequired[Measure | AnswerMeasure]
    #: A programme tracker's mark only: whether it was entered the day after the day it marks.
    late: NotRequired[bool]
    #: The item's sets counted each day of the week (K198), or a count's number (K424), Monday
    #: first, 0 for none; only when a day has a count, and never for a run.
    counts: NotRequired[Counts]
    #: A run's recovery days each day of the week (K238-K241), Monday first, None for a day
    #: without; in place of `counts`.
    recovery_days: NotRequired[list[int | None]]


class RestEdit(TypedDict):
    #: The tracker's id.
    tracker: str
    date: str
    week: str
    #: 0 is Monday.
    day: int
    #: The day was a rest day before the call, and is one after it.
    before: bool
    after: bool
    #: The week's seven days, Monday first: true for each rest day.
    rest: list[bool]


class TargetChange(TypedDict):
    """One tracker's daily target, before and after."""

    tracker: str
    name: str
    before: int | None
    after: int


class TargetsEdit(TypedDict):
    #: Each tracker set, in the order given.
    targets: list[TargetChange]
    #: Daily goal's setting (K85), which this leaves as it is: false says the targets are kept
    #: but apply only once it is back on.
    daily_goal: bool


def in_words(item: Item, details: Details | None = None) -> Words:
    """A stored item in the tools' words, keeping its key order, with its notes and its
    recommended days (from its details) last, as `note` and `recommended_days`, each when it has
    any."""
    words = {KEYS.get(key, key): value for key, value in item.items()}
    for word in DETAIL_WORDS:
        value = (details or {}).get(WORDS[word])
        if value:
            words[word] = value
    return words


def _base36(n: int) -> str:
    out = ""
    while True:
        n, digit = divmod(n, 36)
        out = _BASE36[digit] + out
        if n == 0:
            return out


def _suffix() -> str:
    return "".join(secrets.choice(_BASE36) for _ in range(4))


def _candidate() -> str:
    """The web app's `newId`: `x`, the time in milliseconds in base 36, four random characters."""
    return "x" + _base36(time.time_ns() // 1_000_000) + _suffix()


def new_id(taken: Container[str]) -> str:
    """An id in the app's shape that `taken` does not hold. At most 13 characters until the
    year 5188, well under MAX_ITEM_ID."""
    while (item_id := _candidate()) in taken:
        pass
    return item_id


def find(conn: sqlite3.Connection, user_id: int, ref: object) -> Tracker:
    """The user's tracker that `ref` names, by its id or its name; EditError naming `tracker`
    when there is none, or more than one by that name."""
    try:
        return find_tracker(data.load_trackers(conn, user_id), ref)
    except InsightsError as e:
        raise EditError(e.field, str(e).removeprefix(f"{e.field}: ")) from None


def _week(week: object) -> str:
    if not isinstance(week, str) or not is_monday(week):
        raise EditError("week", "must be a Monday, written YYYY-MM-DD")
    return week


def _shown_week(tracker: Tracker, week: object, field: str = "week") -> str:
    """`week`, a Monday that shows the tracker; else EditError naming `field`."""
    week = _week(week)
    why = not_shown(tracker, week)
    if why is not None:
        raise EditError(field, why)
    return week


def _item_id(item_id: object) -> str:
    if not isinstance(item_id, str) or not 1 <= len(item_id) <= MAX_ITEM_ID:
        raise EditError("item_id", f"must be 1 to {MAX_ITEM_ID} characters")
    return item_id


def parse_date(text: object, field: str = "date") -> date:
    """A `YYYY-MM-DD` date, or EditError naming `field`."""
    try:
        if isinstance(text, str) and is_week(text):
            return date.fromisoformat(text)
    except ValueError:
        pass
    raise EditError(field, "must be a real date, written YYYY-MM-DD")


def _from_day(value: object, week: str, today: date) -> date:
    """The day a change counts from, `from_date`: a date in `week`, a Monday. Left out, it is
    today in the current week (the one `today` is in) and Monday, the whole week, in any other.
    EditError naming `from_date` for one that isn't a date or isn't in the week."""
    monday = date.fromisoformat(week)
    sunday = monday + timedelta(days=6)
    if value is None:
        return today if monday <= today <= sunday else monday
    on = parse_date(value, "from_date")
    if not monday <= on <= sunday:
        raise EditError(
            "from_date",
            f"{value} is not in the week of {week} to {sunday}; give a day from {week} (Monday, "
            f"the whole week) to {sunday}, or leave from_date out",
        )
    return on


def _field(kind: TypeId, word: str, value: object) -> object:
    """One field in the tools' words, checked; its value as stored."""
    if word in ("name", "note"):
        if not isinstance(value, str):
            raise EditError(word, "must be text")
        # An item's notes, as its details take them (D2) and its page in the app allows.
        if word == "note" and len(value.strip(BLANK)) > MAX_DETAILS_NOTES:
            raise EditError(word, f"is over {MAX_DETAILS_NOTES:,} characters")
        return value
    if word == "recommended_days":
        days = normalise_weekdays(value)
        if not isinstance(value, list) or len(days) != len(value):
            raise EditError(
                word, f"must be a list of days, each once, from {', '.join(WEEKDAYS)}; [] clears it"
            )
        return days
    if word == "group":
        if not isinstance(value, str):
            raise EditError(word, "must be text, or empty to take the item out of its group")
        name = js_trim(value)
        if len(name) > MAX_GROUP:
            raise EditError(word, f"is over {MAX_GROUP} characters")
        # Empty takes the item out of its group: None takes the key away.
        return name or None
    if word == "unit":
        if not isinstance(value, str):
            raise EditError(word, "must be text, or empty for no unit")
        unit = js_trim(value)
        if len(unit) > MAX_UNIT:
            raise EditError(word, f"is over {MAX_UNIT} characters")
        if unit and not is_word(unit):
            raise EditError(word, "must be a word, such as cups")
        # Empty takes the unit off the count: None takes the key away.
        return unit or None
    if word == "measure" and kind in MEASURED_KINDS:
        if value not in TOOL_ANSWERS:
            raise EditError(word, f"must be one of {', '.join(TOOL_ANSWERS)} for {AN_ITEM[kind]}")
        # Yes or no is no measure at all: None takes the item's away.
        return value if value in ANSWER_MEASURES else None
    if word == "measure":
        if value not in TOOL_MEASURES:
            raise EditError(word, f"must be one of {', '.join(TOOL_MEASURES)}")
        # Reps and time are no measure at all: None takes the item's away.
        return value if value in MEASURES else None
    if word == "per_side":
        if not isinstance(value, bool):
            raise EditError(word, "must be true or false")
        return value
    if word == "weight_kg":
        if isinstance(value, bool) or not isinstance(value, int | float):
            raise EditError(word, "must be a number of kg")
        if not (math.isfinite(value) and 0 <= value <= MAX_WEIGHT):
            raise EditError(word, f"must be 0 to {MAX_WEIGHT} kg (0 for bodyweight)")
        return value
    if word == "distance_km":
        if isinstance(value, bool) or not isinstance(value, int | float):
            raise EditError(word, "must be a number of km")
        if not (math.isfinite(value) and 0 <= value <= MAX_DISTANCE):
            raise EditError(word, f"must be 0 to {MAX_DISTANCE} km (0 clears it)")
        return value
    # A cardio session runs longer than an exercise's set: up to a day.
    cardio = word == "seconds" and kind == CARDIO.id
    lo, hi = (0, MAX_CARDIO_DURATION) if cardio else WHOLE[word]
    if isinstance(value, bool) or not isinstance(value, int):
        raise EditError(word, f"must be a whole number from {lo} to {hi}")
    if not lo <= value <= hi:
        raise EditError(word, f"must be a whole number from {lo} to {hi}")
    return value


def _changes(kind: TypeId, fields: Mapping[str, object]) -> Item:
    """The fields given, checked and in stored keys. A None is a field not given."""
    out: Item = {}
    for word, value in fields.items():
        if value is None:
            continue
        if word not in WORDS:
            raise EditError(word, f"is not a field; use {', '.join(WORDS)}")
        if word not in TYPE_WORDS[kind]:
            has = ", ".join(TYPE_WORDS[kind])
            raise EditError(word, f"{AN_ITEM[kind]} has no {word}; it has {has}")
        out[WORDS[word]] = _field(kind, word, value)
    if "measure" in out and kind in MEASURED_KINDS:
        _answer_changes(fields["measure"], out)
    elif "measure" in out:
        _measure_changes(fields["measure"], out)
    # An exercise counts reps or seconds: giving one sets the other aside, as the app's form does.
    if kind in (STRENGTH.id, MOBILITY.id):
        if out.get("duration", 0) > 0 and "reps" not in out:
            out["reps"] = 0
        if out.get("reps", 0) > 0 and "duration" not in out:
            out["duration"] = 0
    return out


def _measure_changes(measure: object, out: Item) -> None:
    """A new measure's changes to the other fields (K238-K241), as the app's form makes them. A
    run clears sets, reps, seconds and per-side; steps and reps clear seconds; time needs them.
    A None in `out` takes the key away from the item."""
    if measure == "run":
        given = [KEYS[k] for k in ("sets", "reps", "duration") if out.get(k)]
        given += ["per_side"] if out.get("perSide") is True else []
        if given:
            raise EditError(
                given[0], f"a run has no {', '.join(given)}: it counts recovery days instead"
            )
        out |= {"sets": 0, "reps": 0, "duration": 0, "perSide": None}
    elif measure == "time":
        if not out.get("duration"):
            raise EditError("seconds", "measure time needs seconds a set, 1 to 3600")
    else:
        if out.get("duration"):
            raise EditError("seconds", f"{measure} take no seconds; leave seconds out")
        out["duration"] = 0


def _answer_changes(measure: object, out: Item) -> None:
    """A food's or a habit's new measure's changes to its number a day and unit (K424): only a
    count has them, so yes or no and a traffic light refuse new ones and take the old away."""
    if measure == "count":
        return
    given = [KEYS[k] for k in ("perDay", "unit") if out.get(k) is not None]
    if given:
        raise EditError(given[0], f"only a count has {' and '.join(given)}: set measure to count")
    out |= {"perDay": None, "unit": None}


def _not_programme(conn: sqlite3.Connection, user_id: int, tracker: Tracker) -> None:
    """EditError naming `tracker` for a programme tracker, whose plan only its run writes."""
    if has_run(conn, user_id, tracker["id"]):
        raise EditError(
            "tracker",
            f"{tracker['name']} is a programme tracker: its plan comes from its programme, so "
            "its items can't be added, changed or removed one week at a time. Use "
            "change_programme instead (set-value, set-increase, pause-activity, add-activity, "
            "end-activity, edit-week …); it previews the change before it applies it",
        )


def _strict(kind: TypeId, raw: Item) -> Item:
    checked = strict_kind_item(kind, raw)
    if checked.item is None:
        raise EditError("item", "; ".join(checked.problems))
    return checked.item


def _find(items: list[Item], item_id: str, week: str) -> int:
    for i, it in enumerate(items):
        if it["id"] == item_id:
            return i
    raise EditError(
        "item_id", f"no item {item_id} in the week of {week}; week_summary lists its items"
    )


def _put(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker_id: str,
    week: str,
    items: list[Item],
    rev: int,
    days: PlanDays | None = None,
) -> data.PlanSaved | data.PlanConflict:
    """A plan write, inside the caller's `transaction`. `days` are the week's day values; None
    keeps the saved ones, read again against `items` (D4)."""
    try:
        return data.put_plan_locked(
            conn,
            user_id,
            tracker_id,
            week,
            items,
            rev,
            quota=config.user_quota_bytes,
            raw_days=days,
        )
    except QuotaExceeded:
        raise EditError("quota", account_full("changed")) from None


def _own_plan(
    conn: sqlite3.Connection, user_id: int, tracker: Tracker, week: str
) -> tuple[list[Item], int, PlanDays] | None:
    """The week's own plan, its rev and its day values, read in one statement so the three always
    agree. The day values are read against the items, as `data.load_week_days` reads them."""
    row = conn.execute(
        "SELECT items_json, rev, days_json FROM plans"
        " WHERE user_id = ? AND section = ? AND week = ?",
        (user_id, tracker["id"], week),
    ).fetchone()
    if row is None:
        return None
    items = normalise_kind_items(tracker["kind"], json.loads(row[0]))
    raw_days = None if row[2] is None else parse_json(row[2])
    return items, row[1], normalise_plan_days(tracker["kind"], items, raw_days)


def _shown(
    conn: sqlite3.Connection, user_id: int, tracker: Tracker, week: str, notes_week: str
) -> tuple[Owned, PlanDays, Tracked]:
    """What the week shows, writing nothing: its own plan, rev and day values, or for a week
    without one the plan it carries (or the defaults) at rev 0, ready to be created as its own,
    with no day values: a carried week shows Sunday's all week. Also the tracker's tracking, as
    read, with the details as `notes_week` (today's) shows them."""
    own = _own_plan(conn, user_id, tracker, week)
    tracked = load_tracked(conn, user_id, tracker["id"], notes_week)
    if own is not None:
        return {"items": own[0], "rev": own[1], "copied_from": None}, own[2], tracked
    source = plan_source(tracked["plans"], week)
    items = normalise_kind_items(tracker["kind"], week_items(tracker["id"], tracked["plans"], week))
    return {"items": items, "rev": 0, "copied_from": source or "defaults"}, {}, tracked


def own_week(
    conn: sqlite3.Connection, config: Config, user_id: int, tracker: str, week: str
) -> Owned:
    """The week's own plan; a week without one first gets a copy of the plan it shows (its plan
    source's, or the defaults), as the stores' `own()` does. Safe to repeat. `tracker` is an id
    or a name, and the week must show it."""
    found = find(conn, user_id, tracker)
    return _own(conn, config, user_id, found, _shown_week(found, week))


def _own(
    conn: sqlite3.Connection, config: Config, user_id: int, tracker: Tracker, week: str
) -> Owned:
    shown, _, _ = _shown(conn, user_id, tracker, week, config.this_week())
    if shown["copied_from"] is None:
        return shown
    with transaction(conn):
        result = _put(conn, config, user_id, tracker["id"], week, shown["items"], 0)
    if isinstance(result, PlanSaved):
        return {**shown, "rev": result.rev}
    # Another device created the week since it was read: its copy is the week's own plan now.
    assert result.items is not None  # rev 0 conflicts only with a stored plan
    return {"items": result.items, "rev": result.rev, "copied_from": None}


#: An item operation's change: the week's items and own day values and the tracker's tracking
#: in; the new items, the new day values (None keeps the saved ones, read against the new items)
#: and the item acted on out.
type Change = Callable[[list[Item], PlanDays, Tracked], tuple[list[Item], PlanDays | None, Item]]


class _DetailChanges(TypedDict, total=False):
    """The details a tool's fields change: `data.set_details_locked`'s arguments."""

    notes: str
    recommended_days: list[Weekday]


def _take_details(changes: Item) -> _DetailChanges:
    """The changes that go to the item's details, taken out of `changes`."""
    out: _DetailChanges = {}
    if "notes" in changes:
        out["notes"] = changes.pop("notes")
    if "recommendedDays" in changes:
        out["recommended_days"] = changes.pop("recommendedDays")
    return out


def _edit_plan(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: Tracker,
    week: str,
    change: Change,
    *,
    detail_changes: _DetailChanges | None = None,
    plan_changes: bool = True,
    new_item: bool = False,
    day: int = 6,
) -> _Edited:
    """Run `change` on the week's items and store the result in one write, replaying it on a
    conflict. `change` takes the items, the week's own day values and the tracker's tracking, and
    returns the new items, the new day values (None to keep the saved ones) and the item it acted
    on, or raises EditError. The week must show the tracker. The result's `item`, `before` and
    `after` are as they stand on `day`, 0 (Monday) to 6; Sunday's are the items as stored.

    A week without its own plan is created with the change already applied to the copy, as the
    app's sync sends `own()` and the edit as one create at rev 0. A refusal therefore writes
    nothing, and the week goes on following its source.

    `detail_changes`, a note or recommended days, go to the acted-on item's details for today's
    week, the asker's, and the weeks after it, in the same transaction. The result's are today's
    week's. With `plan_changes` false (details alone) the plan is not written at all: the week
    keeps its rev and, without a plan of its own, follows its source still. A `new_item`'s
    details pin no earlier week: no plan before it holds the item."""
    week = _shown_week(tracker, week)
    tracker_id = tracker["id"]
    # The week details are written to and the result's are read from.
    notes_week = config.this_week()
    kind = tracker["kind"]
    for _ in range(MAX_TRIES):
        owned, days_before, tracked = _shown(conn, user_id, tracker, week, notes_week)
        before = owned["items"]
        after, days, item = change(copy.deepcopy(before), copy.deepcopy(days_before), tracked)
        after = normalise_kind_items(kind, after)
        days_after = normalise_plan_days(kind, after, days_before if days is None else days)
        details_before = tracked["details"]
        details_after = dict(details_before)
        rev, copied_from = owned["rev"], owned["copied_from"]
        try:
            with transaction(conn):
                if plan_changes:
                    result = _put(
                        conn, config, user_id, tracker_id, week, after, owned["rev"], days
                    )
                    if not isinstance(result, PlanSaved):
                        continue  # nothing written: read the newer week and run again
                    rev = result.rev
                else:
                    copied_from = None
                if detail_changes:
                    details_after[item["id"]] = data.set_details_locked(
                        conn,
                        user_id,
                        tracker_id,
                        item["id"],
                        week=notes_week,
                        quota=config.user_quota_bytes,
                        pin=not new_item,
                        **detail_changes,
                    )
        except QuotaExceeded:
            raise EditError("quota", account_full("changed")) from None
        except DetailsTooLarge:
            raise EditError(
                "note", "is too long to save, over 32 KB as stored; shorten it"
            ) from None
        before_on = day_items(before, days_before, day)
        after_on = day_items(after, days_after, day)
        # The item as it stands on `day`; a removed item as it was.
        shown = next((it for it in after_on if it["id"] == item["id"]), item)
        edit: PlanEdit = {
            "tracker": tracker_id,
            "week": week,
            "item": in_words(shown, details_after.get(item["id"])),
            "before": [in_words(it, details_before.get(it["id"])) for it in before_on],
            "after": [in_words(it, details_after.get(it["id"])) for it in after_on],
            "rev": rev,
            "copied_from": copied_from,
        }
        return _Edited(edit, after, days_after)
    raise EditError(
        "week",
        f"another device changed the week of {week} {MAX_TRIES} times while this edit ran; "
        "nothing was changed, so read the week and try again",
    )


def _group_key(item: Item) -> str | None:
    """Which group an item is in, case aside, or None."""
    name = item.get("group")
    return js_trim(name).lower() if isinstance(name, str) and js_trim(name) else None


def _blocks(items: list[Item]) -> list[list[Item]]:
    """The plan as blocks, as the app's `blocksOf` (src/lib/rowOrder.ts): each item on its own,
    or with the others of its group, the group where its first item is (K277)."""
    out: list[list[Item]] = []
    groups: dict[str, list[Item]] = {}
    for it in items:
        key = _group_key(it)
        if key is None:
            out.append([it])
        elif key in groups:
            groups[key].append(it)
        else:
            groups[key] = [it]
            out.append(groups[key])
    return out


def _take_out(items: list[Item], item_id: str) -> tuple[list[list[Item]], int, Item, str | None]:
    """The item out of the plan: the blocks left, where it was among them, the item, and its
    group's key. Out of a group it lands after the group, or where the group was when it was
    the group's last item. The item must be in `items`."""
    blocks = _blocks(items)
    at = next(i for i, b in enumerate(blocks) if any(it["id"] == item_id for it in b))
    block = blocks[at]
    item = next(it for it in block if it["id"] == item_id)
    key = _group_key(item)
    block.remove(item)
    if key is not None and block:
        at += 1
    elif not block:
        blocks.pop(at)
    return blocks, at, item, key


def _join_group(items: list[Item], item_id: str, name: str | None) -> list[Item]:
    """The item into the group `name` (K280), as the app's `joinGroup`: at the top of it when
    the plan has the group, spelled as the group is, or a new group of its own where it stands.
    None takes it out of its group, to just after the group (`clearGroup`)."""
    group = normalise_group(name)
    blocks, at, item, key = _take_out(items, item_id)
    if group is None:
        if key is None:
            return items
        blocks.insert(at, [{k: v for k, v in item.items() if k != "group"}])
        return [it for b in blocks for it in b]
    if key == group.lower():
        return items
    target = next((b for b in blocks if _group_key(b[0]) == group.lower()), None)
    if target is not None:
        target.insert(0, {**item, "group": target[0]["group"]})
    else:
        blocks.insert(at, [{**item, "group": group}])
    return [it for b in blocks for it in b]


def _ids(tracked: Tracked) -> set[str]:
    """Every id the tracker has used: in any week's plan, or in the log."""
    ids = {it["id"] for items in tracked["plans"].values() for it in items}
    ids.update(item_id for week in tracked["log"].values() for item_id in week)
    return ids


def add_item(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: str,
    week: str,
    fields: Mapping[str, object],
) -> PlanEdit:
    """Add an item to the top of the week's list (K275), with a new id: the stores' `addExercise`,
    `addCardio`, `addFood`. With a `group` the week has, it goes to the top of that group (K280).
    A `note` and `recommended_days` go to the new item's details."""
    found = find(conn, user_id, tracker)
    _not_programme(conn, user_id, found)
    kind = found["kind"]
    changes = _changes(kind, fields)
    detail_changes = _take_details(changes)
    group = changes.pop("group", None)

    def add(items: list[Item], _: PlanDays, tracked: Tracked) -> tuple[list[Item], None, Item]:
        taken = _ids(tracked) | {it["id"] for it in default_items(found["id"])}
        item = _strict(kind, {**changes, "id": new_id(taken)})
        # At the top (K275), or at the top of its group when the week has it (K280).
        after = _join_group([item, *items], item["id"], group)
        return after, None, next(it for it in after if it["id"] == item["id"])

    return _edit_plan(
        conn, config, user_id, found, week, add, detail_changes=detail_changes, new_item=True
    ).edit


def update_item(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: str,
    week: str,
    item_id: str,
    fields: Mapping[str, object],
    *,
    from_day: object = None,
) -> ItemUpdate:
    """Change the fields given of one item in the week, keeping its id, its place and the rest:
    the stores' `updateExercise`, `updateCardio`, `updateFood`, counted from a day. A `group`
    moves it to the top of that group, or, empty, out of its group to just after it (K280). A
    `note` and `recommended_days` (K415) go to the item's details for today's week and the weeks
    after it; given alone, they write no plan.

    `from_day` (`from_date`, YYYY-MM-DD) is the day the change counts from, in the week: by
    default today in the current week and Monday in any other (`_from_day`). The fields given
    that follow the day take their values from it to Sunday, and the days before keep theirs
    (`_change_from`); Monday is the whole week. The write sends the week's day values with its
    items. The result's `item`, `before` and `after` are as they stand on that day, which it
    names as `from`, with the item's `week_goal`."""
    found = find(conn, user_id, tracker)
    kind = found["kind"]
    changes = _changes(kind, fields)
    detail_changes = _take_details(changes)
    if not changes and not detail_changes:
        raise EditError("item", f"nothing to change; give one of {', '.join(TYPE_WORDS[kind])}")
    if changes:
        _not_programme(conn, user_id, found)
    item_id = _item_id(item_id)
    week = _shown_week(found, week)
    on = _from_day(from_day, week, config.today())
    day = (on - date.fromisoformat(week)).days

    regroup = "group" in changes
    group = changes.pop("group", None)

    def update(items: list[Item], days: PlanDays, _: Tracked) -> tuple[list[Item], PlanDays, Item]:
        items, days = _change_from(kind, items, days, _find(items, item_id, week), changes, day)
        if regroup:
            # Into a group at its top, or out of one to just after it (K280).
            items = _join_group(items, item_id, group)
        return items, days, next(it for it in items if it["id"] == item_id)

    done = _edit_plan(
        conn,
        config,
        user_id,
        found,
        week,
        update,
        detail_changes=detail_changes,
        plan_changes=bool(changes) or regroup,
        day=day,
    )
    sunday = next(it for it in done.items if it["id"] == item_id)
    return {**done.edit, "from": on.isoformat(), "week_goal": week_goal_of(sunday, done.days)}


def _change_from(
    kind: TypeId, items: list[Item], days: PlanDays, index: int, changes: Item, day: int
) -> tuple[list[Item], PlanDays]:
    """The week's items and day values after `changes` (stored keys) to the item at `index`,
    counted from `day`, 0 (Monday) to 6: the app's `changeFrom` (src/lib/plans.ts). A field that
    follows the day (`DAY_FIELDS`) and is given, or whose value the change moves on that day,
    takes the new value from `day` to Sunday, so into the item, which is Sunday's; the days before
    keep the values they had. Every other field keeps each day's own value, so a change made from
    another day stays. From Monday a change is the whole week's and clears that field's day
    values. The name, group, measure and unit are the week's, and so is a food's or a habit's
    number a day when its measure changes (K424): a day from before it was a count had none, and
    would read as 1.

    The app's form shows every field, so it moves only the fields whose value differs on that day;
    a tool names its fields, so a field given at the value it has on that day still runs to
    Sunday. Giving reps sets seconds to 0 and seconds reps (`_changes`), so every day from `day`
    has the one or the other, never both, and the days before are as they were. EditError for a
    change that breaks the item, on that day or on Sunday."""
    fields = DAY_FIELDS[kind]
    week = [day_items(items, days, d)[index] for d in range(7)]
    on_day = _strict(kind, {**week[day], **changes})
    moved = {f for f in fields if f in changes or day_value(on_day, f) != day_value(week[day], f)}
    # Sunday's item: the change, with each field it leaves alone at Sunday's own value.
    sunday = week[6]
    raw: Item = dict(on_day)
    for f in fields:
        if f in moved or day_value(raw, f) == day_value(sunday, f):
            continue
        if f in sunday:
            raw[f] = sunday[f]
        else:
            raw.pop(f, None)
    item = _strict(kind, raw)
    out = [*items[:index], item, *items[index + 1 :]]
    after: dict[str, dict[str, DayValues]] = {key: dict(each) for key, each in days.items()}
    new_measure = kind in MEASURED_KINDS and item.get("measure") != sunday.get("measure")
    for d in range(6):
        values: DayValues = {}
        for f in fields:
            if f == "perDay" and new_measure:
                continue
            value = day_value(item, f) if f in moved and d >= day else day_value(week[d], f)
            if value != day_value(item, f):
                values[f] = value
        after.setdefault(str(d), {})[item["id"]] = values
    return out, normalise_plan_days(kind, out, after)


def remove_item(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: str,
    week: str,
    item_id: str,
) -> PlanEdit:
    """Take one item out of the week; its marks stay in the log, uncounted, as in the app."""
    found = find(conn, user_id, tracker)
    _not_programme(conn, user_id, found)
    item_id = _item_id(item_id)

    def remove(items: list[Item], _: PlanDays, __: Tracked) -> tuple[list[Item], None, Item]:
        item = items.pop(_find(items, item_id, week))
        return items, None, item

    return _edit_plan(conn, config, user_id, found, week, remove).edit


def mark_day(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: str,
    day: date,
    item_id: str,
    mark: Mark | None,
    *,
    source: str = APP,
    sets: int | None = None,
    recovery: int | None = None,
) -> MarkEdit:
    """Set one item's mark on one date, or clear it with None: the stores' `toggle`, landing on
    a chosen mark. The week is the date's Monday, and must show the tracker. It is owned first,
    as a tick on the device is, and an item the week does not show is refused.

    `sets` counts the sets done that day (K198, K207), on a strength or mobility item whose plan
    that week has 1 or more sets on that day: its own sets, after a change mid-week (`day_items`,
    D6). The mark then follows from it (`counted_mark`), and `mark` may be
    None. Without `sets` the day keeps no count, as a press on such an item in the app before
    K198 left none.

    A food or a habit takes the marks its measure has (`_answer_mark`, K424): yes or no takes
    great and missed, a traffic light all three, and a count only its number, as `sets`.

    `recovery` is a run's recovery days, 0 to RECOVERY_MAX (K238-K241), stored as the day's
    count + 1; the mark follows from it as from `sets`. A run refuses `sets`, and any other item
    `recovery`.

    On a programme tracker the lock decides (spec §8): a day before yesterday is refused, naming
    the date; yesterday's mark is stored as late. The week is the engine's, so it is never owned
    here. Each mark there is evidence, recorded with `source`, the connection that made it."""
    found = find(conn, user_id, tracker)
    tracker_id, item_id = found["id"], _item_id(item_id)
    if mark is not None and not is_mark(mark):
        raise EditError(
            "mark",
            "must be one of great, partial, missed, each alone or with "
            "-solid or -hatch, or null to clear the day",
        )
    week = _shown_week(found, monday_of(day).isoformat(), "date")
    weekday = day.weekday()
    tracked = load_tracked(conn, user_id, tracker_id, week)
    items = week_items(tracker_id, tracked["plans"], week)
    index = _find(items, item_id, week)
    # The item as it stands that day: Monday's sets for a change from Wednesday (D6).
    on_day = day_items(
        items, data.load_week_days(conn, user_id, tracker_id, found["kind"], week), weekday
    )[index]
    if found["kind"] in MEASURED_KINDS and sets is None and recovery is None:
        _answer_mark(on_day, mark)
    sets = _day_count(found, on_day, sets, recovery)
    if sets is not None:
        mark = counted_mark(found, on_day, sets, mark)
    programme = has_run(conn, user_id, tracker_id)
    owned = (
        _shown(conn, user_id, found, week, week)[0]
        if programme
        else _own(conn, config, user_id, found, week)
    )
    before = tracked["log"].get(week, {}).get(item_id, [None] * 7)[weekday]
    when = When(config.clock(), config.timezone)
    try:
        days, counts = data.set_tick(
            conn,
            user_id,
            tracker_id,
            week,
            item_id,
            weekday,
            mark,
            quota=config.user_quota_bytes,
            when=when,
            source=source,
            sets=sets or 0,
        )
    except QuotaExceeded:
        raise EditError("quota", account_full("changed")) from None
    except LockedDay as e:
        raise EditError(
            "date",
            f"{e.day.isoformat()} is locked. A programme tracker's days are a record: today's "
            "and yesterday's marks can be set or cleared, and an earlier day's can't",
        ) from None
    edit: MarkEdit = {
        "tracker": tracker_id,
        "date": day.isoformat(),
        "week": week,
        "day": weekday,
        "item_id": item_id,
        "before": before,
        "after": days[weekday],
        "days": days,
        "rev": owned["rev"],
        "copied_from": owned["copied_from"],
    }
    if "measure" in on_day:
        edit["measure"] = on_day["measure"]
    if any(counts):
        if found["kind"] in COUNTED_KINDS and is_recovery(on_day):
            edit["recovery_days"] = recovery_days(counts)
        else:
            edit["counts"] = counts
    if programme:
        edit["late"] = day == when.today - timedelta(days=1)
    return edit


def set_rest_day(
    conn: sqlite3.Connection,
    config: Config,
    user_id: int,
    tracker: str,
    day: date,
    rest: object,
) -> RestEdit:
    """Make one date a rest day in one tracker (K218), or clear it with `rest` false: the day
    name's press in the app. The week is the date's Monday, and must show the tracker. The same
    call again changes nothing.

    Unlike a mark it never owns the week (K220, F9): the week goes on showing the plan it showed.
    It writes no mark event either, since a rest day is the day's, not an item's. On a programme
    tracker the marks' lock decides (spec §8): today and yesterday are open, an earlier day is
    refused by its date. A later day can be set on any tracker, to plan a rest day ahead."""
    found = find(conn, user_id, tracker)
    if not isinstance(rest, bool):
        raise EditError("rest", "must be true to make the day a rest day, or false to clear it")
    week = _shown_week(found, monday_of(day).isoformat(), "date")
    weekday = day.weekday()
    before = rest_in(load_rest(conn, user_id, found["id"]).get(week, 0))[weekday]
    try:
        days = data.set_rest(
            conn,
            user_id,
            found["id"],
            week,
            weekday,
            rest,
            quota=config.user_quota_bytes,
            when=When(config.clock(), config.timezone),
        )
    except QuotaExceeded:
        raise EditError("quota", account_full("changed")) from None
    except LockedDay as e:
        raise EditError(
            "date",
            f"{e.day.isoformat()} is locked. A programme tracker's days are a record: today's "
            "and yesterday's rest days can be set or cleared, and an earlier day's can't",
        ) from None
    after = rest_in(days)
    return {
        "tracker": found["id"],
        "date": day.isoformat(),
        "week": week,
        "day": weekday,
        "before": before,
        "after": after[weekday],
        "rest": after,
    }


def _answer_mark(item: Item, mark: Mark | None) -> None:
    """EditError naming `mark` for a mark a food's or a habit's measure doesn't have (K424), in
    any drawing, or naming `sets` for a count's mark sent without its number. None clears any."""
    if mark is None:
        return
    measure = item.get("measure", YES_MEASURE)
    if measure == "count":
        raise EditError(
            "sets",
            f"{item['name']} is a count, {_a_day(item)}: send the day's number as `sets`, 1 to "
            f"{MAX_COUNT}, and `mark` as null",
        )
    kinds = ANSWER_MARKS[measure]
    if mark.split("-")[0] not in kinds:
        what = "a traffic light" if measure == "light" else "yes or no"
        raise EditError(
            "mark",
            f"{item['name']} is {what}, marked {' or '.join(kinds)}, or null to clear the day; "
            f"not {mark}",
        )


def _a_day(item: Item) -> str:
    """A count's target as its chip says it (K424): "5 cups a day", or "5 a day" with no unit."""
    unit = item.get("unit")
    return f"{item['perDay']} {unit} a day" if unit else f"{item['perDay']} a day"


def _day_count(tracker: Tracker, item: Item, sets: int | None, recovery: object) -> int | None:
    """The day's count from `mark_day`'s `sets` or `recovery_days` (K238-K241): a run's recovery
    days + 1, or the sets as given; None for neither. A run refuses `sets`, and any other item
    `recovery_days`."""
    run = tracker["kind"] in COUNTED_KINDS and is_recovery(item)
    if run and sets is not None:
        raise EditError(
            "sets",
            f"{item['name']} is a run, which counts recovery days, not sets: send "
            f"`recovery_days` (0 to {RECOVERY_MAX}), or `mark` alone",
        )
    if recovery is None:
        return sets
    if not run:
        raise EditError(
            "recovery_days", f"{item['name']} is not a run; only a run counts recovery days"
        )
    if type(recovery) is not int or not 0 <= recovery <= RECOVERY_MAX:
        raise EditError("recovery_days", f"must be a whole number from 0 to {RECOVERY_MAX}")
    return recovery + 1


def counted_mark(tracker: Tracker, item: Item, sets: object, mark: Mark | None) -> Mark:
    """The mark a day with `sets` counted takes (K198): `great-solid` once the count reaches the
    item's sets, or a count's number a day (K424), and `partial-solid` below them. Only a strength
    or mobility item with 1 or more sets counts sets (K207), and only a food or a habit that is a
    count counts its number. A `mark` sent beside the count must be that mark.

    A run's count is its recovery days + 1, 1 to MAX_RECOVERY_COUNT, and its day is always
    `great-solid` (K238-K241)."""
    if tracker["kind"] in COUNTED_KINDS and is_recovery(item):
        if type(sets) is not int or not 1 <= sets <= MAX_RECOVERY_COUNT:
            raise EditError("recovery_days", f"must be a whole number from 0 to {RECOVERY_MAX}")
        if mark is not None and mark != "great-solid":
            raise EditError(
                "mark",
                f"a run's day is marked great-solid, not {mark}. Send `mark` as null and "
                "`recovery_days` sets it",
            )
        return "great-solid"
    if type(sets) is not int or not 1 <= sets <= MAX_COUNT:
        raise EditError("sets", f"must be a whole number from 1 to {MAX_COUNT}")
    answered = tracker["kind"] in MEASURED_KINDS
    if tracker["kind"] not in COUNTED_KINDS and not answered:
        raise EditError(
            "sets",
            "only a strength or mobility tracker counts sets, and only a food or a habit that is "
            "a count takes a number; send `mark` alone",
        )
    planned = counted_sets(tracker["kind"], item)
    if planned < 1 and answered:
        what = "a traffic light" if item.get("measure") == "light" else "yes or no"
        raise EditError(
            "sets",
            f"{item['name']} is {what}, and only a count takes a number; send `mark` alone, or "
            "set its measure to count with update_item",
        )
    if planned < 1:
        raise EditError(
            "sets",
            f"{item['name']} has no sets planned that week, and only an item with sets counts "
            "them; send `mark` alone",
        )
    counted: Mark = "great-solid" if sets >= planned else "partial-solid"
    if mark is not None and mark != counted:
        noun = "set" if planned == 1 else "sets"
        of = _a_day(item) if answered else f"{planned} {noun}"
        raise EditError(
            "mark",
            f"{sets} of {of} is marked {counted}, not {mark}. Send `mark` as null and "
            "the count sets it",
        )
    return counted


def _daily(name: str, value: object) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise EditError(name, f"must be a whole number from {MIN_DAILY_PICK} to {MAX_DAILY_PICK}")
    if not MIN_DAILY_PICK <= value <= MAX_DAILY_PICK:
        raise EditError(name, f"must be a whole number from {MIN_DAILY_PICK} to {MAX_DAILY_PICK}")
    return value


def _patch_target(conn: sqlite3.Connection, user_id: int, tracker: Tracker, target: int) -> Tracker:
    """Set one tracker's daily target at its stored rev, replaying it on a conflict. The
    `exercise` and `diet` trackers' targets go to the settings too (`data.patch_tracker`)."""
    for _ in range(MAX_TRIES):
        result = data.patch_tracker(
            conn, user_id, tracker["id"], {"dailyTarget": target}, tracker["rev"]
        )
        if isinstance(result, data.TrackerSaved):
            return result.tracker
        if result is None:  # pragma: no cover (trackers are never removed, only ended)
            break
        tracker = result.tracker
    raise EditError(
        "tracker",
        f"another device changed {tracker['name']} {MAX_TRIES} times while this edit ran; "
        "nothing was changed, so try again",
    )


def set_daily_targets(
    conn: sqlite3.Connection,
    user_id: int,
    targets: Mapping[str, object] | None = None,
    *,
    exercises_a_day: object = None,
    foods_a_day: object = None,
) -> TargetsEdit:
    """Set the daily targets given, keeping everything else and Daily goal: the planner store's
    `changeDailyPick` and `changeFoodPick`, landing on a chosen number (1 to 8). `targets` maps
    a tracker's id or name to its number, and a refusal of a number names `daily_target`. The
    older form, `exercises_a_day` and `foods_a_day`, sets the `exercise` and `diet` trackers'.
    Every target is checked before any is written. While Daily goal is off (K85) the numbers
    are saved for when it is back on."""
    given: list[tuple[str, str, object]] = [
        (ref, "daily_target", value) for ref, value in (targets or {}).items()
    ]
    for ref, name, value in (
        ("exercise", "exercises_a_day", exercises_a_day),
        ("diet", "foods_a_day", foods_a_day),
    ):
        if value is not None:
            given.append((ref, name, value))
    if not given:
        raise EditError(
            "daily_target", "give a tracker and its daily_target, or exercises_a_day or foods_a_day"
        )
    trackers = data.load_trackers(conn, user_id)
    checked: list[tuple[Tracker, int]] = []
    for ref, name, value in given:
        try:
            tracker = find_tracker(trackers, ref)
        except InsightsError as e:
            raise EditError(e.field, str(e).removeprefix(f"{e.field}: ")) from None
        if TYPES[tracker["kind"]].daily_target is None:
            raise EditError(
                "tracker",
                f"{tracker['name']} is a {tracker['kind']} tracker: it has no daily target",
            )
        if any(t["id"] == tracker["id"] for t, _ in checked):
            raise EditError(name, f"{tracker['name']} is given twice; give its target once")
        checked.append((tracker, _daily(name, value)))
    changes: list[TargetChange] = []
    for tracker, target in checked:
        saved = _patch_target(conn, user_id, tracker, target)
        after = saved["dailyTarget"]
        assert after is not None  # a kind with a daily target, just set
        changes.append(
            {
                "tracker": tracker["id"],
                "name": tracker["name"],
                "before": tracker["dailyTarget"],
                "after": after,
            }
        )
    return {"targets": changes, "daily_goal": daily_goal(load_settings(conn, user_id))}
