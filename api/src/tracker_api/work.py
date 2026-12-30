"""The work a programme run plans and the work done, week by week (spec
docs/specs/2026-11-19-work-charts.md, K179).

A pure module, beside `programme_replay.py`: no database, no clock. `work_json` reads a run's
calendar weeks, as the grid shows them, and its marks, and gives the run's `work`:

- Each activity counts one **measure** (§1): `work` (kg, weight x reps x sets) when it has a
  weight and reps; else `reps` (reps x sets) when it has reps, or `seconds` (seconds held x sets)
  for a hold. A cardio activity counts `distance` (km), or `time` (min) when it has no distance.
  An activity done on each side (`perSide`) doubles its reps and seconds. An activity that counts
  steps (K238-K241) is reps in every way, but counts `steps` where it would count `reps`. A run
  has no amount: it has no chart, and the total names it in `leftOut`.
- A week's **planned** is the sum over its days of (the day's goal / 7) x the day's amount for one
  session, on the days the activity runs (W2, W6). A day after the run's last adds nothing.
- A week's **done** is the sum over its marked days of the day's amount for one session (W1, W3):
  any mark, on a day the activity runs or is paused. A week wholly after today has none (null).
  A day with counted sets (K198) adds min(count, sets) / sets of that amount, by the day's own
  sets; a day without a count adds the whole of it.
- The **total** adds the `work` activities only (W5); it is null when none has weight, and
  `leftOut` names the others in the grid's order.

A plain tracker's work (§7, K289) comes from `work_for_weeks`, by the same per-day core: the
adapter (`plain_weeks`) gives each of its weeks a running day per item in the week's plan, at that
day's own values (`day_items`). Its total is kg when any activity has a weight, else reps.

Amounts are exact (Fractions) until the end, then rounded half up to whole kg, reps, seconds and
minutes, and to 0.1 km.
"""

import math
from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from fractions import Fraction
from typing import Any, Literal

from .plan_items import MEASURED_KINDS, day_items
from .programme import Activity, Kind, PlanValues
from .programme_replay import ActivityDay, DayPlan, Replay, WeekPlan
from .shapes import NO_COUNTS, CountLog, Item, Log, PlanDays

type Measure = Literal["work", "reps", "steps", "seconds", "distance", "time"]
#: Each measure's unit, as the reply names it.
UNITS: dict[Measure, str] = {
    "work": "kg",
    "reps": "reps",
    "steps": "steps",
    "seconds": "s",
    "distance": "km",
    "time": "min",
}
_HALF = Fraction(1, 2)


def measure_of(kind: Kind, activity: Activity) -> Measure | None:
    """What an activity's chart counts, from the fields it has. A weighted hold has no reps, so
    it counts its seconds. Steps count as reps do, in their own word; a run counts nothing, so
    None (K238-K241)."""
    return _measure(kind, activity.values.keys(), activity.measure)


def _measure(kind: str, fields: Collection[str], measure: object) -> Measure | None:
    """`measure_of`'s rule, from a kind, the fields an activity has and its `measure`."""
    if kind == "cardio":
        return "distance" if "distance" in fields else "time"
    if measure == "run":
        return None
    if "weight" in fields and "reps" in fields:
        return "work"
    if "duration" in fields:
        return "seconds"
    return "steps" if measure == "steps" else "reps"


def _exact(value: object) -> Fraction:
    """A plan value as an exact number: 52.5 is 105/2, 0.1 km is 1/10. None, or anything that is
    no number (a `measure`), counts 0."""
    if isinstance(value, float):
        return Fraction(str(value))
    return Fraction(value) if isinstance(value, int) else Fraction(0)


