"""The order of the programmes (docs/specs/2027-01-01-programme-order.md §2 and §3), a day at a
time. The week in `john` is John's own: three programmes twice a week, from Mon 28 Dec 2026."""

import random
from collections.abc import Iterable, Mapping
from dataclasses import replace
from datetime import date, timedelta

import pytest

from tracker_api.programme_order import (
    PLACES,
    Edit,
    Facts,
    Place,
    Planned,
    State,
    Turns,
    begin,
    edit_from_json,
    edit_to_json,
    first_state,
    members,
    offer,
    project,
    sessions_of,
    state_from_json,
    state_to_json,
    step,
)

MON = date(2026, 12, 28)
K = (("swing", "clean", "getup"), ("swing", "clean", "squat"))
H = (("in", "out", "cast"),)
B = (("push", "hang", "back", "fold", "shin", "deck"),)
ALL = {"K": K, "H": H, "B": B}
ORDER = ("K", "H", "B", "K", "H", "B", None)
#: What John marked from Monday to Thursday.
HIS = {
    1: {"K": {"swing", "clean", "squat"}, "B": {"push"}},
    2: {"B": {"push", "hang", "back", "fold"}},
    3: {"H": {"in", "out", "cast"}, "B": {"push", "hang", "back", "fold"}},
}


def day(n: int) -> date:
    return MON + timedelta(days=n)


def facts(
    marks: Mapping[str, Iterable[str]] | None = None,
    *,
    off: Iterable[str] = (),
    rests: Iterable[str] = (),
) -> Facts:
    """A day: what was marked, the programmes or activities that aren't running, and the
    programmes with a rest day marked."""
    off = set(off)
    running = {
        t: frozenset(i for ses in sessions for i in ses if i not in off)
        for t, sessions in ALL.items()
        if t not in off
    }
    made = {t: frozenset(items) for t, items in (marks or {}).items()}
    return Facts(marks=made, running=running, rests=frozenset(rests))


def started(order: tuple[str | None, ...] = ORDER) -> State:
    return first_state(order, ALL)


def after(state: State, days: Mapping[int, Mapping[str, Iterable[str]]], until: int) -> State:
    """The state as day `until` begins."""
    for n in range(until):
        state = step(begin(state, day(n)), day(n), facts(days.get(n))).state
    return begin(state, day(until))


def coming(state: State, start: int, count: int) -> list[str | None]:
    """Whose session each day has when every day's is done."""
    return [
        d.planned.tracker if d.planned else None
        for d in project(state, day(start), lambda _: facts(), count)
    ]


def whole(tracker: str, session: int = 0) -> dict[str, set[str]]:
    return {tracker: set(ALL[tracker][session])}


# ---- John's week ----


def test_johns_week_goes_on_as_the_mockup_drew_it() -> None:
    state = after(started(), HIS, 4)
    assert coming(state, 4, 10) == ["K", "H", None, "K", "H", "B", "K", "H", "B", None]


def test_johns_week_planned_days_behind_him() -> None:
    state, planned = started(), []
    for n in range(4):
        out = step(begin(state, day(n)), day(n), facts(HIS.get(n)))
        state = out.state
        planned.append(out.planned.tracker if out.planned else None)
    assert planned == ["K", "K", "H", "H"]


def test_an_activity_done_before_its_session_is_left_out_of_it() -> None:
    state = after(started(), HIS, 4)
    today = step(state, day(4), facts()).planned
    assert today == Planned("K", ("swing", "clean", "squat"), ("swing", "clean"))


def test_what_a_done_session_left_out_is_missed() -> None:
    state = after(started(), HIS, 4)
    missed = {(t, i): on for t, turns in state.turns.items() for i, on in turns.missed.items()}
    assert missed == {("K", "getup"): day(1), ("B", "shin"): day(3), ("B", "deck"): day(3)}


# ---- §2, rule by rule ----


def test_a_day_with_nothing_done_moves_everything_a_day_later() -> None:
    assert coming(after(started(), {}, 2), 2, 7) == ["K", "H", "B", "K", "H", "B", None]


def test_a_rest_day_always_moves_on() -> None:
    state = after(started((None, *ORDER[:6])), {}, 1)
    assert coming(state, 1, 2) == ["K", "H"]


@pytest.mark.parametrize(
    ("marked", "moves"), [({"in"}, False), ({"in", "out"}, True), ({"in", "out", "cast"}, True)]
)
def test_a_session_is_done_at_half_its_activities(marked: set[str], moves: bool) -> None:
    state = after(started(("H", "K", "B", None, None, None, None)), {0: {"H": marked}}, 1)
    assert coming(state, 1, 1) == (["K"] if moves else ["H"])


