"""A plain tracker's Work (spec docs/specs/2026-11-19-work-charts.md §7, K289): its weeks built from
the plain plan and each day's own values, the measures, the total and what it leaves out, and
`GET /api/trackers/{tracker}/work`. A programme run's work, which must not change, is
test_work.py's."""

import threading
import time
from collections.abc import Mapping, Sequence
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import UTC, date, datetime, timedelta
from itertools import islice
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tracker_api import app, data, edits, work
from tracker_api.config import Config
from tracker_api.db import connect
from tracker_api.validate import MAX_PLAN_ITEMS, CountLog, Item, Log, PlanDays, normalise_exercise
from tracker_api.work import plain_activities, plain_values, plain_weeks, work_for_weeks

from .conftest import Clock
from .test_api import post_import, sign_up
from .test_runs_api import started
from .test_work import marks

#: Today is Wednesday 16 December 2026, in the second of the two weeks.
LAST, THIS = "2026-12-07", "2026-12-14"
WED = date(2026, 12, 16)

#: Push Ups at 3 x 15, 3 a week: the week's items hold Sunday's values.
PU: Item = {"id": "pu", "name": "Push Ups", "sets": 3, "reps": 15, "target": 3}
#: 12 reps on Monday and Tuesday.
MON_TUE: PlanDays = {"0": {"pu": {"reps": 12}}, "1": {"pu": {"reps": 12}}}
SQ: Item = {"id": "sq", "name": "Squats", "sets": 3, "reps": 5, "weight": 60, "target": 2}
#: As the app stores it: a timed item keeps `reps: 0` (normaliseExercise).
_PLANK = normalise_exercise(
    {"id": "pl", "name": "Plank", "sets": 3, "duration": 60, "weight": 10, "target": 2}
)
assert _PLANK is not None
PLANK: Item = _PLANK
LUNGES: Item = {
    "id": "lu",
    "name": "Walking lunges",
    "measure": "steps",
    "sets": 2,
    "reps": 20,
    "target": 2,
}
PARK_RUN: Item = {"id": "rn", "name": "Park run", "measure": "run", "reps": 0, "target": 1}


def plain(
    kind: str,
    *weeks: tuple[str, Sequence[Item], PlanDays],
    log: Log | None = None,
    counts: CountLog | None = None,
    today: date = WED,
) -> dict[str, Any]:
    """The work of a plain tracker whose weeks show these items and day values, oldest first."""
    built = [(date.fromisoformat(m), items, days) for m, items, days in weeks]
    return work_for_weeks(
        plain_activities(kind, [items for _, items, _ in built]),
        plain_weeks(built),
        today=today,
        log=log or {},
        counts=counts or {},
    )


def activity(out: Mapping[str, Any], key: str) -> dict[str, Any]:
    found: dict[str, Any] = next(a for a in out["activities"] if a["key"] == key)
    return found


def amounts(weeks: Sequence[Mapping[str, Any]]) -> list[tuple[Any, Any]]:
    return [(w["planned"], w["done"]) for w in weeks]


# --- the adapter -----------------------------------------------------------------------------


def test_a_timed_items_stored_zero_reps_is_not_reps() -> None:
    """F7: the app stores `reps: 0` beside a duration, which would make a weighted plank `work`
    at 0 kg. It drops out there, and only there."""
    assert PLANK == {
        "id": "pl",
        "name": "Plank",
        "sets": 3,
        "reps": 0,
        "duration": 60,
        "weight": 10,
        "target": 2,
    }
    assert plain_values(PLANK) == {"sets": 3, "duration": 60, "weight": 10, "target": 2}
    assert plain_values(PU) == {"sets": 3, "reps": 15, "target": 3}
    # Without a duration a 0 stays: sets alone count 0 reps, as a programme's do.
    assert plain_values({"id": "x", "name": "Sets", "sets": 3, "reps": 0, "target": 3}) == {
        "sets": 3,
        "reps": 0,
        "target": 3,
    }


def test_a_plain_week_has_each_days_own_values_and_no_programme_week() -> None:
    (week,) = plain_weeks([(date(2026, 12, 14), [PU], MON_TUE)])
    assert week.monday == date(2026, 12, 14)
    assert week.programme_weeks == ()
    assert [d.date.isoformat() for d in week.days][::6] == ["2026-12-14", "2026-12-20"]
    assert [(d.activities["pu"].values or {})["reps"] for d in week.days] == [
        12,
        12,
        15,
        15,
        15,
        15,
        15,
    ]
    assert {d.activities["pu"].state for d in week.days} == {"running"}


