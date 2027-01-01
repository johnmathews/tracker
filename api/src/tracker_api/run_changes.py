"""What a person or an agent does to a run: starting one, changing it, ending it, restarting and
re-opening it, each with its preview (docs/specs/2026-11-17-programmes.md §4 to §8)."""

import json
import sqlite3
from collections.abc import Callable, Container, Mapping
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from .db import transaction
from .order_store import swap_restarted
from .programme import Programme, ProgrammeError, ProgrammeInvalid, parse_programme, resolve
from .programme_library import encode_programme, load_programme, load_shared, programme_problems
from .programme_replay import (
    END_PROGRAMME,
    MAX_START_WEEKS,
    REOPEN_PROGRAMME,
    Change,
    Preview,
    Replay,
    Run,
    confirm_token,
    latest_day,
    preview_change,
    replay,
    rev_of,
    start_run,
    too_late,
)
from .run_store import (
    RESTARTED,
    Ending,
    Loaded,
    change_json,
    ends_short_json,
    grid_json,
    load_run,
    parse_day,
    parse_reason,
    reopenable,
    run_json,
    seal,
    sealed_run,
    set_end_week,
    store_status,
    write_activity_details,
    write_weeks,
)
from .shapes import MAX_TRACKER_NAME, MAX_TRACKERS, Tracker, TrackerColour
from .store import (
    APP,
    ONE_DAY,
    CantReopen,
    RunEnded,
    StaleRun,
    TooManyTrackers,
    TrackerRun,
    When,
    check_growth,
    iso_day,
    plain_number,
    usage,
    week_after,
    week_start,
)
from .tracker_store import insert_tracker, load_tracker, load_trackers, next_position
from .types import TYPES
from .values import BLANK
from .week_store import load_log

# -- starting a run (§4) --


def _start_inputs(
    programme: Programme, *, start: object, params: object, name: object, today: date
) -> tuple[Run, str]:
    """The run a start makes and the tracker's name. Raises ProgrammeInvalid with every problem:
    the start (today or later, default today), the name (default the programme's) and each
    parameter."""
    errors: list[ProgrammeError] = []
    day = today if start is None else parse_day(start, "start", errors)
    if day is not None and day < today:
        errors.append(ProgrammeError("start", "a programme starts today or later."))
    if day is not None and day > (latest := latest_day(today, MAX_START_WEEKS)):
        errors.append(ProgrammeError("start", too_late("a programme starts", latest)))
        day = today
    title = programme.name if name is None else name.strip(BLANK) if isinstance(name, str) else ""
    if not 1 <= len(title) <= MAX_TRACKER_NAME:
        errors.append(ProgrammeError("name", f"give a name of 1 to {MAX_TRACKER_NAME} characters."))
    try:
        run = start_run(programme, params, day or today)  # type: ignore[arg-type]
    except ProgrammeInvalid as e:
        errors.extend(e.errors)
    if errors:
        raise ProgrammeInvalid(errors)
    return run, title


def preview_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    *,
    start: object = None,
    params: object = None,
    when: When,
) -> dict[str, Any] | None:
    """What starting the programme would write (`POST /api/programmes/{id}/preview`), writing
    nothing: the dates, the parameters, what ends short and the grid. None when the account has
    no such programme. Raises ProgrammeInvalid as a start does."""
    record = load_programme(conn, user_id, programme_id)
    if record is None:
        return None
    run, _ = _start_inputs(
        parse_programme(record["doc"]), start=start, params=params, name=None, today=when.today
    )
    return _plan_json(run, when.today)


def _plan_json(run: Run, today: date) -> dict[str, Any]:
    """A run as a start's preview shows it before anything is written: `{start, end, weeks,
    params, endsShort, grid}`. The library's preview, the shared one and the builder's draft."""
    rp = replay(run, [], until=today)
    return {
        "start": run.start.isoformat(),
        "end": iso_day(rp.end),
        "weeks": run.programme.weeks,
        "params": {key: plain_number(value) for key, value in rp.params.items()},
        "endsShort": ends_short_json(rp),
        "grid": grid_json(rp, today, {}, rp.end),
    }


