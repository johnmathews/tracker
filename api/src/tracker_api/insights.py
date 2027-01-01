"""Read-only views of a user's tracking, counted the way the web app's screen counts them.

The pure rules port `planSource` (src/lib/plans.ts), the default plans (src/lib/storage.ts) and
the goal and met-day rules (src/lib/tracker.ts). `tests/test_insights.py` runs the shared
fixtures in `fixtures/insights/`, which src/lib/__tests__/insights-parity.spec.ts runs too, so an
answer about a week never contradicts what the week shows.

The readers above them take a connection, a user id and `today` (the asker's date: the server
cannot know the browser's), and return plain JSON with snake_case keys and Monday `YYYY-MM-DD`
week keys. They read only that user's rows, write nothing, and carry no user or session fields.
Names and notes are cut in their output, since they reach a model as text (docs/api.md §1),
except `item_history`'s note: one item's, given whole so it can be read before it is rewritten.

An item's notes are its details as the week described shows them (`details_source`): each week
of `week_summary`, `weeks` and `consistency` reads its own, and `goals` and `item_history` read
the week `today` is in. Never the clock's week, which may not be the asker's.

Each reader takes a tracker (`tracker_of`): its id, or its name without regard to case. A tracker
shows in a week by `tracker_store.shows_in` (spec §2), and the readers follow it: a week it doesn't
show in is refused, left out or read as empty, as each reader says.

A tracker keeps its own daily target (W4). While Daily goal is off (K85) the readers give no daily
target and no met days: those fields are None, never False or 0, so nothing reads as a day missed.
A cardio tracker has no daily target at all (K90), so its are None whatever the switch says. The
rules above stay as they are; the switch applies where a reader builds its output. Item goals don't
depend on it.

A rest day (K218) is a day the person chose to rest, per tracker and date. Each day says whether
it is one (`rest`), with or without a daily target. A day's `met` and a week's `days_met` count
marks only, as the screen's met days do; `consistency` keeps a day that is met or a rest day
(K219), in its met days, its rate and its run.

An item's amounts (W5, JOH-18) are in `week_summary`, `weeks` and `item_history`, in the edit
tools' words, as the row's chips show them (`amounts_of`), and as they stand on the week's last
day. A food's or a habit's measure (K424) is there too, with a count's number a day and unit
(`measure_of`). A week whose plan changes during the week (D7) adds `changes`: each stretch of
days in a row with the same values, and the values that change (`changes_of`). Only those weeks
carry it, so Ask's 8-week `weeks` stays under its 20 KB cap (F11).

An activity the order of the programmes plans has `planned_days` beside its recommended days: the
days of the week the order plans it (`planned_in`). The caller gives the `order`, as
`order_words.read_order` reads it, since working it out follows the server's clock and may store
days that are final.

What counts depends on the tracker's kind (`mark_values.mark_counts`, K425): every mark on strength,
cardio and mobility, and only a great one on food and habits. Goals, met days and every run of
them follow it. `marks`, `great`, `partial` and `missed` give each day as it was marked.
"""

import sqlite3
from collections.abc import Mapping, Sequence
from datetime import date, timedelta
from typing import Any, NotRequired, TypedDict, cast

from .data import load_settings
from .item_details import details_source as details_source
from .mark_values import COUNTED_KINDS, mark_counts, recovery_days
from .plan_items import MEASURED_KINDS, day_items, is_recovery, is_steps, week_goal_of
from .plan_items import default_items as default_items
from .plan_items import plan_source as plan_source
from .plan_items import week_items as week_items
from .settings import Portable
from .shapes import (
    MAX_NOTES,
    WEEKDAYS,
    AnswerMeasure,
    Counts,
    DetailsByItem,
    DetailsMap,
    Item,
    MarkKind,
    Measure,
    PlanDays,
    PlanDaysByWeek,
    Tracked,
    Tracker,
    Weekday,
    is_week,
)
from .tracker_store import load_trackers, shows_in
from .types import CARDIO, MOBILITY, STRENGTH, TYPES, TypeId
from .week_store import (
    details_in,
    load_details,
    load_plan_days,
    load_tracked,
    load_week_days,
    notes_of,
    recommended_days_of,
)

#: An item's name in a reader's output, in characters. Names are stored uncapped.
MAX_NAME = 100

type WeekLog = Mapping[str, Sequence[str | None]]
#: The order of the programmes, as `order_store.read_order` gives it.
type Order = Mapping[str, Any]
#: The days one week's order plans each activity of a tracker, by its id.
type PlannedDays = Mapping[str, list[Weekday]]


def _mark(week: WeekLog, item_id: str, day: int) -> str | None:
    days = week.get(item_id, ())
    return days[day] if day < len(days) else None


def total_for(kind: TypeId, week: WeekLog, item_id: str) -> int:
    """The item's days that count towards its goal, by its tracker's kind (`mark_counts`, K425):
    every marked day, partial and missed ones too, but only the great ones of a food or a habit."""
    return sum(1 for m in week.get(item_id, ()) if mark_counts(kind, m))


def day_counts(kind: TypeId, items: Sequence[Item], week: WeekLog) -> list[int]:
    """How many of `items` have a mark that counts (`mark_counts`) on each day. Marks for items
    not in `items` don't count."""
    return [sum(1 for it in items if mark_counts(kind, _mark(week, it["id"], i))) for i in range(7)]


