"""The checks of a request's parts, each refusing with a sentence that names the field (`Invalid`):
a plan's body, an item's details, a mark, a rest day, a tracker's name, kind and changes.

What the data itself looks like is in `shapes`, and reading it is in `plan_items`, `mark_values`,
`day_values`, `item_details` and `export_format`: the port of src/lib/storage.ts's normalisers and
src/lib/transfer.ts's parse and merge rules. Each function there mirrors its TypeScript namesake.
Where Python's defaults differ from JavaScript's, the code follows JavaScript (`values`): halves
round up (`Math.round`), `True` is not a number, `NaN` is not JSON, and week keys need ASCII digits
with nothing after them. `tests/test_parity.py` runs the shared fixtures in `fixtures/transfer/` to
keep the two in step.
"""

from datetime import date, timedelta
from typing import Any, TypedDict

from .day_values import DAYS_NOT_AN_OBJECT, PlanDaysInvalid
from .mark_values import is_mark
from .settings import MAX_DAILY_PICK, MIN_DAILY_PICK
from .shapes import (
    MAX_COUNT,
    MAX_ITEM_ID,
    MAX_POSITION,
    MAX_TRACKER_NAME,
    TRACKER_COLOURS,
    Invalid,
    Mark,
    Problem,
    TrackerColour,
    is_monday,
    is_tracker_colour,
    is_tracker_id,
    week_key,
)
from .types import TYPES, TypeId
from .values import (
    BLANK,
)

"""The most problems a refused `days` names: enough to fix a real body by, and a bad body's answer
stays small however many keys it holds."""


def check_plan_body(body: dict[str, Any]) -> tuple[list[Any], int, dict[str, Any] | None]:
    """A plan write's `items` (a list), `rev` (an int from 0 up, not a bool) and `days`, the
    week's day values as sent, which `check_plan_days` reads against the items once they are
    normalised. `days` is None when the body leaves it out, which keeps the saved ones (D4); one
    that isn't an object, null included, is PlanDaysInvalid."""
    items, rev = body.get("items"), body.get("rev")
    if not isinstance(items, list) or type(rev) is not int or rev < 0:
        raise Invalid("items must be a list and rev a whole number from 0")
    if "days" not in body:
        return items, rev, None
    days = body["days"]
    if not isinstance(days, dict):
        raise PlanDaysInvalid([Problem("days", DAYS_NOT_AN_OBJECT)])
    return items, rev, days


def check_details_body(
    body: dict[str, Any],
) -> tuple[dict[str, Any], int, bool, str | None]:
    """A details write's `details` (an object), `rev` (an int from 0 up, not a bool), `pin` (a
    bool; false when absent, as an older tab sends it): whether the server writes the edit's pins
    (`week_store.put_details`), and `current`, the device's current week when the edit was made (a
    Monday), which decides the pins in place of the server's week (K195); None when absent."""
    details, rev, pin = body.get("details"), body.get("rev"), body.get("pin", False)
    if not isinstance(details, dict) or type(rev) is not int or rev < 0:
        raise Invalid("details must be an object and rev a whole number from 0")
    if not isinstance(pin, bool):
        raise Invalid("pin must be true or false")
    if "current" not in body:
        return details, rev, pin, None
    current = body["current"]
    if not is_monday(current):
        raise Invalid("current must be a Monday such as 2026-10-19")
    return details, rev, pin, current


def check_item_id(item_id: str) -> str:
    if not 1 <= len(item_id) <= MAX_ITEM_ID:
        raise Invalid(f"item id must be 1 to {MAX_ITEM_ID} characters")
    return item_id


def check_details_id(item_id: str) -> str:
    """An id the details path can name: `check_item_id`'s, with no `/` and not `.` or `..`.
    Starlette decodes `%2F` before routing, and browsers fold dot segments out of a path, so a
    write for such an id would never reach its item. The app's `isDetailsId` is the same rule.
    Plans and ticks keep any id (an import may carry one); only details refuse these."""
    if "/" in item_id or item_id in (".", ".."):
        raise Invalid("item id must not hold a / or be . or ..")
    return check_item_id(item_id)


def check_rest_body(body: dict[str, Any]) -> bool:
    """A rest write's `rest`: true to make the day a rest day, false to clear it (K218)."""
    rest = body.get("rest")
    if not isinstance(rest, bool):
        raise Invalid("rest must be true or false")
    return rest