def test_a_session_begun_keeps_what_is_left_for_the_next_day() -> None:
    state = after(started(("B", "K", "H", None, None, None, None)), {0: {"B": {"push", "hang"}}}, 1)
    today = step(state, day(1), facts()).planned
    assert today is not None
    assert today.todo == ("back", "fold", "shin", "deck")
    # One more makes three of six.
    done = step(state, day(1), facts({"B": {"back"}}))
    assert done.done == ("B",)


def test_a_session_out_of_turn_counts_and_its_next_place_is_passed_over_once() -> None:
    state = after(started(), {0: whole("H")}, 1)
    assert [p.passed for p in state.places] == [None, day(0), None, None, None, None, None]
    assert coming(state, 1, 9) == ["K", "B", "K", "H", "B", None, "K", "H", "B"]


def test_making_up_a_missed_activity_uses_no_turn() -> None:
    # Half of Bodyweight's session is left out on Monday and made up on Tuesday: three of six,
    # which would be a session of its own.
    half = {"push", "hang", "back"}
    state = after(started(("B", "K", "H", "B", "K", "H", None)), {0: {"B": half}}, 1)
    assert set(state.turns["B"].missed) == {"fold", "shin", "deck"}
    out = step(state, day(1), facts({"B": {"fold", "shin", "deck"}}))
    assert out.done == ()
    assert out.state.turns["B"] == Turns(B, done=1, last=day(0))
    assert all(p.passed is None for p in out.state.places)


def test_a_missed_activity_in_todays_session_counts_towards_it() -> None:
    days = {0: {"K": {"clean", "getup"}}}
    state = after(started(("K", "K", "H", None, None, None, None)), days, 1)
    assert state.turns["K"].missed == {"swing": day(0)}
    out = step(state, day(1), facts({"K": {"swing", "clean"}}))
    assert out.done == ("K",)
    assert out.state.turns["K"].missed == {"squat": day(1)}


def test_a_miss_is_forgotten_after_seven_days() -> None:
    days = {0: {"K": {"swing", "clean"}}}
    order = ("K", None, None, None, None, None, None)
    assert "getup" in after(started(order), days, 7).turns["K"].missed
    assert "getup" not in after(started(order), days, 8).turns["K"].missed


def test_a_programme_that_isnt_running_makes_its_place_a_rest_day() -> None:
    out = step(started(), day(0), facts(off={"K"}))
    assert out.planned is None and out.rest
    assert coming(out.state, 1, 1) == ["H"]


def test_a_session_with_every_activity_paused_gives_the_turn_to_the_next_session() -> None:
    sessions = {**ALL, "K": (("getup",), ("swing", "squat"))}
    state = first_state(ORDER, sessions)
    out = step(state, day(0), facts(off={"getup"}))
    assert out.planned == Planned("K", ("swing", "squat"), ("swing", "squat"))


def test_a_rest_day_marked_on_the_tracker_moves_the_session_along() -> None:
    out = step(started(), day(0), facts(rests={"K"}))
    assert out.planned is None and not out.rest
    assert coming(out.state, 1, 2) == ["K", "H"]


def test_a_session_done_early_in_full_uses_its_place() -> None:
    sessions = {**ALL, "K": (("getup",), ("squat",))}
    days = {0: {"K": {"getup", "squat"}}, 1: whole("H"), 2: whole("B")}
    state = after(first_state(ORDER, sessions), days, 3)
    out = step(state, day(3), facts())
    assert out.planned == Planned("K", ("squat",), ())
    assert out.done == ("K",)
    assert coming(out.state, 4, 2) == ["H", "B"]


def test_two_sessions_of_one_programme_take_turns() -> None:
    days = {
        n: ({t: {"swing", "clean", "squat"}} if n == 3 else whole(t)) for n, t in enumerate("KHBK")
    } | {4: whole("H"), 5: whole("B")}
    state = after(started(), days, 3)
    first = step(state, day(3), facts()).planned
    assert first is not None and first.items == ("swing", "clean", "squat")
    later = step(after(started(), days, 7), day(7), facts()).planned
    assert later is not None and later.items == ("swing", "clean", "getup")