def goal_met(total: int, target: int) -> bool:
    return target > 0 and total >= target


def goals_met(
    kind: TypeId, items: Sequence[Item], week: WeekLog, days: PlanDays | None = None
) -> int:
    """The items whose week's goal is met: each one's goal counts its days (`week_goal_of`, D3)
    when the week has day values `days`, its own; else it is the item's target."""
    return sum(
        1 for it in items if goal_met(total_for(kind, week, it["id"]), week_goal_of(it, days or {}))
    )


def met_days(counts: Sequence[int], target: int) -> list[bool]:
    """The days whose marked items reach the day's target (exercises or foods a day)."""
    return [n >= target for n in counts]


def rest_in(mask: int) -> list[bool]:
    """A week's rest days (K218), Monday first, from its stored mask: Monday is bit 0."""
    return [bool(mask >> day & 1) for day in range(7)]


def is_monday(key: str) -> bool:
    """A week key: `YYYY-MM-DD` in ASCII digits, a real date, and a Monday."""
    if not is_week(key):
        return False
    try:
        return date.fromisoformat(key).weekday() == 0
    except ValueError:
        return False


def monday_of(day: date) -> date:
    return date.fromordinal(day.toordinal() - day.weekday())


# --- The readers ---------------------------------------------------------------------------------

#: The most weeks one reader call covers: half a year.
MAX_WEEKS = 26


class InsightsError(ValueError):
    """An argument a reader refuses; `field` names it (`tracker`, `week`, `start`, `end` or
    `weeks`). Nothing was read."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(f"{field}: {message}")
        self.field = field


class Day(TypedDict):
    date: str
    #: The shown items whose mark on the day counts: any mark, but only a great one on a food or a
    #: habit tracker (K425).
    count: int
    #: `count` reaches the daily target: the day's name is green on screen. None while Daily
    #: goal is off (K85).
    met: bool | None
    #: After `today`. A mark on a future day still counts, as on screen.
    future: bool
    #: A rest day (K218): one the person chose to rest. `met` still counts marks only.
    rest: bool


#: One stretch of `changes`: days in a row whose values are the same. `from` is a Python keyword,
#: so the class is built by call.
Stretch = TypedDict(
    "Stretch",
    {
        #: The stretch's first and last dates, YYYY-MM-DD; a one-day stretch has both the same.
        "from": str,
        "to": str,
        #: Only the fields that change in the week, each in every stretch: 0 on days without one
        #: (bodyweight, no sets), false for `per_side`.
        "sets": NotRequired[int],
        "reps": NotRequired[int],
        "steps": NotRequired[int],
        "seconds": NotRequired[int],
        "distance_km": NotRequired[int | float],
        "weight_kg": NotRequired[int | float],
        "per_side": NotRequired[bool],
        #: A count's number a day (K424).
        "per_day": NotRequired[int],
        #: The times-a-week goal these days count at; the item's `target` is the week's.
        "target": NotRequired[int],
    },
)
Stretch.__doc__ = (
    "Days in a row, `from` to `to` (dates), whose values were the same: only the fields that "
    "change during the week, in every stretch, 0 (false for `per_side`) on days without one. "
    "Its `target` is the times-a-week goal those days count at."
)


class ItemWeek(TypedDict):
    """One item in one week. Its amounts are as they stand on the week's last day, each only when
    it has one: an exercise's `sets`, then `seconds` (a set's), `steps` or `reps`, `per_side`
    and `weight_kg` (a run has only its weight); a cardio item's `seconds` (the session's) and
    `distance_km`; a food's or a habit's `per_day` when it is a count, beside its `measure` and
    `unit`. When they or the goal change mid-week, `changes` lists each stretch of days with
    its own values, and `target` is the week's goal, which counts each day's."""

    id: str
    name: str
    target: int
    #: An exercise's amounts (W5, JOH-18), in the edit tools' words, each only when it has one;
    #: `steps` are a set's reps for an item whose `measure` is steps.
    sets: NotRequired[int]
    reps: NotRequired[int]
    steps: NotRequired[int]
    #: An exercise's: a set's seconds. A cardio item's (K90): the whole session's.
    seconds: NotRequired[int]
    #: A cardio item's distance (K90).
    distance_km: NotRequired[int | float]
    weight_kg: NotRequired[int | float]
    per_side: NotRequired[bool]
    #: A food or a habit that is a count (K424): the number a day counts against, and what it
    #: counts, when it says.
    per_day: NotRequired[int]
    unit: NotRequired[str]
    #: Only on a week whose values change during the week (D7): each stretch, Monday first.
    changes: NotRequired[list[Stretch]]
    #: An exercise that counts steps or is a run (K238-K241); left out for reps or time. A food or
    #: a habit that is a traffic light or a count (K424); left out for yes or no.
    measure: NotRequired[Measure | AnswerMeasure]
    #: The group an exercise folds under in the week (K277); left out when it has none.
    group: NotRequired[str]
    #: "" when the item has none.
    notes: str
    #: The days it is best done on (K415), in week order; left out when it has none.
    recommended_days: NotRequired[list[Weekday]]
    #: The days of this week the order of the programmes plans it, in week order, [] for none;
    #: left out when the order doesn't plan it at all.
    planned_days: NotRequired[list[Weekday]]
    #: Each day's mark kind, Monday first; the drawing is left out.
    marks: list[MarkKind | None]
    #: The days the goal counts: every marked day, whatever its mark, but only the great ones on a
    #: food or a habit tracker (K425).
    done: int
    great: int
    partial: int
    missed: int
    goal_met: bool
    #: The sets counted each day (K198), or a count's number (K424), Monday first, 0 for a day
    #: without a count; only when a day has one, and never for a run.
    counts: NotRequired[Counts]
    #: A run's recovery days each day (K238-K241), Monday first, None for a day without; only
    #: when a day has some, in place of `counts`.
    recovery_days: NotRequired[list[int | None]]


class WeekSummary(TypedDict):
    week: str
    #: The week whose plan this one shows (§2 of docs/architecture.md); None for the defaults.
    plan_week: str | None
    #: The week has no plan of its own: it shows `plan_week`'s, or the defaults.
    carried: bool
    #: Exercises a day or foods a day; None while Daily goal is off (K85), and always for cardio.
    daily_target: int | None
    days: list[Day]
    items: list[ItemWeek]
    goals_met: int
    #: None while Daily goal is off.
    days_met: int | None


class Weeks(TypedDict):
    #: The tracker's id.
    tracker: str
    start: str
    end: str
    weeks: list[WeekSummary]


class HistoryWeek(TypedDict):
    """The item in one week. A week that shows it gives its amounts as `ItemWeek` does, as they
    stand on the week's last day, and `changes` when they or the goal change mid-week."""

    week: str
    #: The item is in what the week shows. When it isn't, its marks count for nothing on
    #: screen, so here they read as empty and `target` is None, with no amounts.
    in_plan: bool
    target: int | None
    #: As ItemWeek's (W5, JOH-18).
    sets: NotRequired[int]
    reps: NotRequired[int]
    steps: NotRequired[int]
    seconds: NotRequired[int]
    distance_km: NotRequired[int | float]
    weight_kg: NotRequired[int | float]
    per_side: NotRequired[bool]
    #: As ItemWeek's.
    measure: NotRequired[Measure | AnswerMeasure]
    per_day: NotRequired[int]
    unit: NotRequired[str]
    changes: NotRequired[list[Stretch]]
    marks: list[MarkKind | None]
    done: int
    great: int
    partial: int
    missed: int
    goal_met: bool
    #: The sets counted each day (K198), as in `ItemWeek`; only when a day has one.
    counts: NotRequired[Counts]
    #: A run's recovery days each day (K238-K241), as in `ItemWeek`.
    recovery_days: NotRequired[list[int | None]]