# --- planned and done ------------------------------------------------------------------------


def test_push_ups_changed_from_wednesday_count_from_their_day() -> None:
    """The run's case: Push Ups 3 x 12 on Monday and Tuesday and 3 x 15 from Wednesday, 3 a week,
    after a week at 3 x 12 all week. Today is Wednesday.

    Last week plans 3 x 36 = 108 reps; Monday, Wednesday and Friday are marked: 3 x 36 = 108 done.
    This week plans 3/7 x (2 x 36 + 5 x 45) = 3/7 x 297 = 127.29, so 127. Done is Monday's whole
    36, Tuesday's 2 of 3 sets of 36 (24) and Wednesday's 45 at the new reps: 105. Thursday's mark
    is after today, so it isn't counted."""
    out = plain(
        "strength",
        (LAST, [{**PU, "reps": 12}], {}),
        (THIS, [PU], MON_TUE),
        log={
            LAST: {"pu": marks(mon="great", wed="great", fri="great")},
            THIS: {"pu": marks(mon="great", tue="partial-solid", wed="great", thu="great")},
        },
        counts={THIS: {"pu": [0, 2, 0, 0, 0, 0, 0]}},
    )
    push = activity(out, "pu")
    assert (push["name"], push["measure"], push["unit"]) == ("Push Ups", "reps", "reps")
    assert push["weeks"] == [
        {"monday": LAST, "programmeWeeks": [], "planned": 108, "done": 108},
        {"monday": THIS, "programmeWeeks": [], "planned": 127, "done": 105},
    ]
    # No weight anywhere, so the total is reps (K289) and leaves nothing out.
    assert out["total"] == {"unit": "reps", "leftOut": [], "weeks": push["weeks"]}


def test_a_goal_changed_mid_week_plans_each_day_at_its_own_goal() -> None:
    """3 a week on Monday and Tuesday, 5 from Wednesday, at 3 x 15: (2 x 3 + 5 x 5) / 7 x 45 =
    199.29, so 199."""
    days: PlanDays = {"0": {"pu": {"target": 3}}, "1": {"pu": {"target": 3}}}
    out = plain("strength", (THIS, [{**PU, "target": 5}], days))
    assert amounts(activity(out, "pu")["weeks"]) == [(199, 0)]


def test_a_weighted_plank_counts_its_seconds_held() -> None:
    """F7: 10 kg for 3 x 60 s, 2 a week, counts seconds as a programme's weighted hold does
    (test_work.py's Farmer's hold): 2 x 180 = 360 s planned, a marked Monday 180 s. Not 0."""
    out = plain("strength", (THIS, [PLANK], {}), log={THIS: {"pl": marks(mon="great")}})
    plank = activity(out, "pl")
    assert (plank["measure"], plank["unit"]) == ("seconds", "s")
    assert amounts(plank["weeks"]) == [(360, 180)]
    # A hold counts no reps, so there is no total, and no weight would make it kg.
    assert out["total"] is None


def test_a_weighted_lift_counts_work_from_each_days_weight() -> None:
    """Squats 3 x 5 at 50 kg on Monday and Tuesday, 60 kg from Wednesday, 2 a week:
    2/7 x (2 x 750 + 5 x 900) = 1714.29 kg, so 1714; Tuesday marked at 750 kg."""
    days: PlanDays = {"0": {"sq": {"weight": 50}}, "1": {"sq": {"weight": 50}}}
    out = plain("strength", (THIS, [SQ], days), log={THIS: {"sq": marks(tue="great")}})
    squats = activity(out, "sq")
    assert (squats["measure"], squats["unit"]) == ("work", "kg")
    assert amounts(squats["weeks"]) == [(1714, 750)]


def test_the_total_is_kg_when_any_activity_has_weight() -> None:
    """As a programme's (W5): the total adds the weighted activities, and names the others."""
    out = plain("strength", (THIS, [PU, SQ, PLANK], {}), log={THIS: {"sq": marks(mon="great")}})
    total = out["total"]
    assert (total["unit"], total["leftOut"]) == ("kg", ["Push Ups", "Plank"])
    assert total["weeks"] == activity(out, "sq")["weeks"]