def test_with_the_same_places_no_programme_gets_more_than_one_session_ahead() -> None:
    for seed in range(400):
        rng = random.Random(seed)  # noqa: S311
        state, counts = started(), dict.fromkeys(ALL, 0)
        for n in range(140):
            state = begin(state, day(n))
            planned = step(state, day(n), facts()).planned
            todo = planned.todo if planned else ()
            whole_day = rng.random() > 0.35
            marked = {i for i in todo if whole_day or rng.random() < 0.3}
            out = step(state, day(n), facts({planned.tracker: marked} if planned else {}))
            state = out.state
            for t in out.done:
                counts[t] += 1
            assert max(counts.values()) - min(counts.values()) <= 1, (seed, n)


# ---- Changing it ----


def changed(state: State, on: int, order: tuple[str | None, ...]) -> Edit:
    return Edit.of(state, day(on), order)


def test_a_change_starts_with_todays_place() -> None:
    state = after(started(), {}, 2)
    edit = changed(state, 2, ("B", "H", "K", None, "B", "H", "K"))
    assert coming(begin(state, day(2), edit), 2, 4) == ["B", "H", "K", None]


def test_places_passed_over_stay_so_through_a_change() -> None:
    days = {0: whole("H")}
    state = after(started(), days, 1)
    edit = changed(state, 1, ("B", "K", "H", "K", "H", "B", None))
    after_it = begin(state, day(1), edit)
    assert [p.tracker for p in after_it.places if p.passed] == ["H"]
    assert coming(after_it, 1, 4) == ["B", "K", "K", "H"]


def test_a_place_passed_over_keeps_its_day_through_a_change() -> None:
    """Two Heavy Clubs sessions were done early, and today goes past the first one's place."""
    places = list(started(("H", None, "H", "K", "B", None, None)).places)
    places[0], places[2] = replace(places[0], passed=day(2)), replace(places[2], passed=day(5))
    state = replace(started(), places=tuple(places))
    now = begin(state, day(8))
    assert [p.passed for p in now.places if p.passed] == [day(5)]
    new = begin(state, day(8), Edit.of(now, day(8), (None, "K", "H", "B", None, None, "H")))
    assert [p.passed for p in new.places if p.passed] == [day(5)]


def test_sessions_go_on_taking_turns_through_a_change() -> None:
    state = after(started(), {0: whole("K")}, 1)
    edit = changed(state, 1, ("K", "H", "B", "K", "H", "B", None))
    today = step(begin(state, day(1), edit), day(1), facts()).planned
    assert today is not None and today.items == ("swing", "clean", "squat")


@pytest.mark.parametrize(
    "order", [("H", "K", "B", "H", "K", "B", None), ("K", "H", "B") * 2 + (None,)]
)
def test_a_session_marked_late_after_a_change_uses_its_place_once(
    order: tuple[str | None, ...],
) -> None:
    # On Tuesday, with Monday's Kettlebells unmarked, John changes the order; then marks Monday.
    edit = changed(after(started(), {}, 1), 1, order)
    late = begin(after(started(), {0: whole("K")}, 1), day(1), edit)
    assert sum(p.tracker == "K" and p.passed is not None for p in late.places) <= 1
    assert coming(late, 1, 6).count("K") == 1


def test_a_mark_taken_off_after_a_change_gives_its_place_back() -> None:
    edit = changed(after(started(), {0: whole("H")}, 1), 1, ORDER)
    back = begin(after(started(), {}, 1), day(1), edit)
    assert all(p.passed is None for p in back.places)


def test_a_restarted_programme_takes_its_places() -> None:
    state = after(started(), {0: whole("K")}, 1)
    edit = Edit(day=day(1), swaps={"K": "K2"}, sessions={**ALL, "K2": K})
    new = begin(state, day(1), edit)
    assert [p.tracker for p in new.places] == ["H", "B", "K2", "H", "B", None, "K2"]
    assert new.turns["K2"] == Turns(K)
    assert "K" not in new.turns


def test_a_restart_on_a_later_day_shows_in_the_days_to_come() -> None:
    edit = Edit(day=day(3), swaps={"K": "K2"}, sessions={"K2": K})
    both = replace(facts(), running={**facts().running, "K2": facts().running["K"]})
    out = project(started(), day(0), lambda _: both, 4, {day(3): edit})
    assert [s.planned.tracker for s in out if s.planned] == ["K", "H", "B", "K2"]


def test_a_restart_keeps_each_places_seat() -> None:
    state = replace(
        started(), places=tuple(replace(p, seat=n) for n, p in enumerate(started().places))
    )
    edit = Edit(day=day(0), swaps={"K": "K2"}, sessions={"K2": K})
    assert [p.seat for p in begin(state, day(0), edit).places] == list(range(7))