class ItemHistory(TypedDict):
    #: The tracker's id.
    tracker: str
    item_id: str
    #: Its name in the latest week that shows it; None when no week in the range does.
    name: str | None
    #: Its group (K277) in the latest week that shows it; left out when it has none there.
    group: NotRequired[str]
    #: The item's whole note in the range's last week, today's, uncut (up to 20,000 code
    #: points); "" when it has none. The readers of many items cut theirs at MAX_NOTES; read it
    #: here before writing one back.
    notes: str
    #: As ItemWeek's, in the range's last week.
    recommended_days: NotRequired[list[Weekday]]
    planned_days: NotRequired[list[Weekday]]
    start: str
    end: str
    weeks: list[HistoryWeek]


class GoalItem(TypedDict):
    """An item's goal this week: `target` counts each day's goal when it changes mid-week, their
    sum over 7, rounded up."""

    id: str
    name: str
    target: int
    #: As ItemWeek's: a cardio item's session, when it has them.
    seconds: NotRequired[int]
    distance_km: NotRequired[int | float]
    #: As ItemWeek's: steps or a run, or a food's or a habit's measure with a count's number a day
    #: and unit.
    measure: NotRequired[Measure | AnswerMeasure]
    per_day: NotRequired[int]
    unit: NotRequired[str]
    notes: str
    #: As ItemWeek's.
    recommended_days: NotRequired[list[Weekday]]
    planned_days: NotRequired[list[Weekday]]


class GoalTracker(TypedDict):
    """One tracker shown in the week, and its items' goals."""

    id: str
    name: str
    kind: TypeId
    #: How many items a day make a met day. None while Daily goal is off (K85), and always for a
    #: cardio tracker (K90).
    daily_target: int | None
    items: list[GoalItem]


class Goals(TypedDict):
    #: Today's week, whose plan the goals are.
    week: str
    #: The trackers this week shows, in the week's order.
    trackers: list[GoalTracker]
    #: Daily goal's setting: false says why there are no daily targets.
    daily_goal: bool
    #: The "Your goals" note; "" when there is none.
    note: str
    #: The limits note (K107): what the person has to work around; "" when there is none.
    limits: str


class Consistency(TypedDict):
    #: The tracker's id.
    tracker: str
    start: str
    end: str
    today: str
    #: None while Daily goal is off (K85), and so are `days_met`, `met_day_rate` and
    #: `met_day_streak`.
    daily_target: int | None
    #: The days up to today, today included, in the weeks the tracker shows.
    days: int
    days_met: int | None
    #: `days_met / days`, to 2 places.
    met_day_rate: float | None
    #: The weeks whose Sunday is before today.
    finished_weeks: int
    #: Items with a goal above 0, counted once per finished week.
    goals: int
    goals_met: int
    #: `goals_met / goals`, to 2 places; None when there are no goals.
    goal_met_rate: float | None
    #: Met days in a row back from today. Today counts once met, and doesn't break the run
    #: before then.
    met_day_streak: int | None
    #: Finished weeks in a row, latest first, that met every goal above 0.
    goal_week_streak: int
    #: The rest days (K218) among `days`, with or without a daily target. A rest day counts as
    #: met in `days_met`, `met_day_rate` and `met_day_streak` (K219), the run adding 1 for it.
    rest_days: int


