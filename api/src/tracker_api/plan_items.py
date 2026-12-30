"""A plan's items by kind: reading them as src/lib/storage.ts does, refusing them in words for an
agent, and which plan, goal and days a week reads."""

import copy
import math
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Any

from .shapes import (
    ANSWER_MEASURES,
    MAX_CARDIO_DURATION,
    MAX_DISTANCE,
    MAX_DURATION,
    MAX_GROUP,
    MAX_ITEM_ID,
    MAX_NAME,
    MAX_PER_DAY,
    MAX_PLAN_ITEMS,
    MAX_SETS,
    MAX_TARGET,
    MAX_UNIT,
    MAX_WEIGHT,
    MEASURES,
    MIN_PER_DAY,
    MIN_TARGET,
    NEW_CARDIO_TARGET,
    NEW_EXERCISE_TARGET,
    NEW_FOOD_TARGET,
    NEW_HABIT_TARGET,
    YES_MEASURE,
    DayValues,
    Invalid,
    Item,
    PlanDays,
    Plans,
    is_week,
)
from .types import CARDIO, FOOD, HABIT, MOBILITY, SECTION_TYPES, STRENGTH, TYPES, Section, TypeId
from .values import as_number, clamp, js_round, js_trim, to_int, whole


def _hundredths(v: object, cap: float) -> int | float | None:
    """A positive number rounded to 2 decimals and capped; None for anything else."""
    n = as_number(v)
    if n is None:
        return None
    scaled = n * 100
    # Scaling can overflow to ±Infinity, which Math.round passes through and the cap then catches.
    x = js_round(scaled) / 100 if math.isfinite(scaled) else scaled
    return whole(min(cap, x)) if x > 0 else None


def normalise_weight(v: object) -> int | float | None:
    """A usable weight in kg, rounded to 2 decimals and capped; None means "no weight"."""
    return _hundredths(v, MAX_WEIGHT)


def normalise_distance(v: object) -> int | float | None:
    """A usable distance in km, rounded and capped as a weight is; None means "no distance"."""
    return _hundredths(v, MAX_DISTANCE)


def normalise_exercise(v: object) -> Item | None:
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    out: Item = {"id": v["id"], "name": v["name"]}
    measure = v.get("measure")
    if measure in MEASURES:
        out["measure"] = measure
    # A run keeps no sets, reps, duration or per-side, and steps no duration (K238-K241).
    run = measure == "run"
    sets = 0 if run else to_int(v.get("sets"), 0)
    if sets > 0:
        out["sets"] = min(MAX_SETS, sets)
    out["reps"] = 0 if run else max(0, to_int(v.get("reps"), 0))
    duration = 0 if measure in MEASURES else to_int(v.get("duration"), 0)
    if duration > 0:
        out["duration"] = min(MAX_DURATION, duration)
    if isinstance(v.get("perSide"), bool) and not run:
        out["perSide"] = v["perSide"]
    weight = normalise_weight(v.get("weight"))
    if weight is not None:
        out["weight"] = weight
    out["target"] = clamp(to_int(v.get("target"), NEW_EXERCISE_TARGET), MIN_TARGET, MAX_TARGET)
    group = normalise_group(v.get("group"))
    if group is not None:
        out["group"] = group
    # An item keeps no `notes` (D3): they are the item's details, kept by week (K194).
    return out


def normalise_group(v: object) -> str | None:
    """An exercise's group (K277): its name trimmed, 1 to MAX_GROUP characters, else None (no
    group). As the app's `normaliseGroup` (src/lib/rowOrder.ts)."""
    if not isinstance(v, str):
        return None
    name = js_trim(v)
    return name if 1 <= len(name) <= MAX_GROUP else None


