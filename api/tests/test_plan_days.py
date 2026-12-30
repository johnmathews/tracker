"""A week's day values (`plans.days_json`): a plain tracker's change that counts from a day of the
week. The week's items hold Sunday's values, and `days` the earlier days' where they differ
(docs/api.md §3, Plans and Day values)."""

import copy
import json
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tracker_api import week_store
from tracker_api.config import Config
from tracker_api.db import connect

from .conftest import Clock
from .test_api import PASSWORD, QUOTA, WEEK, other_client, post_import, sign_up, usage

NEXT = "2026-10-26"
#: Push Ups at 3 x 15 from Wednesday: the week's items hold Sunday's values.
PU = {"id": "pu", "name": "Push Ups", "sets": 3, "reps": 15, "target": 4}
SQ = {"id": "sq", "name": "Squats", "sets": 3, "reps": 5, "weight": 60, "target": 3}
#: 12 reps on Monday and Tuesday.
MON_TUE: dict[str, Any] = {"0": {"pu": {"reps": 12}}, "1": {"pu": {"reps": 12}}}


def put(
    client: TestClient, body: dict[str, Any], section: str = "exercise", week: str = WEEK
) -> Any:
    return client.put(f"/api/plans/{section}/{week}", json=body)


def section_of(client: TestClient, section: str = "exercise") -> dict[str, Any]:
    found: dict[str, Any] = client.get("/api/state").json()["sections"][section]
    return found


def stored_days(config: Config, section: str = "exercise", week: str = WEEK) -> str | None:
    conn = connect(config.db_path)
    try:
        row = conn.execute(
            "SELECT days_json FROM plans WHERE section = ? AND week = ?", (section, week)
        ).fetchone()
        return None if row is None else row[0]
    finally:
        conn.close()


def new_tracker(client: TestClient, kind: str) -> str:
    r = client.post("/api/trackers", json={"name": kind.title(), "kind": kind})
    assert r.status_code == 201, r.text
    tracker: str = r.json()["id"]
    return tracker


# --- writing and reading -------------------------------------------------------------------------


def test_a_plan_with_day_values_reads_back_from_the_state(
    client: TestClient, config: Config
) -> None:
    """A PUT with `days`, then `GET /state`, gives the same `days`, by week, beside the plans."""
    sign_up(client, config)
    assert put(client, {"items": [PU, SQ], "days": MON_TUE, "rev": 0}).json() == {"rev": 1}
    state = client.get("/api/state").json()
    assert state["sections"]["exercise"]["plans"] == {WEEK: [PU, SQ]}
    assert state["sections"]["exercise"]["days"] == {WEEK: MON_TUE}
    assert state["sections"]["exercise"]["revs"] == {WEEK: 1}
    # The version 5 keys carry them too, as they carry the counts.
    assert state["exercise"]["days"] == {WEEK: MON_TUE}
    # A tracker with none has no `days` key, as with counts.
    assert "days" not in state["sections"]["diet"]
    assert json.loads(stored_days(config) or "null") == MON_TUE


def test_day_values_normalise_as_the_items_own_fields_do(
    client: TestClient, config: Config
) -> None:
    """Each value is rounded and clamped as the item's field is, a value equal to the item's own
    drops, and an item or day left with none drops. 0 is a day without the field. The day's item
    is read whole, so a run keeps no reps and steps no seconds on any day."""
    sign_up(client, config)
    plank = {"id": "pl", "name": "Plank", "sets": 3, "reps": 0, "duration": 60, "target": 3}
    run = {"id": "rn", "name": "Easy run", "measure": "run", "reps": 0, "target": 2}
    steps = {"id": "st", "name": "Step-ups", "measure": "steps", "sets": 2, "reps": 20, "target": 3}
    sent = {
        "0": {
            "pu": {"sets": 25, "reps": 11.5, "perSide": True},
            "sq": {"weight": 62.345, "target": 9},
        },
        "1": {"pu": {"reps": 15, "sets": 3, "perSide": False}},
        "2": {"sq": {"weight": 0, "sets": -1}, "pl": {"duration": 4000}},
        "3": {},
        "4": {"rn": {"reps": 10, "sets": 3, "target": 1}, "st": {"duration": 30, "reps": 15}},
        "5": {"pl": {"duration": 60}},
    }
    r = put(client, {"items": [PU, SQ, plank, run, steps], "days": sent, "rev": 0})
    assert r.json() == {"rev": 1}
    assert section_of(client)["days"] == {
        WEEK: {
            "0": {
                "pu": {"sets": 20, "reps": 12, "perSide": True},
                "sq": {"weight": 62.35, "target": 7},
            },
            "2": {"sq": {"sets": 0, "weight": 0}, "pl": {"duration": 3600}},
            "4": {"rn": {"target": 1}, "st": {"reps": 15}},
        }
    }