def check_day(day: int) -> int:
    if not 0 <= day <= 6:
        raise Invalid("day must be 0 (Monday) to 6 (Sunday)")
    return day


def check_tracker_id(v: object) -> str:
    if not is_tracker_id(v):
        raise Invalid("a tracker id is 1 to 64 letters, digits, - or _")
    return v


def check_tracker_name(v: object) -> str:
    """A tracker's name, trimmed: 1 to MAX_TRACKER_NAME characters. Need not be unique."""
    name = v.strip(BLANK) if isinstance(v, str) else ""
    if not 1 <= len(name) <= MAX_TRACKER_NAME:
        raise Invalid(f"name must be 1 to {MAX_TRACKER_NAME} characters")
    return name


def check_kind(v: object) -> TypeId:
    if isinstance(v, str) and v in TYPES:
        return v
    raise Invalid(f"kind must be {' or '.join(TYPES)}")


def week_monday(v: object, today: date) -> str:
    """The Monday of the week `v` (a date written YYYY-MM-DD, any day of it) falls in, or of
    today's week when `v` is None, as a week key."""
    day = today
    if v is not None:
        try:
            day = date.fromisoformat(week_key(v) if isinstance(v, str) else "")
        except ValueError:
            raise Invalid("week must be a date such as 2026-10-19") from None
    return (day - timedelta(days=day.weekday())).isoformat()


def _whole(v: object, lo: int, hi: int, what: str) -> int:
    if type(v) is not int or not lo <= v <= hi:
        raise Invalid(f"{what} must be a whole number from {lo} to {hi}")
    return v


class TrackerChanges(TypedDict, total=False):
    """What a `PATCH /api/trackers/{id}` changes: any of these, at least one."""

    name: str
    position: int
    dailyTarget: int | None
    #: None takes the colour away.
    colour: TrackerColour | None


def check_tracker_patch(body: dict[str, Any], kind: TypeId) -> tuple[TrackerChanges, int]:
    """A tracker write's changes and `rev` (a whole number from 0). The daily target is a whole
    number from 1 to 8 for a kind with one, and null for a kind without. The colour (K434) is one of
    TRACKER_COLOURS, or null for none."""
    rev = body.get("rev")
    if type(rev) is not int or rev < 0:
        raise Invalid("rev must be a whole number from 0")
    changes: TrackerChanges = {}
    if "name" in body:
        changes["name"] = check_tracker_name(body["name"])
    if "position" in body:
        changes["position"] = _whole(body["position"], 0, MAX_POSITION, "position")
    if "dailyTarget" in body:
        target = body["dailyTarget"]
        if TYPES[kind].daily_target is None:
            if target is not None:
                raise Invalid(f"a {kind} tracker has no daily target")
            changes["dailyTarget"] = None
        else:
            changes["dailyTarget"] = _whole(target, MIN_DAILY_PICK, MAX_DAILY_PICK, "dailyTarget")
    if "colour" in body:
        colour = body["colour"]
        if colour is not None and not is_tracker_colour(colour):
            raise Invalid(f"colour must be null or one of {', '.join(TRACKER_COLOURS)}")
        changes["colour"] = colour
    if not changes:
        raise Invalid("send name, position, dailyTarget or colour")
    return changes, rev


def tick_mark(body: dict[str, Any]) -> Mark | None:
    """`{"mark": ...}`, or `{"done": bool}` from a client (or a queued tick) from before marks
    had kinds: true is `great`, false clears the day."""
    if "mark" in body:
        mark = body["mark"]
        if mark is not None and not is_mark(mark):
            raise Invalid("mark is not one of the nine marks")
        return mark
    done = body.get("done")
    if not isinstance(done, bool):
        raise Invalid("send mark, or done as true or false")
    return "great" if done else None


def tick_sets(body: dict[str, Any], mark: Mark | None) -> int:
    """A tick's counted sets (K198): `sets` is 1 to MAX_COUNT beside a mark, or null or left
    out for no count (0). A count with no mark to sit beside is refused."""
    sets = body.get("sets")
    if sets is None:
        return 0
    if type(sets) is not int or not 1 <= sets <= MAX_COUNT:
        raise Invalid(f"sets must be a whole number from 1 to {MAX_COUNT}, or null")
    if mark is None:
        raise Invalid("sets needs a mark")
    return sets