def preview_shared(
    conn: sqlite3.Connection, shared_id: str, *, when: When
) -> dict[str, Any] | None:
    """A shared programme and its plan, for anyone to look at before copying it (`GET
    /api/shared-programmes/{id}/preview`, K173): `{programme, plan}`, the plan as a start's
    preview at the programme's own values from today. Writes nothing. None for an unknown id."""
    found = load_shared(conn, shared_id)
    if found is None:
        return None
    run, _ = _start_inputs(
        parse_programme(found["doc"]), start=None, params=None, name=None, today=when.today
    )
    return {"programme": found, "plan": _plan_json(run, when.today)}


def draft_programme(
    doc: object, *, when: When
) -> tuple[list[ProgrammeError], dict[str, Any] | None]:
    """An unsaved document's problems and weeks, for the builder (`POST /api/programmes/draft`,
    spec 2026-11-20 S1, S2). Stores nothing.

    The problems are `programme_problems`', as validate gives them. The plan is a start's preview
    at the document's own values from today, as the shared library shows it (K173). A document
    whose only problems are week limits still has its plan: each cell over a limit gains
    `limits`, its field's name to the problem's path. A limit names programme weeks, which a
    rest moves away from the activity weeks (K192). Any other problem gives no plan."""
    errors = programme_problems(doc)
    if any(e.limit is None for e in errors):
        return errors, None
    programme = parse_programme(doc, check_ranges=False)
    run = Run(resolved=resolve(programme, check_ranges=False), start=when.today)
    plan = _plan_json(run, when.today)
    for error in errors:
        limit = error.limit
        assert limit is not None and limit.activity is not None
        for week in plan["grid"]["weeks"]:
            cell = week["cells"].get(limit.activity)
            if cell is not None and set(week["programmeWeeks"]) & set(limit.weeks):
                cell.setdefault("limits", {})[limit.field] = error.path
    return errors, plan


def start_programme(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str,
    *,
    start: object = None,
    params: object = None,
    name: object = None,
    when: When,
    quota: int,
    make_id: Callable[[Container[str]], str],
) -> TrackerRun | None:
    """Start a library programme (§4): a new tracker of its kind, last in the week, from the
    start date's Monday, with the document's daily target, ending after the run's last Sunday.
    The run keeps its own copy of the document. Every week of the run is written, each
    activity's notes and link become its item's details, and the start week's days before
    today are sealed. None when the account has no such programme.

    Raises ProgrammeInvalid with every problem, TooManyTrackers past MAX_TRACKERS, or
    QuotaExceeded; any of them writes nothing."""
    record = load_programme(conn, user_id, programme_id)
    if record is None:
        return None
    programme = parse_programme(record["doc"])
    run, title = _start_inputs(programme, start=start, params=params, name=name, today=when.today)
    with transaction(conn):
        before = usage(conn, user_id)
        tracker, loaded = _new_run(
            conn,
            user_id,
            programme_id,
            record["doc"],
            params,
            run,
            title,
            when=when,
            make_id=make_id,
        )
        check_growth(before, usage(conn, user_id), quota)
    return TrackerRun(tracker, run_json(conn, user_id, loaded, loaded.replay(when.today), when))


def _new_run(
    conn: sqlite3.Connection,
    user_id: int,
    programme_id: str | None,
    doc: object,
    params: object,
    run: Run,
    title: str,
    *,
    when: When,
    make_id: Callable[[Container[str]], str],
    colour: TrackerColour | None = None,
) -> tuple[Tracker, Loaded]:
    """A start's writes (§4), for Start programme and a restart (K164): the tracker, last in the
    week, from the start date's Monday, with the document's daily target, ending after the run's
    last Sunday; the run with its own copy of `doc` and `params`; each activity's notes and link
    as its item's details; every week of the run; and the start week's days before today, sealed.
    A restart gives the old tracker's `colour` (K434). Inside the caller's transaction. Raises
    TooManyTrackers past MAX_TRACKERS."""
    trackers = load_trackers(conn, user_id)
    if len(trackers) >= MAX_TRACKERS:
        raise TooManyTrackers
    programme = run.programme
    rp = replay(run, [], until=when.today)
    tracker_id = make_id({t["id"] for t in trackers})
    daily = programme.daily_target
    start_week = week_start(run.start).isoformat()
    tracker: Tracker = {
        "id": tracker_id,
        "name": title,
        "kind": programme.kind,
        "position": next_position(conn, user_id),
        "dailyTarget": TYPES[programme.kind].daily_target if daily is None else daily,
        "startWeek": start_week,
        "endWeek": None if rp.end is None else week_after(rp.end),
        "rev": 1,
    }
    if colour is not None:
        tracker["colour"] = colour
    insert_tracker(conn, user_id, tracker)
    conn.execute(
        "INSERT INTO programme_runs"
        " (user_id, tracker_id, programme_id, doc_json, params_json, start_date, status, rev)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
        (
            user_id,
            tracker_id,
            programme_id,
            encode_programme(doc),
            json.dumps(params or {}),
            run.start.isoformat(),
            "upcoming" if when.today < run.start else "running",
        ),
    )
    for activity in programme.activities:
        write_activity_details(conn, user_id, tracker_id, activity, start_week)
    write_weeks(conn, user_id, tracker_id, rp, when.today)
    loaded = load_run(conn, user_id, tracker_id, when)
    assert loaded is not None  # written just now
    return tracker, seal(conn, user_id, loaded, when)