def test_each_kind_takes_its_own_day_fields(client: TestClient, config: Config) -> None:
    """Mobility as strength without weight, cardio its time, distance and goal, a food its goal."""
    sign_up(client, config)
    mobility = new_tracker(client, "mobility")
    hold = {"id": "hs", "name": "Hamstring", "sets": 2, "reps": 0, "duration": 30}
    hold |= {"perSide": True, "target": 3}
    r = put(
        client,
        {"items": [hold], "days": {"0": {"hs": {"duration": 45.4, "perSide": False}}}, "rev": 0},
        mobility,
    )
    assert r.json() == {"rev": 1}
    cardio = {"id": "run", "name": "Run", "duration": 1800, "distance": 5, "target": 2}
    days = {"1": {"run": {"distance": 4.004, "duration": 100_000}}}
    assert put(client, {"items": [cardio], "days": days, "rev": 0}, "cardio").json() == {"rev": 1}
    veg = {"id": "veg", "name": "Vegetables", "target": 7}
    days = {"2": {"veg": {"target": 5.4}}}
    assert put(client, {"items": [veg], "days": days, "rev": 0}, "diet").json() == {"rev": 1}
    sections = client.get("/api/state").json()["sections"]
    assert sections[mobility]["days"] == {WEEK: {"0": {"hs": {"duration": 45, "perSide": False}}}}
    assert sections["cardio"]["days"] == {WEEK: {"1": {"run": {"duration": 86_400, "distance": 4}}}}
    assert sections["diet"]["days"] == {WEEK: {"2": {"veg": {"target": 5}}}}


def test_a_put_without_days_keeps_the_saved_ones(client: TestClient, config: Config) -> None:
    """F9, D4: a tab on older code, or an MCP edit, sends whole weeks without `days`; the week's
    day values stay as they were."""
    sign_up(client, config)
    assert put(client, {"items": [PU, SQ], "days": MON_TUE, "rev": 0}).json() == {"rev": 1}
    # An older tab changes Squats' goal and sends no day values.
    assert put(client, {"items": [PU, SQ | {"target": 4}], "rev": 1}).json() == {"rev": 2}
    assert section_of(client)["days"] == {WEEK: MON_TUE}
    # The data layer the MCP's edits write through keeps them too.
    conn = connect(config.db_path)
    try:
        uid = conn.execute("SELECT id FROM users").fetchone()[0]
        saved = week_store.put_plan(conn, uid, "exercise", WEEK, [SQ, PU], 2, quota=QUOTA)
        assert saved == week_store.PlanSaved(3)
    finally:
        conn.close()
    assert section_of(client)["days"] == {WEEK: MON_TUE}


def test_kept_day_values_drop_one_now_equal_to_the_item(client: TestClient, config: Config) -> None:
    """Kept day values are read again against the new items: Push Ups set to 12 for the whole
    week by an older tab leaves Monday's and Tuesday's 12 nothing to differ from."""
    sign_up(client, config)
    days = {"0": {"pu": {"reps": 12}, "sq": {"weight": 55}}, "1": {"pu": {"reps": 12}}}
    assert put(client, {"items": [PU, SQ], "days": days, "rev": 0}).json() == {"rev": 1}
    assert put(client, {"items": [PU | {"reps": 12}, SQ], "rev": 1}).json() == {"rev": 2}
    assert section_of(client)["days"] == {WEEK: {"0": {"sq": {"weight": 55}}}}
    assert put(client, {"items": [PU, SQ | {"weight": 55}], "rev": 2}).json() == {"rev": 3}
    assert "days" not in section_of(client)
    assert stored_days(config) is None