def normalise_cardio(v: object) -> Item | None:
    """A cardio item (K90): a duration in whole seconds and a distance in km, either, both or
    neither; an exercise's sets, reps, weight and per-side drop out."""
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    out: Item = {"id": v["id"], "name": v["name"]}
    duration = to_int(v.get("duration"), 0)
    if duration > 0:
        out["duration"] = min(MAX_CARDIO_DURATION, duration)
    distance = normalise_distance(v.get("distance"))
    if distance is not None:
        out["distance"] = distance
    out["target"] = clamp(to_int(v.get("target"), NEW_CARDIO_TARGET), MIN_TARGET, MAX_TARGET)
    return out


def normalise_mobility(v: object) -> Item | None:
    """A mobility item: an exercise's sets, reps or hold time and each side, with no weight
    (W8), and steps or a run as an exercise has them. As the web app's `normaliseMobility`."""
    item = normalise_exercise(v)
    if item is not None:
        item.pop("weight", None)
    return item


def normalise_per_day(v: object) -> int:
    """A count's number a day (K424): a whole number from MIN_PER_DAY to MAX_PER_DAY, past them
    the nearest end, and 1 for anything that isn't a whole number."""
    n = as_number(v)
    if n is None or not n.is_integer():
        return MIN_PER_DAY
    return clamp(int(n), MIN_PER_DAY, MAX_PER_DAY)


def is_word(text: str) -> bool:
    """Whether a unit is a word (K428): it has a letter. The app's `\\p{L}`, which is what
    `isalpha` asks of a character."""
    return any(c.isalpha() for c in text)


def normalise_unit(v: object) -> str | None:
    """What a count counts (K424): text trimmed and cut to MAX_UNIT characters; None for anything
    else or for no letter left (K428). Trimmed again after the cut, so a stored unit reads as
    itself."""
    if not isinstance(v, str):
        return None
    unit = js_trim(js_trim(v)[:MAX_UNIT])
    return unit if is_word(unit) else None


def _normalise_answered(v: object, new_target: int) -> Item | None:
    """A food's or a habit's item (K424): its goal, and its `measure` unless it is yes or no.
    Only a count keeps `perDay` and `unit`. An exercise's measure is none here, and its other
    fields drop out. Both sides are held to fixtures/measures.json."""
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    target = clamp(to_int(v.get("target"), new_target), MIN_TARGET, MAX_TARGET)
    out: Item = {"id": v["id"], "name": v["name"], "target": target}
    measure = v.get("measure")
    if measure in ANSWER_MEASURES:
        out["measure"] = measure
    if measure == "count":
        out["perDay"] = normalise_per_day(v.get("perDay"))
        unit = normalise_unit(v.get("unit"))
        if unit is not None:
            out["unit"] = unit
    return out


def normalise_food(v: object) -> Item | None:
    return _normalise_answered(v, NEW_FOOD_TARGET)


def normalise_habit(v: object) -> Item | None:
    return _normalise_answered(v, NEW_HABIT_TARGET)


type Normaliser = Callable[[object], Item | None]
#: Each kind's item normaliser.
KIND_NORMALISERS: dict[TypeId, Normaliser] = {
    STRENGTH.id: normalise_exercise,
    CARDIO.id: normalise_cardio,
    FOOD.id: normalise_food,
    MOBILITY.id: normalise_mobility,
    HABIT.id: normalise_habit,
}
#: Each of the first three trackers' item normaliser, through its kind.
NORMALISERS: dict[Section, Normaliser] = {
    name: KIND_NORMALISERS[tracker_type.id] for name, tracker_type in SECTION_TYPES.items()
}


class PlanTooLong(Invalid):
    """A write would give a week's plan more than MAX_PLAN_ITEMS; nothing was changed."""

    def __init__(self) -> None:
        super().__init__(f"a week holds at most {MAX_PLAN_ITEMS} items. Remove one first")


@dataclass(frozen=True)
class StrictItem:
    """`item` is the normalised item, or None with `problems` saying why in plain English."""

    item: Item | None
    problems: list[str] = field(default_factory=list)


