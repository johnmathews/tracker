"""What a tracker holds week by week (docs/api.md §3): plans and their day values, item details,
marks with their counts, and rest days."""

import json
import sqlite3
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any, NamedTuple

from .day_values import check_plan_days, encode_plan_days, normalise_plan_days
from .db import need_transaction, transaction
from .item_details import details_fit, details_source, encode_details, normalise_details
from .mark_values import days_to_masks, keeps_count, masks_to_days, pack_counts, unpack_counts
from .plan_items import (
    MEASURED_KINDS,
    PlanTooLong,
    day_items,
    keep_measures,
    keep_per_day,
    normalise_kind_items,
)
from .shapes import (
    COUNT_BITS,
    MAX_PLAN_ITEMS,
    CountLog,
    Counts,
    Days,
    Details,
    DetailsByItem,
    DetailsMap,
    Invalid,
    Item,
    Log,
    Mark,
    MarkEventFile,
    PlanDays,
    PlanDaysByWeek,
    Plans,
    RestLog,
    Tracked,
    Weekday,
    WeekDetails,
    monday_key,
)
from .store import (
    APP,
    DETAILS_BYTES,
    PLAN_BYTES,
    REST_BYTES,
    TICK_BYTES,
    DetailsTooLarge,
    LockedDay,
    ProgrammeTracker,
    When,
    check_growth,
    usage,
    week_start,
)
from .tracker_store import has_run, tracker_kind
from .types import TypeId
from .validate import check_day
from .values import parse_json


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
    return week_start(when.today).isoformat()


def recommended_days_of(details: DetailsByItem, item_id: str) -> list[Weekday]:
    """An item's recommended days (K415) from its section's details as one week shows them, in
    week order; [] for none."""
    return details.get(item_id, {}).get("recommendedDays", [])


def notes_of(details: DetailsByItem, item_id: str) -> str:
    """An item's notes from its section's details as one week shows them; "" for none."""
    return details.get(item_id, {}).get("notes", "")


def load_plans(conn: sqlite3.Connection, user_id: int, section: str) -> Plans:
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
    tracker's, as `load_plans` gives them) by `normalise_plan_days`: a value for an item the week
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
        "plans": load_plans(conn, user_id, section),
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


def load_revs(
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


def plan_bytes(items_json: str, days_json: str | None) -> int:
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
        old_size = 0 if row is None else plan_bytes(row["items_json"], row["days_json"])
        check_growth(before, before - old_size + plan_bytes(encoded, days_encoded), quota)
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
    check_growth(before, before - old_size + size, quota)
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
            check_growth(before, before + TICK_BYTES, quota)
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
            insert_mark_events(conn, user_id, section, [event])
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
            check_growth(before, before + REST_BYTES, quota)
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


def insert_mark_events(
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