def test_removing_an_item_drops_its_day_values(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    days = {"0": {"pu": {"reps": 12}, "sq": {"weight": 55}}, "1": {"pu": {"reps": 12}}}
    assert put(client, {"items": [PU, SQ], "days": days, "rev": 0}).json() == {"rev": 1}
    assert put(client, {"items": [SQ], "rev": 1}).json() == {"rev": 2}
    assert section_of(client)["days"] == {WEEK: {"0": {"sq": {"weight": 55}}}}
    # Push Ups back in the week comes back without the day values it lost.
    assert put(client, {"items": [PU, SQ], "rev": 2}).json() == {"rev": 3}
    assert section_of(client)["days"] == {WEEK: {"0": {"sq": {"weight": 55}}}}
    assert put(client, {"items": [], "rev": 3}).json() == {"rev": 4}
    assert "days" not in section_of(client)
    assert stored_days(config) is None


def test_days_sent_replace_the_saved_ones_and_empty_clears_them(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    assert put(client, {"items": [PU], "days": MON_TUE, "rev": 0}).json() == {"rev": 1}
    monday = {"0": {"pu": {"reps": 10}}}
    assert put(client, {"items": [PU], "days": monday, "rev": 1}).json() == {"rev": 2}
    assert section_of(client)["days"] == {WEEK: monday}
    assert put(client, {"items": [PU], "days": {}, "rev": 2}).json() == {"rev": 3}
    assert "days" not in section_of(client)
    assert stored_days(config) is None
    # Day values that all equal the items store nothing either.
    same = {"0": {"pu": {"reps": 15}}, "4": {}}
    assert put(client, {"items": [PU], "days": same, "rev": 3}).json() == {"rev": 4}
    assert stored_days(config) is None


# --- conflicts -----------------------------------------------------------------------------------


def test_equal_items_with_other_day_values_conflict(client: TestClient, config: Config) -> None:
    """F10: two devices both at rev 1 send the same items but different day values. The second
    gets 409 with the server's copy, `days` included; it would have lost the first one's day."""
    sign_up(client, config)
    assert put(client, {"items": [PU], "rev": 0}).json() == {"rev": 1}
    phone = {"0": {"pu": {"reps": 12}}}
    assert put(client, {"items": [PU], "days": phone, "rev": 1}).json() == {"rev": 2}
    r = put(client, {"items": [PU], "days": MON_TUE, "rev": 1})
    assert (r.status_code, r.json()) == (
        409,
        {"error": "conflict", "items": [PU], "rev": 2, "days": phone},
    )
    # The same items and the same day values are no conflict, and neither is a write that sends
    # none, as from a tab on older code: each returns the current rev and changes nothing.
    assert put(client, {"items": [PU], "days": phone, "rev": 1}).json() == {"rev": 2}
    assert put(client, {"items": [PU], "rev": 1}).json() == {"rev": 2}
    assert section_of(client)["days"] == {WEEK: phone}


def test_a_conflict_without_day_values_carries_an_empty_days(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    assert put(client, {"items": [PU], "rev": 0}).json() == {"rev": 1}
    assert put(client, {"items": [PU, SQ], "rev": 1}).json() == {"rev": 2}
    r = put(client, {"items": [PU], "days": MON_TUE, "rev": 1})
    assert (r.status_code, r.json()) == (
        409,
        {"error": "conflict", "items": [PU, SQ], "rev": 2, "days": {}},
    )


# --- refusals ------------------------------------------------------------------------------------

BAD_DAYS: list[tuple[str, object, list[str]]] = [
    ("text", "x", ["days"]),
    ("null", None, ["days"]),
    ("a list", [MON_TUE], ["days"]),
    ("Sunday", {"6": {"pu": {"reps": 12}}}, ["days.6"]),
    ("a day that isn't one", {"mon": {"pu": {"reps": 12}}}, ["days.mon"]),
    ("a day as a list", {"0": [{"pu": {"reps": 12}}]}, ["days.0"]),
    ("an item the week lacks", {"2": {"bench": {"reps": 3}}}, ["days.2.bench"]),
    ("an item's values as a number", {"2": {"pu": 12}}, ["days.2.pu"]),
    ("a name", {"2": {"pu": {"name": "Press ups"}}}, ["days.2.pu.name"]),
    ("a group", {"2": {"pu": {"group": "Upper"}}}, ["days.2.pu.group"]),
    ("a cardio field", {"2": {"pu": {"distance": 2}}}, ["days.2.pu.distance"]),
    ("a number as text", {"2": {"pu": {"reps": "12"}}}, ["days.2.pu.reps"]),
    ("true as a number", {"2": {"pu": {"sets": True}}}, ["days.2.pu.sets"]),
    ("null as a number", {"2": {"pu": {"weight": None}}}, ["days.2.pu.weight"]),
    ("a number for each side", {"2": {"pu": {"perSide": 1}}}, ["days.2.pu.perSide"]),
    ("an id the path quotes", {"2": {"push ups": {"reps": 1}}}, ['days.2["push ups"]']),
    (
        "every problem at once",
        {"6": {}, "2": {"bench": {}, "pu": {"reps": "x", "group": "Upper", "sets": 4}}},
        ["days.6", "days.2.bench", "days.2.pu.reps", "days.2.pu.group"],
    ),
]


@pytest.mark.parametrize(("name", "days", "paths"), BAD_DAYS, ids=[c[0] for c in BAD_DAYS])
def test_bad_days_get_400_naming_each_path_and_change_nothing(
    client: TestClient, config: Config, name: str, days: object, paths: list[str]
) -> None:
    sign_up(client, config)
    assert put(client, {"items": [PU], "days": MON_TUE, "rev": 0}).json() == {"rev": 1}
    before = section_of(client)
    for rev in (1, 0):  # a current rev and a stale one: the day values are checked first
        r = put(client, {"items": [PU, SQ], "days": days, "rev": rev})
        assert r.status_code == 400, r.text
        body = r.json()
        assert body["error"] == "invalid"
        assert [e["path"] for e in body["errors"]] == paths
        for e in body["errors"]:
            assert e["message"].endswith("."), e
            assert len(e["message"].split()) >= 5, e
    assert section_of(client) == before


def test_a_body_with_many_problems_names_the_first_50(client: TestClient, config: Config) -> None:
    """Found in review: one problem per bad key, uncapped, made a 1 MB body answer 10 MB. The
    answer names the first 50, enough to fix a real body by."""
    sign_up(client, config)
    days = {"0": {"pu": {f"x{i}": 1 for i in range(200)}}}
    r = put(client, {"items": [PU], "days": days, "rev": 0})
    assert r.status_code == 400, r.text
    assert len(r.json()["errors"]) == 50
    assert len(r.content) < 20_000


def test_each_kind_refuses_a_field_it_doesnt_change_by_day(
    client: TestClient, config: Config
) -> None:
    """A mobility item has no weight; cardio no sets, reps or each side; a food only its goal.
    The sentence names the fields the kind does take."""
    sign_up(client, config)
    mobility = new_tracker(client, "mobility")
    hold = {"id": "hs", "name": "Hamstring", "sets": 2, "reps": 0, "duration": 30, "target": 3}
    cases = [
        (mobility, hold, {"weight": 5}, "weight", "sets, reps, duration, perSide and target"),
        ("cardio", {"id": "run", "name": "Run", "target": 2}, {"sets": 3}, "sets", "duration"),
        ("diet", {"id": "veg", "name": "Veg", "target": 7}, {"reps": 3}, "reps", "target"),
    ]
    for section, item, values, field, names in cases:
        days = {"0": {item["id"]: values}}
        r = put(client, {"items": [item], "days": days, "rev": 0}, section)
        assert r.status_code == 400, r.text
        (error,) = r.json()["errors"]
        assert error["path"] == f"days.0.{item['id']}.{field}"
        assert names in error["message"]
        assert client.get("/api/state").json()["sections"][section]["plans"] == {}


# --- the quota -----------------------------------------------------------------------------------


def test_usage_grows_with_the_day_values(client: TestClient, config: Config) -> None:
    """F18: the day values count towards the quota as the items do: a write that would take the
    account over it is refused and changes nothing, and one that clears them always passes."""
    sign_up(client, config)
    assert put(client, {"items": [PU, SQ], "rev": 0}).json() == {"rev": 1}
    plain = usage(config)
    assert put(client, {"items": [PU, SQ], "days": MON_TUE, "rev": 1}).json() == {"rev": 2}
    stored = stored_days(config)
    assert stored is not None
    assert usage(config) == plain + len(stored.encode())
    room = usage(config)
    with other_client(replace(config, user_quota_bytes=room)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        more = {**MON_TUE, "2": {"pu": {"reps": 13}, "sq": {"weight": 57.5}}}
        r = put(c, {"items": [PU, SQ], "days": more, "rev": 2})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert usage(config) == room
        assert section_of(c)["days"] == {WEEK: MON_TUE}
        # Level and shrinking writes always pass on a full account.
        assert put(c, {"items": [PU, SQ], "days": MON_TUE, "rev": 2}).json() == {"rev": 3}
        assert put(c, {"items": [PU, SQ], "days": {}, "rev": 3}).json() == {"rev": 4}
    assert usage(config) == plain


# --- export and import ---------------------------------------------------------------------------


def alices_weeks(client: TestClient, config: Config) -> dict[str, Any]:
    """Alice's day values in two weeks of Strength, and a Food week with none."""
    sign_up(client, config)
    assert put(client, {"items": [PU, SQ], "days": MON_TUE, "rev": 0}).json() == {"rev": 1}
    later = {"4": {"pu": {"sets": 2}}}
    assert put(client, {"items": [PU], "days": later, "rev": 0}, week=NEXT).json() == {"rev": 1}
    veg = [{"id": "veg", "name": "Vegetables", "target": 7}]
    assert put(client, {"items": veg, "rev": 0}, "diet").json() == {"rev": 1}
    return {WEEK: MON_TUE, NEXT: later}


def test_export_and_import_round_trip_plan_days(client: TestClient, config: Config) -> None:
    days = alices_weeks(client, config)
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["exercise"]["planDays"] == days
    assert "planDays" not in exported["sections"]["diet"]
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, exported)
        assert r.status_code == 200, r.text
        assert r.json()["weeks"] == 3
        assert section_of(bob)["days"] == days
        assert {**bob.get("/api/export").json(), "exportedAt": ""} == {
            **exported,
            "exportedAt": "",
        }
        # The same file again adds nothing.
        assert post_import(bob, exported).json()["weeks"] == 0
        assert section_of(bob)["days"] == days


def test_an_import_over_a_week_the_account_has_keeps_the_accounts(
    client: TestClient, config: Config
) -> None:
    """A week the account has keeps its plan and its day values, none included; a week the file
    adds brings the file's."""
    alices_weeks(client, config)
    exported = client.get("/api/export").json()
    with other_client(config) as carol:
        sign_up(carol, config, "carol@example.com")
        assert put(carol, {"items": [PU], "rev": 0}).json() == {"rev": 1}
        mine = {"0": {"sq": {"weight": 50}}}
        r = put(carol, {"items": [PU, SQ], "days": mine, "rev": 0}, week=NEXT)
        assert r.json() == {"rev": 1}
        r = post_import(carol, exported)
        assert r.json()["weeks"] == 1  # Food's week
        section = section_of(carol)
        assert section["plans"] == {WEEK: [PU], NEXT: [PU, SQ]}
        assert section["days"] == {NEXT: mine}
        assert section["revs"] == {WEEK: 1, NEXT: 1}


def test_a_files_day_values_are_read_against_its_plans(client: TestClient, config: Config) -> None:
    """A file's bad day values drop rather than failing the import: a week without a plan, an
    item the week lacks, Sunday, and a value of the wrong type."""
    days = alices_weeks(client, config)
    exported = client.get("/api/export").json()
    bad = {"6": {"pu": {"reps": 1}}, "2": {"bench": {"reps": 1}, "pu": {"reps": "x"}}}
    exported["sections"]["exercise"]["planDays"] = {
        WEEK: {**MON_TUE, **bad},
        NEXT: days[NEXT],
        "2026-11-02": {"0": {"pu": {"reps": 1}}},
    }
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, exported).status_code == 200
        assert section_of(bob)["days"] == days


def test_an_import_counts_the_day_values_towards_the_quota(
    client: TestClient, config: Config
) -> None:
    alices_weeks(client, config)
    exported = client.get("/api/export").json()
    without = copy.deepcopy(exported)
    del without["sections"]["exercise"]["planDays"]
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, without).status_code == 200
        room = usage(config, 2)
    with other_client(replace(config, user_quota_bytes=room)) as dave:
        sign_up(dave, config, "dave@example.com")
        r = post_import(dave, exported)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert usage(config, 3) == 0


# --- programme trackers --------------------------------------------------------------------------


def test_a_programme_trackers_plans_never_hold_day_values(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The engine's writes leave `days_json` NULL; a plain write with day values is refused as
    any plain write is; and a file's day values on a run's tracker stay out when the run comes
    in. A run that doesn't read comes in as an ordinary tracker, with them."""
    from .test_runs_api import NEXT_MONDAY, alices_run, item, plans, rows

    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    count = "SELECT count(*), count(days_json) FROM plans WHERE section = ?"
    written, with_days = rows(config, count, tracker)[0]
    assert written > 0 and with_days == 0
    week = plans(client, tracker)[NEXT_MONDAY]
    squat = item(week, "squat")
    days = {"0": {"squat": {"target": squat["target"] % 7 + 1}}}
    r = client.put(
        f"/api/plans/{tracker}/{NEXT_MONDAY}", json={"items": week, "rev": 1, "days": days}
    )
    assert (r.status_code, r.json()) == (409, {"error": "programme-tracker"})
    assert "days" not in section_of(client, tracker)
    file = client.get("/api/export").json()
    assert "planDays" not in file["sections"][tracker]
    file["sections"][tracker]["planDays"] = {NEXT_MONDAY: days}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 1
        assert rows(config, f"{count} AND user_id = 2", tracker)[0][1] == 0
        assert "days" not in section_of(bob, tracker)
    file["runs"][0]["changes"][0]["from"] = "soon"
    with other_client(config) as dave:
        sign_up(dave, config, "dave@example.com")
        assert post_import(dave, file).json()["runs"] == 0
        assert section_of(dave, tracker)["days"] == {NEXT_MONDAY: days}


# --- reading -------------------------------------------------------------------------------------


def test_the_state_reads_day_values_against_the_items_as_stored(
    client: TestClient, config: Config
) -> None:
    """Code from before day values (a rollback) writes the items alone and leaves the column.
    Readers take what is left against the items: a value for an item gone, or one now equal to
    the item's, is not read."""
    sign_up(client, config)
    days = {"0": {"pu": {"reps": 12}, "sq": {"weight": 55}}}
    assert put(client, {"items": [PU, SQ], "days": days, "rev": 0}).json() == {"rev": 1}
    conn = connect(config.db_path)
    try:
        conn.execute("UPDATE plans SET items_json = ?", (json.dumps([SQ]),))
        assert section_of(client)["days"] == {WEEK: {"0": {"sq": {"weight": 55}}}}
        conn.execute("UPDATE plans SET items_json = ?", (json.dumps([SQ | {"weight": 55}]),))
        assert "days" not in section_of(client)
        assert "planDays" not in client.get("/api/export").json()["sections"]["exercise"]
    finally:
        conn.close()
