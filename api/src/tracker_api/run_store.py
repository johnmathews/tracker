"""A programme's run as stored: loading it and replaying it, sealing its days, the weeks it writes,
and what the app shows of it (docs/specs/2026-11-17-programmes.md §4 to §8)."""

import json
import logging
import sqlite3
from collections.abc import Mapping, Sequence
from contextlib import suppress
from dataclasses import dataclass, replace
from datetime import date, timedelta
from typing import Any

from .db import transaction
from .export_format import normalise_reason
from .item_details import encode_details, normalise_details
from .plan_items import default_items, plan_source
from .programme import Activity, ProgrammeError, parse_programme, resolve
from .programme_replay import (
    END_PROGRAMME,
    REOPEN_PROGRAMME,
    ActivityDay,
    Change,
    DayPlan,
    Replay,
    Run,
    WeekPlan,
    day_from_json,
    day_to_json,
    replay,
    week_days,
    week_goal,
    week_items,
)
from .shapes import (
    MAX_PLAN_ITEMS,
    MAX_REASON,
    WEEKDAYS,
    Days,
    Log,
    Plans,
    Tracker,
    first_week,
    is_date,
)
from .store import (
    ONE_DAY,
    CantReopen,
    ProgrammeTracker,
    RunStatus,
    RunUnreadable,
    When,
    iso_day,
    plain_number,
    week_after,
    week_start,
)
from .tracker_store import has_run, load_tracker
from .values import BLANK
from .week_store import load_counts, load_log, load_plan_days, load_plans
from .work import plain_activities, plain_weeks, work_for_weeks, work_json

log = logging.getLogger(__name__)

# A run is a tracker of its programme's kind with a row in `programme_runs`: the run's own copy of
# the document, the parameters it started with and its start date. Its log (`run_changes`) is the
# source of truth (§5). Every write replays the log (`programme_replay`) and rewrites today's
# calendar week and every later one into `plans`, never an earlier one. Days up to yesterday are
# copied into `programme_days` before any write and on the first read each day (§8), and the
# replay reads those sealed days rather than its own output, so no later change or engine fix can
# rewrite what a past day planned (P1). Each activity's item id is its key, unique within the run.
#
# A week of plans holds one value per item, so the current week's row carries Sunday's values. Its
# days before today keep theirs in `programme_days`, which the run's grid reads. Its goal counts its
# days (§6.2, K163): `week_goal`, which the plans and the grid both use.


def parse_day(v: object, path: str, errors: list[ProgrammeError]) -> date | None:
    if not is_date(v):
        errors.append(ProgrammeError(path, "give a date written YYYY-MM-DD."))
        return None
    return date.fromisoformat(v)


def parse_reason(v: object, errors: list[ProgrammeError]) -> str | None:
    if v is not None and not isinstance(v, str):
        errors.append(ProgrammeError("reason", "give the reason as text."))
        return None
    if isinstance(v, str) and len(v.strip(BLANK)) > MAX_REASON:
        errors.append(ProgrammeError("reason", f"a reason is at most {MAX_REASON} characters."))
        return None
    return normalise_reason(v)


@dataclass(frozen=True)
class Ending:
    """End programme: the change that ended the run, its first day without the programme, and
    why; `restarted` when a restart wrote it (K164), so the new run replaces this one (K167)."""

    seq: int
    from_date: date
    reason: str | None
    restarted: bool = False


@dataclass(frozen=True)
class Loaded:
    """A run as stored: its row, its log and its sealed days, ready to replay."""

    tracker_id: str
    programme_id: str | None
    doc: dict[str, Any]
    params: dict[str, Any]
    run: Run
    changes: tuple[Change, ...]
    #: Each change's source and its time in Unix seconds, by seq.
    sources: Mapping[int, str]
    made: Mapping[int, int]
    sealed: Mapping[date, DayPlan]
    #: The latest End programme no re-open follows (K165).
    ending: Ending | None
    #: The status last stored: what the run read as at its last write or seal.
    stored_status: str
    #: For a file's run: a replay raises on the first day with more activities at once.
    most: int | None = None

    def replay(self, until: date | None = None) -> Replay:
        return replay(self.run, self.changes, sealed=self.sealed, until=until, most=self.most)

    @property
    def ended_after(self) -> date | None:
        """The day before End programme's, or None for a run not ended that way (or re-opened
        since, K165). The replay passes the end by, so its days from the end read as running:
        the weeks cut them here."""
        return None if self.ending is None else self.ending.from_date - ONE_DAY

    def last_day(self, rp: Replay) -> date | None:
        """The run's last day: the replay's, or the day before End programme's."""
        cut = self.ended_after
        if cut is None:
            return rp.end
        return cut if rp.end is None else min(rp.end, cut)

    def status(self, rp: Replay, today: date) -> RunStatus:
        if self.ending is not None and self.ending.from_date <= today:
            return "ended"
        if today < self.run.start:
            return "upcoming"
        if rp.end is not None and today > rp.end:
            return "ended"
        day = _day_of(rp, today)
        return "paused" if day is not None and day.status == "paused" else "running"