def strict_kind_item(kind: TypeId, raw: object) -> StrictItem:
    """Like the kind's normaliser, but names what is wrong rather than dropping the item.

    Follows the web app's rules (`src/stores/planner.ts`): names are trimmed and may not be empty,
    and an exercise (strength or mobility) counts reps or seconds, not both, and has a group of
    at most MAX_GROUP characters, or none. A food's or a habit's `perDay` and `unit` need a count
    (K424). It also caps names at `MAX_NAME`.
    """
    if not isinstance(raw, dict):
        return StrictItem(None, ["item is not an object"])
    problems: list[str] = []
    item_id = raw.get("id")
    if not isinstance(item_id, str):
        problems.append("id is missing")
    elif not 1 <= len(item_id) <= MAX_ITEM_ID:
        problems.append(f"id must be 1 to {MAX_ITEM_ID} characters")
    name = raw.get("name")
    name = name.strip() if isinstance(name, str) else ""
    if not name:
        problems.append("name is empty")
    elif len(name) > MAX_NAME:
        problems.append(f"name is over {MAX_NAME} characters")
    if kind in (STRENGTH.id, MOBILITY.id):
        problems += _measure_problems(raw)
        problems += _group_problems(raw.get("group"))
    if TYPES[kind].great_only:
        problems += _answer_problems(raw)
    if problems:
        return StrictItem(None, problems)
    item = KIND_NORMALISERS[kind]({**raw, "name": name})
    # The checks above cover what the normaliser rejects, so it never returns None here.
    assert item is not None
    return StrictItem(item)


def _group_problems(group: object) -> list[str]:
    """What is wrong with an exercise's group (K277): text, at most MAX_GROUP characters once
    trimmed. None, or text that is blank once trimmed, is no group."""
    if group is None:
        return []
    if not isinstance(group, str):
        return ["group must be text"]
    if len(js_trim(group)) > MAX_GROUP:
        return [f"group is over {MAX_GROUP} characters"]
    return []


def _measure_problems(raw: Mapping[str, Any]) -> list[str]:
    """What an exercise's fields get wrong for its measure (K238-K241): a measure that is none,
    sets, reps, seconds or per-side on a run, seconds on steps, and reps and seconds both."""
    measure = raw.get("measure")
    reps, duration = to_int(raw.get("reps"), 0), to_int(raw.get("duration"), 0)
    if measure is not None and measure not in MEASURES:
        return ["measure must be steps or run, or left out for reps or time"]
    if measure == "run":
        given = {
            "sets": to_int(raw.get("sets"), 0) > 0,
            "reps": reps > 0,
            "seconds": duration > 0,
            "per_side": raw.get("perSide") is True,
        }
        has = [word for word, yes in given.items() if yes]
        return [f"a run has no {', '.join(has)}"] if has else []
    if measure == "steps" and duration > 0:
        return ["steps take no seconds"]
    if reps > 0 and duration > 0:
        return ["give reps or seconds, not both"]
    return []


def _answer_problems(raw: Mapping[str, Any]) -> list[str]:
    """What a food's or a habit's measure gets wrong (K424): a measure that is none, `perDay` or
    `unit` without a count, `perDay` out of its range, and a unit that isn't text, is over
    MAX_UNIT characters or is no word (K428). A `perDay` or `unit` of None is one not given."""
    measure = raw.get("measure")
    if measure is not None and measure != YES_MEASURE and measure not in ANSWER_MEASURES:
        return ["measure must be yes, light or count"]
    per_day, unit = raw.get("perDay"), raw.get("unit")
    if measure != "count":
        given = {"per_day": per_day is not None, "unit": unit is not None}
        has = [word for word, yes in given.items() if yes]
        return [f"only a count has {' and '.join(has)}: set measure to count"] if has else []
    problems: list[str] = []
    if per_day is not None and (
        type(per_day) is not int or not MIN_PER_DAY <= per_day <= MAX_PER_DAY
    ):
        problems.append(f"per_day must be a whole number from {MIN_PER_DAY} to {MAX_PER_DAY}")
    if unit is not None and not isinstance(unit, str):
        problems.append("unit must be text")
    elif unit is not None and len(js_trim(unit)) > MAX_UNIT:
        problems.append(f"unit is over {MAX_UNIT} characters")
    elif unit is not None and js_trim(unit) and not is_word(unit):
        problems.append("unit must be a word, such as cups")
    return problems


