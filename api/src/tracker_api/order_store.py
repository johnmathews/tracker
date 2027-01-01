"""The order of the programmes as an account has it: kept, worked out for today, and changed
(docs/specs/2027-01-01-programme-order.md; the rules are `programme_order`'s).

`programme_orders` holds one row an account: the order as `base_date` begins, and the changes
(`Edit`) from that day on. A mark on a programme locks after yesterday, so a day up to the day
before yesterday is final: the first read each day runs the base on over those days and writes what
each had planned into `programme_order_days`. The days since are worked out from the marks on every
read, so a session marked late moves the order as it should.

`spans` says which activities the order planned, from which day. An activity outside it keeps its
own recommended days."""

import hashlib
import json
import logging
import sqlite3
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from functools import cached_property
from typing import Any, TypedDict

from .db import need_transaction, transaction
from .programme_order import (
    PLACES,
    Edit,
    Facts,
    Planned,
    Sessions,
    State,
    Step,
    begin,
    edit_from_json,
    edit_to_json,
    first_state,
    members,
    offer,
    project,
    session_days,
    sessions_of,
    state_from_json,
    state_to_json,
    step,
)
from .programme_replay import Replay
from .run_store import Loaded, sealed_run
from .shapes import WEEKDAYS, Invalid, Log, RestLog, is_date
from .store import ONE_DAY, RunUnreadable, When, check_growth, usage, week_start
from .week_store import details_in, load_details, load_log, load_rest, recommended_days_of

log = logging.getLogger(__name__)

#: The days to come that are worked out at most, and at least: a programme paused with no end has
#: no last day.
MOST_DAYS = 53 * 7
FEWEST_DAYS = 14
#: The oldest order a file may bring, so an import can't ask for centuries of days.
MAX_FILE_AGE = timedelta(days=5 * 366)
#: The most a file's order may hold, well over what the app makes: a read's work grows with them.
MAX_FILE_EDITS = 100
MAX_FILE_ITEMS = 200


class OrderRow(TypedDict):
    """A place, today's first."""

    tracker: str | None
    #: Its session's activities; [] for a rest day.
    items: list[str]
    #: False for a place whose programme has nothing to do, so it is a rest day.
    runs: bool
    #: The next day it comes, or the day its session was done out of turn.
    date: str | None
    done: str | None


class OrderMoved(Exception):
    """The order isn't the one the change was made on; `order` is how it is now."""

    def __init__(self, order: dict[str, Any] | None) -> None:
        super().__init__("the order changed")
        self.order = order


class _Programme:
    """A programme as the order reads it. One that can't be read runs nothing."""

    def __init__(self, conn: sqlite3.Connection, user_id: int, tracker: str, when: When) -> None:
        self.tracker, self.today = tracker, when.today
        self._conn, self._user = conn, user_id
        self.readable = True
        self._run: tuple[Loaded, Replay] | None = None
        try:
            self._run = sealed_run(conn, user_id, tracker, when)
        except RunUnreadable:
            log.exception("run %s can't be read, so the order passes over it", tracker)
            self.readable = False

    @property
    def live(self) -> bool:
        """Running, paused or yet to start."""
        return self._run is not None and self._run[0].status(self._run[1], self.today) != "ended"

    @property
    def last_day(self) -> date | None:
        return None if self._run is None else self._run[0].last_day(self._run[1])

    @cached_property
    def _log(self) -> Log:
        return load_log(self._conn, self._user, self.tracker)

    @cached_property
    def _rest(self) -> RestLog:
        return load_rest(self._conn, self._user, self.tracker)

    def targets(self, day: date) -> dict[str, int]:
        """The goal of each activity that runs on `day`, those above 0."""
        if self._run is None:
            return {}
        last = self.last_day
        if last is not None and day > last:
            return {}
        try:
            plan = self._run[1].day(day)
        except KeyError:
            return {}
        return {
            key: target
            for key, act in plan.activities.items()
            if act.state == "running"
            and act.values is not None
            and isinstance(target := act.values.get("target"), int)
            and target > 0
        }

    def marks(self, day: date) -> frozenset[str]:
        week = self._log.get(week_start(day).isoformat(), {})
        return frozenset(i for i, days in week.items() if days[day.weekday()] is not None)

    def rests(self, day: date) -> bool:
        return bool(self._rest.get(week_start(day).isoformat(), 0) >> day.weekday() & 1)

    @cached_property
    def days(self) -> dict[str, list[str]]:
        """Each activity's recommended days this week, or in the week the programme starts."""
        if self._run is None:
            return {}
        loaded, rp = self._run
        week = week_start(max(self.today, loaded.run.start)).isoformat()
        details = details_in(load_details(self._conn, self._user, self.tracker), week)
        return {
            a.key: list(recommended_days_of(details, a.key))
            for a in rp.activities
            if not a.deleted and (a.ended_on is None or a.ended_on > self.today)
        }

    @cached_property
    def sessions(self) -> Sessions:
        return sessions_of(self.days)

    @cached_property
    def goal(self) -> int:
        """The sessions a week its goals ask for: the highest goal of an activity in a session, on
        the first day from today that it runs."""
        inside = {i for session in self.sessions for i in session}
        for n in range(MOST_DAYS):
            targets = self.targets(self.today + timedelta(days=n))
            if targets:
                return max((t for i, t in targets.items() if i in inside), default=0)
        return 0


