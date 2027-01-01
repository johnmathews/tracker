"""The order of the programmes, as pure rules: no database, no clock
(docs/specs/2027-01-01-programme-order.md §2 and §3).

Seven places repeat, each a programme or a rest day. `State` is the order as a day begins, its first
place the day's. `step` takes a day's marks and gives the state after it: the first place goes to
the back once its session is done, a rest day always does, and a day with nothing done leaves it, so
every later place comes a day later. `begin` starts a day: it takes up that day's `Edit` and goes
past the places whose session was done out of turn. `project` runs the days to come as if each is
done.

Programmes are tracker ids and activities item ids. `order_store` feeds it and keeps it.
"""

from collections import Counter
from collections.abc import Callable, Collection, Iterator, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import date, timedelta
from typing import Any, NamedTuple

from .shapes import WEEKDAYS, is_date

PLACES = 7
#: A miss is listed, and a mark makes it up, for this many days after it.
MISSED_DAYS = 7

#: A programme's sessions, which take turns: the activities in each.
Sessions = tuple[tuple[str, ...], ...]


@dataclass(frozen=True)
class Place:
    #: The programme's tracker, or None for a rest day.
    tracker: str | None = None
    #: The day its session was done out of turn: the place is passed over once.
    passed: date | None = None
    #: Which row of the order it is, for a projection that tells its places apart.
    seat: int = field(default=0, compare=False)


@dataclass(frozen=True)
class Turns:
    """Where one programme stands."""

    sessions: Sessions = ()
    #: The next session, by its place in `sessions`.
    next: int = 0
    #: The sessions done since the order began, and the day of the last.
    done: int = 0
    last: date | None = None
    #: The activities marked since the last session that had them: the next one leaves them out.
    early: frozenset[str] = frozenset()
    #: The activities a done session left out, and its day.
    missed: Mapping[str, date] = field(default_factory=dict)

    def session(self, running: Collection[str]) -> tuple[int, tuple[str, ...]] | None:
        """The next session with something to do, and how many it goes past to get there."""
        for ahead in range(len(self.sessions)):
            session = self.sessions[(self.next + ahead) % len(self.sessions)]
            items = tuple(i for i in session if i in running)
            if items:
                return ahead, items
        return None


@dataclass(frozen=True)
class State:
    places: tuple[Place, ...]
    turns: Mapping[str, Turns]


@dataclass(frozen=True)
class Facts:
    """One day, as the trackers have it."""

    #: The activities marked, whatever the mark.
    marks: Mapping[str, frozenset[str]]
    #: The activities a programme runs that day, with a goal above 0.
    running: Mapping[str, frozenset[str]]
    #: The trackers with the day marked as a rest day.
    rests: frozenset[str]


class Planned(NamedTuple):
    tracker: str
    #: The session's activities, and those not already done early.
    items: tuple[str, ...]
    todo: tuple[str, ...]


@dataclass(frozen=True)
class Step:
    state: State
    planned: Planned | None
    #: The day's place is a rest day, or a programme with nothing to do.
    rest: bool
    #: The programmes whose session was done.
    done: tuple[str, ...]
    #: The seat of the day's place; None when its session moved on for a rest day.
    seat: int | None


@dataclass(frozen=True)
class Edit:
    """A change that counts from the start of `day`. `done` and `passed` are each programme's
    sessions done and places passed over when the places were arranged, so a session marked late
    since still uses up a place, and only one."""

    day: date
    places: tuple[str | None, ...] | None = None
    done: Mapping[str, int] = field(default_factory=dict)
    passed: Mapping[str, int] = field(default_factory=dict)
    #: A restarted programme's new tracker, by its old one.
    swaps: Mapping[str, str] = field(default_factory=dict)
    sessions: Mapping[str, Sessions] | None = None

    @staticmethod
    def of(state: State, day: date, places: Sequence[str | None]) -> "Edit":
        """The places as arranged on `state`, the order as `day` began."""
        return Edit(
            day=day,
            places=tuple(places),
            done={t: turns.done for t, turns in state.turns.items()},
            passed=dict(Counter(p.tracker for p in state.places if p.tracker and p.passed)),
        )


def first_state(places: Sequence[str | None], sessions: Mapping[str, Sessions]) -> State:
    return State(
        places=tuple(Place(t) for t in places),
        turns={t: Turns(sessions.get(t, ())) for t in dict.fromkeys(places) if t is not None},
    )