def _day_of(rp: Replay, day: date) -> DayPlan | None:
    try:
        return rp.day(day)
    except KeyError:
        return None


def stored_run(doc: object, params: Mapping[str, object], start: str) -> Run:
    """A run as stored, without checking each week's value against the item's limits: it was
    checked when it started, and an engine change since must not stop it loading (P1). Its
    parameters are still read as the document says."""
    programme = parse_programme(doc, check_ranges=False)
    return Run(
        resolved=resolve(programme, params, check_ranges=False), start=date.fromisoformat(start)
    )


def ending_of(changes: Sequence[Change]) -> Ending | None:
    """The latest End programme in a log, in `seq` order, that no re-open follows (K165)."""
    ending = None
    for c in changes:
        kind = c.body.get("type")
        if kind == END_PROGRAMME:
            ending = Ending(c.seq, c.from_date, c.reason, c.body.get("restarted") is True)
        elif kind == REOPEN_PROGRAMME:
            ending = None
    return ending


def load_run(conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When) -> Loaded | None:
    key = (user_id, tracker_id)
    row = conn.execute(
        "SELECT programme_id, doc_json, params_json, start_date, status FROM programme_runs"
        " WHERE user_id = ? AND tracker_id = ?",
        key,
    ).fetchone()
    if row is None:
        return None
    doc: dict[str, Any] = json.loads(row["doc_json"])
    params: dict[str, Any] = json.loads(row["params_json"])
    run = stored_run(doc, params, row["start_date"])
    changes: list[Change] = []
    sources: dict[int, str] = {}
    made: dict[int, int] = {}
    for r in conn.execute(
        "SELECT seq, made_at, from_date, change_json, reason, source, undone_by FROM run_changes"
        " WHERE user_id = ? AND tracker_id = ? ORDER BY seq",
        key,
    ):
        changes.append(
            Change(
                seq=r["seq"],
                from_date=date.fromisoformat(r["from_date"]),
                made_at=when.local(r["made_at"]),
                body=json.loads(r["change_json"]),
                reason=r["reason"] or None,
                undone_by=r["undone_by"],
            )
        )
        sources[r["seq"]], made[r["seq"]] = r["source"], r["made_at"]
    ending = ending_of(changes)
    if (
        ending is not None
        and not ending.restarted
        and _restarted_before_marker(conn, user_id, tracker_id, ending, doc, params)
    ):
        ending = replace(ending, restarted=True)
    sealed = {
        date.fromisoformat(r["date"]): day_from_json(json.loads(r["items_json"]))
        for r in conn.execute(
            "SELECT date, items_json FROM programme_days WHERE user_id = ? AND tracker_id = ?"
            " ORDER BY date",
            key,
        )
    }
    return Loaded(
        tracker_id=tracker_id,
        programme_id=row["programme_id"],
        doc=doc,
        params=params,
        run=run,
        changes=tuple(changes),
        sources=sources,
        made=made,
        sealed=sealed,
        ending=ending,
        stored_status=row["status"],
    )


def _restarted_before_marker(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    ending: Ending,
    doc: dict[str, Any],
    params: dict[str, Any],
) -> bool:
    """Whether an end without the `restarted` marker is a restart's from before the marker
    (K167). A restart gave its end the reason RESTARTED, from the new run's first day, and started
    the new run from this run's own document and parameters. The reason alone is text a person
    can type, so the new run must be there too: another run of the account with the same document
    and parameters, starting on the end's day."""
    if ending.reason != RESTARTED:
        return False
    return any(
        json.loads(r["doc_json"]) == doc and json.loads(r["params_json"]) == params
        for r in conn.execute(
            "SELECT doc_json, params_json FROM programme_runs"
            " WHERE user_id = ? AND tracker_id != ? AND start_date = ?",
            (user_id, tracker_id, ending.from_date.isoformat()),
        )
    )