def test_the_total_is_reps_without_weight_and_names_what_it_leaves_out() -> None:
    """K289's page, "the whole tracker, in reps": Push Ups and a sets-and-reps hang are added up;
    the plank counts seconds, the lunges steps, and the park run has no chart at all."""
    hang = {"id": "hg", "name": "Hangs", "sets": 2, "reps": 5, "target": 3}
    plank = {k: v for k, v in PLANK.items() if k != "weight"}
    out = plain(
        "mobility",
        (THIS, [PU, plank, LUNGES, hang, PARK_RUN], {}),
        log={THIS: {"pu": marks(mon="great"), "hg": marks(mon="great"), "rn": marks(tue="great")}},
    )
    assert [(a["key"], a["measure"], a["unit"]) for a in out["activities"]] == [
        ("pu", "reps", "reps"),
        ("pl", "seconds", "s"),
        ("lu", "steps", "steps"),
        ("hg", "reps", "reps"),
    ]
    assert out["total"] == {
        "unit": "reps",
        "leftOut": ["Plank", "Walking lunges", "Park run"],
        "weeks": [{"monday": THIS, "programmeWeeks": [], "planned": 135 + 30, "done": 45 + 10}],
    }


def test_an_activity_has_only_the_weeks_it_is_planned_in() -> None:
    """Adding and removing an item is weekly (D2): Rows are planned last week only, Dips this week
    only. A mark on Rows this week, with no plan for it, counts nowhere. The order is this week's
    plan, then what has left it, the latest planned first."""
    rows = {"id": "rw", "name": "Rows", "sets": 2, "reps": 10, "target": 1}
    dips = {"id": "dp", "name": "Dips", "sets": 2, "reps": 8, "target": 1}
    old = {"id": "ol", "name": "Old", "sets": 1, "reps": 1, "target": 1}
    out = plain(
        "strength",
        ("2026-11-30", [old], {}),
        (LAST, [PU, rows], {}),
        (THIS, [dips, PU], {}),
        log={THIS: {"rw": marks(mon="great"), "dp": marks(mon="great")}},
    )
    assert [a["key"] for a in out["activities"]] == ["dp", "pu", "rw", "ol"]
    assert [w["monday"] for w in activity(out, "rw")["weeks"]] == [LAST]
    assert amounts(activity(out, "dp")["weeks"]) == [(16, 16)]
    assert [w["monday"] for w in out["total"]["weeks"]] == ["2026-11-30", LAST, THIS]
    assert amounts(out["total"]["weeks"]) == [(1, 0), (135 + 20, 0), (16 + 135, 16)]


def test_a_cardio_tracker_counts_distance_or_minutes_and_no_total() -> None:
    walk = {"id": "wk", "name": "Walk", "duration": 1800, "distance": 2.5, "target": 2}
    swim = {"id": "sw", "name": "Swim", "duration": 2700, "target": 1}
    out = plain("cardio", (THIS, [walk, swim], {}), log={THIS: {"wk": marks(mon="great")}})
    assert [(a["measure"], a["unit"]) for a in out["activities"]] == [
        ("distance", "km"),
        ("time", "min"),
    ]
    assert amounts(activity(out, "wk")["weeks"]) == [(5, 2.5)]
    assert amounts(activity(out, "sw")["weeks"]) == [(45, 0)]
    assert out["total"] is None


def test_a_food_tracker_has_no_work() -> None:
    nuts = {"id": "nuts", "name": "Nuts", "target": 3}
    assert plain("food", (THIS, [nuts], {}), log={THIS: {"nuts": marks(mon="great")}}) == {
        "total": None,
        "activities": [],
    }


# --- the route -------------------------------------------------------------------------------


def at(clock: Clock, day: date) -> None:
    """The clock at 12:00 UTC on `day`."""
    clock.now = int(datetime(day.year, day.month, day.day, 12, tzinfo=UTC).timestamp())


def put_plan(
    client: TestClient, tracker: str, week: str, items: list[Item], days: PlanDays | None = None
) -> None:
    body: dict[str, Any] = {"items": items, "rev": 0}
    if days is not None:
        body["days"] = days
    r = client.put(f"/api/plans/{tracker}/{week}", json=body)
    assert r.status_code == 200, r.text


def mark(
    client: TestClient, tracker: str, week: str, item: str, day: int, sets: int | None = None
) -> None:
    body: dict[str, Any] = {"mark": "great" if sets is None else "partial-solid"}
    if sets is not None:
        body["sets"] = sets
    r = client.put(f"/api/ticks/{tracker}/{week}/{item}/{day}", json=body)
    assert r.status_code == 200, r.text