def members(state: State) -> dict[str, tuple[str, ...]]:
    """The activities the order plans, by programme: those in a session of one with a place."""
    placed = {p.tracker for p in state.places}
    return {
        t: tuple(dict.fromkeys(i for session in turns.sessions for i in session))
        for t, turns in state.turns.items()
        if t in placed
    }


# ---- A day ----


def begin(state: State, day: date, edit: Edit | None = None) -> State:
    """The order as `day` begins: its edit taken up, old misses dropped, and the places whose
    session was done out of turn gone past."""
    if edit is not None:
        state = _edited(state, edit)
    turns = {
        t: replace(v, missed=kept)
        if len(kept := {i: on for i, on in v.missed.items() if _recent(on, day)}) < len(v.missed)
        else v
        for t, v in state.turns.items()
    }
    places = state.places
    while places[0].passed is not None:
        places = (*places[1:], replace(places[0], passed=None))
    return State(places, turns)


def _recent(missed: date, day: date) -> bool:
    return (day - missed).days <= MISSED_DAYS


def step(state: State, day: date, facts: Facts) -> Step:
    """`day`, from the order as it began (`begin`) and what was marked on it."""
    head = state.places[0]
    found = _session(state, head.tracker, facts)
    rested = head.tracker in facts.rests
    planned = None
    if head.tracker is not None and found is not None and not rested:
        early = state.turns[head.tracker].early
        todo = tuple(i for i in found[1] if i not in early)
        planned = Planned(head.tracker, found[1], todo)

    turns, done = dict(state.turns), []
    for tracker, before in state.turns.items():
        session = planned.items if planned is not None and planned.tracker == tracker else ()
        after = _marked(before, facts, tracker, day, session)
        turns[tracker] = after
        if after.done > before.done:
            done.append(tracker)

    places = state.places
    rest = found is None
    if rest or head.tracker in done:
        places = (*places[1:], head)
    for tracker in done:
        if tracker != head.tracker:
            places = _pass_over(places, tracker, day)
    seat = None if rested and not rest and head.tracker not in done else head.seat
    return Step(State(places, turns), planned, rest, tuple(done), seat)


def _session(state: State, tracker: str | None, facts: Facts) -> tuple[int, tuple[str, ...]] | None:
    if tracker is None or tracker not in state.turns:
        return None
    return state.turns[tracker].session(facts.running.get(tracker, frozenset()))


def _marked(turns: Turns, facts: Facts, tracker: str, day: date, todays: Collection[str]) -> Turns:
    """A programme after a day's marks. A mark on a missed activity that isn't in today's session
    only makes it up. The rest count towards the next session, which is done at half. Today's with
    every activity done early is done too: nothing in it is left to mark."""
    own = {i for session in turns.sessions for i in session}
    marks = facts.marks.get(tracker, frozenset()) & own
    spent = bool(todays) and turns.early.issuperset(todays)
    if not marks and not spent:
        return turns
    made_up = {i for i in marks if i in turns.missed and i not in todays}
    missed = {i: on for i, on in turns.missed.items() if i not in marks}
    counted = marks - made_up
    early = turns.early | counted
    found = turns.session(facts.running.get(tracker, frozenset()))
    if (counted or spent) and found is not None:
        ahead, session = found
        left = [i for i in session if i not in early]
        if 2 * len(left) <= len(session):
            return replace(
                turns,
                next=(turns.next + ahead + 1) % len(turns.sessions),
                done=turns.done + 1,
                last=day,
                early=early - set(session),
                missed={**missed, **dict.fromkeys(left, day)},
            )
    return replace(turns, early=early, missed=missed)


def _pass_over(places: tuple[Place, ...], tracker: str, day: date) -> tuple[Place, ...]:
    """The programme's next place not already passed over, passed over."""
    for i, place in enumerate(places):
        if place.tracker == tracker and place.passed is None:
            return (*places[:i], replace(place, passed=day), *places[i + 1 :])
    return places


def project(
    state: State,
    day: date,
    facts: Callable[[date], Facts],
    count: int,
    edits: Mapping[date, Edit] | None = None,
) -> Iterator[Step]:
    """`count` days from `day`, whose start `state` is, as if each day's session is done. Marks
    already made count too, and so do the `edits` of the days after `day`."""
    for n in range(count):
        on = day + timedelta(days=n)
        if n:
            state = begin(state, on, (edits or {}).get(on))
        seen = facts(on)
        planned = step(state, on, seen).planned
        if planned is not None:
            had = seen.marks.get(planned.tracker, frozenset())
            marks = {**seen.marks, planned.tracker: had | frozenset(planned.todo)}
            seen = replace(seen, marks=marks)
        out = step(state, on, seen)
        yield out
        state = out.state


