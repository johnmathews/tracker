"""Marks, their counted sets and rest days: reading them, packing them into the database's masks,
and merging two logs."""

from collections.abc import Callable, Mapping, Sequence
from typing import Any, TypeIs, cast

from .plan_items import MEASURED_KINDS, day_items, is_recovery, normalise_per_day, plan_source
from .shapes import (
    ALL_DAYS,
    COUNT_BITS,
    COUNT_MASK,
    MARKS,
    MAX_COUNT,
    MAX_RECOVERY_COUNT,
    NO_COUNTS,
    CountLog,
    Counts,
    Days,
    Log,
    Mark,
    PlanDaysByWeek,
    Plans,
    RestLog,
    SectionData,
    Summary,
    is_monday,
    is_week,
)
from .types import MOBILITY, STRENGTH, TYPES, TypeId
from .values import as_number


def is_mark(v: object) -> TypeIs[Mark]:
    return isinstance(v, str) and v in MARKS


def normalise_mark(v: object) -> Mark | None:
    """One stored day: a mark as it is, a `true` from before marks had kinds as `great`, else
    None. Nothing else counts: not `1`, `"true"` or `"GREAT"`."""
    if v is True:
        return "great"
    return v if is_mark(v) else None


def normalise_days(v: list[Any]) -> Days:
    """Exactly seven days, each a mark or None."""
    return [normalise_mark(v[i]) if i < len(v) else None for i in range(7)]


def normalise_log(v: object) -> Log:
    log: Log = {}
    if not isinstance(v, dict):
        return log
    for week, entries in v.items():
        if not is_week(week) or not isinstance(entries, dict):
            continue
        # JavaScript drops a `__proto__` entry: assigning it sets the object's prototype instead.
        log[week] = {
            i: normalise_days(d)
            for i, d in entries.items()
            if isinstance(d, list) and i != "__proto__"
        }
    return log


def normalise_count(v: object) -> int:
    """One day's count: a whole number from 0 to MAX_COUNT, else 0 (no count)."""
    n = as_number(v)
    if n is None or not n.is_integer() or not 0 <= n <= MAX_COUNT:
        return 0
    return int(n)


def mark_counts(kind: TypeId, mark: str | None) -> bool:
    """Whether a day's mark counts towards a goal (K425): only a great one, in any drawing, on
    food and habits, and every mark on the other kinds. The kind decides, not the item's measure.
    A day that doesn't count is still answered when it has a mark: ask `mark is not None`."""
    if mark is None:
        return False
    return not TYPES[kind].great_only or mark.split("-")[0] == "great"


#: The tracker kinds whose items count sets (K198). A food's or a habit's count is no set, and a
#: run is only on these kinds.
COUNTED_KINDS: tuple[TypeId, ...] = (STRENGTH.id, MOBILITY.id)


def counted_sets(kind: str, item: Mapping[str, object] | None) -> int:
    """The number a day of `item` counts against (K198, K207): its sets when it has 1 or more on a
    strength or mobility tracker, timed, by reps or by steps, and a count's `perDay` on a food or
    habit tracker (K424), else 0, as the app's `countedSets` (`fixtures/counted-sets.json` and
    `fixtures/measures.json` hold both to the same cases). 0 means the item never keeps a count.
    A run counts 1 (K238-K241), so its day is always `great-solid`, and its count is recovery
    days + 1 (`recovery_days`)."""
    if item is None:
        return 0
    if kind in MEASURED_KINDS:
        return normalise_per_day(item.get("perDay")) if item.get("measure") == "count" else 0
    if kind not in COUNTED_KINDS:
        return 0
    if is_recovery(item):
        return 1
    sets = item.get("sets", 0)
    return sets if type(sets) is int and sets >= 1 else 0