def work_of(client: TestClient, tracker: str, query: str = "") -> dict[str, Any]:
    r = client.get(f"/api/trackers/{tracker}/work{query}")
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


@pytest.fixture
def alice(client: TestClient, config: Config, clock: Clock) -> TestClient:
    """Alice, signed up, on Wednesday 16 December 2026."""
    at(clock, WED)
    sign_up(client, config)
    return client


def test_the_route_gives_push_ups_their_work_day_by_day(alice: TestClient) -> None:
    """The first tracker has no start week, so its weeks start at its first plan: two of the 12
    asked for. Each series and the total come over REST as `work_for_weeks` gives them."""
    put_plan(alice, "exercise", LAST, [{**PU, "reps": 12}])
    put_plan(alice, "exercise", THIS, [PU, PLANK, PARK_RUN], MON_TUE)
    for day in (0, 2, 4):
        mark(alice, "exercise", LAST, "pu", day)
    mark(alice, "exercise", THIS, "pu", 0)
    mark(alice, "exercise", THIS, "pu", 1, sets=2)
    mark(alice, "exercise", THIS, "pu", 2)
    mark(alice, "exercise", THIS, "pl", 0)
    out = work_of(alice, "exercise")
    assert out == {
        "total": {
            "unit": "reps",
            "leftOut": ["Plank", "Park run"],
            "weeks": [
                {"monday": LAST, "programmeWeeks": [], "planned": 108, "done": 108},
                {"monday": THIS, "programmeWeeks": [], "planned": 127, "done": 105},
            ],
        },
        "activities": [
            {
                "key": "pu",
                "name": "Push Ups",
                "measure": "reps",
                "unit": "reps",
                "weeks": [
                    {"monday": LAST, "programmeWeeks": [], "planned": 108, "done": 108},
                    {"monday": THIS, "programmeWeeks": [], "planned": 127, "done": 105},
                ],
            },
            {
                "key": "pl",
                "name": "Plank",
                "measure": "seconds",
                "unit": "s",
                "weeks": [{"monday": THIS, "programmeWeeks": [], "planned": 360, "done": 180}],
            },
        ],
    }


def test_a_carried_week_plans_sundays_values_all_week(alice: TestClient, clock: Clock) -> None:
    """This week has no plan of its own: it shows last week's, at last week's Sunday values every
    day, and last week's day values stay last week's."""
    put_plan(alice, "exercise", LAST, [PU], MON_TUE)
    push = work_of(alice, "exercise")["activities"][0]["weeks"]
    assert [(w["monday"], w["planned"]) for w in push] == [(LAST, 127), (THIS, 135)]


def test_a_rest_day_changes_no_work(alice: TestClient) -> None:
    """K218: a rest day plans the week's sessions as before, and a mark on it counts."""
    put_plan(alice, "exercise", THIS, [PU])
    before = work_of(alice, "exercise")
    r = alice.put(f"/api/rest/exercise/{THIS}/1", json={"rest": True})
    assert r.status_code == 200, r.text
    assert work_of(alice, "exercise") == before
    mark(alice, "exercise", THIS, "pu", 1)
    assert amounts(work_of(alice, "exercise")["activities"][0]["weeks"]) == [(135, 45)]


def test_the_weeks_start_at_the_trackers_start_week(alice: TestClient) -> None:
    """A tracker started last week has two weeks, though its plan shows in earlier ones too; and
    `weeks` cuts the chart to the last N."""
    r = alice.post("/api/trackers", json={"name": "Gym", "kind": "strength", "week": LAST})
    gym: str = r.json()["id"]
    put_plan(alice, gym, "2026-11-02", [SQ])
    total = work_of(alice, gym)["total"]["weeks"]
    assert [w["monday"] for w in total] == [LAST, THIS]
    assert [w["monday"] for w in work_of(alice, gym, "?weeks=1")["total"]["weeks"]] == [THIS]


def test_the_default_is_twelve_weeks_and_none_to_come(alice: TestClient) -> None:
    put_plan(alice, "exercise", "2023-01-02", [PU])
    weeks = work_of(alice, "exercise")["total"]["weeks"]
    assert len(weeks) == 12
    assert (weeks[0]["monday"], weeks[-1]["monday"]) == ("2026-09-28", THIS)
    assert len(work_of(alice, "exercise", "?weeks=156")["total"]["weeks"]) == 156