# ---- A change ----


def _edited(state: State, edit: Edit) -> State:
    turns = {t: v for t, v in state.turns.items() if t not in edit.swaps}
    places = tuple(
        replace(p, tracker=edit.swaps[p.tracker], passed=None)
        if p.tracker is not None and p.tracker in edit.swaps
        else p
        for p in state.places
    )
    if edit.places is not None:
        places = _arranged(places, turns, edit)
    sessions = edit.sessions or {}
    out: dict[str, Turns] = {}
    for tracker in dict.fromkeys(p.tracker for p in places):
        if tracker is None:
            continue
        was = turns.pop(tracker, Turns())
        out[tracker] = _with_sessions(was, sessions.get(tracker, was.sessions))
    # A programme with no place any more keeps where it stood, for when it gets one back.
    return State(places, {**out, **turns})


def _arranged(
    before: tuple[Place, ...], turns: Mapping[str, Turns], edit: Edit
) -> tuple[Place, ...]:
    """The edit's places, each programme's first ones passed over as they were, and one more for
    each session marked since the places were arranged."""
    assert edit.places is not None
    places = tuple(Place(edit.swaps.get(t, t) if t else None) for t in edit.places)
    for tracker in {p.tracker for p in places if p.tracker is not None}:
        stood = turns.get(tracker, Turns())
        extra = stood.done - edit.done.get(tracker, stood.done)
        count = min(edit.passed.get(tracker, 0) + extra, PLACES)
        days = [p.passed for p in before if p.tracker == tracker and p.passed is not None]
        # The last of them: the day may begin by going past the first.
        days = days[max(len(days) - count, 0) :]
        for n in range(count):
            on = days[n] if n < len(days) else stood.last
            places = _pass_over(places, tracker, on or edit.day)
    return places


def _with_sessions(turns: Turns, sessions: Sessions) -> Turns:
    if sessions == turns.sessions:
        return turns
    own = {i for session in sessions for i in session}
    return replace(
        turns,
        sessions=sessions,
        next=turns.next % len(sessions) if sessions else 0,
        early=turns.early & own,
        missed={i: on for i, on in turns.missed.items() if i in own},
    )


# ---- Sessions, and the order to offer ----


def session_days(days: Mapping[str, Sequence[str]]) -> tuple[str, ...]:
    """A programme's session days: the recommended days most of its activities share. On a tie the
    longer list, then the one earlier in the week. `days` is each activity's recommended days."""
    counts = Counter(tuple(sorted(set(d), key=WEEKDAYS.index)) for d in days.values() if d)
    if not counts:
        return ()
    return min(counts, key=lambda d: (-counts[d], -len(d), [WEEKDAYS.index(x) for x in d]))


def sessions_of(days: Mapping[str, Sequence[str]]) -> Sessions:
    """A programme's sessions, one per session day (§3). An activity with a day that isn't one
    of them is in none and keeps its own days; one with no days is in each."""
    shared = session_days(days)
    if not shared:
        return (tuple(days),) if days else ()
    return tuple(
        tuple(i for i, on in days.items() if set(on) <= set(shared) and (not on or day in on))
        for day in shared
    )


def offer(days: Mapping[str, Sequence[int]], goals: Mapping[str, int]) -> tuple[str | None, ...]:
    """An order to start from, Monday's place first: each programme on its session days (0 for
    Monday), one whose day is taken on the next free day, and one with no days on as many free days
    as its goal. What doesn't fit is left out."""
    places: list[str | None] = [None] * PLACES

    def put(tracker: str, day: int) -> None:
        for n in range(PLACES):
            if places[(day + n) % PLACES] is None:
                places[(day + n) % PLACES] = tracker
                return

    taken: list[tuple[int, str]] = []
    for tracker, on in days.items():
        for day in on:
            if places[day] is None:
                places[day] = tracker
            else:
                taken.append((day, tracker))
    for day, tracker in sorted(taken, key=lambda x: x[0]):
        put(tracker, day)
    for tracker, on in days.items():
        if not on:
            for _ in range(min(goals.get(tracker, 1), PLACES)):
                put(tracker, 0)
    return tuple(places)


