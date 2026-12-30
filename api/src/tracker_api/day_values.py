"""A plan's day values (docs/api.md §2): what each day of a week changes in its items."""

import json
import re
from collections.abc import Mapping, Sequence
from typing import Any

from .plan_items import KIND_NORMALISERS
from .shapes import DAY_KEYS, DayValues, Item, PlanDays, PlanDaysByWeek, Plans, Problem
from .types import CARDIO, FOOD, HABIT, MOBILITY, STRENGTH, TypeId
from .values import as_number

MAX_DAYS_PROBLEMS = 50


class PlanDaysInvalid(ValueError):
    """A plan write's `days` the server can't take, with its first `MAX_DAYS_PROBLEMS` problems.
    REST answers it 400 `invalid` with the problems under `errors`, and nothing changes."""

    def __init__(self, problems: Sequence[Problem]) -> None:
        self.problems = tuple(problems[:MAX_DAYS_PROBLEMS])
        super().__init__("; ".join(f"{p.path}: {p.message}" for p in self.problems))


DAYS_NOT_AN_OBJECT = (
    "give the day values as an object by day, 0 (Monday) to 5 (Saturday), or leave days out to"
    " keep the saved ones."
)
NOT_A_DAY = (
    "a day's values go on day 0 (Monday) to 5 (Saturday); Sunday's are the item's own, in items."
)
#: The fields that follow the day (D2), by kind, in the order the stored form keeps them. An
#: item's name, group, measure and unit, and which items the week has, stay the same all week.
DAY_FIELDS: dict[TypeId, tuple[str, ...]] = {
    STRENGTH.id: ("sets", "reps", "duration", "perSide", "weight", "target"),
    MOBILITY.id: ("sets", "reps", "duration", "perSide", "target"),
    CARDIO.id: ("duration", "distance", "target"),
    FOOD.id: ("perDay", "target"),
    HABIT.id: ("perDay", "target"),
}
#: A key a JSON path names after a dot; any other is quoted, as `programme.json_path` does.
_PLAIN_KEY_RE = re.compile(r"[A-Za-z0-9_*-]+")


def key_path(base: str, key: str) -> str:
    """The path to `key` inside `base`, written as a programme's problems are: `days.2.pu`, or
    `days.2["Push ups"]` for a key that isn't letters, digits, `_`, `*` or `-`."""
    if _PLAIN_KEY_RE.fullmatch(key):
        return f"{base}.{key}"
    return f"{base}[{json.dumps(key, ensure_ascii=False)}]"


def day_value(item: Mapping[str, Any], field: str) -> int | float | bool:
    """An item's value of a field that follows the day, with a field it leaves out at its none: 0,
    or false for `perSide`. A day's value and the item's own compare by it."""
    if field == "perSide":
        return item.get("perSide") is True
    value: int | float = item.get(field, 0)
    return value


def _listed(words: Sequence[str]) -> str:
    """`a, b and c`."""
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def _plan_days(
    kind: TypeId, items: Sequence[Item], raw: Mapping[str, object], path: str
) -> tuple[PlanDays, list[Problem]]:
    """A week's day values read against its items, and every problem found on the way. Each
    item's given values are laid over the item and the result normalised by the kind's rules, so
    a value is rounded and clamped as the item's own field is, and a measure's rules hold (a run
    keeps no reps on any day). A field whose day value then equals the item's drops out, and so
    does an item or a day left with none. What a problem names is left out of the result."""
    fields = DAY_FIELDS[kind]
    normalise = KIND_NORMALISERS[kind]
    by_id: dict[str, Item] = {}
    for it in items:
        base = normalise(it)
        # `__proto__` would be the object's prototype to the app, so no day value names it.
        if base is not None and base["id"] != "__proto__":
            by_id.setdefault(base["id"], base)
    problems: list[Problem] = []
    found: dict[str, dict[str, DayValues]] = {}
    for day, entries in raw.items():
        at_day = key_path(path, day)
        if day not in DAY_KEYS:
            problems.append(Problem(at_day, NOT_A_DAY))
            continue
        if not isinstance(entries, dict):
            problems.append(Problem(at_day, "give the day's values as an object by item id."))
            continue
        for item_id, values in entries.items():
            at_item = key_path(at_day, item_id)
            item = by_id.get(item_id)
            if item is None:
                problems.append(
                    Problem(
                        at_item,
                        f"the week's items have no {item_id}, so it has no day values:"
                        " give them only for an item in items.",
                    )
                )
                continue
            if not isinstance(values, dict):
                problems.append(
                    Problem(at_item, 'give the item\'s values as an object by field: {"reps": 12}.')
                )
                continue
            given: dict[str, object] = {}
            for name, value in values.items():
                at_field = key_path(at_item, name)
                if name not in fields:
                    problems.append(
                        Problem(
                            at_field,
                            f"{name} doesn't change by day: a {kind} item's day values are"
                            f" {_listed(fields)}.",
                        )
                    )
                elif name == "perSide" and not isinstance(value, bool):
                    problems.append(Problem(at_field, "give true or false for each side."))
                elif name != "perSide" and as_number(value) is None:
                    problems.append(Problem(at_field, f"give {name} as a number, 0 for none."))
                else:
                    given[name] = value
            on_day = normalise({**item, **given})
            if on_day is None:  # never: the item normalised, and the values are its own fields
                continue
            changed: DayValues = {
                f: day_value(on_day, f)
                for f in fields
                if day_value(on_day, f) != day_value(item, f)
            }
            if changed:
                found.setdefault(day, {})[item_id] = changed
    # Days Monday first, and each day's items in the plan's order, so equal values read equal.
    days: PlanDays = {}
    for day in DAY_KEYS:
        if day in found:
            days[day] = {i: found[day][i] for i in by_id if i in found[day]}
    return days, problems


def check_plan_days(kind: TypeId, items: Sequence[Item], raw: Mapping[str, object]) -> PlanDays:
    """A plan write's `days` read against its items (`_plan_days`), or PlanDaysInvalid with every
    problem: a day other than "0" to "5", an item the items lack, a field the kind doesn't change
    by day, a value of the wrong type, or a day or item that isn't an object."""
    days, problems = _plan_days(kind, items, raw, "days")
    if problems:
        raise PlanDaysInvalid(problems)
    return days


def normalise_plan_days(kind: TypeId, items: Sequence[Item], raw: object) -> PlanDays:
    """A week's day values read against its items by `check_plan_days`' rules, except that what
    that refuses drops out: for stored day values, which a write of the items alone may have
    left behind, and a file's. Anything but an object is none."""
    if not isinstance(raw, dict):
        return {}
    return _plan_days(kind, items, raw, "days")[0]


def normalise_plan_days_by_week(kind: TypeId, plans: Plans, raw: object) -> PlanDaysByWeek:
    """A file's day values, `{week: days}`, each week read against its plan in `plans`
    (`normalise_plan_days`). A week without a plan there, or left with none, drops out."""
    out: PlanDaysByWeek = {}
    if not isinstance(raw, dict):
        return out
    for week, days in raw.items():
        if week in plans:
            found = normalise_plan_days(kind, plans[week], days)
            if found:
                out[week] = found
    return out


def encode_plan_days(days: PlanDays) -> str | None:
    """A week's day values as `plans.days_json` holds them: None (NULL) for none."""
    return json.dumps(days) if days else None