class TrackerListed(TypedDict):
    id: str
    name: str
    kind: TypeId
    #: As `GoalTracker`'s: None while Daily goal is off, and always for a cardio tracker.
    daily_target: int | None
    #: The Monday of the week it was created in; None for the first three.
    start_week: str | None
    #: The Monday of the first week it no longer shows in; None while it is live.
    end_week: str | None
    #: It shows in this week.
    shows_this_week: bool


class TrackerList(TypedDict):
    #: Every tracker, ended ones too, in the week's order.
    trackers: list[TrackerListed]
    daily_goal: bool


def _listing(trackers: Sequence[Tracker]) -> str:
    """Trackers as an error names them: `id` (name), with an ended one's end."""
    parts = []
    for t in trackers:
        ended = f", deleted from the week of {t['endWeek']}" if t["endWeek"] else ""
        parts.append(f"{t['id']} ({t['name']}{ended})")
    return ", ".join(parts) if parts else "none"


def find_tracker(trackers: Sequence[Tracker], ref: object) -> Tracker:
    """The tracker `ref` names: its id, or else its name without regard to case or the spaces
    around it. Ended trackers count, since their earlier weeks still show them. InsightsError
    names `tracker` for no match and for a name that more than one tracker has."""
    if not isinstance(ref, str) or not ref.strip():
        raise InsightsError("tracker", "must be a tracker's id or name")
    for t in trackers:
        if t["id"] == ref:
            return t
    key = ref.strip().casefold()
    named = [t for t in trackers if t["name"].strip().casefold() == key]
    if len(named) == 1:
        return named[0]
    if named:
        raise InsightsError(
            "tracker",
            f"{len(named)} trackers are named {ref.strip()!r}: {_listing(named)}; give its id",
        )
    raise InsightsError(
        "tracker", f"no tracker has the id or name {ref!r}; the trackers are {_listing(trackers)}"
    )


def tracker_of(conn: sqlite3.Connection, user_id: int, ref: object) -> Tracker:
    """The user's tracker that `ref` names, by `find_tracker`."""
    return find_tracker(load_trackers(conn, user_id), ref)


def not_shown(tracker: Tracker, week: str) -> str | None:
    """Why the tracker doesn't show in `week`, in a plain sentence; None when it does."""
    if shows_in(tracker, week):
        return None
    name = f"{tracker['name']} ({tracker['id']})"
    end, start = tracker["endWeek"], tracker["startWeek"]
    if end is not None and end <= week:
        return (
            f"{name} was deleted from the week of {end} on, so the week of {week} doesn't show "
            "it; its earlier weeks still do"
        )
    return f"{name} starts in the week of {start}, so the week of {week} doesn't show it"


def _monday(key: object, field: str) -> date:
    if not isinstance(key, str) or not is_monday(key):
        raise InsightsError(field, "must be a Monday, written YYYY-MM-DD")
    return date.fromisoformat(key)


def _week_count(weeks: object) -> int:
    if isinstance(weeks, bool) or not isinstance(weeks, int) or not 1 <= weeks <= MAX_WEEKS:
        raise InsightsError("weeks", f"must be a whole number from 1 to {MAX_WEEKS}")
    return weeks


def _daily_target(settings: Portable | None, tracker: Tracker) -> int | None:
    """The tracker's daily target (W4: the tracker keeps it). None while Daily goal is off
    (K85), and for a kind with no daily target (cardio, K90)."""
    if TYPES[tracker["kind"]].daily_target is None:
        return None
    if settings is not None and not settings["dailyGoal"]:
        return None
    return tracker["dailyTarget"]


def daily_goal(settings: Portable | None) -> bool:
    """Daily goal's setting (K85): on while nothing is saved."""
    return settings is None or settings["dailyGoal"]


def _mondays(end: date, count: int) -> list[date]:
    """`count` Mondays up to `end`, oldest first."""
    return [end - timedelta(weeks=count - 1 - i) for i in range(count)]


def _kind(mark: str | None) -> MarkKind | None:
    return None if mark is None else cast(MarkKind, mark.split("-")[0])


def _cut(text: str, limit: int) -> str:
    # Slicing counts code points, as MAX_NOTES does.
    return text[:limit]


def _cut_note(text: str) -> str:
    """An item's notes in a reader of many items, at most MAX_NOTES code points. A longer note
    (they run to 20,000) ends in "…", so an agent can tell it isn't the whole note: `item_history`
    gives it whole."""
    return text if len(text) <= MAX_NOTES else text[: MAX_NOTES - 1] + "…"