# ---- As JSON ----


def sessions_to_json(sessions: Mapping[str, Sessions]) -> dict[str, list[list[str]]]:
    return {t: [list(s) for s in v] for t, v in sessions.items()}


def state_to_json(state: State) -> dict[str, Any]:
    return {
        "places": [
            {"tracker": p.tracker} | ({"passed": p.passed.isoformat()} if p.passed else {})
            for p in state.places
        ],
        "turns": {
            t: {
                "sessions": [list(s) for s in v.sessions],
                "next": v.next,
                "done": v.done,
                "last": v.last.isoformat() if v.last else None,
                "early": sorted(v.early),
                "missed": {i: on.isoformat() for i, on in v.missed.items()},
            }
            for t, v in state.turns.items()
        },
    }


def edit_to_json(edit: Edit) -> dict[str, Any]:
    out: dict[str, Any] = {"day": edit.day.isoformat()}
    if edit.places is not None:
        out |= {
            "places": list(edit.places),
            "done": dict(edit.done),
            "passed": dict(edit.passed),
        }
    if edit.swaps:
        out["swaps"] = dict(edit.swaps)
    if edit.sessions is not None:
        out["sessions"] = sessions_to_json(edit.sessions)
    return out


def _bad(what: str) -> ValueError:
    return ValueError(f"the order's {what} doesn't read")


def _dict(v: object, what: str) -> dict[str, Any]:
    if not isinstance(v, dict):
        raise _bad(what)
    return v


def _list(v: object, what: str) -> list[Any]:
    if not isinstance(v, list):
        raise _bad(what)
    return v


def _text(v: object, what: str) -> str:
    if not isinstance(v, str):
        raise _bad(what)
    return v


def _count(v: object, what: str) -> int:
    if not isinstance(v, int) or isinstance(v, bool) or v < 0:
        raise _bad(what)
    return v


def _day(v: object, what: str) -> date:
    if not is_date(v):
        raise _bad(what)
    return date.fromisoformat(v)


def _sessions(v: object) -> Sessions:
    return tuple(
        tuple(_text(i, "sessions") for i in _list(session, "sessions"))
        for session in _list(v, "sessions")
    )


def _trackers(v: object) -> tuple[str | None, ...]:
    places = _list(v, "places")
    if len(places) != PLACES:
        raise _bad("places")
    return tuple(None if t is None else _text(t, "places") for t in places)


def _turns(v: object) -> Turns:
    raw = _dict(v, "turns")
    sessions, at = _sessions(raw.get("sessions")), _count(raw.get("next"), "turns")
    if at and at >= len(sessions):
        raise _bad("turns")
    last = raw.get("last")
    return Turns(
        sessions=sessions,
        next=at,
        done=_count(raw.get("done"), "turns"),
        last=None if last is None else _day(last, "turns"),
        early=frozenset(_text(i, "turns") for i in _list(raw.get("early"), "turns")),
        missed={i: _day(on, "turns") for i, on in _dict(raw.get("missed"), "turns").items()},
    )


def state_from_json(v: object) -> State:
    """A state as `state_to_json` wrote it. Raises ValueError for anything else: a file may hold
    whatever its maker typed."""
    raw = _dict(v, "state")
    places = [_dict(p, "places") for p in _list(raw.get("places"), "places")]
    trackers = _trackers([p.get("tracker") for p in places])
    passed = [None if (on := p.get("passed")) is None else _day(on, "places") for p in places]
    return State(
        places=tuple(Place(t, on) for t, on in zip(trackers, passed, strict=True)),
        turns={t: _turns(x) for t, x in _dict(raw.get("turns"), "turns").items()},
    )


def edit_from_json(v: object) -> Edit:
    raw = _dict(v, "change")
    places, sessions = raw.get("places"), raw.get("sessions")
    return Edit(
        day=_day(raw.get("day"), "change"),
        places=None if places is None else _trackers(places),
        done={t: _count(n, "change") for t, n in _dict(raw.get("done", {}), "change").items()},
        passed={t: _count(n, "change") for t, n in _dict(raw.get("passed", {}), "change").items()},
        swaps={t: _text(n, "change") for t, n in _dict(raw.get("swaps", {}), "change").items()},
        sessions=None
        if sessions is None
        else {t: _sessions(s) for t, s in _dict(sessions, "change").items()},
    )
