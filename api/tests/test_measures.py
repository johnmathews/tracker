"""Measures (docs/specs/2026-12-28-measures.md, K424 to K427): a food or a habit is yes or no, a
traffic light, or a count. The shared cases of fixtures/measures.json, which the web app runs too,
then the plan write that keeps an older tab's measures, the readers and the edits."""

import json
import sqlite3
from datetime import date
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tracker_api import (
    edits,
    insights,
    mark_values,
    plan_items,
    shapes,
    tracker_store,
    week_store,
)
from tracker_api.config import Config
from tracker_api.shapes import Item, PlanDays
from tracker_api.types import TypeId
from tracker_api.work import plain_measure

from .test_api import WEEK, post_import, sign_up
from .test_insights import add_user
from .test_mcp import agent, call, result, token, tool, uid, write, write_error, writer
from .test_plan_days import new_tracker, put, section_of

__all__ = ["agent", "token", "uid", "writer"]

CASES: dict[str, list[dict[str, Any]]] = json.loads(
    (Path(__file__).resolve().parents[2] / "fixtures" / "measures.json").read_text(encoding="utf-8")
)
NEXT = "2026-10-26"
QUOTA = 10**9
#: The conftest clock's day, in WEEK.
FRIDAY = date(2026, 10, 23)
CUPS = {"measure": "count", "perDay": 5, "unit": "cups"}
PLAIN: Item = {"id": "w", "name": "Water", "target": 7}
WATER: Item = {**PLAIN, **CUPS}
VEG: Item = {"id": "v", "name": "Vegetables", "target": 3, "measure": "light"}
FISH: Item = {"id": "f", "name": "Fish", "target": 2}


def named(cases: list[dict[str, Any]]) -> list[Any]:
    return [pytest.param(c, id=c["name"]) for c in cases]


# --- The shared cases ----------------------------------------------------------------------------


@pytest.mark.parametrize("kind", ["food", "habit"])
@pytest.mark.parametrize("case", named(CASES["normalise"]))
def test_items_normalise_as_the_apps_do(case: dict[str, Any], kind: TypeId) -> None:
    stored = plan_items.KIND_NORMALISERS[kind](case["item"])
    assert stored == case["stored"]
    # A stored item reads as itself.
    assert plan_items.KIND_NORMALISERS[kind](stored) == stored


@pytest.mark.parametrize("case", named(CASES["counted"]))
def test_a_count_counts_against_its_number_a_day(case: dict[str, Any]) -> None:
    assert mark_values.counted_sets(case["kind"], case["item"]) == case["sets"]


@pytest.mark.parametrize("case", named(CASES["counts"]))
def test_which_marks_count(case: dict[str, Any]) -> None:
    kind, log = case["kind"], {"w": case["marks"]}
    assert insights.total_for(kind, log, "w") == case["total"]
    assert [mark_values.mark_counts(kind, m) for m in case["marks"]] == case["days"]
    assert insights.day_counts(kind, [PLAIN], log) == [int(d) for d in case["days"]]
    # The goal is met by the days that count, and by no other.
    assert insights.goals_met(kind, [{**PLAIN, "target": case["total"]}], log) == 1
    past = min(7, case["total"] + 1)
    assert insights.goals_met(kind, [{**PLAIN, "target": past}], log) == int(case["total"] >= past)


# --- The rules past the shared cases -------------------------------------------------------------


def test_a_habit_starts_at_every_day_and_a_food_at_three() -> None:
    assert plan_items.normalise_habit({"id": "s", "name": "Sleep"}) == {
        "id": "s",
        "name": "Sleep",
        "target": 7,
    }
    assert plan_items.normalise_food({"id": "s", "name": "Soup"}) == {
        "id": "s",
        "name": "Soup",
        "target": 3,
    }
    for bad in (None, {}, {"id": 1, "name": "x"}, {"id": "x"}):
        assert plan_items.normalise_habit(bad) is None


@pytest.mark.parametrize("value", [None, "5", True, 2.5, float("nan")])
def test_a_number_a_day_that_is_no_whole_number_is_1(value: object) -> None:
    assert plan_items.normalise_per_day(value) == 1


def test_a_unit_cut_at_a_space_reads_as_itself() -> None:
    cut = plan_items.normalise_unit("a" * 19 + " bcd")
    assert cut == "a" * 19
    assert plan_items.normalise_unit(cut) == cut