class _Programmes(dict[str, _Programme]):
    """The account's programmes, each read once, when it is first asked for."""

    def __init__(self, conn: sqlite3.Connection, user_id: int, when: When) -> None:
        super().__init__()
        self._of = (conn, user_id)
        self._when = when

    def __missing__(self, tracker: str) -> _Programme:
        self[tracker] = found = _Programme(*self._of, tracker, self._when)
        return found

    def facts(self, state: State, day: date, *, marked: bool = True) -> Facts:
        """`day` for the programmes with a place."""
        placed = {p.tracker for p in state.places if p.tracker is not None}
        return Facts(
            marks={t: self[t].marks(day) for t in placed} if marked else {},
            running={t: frozenset(self[t].targets(day)) for t in placed},
            rests=frozenset(t for t in placed if self[t].rests(day)),
        )


@dataclass(frozen=True)
class _Kept:
    """An order as stored."""

    first: date
    base: date
    state: State
    edits: Mapping[date, Edit]
    spans: tuple[dict[str, Any], ...] = ()

    def spanned(self, day: date, state: State) -> "_Kept":
        """With what the order plans from `day`, when that isn't what it planned before."""
        items = {t: list(i) for t, i in members(state).items()}
        if self.spans and self.spans[-1]["items"] == items:
            return self
        return replace(self, spans=(*self.spans, {"from": day.isoformat(), "items": items}))

    def with_edit(self, edit: Edit) -> "_Kept":
        return replace(self, edits={**self.edits, edit.day: edit})


# ---- Stored ----