def planned_in(order: Order | None, tracker: str, monday: date) -> PlannedDays:
    """The days the order plans each activity of `tracker` in the week of `monday`, as the week's
    borders show them (`plannedOn`, src/lib/programmeOrder.ts). An activity the order has on no
    day of the week isn't there: it keeps its recommended days."""
    out: dict[str, list[Weekday]] = {}
    if order is None:
        return out
    for n, weekday in enumerate(WEEKDAYS):
        day = (monday + timedelta(days=n)).isoformat()
        since = [span for span in order["members"] if span["from"] <= day]
        session = order["days"].get(day)
        planned = session["items"] if session is not None and session["tracker"] == tracker else ()
        for item_id in since[-1]["items"].get(tracker, ()) if since else ():
            days = out.setdefault(item_id, [])
            if item_id in planned:
                days.append(weekday)
    return out


class _BestDays(TypedDict, total=False):
    recommended_days: list[Weekday]
    planned_days: list[Weekday]


def _best_days(details: DetailsByItem, planned: PlannedDays, item_id: str) -> _BestDays:
    """An item's recommended days and the days the order plans it, each when it has them."""
    out: _BestDays = {}
    if recommended := recommended_days_of(details, item_id):
        out["recommended_days"] = recommended
    if item_id in planned:
        out["planned_days"] = planned[item_id]
    return out


class Session(TypedDict, total=False):
    """A cardio item's session (K90), in the edit tools' words."""

    seconds: int
    distance_km: int | float


def session_of(kind: TypeId, item: Item) -> Session:
    """A cardio item's duration and distance in the edit tools' words, each when it has one
    (K90), as `goals` gives them. Other kinds give nothing here: the readers of a week give an
    exercise's amounts by `amounts_of`."""
    out: Session = {}
    if kind != CARDIO.id:
        return out
    if "duration" in item:
        out["seconds"] = item["duration"]
    if "distance" in item:
        out["distance_km"] = item["distance"]
    return out


class MeasureOf(TypedDict, total=False):
    """An exercise's measure (K238-K241), when it counts steps or is a run; or a food's or a
    habit's (K424), when it is a traffic light or a count."""

    measure: Measure | AnswerMeasure
    #: A count's number a day, and what it counts when it says.
    per_day: int
    unit: str


def measure_of(item: Item) -> MeasureOf:
    """The item's `measure` when it has one, with a count's number a day and unit; reps, time and
    yes or no give nothing, as the item stores."""
    out: MeasureOf = {}
    if "measure" in item:
        out["measure"] = item["measure"]
    if "perDay" in item:
        out["per_day"] = item["perDay"]
    if "unit" in item:
        out["unit"] = item["unit"]
    return out


class Amounts(TypedDict, total=False):
    """An item's amounts in the edit tools' words (`amounts_of`), each only when it has one."""

    sets: int
    reps: int
    #: A set's reps for an item whose `measure` is steps (K238); `update_item` takes them as reps.
    steps: int
    #: An exercise's: a set's (a timed exercise or a hold). A cardio item's: the whole session's.
    seconds: int
    distance_km: int | float
    weight_kg: int | float
    per_side: bool
    #: A count's number a day (K424).
    per_day: int


def amounts_of(kind: TypeId, item: Item) -> Amounts:
    """The item's amounts as the row's chips show them (`exerciseDetails`,
    src/lib/trackerTypes.ts), in the edit tools' words, each only when it has one. An exercise
    (strength or mobility) gives `sets`; then `seconds` (a set's) when it is timed, else `steps`
    or `reps` by its measure; `per_side`; and `weight_kg`. A run gives only its weight: its row
    shows "Run" and its kg. A cardio item gives its session, `seconds` and `distance_km` (K90).
    A food or a habit gives `per_day` when it is a count (K424), and else nothing (W5, JOH-18)."""
    out: Amounts = {}
    if kind == CARDIO.id:
        if "duration" in item:
            out["seconds"] = item["duration"]
        if "distance" in item:
            out["distance_km"] = item["distance"]
        return out
    if kind in MEASURED_KINDS and "perDay" in item:
        out["per_day"] = item["perDay"]
    if kind not in (STRENGTH.id, MOBILITY.id):
        return out
    if not is_recovery(item):
        if item.get("sets", 0) > 0:
            out["sets"] = item["sets"]
        # A timed exercise stores reps 0 beside its duration; its chip shows the time.
        if item.get("duration", 0) > 0:
            out["seconds"] = item["duration"]
        elif item.get("reps", 0) > 0:
            out["steps" if is_steps(item) else "reps"] = item["reps"]
        if item.get("perSide") is True:
            out["per_side"] = True
    if item.get("weight", 0) > 0:
        out["weight_kg"] = item["weight"]
    return out


#: The keys `item_history` copies from a week's `ItemWeek`: its amounts and `changes`.
HISTORY_AMOUNTS = frozenset({*Amounts.__annotations__, "changes"})


#: The fields a stretch of `changes` can give, in its order, each with its value on a day without
#: one: what a field the item leaves out reads as.
STRETCH_FIELDS: dict[str, int | bool] = {
    "sets": 0,
    "reps": 0,
    "steps": 0,
    "seconds": 0,
    "distance_km": 0,
    "weight_kg": 0,
    "per_side": False,
    "per_day": 0,
    "target": 0,
}