# -- changes (§7) --


def _in_change(error: ProgrammeError) -> ProgrammeError:
    """An engine problem at its path in the request: the change's own keys under `change`, the
    from day at `from`."""
    path = error.path
    if path == "from":
        return error
    if not path:
        return ProgrammeError("change", error.message)
    return ProgrammeError("change" + (path if path.startswith("[") else "." + path), error.message)


def _preview(loaded: Loaded, body: object, on: date, reason: str | None, when: When) -> Preview:
    try:
        return preview_change(
            loaded.run,
            loaded.changes,
            body,
            from_date=on,
            today=when.today,
            made_at=when.local(when.now),
            reason=reason,
            sealed=loaded.sealed,
        )
    except ProgrammeInvalid as e:
        raise ProgrammeInvalid([_in_change(error) for error in e.errors]) from None


def _preview_json(
    conn: sqlite3.Connection, user_id: int, loaded: Loaded, p: Preview, when: When
) -> dict[str, Any]:
    """A change's preview (§7.3): each cell it changes, before and after; the hand-edits that
    block it; what ends short; the token to confirm it with (`rev`, `confirm_token`: the log's rev
    and this change); and the grid as it would be."""
    log = load_log(conn, user_id, loaded.tracker_id)
    return {
        "preview": True,
        "rev": p.token,
        "change": {
            "seq": p.change.seq,
            "from": p.change.from_date.isoformat(),
            "change": dict(p.change.body),
            "reason": p.change.reason,
        },
        "cells": [
            {
                "monday": c.monday.isoformat(),
                "key": c.key,
                "field": c.field,
                "before": c.before,
                "after": c.after,
                "starts": c.starts.isoformat(),
                "programmeWeek": c.programme_week,
            }
            for c in p.cells
        ],
        "blocking": [
            {
                "change": b.seq,
                "key": b.key,
                "field": b.field,
                "programmeWeek": b.programme_week,
                "value": plain_number(b.value),
                "madeOn": b.made_on.isoformat(),
                "message": b.message,
            }
            for b in p.blocking
        ],
        "endsShort": [
            {"key": e.key, "name": e.name, "week": e.week, "of": e.of, "message": e.message}
            for e in p.ends_short
        ],
        "undoes": p.undoes,
        "deletes": p.deletes,
        "grid": grid_json(p.after, when.today, log, loaded.last_day(p.after)),
    }