def test_an_ended_trackers_weeks_end_with_its_last(alice: TestClient) -> None:
    put_plan(alice, "exercise", "2026-11-23", [PU])
    r = alice.post("/api/trackers/exercise/end", json={"week": LAST})
    assert r.status_code == 200, r.text
    weeks = work_of(alice, "exercise")["total"]["weeks"]
    assert [w["monday"] for w in weeks] == ["2026-11-23", "2026-11-30"]


def test_a_tracker_with_nothing_planned_has_no_work(alice: TestClient) -> None:
    r = alice.post("/api/trackers", json={"name": "New", "kind": "mobility"})
    assert work_of(alice, r.json()["id"]) == {"total": None, "activities": []}
    # One of the first three with no plan or mark has no week yet, though it shows its defaults.
    assert work_of(alice, "diet") == {"total": None, "activities": []}
    assert work_of(alice, "exercise") == {"total": None, "activities": []}


@pytest.mark.parametrize("weeks", ["0", "157", "-1", "x", "1.5", ""])
def test_weeks_outside_1_to_156_are_refused(alice: TestClient, weeks: str) -> None:
    r = alice.get(f"/api/trackers/exercise/work?weeks={weeks}")
    assert (r.status_code, r.json()["error"]) == (400, "invalid")


def test_an_unknown_tracker_is_not_found(alice: TestClient) -> None:
    r = alice.get("/api/trackers/nope/work")
    assert (r.status_code, r.json()["error"]) == (404, "not-found")


def test_a_programme_tracker_is_refused(client: TestClient, config: Config) -> None:
    """Its work comes with its run (`GET /api/runs/{tracker}`)."""
    tracker = started(client, config)["tracker"]["id"]
    r = client.get(f"/api/trackers/{tracker}/work")
    assert (r.status_code, r.json()["error"]) == (409, "programme-tracker")


def test_signed_out_is_refused(client: TestClient) -> None:
    r = client.get("/api/trackers/exercise/work")
    assert (r.status_code, r.json()["error"]) == (401, "auth")


# --- its size (K465) ---------------------------------------------------------------------------


def many(count: int, prefix: str = "i") -> list[Item]:
    return [{**SQ, "id": f"{prefix}{n}", "name": f"Item {n}"} for n in range(count)]


def test_a_week_holds_at_most_200_items(client: TestClient, config: Config, clock: Clock) -> None:
    clock.now = int(datetime(2026, 12, 16, 12, tzinfo=UTC).timestamp())
    sign_up(client, config)
    url = f"/api/plans/exercise/{THIS}"
    r = client.put(url, json={"items": many(MAX_PLAN_ITEMS + 1), "rev": 0})
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    r = client.put(url, json={"items": many(MAX_PLAN_ITEMS), "rev": 0})
    assert r.status_code == 200, r.text
    conn = connect(config.db_path)
    try:
        uid = conn.execute("SELECT id FROM users").fetchone()[0]
        with pytest.raises(edits.EditError, match="week: a week holds at most 200 items"):
            edits.add_item(conn, config, uid, "exercise", THIS, {"name": "Dips"})
    finally:
        conn.close()