def changes_of(kind: TypeId, item: Item, days: PlanDays, monday: date) -> list[Stretch]:
    """The week of `monday` cut into stretches of days in a row whose amounts (`amounts_of`) and
    goal are the same, Monday first, each with its dates and only the fields that change during
    the week: a field the item leaves out on those days is 0 there, or false for `per_side`. `days`
    are the week's own day values (D1), read against the week's items, `item` among them. A week
    whose values hold all week, one with none or carried forward among them, gives `[]`, and the
    readers then leave `changes` out (D7)."""
    if not any(item["id"] in on_day for on_day in days.values()):
        return []
    values: list[dict[str, Any]] = []
    for day in range(7):
        on_day = day_items([item], days, day)[0]
        values.append({**amounts_of(kind, on_day), "target": on_day["target"]})
    fields = [f for f, none in STRETCH_FIELDS.items() if len({v.get(f, none) for v in values}) > 1]
    stretches: list[tuple[int, int, dict[str, Any]]] = []
    for day, value in enumerate(values):
        picked = {f: value.get(f, STRETCH_FIELDS[f]) for f in fields}
        if stretches and stretches[-1][2] == picked:
            stretches[-1] = (stretches[-1][0], day, picked)
        else:
            stretches.append((day, day, picked))
    if len(stretches) < 2:
        return []
    return [
        cast(
            Stretch,
            {
                "from": (monday + timedelta(days=first)).isoformat(),
                "to": (monday + timedelta(days=last)).isoformat(),
                **picked,
            },
        )
        for first, last, picked in stretches
    ]


def _item_week(
    kind: TypeId,
    item: Item,
    week: WeekLog,
    details: DetailsByItem,
    counts: Mapping[str, Counts],
    days: PlanDays,
    monday: date,
    planned: PlannedDays,
) -> ItemWeek:
    """One item in the week of `monday`: `week` is that week's log, `details` the details it
    shows, `counts` its counts by item id (K198, K424), `days` the week's own day values, and
    `planned` the days the order plans the tracker's activities (`planned_in`). Its `target` and
    `goal_met` read the week's goal, which counts its days (`week_goal_of`, D3): the item's own
    target in a week without day values. Its amounts are the item's own, the week's last day's,
    and `changes` comes only with a week whose values change (`changes_of`, D7)."""
    marks = [_kind(_mark(week, item["id"], i)) for i in range(7)]
    done = total_for(kind, week, item["id"])
    goal = week_goal_of(item, days)
    changes = changes_of(kind, item, days, monday)
    # Built as a plain dict: mypy can't spread `Amounts` into a TypedDict with a key it lacks.
    out: dict[str, Any] = {
        "id": item["id"],
        "name": _cut(item["name"], MAX_NAME),
        "target": goal,
        **amounts_of(kind, item),
        **({"changes": changes} if changes else {}),
        **measure_of(item),
        **({"group": item["group"]} if item.get("group") else {}),
        # The item's notes as the week shows them (its details), not the week's plan's.
        "notes": _cut_note(notes_of(details, item["id"])),
        **_best_days(details, planned, item["id"]),
        "marks": marks,
        "done": done,
        "great": marks.count("great"),
        "partial": marks.count("partial"),
        "missed": marks.count("missed"),
        "goal_met": goal_met(done, goal),
    }
    counted = counts.get(item["id"])
    if counted is not None and any(counted):
        # A run's count is its recovery days + 1 (K238-K241): read as recovery days.
        if kind in COUNTED_KINDS and is_recovery(item):
            out["recovery_days"] = recovery_days(counted)
        else:
            out["counts"] = list(counted)
    return cast(ItemWeek, out)


def _summary(
    tracker: Tracker,
    tracked: Tracked,
    rows: DetailsMap,
    monday: date,
    today: date,
    target: int | None,
    plan_days: PlanDaysByWeek,
    order: Order | None = None,
) -> WeekSummary:
    """One week's summary from the tracker's plans and log, and every week's details `rows`,
    of which the week reads its own (`details_source`). `plan_days` is the tracker's day values
    by week: only a week with a plan of its own has any. `order` gives the planned days."""
    week = monday.isoformat()
    details = details_in(rows, week)
    plan_week = plan_source(tracked["plans"], week)
    items = week_items(tracker["id"], tracked["plans"], week)
    log = tracked["log"].get(week, {})
    days = plan_days.get(week, {})
    counts = day_counts(tracker["kind"], items, log)
    # No target, no met days: each is None rather than False (K85).
    met: list[bool | None] = [None] * 7 if target is None else list(met_days(counts, target))
    rest = rest_in(tracked["rest"].get(week, 0))
    planned = planned_in(order, tracker["id"], monday)
    dates = [monday + timedelta(days=i) for i in range(7)]
    return {
        "week": week,
        "plan_week": plan_week,
        "carried": plan_week != week,
        "daily_target": target,
        "days": [
            {
                "date": d.isoformat(),
                "count": counts[i],
                "met": met[i],
                "future": d > today,
                "rest": rest[i],
            }
            for i, d in enumerate(dates)
        ],
        "items": [
            _item_week(
                tracker["kind"],
                it,
                log,
                details,
                tracked["counts"].get(week, {}),
                days,
                monday,
                planned,
            )
            for it in items
        ],
        "goals_met": goals_met(tracker["kind"], items, log, days),
        "days_met": None if target is None else sum(1 for m in met if m),
    }