def plan_source(plans: Mapping[str, object], week: str) -> str | None:
    """The week whose plan `week` shows: its own; else the latest earlier planned week (carry
    forward); else, for weeks before the first plan, the earliest one. None when nothing is
    planned yet. An empty plan is a plan."""
    if week in plans:
        return week
    # `YYYY-MM-DD` keys sort chronologically as strings.
    keys = sorted(plans)
    earlier = [k for k in keys if k < week]
    if earlier:
        return earlier[-1]
    return keys[0] if keys else None


def default_items(tracker_id: str) -> list[Item]:
    """The items a week shows while nothing is planned (spec §4, "Default items"): storage.ts's
    defaultExercises on the `exercise` tracker and defaultFoods on the `diet` tracker. Every
    other tracker starts empty: `cardio` (an account from before Cardio shows an empty section)
    and each tracker the person makes."""
    if tracker_id == "exercise":
        return [
            {"id": "pu", "name": "Push-ups", "reps": 10, "target": 4},
            {"id": "pl", "name": "Pull-ups", "reps": 3, "target": 4},
            {"id": "sq", "name": "Squats", "reps": 15, "target": 4},
            {"id": "be", "name": "Back extensions", "reps": 12, "target": 3},
            {"id": "kh", "name": "Kettlebell halos", "reps": 8, "perSide": True, "target": 3},
        ]
    if tracker_id == "diet":
        return [
            {"id": "veg", "name": "Vegetables", "target": 7},
            {"id": "fruit", "name": "Fruit", "target": 5},
            {"id": "fish", "name": "Fish", "target": 2},
            {"id": "nuts", "name": "Nuts", "target": 3},
        ]
    return []


def week_items(tracker_id: str, plans: Mapping[str, list[Item]], week: str) -> list[Item]:
    """The items `week` shows: its plan source's, or the tracker's defaults. A copy, safe to
    change."""
    source = plan_source(plans, week)
    return copy.deepcopy(plans[source]) if source is not None else default_items(tracker_id)


#: The fields that follow the day which every stored item keeps, at 0 too. Any other is left out
#: of an item at its none (0, or false for `perSide`), as the kinds' normalisers leave it out.
_ALWAYS_KEPT = frozenset({"reps", "target"})


def day_items(
    items: Sequence[Item], days: Mapping[str, Mapping[str, DayValues]], day: int
) -> list[Item]:
    """The week's items as they stand on `day`, 0 (Monday) to 6 (Sunday), given the week's day
    values (docs/api.md §3, Day values). Each item's values for that day are laid over it, and a
    field at its none (0, or false for `perSide`) is left out unless every item keeps it (`reps`,
    `target`), so a day's item reads as a stored one does. Sunday's are the items themselves, and
    so is every day of a week with none (`{}`), such as a week carried forward. Pass only a week's
    own day values, read against these items (`normalise_plan_days`). An item with day values is a
    new dict; one without is the item itself, so neither is changed in place. The app's
    `dayItems` (src/lib/plans.ts), held to the same cases by fixtures/plan-days/."""
    on_day = days.get(str(day), {}) if 0 <= day < 6 else {}
    out: list[Item] = []
    for it in items:
        values = on_day.get(it["id"])
        if not values:
            out.append(it)
            continue
        item: dict[str, Any] = dict(it)
        for name, value in values.items():
            if name not in _ALWAYS_KEPT and (value is False or value == 0):
                item.pop(name, None)
            else:
                item[name] = value
        out.append(item)
    return out


def week_goal_from(targets: Iterable[int | float]) -> int:
    """A week's goal from its days' targets (§6.2 of the programmes spec, K163, and D3 of plain
    trackers' day values): their sum over 7, rounded up. A day not given counts 0. A week with one
    target all week keeps it: 3 + 3 then 5 from Wednesday is 5, and 3 + 3 then 0 is 1. Exact: a
    Fraction, never a float. Programmes' `week_goal` and `week_goal_of` both count by it."""
    total = sum((Fraction(t) for t in targets), Fraction(0))
    return math.ceil(total / 7)