def test_a_change_passes_over_no_more_places_than_there_are() -> None:
    edit = replace(changed(started(), 0, ORDER), passed={"K": 10**15})
    assert begin(started(), day(0), edit).places[0].tracker == "H"


def test_places_arranged_with_the_old_tracker_go_to_the_new_one() -> None:
    edit = replace(changed(started(), 0, ORDER), swaps={"K": "K2"}, sessions={"K2": K})
    assert begin(started(), day(0), edit).places[0].tracker == "K2"


def test_new_sessions_keep_whose_turn_it_is_and_drop_what_is_gone() -> None:
    state = after(started(), HIS, 4)
    sessions = {**ALL, "K": (("swing", "press"), ("swing", "carry"))}
    new = begin(state, day(4), Edit(day=day(4), sessions=sessions))
    assert new.turns["K"].next == 1
    assert not new.turns["K"].missed and not new.turns["K"].early


def test_members_are_what_the_order_plans() -> None:
    state = started(("K", "H", None, None, None, None, None))
    assert members(state) == {"K": ("swing", "clean", "getup", "squat"), "H": ("in", "out", "cast")}


# ---- §3, which activities a session has ----


def test_sessions_come_from_the_recommended_days_most_activities_share() -> None:
    days = {"swing": ["mon", "thu"], "clean": ["mon", "thu"], "getup": ["mon"], "squat": ["thu"]}
    assert sessions_of(days) == K


def test_an_activity_with_a_day_of_its_own_stays_out() -> None:
    days = {"push": ["wed", "sat"], "run": ["tue", "thu", "sat"], "hang": ["wed", "sat"]}
    assert sessions_of(days) == (("push", "hang"), ("push", "hang"))


def test_an_activity_with_no_days_is_in_every_session() -> None:
    assert sessions_of({"a": ["mon", "thu"], "b": []}) == (("a", "b"), ("a", "b"))


def test_a_programme_with_no_days_has_one_session() -> None:
    assert sessions_of({"a": [], "b": []}) == (("a", "b"),)
    assert sessions_of({}) == ()


def test_on_a_tie_the_longer_list_of_days_is_the_programmes() -> None:
    assert sessions_of({"a": ["mon"], "b": ["mon", "thu"]}) == (("a", "b"), ("b",))


# ---- The offer ----


def test_the_offer_puts_each_programme_on_its_own_days() -> None:
    assert offer({"K": [0, 3], "H": [1, 4], "B": [2, 5]}, {}) == ORDER


def test_the_offer_moves_a_second_session_to_the_next_free_day() -> None:
    assert offer({"K": [0, 3], "H": [0, 3]}, {}) == ("K", "H", None, "K", "H", None, None)


def test_the_offer_gives_a_programme_with_no_days_its_goal() -> None:
    assert offer({"K": [0, 3], "H": []}, {"H": 2}) == ("K", "H", "H", "K", None, None, None)


def test_the_offer_leaves_out_what_doesnt_fit() -> None:
    full = offer({t: [0, 3] for t in "ABCD"}, {})
    assert len(full) == PLACES and None not in full


# ---- As JSON ----


def test_a_state_reads_back_as_it_was_written() -> None:
    state = after(started(), HIS, 4)
    assert state_from_json(state_to_json(state)) == state


def test_an_edit_reads_back_as_it_was_written() -> None:
    state = after(started(), HIS, 4)
    for edit in (
        changed(state, 4, ORDER),
        Edit(day=day(5), swaps={"K": "K2"}, sessions={"K2": K}),
    ):
        assert edit_from_json(edit_to_json(edit)) == edit


@pytest.mark.parametrize(
    "bad",
    [
        None,
        {},
        {"places": [], "turns": {}},
        {"places": [{"tracker": 3}] * 7, "turns": {}},
        {"places": [{"tracker": None, "passed": "soon"}] * 7, "turns": {}},
        {"places": [{"tracker": "K"}] * 7, "turns": {"K": {"sessions": "x"}}},
        {"places": [{"tracker": "K"}] * 7, "turns": {"K": {"sessions": [["a"]], "next": -1}}},
    ],
)
def test_a_state_that_doesnt_read_is_refused(bad: object) -> None:
    with pytest.raises(ValueError, match="order"):
        state_from_json(bad)


def test_a_place_is_a_rest_day_by_default() -> None:
    assert Place() == Place(None, None)