def change_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    body: object,
    from_day: object,
    *,
    reason: object = None,
    confirm: bool = False,
    rev: object = None,
    when: When,
    quota: int,
    source: str = APP,
) -> dict[str, Any] | None:
    """Preview a change to a run, or with `confirm` apply it (§7, §7.3). `body` is the change
    (`programme_replay`'s format), `from_day` its first day (today or later), `source` who made
    it: `app`, or an agent's connection.

    A preview writes nothing beyond sealing. An apply needs the preview's `rev`, a token for the
    log as it was and for this change, its from day and its reason (`confirm_token`): it appends the
    change to the log, marks an undone change, writes an added activity's details, rewrites
    today's week and every later one, and moves the tracker's end. An activity ended before it had
    a day leaves the plan, and its details stay stored, unseen, so an undo brings them back (K458).
    None when the tracker has no run.

    Raises ProgrammeInvalid with every problem (the change's own at `change.…`), RunEnded after
    End programme, StaleRun for a `rev` that isn't this change's token on the log as it is (the
    run's own rev never is), or QuotaExceeded."""
    errors: list[ProgrammeError] = []
    on = parse_day(from_day, "from", errors)
    why = parse_reason(reason, errors)
    if confirm and not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    if found[0].ending is not None:
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    if not confirm:
        return _preview_json(conn, user_id, found[0], _preview(found[0], body, on, why, when), when)
    with transaction(conn):
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        if loaded.ending is not None:  # pragma: no cover (ended since the check above)
            raise RunEnded
        loaded = seal(conn, user_id, loaded, when)
        p = _preview(loaded, body, on, why, when)
        if rev != p.token:
            raise StaleRun(_preview_json(conn, user_id, loaded, p, when))
        before = usage(conn, user_id)
        new = p.change
        key = (user_id, tracker_id)
        conn.execute(
            "INSERT INTO run_changes"
            " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                *key,
                new.seq,
                when.now,
                new.from_date.isoformat(),
                json.dumps(new.body, ensure_ascii=False),
                new.reason or "",
                source,
            ),
        )
        if p.undoes is not None:
            conn.execute(
                "UPDATE run_changes SET undone_by = ? WHERE user_id = ? AND tracker_id = ?"
                " AND seq = ?",
                (new.seq, *key, p.undoes),
            )
        for added in p.after.activities:
            if added.added_by == new.seq:
                week = week_start(new.from_date).isoformat()
                write_activity_details(conn, user_id, tracker_id, added.activity, week)
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None
        rp = loaded.replay(until=when.today)
        write_weeks(conn, user_id, tracker_id, rp, when.today)
        set_end_week(conn, user_id, tracker_id, loaded.last_day(rp))
        store_status(conn, user_id, loaded, rp, when.today)
        conn.execute(
            "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?", key
        )
        check_growth(before, usage(conn, user_id), quota)
    entry = next(c for c in loaded.changes if c.seq == new.seq)
    return {
        "preview": False,
        "change": change_json(loaded, entry, rp, when.today),
        "run": run_json(conn, user_id, loaded, rp, when),
    }


def _row_token(
    loaded: Loaded, body: Mapping[str, Any], on: date, why: str | None, when: When
) -> str:
    """The token a preview of a log row that isn't a change gives, and its confirm sends back
    (§7.3, P2): `confirm_token` over the log's rev and the row's body, from day and reason, as a
    change's own is. End programme's preview uses it. A row written to the log since, or another
    day or reason, gives another token."""
    row = Change(
        seq=max((c.seq for c in loaded.changes), default=0) + 1,
        from_date=on,
        made_at=when.local(when.now),
        body=body,
        reason=why,
    )
    return confirm_token(rev_of(loaded.changes), row)


def _end_args(
    from_day: object, reason: object, today: date, errors: list[ProgrammeError]
) -> tuple[date | None, str | None]:
    """End programme's from day (today, the default, or later) and its reason."""
    on = today if from_day is None else parse_day(from_day, "from", errors)
    if on is not None and on < today:
        errors.append(ProgrammeError("from", "the programme ends today or later."))
    if on is not None and on > latest_day(today):
        errors.append(ProgrammeError("from", too_late("the programme ends", latest_day(today))))
    return on, parse_reason(reason, errors)


def _end_preview_json(
    loaded: Loaded, rp: Replay, on: date, why: str | None, when: When
) -> dict[str, Any]:
    """End programme's preview (P2): its token (`_row_token`), its from day and reason, and the
    Monday of the last week the tracker would show, None when it would show in no week."""
    last = on - ONE_DAY
    if (run_last := loaded.last_day(rp)) is not None:
        last = min(last, run_last)
    week = week_start(last)
    return {
        "preview": True,
        "rev": _row_token(loaded, {"type": END_PROGRAMME}, on, why, when),
        "end": {
            "from": on.isoformat(),
            "reason": why,
            "lastWeek": None if week < week_start(loaded.run.start) else week.isoformat(),
        },
    }


def preview_end(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
) -> dict[str, Any] | None:
    """End programme previewed, for an agent (P2): what `end_run` with `previewed` would do, and
    the token that confirms it. Writes nothing beyond sealing. None when the tracker has no run.

    Raises ProgrammeInvalid, or RunEnded for a run ended before or run to its last day."""
    errors: list[ProgrammeError] = []
    on, why = _end_args(from_day, reason, when.today, errors)
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    if loaded.ending is not None or loaded.status(rp, when.today) == "ended":
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    return _end_preview_json(loaded, rp, on, why, when)