def test_a_foods_measure_is_never_a_run() -> None:
    """The exercise's measures and these are two sets of values: a stored `run` on a food, which
    no write leaves, still counts nothing and keeps no recovery days."""
    run = {**PLAIN, "measure": "run"}
    for kind in ("food", "habit"):
        assert mark_values.counted_sets(kind, run) == 0
        assert mark_values.keeps_count(kind, run, 2) is False
        assert plain_measure(kind, run) is None
        assert plain_measure(kind, WATER) is None
    assert set(shapes.MEASURES).isdisjoint({*shapes.ANSWER_MEASURES, shapes.YES_MEASURE})
    # A count keeps up to 20, past a run's 4, and past its own number.
    assert [mark_values.keeps_count("food", WATER, n) for n in (0, 1, 20, 21)] == [
        True,
        True,
        True,
        False,
    ]
    for exercise in ("light", "count", "yes"):
        stored = plan_items.normalise_exercise({**PLAIN, "measure": exercise, "perDay": 5})
        assert stored == {**PLAIN, "reps": 0}


@pytest.mark.parametrize(
    ("fields", "problem"),
    [
        ({"measure": "steps"}, "measure must be yes, light or count"),
        ({"perDay": 5}, "only a count has per_day: set measure to count"),
        (
            {"measure": "light", "perDay": 5, "unit": "cups"},
            "only a count has per_day and unit: set measure to count",
        ),
        (
            {"measure": "count", "perDay": 21},
            "per_day must be a whole number from 1 to 20",
        ),
        (
            {"measure": "count", "perDay": True},
            "per_day must be a whole number from 1 to 20",
        ),
        ({"measure": "count", "unit": 3}, "unit must be text"),
        ({"measure": "count", "unit": "x" * 21}, "unit is over 20 characters"),
        ({"measure": "count", "unit": " 3 "}, "unit must be a word, such as cups"),
    ],
)
def test_the_strict_check_names_what_is_wrong(fields: dict[str, Any], problem: str) -> None:
    for kind in ("food", "habit"):
        checked = plan_items.strict_kind_item(kind, {**PLAIN, **fields})
        assert (checked.item, checked.problems) == (None, [problem])


# --- The plan write ------------------------------------------------------------------------------


def plan_of(client: TestClient, week: str = WEEK, tracker: str = "diet") -> Any:
    return section_of(client, tracker)["plans"].get(week)