def session_amount(measure: Measure, values: PlanValues) -> Fraction:
    """One session's amount on a day with these values. A field the day hasn't counts 0, but
    for sets, where none means one set."""
    if measure == "distance":
        return _exact(values.get("distance"))
    if measure == "time":
        return _exact(values.get("duration")) / 60
    sets = _exact(values.get("sets")) or Fraction(1)
    sides = 2 if values.get("perSide") is True else 1
    if measure == "seconds":
        return _exact(values.get("duration")) * sides * sets
    reps = _exact(values.get("reps")) * sides * sets
    return reps * _exact(values.get("weight")) if measure == "work" else reps


def done_share(count: int, values: PlanValues) -> Fraction:
    """The share of a session a marked day did (K198): min(count, sets) / sets for a day with
    counted sets, by the day's sets (none is one); the whole session for a day without a count."""
    if count <= 0:
        return Fraction(1)
    sets = _exact(values.get("sets")) or Fraction(1)
    return min(Fraction(count), sets) / sets


@dataclass(frozen=True)
class _Week:
    """One calendar week of one activity, exact: `done` is None for a week after today."""

    week: WeekPlan
    planned: Fraction
    done: Fraction | None


def _activity_week(
    week: WeekPlan,
    key: str,
    measure: Measure,
    marks: Sequence[object],
    counts: Sequence[int],
    today: date,
    last_day: date | None,
) -> _Week | None:
    """An activity's week, or None for a week it has no day in but ended ones (W6): before it
    was added, or after it ended."""
    planned = Fraction(0)
    done = Fraction(0)
    present = False
    # Most days of a week are one object, whose amounts are worked out once.
    known: ActivityDay | None = None
    amount = each = Fraction(0)
    for day, mark, count in zip(week.days, marks, counts, strict=True):
        act = day.activities.get(key)
        if act is None or (last_day is not None and day.date > last_day):
            continue
        present = present or act.state != "ended"
        if act.values is None:
            continue
        if act is not known:
            known, amount = act, session_amount(measure, act.values)
            each = _exact(act.values.get("target")) / 7 * amount
        if act.state == "running":
            planned += each
        if mark is not None and act.state in ("running", "paused") and day.date <= today:
            done += amount * done_share(count, act.values)
    if not present:
        return None
    return _Week(week, planned, None if week.monday > today else done)


def _rounded(value: Fraction, measure: Measure) -> int | float:
    """Half up: whole kg, reps, seconds and minutes, and km to 0.1."""
    if measure != "distance":
        return math.floor(value + _HALF)
    tenths = math.floor(value * 10 + _HALF)
    return tenths // 10 if tenths % 10 == 0 else tenths / 10


def _weeks_json(amounts: Sequence[_Week], measure: Measure) -> list[dict[str, Any]]:
    return [
        {
            "monday": a.week.monday.isoformat(),
            "programmeWeeks": list(a.week.programme_weeks),
            "planned": _rounded(a.planned, measure),
            "done": None if a.done is None else _rounded(a.done, measure),
        }
        for a in amounts
    ]


def _total(
    weeks: Sequence[WeekPlan], weighted: Sequence[Sequence[_Week]], today: date
) -> list[_Week]:
    """The `work` activities added up week by week, exactly: every week, each activity's
    counting 0 in a week it is left out of."""
    planned = {week.monday: Fraction(0) for week in weeks}
    done = dict(planned)
    for amounts in weighted:
        for a in amounts:
            planned[a.week.monday] += a.planned
            done[a.week.monday] += a.done or 0
    return [
        _Week(week, planned[week.monday], None if week.monday > today else done[week.monday])
        for week in weeks
    ]


def _weeks_of(weeks: Sequence[WeekPlan]) -> dict[str, list[WeekPlan]]:
    """Each activity's weeks, in order: those with a day it is in, by its key. A chart then reads
    each activity in its own weeks only, however many others there are."""
    out: dict[str, list[WeekPlan]] = {}
    for week in weeks:
        # In order, and a day once when all seven share their activities.
        days = {id(day.activities): day.activities for day in week.days}
        for key in dict.fromkeys(key for activities in days.values() for key in activities):
            out.setdefault(key, []).append(week)
    return out