def end_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
    source: str = APP,
    previewed: bool = False,
    rev: object = None,
    sooner: bool = False,
) -> TrackerRun | None:
    """End programme (§4): end the run from a day, today (the default) or later. The tracker
    shows in no week after the one before that day, so the week holding it still shows unless the
    day is a Monday (Delete tracker takes that week too, K510); its weeks, marks, notes and log
    stay, and the weeks up to the end count no day from it in a goal (K163). The end goes into
    the log; no change follows it, and days from it on are never sealed. None when the tracker has
    no run.

    `previewed` is an agent's confirm of `preview_end` (P2). It ends the run only when `rev` is
    the preview's token on the log as it is now, checked inside the write's transaction, and
    otherwise raises StaleRun with a fresh preview. It also refuses a run that ran to its last day.

    `sooner` is Delete tracker's (K510): a run already set to end on a later day ends from this one
    instead, with a second end in its log, so no run goes on with its tracker gone.

    Raises ProgrammeInvalid, or RunEnded for a run ended before."""
    errors: list[ProgrammeError] = []
    on, why = _end_args(from_day, reason, when.today, errors)
    if previewed and not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None

    def over(ending: Ending | None) -> bool:
        return ending is not None and not (sooner and on is not None and on < ending.from_date)

    if over(found[0].ending):
        raise RunEnded
    if previewed and found[0].status(found[1], when.today) == "ended":
        raise RunEnded
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    with transaction(conn):
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        if over(loaded.ending):  # pragma: no cover (ended since the check above)
            raise RunEnded
        if previewed and rev != _row_token(loaded, {"type": END_PROGRAMME}, on, why, when):
            rp = loaded.replay(until=when.today)
            raise StaleRun(_end_preview_json(loaded, rp, on, why, when))
        loaded, rp = _write_end(conn, user_id, loaded, on, why, when=when, source=source)
    tracker = load_tracker(conn, user_id, tracker_id)
    assert tracker is not None
    return TrackerRun(tracker, run_json(conn, user_id, loaded, rp, when))


def _write_end(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: Loaded,
    on: date,
    why: str | None,
    *,
    when: When,
    source: str,
    restarted: bool = False,
) -> tuple[Loaded, Replay]:
    """End programme's writes, for `end_run` and a restart (K164): the `end-programme` row, the
    tracker's end week moved earlier (never later, K122), the weeks up to the end rewritten and the
    status stored. A restart's row carries `restarted`, so the run can't be re-opened beside the
    new one (K167). Inside the caller's transaction. Returns the run as it now is."""
    tracker_id = loaded.tracker_id
    week = week_after(on - ONE_DAY)
    conn.execute(
        "INSERT INTO run_changes"
        " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            user_id,
            tracker_id,
            max((c.seq for c in loaded.changes), default=0) + 1,
            when.now,
            on.isoformat(),
            json.dumps(
                {"type": END_PROGRAMME, "restarted": True} if restarted else {"type": END_PROGRAMME}
            ),
            why or "",
            source,
        ),
    )
    # An end never brings a week back (K122).
    conn.execute(
        "UPDATE trackers SET end_week = ?, rev = rev + 1"
        " WHERE user_id = ? AND id = ? AND (end_week IS NULL OR end_week > ?)",
        (week, user_id, tracker_id, week),
    )
    ended = load_run(conn, user_id, tracker_id, when)
    assert ended is not None
    rp = ended.replay(until=when.today)
    # The week holding the end counts only its days before it (K163).
    write_weeks(conn, user_id, tracker_id, rp, when.today, ended_after=ended.ended_after)
    store_status(conn, user_id, ended, rp, when.today)
    conn.execute(
        "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
        (user_id, tracker_id),
    )
    return ended, rp


# -- restarting a run (K164) --