def keeps_count(kind: str, item: Mapping[str, object] | None, count: int) -> bool:
    """Whether a day of `item` keeps `count` (K200): an item that counts sets keeps 1 to
    MAX_COUNT, and a run 1 to MAX_RECOVERY_COUNT (K238-K241). 0, no count, fits any item."""
    if count == 0:
        return True
    if not counted_sets(kind, item):
        return False
    run = kind in COUNTED_KINDS and is_recovery(item)
    return count <= (MAX_RECOVERY_COUNT if run else MAX_COUNT)


def recovery_days(counts: Sequence[int]) -> list[int | None]:
    """A run's days as recovery days (K238-K241): each stored count less 1, so an easy run reads
    0, and None for a day without a count or with one no run keeps. The one place the stored +1
    comes off."""
    return [n - 1 if 1 <= n <= MAX_RECOVERY_COUNT else None for n in counts]


def keep_counted(
    counts: CountLog,
    kind: str,
    plans: Plans,
    plan_days: PlanDaysByWeek | None = None,
    *,
    gone: bool = False,
) -> CountLog:
    """`counts` left only on items that count sets (`counted_sets`) in the plan each week shows
    (`plan_source`), as a tick write keeps them (JOH-15), and on a run only from 1 to
    MAX_RECOVERY_COUNT (`keeps_count`). Each day is judged by the item as it stands that day
    (`day_items`, D6), with the week's own day values in `plan_days`, by week: a week carried
    forward has none. A week with no plan shows the defaults, which have no sets, so it keeps
    none. A row or week left with nothing drops out.

    `gone` is for a programme's run: a count also stays on an item that day's plan doesn't hold,
    since an activity can end after its day was marked, and an undo brings it back."""

    def stays(item: Mapping[str, object] | None, n: int) -> bool:
        return (gone and item is None) or keeps_count(kind, item, n)

    out: CountLog = {}
    for week, rows in counts.items():
        source = plan_source(plans, week)
        own = (plan_days or {}).get(week, {}) if source == week else {}
        by_day = [
            {it["id"]: it for it in day_items(plans[source], own, day)}
            if source is not None
            else {}
            for day in range(7)
        ]
        kept: dict[str, Counts] = {}
        for i, row in rows.items():
            days = [n if stays(by_day[day].get(i), n) else 0 for day, n in enumerate(row)]
            if any(days):
                kept[i] = days
        if kept:
            out[week] = kept
    return out


def normalise_counts(v: object, log: Log) -> CountLog:
    """A file's counted sets (K198), `{week: {item: [seven counts]}}`. A count stays only on a
    day `log` marks; any other day, or a value that is no count, reads as 0. A row left with no
    count drops out, and so does a week left with no row."""
    out: CountLog = {}
    if not isinstance(v, dict):
        return out
    for week, entries in v.items():
        if not is_week(week) or not isinstance(entries, dict):
            continue
        marks = log.get(week, {})
        rows: dict[str, Counts] = {}
        for item_id, raw in entries.items():
            if not isinstance(raw, list) or item_id == "__proto__":
                continue
            days = marks.get(item_id, [None] * 7)
            counts = [
                normalise_count(raw[i]) if i < len(raw) and days[i] is not None else 0
                for i in range(7)
            ]
            if any(counts):
                rows[item_id] = counts
        if rows:
            out[week] = rows
    return out


def normalise_rest(v: object) -> RestLog:
    """A file's rest days (K218), `{monday: mask}`. A key that isn't a Monday written
    `YYYY-MM-DD` drops, as does a value that isn't a whole number from 1 to 127."""
    out: RestLog = {}
    if not isinstance(v, dict):
        return out
    for week, raw in v.items():
        n = as_number(raw)
        if is_monday(week) and n is not None and n.is_integer() and 1 <= n <= ALL_DAYS:
            out[week] = int(n)
    return out


def pack_counts(counts: Sequence[int]) -> int:
    """Seven counts as `ticks.counts`: day d in bits 5d to 5d + 4."""
    return sum((c & COUNT_MASK) << (COUNT_BITS * d) for d, c in enumerate(counts[:7]))