def _seal_span(loaded: Loaded, when: When) -> tuple[date, date]:
    """The days a seal would copy: from the first unsealed day to yesterday, or to the day
    before End programme's. After a re-open (K165) the run has no end, so the next seal copies
    the days from the end's day on, which the replay reads as paused."""
    stop = when.today - ONE_DAY
    if loaded.ending is not None:
        stop = min(stop, loaded.ending.from_date - ONE_DAY)
    first = max(loaded.sealed) + ONE_DAY if loaded.sealed else week_start(loaded.run.start)
    return first, stop


def unsealed(loaded: Loaded, when: When) -> dict[date, tuple[int | None, str]]:
    """Every unsealed day of the run up to yesterday (§8), as `programme_days` holds it: its
    programme week and its plan's JSON, from the replay with the days sealed before it. Days
    after the run's last, and from End programme's on, are no longer the run's and stay out."""
    first, stop = _seal_span(loaded, when)
    if first > stop:
        return {}
    rp = loaded.replay(until=stop)
    out: dict[date, tuple[int | None, str]] = {}
    day = first
    while day <= stop and (plan := _day_of(rp, day)) is not None:
        text = json.dumps(day_to_json(plan), ensure_ascii=False, separators=(",", ":"))
        out[day] = (plan.programme_week, text)
        day += ONE_DAY
    return out


def with_sealed_days(loaded: Loaded, days: Mapping[date, tuple[int | None, str]]) -> Loaded:
    """The run with `days` sealed. They are read back as a later read will, so what the replay
    sees now is what it sees then."""
    added = {day: day_from_json(json.loads(text)) for day, (_, text) in days.items()}
    return replace(loaded, sealed={**loaded.sealed, **added})


def insert_days(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    days: Mapping[date, tuple[int | None, str]],
    now: int,
) -> None:
    conn.executemany(
        "INSERT INTO programme_days"
        " (user_id, tracker_id, date, programme_week, items_json, sealed_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        [
            (user_id, tracker_id, day.isoformat(), week, text, now)
            for day, (week, text) in days.items()
        ],
    )


def seal(conn: sqlite3.Connection, user_id: int, loaded: Loaded, when: When) -> Loaded:
    """Copy the run's `unsealed` days into `programme_days`: the plan in force each day with its
    programme and activity weeks. Inside the caller's transaction. It never checks the quota
    (P1). Returns the run with the new days."""
    days = unsealed(loaded, when)
    insert_days(conn, user_id, loaded.tracker_id, days, when.now)
    return with_sealed_days(loaded, days)


def set_status(conn: sqlite3.Connection, user_id: int, tracker_id: str, status: str) -> None:
    conn.execute(
        "UPDATE programme_runs SET status = ? WHERE user_id = ? AND tracker_id = ?",
        (status, user_id, tracker_id),
    )


def store_status(
    conn: sqlite3.Connection, user_id: int, loaded: Loaded, rp: Replay, today: date
) -> None:
    set_status(conn, user_id, loaded.tracker_id, loaded.status(rp, today))