def _load(
    conn: sqlite3.Connection, user_id: int, tracker: Tracker, week: str
) -> tuple[Tracked, DetailsMap, int | None, PlanDaysByWeek]:
    """The tracker's tracking with its details as `week` shows them, every week's details rows,
    its daily target (None while Daily goal is off) and its plans' day values by week. `week` is
    the reader's, so the clock is never read."""
    tracked = load_tracked(conn, user_id, tracker["id"], week)
    rows = load_details(conn, user_id, tracker["id"])
    plan_days = load_plan_days(conn, user_id, tracker["id"], tracker["kind"], tracked["plans"])
    return tracked, rows, _daily_target(load_settings(conn, user_id), tracker), plan_days


def trackers(conn: sqlite3.Connection, user_id: int, today: date) -> TrackerList:
    """Every tracker the user has, ended ones too, in the week's order, and whether each shows
    in today's week."""
    week = monday_of(today).isoformat()
    settings = load_settings(conn, user_id)
    return {
        "trackers": [
            {
                "id": t["id"],
                "name": t["name"],
                "kind": t["kind"],
                "daily_target": _daily_target(settings, t),
                "start_week": t["startWeek"],
                "end_week": t["endWeek"],
                "shows_this_week": shows_in(t, week),
            }
            for t in load_trackers(conn, user_id)
        ],
        "daily_goal": daily_goal(settings),
    }


def week_summary(
    conn: sqlite3.Connection,
    user_id: int,
    tracker: str,
    week: str,
    today: date,
    order: Order | None = None,
) -> WeekSummary:
    """One week of one tracker as its screen shows it: the items, each day's count and whether
    it met the daily target, and each item's marks against its goal. A week the tracker doesn't
    show in is refused, naming `week`."""
    found = tracker_of(conn, user_id, tracker)
    monday = _monday(week, "week")
    why = not_shown(found, week)
    if why is not None:
        raise InsightsError("week", why)
    tracked, rows, target, plan_days = _load(conn, user_id, found, week)
    return _summary(found, tracked, rows, monday, today, target, plan_days, order)


def weeks(
    conn: sqlite3.Connection,
    user_id: int,
    tracker: str,
    start: str,
    end: str,
    today: date,
    order: Order | None = None,
) -> Weeks:
    """`week_summary` for every week from `start` to `end`, both Mondays and included, oldest
    first; at most MAX_WEEKS of them. Weeks the tracker doesn't show in are left out."""
    found = tracker_of(conn, user_id, tracker)
    first, last = _monday(start, "start"), _monday(end, "end")
    if last < first:
        raise InsightsError("end", "must not be before start")
    count = (last - first).days // 7 + 1
    if count > MAX_WEEKS:
        raise InsightsError("weeks", f"at most {MAX_WEEKS} weeks at a time")
    tracked, rows, target, plan_days = _load(conn, user_id, found, end)
    return {
        "tracker": found["id"],
        "start": start,
        "end": end,
        "weeks": [
            _summary(found, tracked, rows, m, today, target, plan_days, order)
            for m in _mondays(last, count)
            if shows_in(found, m.isoformat())
        ],
    }


def item_history(
    conn: sqlite3.Connection,
    user_id: int,
    tracker: str,
    item_id: str,
    weeks: int,
    today: date,
    order: Order | None = None,
) -> ItemHistory:
    """One item over the last `weeks` weeks, today's included, oldest first: its goal and marks
    in each week that shows it, and the whole note of the last week, today's (the one reader
    that doesn't cut it). A week the tracker doesn't show in doesn't show the item either."""
    found = tracker_of(conn, user_id, tracker)
    count = _week_count(weeks)
    mondays = _mondays(monday_of(today), count)
    tracked, details_rows, _, plan_days = _load(conn, user_id, found, mondays[-1].isoformat())
    rows: list[HistoryWeek] = []
    name: str | None = None
    group: str | None = None
    for monday in mondays:
        week = monday.isoformat()
        # A week that doesn't show the tracker shows none of its items.
        shown_items = (
            week_items(found["id"], tracked["plans"], week) if shows_in(found, week) else []
        )
        item = next((it for it in shown_items if it["id"] == item_id), None)
        if item is None:
            rows.append(
                {
                    "week": week,
                    "in_plan": False,
                    "target": None,
                    "marks": [None] * 7,
                    "done": 0,
                    "great": 0,
                    "partial": 0,
                    "missed": 0,
                    "goal_met": False,
                }
            )
            continue
        shown = _item_week(
            found["kind"],
            item,
            tracked["log"].get(week, {}),
            details_in(details_rows, week),
            tracked["counts"].get(week, {}),
            plan_days.get(week, {}),
            monday,
            {},
        )
        name, group = shown["name"], shown.get("group")
        # Built as a plain dict, as `_item_week`'s is: the amounts and `changes` it has.
        row: dict[str, Any] = {
            "week": week,
            "in_plan": True,
            "target": shown["target"],
            **{k: v for k, v in shown.items() if k in HISTORY_AMOUNTS},
            **measure_of(item),
            "marks": shown["marks"],
            "done": shown["done"],
            "great": shown["great"],
            "partial": shown["partial"],
            "missed": shown["missed"],
            "goal_met": shown["goal_met"],
        }
        if "counts" in shown:
            row["counts"] = shown["counts"]
        if "recovery_days" in shown:
            row["recovery_days"] = shown["recovery_days"]
        rows.append(cast(HistoryWeek, row))
    out: ItemHistory = {
        "tracker": found["id"],
        "item_id": item_id,
        "name": name,
        # The last week's, as `_load` read them: uncut.
        "notes": notes_of(tracked["details"], item_id),
        "start": mondays[0].isoformat(),
        "end": mondays[-1].isoformat(),
        "weeks": rows,
    }
    if group:
        out["group"] = group
    planned = planned_in(order, found["id"], mondays[-1])
    return {**out, **_best_days(tracked["details"], planned, item_id)}