def test_a_plan_already_over_200_can_be_saved_with_no_more_items(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock.now = int(datetime(2026, 12, 16, 12, tzinfo=UTC).timestamp())
    sign_up(client, config)
    with monkeypatch.context() as before:
        before.setattr(data, "MAX_PLAN_ITEMS", 1000)
        r = client.put(f"/api/plans/exercise/{LAST}", json={"items": many(203), "rev": 0})
        assert r.status_code == 200
    # It is copied to the next week, and shortened; it never grows, there or here.
    url = f"/api/plans/exercise/{THIS}"
    assert client.put(url, json={"items": many(204), "rev": 0}).status_code == 400
    assert client.put(url, json={"items": many(203), "rev": 0}).status_code == 200
    assert client.put(url, json={"items": many(202), "rev": 1}).status_code == 200
    assert client.put(url, json={"items": many(203), "rev": 2}).status_code == 400
    # Its chart reads the first 200, and an export goes back in whole.
    chart = client.get("/api/trackers/exercise/work").json()
    assert [a["key"] for a in chart["activities"]] == [f"i{n}" for n in range(200)]
    exported = client.get("/api/export").text
    assert post_import(client, exported).status_code == 200
    assert len(client.get("/api/state").json()["sections"]["exercise"]["plans"][THIS]) == 202


def test_a_chart_reads_each_activity_in_its_own_weeks_only(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fifty weeks of other items cost fifty weeks' work, not fifty times fifty."""
    read = 0
    real = work._activity_week

    def counted(*args: Any) -> Any:
        nonlocal read
        read += 1
        return real(*args)

    monkeypatch.setattr(work, "_activity_week", counted)
    first = date(2026, 1, 5)
    weeks: list[tuple[str, list[Item], PlanDays]] = [
        ((first + timedelta(weeks=n)).isoformat(), many(4, f"w{n}-"), {}) for n in range(50)
    ]
    out = plain("strength", *weeks)
    assert read == 50 * 4
    assert [len(a["weeks"]) for a in out["activities"]] == [1] * 200
    assert amounts(out["total"]["weeks"][:2]) == [(4 * 2 * 900, 0)] * 2


def test_a_carried_plans_days_are_held_once() -> None:
    items = many(3)
    a, b, own = plain_weeks(
        [
            (date(2026, 11, 30), items, {}),
            (date(2026, 12, 7), items, {}),
            (date(2026, 12, 14), items, {"0": {"i1": {"reps": 4}}}),
        ]
    )
    assert len({id(day.activities) for day in (*a.days, *b.days, *own.days[1:])}) == 1
    monday = own.days[0].activities
    assert monday["i1"].values == {"sets": 3, "reps": 4, "weight": 60, "target": 2}
    assert monday["i0"] is a.days[0].activities["i0"]


def test_charts_are_made_one_at_a_time(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    sign_up(client, config)
    making = most = 0

    def slow(*_: Any) -> dict[str, Any]:
        nonlocal making, most
        making += 1
        most = max(most, making)
        time.sleep(0.02)
        making -= 1
        return {"total": None, "activities": []}

    monkeypatch.setattr(data, "tracker_work", slow)
    with ThreadPoolExecutor(4) as pool:
        replies = list(pool.map(lambda _: client.get("/api/trackers/exercise/work"), range(4)))
    assert [r.json() for r in replies] == [{"total": None, "activities": []}] * 4
    assert most == 1


def test_a_waiting_chart_holds_no_worker_thread(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """More charts than the server has threads wait, and everything else still answers."""
    sign_up(client, config)
    go = threading.Event()

    def stuck(*_: Any) -> dict[str, Any]:
        assert go.wait(20)
        return {"total": None, "activities": []}

    monkeypatch.setattr(data, "tracker_work", stuck)
    monkeypatch.setattr(app, "MAX_CHARTS", 50)
    monkeypatch.setattr(app, "MAX_OWN_CHARTS", 50)
    with ThreadPoolExecutor(60) as pool:
        charts = [pool.submit(client.get, "/api/trackers/exercise/work") for _ in range(50)]
        try:
            state = pool.submit(client.get, "/api/state").result(timeout=10)
        finally:
            go.set()
        assert state.status_code == 200
        assert {chart.result().status_code for chart in charts} == {200}


@pytest.mark.parametrize(("each", "every", "made"), [(3, 50, 3), (50, 4, 4)])
def test_charts_past_the_most_that_wait_are_refused(
    client: TestClient,
    config: Config,
    monkeypatch: pytest.MonkeyPatch,
    each: int,
    every: int,
    made: int,
) -> None:
    """Each waiting request keeps a database connection open, so an account has few places, and
    everyone together has a limit. A place is free again once its chart is made."""
    sign_up(client, config)
    go = threading.Event()

    def stuck(*_: Any) -> dict[str, Any]:
        assert go.wait(20)
        return {"total": None, "activities": []}

    monkeypatch.setattr(data, "tracker_work", stuck)
    monkeypatch.setattr(app, "MAX_OWN_CHARTS", each)
    monkeypatch.setattr(app, "MAX_CHARTS", every)
    with ThreadPoolExecutor(8) as pool:
        charts = [pool.submit(client.get, "/api/trackers/exercise/work") for _ in range(8)]
        try:
            refused = [f.result() for f in islice(as_completed(charts, timeout=10), 8 - made)]
        finally:
            go.set()
        assert {r.status_code for r in refused} == {503}
        assert refused[0].json() == {"error": "busy", "retryAfter": 5}
        assert refused[0].headers["Retry-After"] == "5"
        assert sorted(f.result().status_code for f in charts) == [200] * made + [503] * (8 - made)
    assert client.get("/api/trackers/exercise/work").status_code == 200