def unpack_counts(packed: int) -> Counts:
    """`ticks.counts` as seven counts, Monday first."""
    return [(packed >> (COUNT_BITS * d)) & COUNT_MASK for d in range(7)]


NO_DAYS: Days = [None] * 7


def merge_counts(existing: SectionData, incoming: SectionData) -> CountLog:
    """The counted sets a merge keeps (K198): each day's count comes from the side whose mark
    the day keeps, the account's when it has one, else the file's. Rows with no count drop."""
    mine_counts, theirs_counts = existing.get("counts", {}), incoming.get("counts", {})
    out: CountLog = {}
    for week in {**mine_counts, **theirs_counts}:
        mine_log = existing["log"].get(week, {})
        rows: dict[str, Counts] = {}
        for item_id in {**mine_counts.get(week, {}), **theirs_counts.get(week, {})}:
            marks = mine_log.get(item_id, NO_DAYS)
            mine = mine_counts.get(week, {}).get(item_id, NO_COUNTS)
            theirs = theirs_counts.get(week, {}).get(item_id, NO_COUNTS)
            row = [mine[d] if marks[d] is not None else theirs[d] for d in range(7)]
            if any(row):
                rows[item_id] = row
        if rows:
            out[week] = rows
    return out


def merge_summary(existing: SectionData, incoming: SectionData) -> Summary:
    """What a merge would add: weeks that gain a plan, empty days that gain a mark, and items
    that gain details, counted by item rather than by row. An item gains details when it has no
    rows and the file brings a document for it: rows that are all cleared bring nothing to show.
    When the file carries rest days (K218), `rest` counts the days it adds."""
    weeks = sum(1 for w in incoming["plans"] if w not in existing["plans"])
    ticks = 0
    for week, entries in incoming["log"].items():
        for item_id, days in entries.items():
            mine = existing["log"].get(week, {}).get(item_id, NO_DAYS)
            ticks += sum(1 for i, m in enumerate(days) if m is not None and mine[i] is None)
    details = sum(
        1
        for i, rows in incoming["details"].items()
        if i not in existing["details"] and any(rows.values())
    )
    out: Summary = {"weeks": weeks, "ticks": ticks, "details": details}
    if "rest" in incoming:
        had = existing.get("rest", {})
        out["rest"] = sum(
            (days & ~had.get(week, 0)).bit_count() for week, days in incoming["rest"].items()
        )
    return out


type Masks = tuple[int, int, int, int, int]


def _mask(days: Days, keep: Callable[[Mark], bool]) -> int:
    return sum(1 << i for i, m in enumerate(days[:7]) if m is not None and keep(m))


def days_to_masks(days: Days) -> Masks:
    """Seven marks as the `ticks` row's 7-bit masks, Monday in bit 0: `days` holds every marked
    day; `partial` and `missed` the days of that kind, and `solid` and `hatch` the days in that
    drawing, all inside `days`."""
    return (
        _mask(days, lambda m: True),
        _mask(days, lambda m: m.startswith("partial")),
        _mask(days, lambda m: m.startswith("missed")),
        _mask(days, lambda m: m.endswith("-solid")),
        _mask(days, lambda m: m.endswith("-hatch")),
    )


def masks_to_days(days: int, partial: int, missed: int, solid: int, hatch: int) -> Days:
    """A `ticks` row's masks as seven marks: a marked day in neither kind's mask is `great`, and
    in neither drawing's mask is the zigzag."""
    out: Days = []
    for i in range(7):
        bit = 1 << i
        if not days & bit:
            out.append(None)
            continue
        kind = "partial" if partial & bit else "missed" if missed & bit else "great"
        drawing = "-solid" if solid & bit else "-hatch" if hatch & bit else ""
        out.append(cast(Mark, kind + drawing))
    return out