def _series(
    key: str,
    name: str,
    measure: Measure,
    weeks: Sequence[WeekPlan],
    *,
    today: date,
    log: Log,
    last_day: date | None,
    counts: CountLog,
) -> tuple[dict[str, Any], list[_Week]]:
    """One activity's entry in `activities`, and its exact weeks, without those it has no day
    in. `weeks` are its own (`_weeks_of`)."""
    found = (
        _activity_week(
            week,
            key,
            measure,
            _marks(log, week, key),
            counts.get(week.monday.isoformat(), {}).get(key, NO_COUNTS),
            today,
            last_day,
        )
        for week in weeks
    )
    amounts = [a for a in found if a is not None]
    series = {
        "key": key,
        "name": name,
        "measure": measure,
        "unit": UNITS[measure],
        "weeks": _weeks_json(amounts, measure),
    }
    return series, amounts


def _total_json(
    weeks: Sequence[WeekPlan],
    summed: Sequence[Sequence[_Week]],
    measure: Measure,
    left_out: list[str],
    today: date,
) -> dict[str, Any] | None:
    """`total`: the `summed` activities, all in `measure`, added up; None with none."""
    if not summed:
        return None
    return {
        "unit": UNITS[measure],
        "leftOut": left_out,
        "weeks": _weeks_json(_total(weeks, summed, today), measure),
    }


def work_json(
    rp: Replay,
    weeks: Sequence[WeekPlan],
    *,
    today: date,
    log: Log,
    last_day: date | None,
    counts: CountLog | None = None,
) -> dict[str, Any]:
    """The run's `work` (spec §3): `total`, or None with no weighted activity, and `activities`
    in the grid's order, each with its measure and unit. `weeks` are the grid's calendar weeks,
    so none after an open pause. The total has an entry for each; an activity, for each it has a
    day in but ended ones (W6). A day after `last_day` (End programme's day on) adds nothing.
    `counts` holds the days' counted sets (K198), by week and activity key."""
    kind = rp.run.programme.kind
    activities: list[dict[str, Any]] = []
    weighted: list[list[_Week]] = []
    own = _weeks_of(weeks)
    left_out: list[str] = []
    for activity in rp.activities:
        if activity.deleted:
            continue
        measure = measure_of(kind, activity.activity)
        if measure is None:
            # A run has no amount to chart (K238-K241), and the total leaves it out.
            left_out.append(activity.name)
            continue
        series, amounts = _series(
            activity.key,
            activity.name,
            measure,
            own.get(activity.key, ()),
            today=today,
            log=log,
            last_day=last_day,
            counts=counts or {},
        )
        activities.append(series)
        if measure == "work":
            weighted.append(amounts)
        else:
            left_out.append(activity.name)
    return {
        "total": _total_json(weeks, weighted, "work", left_out, today),
        "activities": activities,
    }


# ---- Plain trackers (spec §7, K289) ----

#: A plain tracker's chart: the weeks it shows unless asked, and the most it shows, a programme's
#: longest (K182).
DEFAULT_WEEKS = 12
MAX_WEEKS = 156

#: An item's keys that are no plan value.
_NOT_VALUES = frozenset({"id", "name", "group"})


def plain_values(item: Mapping[str, Any]) -> PlanValues:
    """A plain item's plan values, as a programme day's are: without its id, name and group. A
    timed item's stored `reps: 0` (the app writes reps on every exercise) is no reps, so it drops:
    kept, a weighted plank would count `work` at 0 kg rather than its seconds (F7)."""
    values = {k: v for k, v in item.items() if k not in _NOT_VALUES}
    if values.get("reps") == 0 and "duration" in values:
        del values["reps"]
    return values