def _write_restart_marker(
    conn: sqlite3.Connection, user_id: int, loaded: Loaded, *, when: When, source: str
) -> None:
    """A restart's mark on a run End programme had already ended (K167): an `end-programme` row
    with `restarted`, from the same day as that end and with the reason RESTARTED, so the run
    reads as ended by the restart and can't be re-opened beside the new one. The end's day is
    unchanged, so the run's weeks, marks, notes and sealed days stay as they are: only its log and
    its rev move. Inside the caller's transaction."""
    assert loaded.ending is not None
    conn.execute(
        "INSERT INTO run_changes"
        " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            user_id,
            loaded.tracker_id,
            max(c.seq for c in loaded.changes) + 1,
            when.now,
            loaded.ending.from_date.isoformat(),
            json.dumps({"type": END_PROGRAMME, "restarted": True}),
            RESTARTED,
            source,
        ),
    )
    conn.execute(
        "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
        (user_id, loaded.tracker_id),
    )


@dataclass(frozen=True)
class RunRestarted:
    """A restart's new tracker and run, and the old tracker as it now is."""

    new: TrackerRun
    old: Tracker


def _restart_args(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: Loaded,
    *,
    start: object,
    name: object,
    today: date,
    errors: list[ProgrammeError],
) -> tuple[Run, str] | None:
    """The new run a restart makes and its tracker's name: from the run's own copy of the
    document and the parameters it started with, never the library's (F5). The name defaults to
    the old tracker's. Each problem goes into `errors`."""
    old = load_tracker(conn, user_id, loaded.tracker_id)
    assert old is not None  # a run's tracker is never deleted
    try:
        return _start_inputs(
            parse_programme(loaded.doc),
            start=start,
            params=loaded.params,
            name=old["name"] if name is None else name,
            today=today,
        )
    except ProgrammeInvalid as e:
        errors.extend(e.errors)
        return None


def _old_ends_from(loaded: Loaded, rp: Replay, start: date) -> date | None:
    """The day a restart ends the old run from: the new run's start, when the old one is still
    going then (not ended, or ending later); None when it has ended by then."""
    last = loaded.last_day(rp)
    return None if last is not None and last < start else start


def _restart_token(
    conn: sqlite3.Connection, user_id: int, loaded: Loaded, run: Run, title: str, when: When
) -> str:
    """The token a restart's preview gives (P2, `_row_token`): over the old run's log, the start,
    the name and the account's trackers, so a confirm sent twice previews again."""
    trackers = sorted(t["id"] for t in load_trackers(conn, user_id))
    body = {"type": "restart-programme", "name": title, "trackers": trackers}
    return _row_token(loaded, body, run.start, None, when)


def _restart_preview_json(
    conn: sqlite3.Connection,
    user_id: int,
    loaded: Loaded,
    rp: Replay,
    run: Run,
    title: str,
    when: When,
) -> dict[str, Any]:
    """A restart's preview: its token, the new tracker's name, its first day, week 1's days, the
    programme's weeks, the new run's last day, and the day the old run ends from (None when it has
    ended by then)."""
    new = replay(run, [], until=when.today)
    return {
        "preview": True,
        "rev": _restart_token(conn, user_id, loaded, run, title, when),
        "restart": {
            "name": title,
            "start": run.start.isoformat(),
            "firstWeek": {
                "from": run.start.isoformat(),
                "to": (week_start(run.start) + timedelta(days=6)).isoformat(),
            },
            "weeks": run.programme.weeks,
            "end": iso_day(new.end),
            "oldEndsFrom": iso_day(_old_ends_from(loaded, rp, run.start)),
        },
    }


def preview_restart(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    *,
    start: object = None,
    name: object = None,
    when: When,
) -> dict[str, Any] | None:
    """A restart previewed, for an agent (P2): what `restart_run` would do, and the token that
    confirms it. Writes nothing beyond sealing. None when the tracker has no run. Raises
    ProgrammeInvalid with every problem."""
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    errors: list[ProgrammeError] = []
    args = _restart_args(
        conn, user_id, loaded, start=start, name=name, today=when.today, errors=errors
    )
    if args is None:
        raise ProgrammeInvalid(errors)
    return _restart_preview_json(conn, user_id, loaded, rp, *args, when)