def _load(conn: sqlite3.Connection, user_id: int) -> _Kept | None:
    row = conn.execute(
        "SELECT from_date, base_date, state_json, edits_json, spans_json FROM programme_orders"
        " WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        return None
    return _kept(
        row["from_date"],
        row["base_date"],
        json.loads(row["state_json"]),
        json.loads(row["edits_json"]),
        json.loads(row["spans_json"]),
    )


def _kept(
    first: str, base: str, state: object, edits: Sequence[object], spans: Sequence[dict[str, Any]]
) -> _Kept:
    read = [edit_from_json(e) for e in edits]
    return _Kept(
        first=date.fromisoformat(first),
        base=date.fromisoformat(base),
        state=state_from_json(state),
        edits={e.day: e for e in read},
        spans=tuple(spans),
    )


def _json(v: object) -> str:
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def _store(conn: sqlite3.Connection, user_id: int, kept: _Kept) -> None:
    need_transaction(conn)
    conn.execute(
        "INSERT INTO programme_orders"
        " (user_id, from_date, base_date, state_json, edits_json, spans_json)"
        " VALUES (?, ?, ?, ?, ?, ?)"
        " ON CONFLICT (user_id) DO UPDATE SET base_date = excluded.base_date,"
        " state_json = excluded.state_json, edits_json = excluded.edits_json,"
        " spans_json = excluded.spans_json",
        (
            user_id,
            kept.first.isoformat(),
            kept.base.isoformat(),
            _json(state_to_json(kept.state)),
            _json([edit_to_json(kept.edits[d]) for d in sorted(kept.edits)]),
            _json(kept.spans),
        ),
    )


def _store_days(conn: sqlite3.Connection, user_id: int, days: Mapping[date, Planned]) -> None:
    conn.executemany(
        "INSERT OR REPLACE INTO programme_order_days (user_id, date, tracker_id, items_json)"
        " VALUES (?, ?, ?, ?)",
        [(user_id, d.isoformat(), p.tracker, _json(p.items)) for d, p in days.items()],
    )


def _load_days(conn: sqlite3.Connection, user_id: int) -> dict[str, dict[str, Any]]:
    return {
        r["date"]: {"tracker": r["tracker_id"], "items": json.loads(r["items_json"])}
        for r in conn.execute(
            "SELECT date, tracker_id, items_json FROM programme_order_days WHERE user_id = ?"
            " ORDER BY date",
            (user_id,),
        )
    }


# ---- Worked out ----


def _run_on(kept: _Kept, until: date, programmes: _Programmes) -> tuple[_Kept, dict[date, Planned]]:
    """The order with its base moved on to `until`, and what each day before had planned."""
    days: dict[date, Planned] = {}
    while kept.base < until:
        day = kept.base
        state = begin(kept.state, day, kept.edits.get(day))
        out = step(state, day, programmes.facts(state, day))
        if out.planned is not None:
            days[day] = out.planned
        kept = replace(
            kept.spanned(day, state),
            base=day + ONE_DAY,
            state=out.state,
            edits={d: e for d, e in kept.edits.items() if d > day},
        )
    return kept, days


def _fresh_sessions(kept: _Kept, today: date, programmes: _Programmes) -> _Kept:
    """With today's sessions taken up from today: an activity added, ended or given other days
    changes them. `kept`'s base is today."""
    state = begin(kept.state, today, kept.edits.get(today))
    placed = {p.tracker for p in state.places if p.tracker is not None}
    new = {
        t: programmes[t].sessions
        for t in placed
        if programmes[t].live and programmes[t].sessions != state.turns[t].sessions
    }
    if not new:
        return kept
    edit = kept.edits.get(today, Edit(today))
    return kept.with_edit(replace(edit, sessions={**(edit.sessions or {}), **new}))


def _current(
    conn: sqlite3.Connection, user_id: int, when: When, programmes: _Programmes
) -> tuple[_Kept, dict[date, Planned]] | None:
    """The order with today as its base, and what the days since the stored one had planned. It
    first stores the days that are final and the sessions that changed; only such a read takes
    the write lock."""
    kept = _load(conn, user_id)
    if kept is None:
        return None
    final = when.today - ONE_DAY
    if kept.base < final and _readable(kept, programmes):
        with transaction(conn):
            stored = _load(conn, user_id)
            assert stored is not None  # an order is never deleted
            kept, days = _run_on(stored, final, programmes)
            _store_days(conn, user_id, days)
            _store(conn, user_id, kept)
    now, days = _run_on(kept, when.today, programmes)
    if now.base == when.today and _fresh_sessions(now, when.today, programmes) is not now:
        with transaction(conn):
            # Worked out again under the lock: another device may have saved since.
            stored = _load(conn, user_id)
            assert stored is not None
            now, days = _run_on(stored, when.today, programmes)
            fresh = _fresh_sessions(now, when.today, programmes)
            if fresh is not now:
                _store(conn, user_id, stored.with_edit(fresh.edits[when.today]))
            now = fresh
    return now, days


def _readable(kept: _Kept, programmes: _Programmes) -> bool:
    """Whether every programme in the order reads: a day isn't final while one doesn't."""
    return all(programmes[p.tracker].readable for p in kept.state.places if p.tracker is not None)


def _horizon(state: State, kept: _Kept, today: date, programmes: _Programmes) -> int:
    """The days to come that are worked out: to the last programme's last day."""
    placed = {p.tracker for p in state.places if p.tracker is not None}
    placed |= {new for e in kept.edits.values() for new in e.swaps.values()}
    ends = [programmes[t].last_day for t in placed if programmes[t].live]
    if any(end is None for end in ends):
        return MOST_DAYS
    last = max((end for end in ends if end is not None), default=today)
    return min(max((last - today).days + 1, FEWEST_DAYS), MOST_DAYS)


def _rows(state: State, after: State, ahead: Sequence[Step], today: date) -> list[OrderRow]:
    """The places from today's. `state` is today as it began, its seats numbered, `after` it with
    today's marks, which a session done out of turn today shows in, and `ahead` the days from
    today."""
    first: dict[int, tuple[date, Planned | None]] = {}
    for n, out in enumerate(ahead):
        if out.seat is not None and out.seat not in first:
            first[out.seat] = (today + timedelta(days=n), out.planned)
    passed = {p.seat: p.passed for p in after.places if p.passed is not None}
    rows: list[OrderRow] = []
    for place in state.places:
        on, planned = first.get(place.seat, (None, None))
        done = passed.get(place.seat)
        items = planned.items if planned is not None else ()
        if done is not None and place.tracker is not None:
            turns = after.turns[place.tracker]
            if turns.sessions:
                items = turns.sessions[(turns.next - 1) % len(turns.sessions)]
        rows.append(
            {
                "tracker": place.tracker,
                "items": list(items),
                "runs": bool(items),
                "date": on.isoformat() if on is not None and done is None else None,
                "done": done.isoformat() if done is not None else None,
            }
        )
    return rows


def _todo(out: Step) -> dict[str, Any] | None:
    planned = out.planned
    if planned is None or not planned.todo:
        return None
    return {"tracker": planned.tracker, "items": list(planned.todo)}


def _facts(
    state: State, kept: _Kept, day: date, programmes: _Programmes, *, marked: bool = True
) -> Facts:
    """`day` for the programmes with a place, and for those a restart gives one to later."""
    seen = programmes.facts(state, day, marked=marked)
    for t in {new for e in kept.edits.values() for new in e.swaps.values()}:
        seen = replace(
            seen,
            marks={**seen.marks, t: programmes[t].marks(day)} if marked else seen.marks,
            running={**seen.running, t: frozenset(programmes[t].targets(day))},
            rests=seen.rests | ({t} if programmes[t].rests(day) else set()),
        )
    return seen


def _lists(state: State, kept: _Kept, today: date, programmes: _Programmes) -> dict[str, Any]:
    """What Today lists (spec §5), from the order as the day began: a mark made today takes no
    row away."""

    def facts(day: date) -> Facts:
        return _facts(state, kept, day, programmes, marked=day != today)

    now, then = project(state, today, facts, 2, kept.edits)
    first = _todo(now)
    listed = set() if first is None else {(first["tracker"], i) for i in first["items"]}
    missed = [
        {"tracker": t, "item": i, "date": on.isoformat()}
        for t in members(state)
        for i, on in state.turns[t].missed.items()
        if (t, i) not in listed and i in programmes[t].targets(today)
    ]
    return {
        "today": first,
        "tomorrow": _todo(then),
        "restToday": now.planned is None,
        "restTomorrow": then.planned is None,
        "missed": missed,
    }


def _rev(today: date, rows: Sequence[OrderRow], spans: Sequence[dict[str, Any]]) -> str:
    """What a change is made on: today, whose turn it is and the places."""
    seen = [today.isoformat(), [(r["tracker"], r["done"], r["items"]) for r in rows], spans[-1:]]
    return hashlib.sha256(_json(seen).encode()).hexdigest()[:16]


@dataclass(frozen=True)
class _Today:
    """The order from today on."""

    kept: _Kept
    state: State
    rows: list[OrderRow]
    days: dict[date, Planned]
    rev: str


def _from_today(kept: _Kept, today: date, programmes: _Programmes) -> _Today:
    """`kept`, whose base is today, worked out from today on."""
    begun = begin(kept.state, today, kept.edits.get(today))
    state = replace(begun, places=tuple(replace(p, seat=n) for n, p in enumerate(begun.places)))
    after = step(state, today, programmes.facts(state, today)).state

    def facts(day: date) -> Facts:
        return _facts(state, kept, day, programmes)

    count = _horizon(state, kept, today, programmes)
    ahead = list(project(state, today, facts, count, kept.edits))
    kept = kept.spanned(today, state)
    for n, out in enumerate(ahead[:-1], start=1):
        if today + timedelta(days=n) in kept.edits:
            day = today + timedelta(days=n)
            kept = kept.spanned(day, begin(out.state, day, kept.edits[day]))
    rows = _rows(state, after, ahead, today)
    days = {
        today + timedelta(days=n): out.planned
        for n, out in enumerate(ahead)
        if out.planned is not None
    }
    return _Today(kept, state, rows, days, _rev(today, rows, kept.spans))


def _goals(rows: Sequence[OrderRow], programmes: _Programmes) -> dict[str, int]:
    placed = dict.fromkeys(r["tracker"] for r in rows)
    return {t: programmes[t].goal for t in placed if t is not None and programmes[t].live}


def _order_json(
    conn: sqlite3.Connection,
    user_id: int,
    found: _Today,
    since: Mapping[date, Planned],
    today: date,
    programmes: _Programmes,
) -> dict[str, Any]:
    state = found.state
    return {
        "rev": found.rev,
        "today": today.isoformat(),
        "from": found.kept.first.isoformat(),
        "rows": found.rows,
        "goals": _goals(found.rows, programmes),
        "sessions": {
            t: {
                "count": len(state.turns[t].sessions),
                "items": {
                    i: [n for n, s in enumerate(state.turns[t].sessions, start=1) if i in s]
                    for i in items
                },
            }
            for t, items in members(state).items()
        },
        "members": list(found.kept.spans),
        "days": {
            **_load_days(conn, user_id),
            **{
                d.isoformat(): {"tracker": p.tracker, "items": list(p.items)}
                for d, p in {**since, **found.days}.items()
            },
        },
        "lists": _lists(state, found.kept, today, programmes),
    }


def _read(
    conn: sqlite3.Connection, user_id: int, when: When, programmes: _Programmes
) -> tuple[dict[str, Any], _Today] | None:
    current = _current(conn, user_id, when, programmes)
    if current is None:
        return None
    kept, since = current
    found = _from_today(kept, when.today, programmes)
    return _order_json(conn, user_id, found, since, when.today, programmes), found


def read_order(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any] | None:
    """The order as the app shows it (docs/api.md §3), or None when the account has none."""
    found = _read(conn, user_id, when, _Programmes(conn, user_id, when))
    return None if found is None else found[0]


def read_offer(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any] | None:
    """An order to start from, for an account with none: its programmes that haven't ended, on
    the days most of their activities share, and where that order would stand today. None without
    such a programme."""
    programmes = _Programmes(conn, user_id, when)
    # By the stored status, so a finished run isn't replayed on every read of the state.
    going = conn.execute(
        "SELECT r.tracker_id FROM programme_runs r JOIN trackers t"
        " ON t.user_id = r.user_id AND t.id = r.tracker_id"
        " WHERE r.user_id = ? AND r.status != 'ended' ORDER BY t.position",
        (user_id,),
    ).fetchall()
    live = [t for (t,) in going if programmes[t].live and programmes[t].sessions]
    if not live:
        return None
    days = {t: [WEEKDAYS.index(d) for d in session_days(programmes[t].days)] for t in live}
    places = offer(days, {t: programmes[t].goal for t in live})
    kept, _ = _run_on(_first(places, when, programmes), when.today, programmes)
    rows = _from_today(kept, when.today, programmes).rows
    return {"places": list(places), "rows": rows, "goals": _goals(rows, programmes)}


def state_keys(conn: sqlite3.Connection, user_id: int, when: When) -> dict[str, Any]:
    """The state's `order`, or for an account with none its `orderOffer`; neither without a
    programme. One that can't be worked out is logged and left out, so the state still answers."""
    try:
        order = read_order(conn, user_id, when)
        if order is not None:
            return {"order": order}
        found = read_offer(conn, user_id, when)
        return {} if found is None else {"orderOffer": found}
    except sqlite3.Error:
        raise
    except Exception:
        log.exception("the order can't be read, so the state leaves it out")
        return {}


# ---- Changed ----


def _first(places: Sequence[str | None], when: When, programmes: _Programmes) -> _Kept:
    """A first order, from this week's Monday, so what was done this week has its place."""
    monday = week_start(when.today)
    sessions = {t: programmes[t].sessions for t in places if t is not None}
    return _Kept(monday, monday, first_state(places, sessions), {})


def _arranged(
    conn: sqlite3.Connection,
    user_id: int,
    places: object,
    rev: object,
    when: When,
    programmes: _Programmes,
) -> tuple[_Kept, _Kept]:
    """What saving `places` stores, and the same with today as its base."""
    found = _read(conn, user_id, when, programmes)
    if rev != (None if found is None else found[0]["rev"]):
        raise OrderMoved(None if found is None else found[0])
    had = set() if found is None else {p.tracker for p in found[1].state.places}
    wanted = _check(places, had, programmes)
    if found is None:
        kept = _first(wanted, when, programmes)
        return kept, _run_on(kept, when.today, programmes)[0]
    now = found[1]
    edit = now.kept.edits.get(when.today, Edit(when.today))
    added = {t: programmes[t].sessions for t in wanted if t is not None and programmes[t].live}
    edit = replace(
        Edit.of(now.state, when.today, wanted),
        swaps=edit.swaps,
        sessions={**(edit.sessions or {}), **added},
    )
    stored = _load(conn, user_id)
    assert stored is not None
    return stored.with_edit(edit), now.kept.with_edit(edit)


def _check(places: object, had: set[str | None], programmes: _Programmes) -> list[str | None]:
    """The places asked for: seven, each None for a rest day, a programme that hasn't ended, or
    one that has a place now."""
    if not isinstance(places, list) or len(places) != PLACES:
        raise Invalid(f"places must be {PLACES}, each a programme's tracker or null")
    for tracker in places:
        if tracker is None or (isinstance(tracker, str) and tracker in had):
            continue
        if not isinstance(tracker, str) or not programmes[tracker].live:
            raise Invalid(f"{tracker} is no programme that is running or to come")
    return places


def preview_order(
    conn: sqlite3.Connection, user_id: int, places: object, rev: object, when: When
) -> list[OrderRow]:
    """The rows `save_order` would give; it stores nothing. Raises as `save_order` does."""
    programmes = _Programmes(conn, user_id, when)
    _, now = _arranged(conn, user_id, places, rev, when, programmes)
    return _from_today(now, when.today, programmes).rows


def save_order(
    conn: sqlite3.Connection,
    user_id: int,
    places: object,
    rev: object,
    when: When,
    *,
    quota: int,
) -> dict[str, Any]:
    """Arrange the places and return the order. The first place is today's, or this week's
    Monday's for the account's first order, whose `rev` is None. Earlier days keep what was
    planned on them. Raises OrderMoved when `rev` isn't the order's, Invalid for places the
    account can't have, and QuotaExceeded."""
    with transaction(conn):
        before = usage(conn, user_id)
        kept, _ = _arranged(conn, user_id, places, rev, when, _Programmes(conn, user_id, when))
        _store(conn, user_id, kept)
        check_growth(before, usage(conn, user_id), quota)
        order = read_order(conn, user_id, when)
    assert order is not None  # stored just now
    return order


def swap_restarted(
    conn: sqlite3.Connection, user_id: int, old: str, new: str, on: date, when: When
) -> None:
    """Give a restarted programme's places to its new tracker from `on`, its first day, inside the
    restart's transaction."""
    need_transaction(conn)
    kept = _load(conn, user_id)
    if kept is None:
        return
    mine = {new: _Programme(conn, user_id, new, when).sessions}
    for e in kept.edits.values():
        # It was itself to take these places on that day, and never will.
        if e.day >= on and old in e.swaps.values():
            swaps = {t: new if n == old else n for t, n in e.swaps.items()}
            kept = kept.with_edit(replace(e, swaps=swaps, sessions={**(e.sessions or {}), **mine}))
    edit = kept.edits.get(on, Edit(on))
    sessions = {**(edit.sessions or {}), **mine}
    edit = replace(edit, swaps={**edit.swaps, old: new}, sessions=sessions)
    _store(conn, user_id, kept.with_edit(edit))


# ---- Files ----


class OrderFile(TypedDict):
    """An order as a file carries it (docs/architecture.md §4)."""

    first: str
    base: str
    state: dict[str, Any]
    edits: list[dict[str, Any]]
    spans: list[dict[str, Any]]
    days: dict[str, dict[str, Any]]


def export_order(conn: sqlite3.Connection, user_id: int) -> OrderFile | None:
    kept = _load(conn, user_id)
    if kept is None:
        return None
    return {
        "first": kept.first.isoformat(),
        "base": kept.base.isoformat(),
        "state": state_to_json(kept.state),
        "edits": [edit_to_json(kept.edits[d]) for d in sorted(kept.edits)],
        "spans": list(kept.spans),
        "days": _load_days(conn, user_id),
    }


def _planned_file(v: object) -> Planned:
    if not isinstance(v, dict) or not isinstance(v.get("tracker"), str):
        raise ValueError("a planned day names its programme")
    items = v.get("items")
    if not isinstance(items, list) or not all(isinstance(i, str) for i in items):
        raise ValueError("a planned day lists its activities")
    return Planned(v["tracker"], tuple(items), ())


def _span_file(v: object) -> dict[str, Any]:
    if not isinstance(v, dict) or not is_date(v.get("from")):
        raise ValueError("a span has a day")
    if not isinstance(items := v.get("items"), dict):
        raise ValueError("a span has its activities")
    read = [_planned_file({"tracker": t, "items": i}) for t, i in items.items()]
    return {"from": v["from"], "items": {p.tracker: list(p.items) for p in read}}


def _sized(kept: _Kept) -> bool:
    """Whether a file's order is no larger than one the app could have made."""
    lists = [v.sessions for v in kept.state.turns.values()]
    lists += [s for e in kept.edits.values() for s in (e.sessions or {}).values()]
    return (
        len(kept.edits) <= MAX_FILE_EDITS
        and all(len(sessions) <= PLACES for sessions in lists)
        and all(len(items) <= MAX_FILE_ITEMS for sessions in lists for items in sessions)
        and all(
            len(v.early) <= MAX_FILE_ITEMS and len(v.missed) <= MAX_FILE_ITEMS
            for v in kept.state.turns.values()
        )
    )


def import_order(
    conn: sqlite3.Connection, user_id: int, file: object, runs: set[str], when: When
) -> bool:
    """Store a file's order, inside the import's transaction; False when it is left out: the
    account has one, a programme in it has no run among `runs`, those this import added, or it
    isn't one the app could have made."""
    need_transaction(conn)
    if _load(conn, user_id) is not None or not isinstance(file, dict):
        return False
    try:
        first, base = file.get("first"), file.get("base")
        if not (is_date(first) and is_date(base)):
            return False
        edits, spans, days = file.get("edits"), file.get("spans"), file.get("days")
        if not (isinstance(edits, list) and isinstance(spans, list) and isinstance(days, dict)):
            return False
        read = [_span_file(s) for s in spans]
        kept = _kept(first, base, file.get("state"), edits, read)
        planned = {date.fromisoformat(d): _planned_file(p) for d, p in days.items() if is_date(d)}
    except ValueError:
        return False
    if not kept.first <= kept.base <= when.today or kept.base < when.today - MAX_FILE_AGE:
        return False
    named = {p.tracker for p in kept.state.places if p.tracker is not None}
    named |= {t for e in kept.edits.values() for t in e.places or () if t is not None}
    named |= {t for e in kept.edits.values() for pair in e.swaps.items() for t in pair}
    placed = {p.tracker for p in kept.state.places if p.tracker is not None}
    # A programme removed since may still have its turns: they are for nothing now.
    turns = {t: v for t, v in kept.state.turns.items() if t in runs}
    kept = replace(kept, state=replace(kept.state, turns=turns))
    if not named <= runs or not placed <= set(turns) or not _sized(kept):
        return False
    _store(conn, user_id, kept)
    _store_days(
        conn,
        user_id,
        {d: p for d, p in planned.items() if p.tracker in runs and kept.first <= d < kept.base},
    )
    return True