def plain_measure(kind: str, item: Mapping[str, Any]) -> Measure | None:
    """What a plain item's chart counts, by `measure_of`'s rule. A food or a habit counts
    nothing: its `measure` (K424) is no exercise's."""
    if kind in MEASURED_KINDS:
        return None
    return _measure(kind, plain_values(item).keys(), item.get("measure"))


@dataclass(frozen=True)
class PlainActivity:
    """One activity of a plain tracker's chart: its item id, name and measure (None: no chart)."""

    key: str
    name: str
    measure: Measure | None


def plain_activities(kind: str, items_by_week: Sequence[Sequence[Item]]) -> list[PlainActivity]:
    """The chart's activities, from each week's items, oldest week first: the latest week's in its
    plan's order, then those no longer in it, the latest planned first. Each has its name and
    measure as the latest week planning it has them."""
    found: dict[str, PlainActivity] = {}
    for items in reversed(items_by_week):
        for it in items:
            if it["id"] not in found:
                found[it["id"]] = PlainActivity(it["id"], it["name"], plain_measure(kind, it))
    return list(found.values())


def plain_weeks(weeks: Iterable[tuple[date, Sequence[Item], PlanDays]]) -> list[WeekPlan]:
    """A plain tracker's weeks as the work core reads a run's: for each Monday, the items its week
    shows and the week's own day values (`{}` for a carried week), seven running days, each item at
    that day's values (`day_items`). An item is in all seven days or none: adding or removing one
    is weekly. A plain tracker has no programme weeks.

    An item's days without values of their own are one object, and so are the activities of every
    week that shows the same list: a plan carried for years is held once."""
    out: list[WeekPlan] = []
    shown: Sequence[Item] | None = None
    whole: dict[int, ActivityDay] = {}
    same: dict[str, ActivityDay] = {}
    for monday, items, days in weeks:
        if items is not shown:
            shown = items
            whole = {id(it): ActivityDay(state="running", values=plain_values(it)) for it in items}
            same = {it["id"]: whole[id(it)] for it in items}
        out.append(
            WeekPlan(
                monday=monday,
                days=tuple(
                    DayPlan(
                        date=monday + timedelta(days=day),
                        status="running",
                        activities={
                            it["id"]: whole.get(id(it))
                            or ActivityDay(state="running", values=plain_values(it))
                            for it in day_items(items, days, day)
                        }
                        if str(day) in days
                        else same,
                    )
                    for day in range(7)
                ),
            )
        )
    return out


def work_for_weeks(
    activities: Sequence[PlainActivity],
    weeks: Sequence[WeekPlan],
    *,
    today: date,
    log: Log,
    counts: CountLog,
) -> dict[str, Any]:
    """A plain tracker's work (spec §7), as `work_json` gives a run's: `activities` with a measure,
    in order, each with the weeks it is planned in, and `total`, with every week. The total is kg
    when any activity counts `work`, else reps (K289); None when no activity counts that measure.
    `leftOut` names the rest, a run included."""
    measures = {a.measure for a in activities}
    summed_measure: Measure = "work" if "work" in measures else "reps"
    out: list[dict[str, Any]] = []
    summed: list[list[_Week]] = []
    own = _weeks_of(weeks)
    left_out: list[str] = []
    for activity in activities:
        if activity.measure is None:
            left_out.append(activity.name)
            continue
        series, amounts = _series(
            activity.key,
            activity.name,
            activity.measure,
            own.get(activity.key, ()),
            today=today,
            log=log,
            last_day=None,
            counts=counts,
        )
        out.append(series)
        if activity.measure == summed_measure:
            summed.append(amounts)
        else:
            left_out.append(activity.name)
    return {
        "total": _total_json(weeks, summed, summed_measure, left_out, today),
        "activities": out,
    }


def _marks(log: Log, week: WeekPlan, key: str) -> Sequence[object]:
    """An activity's marks in a week, a day each: None for a day without one."""
    return log.get(week.monday.isoformat(), {}).get(key, [None] * 7)