def week_goal_of(item: Mapping[str, Any], days: Mapping[str, Mapping[str, DayValues]]) -> int:
    """An item's goal for a week with day values `days` (D3): its seven days' targets, Monday's to
    Saturday's from `days` where they differ and Sunday's its own, by `week_goal_from`. A week with
    none keeps the item's own target. The app's `weekGoal` (src/lib/tracker.ts)."""
    own = item["target"]
    targets = [days.get(str(day), {}).get(item["id"], {}).get("target", own) for day in range(6)]
    return week_goal_from([*targets, own])


#: The kinds whose items have a measure (K424): food and habits.
MEASURED_KINDS: tuple[TypeId, ...] = tuple(t.id for t in TYPES.values() if t.great_only)


def is_recovery(item: Mapping[str, object] | None) -> bool:
    """Whether `item`, an exercise, is a run (K238-K241), whose day's count is recovery days + 1.
    Ask only of COUNTED_KINDS."""
    return item is not None and item.get("measure") == "run"


def is_steps(item: Mapping[str, object] | None) -> bool:
    """Whether `item` counts steps (K238-K241): reps in every way but the word."""
    return item is not None and item.get("measure") == "steps"


def normalise_kind_items(kind: TypeId, v: list[Any]) -> list[Item]:
    """A plan's items for a tracker of `kind`, dropping any that fail validation."""
    normalise = KIND_NORMALISERS[kind]
    return [it for it in map(normalise, v) if it is not None]


def normalise_plans(kind: TypeId, v: object) -> Plans:
    plans: Plans = {}
    if not isinstance(v, dict):
        return plans
    for week, items in v.items():
        if is_week(week) and isinstance(items, list):
            plans[week] = normalise_kind_items(kind, items)
    return plans


def keep_measures(
    kind: TypeId, raw_items: Sequence[Any], shown: Sequence[Item]
) -> tuple[list[Any], frozenset[str]]:
    """A client's items with the measures an older tab would erase (K427), and the ids kept.

    Code from before measures drops `measure`, `perDay` and `unit`, so a food or a habit sent
    with no `measure` key takes all three from the item of its id in `shown`, the items the week
    shows, whatever `perDay` or `unit` it has itself. One sent with `measure` is as sent, `yes`
    included, and one `shown` lacks is yes or no. An exercise's items are as sent."""
    if not TYPES[kind].great_only:
        return list(raw_items), frozenset()
    saved = {it["id"]: it for it in shown if it.get("measure") in ANSWER_MEASURES}
    out: list[Any] = []
    kept: set[str] = set()
    for raw in raw_items:
        if isinstance(raw, dict) and "measure" not in raw and isinstance(raw.get("id"), str):
            item = saved.get(raw["id"])
            if item is not None:
                rest = {k: v for k, v in raw.items() if k not in ("perDay", "unit")}
                raw = rest | {k: item[k] for k in ("measure", "perDay", "unit") if k in item}
                kept.add(item["id"])
        out.append(raw)
    return out, frozenset(kept)


def keep_per_day(
    raw_days: Mapping[str, object], saved: PlanDays, kept: frozenset[str]
) -> dict[str, object]:
    """A client's day values with the saved `perDay` of each item in `kept` (`keep_measures`,
    K427): the code that dropped the item's `perDay` dropped its days' too. A `perDay` sent stays
    as sent."""
    out: dict[str, object] = dict(raw_days)
    for day, entries in saved.items():
        for item_id, values in entries.items():
            if item_id not in kept or "perDay" not in values:
                continue
            on_day = out.get(day, {})
            sent = on_day.get(item_id, {}) if isinstance(on_day, dict) else None
            if isinstance(on_day, dict) and isinstance(sent, dict):
                out[day] = {**on_day, item_id: {"perDay": values["perDay"], **sent}}
    return out