def _goal_tracker(
    conn: sqlite3.Connection,
    user_id: int,
    tracker: Tracker,
    monday: date,
    settings: Portable | None,
    order: Order | None,
) -> GoalTracker:
    # The details as the week of `monday`, today's, shows them.
    week = monday.isoformat()
    tracked = load_tracked(conn, user_id, tracker["id"], week)
    # The week's own day values: its goal counts each day's (D3). A carried week has none.
    days = load_week_days(conn, user_id, tracker["id"], tracker["kind"], week)
    planned = planned_in(order, tracker["id"], monday)
    items: list[GoalItem] = []
    for it in week_items(tracker["id"], tracked["plans"], week):
        # A plain dict, as `_item_week` builds: mypy can't spread a partial TypedDict into it.
        goal: dict[str, Any] = {
            "id": it["id"],
            "name": _cut(it["name"], MAX_NAME),
            "target": week_goal_of(it, days),
            **session_of(tracker["kind"], it),
            **measure_of(it),
            "notes": _cut_note(notes_of(tracked["details"], it["id"])),
            **_best_days(tracked["details"], planned, it["id"]),
        }
        items.append(cast(GoalItem, goal))
    return {
        "id": tracker["id"],
        "name": tracker["name"],
        "kind": tracker["kind"],
        "daily_target": _daily_target(settings, tracker),
        "items": items,
    }


def goals(conn: sqlite3.Connection, user_id: int, today: date, order: Order | None = None) -> Goals:
    """What today's week asks for, per tracker the week shows: each item's weekly goal and the
    tracker's daily target (None while Daily goal is off; cardio has none). Then the "Your goals"
    note and the limits note."""
    monday = monday_of(today)
    week = monday.isoformat()
    settings = load_settings(conn, user_id)
    return {
        "week": week,
        "trackers": [
            _goal_tracker(conn, user_id, t, monday, settings, order)
            for t in load_trackers(conn, user_id)
            if shows_in(t, week)
        ],
        "daily_goal": daily_goal(settings),
        "note": "" if settings is None else settings["goals"],
        "limits": "" if settings is None else settings["limits"],
    }


def _rate(part: int, whole: int) -> float:
    return round(part / whole, 2)


def consistency(
    conn: sqlite3.Connection, user_id: int, tracker: str, weeks: int, today: date
) -> Consistency:
    """How steady the last `weeks` weeks were, today's included: the share of days that met the
    daily target, the share of weekly goals met in the finished weeks, the current runs, and the
    rest days. While Daily goal is off there is no target, so the met-day fields are None. Only
    the weeks the tracker shows in count, so for one that was deleted the runs are those it had
    when its last week ended.

    A day is kept when it is met or a rest day (K219), one rule for `days_met`, the rate and the
    run: a rest day adds 1 to the run rather than being stepped over, today's counts at once, and
    future days stay out of all of them, rest days too."""
    found = tracker_of(conn, user_id, tracker)
    count = _week_count(weeks)
    mondays = _mondays(monday_of(today), count)
    tracked, rows, target, plan_days = _load(conn, user_id, found, mondays[-1].isoformat())
    summaries = [
        _summary(found, tracked, rows, m, today, target, plan_days)
        for m in mondays
        if shows_in(found, m.isoformat())
    ]
    elapsed = [d for s in summaries for d in s["days"] if not d["future"]]
    finished = [s for s in summaries if date.fromisoformat(s["week"]) + timedelta(days=6) < today]
    goal_count = sum(1 for s in finished for it in s["items"] if it["target"] > 0)
    goals_hit = sum(s["goals_met"] for s in finished)

    day_streak: int | None = None
    days_met: int | None = None
    if target is not None:
        kept = [bool(d["met"]) or d["rest"] for d in elapsed]
        # Today doesn't break the run before it is kept.
        ends_today = bool(elapsed) and elapsed[-1]["date"] == today.isoformat()
        run = kept[:-1] if ends_today and not kept[-1] else kept
        day_streak = 0
        for day_kept in reversed(run):
            if not day_kept:
                break
            day_streak += 1
        days_met = sum(kept)
    week_streak = 0
    for s in reversed(finished):
        planned = [it for it in s["items"] if it["target"] > 0]
        if not planned or not all(it["goal_met"] for it in planned):
            break
        week_streak += 1

    return {
        "tracker": found["id"],
        "start": mondays[0].isoformat(),
        "end": mondays[-1].isoformat(),
        "today": today.isoformat(),
        "daily_target": target,
        "days": len(elapsed),
        "days_met": days_met,
        "met_day_rate": None if days_met is None or not elapsed else _rate(days_met, len(elapsed)),
        "finished_weeks": len(finished),
        "goals": goal_count,
        "goals_met": goals_hit,
        "goal_met_rate": _rate(goals_hit, goal_count) if goal_count else None,
        "met_day_streak": day_streak,
        "goal_week_streak": week_streak,
        "rest_days": sum(1 for d in elapsed if d["rest"]),
    }