def sealed_run(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> tuple[Loaded, Replay] | None:
    """The run with every day up to yesterday sealed first, and its replay to today; None when
    the tracker has no run. Raises RunUnreadable when the run fails to load, seal or replay, for
    any reason but the database's own: nothing is sealed from a failed replay."""
    try:
        return _seal_and_replay(conn, user_id, tracker_id, when)
    except sqlite3.Error:
        raise
    except Exception as e:
        raise RunUnreadable(tracker_id) from e


def _seal_and_replay(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> tuple[Loaded, Replay] | None:
    """`sealed_run`'s work. Only a read with a day to seal, or a status to store, takes the
    write lock: the first read each day, not every read. That write also rewrites today's week
    and the later ones (`write_weeks`), so a week written before a rule changed, such as a goal
    under Q1's Sunday rule before K163, reads the rule now; a week that reads the same keeps its
    rev."""
    loaded = load_run(conn, user_id, tracker_id, when)
    if loaded is None:
        return None
    rp = loaded.replay(until=when.today)
    first, stop = _seal_span(loaded, when)
    due = first <= stop and _day_of(rp, first) is not None
    if not due and loaded.stored_status == loaded.status(rp, when.today):
        return loaded, rp
    with transaction(conn):
        fresh = load_run(conn, user_id, tracker_id, when)
        assert fresh is not None  # runs are never deleted
        loaded = seal(conn, user_id, fresh, when)
        rp = loaded.replay(until=when.today)
        store_status(conn, user_id, loaded, rp, when.today)
        write_weeks(conn, user_id, tracker_id, rp, when.today, ended_after=loaded.ended_after)
    return loaded, rp


def seal_runs(conn: sqlite3.Connection, user_id: int, when: When) -> None:
    """Seal every run of the account up to yesterday: the first read each day does it. A run
    that can't be read is logged and passed over."""
    for tracker_id in run_ids(conn, user_id):
        try:
            sealed_run(conn, user_id, tracker_id, when)
        except RunUnreadable:
            log.exception("run %s can't be read, so it isn't sealed", tracker_id)


def run_ids(conn: sqlite3.Connection, user_id: int) -> list[str]:
    return [
        r["tracker_id"]
        for r in conn.execute(
            "SELECT tracker_id FROM programme_runs WHERE user_id = ? ORDER BY tracker_id",
            (user_id,),
        )
    ]


@dataclass(frozen=True)
class RunWeeks:
    """What `plans` holds of a run from the week `first`: each week's items as JSON. Weeks from
    `stop` on, when there is one, are not the run's to write."""

    first: str
    stop: str | None
    items: Mapping[str, str]


def run_weeks(
    rp: Replay, today: date, *, ended_after: date | None = None, hidden: date | None = None
) -> RunWeeks:
    """Today's calendar week and every later week of the run, from the replay (§5), never an
    earlier one. After End programme, `ended_after` is the day before its day: the days after it
    count 0 in a goal (K163), and only the weeks up to it are written; the weeks after them stay
    as they are (K122). A re-open (K165) passes `hidden`, the first week the end hid: the weeks
    from it are written too, since no reader showed them."""
    first = week_start(today if hidden is None else min(today, hidden)).isoformat()
    stop = None if ended_after is None else week_after(ended_after)
    ids = {a.key: a.key for a in rp.activities}
    items = {
        week: json.dumps(week_items(rp, w, ids, last=ended_after))
        for w in rp.weeks
        if (week := w.monday.isoformat()) >= first and (stop is None or week < stop)
    }
    return RunWeeks(first, stop, items)


def store_weeks(conn: sqlite3.Connection, user_id: int, tracker_id: str, weeks: RunWeeks) -> None:
    """Write the run's weeks into `plans`. A week whose items read as stored keeps its rev. A
    later week the run no longer has (it now ends sooner) is deleted. Inside the caller's
    transaction."""
    stored: dict[str, tuple[str, int]] = {
        r["week"]: (r["items_json"], int(r["rev"]))
        for r in conn.execute(
            "SELECT week, items_json, rev FROM plans WHERE user_id = ? AND section = ?"
            " AND week >= ?",
            (user_id, tracker_id, weeks.first),
        )
        if weeks.stop is None or r["week"] < weeks.stop
    }
    for week, text in weeks.items.items():
        old = stored.get(week)
        if old is not None and (old[0] == text or json.loads(old[0]) == json.loads(text)):
            continue
        conn.execute(
            "INSERT INTO plans (user_id, section, week, items_json, rev) VALUES (?, ?, ?, ?, ?)"
            " ON CONFLICT (user_id, section, week)"
            " DO UPDATE SET items_json = excluded.items_json, rev = excluded.rev",
            (user_id, tracker_id, week, text, 1 if old is None else old[1] + 1),
        )
    for week in stored.keys() - weeks.items.keys():
        conn.execute(
            "DELETE FROM plans WHERE user_id = ? AND section = ? AND week = ?",
            (user_id, tracker_id, week),
        )


def write_weeks(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    rp: Replay,
    today: date,
    *,
    ended_after: date | None = None,
    hidden: date | None = None,
) -> None:
    """Store the weeks `run_weeks` finds in the replay. Inside the caller's transaction."""
    weeks = run_weeks(rp, today, ended_after=ended_after, hidden=hidden)
    store_weeks(conn, user_id, tracker_id, weeks)


def write_activity_details(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, activity: Activity, week: str
) -> None:
    """An activity's notes, link and recommended days (K415) as its item's details (§3.1) at
    `week`. A start writes them at the run's first week, a change at its first week (D9), so every
    later week reads them, and so does every week before.

    They replace any rows the item has (K458): an add that was undone leaves its own behind, and
    the activity added now is a new one. The new row's revision goes on from the old rows', and a
    week that lost its row is at 0, so a device that still holds an old row conflicts."""
    raw: dict[str, Any] = {}
    if activity.notes:
        raw["notes"] = activity.notes
    if activity.link:
        raw["fields"] = {"link": activity.link}
    if activity.recommended_days:
        raw["recommendedDays"] = list(activity.recommended_days)
    details = normalise_details(raw)
    item = (user_id, tracker_id, activity.key)
    old = conn.execute(
        "SELECT max(rev) AS rev FROM item_details"
        " WHERE user_id = ? AND section = ? AND item_id = ?",
        item,
    ).fetchone()["rev"]
    conn.execute("DELETE FROM item_details WHERE user_id = ? AND section = ? AND item_id = ?", item)
    if details:
        conn.execute(
            "INSERT INTO item_details (user_id, section, item_id, week, details_json, rev)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (*item, week, encode_details(details), (old or 0) + 1),
        )


def set_end_week(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, last_day: date | None
) -> None:
    """The tracker shows in no week after the run's last day (§4); with no last day (an
    open-ended pause), in every week. A change moves the tracker's rev on. After a re-open the
    week moves later (K165)."""
    week = None if last_day is None else week_after(last_day)
    conn.execute(
        "UPDATE trackers SET end_week = ?, rev = rev + 1"
        " WHERE user_id = ? AND id = ? AND end_week IS NOT ?",
        (week, user_id, tracker_id, week),
    )


# -- the run as JSON --


def _marks_of(log: Log, monday: date, key: str) -> Days:
    return list(log.get(monday.isoformat(), {}).get(key, [None] * 7))


def _hand_json(act: ActivityDay) -> dict[str, Any]:
    return {
        name: {"change": m.seq, "madeOn": m.made_on.isoformat(), "rule": m.rule}
        for name, m in act.hand.items()
    }


def _cell_json(
    days: list[ActivityDay],
    splits: dict[str, list[dict[str, Any]]],
    marks: Days | None,
    counted: list[ActivityDay],
    *,
    back_on: date | None = None,
) -> dict[str, Any]:
    """One activity's cell for a week, as `week_items` writes its item: Sunday's values when it
    runs on Sunday, else the last values it had, and the week's goal from the days in `counted`
    (`week_goal`, K163)."""
    running = [a for a in days if a.state == "running"]
    present = [a for a in days if a.state in ("running", "paused") and a.values is not None]
    sunday = days[-1]
    source = sunday if sunday.state == "running" else (running or present or [sunday])[-1]
    target = week_goal(counted)
    state = "running" if running else "paused" if present else sunday.state
    paused = [a for a in days if a.state == "paused"]
    hand: dict[str, Any] = {}
    for act in days:
        hand.update(_hand_json(act))
    cell: dict[str, Any] = {
        "state": state,
        "activityWeek": source.activity_week,
        "values": source.values,
        "target": target,
        "splits": splits,
        "hand": hand,
        "until": iso_day(back_on or paused[-1].until) if paused else None,
        "reason": paused[-1].reason if paused else None,
    }
    if marks is not None:
        cell["marks"] = marks
    return cell


def _back_on(week: WeekPlan, key: str) -> date | None:
    """The day an activity runs again after its last paused day in the week, or None. A sealed
    paused day keeps the "until" it was planned with; a resume later in the week ends that pause
    sooner, and the week's cell says so (W6)."""
    dated = [(d.date, d.activities[key].state) for d in week.days if key in d.activities]
    last = max((i for i, (_, state) in enumerate(dated) if state == "paused"), default=None)
    if last is None:
        return None
    return next((day for day, state in dated[last + 1 :] if state == "running"), None)


def _off_days(week: WeekPlan, key: str, last_day: date | None) -> list[str]:
    """The days of a week an activity isn't running, as its goal leaves them out (`week_goal`,
    K163): before it starts, paused, ended, or after the run's last day. The app draws no
    recommended colour on them (K415)."""
    return [
        WEEKDAYS[d.date.weekday()]
        for d in week.days
        if key not in d.activities
        or d.activities[key].state != "running"
        or (last_day is not None and d.date > last_day)
    ]


def _week_json(
    rp: Replay, week: WeekPlan, today: date, log: Log, last_day: date | None
) -> dict[str, Any]:
    sunday = week.monday + timedelta(days=6)
    cells: dict[str, Any] = {}
    for activity in rp.activities:
        days = [d.activities[activity.key] for d in week.days if activity.key in d.activities]
        if not days:
            continue
        fields = dict.fromkeys(name for a in days if a.values for name in a.values)
        splits = {
            name: [{"from": d.isoformat(), "value": v} for d, v in found]
            for name in fields
            if len(found := week.splits(activity.key, name)) > 1
        }
        marks = _marks_of(log, week.monday, activity.key)
        counted = week_days(week, activity.key, last_day)
        cells[activity.key] = _cell_json(
            days, splits, marks, counted, back_on=_back_on(week, activity.key)
        )
        if off := _off_days(week, activity.key, last_day):
            cells[activity.key]["off"] = off
    labels = [d.label for d in week.days if d.label is not None]
    return {
        "monday": week.monday.isoformat(),
        "programmeWeeks": list(week.programme_weeks),
        "label": labels[-1] if labels else None,
        "current": week.monday <= today <= sunday,
        "locked": sunday < today,
        "days": [
            {
                "date": d.date.isoformat(),
                "status": d.status,
                "programmeWeek": d.programme_week,
                "sealed": d.sealed,
            }
            for d in week.days
        ],
        "cells": cells,
    }


def _grid_weeks(rp: Replay, last_day: date | None) -> list[WeekPlan]:
    """The calendar weeks the grid shows: each up to the one holding the run's last day. After an
    open-ended pause the weeks when resumed have no dates and are not among them."""
    cut = None if last_day is None else week_after(last_day)
    return [w for w in rp.weeks if cut is None or w.monday.isoformat() < cut]


def grid_json(rp: Replay, today: date, log: Log, last_day: date | None) -> dict[str, Any]:
    """The overview grid (§9.2): a column per calendar week up to the run's last day, a cell per
    activity, and the weeks after an open-ended pause as they will run when resumed. A goal
    counts no day after `last_day` (K163). A week when resumed holds its Sunday's plan, which runs
    all seven days."""
    return {
        "activities": [
            {
                "key": a.key,
                "name": a.name,
                "addedOn": a.added_on.isoformat(),
                "addedBy": a.added_by,
                "endedOn": iso_day(a.ended_on),
            }
            for a in rp.activities
            if not a.deleted
        ],
        "weeks": [_week_json(rp, w, today, log, last_day) for w in _grid_weeks(rp, last_day)],
        "whenResumed": [
            {
                "programmeWeek": w.programme_week,
                "label": w.label,
                "cells": {
                    key: _cell_json([act], {}, None, [act] * 7) for key, act in w.activities.items()
                },
            }
            for w in rp.when_resumed
        ],
    }


def ends_short_json(rp: Replay) -> list[dict[str, Any]]:
    return [
        {"key": e.key, "name": e.name, "week": e.week, "of": e.of, "message": e.message}
        for e in rp.ends_short
    ]


def change_json(loaded: Loaded, c: Change, rp: Replay, today: date) -> dict[str, Any]:
    """A log entry. Undo shows on a change whose effect starts today or later (§9.2) while the
    run hasn't been ended; never on an undo, on End programme or on a re-open (K165)."""
    undone_by = rp.undone.get(c.seq, c.undone_by)
    undoable = (
        loaded.ending is None
        and c.body.get("type") not in ("undo", END_PROGRAMME, REOPEN_PROGRAMME)
        and undone_by is None
        and c.from_date >= today
    )
    return {
        "seq": c.seq,
        "madeAt": loaded.made[c.seq],
        "from": c.from_date.isoformat(),
        "change": dict(c.body),
        "reason": c.reason,
        "source": loaded.sources[c.seq],
        "undoneBy": undone_by,
        "undoable": undoable,
    }


def _clock_json(day: DayPlan | None) -> dict[str, Any]:
    if day is None:
        return {
            "programmeWeek": None,
            "status": None,
            "until": None,
            "reason": None,
            "activities": {},
        }
    return {
        "programmeWeek": day.programme_week,
        "status": day.status,
        "until": iso_day(day.until),
        "reason": day.reason,
        "activities": {
            key: {
                "state": act.state,
                "activityWeek": act.activity_week,
                "until": iso_day(act.until),
                "reason": act.reason,
            }
            for key, act in day.activities.items()
        },
    }


def run_json(
    conn: sqlite3.Connection, user_id: int, loaded: Loaded, rp: Replay, when: When
) -> dict[str, Any]:
    """The run (`GET /api/runs/{tracker}`): its programme, parameters in force, dates, status and
    clocks today, the log newest first, what ends short, the grid, and the work planned and done
    week by week (`work_json`, K179). `canReopen` says whether a re-open applies today
    (`reopenable`, K167), whatever the status: an end set for a later day leaves the run
    `running`, and it can be re-opened."""
    today = when.today
    programme = loaded.run.programme
    status = loaded.status(rp, today)
    day = _day_of(rp, today) if status in ("running", "paused") else None
    last = loaded.last_day(rp)
    pause = rp.open_pause
    ending = loaded.ending
    log = load_log(conn, user_id, loaded.tracker_id)
    return {
        "tracker": loaded.tracker_id,
        "programmeId": loaded.programme_id,
        "name": programme.name,
        "kind": programme.kind,
        "doc": loaded.doc,
        "params": {key: plain_number(value) for key, value in rp.params.items()},
        "start": loaded.run.start.isoformat(),
        "end": iso_day(last),
        "status": status,
        "today": today.isoformat(),
        "week": None if day is None else day.programme_week,
        "weeks": programme.weeks,
        "rev": rp.rev,
        "openPause": None
        if pause is None
        else {
            "since": pause.since.isoformat(),
            "programmeWeek": pause.programme_week,
            "reason": pause.reason,
        },
        "endsShort": ends_short_json(rp),
        "ended": None
        if ending is None
        else {
            "from": ending.from_date.isoformat(),
            "reason": ending.reason,
            "seq": ending.seq,
            "restarted": ending.restarted,
        },
        "canReopen": _can_reopen(loaded, rp, today),
        "clock": _clock_json(day),
        "log": [change_json(loaded, c, rp, today) for c in reversed(loaded.changes)],
        "grid": grid_json(rp, today, log, last),
        "work": work_json(
            rp,
            _grid_weeks(rp, last),
            today=today,
            log=log,
            last_day=last,
            counts=load_counts(conn, user_id, loaded.tracker_id),
        ),
    }


def _can_reopen(loaded: Loaded, rp: Replay, today: date) -> bool:
    try:
        reopenable(loaded, rp, today)
    except CantReopen:
        return False
    return True


def _paused_since(rp: Replay, today: date) -> date:
    """The first day of the programme pause that holds `today`: the days before it, back to the
    first one the programme ran (or the run's start), aren't paused."""
    since = today
    while (before := _day_of(rp, since - ONE_DAY)) is not None and before.status == "paused":
        since -= ONE_DAY
    return since


def _summary_json(loaded: Loaded, rp: Replay, today: date) -> dict[str, Any]:
    """A run as the state lists it (§9.1): "Week 4 of 8", and paused or running; paused, since
    when, until when and why ("Paused since Mon 7 Dec. A cold.", §8.8)."""
    status = loaded.status(rp, today)
    day = _day_of(rp, today) if status in ("running", "paused") else None
    paused = day if day is not None and status == "paused" else None
    return {
        "programmeId": loaded.programme_id,
        "name": loaded.run.programme.name,
        "status": status,
        "week": None if day is None else day.programme_week,
        "weeks": loaded.run.programme.weeks,
        "start": loaded.run.start.isoformat(),
        "end": iso_day(loaded.last_day(rp)),
        "pausedUntil": None if paused is None else iso_day(paused.until),
        "pausedSince": None if paused is None else _paused_since(rp, today).isoformat(),
        "pauseReason": None if paused is None else paused.reason,
        "rev": rp.rev,
    }


#: The form of a kept summary. Raise it when what a summary says changes, in `_summary_json` or in
#: the replay it reads (a run's status or last day): the ones kept before are then made again.
_SUMMARY_FORMAT = 1


def _kept_summary(row: sqlite3.Row, today: date) -> dict[str, Any] | None:
    """The summary kept with a run that has ended, or None to replay the run. An ended run reads
    the same every day until its log changes, which moves the row's `rev`. One made on a later day
    than `today` isn't read: the run may not have ended by then."""
    if row["status"] != "ended" or not row["summary_json"]:
        return None
    kept = json.loads(row["summary_json"])
    if not isinstance(kept, dict) or kept.get("format") != _SUMMARY_FORMAT:
        return None
    if kept["rev"] != row["rev"] or today.isoformat() < kept["on"]:
        return None
    summary: dict[str, Any] = kept["run"]
    return summary


def _keep_summary(
    conn: sqlite3.Connection, user_id: int, row: sqlite3.Row, summary: dict[str, Any], today: date
) -> None:
    """Keep an ended run's summary, under the `rev` its row had before the run was read: a change
    since makes it one that isn't read. It only saves later reads time, so a database that can't
    be written is left."""
    kept = {
        "format": _SUMMARY_FORMAT,
        "rev": row["rev"],
        "on": today.isoformat(),
        "run": summary,
    }
    with suppress(sqlite3.OperationalError):
        conn.execute(
            "UPDATE programme_runs SET summary_json = ? WHERE user_id = ? AND tracker_id = ?",
            (json.dumps(kept, ensure_ascii=False), user_id, row["tracker_id"]),
        )


def run_summaries(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any]:
    """Each run's summary by its tracker's id, every day up to yesterday sealed first. A run that
    has ended is replayed once, and its summary kept (`_kept_summary`). A run that can't be read is
    logged and left out, so the state still answers with every tracker."""
    out: dict[str, Any] = {}
    rows = conn.execute(
        "SELECT tracker_id, status, rev, summary_json FROM programme_runs WHERE user_id = ?"
        " ORDER BY tracker_id",
        (user_id,),
    ).fetchall()
    for row in rows:
        tracker_id = row["tracker_id"]
        summary = _kept_summary(row, when.today)
        if summary is None:
            try:
                found = sealed_run(conn, user_id, tracker_id, when)
            except RunUnreadable:
                log.exception("run %s can't be read, so its summary is left out", tracker_id)
                continue
            assert found is not None  # listed just now; runs are never deleted
            summary = _summary_json(*found, when.today)
            if summary["status"] == "ended":
                _keep_summary(conn, user_id, row, summary, when.today)
        out[tracker_id] = summary
    return out


def read_run(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, when: When
) -> dict[str, Any] | None:
    """The run, sealed up to yesterday first; None when the tracker has no run."""
    found = sealed_run(conn, user_id, tracker_id, when)
    return None if found is None else run_json(conn, user_id, *found, when)


def _work_mondays(tracker: Tracker, plans: Plans, log: Log, weeks: int, today: date) -> list[date]:
    """The Mondays of a plain tracker's Work chart (work-charts spec §7): the last `weeks` up to
    today's, none to come, from its start week (for the first three, which have none, its first
    plan or mark's, so none before either) and before its end week."""
    start = tracker["startWeek"] or first_week(plans, log)
    if start is None:
        return []
    last = week_start(today)
    if tracker["endWeek"] is not None:
        last = min(last, date.fromisoformat(tracker["endWeek"]) - timedelta(weeks=1))
    first = max(last - timedelta(weeks=weeks - 1), date.fromisoformat(start))
    return [first + timedelta(weeks=i) for i in range((last - first).days // 7 + 1)]


def tracker_work(
    conn: sqlite3.Connection, user_id: int, tracker_id: str, weeks: int, when: When
) -> dict[str, Any] | None:
    """A plain tracker's `work` over its last `weeks` weeks (work-charts spec §7, K289), as a
    run's: each week reads the plan it shows (`plan_source`, carried forward or the defaults) and
    its own day values. None when the user has no such tracker; ProgrammeTracker for a programme
    tracker, whose run carries its work."""
    tracker = load_tracker(conn, user_id, tracker_id)
    if tracker is None:
        return None
    if has_run(conn, user_id, tracker_id):
        raise ProgrammeTracker
    kind = tracker["kind"]
    plans = load_plans(conn, user_id, tracker_id)
    log = load_log(conn, user_id, tracker_id)
    plan_days = load_plan_days(conn, user_id, tracker_id, kind, plans)
    # A plan is read once, however many weeks it is carried to.
    lists = {week: items[:MAX_PLAN_ITEMS] for week, items in plans.items()}
    defaults = default_items(tracker_id)
    shown = [
        (
            monday,
            defaults
            if (source := plan_source(plans, monday.isoformat())) is None
            else lists[source],
            plan_days.get(monday.isoformat(), {}),
        )
        for monday in _work_mondays(tracker, plans, log, weeks, when.today)
    ]
    return work_for_weeks(
        plain_activities(kind, [items for _, items, _ in shown]),
        plain_weeks(shown),
        today=when.today,
        log=log,
        counts=load_counts(conn, user_id, tracker_id),
    )


#: The reason a restart gives the end it writes on the run it replaces.
RESTARTED = "Restarted from week 1."


def reopenable(loaded: Loaded, rp: Replay, today: date) -> Ending:
    """The end a re-open lifts: one End programme wrote, not a restart (K167), that stopped the
    run part way, from its start or later and no later than its last day. Raises CantReopen for
    any other run."""
    ending = loaded.ending
    if ending is None:
        raise CantReopen(finished=loaded.status(rp, today) == "ended")
    if ending.restarted:
        raise CantReopen(finished=True, restarted=True)
    if ending.from_date < loaded.run.start or (rp.end is not None and ending.from_date > rp.end):
        raise CantReopen(finished=True)
    return ending