def restart_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    *,
    start: object = None,
    name: object = None,
    rev: object,
    when: When,
    quota: int,
    make_id: Callable[[Container[str]], str],
    source: str = APP,
) -> RunRestarted | None:
    """Restart a run from week 1 (K164), as a confirm of `preview_restart`: a new tracker and run
    from `start` (today or later, default today) through Start programme's writes, from the old
    run's own copy of the document and its parameters. An old run still going on that day is
    ended from it in the same transaction, as End programme ends it, with the reason RESTARTED and
    the `restarted` marker (K167). An old run End programme had already ended gains only the
    marker, from its end's own day (`_write_restart_marker`). None when the tracker has no run.

    `rev` must be the preview's token on the run and the trackers as they are now, checked inside
    the write's transaction; otherwise it raises StaleRun with a fresh preview. Raises
    ProgrammeInvalid with every problem, TooManyTrackers past MAX_TRACKERS, or QuotaExceeded; any
    of them writes nothing."""
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    errors: list[ProgrammeError] = []
    args = _restart_args(
        conn, user_id, found[0], start=start, name=name, today=when.today, errors=errors
    )
    if not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    if args is None or errors:
        raise ProgrammeInvalid(errors)
    run, title = args
    with transaction(conn):
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        was = load_tracker(conn, user_id, tracker_id)
        assert was is not None  # it has a run
        loaded = seal(conn, user_id, loaded, when)
        rp = loaded.replay(until=when.today)
        if rev != _restart_token(conn, user_id, loaded, run, title, when):
            raise StaleRun(_restart_preview_json(conn, user_id, loaded, rp, run, title, when))
        before = usage(conn, user_id)
        on = _old_ends_from(loaded, rp, run.start)
        if on is not None:
            _write_end(
                conn, user_id, loaded, on, RESTARTED, when=when, source=source, restarted=True
            )
        elif loaded.ending is not None and not loaded.ending.restarted:
            _write_restart_marker(conn, user_id, loaded, when=when, source=source)
        tracker, new = _new_run(
            conn,
            user_id,
            loaded.programme_id,
            loaded.doc,
            loaded.params,
            run,
            title,
            when=when,
            make_id=make_id,
            colour=was.get("colour"),
        )
        swap_restarted(conn, user_id, tracker_id, tracker["id"], run.start, when)
        check_growth(before, usage(conn, user_id), quota)
    old = load_tracker(conn, user_id, tracker_id)
    assert old is not None
    return RunRestarted(
        TrackerRun(tracker, run_json(conn, user_id, new, new.replay(when.today), when)), old
    )


# -- re-opening a run (K165) --


def _reopen_args(
    from_day: object, reason: object, today: date, errors: list[ProgrammeError]
) -> tuple[date | None, str | None]:
    """A re-open's day (today, the default, or later) and its reason."""
    on = today if from_day is None else parse_day(from_day, "from", errors)
    if on is not None and on < today:
        errors.append(ProgrammeError("from", "the programme re-opens today or later."))
    if on is not None and on > latest_day(today):
        errors.append(ProgrammeError("from", too_late("the programme re-opens", latest_day(today))))
    return on, parse_reason(reason, errors)


def _reopen_preview_json(
    loaded: Loaded, ending: Ending, on: date, why: str | None, when: When
) -> dict[str, Any]:
    """A re-open's preview (P2): its token (`_row_token`), its day and reason, the programme
    week it resumes at, the paused days from the end to the day before it (None when it re-opens
    on the end's own day), and the run's new last day and the Monday of its week."""
    body = {"type": REOPEN_PROGRAMME}
    row = Change(
        seq=max(c.seq for c in loaded.changes) + 1,
        from_date=on,
        made_at=when.local(when.now),
        body=body,
        reason=why,
    )
    after = replay(loaded.run, [*loaded.changes, row], sealed=loaded.sealed, until=when.today)
    last = after.end
    gap = ending.from_date < on
    return {
        "preview": True,
        "rev": _row_token(loaded, body, on, why, when),
        "reopen": {
            "from": on.isoformat(),
            "reason": why,
            "week": after.day(on).programme_week,
            "paused": {"from": ending.from_date.isoformat(), "to": (on - ONE_DAY).isoformat()}
            if gap
            else None,
            "end": iso_day(last),
            "lastWeek": None if last is None else week_start(last).isoformat(),
        },
    }