def test_each_measure_writes_and_reads_back(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    sent = [WATER, VEG, {**FISH, "measure": "yes"}]
    assert put(client, {"items": sent, "rev": 0}, "diet").json() == {"rev": 1}
    assert plan_of(client) == [WATER, VEG, FISH]


@pytest.mark.parametrize("extra", [{}, {"perDay": 9, "unit": "mugs"}])
def test_an_older_tab_keeps_the_weeks_own_measures(
    client: TestClient, config: Config, extra: dict[str, Any]
) -> None:
    """K427: code from before measures sends the item without them. The rest of its write counts,
    and an item new to the tracker is yes or no."""
    sign_up(client, config)
    # Last week's own plan says otherwise, and isn't read.
    put(client, {"items": [{**WATER, "perDay": 2}], "rev": 0}, "diet", "2026-10-12")
    put(client, {"items": [WATER, VEG, FISH], "rev": 0}, "diet")
    sent = [
        {**PLAIN, "name": "Tap water", "target": 5, **extra},
        {k: v for k, v in VEG.items() if k != "measure"},
        FISH,
        {"id": "n", "name": "Nuts", "target": 1},
        "junk",
    ]
    assert put(client, {"items": sent, "rev": 1}, "diet").status_code == 200
    assert plan_of(client) == [
        {**WATER, "name": "Tap water", "target": 5},
        VEG,
        FISH,
        {"id": "n", "name": "Nuts", "target": 1},
    ]


def test_an_older_tab_keeps_a_carried_weeks_measures(client: TestClient, config: Config) -> None:
    """A week with no plan of its own takes them from the plan it shows: the latest earlier one,
    or, before every plan, the earliest."""
    sign_up(client, config)
    put(client, {"items": [WATER], "rev": 0}, "diet")
    for week in (NEXT, "2026-10-12"):
        assert put(client, {"items": [PLAIN], "rev": 0}, "diet", week).json() == {"rev": 1}
        assert plan_of(client, week) == [WATER]


@pytest.mark.parametrize("measure", ["yes", None, "stars"])
def test_a_sent_measure_clears_the_saved_one(
    client: TestClient, config: Config, measure: object
) -> None:
    sign_up(client, config)
    put(client, {"items": [WATER, VEG], "rev": 0}, "diet")
    sent = [{**WATER, "measure": measure}, {**VEG, "measure": measure}]
    assert put(client, {"items": sent, "rev": 1}, "diet").status_code == 200
    assert plan_of(client) == [PLAIN, {k: v for k, v in VEG.items() if k != "measure"}]


def test_the_conflict_check_compares_what_would_be_kept(client: TestClient, config: Config) -> None:
    """Two devices create the same week: an older tab's items, without measures, are the stored
    ones once kept, so its stale write is no conflict. A sent yes or no is a real difference."""
    sign_up(client, config)
    put(client, {"items": [WATER], "rev": 0}, "diet")
    assert put(client, {"items": [WATER], "rev": 0}, "diet", NEXT).json() == {"rev": 1}
    assert put(client, {"items": [PLAIN], "rev": 0}, "diet", NEXT).json() == {"rev": 1}
    differs = put(client, {"items": [{**PLAIN, "measure": "yes"}], "rev": 0}, "diet", NEXT)
    assert (differs.status_code, differs.json()["items"]) == (409, [WATER])


def test_a_number_a_day_changes_from_a_day_and_an_older_tab_keeps_it(
    client: TestClient, config: Config
) -> None:
    """`perDay` follows the day, as sets do. An older tab drops it from `days` as it does from the
    item, so its write keeps the saved days, and still sets the days' goals it knows."""
    sign_up(client, config)
    days = {"0": {"w": {"perDay": 3}}, "1": {"w": {"perDay": 3}}}
    assert put(client, {"items": [WATER], "days": days, "rev": 0}, "diet").json() == {"rev": 1}
    assert section_of(client, "diet")["days"] == {WEEK: days}
    goal = {"0": {"w": {"target": 2}}}
    assert put(client, {"items": [PLAIN], "days": goal, "rev": 1}, "diet").json() == {"rev": 2}
    kept = {"0": {"w": {"perDay": 3, "target": 2}}, "1": {"w": {"perDay": 3}}}
    assert section_of(client, "diet")["days"] == {WEEK: kept}
    # Code that knows measures clears them by sending none.
    assert put(client, {"items": [WATER], "days": {}, "rev": 2}, "diet").json() == {"rev": 3}
    assert "days" not in section_of(client, "diet")
    # A day that isn't an object is still refused by name.
    put(client, {"items": [WATER], "days": days, "rev": 3}, "diet")
    for bad in ({"0": 5}, {"0": {"w": 5}}):
        r = put(client, {"items": [PLAIN], "days": bad, "rev": 4}, "diet")
        assert (r.status_code, r.json()["error"]) == (400, "invalid")


def test_unit_and_measure_never_change_by_day(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    body = {"items": [WATER], "days": {"0": {"w": {"unit": "mugs", "measure": "light"}}}, "rev": 0}
    r = put(client, body, "diet")
    assert r.status_code == 400
    assert [e["path"] for e in r.json()["errors"]] == ["days.0.w.unit", "days.0.w.measure"]


def test_an_exercises_plan_is_stored_as_sent(client: TestClient, config: Config) -> None:
    """The keep rule is for foods and habits: an exercise sent without `measure` counts reps, as
    before, and keeps no steps from its saved item."""
    sign_up(client, config)
    lunges = {"id": "l", "name": "Lunges", "sets": 3, "reps": 20, "target": 2}
    put(client, {"items": [{**lunges, "measure": "steps"}], "rev": 0})
    assert put(client, {"items": [lunges], "rev": 1}).json() == {"rev": 2}
    assert plan_of(client, tracker="exercise") == [lunges]


def test_an_import_isnt_a_tab(client: TestClient, config: Config) -> None:
    """An item in a file with no `measure` is yes or no, whatever the account's other weeks have,
    and a file's measures and counts come in with it."""
    sign_up(client, config)
    put(client, {"items": [WATER], "rev": 0}, "diet", "2026-10-12")
    marks = ["great-solid", "partial-solid", "missed-solid", None, None, None, None]
    counts = [6, 2, 0, 0, 0, 0, 0]
    file = {
        "format": "tracker-export",
        "version": 7,
        "sections": {
            "diet": {
                "plans": {WEEK: [PLAIN], NEXT: [WATER]},
                "log": {WEEK: {"w": marks}, NEXT: {"w": marks}},
                "counts": {WEEK: {"w": counts}, NEXT: {"w": counts}},
                "planDays": {NEXT: {"0": {"w": {"perDay": 7}}}},
            }
        },
        "details": {},
    }
    assert post_import(client, file).status_code == 200
    food = section_of(client, "diet")
    assert (food["plans"][WEEK], food["plans"][NEXT]) == ([PLAIN], [WATER])
    assert food["days"] == {NEXT: {"0": {"w": {"perDay": 7}}}}
    # Only the count keeps its numbers (K200).
    assert food["counts"] == {NEXT: {"w": counts}}
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["diet"]["plans"][NEXT] == [WATER]


def test_a_tick_keeps_its_number_only_on_a_count(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    put(client, {"items": [WATER, VEG], "rev": 0}, "diet")
    for item in ("w", "v"):
        r = client.put(
            f"/api/ticks/diet/{WEEK}/{item}/2", json={"mark": "partial-solid", "sets": 3}
        )
        assert r.status_code == 200
    food = section_of(client, "diet")
    assert food["counts"] == {WEEK: {"w": [0, 0, 3, 0, 0, 0, 0]}}
    assert food["log"][WEEK]["v"][2] == "partial-solid"
    # A change of measure keeps the marks and the numbers (spec §2).
    put(client, {"items": [{**PLAIN, "measure": "yes"}, VEG], "rev": 1}, "diet")
    assert section_of(client, "diet")["log"] == food["log"]


def test_a_habit_tracker_works_as_a_foods_does(client: TestClient, config: Config) -> None:
    """K426: the new kind needs no migration, has its own daily target, a Link and an arrangement
    of its page, and no Work chart."""
    sign_up(client, config)
    tracker = new_tracker(client, "habit")
    (made,) = [t for t in client.get("/api/state").json()["trackers"] if t["id"] == tracker]
    assert (made["kind"], made["dailyTarget"]) == ("habit", 2)
    sleep = {"id": "s", "name": "Sleep", "target": 7, "measure": "count", "perDay": 8}
    read = {"id": "r", "name": "Read"}
    assert put(client, {"items": [sleep, read], "rev": 0}, tracker).status_code == 200
    assert plan_of(client, tracker=tracker) == [sleep, {**read, "target": 7}]
    tick = client.put(f"/api/ticks/{tracker}/{WEEK}/s/0", json={"mark": "great-solid", "sets": 9})
    assert tick.status_code == 200
    assert section_of(client, tracker)["counts"] == {WEEK: {"s": [9, 0, 0, 0, 0, 0, 0]}}
    work = client.get(f"/api/trackers/{tracker}/work").json()
    assert (work["total"], work["activities"]) == (None, [])
    sections = {"habit": {"order": ["notes"], "hidden": ["history"]}}
    settings = {"accent": "#30d158", "dailyPick": 3, "foodPick": 2, "itemSections": sections}
    r = client.put("/api/settings", json=settings)
    assert r.status_code == 200, r.text
    assert r.json()["itemSections"]["habit"]["hidden"] == ["history"]


# --- The readers ---------------------------------------------------------------------------------

G, P, M = "great-solid", "partial-solid", "missed-solid"


def fill(conn: sqlite3.Connection, user: int, tracker: str, items: list[Item]) -> None:
    """Three items over WEEK: a great, a yellow and a red day, then a great one."""
    saved = week_store.put_plan(conn, user, tracker, WEEK, items, 0, quota=QUOTA)
    assert isinstance(saved, week_store.PlanSaved)
    for day, mark in enumerate((G, P, M, G)):
        for item in items:
            week_store.set_tick(
                conn,
                user,
                tracker,
                WEEK,
                item["id"],
                day,
                mark,  # type: ignore[arg-type]
                quota=QUOTA,
                sets=5 if mark == G else 2,
            )


@pytest.mark.parametrize("kind", ["food", "habit"])
def test_the_readers_count_only_great_days(conn: sqlite3.Connection, kind: TypeId) -> None:
    """K425: goals, met days and their runs follow the great days; the marks stay as they are."""
    user = add_user(conn)
    tracker_store.create_tracker(conn, user, "xt", "Mine", kind, WEEK)
    fill(conn, user, "xt", [WATER, VEG, FISH])
    week = insights.week_summary(conn, user, "xt", WEEK, FRIDAY)
    assert [d["count"] for d in week["days"]] == [3, 0, 0, 3, 0, 0, 0]
    assert [d["met"] for d in week["days"]] == [True, False, False, True, False, False, False]
    assert (week["days_met"], week["goals_met"]) == (2, 1)
    water, veg, fish = week["items"]
    assert [(it["done"], it["goal_met"]) for it in (water, veg, fish)] == [
        (2, False),
        (2, False),
        (2, True),
    ]
    assert (veg["great"], veg["partial"], veg["missed"]) == (2, 1, 1)
    assert (water["measure"], water["per_day"], water["unit"]) == ("count", 5, "cups")
    assert water["counts"] == [5, 2, 2, 5, 0, 0, 0]
    assert (veg["measure"], "per_day" in veg, "counts" in veg) == ("light", False, False)
    assert "measure" not in fish
    # The finished week, read from the next: one goal of three, and the last met day ends Thursday.
    steady = insights.consistency(conn, user, "xt", 1, date(2026, 10, 25))
    assert (steady["days_met"], steady["met_day_streak"]) == (2, 0)
    later = insights.consistency(conn, user, "xt", 2, date(2026, 10, 26))
    assert (later["goals"], later["goals_met"], later["goal_week_streak"]) == (3, 1, 0)
    (history,) = insights.item_history(conn, user, "xt", "w", 1, FRIDAY)["weeks"]
    assert (history["done"], history["measure"], history["per_day"], history["unit"]) == (
        2,
        "count",
        5,
        "cups",
    )
    (goals,) = [t for t in insights.goals(conn, user, FRIDAY)["trackers"] if t["id"] == "xt"]
    assert goals["items"][0] == {
        "id": "w",
        "name": "Water",
        "target": 7,
        "measure": "count",
        "per_day": 5,
        "unit": "cups",
        "notes": "",
    }


@pytest.mark.parametrize("kind", ["strength", "mobility", "cardio"])
def test_an_exercises_numbers_are_unchanged(conn: sqlite3.Connection, kind: TypeId) -> None:
    """A yellow and a red day there were done, so every mark counts, as before K425."""
    user = add_user(conn)
    tracker_store.create_tracker(conn, user, "xt", "Mine", kind, WEEK)
    fill(conn, user, "xt", [{"id": i, "name": i, "target": 4} for i in ("a", "b", "c")])
    week = insights.week_summary(conn, user, "xt", WEEK, FRIDAY)
    assert [d["count"] for d in week["days"]] == [3, 3, 3, 3, 0, 0, 0]
    assert week["goals_met"] == 3
    assert [it["done"] for it in week["items"]] == [4, 4, 4]
    assert week["days_met"] == (None if kind == "cardio" else 4)


def test_changes_give_a_counts_number_by_day(conn: sqlite3.Connection) -> None:
    days: PlanDays = {"0": {"w": {"perDay": 3}}, "1": {"w": {"perDay": 3}}}
    assert insights.changes_of("food", WATER, days, date(2026, 10, 19)) == [
        {"from": "2026-10-19", "to": "2026-10-20", "per_day": 3},
        {"from": "2026-10-21", "to": "2026-10-25", "per_day": 5},
    ]


# --- The edits, through the MCP tools ------------------------------------------------------------


def one(edit: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in edit["item"].items() if k != "id"}


def week_days(conn: sqlite3.Connection, user: int, tracker: str = "diet") -> PlanDays:
    kind = tracker_store.tracker_kind(conn, user, tracker)
    return week_store.load_week_days(conn, user, tracker, kind, WEEK)


def test_an_agent_adds_and_changes_each_measure(
    agent: TestClient, conn: sqlite3.Connection, uid: int, writer: str
) -> None:
    tracker_store.create_tracker(conn, uid, "xh", "Habits", "habit", WEEK)
    base = {"tracker": "xh", "week": WEEK}
    added = write(
        agent,
        writer,
        "add_item",
        {**base, "name": "Water", "measure": "count", "per_day": 5, "unit": " cups "},
    )
    count = {"measure": "count", "per_day": 5, "unit": "cups"}
    assert one(added) == {"name": "Water", "times_a_week": 7, **count}
    at = {**base, "item_id": added["item"]["id"], "from_date": WEEK}

    def change(**fields: Any) -> dict[str, Any]:
        edit = write(agent, writer, "update_item", {**at, **fields})
        # What it says is what is stored.
        (item,) = week_store.load_tracked(conn, uid, "xh", WEEK)["plans"][WEEK]
        assert edits.in_words(item) == edit["item"]
        return one(edit)

    plain = {"name": "Water", "times_a_week": 7}
    # An empty unit clears it, and a rename keeps the count.
    assert change(unit="") == {**plain, "measure": "count", "per_day": 5}
    assert change(name="Tea")["per_day"] == 5
    # Yes must stick: the MCP's writes carry whole items, so no `measure` is yes or no.
    assert change(measure="yes", name="Water") == plain
    assert change(measure="light") == {**plain, "measure": "light"}
    # A new count with no number is 1 a day.
    assert change(measure="count") == {**plain, "measure": "count", "per_day": 1}
    assert change(measure="light") == {**plain, "measure": "light"}
    assert change(measure="yes") == plain


def test_a_number_a_day_counts_from_a_day(
    agent: TestClient, conn: sqlite3.Connection, uid: int, writer: str
) -> None:
    """With the measure unchanged, `per_day` changes from the day, as sets do."""
    week_store.put_plan(conn, uid, "diet", WEEK, [{**WATER, "perDay": 3}], 0, quota=QUOTA)
    args = {"tracker": "diet", "item_id": "w", "per_day": 5, "from_date": "2026-10-21"}
    out = write(agent, writer, "update_item", args)
    assert (out["item"]["per_day"], out["before"][0]["per_day"]) == (5, 3)
    assert week_days(conn, uid) == {"0": {"w": {"perDay": 3}}, "1": {"w": {"perDay": 3}}}
    # Each day's number is judged by its own target.
    for day, sets, mark in (("2026-10-19", 3, G), ("2026-10-21", 3, P), ("2026-10-22", 5, G)):
        marked = tool(
            agent, writer, "mark_day", tracker="diet", item_id="w", date=day, sets=sets, mark=None
        )
        assert marked["after"] == mark, day
    assert marked["counts"] == [3, 0, 3, 5, 0, 0, 0]


@pytest.mark.parametrize("before", [PLAIN, {**PLAIN, "measure": "light"}])
def test_a_new_measures_number_a_day_is_the_whole_weeks(
    agent: TestClient, conn: sqlite3.Connection, uid: int, writer: str, before: Item
) -> None:
    """A count of 5 from Wednesday is 5 on Monday too: Monday had no number, and a day value for
    none would read as 1. The goal, given in the same call, still counts from the day."""
    week_store.put_plan(conn, uid, "diet", WEEK, [before], 0, quota=QUOTA)
    args = {"tracker": "diet", "item_id": "w", "from_date": "2026-10-21"}
    fields = {"measure": "count", "per_day": 5, "times_a_week": 2}
    write(agent, writer, "update_item", {**args, **fields})
    assert week_days(conn, uid) == {"0": {"w": {"target": 7}}, "1": {"w": {"target": 7}}}
    write(agent, writer, "update_item", {**args, "times_a_week": 7})
    # And a count with days of its own leaves none behind once it is something else.
    write(agent, writer, "update_item", {**args, "per_day": 8})
    assert week_days(conn, uid) == {"0": {"w": {"perDay": 5}}, "1": {"w": {"perDay": 5}}}
    write(agent, writer, "update_item", {**args, "measure": "light"})
    assert week_days(conn, uid) == {}


@pytest.mark.parametrize(
    ("fields", "words"),
    [
        ({"measure": "steps"}, "measure: must be one of yes, light, count for a food"),
        ({"per_day": 5}, "item: only a count has per_day: set measure to count"),
        ({"unit": "cups"}, "item: only a count has unit: set measure to count"),
        (
            {"measure": "light", "per_day": 5, "unit": "cups"},
            "per_day: only a count has per_day and unit: set measure to count",
        ),
        ({"measure": "count", "per_day": 0}, "per_day: must be a whole number from 1 to 20"),
        ({"measure": "count", "per_day": 21}, "per_day: must be a whole number from 1 to 20"),
        ({"measure": "count", "unit": "x" * 21}, "unit: is over 20 characters"),
        ({"measure": "count", "unit": "3"}, "unit: must be a word, such as cups"),
    ],
)
def test_an_agents_wrong_measure_is_refused_by_name(
    agent: TestClient,
    conn: sqlite3.Connection,
    uid: int,
    writer: str,
    fields: dict[str, Any],
    words: str,
) -> None:
    week_store.put_plan(conn, uid, "diet", WEEK, [PLAIN], 0, quota=QUOTA)
    assert words in write_error(
        agent, writer, "add_item", {"tracker": "diet", "name": "Tea", **fields}
    )
    assert words in write_error(
        agent, writer, "update_item", {"tracker": "diet", "item_id": "w", **fields}
    )
    assert week_store.load_tracked(conn, uid, "diet", WEEK)["plans"] == {WEEK: [PLAIN]}


def test_an_exercise_takes_no_foods_measure(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    for fields, field in (
        ({"measure": "count"}, "measure"),
        ({"per_day": 5}, "per_day"),
        ({"unit": "cups"}, "unit"),
    ):
        with pytest.raises(edits.EditError) as e:
            edits.add_item(conn, config, uid, "exercise", WEEK, {"name": "Rows", **fields})
        assert e.value.field == field
    with pytest.raises(edits.EditError) as e:
        edits.add_item(conn, config, uid, "diet", WEEK, {"name": "Tea", "unit": 3})
    assert e.value.field == "unit"


@pytest.mark.parametrize(
    ("item_id", "mark", "words"),
    [
        ("f", "great", None),
        ("f", "missed-solid", None),
        ("f", "partial", "mark: Fish is yes or no, marked great or missed, or null"),
        ("v", "great-hatch", None),
        ("v", "partial-solid", None),
        ("v", "missed", None),
        ("w", "great", "sets: Water is a count, 5 cups a day: send the day's number as `sets`"),
        ("n", "missed", "sets: Naps is a count, 2 a day: send the day's number"),
        ("w", None, None),
    ],
)
def test_mark_day_takes_the_marks_the_measure_has(
    agent: TestClient,
    conn: sqlite3.Connection,
    uid: int,
    writer: str,
    item_id: str,
    mark: str | None,
    words: str | None,
) -> None:
    naps = {"id": "n", "name": "Naps", "target": 7, "measure": "count", "perDay": 2}
    week_store.put_plan(conn, uid, "diet", WEEK, [WATER, VEG, FISH, naps], 0, quota=QUOTA)
    args = {"tracker": "diet", "item_id": item_id, "mark": mark}
    if words is None:
        assert write(agent, writer, "mark_day", args)["after"] == mark
    else:
        assert words in write_error(agent, writer, "mark_day", args)


@pytest.mark.parametrize(
    ("args", "words"),
    [
        ({"item_id": "v", "sets": 2}, "sets: Vegetables is a traffic light, and only a count"),
        ({"item_id": "f", "sets": 2}, "sets: Fish is yes or no, and only a count"),
        ({"item_id": "w", "sets": 21}, "sets: must be a whole number from 1 to 20"),
        (
            {"item_id": "w", "sets": 3, "mark": "great-solid"},
            "mark: 3 of 5 cups a day is marked partial-solid, not great-solid",
        ),
        ({"item_id": "w", "recovery_days": 1}, "recovery_days: Water is not a run"),
    ],
)
def test_mark_day_refuses_a_number_the_item_cannot_take(
    agent: TestClient,
    conn: sqlite3.Connection,
    uid: int,
    writer: str,
    args: dict[str, Any],
    words: str,
) -> None:
    week_store.put_plan(conn, uid, "diet", WEEK, [WATER, VEG, FISH], 0, quota=QUOTA)
    sent = {"tracker": "diet", "mark": None, **args}
    assert words in write_error(agent, writer, "mark_day", sent)


def test_the_tools_say_what_a_measure_is(agent: TestClient, uid: int, writer: str) -> None:
    listed = {t["name"]: t for t in result(call(agent, "tools/list", token=writer))["tools"]}
    for name in ("add_item", "update_item"):
        fields = listed[name]["inputSchema"]["properties"]
        assert {"measure", "per_day", "unit"} <= set(fields), name
        assert {"yes", "light", "count"} <= set(fields["measure"]["anyOf"][0]["enum"])
    for name in ("week_summary", "weeks", "item_history", "goals"):
        assert "Without `measure` it is yes or no" in listed[name]["description"], name
    for name in ("week_summary", "weeks", "item_history"):
        assert "only a `great` day counts" in listed[name]["description"], name
    assert "`habit`" in listed["list_trackers"]["description"]