def _reopen_checked(
    loaded: Loaded, rp: Replay, on: date | None, errors: list[ProgrammeError], today: date
) -> tuple[Ending, date]:
    """The end a re-open lifts and its day, once the run is one to re-open and the day is no
    earlier than the end's own. Raises CantReopen, or ProgrammeInvalid with every problem."""
    ending = reopenable(loaded, rp, today)
    if on is not None and today <= on < ending.from_date:
        errors.append(
            ProgrammeError(
                "from",
                f"the programme ends from {ending.from_date.isoformat()}, so it re-opens from that "
                "day or later.",
            )
        )
    if errors:
        raise ProgrammeInvalid(errors)
    assert on is not None
    return ending, on


def preview_reopen(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    when: When,
) -> dict[str, Any] | None:
    """A re-open previewed, for an agent (P2): what `reopen_run` would do, and the token that
    confirms it. Writes nothing beyond sealing. None when the tracker has no run.

    Raises CantReopen, or ProgrammeInvalid with every problem."""
    errors: list[ProgrammeError] = []
    on, why = _reopen_args(from_day, reason, when.today, errors)
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    loaded, rp = found
    ending, on = _reopen_checked(loaded, rp, on, errors, when.today)
    return _reopen_preview_json(loaded, ending, on, why, when)


def reopen_run(
    conn: sqlite3.Connection,
    user_id: int,
    tracker_id: str,
    from_day: object = None,
    *,
    reason: object = None,
    rev: object,
    when: When,
    quota: int,
    source: str = APP,
) -> TrackerRun | None:
    """Re-open a run End programme stopped part way (K165), as a confirm of `preview_reopen`:
    from a day, today (the default) or later, and no earlier than the end's own. It appends a
    `reopen-programme` row; the replay then reads the days from the end to the day before as a
    pause of the whole programme, resumed at the paused week. It seals those days up to yesterday,
    writes the weeks the end hid and today's week and every later one, moves the tracker's end
    week to the run's new last day (later: K122's one exception), and stores the status. None when
    the tracker has no run.

    `rev` must be the preview's token on the log as it is now, checked inside the write's
    transaction; otherwise it raises StaleRun with a fresh preview. Raises CantReopen,
    ProgrammeInvalid with every problem, or QuotaExceeded; any of them writes nothing."""
    errors: list[ProgrammeError] = []
    on, why = _reopen_args(from_day, reason, when.today, errors)
    if not isinstance(rev, str):
        errors.append(ProgrammeError("rev", "give the rev of the preview."))
    found = sealed_run(conn, user_id, tracker_id, when)
    if found is None:
        return None
    _, on = _reopen_checked(*found, on, errors, when.today)
    with transaction(conn):
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None  # runs are never deleted
        loaded = seal(conn, user_id, loaded, when)
        if loaded.ending is None:  # pragma: no cover (re-opened since the check above)
            raise CantReopen(finished=False)
        if rev != _row_token(loaded, {"type": REOPEN_PROGRAMME}, on, why, when):
            raise StaleRun(_reopen_preview_json(loaded, loaded.ending, on, why, when))
        before = usage(conn, user_id)
        ended = load_tracker(conn, user_id, tracker_id)
        assert ended is not None and ended["endWeek"] is not None  # an end always sets it
        conn.execute(
            "INSERT INTO run_changes"
            " (user_id, tracker_id, seq, made_at, from_date, change_json, reason, source)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_id,
                tracker_id,
                max(c.seq for c in loaded.changes) + 1,
                when.now,
                on.isoformat(),
                json.dumps({"type": REOPEN_PROGRAMME}),
                why or "",
                source,
            ),
        )
        loaded = load_run(conn, user_id, tracker_id, when)
        assert loaded is not None
        # The days from the end to yesterday, never sealed while it was ended, read as paused.
        loaded = seal(conn, user_id, loaded, when)
        rp = loaded.replay(until=when.today)
        hidden = date.fromisoformat(ended["endWeek"])
        write_weeks(conn, user_id, tracker_id, rp, when.today, hidden=hidden)
        set_end_week(conn, user_id, tracker_id, loaded.last_day(rp))
        store_status(conn, user_id, loaded, rp, when.today)
        conn.execute(
            "UPDATE programme_runs SET rev = rev + 1 WHERE user_id = ? AND tracker_id = ?",
            (user_id, tracker_id),
        )
        check_growth(before, usage(conn, user_id), quota)
    tracker = load_tracker(conn, user_id, tracker_id)
    assert tracker is not None
    return TrackerRun(tracker, run_json(conn, user_id, loaded, rp, when))
