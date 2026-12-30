"""Programme runs over REST (docs/specs/2026-11-17-programmes.md §4 to §8, §11.2): start and
preview a run, read it, preview and apply changes with `rev`, the weeks written into `plans`, the
lock on past days, sealing, mark evidence, ending a run, and export and import."""

import asyncio
import copy
import gc
import json
import sqlite3
import threading
import time
import weakref
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor, as_completed, wait
from dataclasses import replace
from datetime import date, timedelta
from decimal import Decimal
from itertools import islice
from types import SimpleNamespace
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from httpx2 import Response

from tracker_api import (
    data,
    export_format,
    insights,
    programme_replay,
    queues,
    run_changes,
    run_store,
    store,
    transfer,
    week_store,
)
from tracker_api.app import create_app
from tracker_api.config import Config
from tracker_api.db import connect
from tracker_api.export_format import parse_export
from tracker_api.mcp_tools import TrackerAccess
from tracker_api.programme import Series

from .conftest import ORIGIN, START, Clock
from .fixtures import fixture_cases
from .test_api import other_client, post_import, sign_up
from .test_mcp import call
from .test_programmes_api import add, doc

#: The conftest clock's day, a Friday, and the Mondays around it.
TODAY = "2026-10-23"
THIS_WEEK = "2026-10-19"
NEXT_MONDAY = "2026-10-26"
SQUAT_50 = {"type": "set-value", "activity": "squat", "field": "weight", "value": 50}
#: The day the import tests run on (`alices_run`), the last day a file's run may name then, and
#: the day after that.
IMPORT_DAY = "2026-10-28"
LAST_DAY = programme_replay.latest_day(date.fromisoformat(IMPORT_DAY)).isoformat()
TOO_FAR = (date.fromisoformat(LAST_DAY) + timedelta(days=1)).isoformat()
#: The beginner programme's name, which the tracker takes.
NAME = doc()["name"]


def go_to(clock: Clock, day: str) -> None:
    """Move the clock to the same time of day on `day`."""
    clock.now = START + (date.fromisoformat(day) - date.fromisoformat(TODAY)).days * 86_400


def library(client: TestClient, name: str = "beginner-5x5") -> str:
    r = add(client, doc(name))
    assert r.status_code == 201, r.text
    programme_id: str = r.json()["id"]
    return programme_id


def start(client: TestClient, programme_id: str, **body: Any) -> Any:
    return client.post(f"/api/programmes/{programme_id}/start", json=body)


def started(
    client: TestClient,
    config: Config,
    *,
    on: str = NEXT_MONDAY,
    programme: str = "beginner-5x5",
    **body: Any,
) -> dict[str, Any]:
    """Alice, signed up, with `programme` in her library, started on `on`."""
    sign_up(client, config)
    r = start(client, library(client, programme), start=on, **body)
    assert r.status_code == 201, r.text
    made: dict[str, Any] = r.json()
    return made


def change(client: TestClient, tracker: str, body: Any, on: str, **extra: Any) -> Any:
    return client.post(f"/api/runs/{tracker}/changes", json={"change": body, "from": on, **extra})


def apply(client: TestClient, tracker: str, body: Any, on: str, **extra: Any) -> dict[str, Any]:
    """Preview a change, then confirm it with the preview's rev."""
    preview = change(client, tracker, body, on, **extra)
    assert preview.status_code == 200, preview.text
    r = change(client, tracker, body, on, preview=False, rev=preview.json()["rev"], **extra)
    assert r.status_code == 200, r.text
    applied: dict[str, Any] = r.json()
    return applied


def run_of(client: TestClient, tracker: str) -> dict[str, Any]:
    r = client.get(f"/api/runs/{tracker}")
    assert r.status_code == 200, r.text
    run: dict[str, Any] = r.json()
    return run


def rows(config: Config, sql: str, *args: object) -> list[tuple[Any, ...]]:
    conn = connect(config.db_path)
    try:
        return [tuple(r) for r in conn.execute(sql, args)]
    finally:
        conn.close()


def plans(client: TestClient, tracker: str) -> dict[str, list[dict[str, Any]]]:
    found: dict[str, list[dict[str, Any]]] = client.get("/api/state").json()["sections"][tracker][
        "plans"
    ]
    return found


def item(items: list[dict[str, Any]], key: str) -> dict[str, Any]:
    return next(i for i in items if i["id"] == key)


def week_of(run: dict[str, Any], monday: str) -> dict[str, Any]:
    found: dict[str, Any] = next(w for w in run["grid"]["weeks"] if w["monday"] == monday)
    return found


def mondays(first: str, count: int) -> list[str]:
    day = date.fromisoformat(first)
    return [(day + timedelta(weeks=i)).isoformat() for i in range(count)]


def tick(client: TestClient, tracker: str, week: str, item_id: str, day: int, mark: Any) -> Any:
    return client.put(f"/api/ticks/{tracker}/{week}/{item_id}/{day}", json={"mark": mark})


def sealed(config: Config) -> list[tuple[Any, ...]]:
    return rows(
        config,
        "SELECT date, programme_week, items_json, sealed_at FROM programme_days ORDER BY date",
    )


# --- start ---------------------------------------------------------------------------------------


def test_start_creates_a_tracker_of_the_programmes_kind_with_every_week(
    client: TestClient, config: Config
) -> None:
    made = started(client, config)
    tracker = made["tracker"]
    # From the start date's Monday; it ends after the last programme week's Sunday.
    assert tracker == {
        "id": tracker["id"],
        "name": NAME,
        "kind": "strength",
        "position": 3,
        "dailyTarget": 3,
        "startWeek": NEXT_MONDAY,
        "endWeek": "2026-12-21",
        "rev": 1,
    }
    written = plans(client, tracker["id"])
    assert sorted(written) == mondays(NEXT_MONDAY, 8)
    # Each activity is an item whose id is its key, with the week's values.
    assert written[NEXT_MONDAY][0] == {
        "id": "squat",
        "name": "Back squat",
        "sets": 5,
        "reps": 5,
        "weight": 40,
        "target": 3,
    }
    assert [i["id"] for i in written[NEXT_MONDAY]] == ["squat", "bench", "row", "deadlift", "plank"]
    assert item(written["2026-11-02"], "squat")["weight"] == 42.5
    # Week 4 is a deload.
    assert item(written["2026-11-16"], "squat") | {} == {
        "id": "squat",
        "name": "Back squat",
        "sets": 3,
        "reps": 5,
        "weight": 42.5,
        "target": 3,
    }
    # The activities' notes become the items' notes, at the run's first week (D9). The current
    # week is before it, so it reads them too, as a week before the first plan reads that plan.
    state = client.get("/api/state").json()
    assert state["details"][tracker["id"]] == {
        "squat": {"notes": "Belt from week 5."},
        "deadlift": {"notes": doc()["activities"][3]["notes"]},
    }
    assert state["detailsByWeek"][tracker["id"]] == {
        "squat": {NEXT_MONDAY: {"notes": "Belt from week 5."}},
        "deadlift": {NEXT_MONDAY: {"notes": doc()["activities"][3]["notes"]}},
    }
    run = made["run"]
    assert run["tracker"] == tracker["id"]
    assert (run["status"], run["week"], run["weeks"]) == ("upcoming", None, 8)
    assert (run["start"], run["end"], run["today"]) == (NEXT_MONDAY, "2026-12-20", TODAY)
    assert run["log"] == []
    assert run["ended"] is None
    assert run["openPause"] is None
    assert isinstance(run["rev"], str) and len(run["rev"]) == 16
    assert run["doc"] == doc()
    assert run["params"] == {"squat": 40, "rate": 5}
    assert run_of(client, tracker["id"]) == run


def test_a_run_from_today_is_in_week_1(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY, programme="minimal", params={})
    run, tracker = made["run"], made["tracker"]
    assert (run["status"], run["week"], run["weeks"]) == ("running", 1, 1)
    assert (tracker["startWeek"], tracker["endWeek"], tracker["kind"]) == (
        THIS_WEEK,
        NEXT_MONDAY,
        "strength",
    )
    # No daily target in the document reads as the kind's.
    assert tracker["dailyTarget"] == 3
    assert run["clock"]["activities"]["push-ups"] == {
        "state": "running",
        "activityWeek": 1,
        "until": None,
        "reason": None,
    }
    # The days before the start in its week are sealed at once: the run has no earlier day.
    assert [r[:2] for r in sealed(config)] == [
        ("2026-10-19", None),
        ("2026-10-20", None),
        ("2026-10-21", None),
        ("2026-10-22", None),
    ]


def test_start_takes_parameters_and_a_name(client: TestClient, config: Config) -> None:
    made = started(client, config, params={"squat": 60}, name="  Winter block  ")
    assert made["tracker"]["name"] == "Winter block"
    assert made["run"]["params"] == {"squat": 60, "rate": 5}
    assert item(plans(client, made["tracker"]["id"])[NEXT_MONDAY], "squat")["weight"] == 60


def test_a_cardio_run_has_no_daily_target(client: TestClient, config: Config) -> None:
    made = started(client, config, programme="cardio")
    assert (made["tracker"]["kind"], made["tracker"]["dailyTarget"]) == ("cardio", None)


@pytest.mark.parametrize(
    ("body", "errors"),
    [
        (
            {"start": "2026-10-22"},
            [{"path": "start", "message": "a programme starts today or later."}],
        ),
        (
            {"start": "next week"},
            [{"path": "start", "message": "give a date written YYYY-MM-DD."}],
        ),
        ({"start": 20261026}, [{"path": "start", "message": "give a date written YYYY-MM-DD."}]),
        (
            {"start": NEXT_MONDAY, "name": "  "},
            [{"path": "name", "message": "give a name of 1 to 60 characters."}],
        ),
        (
            {"start": "2026-10-01", "name": 7},
            [
                {"path": "start", "message": "a programme starts today or later."},
                {"path": "name", "message": "give a name of 1 to 60 characters."},
            ],
        ),
        (
            {"start": NEXT_MONDAY, "params": {"squat": 10, "shoe": 1}},
            [
                {"path": "params.squat", "message": "the least it can be is 20."},
                {"path": "params.shoe", "message": "the programme has no parameter called shoe."},
            ],
        ),
        (
            {"start": NEXT_MONDAY, "params": [40]},
            [{"path": "params", "message": "give the parameter values as an object."}],
        ),
    ],
)
def test_a_start_with_problems_is_400_and_writes_nothing(
    client: TestClient, config: Config, body: dict[str, Any], errors: list[dict[str, str]]
) -> None:
    sign_up(client, config)
    programme_id = library(client)
    r = start(client, programme_id, **body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid", "errors": errors})
    assert len(client.get("/api/trackers").json()["trackers"]) == 3
    assert rows(config, "SELECT count(*) FROM programme_runs") == [(0,)]
    # The preview refuses the same start; it takes no name.
    r = client.post(f"/api/programmes/{programme_id}/preview", json=body)
    errors = [e for e in errors if e["path"] != "name"]
    if errors:
        assert (r.status_code, r.json()) == (400, {"error": "invalid", "errors": errors})
    else:
        assert r.status_code == 200


def test_start_and_preview_need_a_programme_of_the_account(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    mine = library(client)
    assert start(client, "nope", start=NEXT_MONDAY).status_code == 404
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert start(bob, mine, start=NEXT_MONDAY).json() == {"error": "not-found"}
        r = bob.post(f"/api/programmes/{mine}/preview", json={})
        assert (r.status_code, r.json()) == (404, {"error": "not-found"})


def test_a_start_past_the_tracker_cap_is_409(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    sign_up(client, config)
    programme_id = library(client)
    monkeypatch.setattr(run_changes, "MAX_TRACKERS", 3)
    r = start(client, programme_id, start=NEXT_MONDAY)
    assert (r.status_code, r.json()) == (409, {"error": "too-many"})
    assert rows(config, "SELECT count(*) FROM programme_runs") == [(0,)]


def test_a_start_past_the_quota_is_413_and_writes_nothing(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    programme_id = library(client)
    tiny = create_app(replace(config, user_quota_bytes=3000), run_backups=False)
    with TestClient(tiny, base_url=ORIGIN, headers={"Origin": ORIGIN}) as small:
        small.cookies = client.cookies
        r = start(small, programme_id, start=NEXT_MONDAY)
    assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert rows(config, "SELECT count(*) FROM programme_runs") == [(0,)]
    assert rows(
        config, "SELECT count(*) FROM trackers WHERE id NOT IN ('exercise', 'cardio', 'diet')"
    ) == [(0,)]


def test_the_preview_of_a_start_writes_nothing(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    programme_id = library(client)
    r = client.post(
        f"/api/programmes/{programme_id}/preview",
        json={"start": NEXT_MONDAY, "params": {"rate": 10}},
    )
    assert r.status_code == 200, r.text
    preview = r.json()
    assert (preview["start"], preview["end"], preview["weeks"]) == (NEXT_MONDAY, "2026-12-20", 8)
    assert preview["params"] == {"squat": 40, "rate": 10}
    assert preview["endsShort"] == []
    grid = preview["grid"]
    assert [w["monday"] for w in grid["weeks"]] == mondays(NEXT_MONDAY, 8)
    assert [a["key"] for a in grid["activities"]] == ["squat", "bench", "row", "deadlift", "plank"]
    assert grid["weeks"][1]["cells"]["squat"]["values"]["weight"] == 45
    assert grid["weeks"][3]["label"] == "Deload"
    # Without a start date it previews from today.
    today = client.post(f"/api/programmes/{programme_id}/preview", json={}).json()
    assert (today["start"], today["grid"]["weeks"][0]["monday"]) == (TODAY, THIS_WEEK)
    assert len(client.get("/api/trackers").json()["trackers"]) == 3
    assert rows(config, "SELECT count(*) FROM programme_runs") == [(0,)]


def test_the_run_keeps_its_own_copy_of_the_programme(client: TestClient, config: Config) -> None:
    made = started(client, config)
    programme_id = made["run"]["programmeId"]
    record = client.get(f"/api/programmes/{programme_id}").json()
    renamed = {**record["doc"], "name": "Renamed", "dailyTarget": 2}
    assert (
        client.put(
            f"/api/programmes/{programme_id}", json={"doc": renamed, "rev": record["rev"]}
        ).status_code
        == 200
    )
    run = run_of(client, made["tracker"]["id"])
    assert (run["doc"], run["name"]) == (doc(), NAME)
    assert made["tracker"]["dailyTarget"] == 3
    client.delete(f"/api/programmes/{programme_id}", headers={"Content-Type": "application/json"})
    run = run_of(client, made["tracker"]["id"])
    assert (run["programmeId"], run["name"]) == (programme_id, NAME)


# --- reading a run -------------------------------------------------------------------------------


def test_a_run_is_read_only_from_its_own_account(client: TestClient, config: Config) -> None:
    made = started(client, config)
    assert client.get("/api/runs/exercise").json() == {"error": "not-found"}
    assert client.get("/api/runs/nope").status_code == 404
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert bob.get(f"/api/runs/{made['tracker']['id']}").status_code == 404
        r = change(bob, made["tracker"]["id"], SQUAT_50, NEXT_MONDAY)
        assert (r.status_code, r.json()) == (404, {"error": "not-found"})


def test_the_runs_routes_need_a_session(client: TestClient) -> None:
    assert client.get("/api/runs/x").status_code == 401
    assert change(client, "x", SQUAT_50, TODAY).status_code == 401
    assert client.post("/api/runs/x/end", json={}).status_code == 401
    assert client.post("/api/programmes/x/start", json={}).status_code == 401
    assert client.post("/api/programmes/x/preview", json={}).status_code == 401


def test_the_grid_has_a_cell_per_activity_and_week(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    run = made["run"]
    first = run["grid"]["weeks"][0]
    assert first["monday"] == THIS_WEEK
    assert first["programmeWeeks"] == [1]
    assert (first["current"], first["locked"]) == (True, False)
    assert [d["status"] for d in first["days"]] == ["before-start"] * 4 + ["running"] * 3
    assert first["days"][0] == {
        "date": THIS_WEEK,
        "status": "before-start",
        "programmeWeek": None,
        "sealed": True,
    }
    # Started on a Friday: the goal counts Friday to Sunday at 3, 3 x 3 / 7 rounded up (K163).
    assert first["cells"]["squat"] == {
        "state": "running",
        "activityWeek": 1,
        "values": {"target": 3, "sets": 5, "reps": 5, "weight": 40},
        "target": 2,
        "splits": {},
        "hand": {},
        "until": None,
        "reason": None,
        "marks": [None] * 7,
        "off": ["mon", "tue", "wed", "thu"],
    }
    assert run["grid"]["activities"][0] == {
        "key": "squat",
        "name": "Back squat",
        "addedOn": TODAY,
        "addedBy": None,
        "endedOn": None,
    }
    # The week view's marks come back in the cells.
    tick(client, made["tracker"]["id"], THIS_WEEK, "squat", 4, "great")
    marks = run_of(client, made["tracker"]["id"])["grid"]["weeks"][0]["cells"]["squat"]["marks"]
    assert marks == [None] * 4 + ["great", None, None]


# --- changes -------------------------------------------------------------------------------------


def test_a_preview_writes_nothing_and_an_apply_needs_its_rev(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    before = plans(client, tracker)
    r = change(client, tracker, SQUAT_50, TODAY, reason="Felt easy")
    assert r.status_code == 200, r.text
    preview = r.json()
    assert preview["preview"] is True
    # The token to confirm with: not the run's rev, which is the log's alone.
    assert len(preview["rev"]) == 16
    assert preview["rev"] != made["run"]["rev"]
    assert preview["cells"][0] == {
        "monday": THIS_WEEK,
        "key": "squat",
        "field": "weight",
        "before": 40,
        "after": 50,
        "starts": TODAY,
        "programmeWeek": 1,
    }
    assert (preview["blocking"], preview["endsShort"]) == ([], [])
    assert (preview["undoes"], preview["deletes"]) == (None, None)
    assert preview["change"] == {
        "seq": 1,
        "from": TODAY,
        "change": SQUAT_50,
        "reason": "Felt easy",
    }
    # The grid as it would be, for "Show it in the plan".
    assert preview["grid"]["weeks"][0]["cells"]["squat"]["values"]["weight"] == 50
    assert plans(client, tracker) == before
    assert run_of(client, tracker)["log"] == []
    # A confirm needs the rev.
    r = change(client, tracker, SQUAT_50, TODAY, preview=False)
    assert (r.status_code, r.json()) == (
        400,
        {
            "error": "invalid",
            "errors": [{"path": "rev", "message": "give the rev of the preview."}],
        },
    )
    # A stale rev gets the preview as it is now.
    r = change(
        client, tracker, SQUAT_50, TODAY, preview=False, rev="0000000000000000", reason="Felt easy"
    )
    assert r.status_code == 409
    assert r.json()["error"] == "conflict"
    assert r.json()["rev"] == preview["rev"]
    assert r.json()["preview"]["cells"] == preview["cells"]
    assert plans(client, tracker) == before
    clock.advance(60)
    r = change(
        client, tracker, SQUAT_50, TODAY, preview=False, rev=preview["rev"], reason="Felt easy"
    )
    assert r.status_code == 200, r.text
    applied = r.json()
    assert applied["preview"] is False
    entry = {
        "seq": 1,
        "madeAt": clock.now,
        "from": TODAY,
        "change": SQUAT_50,
        "reason": "Felt easy",
        "source": "app",
        "undoneBy": None,
        "undoable": True,
    }
    assert applied["change"] == entry
    run = applied["run"]
    assert run["log"] == [entry]
    assert run["rev"] != preview["rev"]
    written = plans(client, tracker)
    assert item(written[THIS_WEEK], "squat")["weight"] == 50
    assert item(written[NEXT_MONDAY], "squat")["weight"] == 52.5
    assert run_of(client, tracker) == run
    # The rev the change was confirmed with is stale now.
    r = change(client, tracker, SQUAT_50, TODAY, preview=False, rev=preview["rev"])
    assert r.status_code == 409


def test_the_runs_rev_alone_confirms_nothing(client: TestClient, config: Config) -> None:
    """The run's rev, which the state and the run give, is the log's: a confirm with it previews
    nothing, so it gets 409 and a preview of the change it sent (P2)."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    before = plans(client, tracker)
    rev = run_of(client, tracker)["rev"]
    assert client.get("/api/state").json()["runs"][tracker]["rev"] == rev
    r = change(client, tracker, SQUAT_50, TODAY, preview=False, rev=rev)
    assert r.status_code == 409, r.text
    refused = r.json()
    assert refused["error"] == "conflict"
    assert refused["rev"] != rev
    assert refused["rev"] == refused["preview"]["rev"]
    assert refused["preview"]["change"]["change"] == SQUAT_50
    assert plans(client, tracker) == before
    assert rows(config, "SELECT count(*) FROM run_changes") == [(0,)]
    # Its preview's rev confirms it.
    r = change(client, tracker, SQUAT_50, TODAY, preview=False, rev=refused["rev"])
    assert r.status_code == 200, r.text
    assert item(plans(client, tracker)[THIS_WEEK], "squat")["weight"] == 50


SQUAT_45 = {**SQUAT_50, "value": 45}


@pytest.mark.parametrize(
    ("confirmed", "why"),
    [
        ({"change": SQUAT_45, "from": TODAY, "reason": "Felt easy"}, "another change"),
        ({"change": SQUAT_50, "from": NEXT_MONDAY, "reason": "Felt easy"}, "another from day"),
        ({"change": SQUAT_50, "from": TODAY, "reason": "Felt hard"}, "another reason"),
        ({"change": SQUAT_50, "from": TODAY}, "no reason"),
    ],
)
def test_a_confirm_must_send_the_change_it_previewed(
    client: TestClient, config: Config, confirmed: dict[str, Any], why: str
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    before = plans(client, tracker)
    preview = change(client, tracker, SQUAT_50, TODAY, reason="Felt easy").json()
    sent = {**confirmed, "preview": False, "rev": preview["rev"]}
    r = client.post(f"/api/runs/{tracker}/changes", json=sent)
    assert r.status_code == 409, why
    refused = r.json()
    assert refused["error"] == "conflict"
    # The fresh preview is of the change sent, with the rev that confirms that one.
    assert refused["preview"]["change"] == {
        "seq": 1,
        "from": confirmed["from"],
        "change": confirmed["change"],
        "reason": confirmed.get("reason"),
    }
    assert refused["rev"] == refused["preview"]["rev"] != preview["rev"]
    assert plans(client, tracker) == before
    assert rows(config, "SELECT count(*) FROM run_changes") == [(0,)]


def test_a_confirm_must_drop_the_hand_edits_its_preview_dropped(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    edit = {"type": "edit-week", "activity": "squat", "week": 3, "field": "weight", "value": 60}
    apply(client, tracker, edit, TODAY)
    preview = change(client, tracker, SQUAT_50, TODAY).json()
    assert [b["change"] for b in preview["blocking"]] == [1]
    dropping = {**SQUAT_50, "dropHandEdits": [1]}
    r = change(client, tracker, dropping, TODAY, preview=False, rev=preview["rev"])
    assert r.status_code == 409
    assert r.json()["preview"]["change"]["change"] == dropping
    assert rows(config, "SELECT count(*) FROM run_changes") == [(1,)]
    # Previewed with the drop, it confirms.
    apply(client, tracker, dropping, TODAY)
    assert rows(config, "SELECT count(*) FROM run_changes") == [(2,)]


def test_a_hand_edit_that_is_no_number_is_400(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    for drops in ([[1]], [{"seq": 1}], ["1"]):
        r = change(client, made["tracker"]["id"], {**SQUAT_50, "dropHandEdits": drops}, TODAY)
        assert (r.status_code, r.json()) == (
            400,
            {
                "error": "invalid",
                "errors": [
                    {
                        "path": "change.dropHandEdits[0]",
                        "message": "give a hand-edit by its change number.",
                    }
                ],
            },
        ), drops


def test_a_change_dated_yesterday_is_refused(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-28")
    rev = run_of(client, tracker)["rev"]
    expected = {
        "error": "invalid",
        "errors": [{"path": "from", "message": "a change starts today or later."}],
    }
    for extra in ({}, {"preview": False, "rev": rev}):
        r = change(client, tracker, SQUAT_50, "2026-10-27", **extra)
        assert (r.status_code, r.json()) == (400, expected)
    assert run_of(client, tracker)["log"] == []
    assert rows(config, "SELECT count(*) FROM run_changes") == [(0,)]


@pytest.mark.parametrize(
    ("body", "errors"),
    [
        (
            {"change": SQUAT_50, "from": "soon"},
            [{"path": "from", "message": "give a date written YYYY-MM-DD."}],
        ),
        ({"change": SQUAT_50}, [{"path": "from", "message": "give a date written YYYY-MM-DD."}]),
        (
            {"change": SQUAT_50, "from": TODAY, "reason": 3},
            [{"path": "reason", "message": "give the reason as text."}],
        ),
        (
            {"change": SQUAT_50, "from": TODAY, "reason": "x" * 501},
            [{"path": "reason", "message": "a reason is at most 500 characters."}],
        ),
        (
            {"change": SQUAT_50, "from": TODAY, "preview": "no"},
            [{"path": "preview", "message": "give true or false."}],
        ),
        (
            {"change": SQUAT_50, "from": TODAY, "preview": False, "rev": 3},
            [{"path": "rev", "message": "give the rev of the preview."}],
        ),
        (
            {"change": [1], "from": TODAY},
            [{"path": "change", "message": "a change is a JSON object."}],
        ),
        (
            {"change": {**SQUAT_50, "value": 51}, "from": TODAY},
            [
                {
                    "path": "change.value",
                    "message": "the weight goes in steps of 2.5, so give a multiple of 2.5.",
                }
            ],
        ),
        (
            {"change": {"type": "go-to-week", "week": 9}, "from": TODAY},
            [{"path": "change.week", "message": "give a week from 1 to 8."}],
        ),
    ],
)
def test_a_change_with_problems_is_400(
    client: TestClient, config: Config, body: dict[str, Any], errors: list[dict[str, str]]
) -> None:
    made = started(client, config, on=TODAY)
    r = client.post(f"/api/runs/{made['tracker']['id']}/changes", json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid", "errors": errors})
    assert rows(config, "SELECT count(*) FROM run_changes") == [(0,)]


def test_an_apply_rewrites_this_week_and_later_and_never_an_earlier_one(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-11-04")
    earlier = rows(config, "SELECT week, items_json, rev FROM plans WHERE week = ?", NEXT_MONDAY)
    body = {"type": "set-value", "activity": "squat", "field": "weight", "value": 60}
    run = apply(client, tracker, body, "2026-11-04")["run"]
    assert rows(config, "SELECT week, items_json, rev FROM plans WHERE week = ?", NEXT_MONDAY) == (
        earlier
    )
    written = plans(client, tracker)
    # This week's row takes Sunday's values; its first days keep theirs in the grid.
    assert item(written["2026-11-02"], "squat")["weight"] == 60
    assert item(written["2026-11-09"], "squat")["weight"] == 62.5
    this_week = week_of(run, "2026-11-02")
    assert this_week["cells"]["squat"]["splits"] == {
        "weight": [{"from": "2026-11-02", "value": 42.5}, {"from": "2026-11-04", "value": 60}]
    }
    assert [d["sealed"] for d in this_week["days"]] == [True, True] + [False] * 5
    assert (this_week["current"], this_week["locked"]) == (True, False)
    assert (week_of(run, NEXT_MONDAY)["current"], week_of(run, NEXT_MONDAY)["locked"]) == (
        False,
        True,
    )


def test_a_pause_moves_the_end_and_the_state_says_paused(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    assert made["tracker"]["endWeek"] == "2026-12-14"
    run = apply(client, tracker, {"type": "pause-programme", "weeks": 2}, TODAY, reason="Flu")[
        "run"
    ]
    assert (run["status"], run["end"]) == ("paused", "2026-12-27")
    tracker_now = next(
        t for t in client.get("/api/trackers").json()["trackers"] if t["id"] == tracker
    )
    assert (tracker_now["endWeek"], tracker_now["rev"]) == ("2026-12-28", 2)
    state = client.get("/api/state").json()
    assert state["today"] == TODAY
    assert state["runs"] == {
        tracker: {
            "programmeId": made["run"]["programmeId"],
            "name": NAME,
            "status": "paused",
            "week": 1,
            "weeks": 8,
            "start": TODAY,
            "end": "2026-12-27",
            "pausedUntil": "2026-11-06",
            "pausedSince": TODAY,
            "pauseReason": "Flu",
            "rev": run["rev"],
        }
    }
    # Paused weeks are written as paused: each item's goal is 0.
    assert {i["target"] for i in plans(client, tracker)[NEXT_MONDAY]} == {0}


def test_the_state_says_since_when_and_why_a_run_is_paused(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The Running list reads "Paused since Mon 7 Dec. A cold." (§8.8): the summary carries the
    day the pause began and its reason, and neither while the run is running."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    summary = client.get("/api/state").json()["runs"][tracker]
    assert (summary["pausedSince"], summary["pauseReason"]) == (None, None)
    apply(client, tracker, {"type": "pause-programme"}, NEXT_MONDAY, reason="A cold")
    # Paused from Monday: not yet on Friday.
    summary = client.get("/api/state").json()["runs"][tracker]
    assert (summary["status"], summary["pausedSince"], summary["pauseReason"]) == (
        "running",
        None,
        None,
    )
    # Days later, the pause still began on Monday.
    go_to(clock, "2026-10-28")
    summary = client.get("/api/state").json()["runs"][tracker]
    assert (summary["status"], summary["pausedSince"], summary["pauseReason"]) == (
        "paused",
        NEXT_MONDAY,
        "A cold",
    )
    # A pause with no reason says none.
    other = started_again(client)
    apply(client, other, {"type": "pause-programme", "weeks": 1}, "2026-10-28")
    summary = client.get("/api/state").json()["runs"][other]
    assert (summary["pausedSince"], summary["pauseReason"], summary["pausedUntil"]) == (
        "2026-10-28",
        None,
        "2026-11-04",
    )


def replays(monkeypatch: pytest.MonkeyPatch) -> list[date]:
    """The start of each run replayed from here on."""
    seen: list[date] = []
    real = programme_replay.replay

    def replay(run: Any, *args: Any, **kwargs: Any) -> Any:
        seen.append(run.start)
        return real(run, *args, **kwargs)

    monkeypatch.setattr(run_store, "replay", replay)
    return seen


def on_day(clock: Clock, day: str) -> store.When:
    """The day as the state reads it, weeks past the end of a sign-in."""
    go_to(clock, day)
    return store.When(clock.now, ZoneInfo("Europe/Amsterdam"))


def summary_on(config: Config, tracker: str, when: store.When) -> dict[str, Any]:
    conn = connect(config.db_path)
    try:
        uid = conn.execute("SELECT user_id FROM trackers WHERE id = ?", (tracker,)).fetchone()[0]
        summary: dict[str, Any] = data.state(conn, uid, when)["runs"][tracker]
        return summary
    finally:
        conn.close()


def test_the_state_replays_a_finished_run_once(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A finished run reads the same every day, so its summary is kept, and each read of the state
    replays only the runs still going. Its days are all sealed first."""
    old = started(client, config, on=TODAY)["tracker"]["id"]
    programme_id = client.get("/api/programmes").json()["programmes"][0]["id"]
    assert start(client, programme_id, start="2026-12-14").status_code == 201
    seen = replays(monkeypatch)
    first = summary_on(config, old, on_day(clock, "2026-12-20"))
    assert (first["status"], first["week"], first["end"]) == ("ended", None, "2026-12-13")
    assert date(2026, 10, 23) in seen
    days = "SELECT max(date) FROM programme_days WHERE tracker_id = ?"
    assert rows(config, days, old) == [("2026-12-13",)]
    seen.clear()
    assert summary_on(config, old, on_day(clock, "2026-12-20")) == first
    assert summary_on(config, old, on_day(clock, "2026-12-21")) == first
    assert set(seen) == {date(2026, 12, 14)}


def test_a_finished_runs_summary_follows_a_change_to_it(
    client: TestClient, config: Config, clock: Clock
) -> None:
    tracker = started(client, config, on=TODAY)["tracker"]["id"]
    when = on_day(clock, "2026-10-28")
    end_from(client, tracker)
    assert summary_on(config, tracker, when)["status"] == "ended"
    ended = summary_on(config, tracker, when)
    preview = reopen(client, tracker).json()
    assert reopen(client, tracker, preview=False, rev=preview["rev"]).status_code == 200
    again = summary_on(config, tracker, when)
    assert again["status"] != "ended"
    assert again["rev"] != ended["rev"]


def test_a_kept_summary_is_not_read_before_the_day_it_was_made(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """A clock put right, or a server time zone further west: the run hasn't ended yet."""
    tracker = started(client, config, on=TODAY)["tracker"]["id"]
    assert summary_on(config, tracker, on_day(clock, "2026-12-14"))["status"] == "ended"
    before = summary_on(config, tracker, on_day(clock, "2026-12-13"))
    assert (before["status"], before["week"]) == ("running", 8)


@pytest.mark.parametrize(
    "kept", ["", "[]", "{}", '{"format": 0, "rev": 1, "on": "2026-10-23", "run": {}}']
)
def test_a_kept_summary_of_another_form_is_made_again(
    client: TestClient, config: Config, clock: Clock, kept: str
) -> None:
    tracker = started(client, config, on=TODAY)["tracker"]["id"]
    when = on_day(clock, "2026-12-20")
    first = summary_on(config, tracker, when)
    conn = connect(config.db_path)
    try:
        conn.execute("UPDATE programme_runs SET summary_json = ?", (kept,))
    finally:
        conn.close()
    assert summary_on(config, tracker, when) == first
    assert rows(config, "SELECT summary_json FROM programme_runs") != [(kept,)]


def test_the_state_still_answers_when_a_summary_cant_be_kept(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """Keeping it only saves time: a full disk must not cost the person their week."""
    tracker = started(client, config, on=TODAY)["tracker"]["id"]
    when = on_day(clock, "2026-12-20")
    conn = connect(config.db_path)
    try:
        uid = conn.execute("SELECT user_id FROM trackers WHERE id = ?", (tracker,)).fetchone()[0]
        first = data.state(conn, uid, when)["runs"]
        conn.execute("UPDATE programme_runs SET summary_json = NULL")
        conn.execute("PRAGMA query_only = ON")
        assert data.state(conn, uid, when)["runs"] == first
    finally:
        conn.close()


def started_again(client: TestClient) -> str:
    """A second run of the beginner programme for the signed-in account, started today."""
    programme_id = client.get("/api/programmes").json()["programmes"][0]["id"]
    r = start(client, programme_id, start=client.get("/api/state").json()["today"])
    assert r.status_code == 201, r.text
    tracker: str = r.json()["tracker"]["id"]
    return tracker


def test_an_open_ended_pause_leaves_the_tracker_open(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    run = apply(client, tracker, {"type": "pause-programme"}, TODAY)["run"]
    assert (run["status"], run["end"]) == ("paused", None)
    assert run["openPause"] == {"since": TODAY, "programmeWeek": 1, "reason": None}
    assert len(run["grid"]["whenResumed"]) == 8
    ended = next(t for t in client.get("/api/trackers").json()["trackers"] if t["id"] == tracker)
    assert ended["endWeek"] is None
    # Resumed, it ends again.
    run = apply(client, tracker, {"type": "resume-programme"}, "2026-10-26")["run"]
    assert run["end"] == "2026-12-20"
    resumed = next(t for t in client.get("/api/trackers").json()["trackers"] if t["id"] == tracker)
    assert resumed["endWeek"] == "2026-12-21"


def test_a_skip_forward_drops_the_weeks_past_the_new_end(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    assert len(plans(client, tracker)) == 8
    run = apply(client, tracker, {"type": "go-to-week", "week": 7}, NEXT_MONDAY)["run"]
    assert run["end"] == "2026-11-08"
    assert sorted(plans(client, tracker)) == [THIS_WEEK, NEXT_MONDAY, "2026-11-02"]
    ended = next(t for t in client.get("/api/trackers").json()["trackers"] if t["id"] == tracker)
    assert ended["endWeek"] == "2026-11-09"


def test_undo_reverses_a_change(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    before = plans(client, tracker)
    apply(client, tracker, SQUAT_50, NEXT_MONDAY)
    assert plans(client, tracker) != before
    preview = change(client, tracker, {"type": "undo", "change": 1}, TODAY).json()
    assert preview["undoes"] == 1
    run = apply(client, tracker, {"type": "undo", "change": 1}, TODAY)["run"]
    assert plans(client, tracker) == before
    assert [(e["seq"], e["undoneBy"], e["undoable"]) for e in run["log"]] == [
        (2, None, False),
        (1, 2, False),
    ]


def test_ending_an_activity_with_no_days_takes_it_out_and_undo_brings_its_notes_back(
    client: TestClient, config: Config
) -> None:
    """The activity leaves the plan and the overview. Its notes, link and recommended days stay
    stored, week by week, where nothing shows them, so Undo gives back all that was typed."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    later = {"details": {"notes": "Mine."}, "rev": 0}
    assert client.put(f"/api/details/{tracker}/squat/2026-11-02", json=later).json() == {"rev": 1}
    before = client.get("/api/state").json()
    assert before["detailsByWeek"][tracker]["squat"]["2026-11-02"] == {"notes": "Mine."}
    body = {"type": "end-activity", "activity": "squat"}
    assert change(client, tracker, body, NEXT_MONDAY).json()["deletes"] == "squat"
    run = apply(client, tracker, body, NEXT_MONDAY)["run"]
    assert all("squat" not in [i["id"] for i in items] for items in plans(client, tracker).values())
    assert "squat" not in [a["key"] for a in run["grid"]["activities"]]
    assert run["log"][0]["undoable"] is True
    apply(client, tracker, {"type": "undo", "change": 1}, NEXT_MONDAY)
    after = client.get("/api/state").json()
    assert after["sections"][tracker]["plans"] == before["sections"][tracker]["plans"]
    for part in ("detailsByWeek", "detailRevsByWeek"):
        assert after[part][tracker] == before[part][tracker]


CURL = {"key": "curl", "name": "Curl", "sets": 3, "reps": 10}


@pytest.mark.parametrize("notes", ["Second.", None])
def test_an_activity_added_again_after_an_undo_has_the_new_adds_notes(
    client: TestClient, config: Config, notes: str | None
) -> None:
    """An add, its undo, and an add under the same key: the item reads what the second add sent,
    nothing when it sent none. The revision goes on from the old rows', so a device that still
    holds the first add's note conflicts instead of writing over the second's."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    first = {"type": "add-activity", "activity": {**CURL, "notes": "First."}}
    apply(client, tracker, first, NEXT_MONDAY)
    url = f"/api/details/{tracker}/curl"
    mine = {"details": {"notes": "Mine."}, "rev": 0}
    assert client.put(f"{url}/2026-11-09", json=mine).json() == {"rev": 1}
    apply(client, tracker, {"type": "undo", "change": 1}, TODAY)
    activity = CURL if notes is None else {**CURL, "notes": notes}
    apply(client, tracker, {"type": "add-activity", "activity": activity}, NEXT_MONDAY)
    rows_now = client.get("/api/state").json()["detailsByWeek"][tracker].get("curl", {})
    assert rows_now == ({} if notes is None else {NEXT_MONDAY: {"notes": notes}})
    stale = {"details": {"notes": "First, edited."}, "rev": 1}
    assert client.put(f"{url}/{NEXT_MONDAY}", json=stale).status_code == 409


def test_an_added_activity_gets_its_item_and_notes(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    curl = {
        "key": "curl",
        "name": "Curl",
        "notes": "Slow.",
        "link": "https://example.com/curl",
        "recommendedDays": ["sat", "wed"],
        "target": 2,
        "sets": 3,
        "reps": 10,
        "weight": {"start": 10, "add": 1},
    }
    apply(client, tracker, {"type": "add-activity", "activity": curl}, NEXT_MONDAY)
    written = plans(client, tracker)
    assert "curl" not in [i["id"] for i in written[THIS_WEEK]]
    assert item(written[NEXT_MONDAY], "curl") == {
        "id": "curl",
        "name": "Curl",
        "sets": 3,
        "reps": 10,
        "weight": 10,
        "target": 2,
    }
    assert item(written["2026-11-02"], "curl")["weight"] == 11
    # Its notes, link and recommended days (K415, in week order) go in at the change's first
    # week (D9), which and every later week read.
    state = client.get("/api/state").json()
    curl_details = {
        "notes": "Slow.",
        "fields": {"link": "https://example.com/curl"},
        "recommendedDays": ["wed", "sat"],
    }
    assert state["detailsByWeek"][tracker]["curl"] == {NEXT_MONDAY: curl_details}
    assert state["details"][tracker]["curl"] == curl_details


def test_a_change_past_the_quota_is_413_and_writes_nothing(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    curl = {"key": "curl", "name": "Curl " + "x" * 60, "sets": 3, "reps": 10}
    body = {"type": "add-activity", "activity": curl}
    rev = change(client, tracker, body, TODAY).json()["rev"]
    conn = connect(config.db_path)
    try:
        used = store.usage(conn, rows(config, "SELECT id FROM users")[0][0])
    finally:
        conn.close()
    before = plans(client, tracker)
    tiny = create_app(replace(config, user_quota_bytes=used), run_backups=False)
    with TestClient(tiny, base_url=ORIGIN, headers={"Origin": ORIGIN}) as small:
        small.cookies = client.cookies
        r = change(small, tracker, body, TODAY, preview=False, rev=rev)
    assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert plans(client, tracker) == before
    assert rows(config, "SELECT count(*) FROM run_changes") == [(0,)]


def test_the_runs_tables_count_towards_the_quota(client: TestClient, config: Config) -> None:
    """A run's copy of its programme and its parameters, its log, its sealed days and its mark
    events count: their JSON and text as stored, plus RUN_ROW_BYTES a row."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    uid = rows(config, "SELECT id FROM users")[0][0]
    conn = connect(config.db_path)
    try:

        def grows(sql: str, *args: object) -> int:
            before = store.usage(conn, uid)
            conn.execute(sql, args)
            return store.usage(conn, uid) - before

        (params,) = conn.execute("SELECT params_json FROM programme_runs").fetchone()
        assert grows(
            "UPDATE programme_runs SET doc_json = doc_json || 'é', params_json = '{}'"
            " WHERE tracker_id = ?",
            tracker,
        ) == 2 + 2 - len(params)
        added = grows(
            "INSERT INTO run_changes (user_id, tracker_id, seq, made_at, from_date, change_json,"
            " reason, source) VALUES (?, ?, 9, 0, ?, '{\"type\":\"x\"}', 'Knée', 'app')",
            uid,
            tracker,
            TODAY,
        )
        assert added == len('{"type":"x"}') + len("Knée".encode()) + store.RUN_ROW_BYTES
        added = grows(
            "INSERT INTO programme_days (user_id, tracker_id, date, items_json, sealed_at)"
            " VALUES (?, ?, '2026-10-24', '{\"d\":1}', 0)",
            uid,
            tracker,
        )
        assert added == len('{"d":1}') + store.RUN_ROW_BYTES
        added = grows(
            "INSERT INTO mark_events"
            " (user_id, tracker_id, date, item_id, mark, entered_at, source, late)"
            " VALUES (?, ?, ?, 'squat', 'great', 0, 'app', 0)",
            uid,
            tracker,
            TODAY,
        )
        assert added == store.RUN_ROW_BYTES
        # The whole account: every table's bytes, and a row allowance for each run row too.
        rows_of = {
            table: conn.execute(
                f"SELECT count(*) FROM {table} WHERE user_id = ?",  # noqa: S608
                (uid,),
            ).fetchone()[0]
            for table in (
                *("programme_runs", "run_changes", "programme_days", "mark_events"),
                *("ticks", "plans", "item_details"),
            )
        }
        others = store.TICK_BYTES * rows_of.pop("ticks") + store.PLAN_BYTES * rows_of.pop("plans")
        others += store.DETAILS_BYTES * rows_of.pop("item_details")
        text = conn.execute(
            "SELECT (SELECT sum(length(CAST(items_json AS BLOB))) FROM plans WHERE user_id = :u)"
            " + (SELECT sum(length(CAST(details_json AS BLOB))) FROM item_details"
            "  WHERE user_id = :u)"
            " + (SELECT sum(length(CAST(doc_json AS BLOB))) FROM programmes WHERE user_id = :u)"
            " + (SELECT sum(length(CAST(doc_json AS BLOB)) + length(CAST(params_json AS BLOB)))"
            "  FROM programme_runs WHERE user_id = :u)"
            " + (SELECT sum(length(CAST(change_json AS BLOB)) + length(CAST(reason AS BLOB)))"
            "  FROM run_changes WHERE user_id = :u)"
            " + (SELECT sum(length(CAST(items_json AS BLOB))) FROM programme_days"
            "  WHERE user_id = :u)",
            {"u": uid},
        ).fetchone()[0]
        assert store.usage(conn, uid) == text + others + (
            store.RUN_ROW_BYTES * sum(rows_of.values())
        )
    finally:
        conn.rollback()
        conn.close()


def test_a_full_account_refuses_a_change_but_takes_marks_and_seals(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The evidence fills the account like any data (§8), but only a start, a change or a library
    save is refused for it: marks and sealing never are (P1)."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    assert tick(client, tracker, THIS_WEEK, "squat", 4, "great").status_code == 200
    # A change the same size as the plans it rewrites: only the log grows.
    apply(client, tracker, SQUAT_50, TODAY)
    rev = change(client, tracker, SQUAT_45, TODAY).json()["rev"]
    conn = connect(config.db_path)
    try:
        used = store.usage(conn, rows(config, "SELECT id FROM users")[0][0])
    finally:
        conn.close()
    full = create_app(replace(config, user_quota_bytes=used), run_backups=False)
    with TestClient(full, base_url=ORIGIN, headers={"Origin": ORIGIN}) as small:
        small.cookies = client.cookies
        r = change(small, tracker, SQUAT_45, TODAY, preview=False, rev=rev)
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert rows(config, "SELECT count(*) FROM run_changes") == [(1,)]
        # A mark today still goes in, with its evidence.
        assert tick(small, tracker, THIS_WEEK, "squat", 4, "partial").status_code == 200
        assert tick(small, tracker, THIS_WEEK, "squat", 4, None).status_code == 200
        assert rows(config, "SELECT count(*) FROM mark_events") == [(3,)]
        # Tomorrow's first read seals today.
        days = len(sealed(config))
        go_to(clock, "2026-10-24")
        assert small.get(f"/api/runs/{tracker}").status_code == 200
        assert len(sealed(config)) == days + 1


# --- the lock and the evidence -----------------------------------------------------------------


def test_marks_on_a_programme_tracker_follow_the_lock(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-28")
    # Two days back is locked, and so is any earlier day.
    r = tick(client, tracker, NEXT_MONDAY, "squat", 0, "great")
    assert (r.status_code, r.json()) == (409, {"error": "locked-day", "date": NEXT_MONDAY})
    assert tick(client, tracker, THIS_WEEK, "squat", 6, "great").status_code == 409
    # Yesterday is open for one day, and recorded as late.
    r = tick(client, tracker, NEXT_MONDAY, "squat", 1, "great")
    assert r.status_code == 200, r.text
    assert r.json()["days"] == [None, "great", None, None, None, None, None]
    assert tick(client, tracker, NEXT_MONDAY, "bench", 2, "partial-solid").status_code == 200
    assert tick(client, tracker, NEXT_MONDAY, "squat", 1, None).status_code == 200
    assert tick(client, tracker, NEXT_MONDAY, "row", 3, "missed").status_code == 200
    events = rows(
        config,
        "SELECT date, item_id, mark, entered_at, source, late FROM mark_events ORDER BY id",
    )
    assert events == [
        ("2026-10-27", "squat", "great", clock.now, "app", 1),
        ("2026-10-28", "bench", "partial-solid", clock.now, "app", 0),
        ("2026-10-27", "squat", None, clock.now, "app", 1),
        ("2026-10-29", "row", "missed", clock.now, "app", 0),
    ]
    log = client.get("/api/state").json()["sections"][tracker]["log"]
    assert log[NEXT_MONDAY]["squat"][0] is None
    assert log[NEXT_MONDAY]["bench"][2] == "partial-solid"


def test_the_data_layer_refuses_a_mark_on_a_run_without_today(
    client: TestClient, config: Config
) -> None:
    """A caller that doesn't say what day it is can't mark a programme tracker: the lock fails
    closed. An ordinary tracker needs no day."""
    made = started(client, config, on=TODAY)
    uid = rows(config, "SELECT id FROM users")[0][0]
    conn = connect(config.db_path)
    try:
        with pytest.raises(store.LockedDay):
            week_store.set_tick(
                conn, uid, made["tracker"]["id"], THIS_WEEK, "squat", 4, "great", quota=10**9
            )
        tick = week_store.set_tick(
            conn, uid, "exercise", "2020-01-06", "pu", 0, "great", quota=10**9
        )
        assert tick.days[0] == "great"
        # A connection names itself as the source.
        when = store.When(now=START, zone=config.timezone)
        week_store.set_tick(
            conn,
            uid,
            made["tracker"]["id"],
            THIS_WEEK,
            "squat",
            4,
            "great",
            quota=10**9,
            when=when,
            source="Claude",
        )
    finally:
        conn.close()
    assert rows(config, "SELECT item_id, source, late FROM mark_events") == [("squat", "Claude", 0)]


def test_a_mark_with_a_week_that_is_no_date_is_400(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    r = tick(client, made["tracker"]["id"], "2026-13-45", "squat", 0, "great")
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})


def test_sealing_copies_each_day_up_to_yesterday_once(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    assert sealed(config) == []
    go_to(clock, "2026-11-04")
    client.get("/api/state")
    days = sealed(config)
    expected_weeks = [1] * 7 + [2, 2]
    assert [(d, w) for d, w, _, _ in days] == list(
        zip(
            [(date(2026, 10, 26) + timedelta(days=i)).isoformat() for i in range(9)],
            expected_weeks,
            strict=True,
        )
    )
    assert {r[3] for r in days} == {clock.now}
    monday = json.loads(days[0][2])
    assert monday["activities"]["squat"]["values"]["weight"] == 40
    assert monday["activities"]["squat"]["activityWeek"] == 1
    # A second read the same day seals nothing more.
    clock.advance(60)
    run_of(client, made["tracker"]["id"])
    assert sealed(config) == days
    # The next day's first read seals one more.
    go_to(clock, "2026-11-05")
    run_of(client, made["tracker"]["id"])
    assert [r[0] for r in sealed(config)][-1] == "2026-11-04"


def test_a_sealed_day_is_unchanged_by_a_later_change_and_an_engine_edit(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """P1: seal, change the run, then change the engine itself; the sealed days read the same."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-11-04")
    before = run_of(client, tracker)
    days = sealed(config)
    first_week = week_of(before, NEXT_MONDAY)
    old_plan = rows(config, "SELECT items_json, rev FROM plans WHERE week = ?", NEXT_MONDAY)
    # A later change.
    body = {"type": "set-value", "activity": "squat", "field": "weight", "value": 60}
    after_change = apply(client, tracker, body, "2026-11-04")["run"]
    assert sealed(config) == days
    assert week_of(after_change, NEXT_MONDAY) == first_week
    # An engine edit: every computed value moves up a step. (It stays within each field's range:
    # loading a run checks its weeks against the item's limits.)
    real = Series.value

    def edited(self: Series, week: int, override: Any = None) -> Decimal:
        return real(self, week, override) + self.step

    monkeypatch.setattr(Series, "value", edited)
    after_edit = run_of(client, tracker)
    assert week_of(after_edit, NEXT_MONDAY) == first_week
    assert sealed(config) == days
    current = week_of(after_edit, "2026-11-02")["cells"]["squat"]["splits"]["weight"]
    # Monday and Tuesday are sealed at 42.5; the edit reaches only the days still to come.
    assert current[0] == {"from": "2026-11-02", "value": 42.5}
    assert current[1] == {"from": "2026-11-04", "value": 62.5}
    assert rows(config, "SELECT items_json, rev FROM plans WHERE week = ?", NEXT_MONDAY) == old_plan


def test_a_stored_run_loads_after_an_engine_edit_past_the_items_limits(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A run that was valid when stored always loads: an engine edit that takes its values past
    an item's limits (here every weight past MAX_WEIGHT) breaks neither the state, nor the run,
    nor sealing, nor the export. The range check is for what is about to be stored."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-11-04")
    real = Series.value

    def edited(self: Series, week: int, override: Any = None) -> Decimal:
        return real(self, week, override) + 1000

    monkeypatch.setattr(Series, "value", edited)
    r = client.get("/api/state")
    assert r.status_code == 200, r.text
    state = r.json()
    assert [t["id"] for t in state["trackers"]] == ["exercise", "cardio", "diet", tracker]
    assert state["runs"][tracker]["week"] == 2
    # Sealing ran on that read: the days up to yesterday hold the edited values.
    assert len(sealed(config)) == 9
    run = run_of(client, tracker)
    assert week_of(run, "2026-11-09")["cells"]["squat"]["values"]["weight"] > 500
    assert client.get("/api/export").json()["runs"][0]["tracker"] == tracker


def test_a_run_that_cant_be_replayed_leaves_everything_else_answering(
    client: TestClient,
    config: Config,
    clock: Clock,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-11-04")

    def broken(*_: object, **__: object) -> None:
        raise RuntimeError("engine broke")

    monkeypatch.setattr(run_store, "replay", broken)
    r = client.get("/api/state")
    assert r.status_code == 200, r.text
    state = r.json()
    # Every tracker is there; only the broken run's summary is left out, and the error logged.
    assert [t["id"] for t in state["trackers"]] == ["exercise", "cardio", "diet", tracker]
    assert state["runs"] == {}
    assert tracker in state["sections"]
    assert f"run {tracker}" in caplog.text
    assert "engine broke" in caplog.text
    # The run itself answers 500 with its own code, and so do its writes.
    r = client.get(f"/api/runs/{tracker}")
    assert (r.status_code, r.json()) == (500, {"error": "run-unreadable"})
    r = change(client, tracker, SQUAT_50, "2026-11-04")
    assert (r.status_code, r.json()) == (500, {"error": "run-unreadable"})
    # Nothing was sealed from a replay that failed, and the export still answers.
    assert sealed(config) == []
    assert client.get("/api/export").status_code == 200
    # Marks need no replay: the lock still holds.
    assert tick(client, tracker, "2026-11-02", "squat", 0, "great").status_code == 409
    assert tick(client, tracker, "2026-11-02", "squat", 2, "great").status_code == 200


def test_a_database_error_is_not_taken_for_an_unreadable_run(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A locked or failing database is the server's to report as it does any other, not the
    run's: it isn't relabelled `run-unreadable`, and the state doesn't hide it."""
    started(client, config)

    def locked(*_: object, **__: object) -> None:
        raise sqlite3.OperationalError("database is locked")

    monkeypatch.setattr(run_store, "load_run", locked)
    with pytest.raises(sqlite3.OperationalError):
        client.get("/api/state")


def test_sealing_never_fails_on_the_quota(client: TestClient, config: Config, clock: Clock) -> None:
    made = started(client, config)
    go_to(clock, "2026-11-04")
    tiny = create_app(replace(config, user_quota_bytes=1), run_backups=False)
    with TestClient(tiny, base_url=ORIGIN, headers={"Origin": ORIGIN}) as small:
        small.cookies = client.cookies
        assert small.get(f"/api/runs/{made['tracker']['id']}").status_code == 200
        # Marks still go in as evidence on a full account once the tick row exists.
        assert (
            tick(client, made["tracker"]["id"], "2026-11-02", "squat", 2, "great").status_code
            == 200
        )
        assert tick(small, made["tracker"]["id"], "2026-11-02", "squat", 2, None).status_code == 200
    assert len(sealed(config)) == 9
    assert rows(config, "SELECT count(*) FROM mark_events") == [(2,)]


# --- ending -------------------------------------------------------------------------------------


def test_end_programme_ends_the_run_from_a_day_and_keeps_its_history(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    r = client.post(f"/api/runs/{tracker}/end", json={"from": "2026-10-28", "reason": "Moving"})
    assert r.status_code == 200, r.text
    ended = r.json()
    # The week holding the end day still shows; the tracker shows in no later week.
    assert ended["tracker"]["endWeek"] == "2026-11-02"
    run = ended["run"]
    assert run["ended"] == {"from": "2026-10-28", "reason": "Moving", "seq": 1, "restarted": False}
    assert (run["status"], run["end"]) == ("running", "2026-10-27")
    assert run["log"][0] == {
        "seq": 1,
        "madeAt": clock.now,
        "from": "2026-10-28",
        "change": {"type": "end-programme"},
        "reason": "Moving",
        "source": "app",
        "undoneBy": None,
        "undoable": False,
    }
    # Its plans stay.
    assert sorted(plans(client, tracker)) == mondays(THIS_WEEK, 8)
    # No change after an end, and no second end.
    r = change(client, tracker, SQUAT_50, TODAY)
    assert (r.status_code, r.json()) == (409, {"error": "ended"})
    r = client.post(f"/api/runs/{tracker}/end", json={})
    assert (r.status_code, r.json()) == (409, {"error": "ended"})
    # From its end day it is ended, and no day from then on is sealed.
    go_to(clock, "2026-11-05")
    run = run_of(client, tracker)
    assert (run["status"], run["week"]) == ("ended", None)
    assert sealed(config)[-1][0] == "2026-10-27"
    assert client.get("/api/state").json()["runs"][tracker]["status"] == "ended"


@pytest.mark.parametrize(
    ("body", "errors"),
    [
        (
            {"from": "2026-10-22"},
            [{"path": "from", "message": "the programme ends today or later."}],
        ),
        ({"from": "x"}, [{"path": "from", "message": "give a date written YYYY-MM-DD."}]),
        ({"reason": False}, [{"path": "reason", "message": "give the reason as text."}]),
    ],
)
def test_a_bad_end_is_400(
    client: TestClient, config: Config, body: dict[str, Any], errors: list[dict[str, str]]
) -> None:
    made = started(client, config, on=TODAY)
    r = client.post(f"/api/runs/{made['tracker']['id']}/end", json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid", "errors": errors})
    assert run_of(client, made["tracker"]["id"])["ended"] is None


def test_an_end_from_today_on_a_monday_hides_this_week(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    go_to(clock, NEXT_MONDAY)
    r = client.post(f"/api/runs/{made['tracker']['id']}/end", json={})
    assert r.json()["tracker"]["endWeek"] == NEXT_MONDAY
    assert r.json()["run"]["status"] == "ended"
    assert client.post("/api/runs/exercise/end", json={}).status_code == 404


def test_a_run_ends_after_its_last_sunday(client: TestClient, config: Config, clock: Clock) -> None:
    made = started(client, config, on=TODAY, programme="minimal")
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-28")
    run = run_of(client, tracker)
    assert (run["status"], run["week"], run["end"]) == ("ended", None, "2026-10-25")
    # Its days are sealed to its last, and no further.
    assert sealed(config)[-1][0] == "2026-10-25"
    r = change(client, tracker, {"type": "go-to-week", "week": 1}, "2026-10-28")
    assert r.json()["errors"] == [{"path": "from", "message": "the programme has ended by then."}]
    assert client.get("/api/state").json()["runs"][tracker]["status"] == "ended"


def test_the_data_layer_ends_a_programme_tracker_only_with_today(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    uid = rows(config, "SELECT id FROM users")[0][0]
    conn = connect(config.db_path)
    try:
        with pytest.raises(store.ProgrammeTracker):
            data.end_tracker(conn, uid, made["tracker"]["id"], THIS_WEEK)
    finally:
        conn.close()
    assert run_of(client, made["tracker"]["id"])["ended"] is None


# --- restart and re-open (K164, K165, K167) ------------------------------------------------------


def restart(client: TestClient, tracker: str, **body: Any) -> Any:
    return client.post(f"/api/runs/{tracker}/restart", json=body)


def reopen(client: TestClient, tracker: str, **body: Any) -> Any:
    return client.post(f"/api/runs/{tracker}/reopen", json=body)


def end_from(client: TestClient, tracker: str, on: str | None = None) -> dict[str, Any]:
    r = client.post(f"/api/runs/{tracker}/end", json={} if on is None else {"from": on})
    assert r.status_code == 200, r.text
    run: dict[str, Any] = r.json()["run"]
    return run


def tracker_ids(config: Config) -> list[str]:
    return [r[0] for r in rows(config, "SELECT id FROM trackers ORDER BY id")]


#: What a re-open of a run a restart ended answers (K167).
REPLACED = {"error": "cant-reopen", "finished": True, "restarted": True}


def test_a_restart_previews_by_default_and_writes_nothing(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    before, ids = run_of(client, tracker), tracker_ids(config)
    r = restart(client, tracker, start=NEXT_MONDAY, name="Again")
    assert r.status_code == 200, r.text
    preview = r.json()
    assert preview == {
        "preview": True,
        "rev": preview["rev"],
        "restart": {
            "name": "Again",
            "start": NEXT_MONDAY,
            "firstWeek": {"from": NEXT_MONDAY, "to": "2026-11-01"},
            "weeks": 8,
            "end": "2026-12-20",
            "oldEndsFrom": NEXT_MONDAY,
        },
    }
    assert (run_of(client, tracker), tracker_ids(config)) == (before, ids)


def test_a_restart_confirmed_with_the_previews_rev_starts_a_new_tracker(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config, on=TODAY)
    old = made["tracker"]["id"]
    preview = restart(client, old, start=NEXT_MONDAY).json()
    r = restart(client, old, start=NEXT_MONDAY, preview=False, rev=preview["rev"])
    assert r.status_code == 200, r.text
    out = r.json()
    assert sorted(out) == ["old", "preview", "run", "tracker"]
    assert out["preview"] is False
    new = out["tracker"]
    assert new["id"] != old and out["run"]["tracker"] == new["id"]
    assert (new["name"], new["startWeek"]) == (NAME, NEXT_MONDAY)
    assert (out["run"]["status"], out["run"]["start"], out["run"]["log"]) == (
        "upcoming",
        NEXT_MONDAY,
        [],
    )
    # The old run ends from the new start, and the new run replaces it: no re-open (K167).
    assert (out["old"]["id"], out["old"]["endWeek"]) == (old, NEXT_MONDAY)
    run = run_of(client, old)
    assert run["ended"] == {
        "from": NEXT_MONDAY,
        "reason": run_store.RESTARTED,
        "seq": 1,
        "restarted": True,
    }
    assert run["log"][0]["change"] == {"type": "end-programme", "restarted": True}
    assert (run["status"], run["canReopen"]) == ("running", False)
    for body in ({}, {"from": NEXT_MONDAY}):
        r = reopen(client, old, **body)
        assert (r.status_code, r.json()) == (409, REPLACED)
    go_to(clock, NEXT_MONDAY)
    run = run_of(client, old)
    assert (run["status"], run["canReopen"]) == ("ended", False)
    r = reopen(client, old, preview=False, rev="0123456789abcdef")
    assert (r.status_code, r.json()) == (409, REPLACED)
    assert len(run_of(client, old)["log"]) == 1


def test_a_restart_and_a_reopen_keep_the_trackers_colour(
    client: TestClient, config: Config
) -> None:
    """A programme's tracker has a colour like any other (K434). A restart's new tracker takes the
    old one's, a re-open keeps it, and Start programme gives none."""
    made = started(client, config, on=TODAY)
    old = made["tracker"]["id"]
    assert "colour" not in made["tracker"]
    r = client.patch(f"/api/trackers/{old}", json={"rev": 1, "colour": "violet"})
    assert (r.status_code, r.json()["colour"]) == (200, "violet")
    assert client.post(f"/api/trackers/{old}/end", json={}).json()["colour"] == "violet"
    preview = reopen(client, old).json()
    assert reopen(client, old, preview=False, rev=preview["rev"]).status_code == 200
    preview = restart(client, old, start=NEXT_MONDAY).json()
    out = restart(client, old, start=NEXT_MONDAY, preview=False, rev=preview["rev"]).json()
    assert (out["tracker"]["colour"], out["old"]["colour"]) == ("violet", "violet")
    trackers = {t["id"]: t.get("colour") for t in client.get("/api/trackers").json()["trackers"]}
    assert (trackers[old], trackers[out["tracker"]["id"]]) == ("violet", "violet")


def history(config: Config, tracker: str) -> tuple[list[tuple[Any, ...]], ...]:
    """A run's sealed days, its weeks' plans, its tracker's end week, and its item details."""
    return (
        rows(config, "SELECT * FROM programme_days WHERE tracker_id = ? ORDER BY date", tracker),
        rows(config, "SELECT * FROM plans WHERE section = ? ORDER BY week", tracker),
        rows(config, "SELECT end_week FROM trackers WHERE id = ?", tracker),
        rows(
            config, "SELECT * FROM item_details WHERE section = ? ORDER BY item_id, week", tracker
        ),
        rows(config, "SELECT * FROM ticks WHERE section = ? ORDER BY week, item_id", tracker),
    )


def test_a_restart_of_a_run_ended_early_leaves_it_unable_to_reopen(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """Ended part way, then restarted: the old run gains only the marker row, its days as they
    were, and the new run replaces it, so it can't be re-opened (K167)."""
    made = started(client, config, on=TODAY)
    old = made["tracker"]["id"]
    go_to(clock, "2026-11-04")  # a Wednesday, in programme week 3
    end_from(client, old)
    go_to(clock, "2026-11-11")
    before = run_of(client, old)
    assert (before["canReopen"], before["ended"]["restarted"]) == (True, False)
    stored = history(config, old)
    preview = restart(client, old).json()
    assert preview["restart"]["oldEndsFrom"] is None
    out = restart(client, old, preview=False, rev=preview["rev"]).json()
    assert out["old"]["endWeek"] == stored[2][0][0]
    run = run_of(client, old)
    assert run["ended"] == {
        "from": "2026-11-04",
        "reason": run_store.RESTARTED,
        "seq": 2,
        "restarted": True,
    }
    assert (run["status"], run["end"], run["canReopen"]) == ("ended", before["end"], False)
    assert [(e["from"], e["change"], e["reason"]) for e in run["log"]] == [
        ("2026-11-04", {"type": "end-programme", "restarted": True}, run_store.RESTARTED),
        ("2026-11-04", {"type": "end-programme"}, None),
    ]
    assert run["grid"] == before["grid"]
    assert history(config, old) == stored
    for body in ({}, {"preview": False, "rev": "0123456789abcdef"}):
        r = reopen(client, old, **body)
        assert (r.status_code, r.json()) == (409, REPLACED)
    assert run_of(client, out["tracker"]["id"])["status"] == "running"


def test_a_stale_restart_is_409_with_the_restart_previewed_again(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    first = restart(client, tracker).json()
    apply(client, tracker, SQUAT_50, NEXT_MONDAY)
    ids = tracker_ids(config)
    r = restart(client, tracker, preview=False, rev=first["rev"])
    assert r.status_code == 409
    fresh = restart(client, tracker).json()
    assert r.json() == {"error": "conflict", "rev": fresh["rev"], "preview": fresh}
    assert fresh["rev"] != first["rev"]
    assert tracker_ids(config) == ids


def test_a_restart_confirm_needs_a_rev_and_a_good_body(client: TestClient, config: Config) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    for body, path, message in (
        ({"preview": False}, "rev", "give the rev of the preview."),
        ({"preview": "no"}, "preview", "give true or false."),
        ({"start": "2026-10-22"}, "start", "a programme starts today or later."),
    ):
        r = restart(client, tracker, **body)
        assert (r.status_code, r.json()) == (
            400,
            {"error": "invalid", "errors": [{"path": path, "message": message}]},
        )


def test_a_restart_past_the_tracker_cap_is_409(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    preview = restart(client, tracker).json()
    monkeypatch.setattr(run_changes, "MAX_TRACKERS", 4)
    r = restart(client, tracker, preview=False, rev=preview["rev"])
    assert (r.status_code, r.json()) == (409, {"error": "too-many"})
    assert run_of(client, tracker)["ended"] is None


def test_a_restart_past_the_quota_is_413_and_writes_nothing(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    preview = restart(client, tracker).json()
    tiny = create_app(replace(config, user_quota_bytes=3000), run_backups=False)
    with TestClient(tiny, base_url=ORIGIN, headers={"Origin": ORIGIN}) as small:
        small.cookies = client.cookies
        r = restart(small, tracker, preview=False, rev=preview["rev"])
    assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert run_of(client, tracker)["ended"] is None


@pytest.mark.parametrize("path", ["restart", "reopen"])
@pytest.mark.parametrize("body", [{}, {"preview": False, "rev": "0123456789abcdef"}])
def test_restart_and_reopen_need_a_programme_tracker_of_the_account(
    client: TestClient, config: Config, path: str, body: dict[str, Any]
) -> None:
    made = started(client, config, on=TODAY)
    for tracker in ("exercise", "nope"):
        r = client.post(f"/api/runs/{tracker}/{path}", json=body)
        assert (r.status_code, r.json()) == (404, {"error": "not-found"})
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = bob.post(f"/api/runs/{made['tracker']['id']}/{path}", json=body)
        assert (r.status_code, r.json()) == (404, {"error": "not-found"})


def test_a_reopen_previews_by_default_then_carries_the_run_on(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-11-04")  # a Wednesday, in programme week 3
    ended = end_from(client, tracker)
    assert (ended["status"], ended["canReopen"]) == ("ended", True)
    go_to(clock, "2026-11-11")
    before = run_of(client, tracker)
    r = reopen(client, tracker, reason="Knee is better")
    assert r.status_code == 200, r.text
    preview = r.json()
    assert preview == {
        "preview": True,
        "rev": preview["rev"],
        "reopen": {
            "from": "2026-11-11",
            "reason": "Knee is better",
            "week": 3,
            "paused": {"from": "2026-11-04", "to": "2026-11-10"},
            "end": "2026-12-20",
            "lastWeek": "2026-12-14",
        },
    }
    assert run_of(client, tracker) == before
    r = reopen(client, tracker, reason="Knee is better", preview=False, rev=preview["rev"])
    assert r.status_code == 200, r.text
    out = r.json()
    assert sorted(out) == ["preview", "run", "tracker"]
    assert (out["preview"], out["tracker"]["id"], out["tracker"]["endWeek"]) == (
        False,
        tracker,
        "2026-12-21",
    )
    run = out["run"]
    assert (run["status"], run["week"], run["ended"], run["canReopen"]) == (
        "running",
        3,
        None,
        False,
    )
    assert (run["log"][0]["change"], run["log"][0]["source"]) == (
        {"type": "reopen-programme"},
        "app",
    )


def test_a_stale_reopen_is_409_with_the_reopen_previewed_again(
    client: TestClient, config: Config
) -> None:
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    end_from(client, tracker, NEXT_MONDAY)
    first = reopen(client, tracker, **{"from": NEXT_MONDAY}).json()
    body = {"from": NEXT_MONDAY, "reason": "Another reason"}
    r = reopen(client, tracker, preview=False, rev=first["rev"], **body)
    assert r.status_code == 409
    fresh = reopen(client, tracker, **body).json()
    assert r.json() == {"error": "conflict", "rev": fresh["rev"], "preview": fresh}
    assert run_of(client, tracker)["ended"] is not None


def test_a_reopen_before_the_ends_day_is_400(client: TestClient, config: Config) -> None:
    """An end set for a later day re-opens from that day, so the app sends the end's own day."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    end_from(client, tracker, NEXT_MONDAY)
    r = reopen(client, tracker)
    message = f"the programme ends from {NEXT_MONDAY}, so it re-opens from that day or later."
    assert (r.status_code, r.json()) == (
        400,
        {"error": "invalid", "errors": [{"path": "from", "message": message}]},
    )


@pytest.mark.parametrize("body", [{}, {"preview": False, "rev": "0123456789abcdef"}])
def test_a_reopen_of_a_run_not_ended_or_run_to_its_end_is_409(
    client: TestClient, config: Config, clock: Clock, body: dict[str, Any]
) -> None:
    made = started(client, config, on=TODAY)
    going = made["tracker"]["id"]
    assert run_of(client, going)["canReopen"] is False
    r = reopen(client, going, **body)
    assert (r.status_code, r.json()) == (
        409,
        {"error": "cant-reopen", "finished": False, "restarted": False},
    )
    r = start(client, library(client, "minimal"), start=TODAY)
    finished = r.json()["tracker"]["id"]
    go_to(clock, "2026-10-28")
    run = run_of(client, finished)
    assert (run["status"], run["ended"], run["canReopen"]) == ("ended", None, False)
    r = reopen(client, finished, **body)
    assert (r.status_code, r.json()) == (
        409,
        {"error": "cant-reopen", "finished": True, "restarted": False},
    )


def test_can_reopen_follows_the_end_not_the_status(client: TestClient, config: Config) -> None:
    """An end set for a later day leaves the run `running`, and a re-open applies to it (F8)."""
    made = started(client, config, on=TODAY)
    tracker = made["tracker"]["id"]
    run = end_from(client, tracker, NEXT_MONDAY)
    assert (run["status"], run["ended"]["from"], run["canReopen"]) == (
        "running",
        NEXT_MONDAY,
        True,
    )
    assert run_of(client, tracker)["canReopen"] is True
    # Ended before it started: nothing to re-open.
    r = start(client, library(client, "minimal"), start=NEXT_MONDAY)
    upcoming = r.json()["tracker"]["id"]
    run = end_from(client, upcoming)
    assert (run["status"], run["canReopen"]) == ("ended", False)


# --- export and import --------------------------------------------------------------------------


# --- a split week's goal (K163) -------------------------------------------------------------------

PAUSE_SQUAT_FROM_WED = {"type": "pause-activity", "activity": "squat", "weeks": 2}
#: Wednesday of the week of NEXT_MONDAY.
WEDNESDAY = "2026-10-28"


def plan_revs(config: Config, tracker: str) -> dict[str, int]:
    found = rows(config, "SELECT week, rev FROM plans WHERE section = ? ORDER BY week", tracker)
    return {str(week): int(rev) for week, rev in found}


def test_johns_squat_paused_on_wednesday_reads_2_of_1(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """John's case (#86): the squat at 3 a week, done Monday and Tuesday, paused from Wednesday.
    Its goal for the week is 3 x 2 / 7, rounded up: 1, so the week reads "2 of 1", met."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    assert tick(client, tracker, NEXT_MONDAY, "squat", 0, "great").status_code == 200
    assert tick(client, tracker, NEXT_MONDAY, "squat", 1, "great").status_code == 200
    run = apply(client, tracker, PAUSE_SQUAT_FROM_WED, WEDNESDAY, reason="Knee")["run"]
    squat = item(plans(client, tracker)[NEXT_MONDAY], "squat")
    assert squat["target"] == 1
    # Its values stay the ones it last ran with.
    assert squat["weight"] == 40
    cell = week_of(run, NEXT_MONDAY)["cells"]["squat"]
    assert (cell["state"], cell["target"], cell["until"]) == ("running", 1, "2026-11-11")
    assert cell["marks"][:2] == ["great", "great"]
    # The other activities ran all week at 3, and keep 3.
    others = {i["id"]: i["target"] for i in plans(client, tracker)[NEXT_MONDAY]}
    assert others == {"squat": 1, "bench": 3, "row": 3, "deadlift": 3, "plank": 3}
    # Paused all of the next week: 0.
    assert item(plans(client, tracker)["2026-11-02"], "squat")["target"] == 0
    # Once the week is past, the grid and the plan read the same.
    go_to(clock, "2026-11-03")
    after = run_of(client, tracker)
    assert week_of(after, NEXT_MONDAY)["cells"]["squat"]["target"] == 1
    assert item(plans(client, tracker)[NEXT_MONDAY], "squat")["target"] == 1


def off_days(run: dict[str, Any], monday: str, key: str = "squat") -> list[str] | None:
    found: list[str] | None = week_of(run, monday)["cells"][key].get("off")
    return found


def test_a_cell_names_the_days_its_activity_isnt_running(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """K419: the days the goal leaves out, which the app gives no recommended colour. A week it
    runs all through names none."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    assert off_days(run_of(client, tracker), NEXT_MONDAY) is None
    run = apply(client, tracker, PAUSE_SQUAT_FROM_WED, WEDNESDAY, reason="Knee")["run"]
    assert off_days(run, NEXT_MONDAY) == ["wed", "thu", "fri", "sat", "sun"]
    assert off_days(run, "2026-11-02") == ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    # It comes back on Wednesday 11 November.
    assert off_days(run, "2026-11-09") == ["mon", "tue"]
    assert off_days(run, NEXT_MONDAY, "bench") is None


def test_a_cell_names_the_days_before_a_start_and_after_an_end(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """K419: a start on Wednesday leaves out Monday and Tuesday, and End programme from Friday
    leaves out Friday on."""
    made = started(client, config, on=WEDNESDAY)
    tracker = made["tracker"]["id"]
    assert off_days(run_of(client, tracker), NEXT_MONDAY) == ["mon", "tue"]
    go_to(clock, "2026-10-29")
    run = end_from(client, tracker, "2026-10-30")
    assert off_days(run, NEXT_MONDAY) == ["mon", "tue", "fri", "sat", "sun"]


def test_a_resume_mid_week_ends_the_weeks_pause_on_its_day(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """John's preview (W6): the squat paused from Wednesday for two weeks, then resumed from
    Thursday. Wednesday's sealed day keeps its plan ("until 11 Nov"), but the week's cell says the
    pause ended on Thursday, so the grid and the item page stop reading it as paused."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    apply(client, tracker, PAUSE_SQUAT_FROM_WED, WEDNESDAY, reason="Knee")
    go_to(clock, "2026-10-29")
    run = apply(client, tracker, {"type": "resume-activity", "activity": "squat"}, "2026-10-29")[
        "run"
    ]
    cell = week_of(run, NEXT_MONDAY)["cells"]["squat"]
    assert (cell["state"], cell["until"], cell["reason"]) == ("running", "2026-10-29", "Knee")
    assert run["clock"]["activities"]["squat"]["state"] == "running"
    # A pause still in force at the week's end keeps its own day.
    go_to(clock, "2026-10-30")
    paused = apply(client, tracker, PAUSE_SQUAT_FROM_WED, "2026-10-30")["run"]
    assert week_of(paused, NEXT_MONDAY)["cells"]["squat"]["until"] == "2026-11-13"


def test_end_programme_counts_a_weeks_days_before_the_end_only(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """Days from End programme's on count 0: ended from Wednesday, each goal at 3 is 1. The
    weeks after the end's week stay as they were (K122)."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    before = plan_revs(config, tracker)
    stored_later = rows(
        config, "SELECT week, items_json, rev FROM plans WHERE week > ? ORDER BY week", NEXT_MONDAY
    )
    r = client.post(f"/api/runs/{tracker}/end", json={"from": WEDNESDAY})
    assert r.status_code == 200, r.text
    assert {i["target"] for i in plans(client, tracker)[NEXT_MONDAY]} == {1}
    assert {c["target"] for c in week_of(r.json()["run"], NEXT_MONDAY)["cells"].values()} == {1}
    assert plan_revs(config, tracker)[NEXT_MONDAY] == before[NEXT_MONDAY] + 1
    assert (
        rows(
            config,
            "SELECT week, items_json, rev FROM plans WHERE week > ? ORDER BY week",
            NEXT_MONDAY,
        )
        == stored_later
    )


def test_an_end_on_a_later_monday_changes_no_goal(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    stored = rows(config, "SELECT week, items_json, rev FROM plans ORDER BY week")
    r = client.post(f"/api/runs/{tracker}/end", json={"from": "2026-11-09"})
    assert r.status_code == 200, r.text
    assert rows(config, "SELECT week, items_json, rev FROM plans ORDER BY week") == stored


def test_the_first_seal_after_this_change_rewrites_a_week_split_before_it(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """A week written under Q1's Sunday rule, before K163, gets its new goal from the next day's
    first read, which seals a day. A week whose items read the same keeps its rev."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, "2026-10-27")
    apply(client, tracker, PAUSE_SQUAT_FROM_WED, WEDNESDAY)
    # As the Sunday rule wrote it: the squat isn't running on Sunday, so 0.
    (items_json,) = rows(
        config, "SELECT items_json FROM plans WHERE section = ? AND week = ?", tracker, NEXT_MONDAY
    )[0]
    old = [{**i, "target": 0} if i["id"] == "squat" else i for i in json.loads(items_json)]
    conn = connect(config.db_path)
    try:
        conn.execute(
            "UPDATE plans SET items_json = ? WHERE section = ? AND week = ?",
            (json.dumps(old), tracker, NEXT_MONDAY),
        )
        conn.commit()
    finally:
        conn.close()
    revs = plan_revs(config, tracker)
    # The same day's reads seal nothing, so they write nothing.
    assert item(plans(client, tracker)[NEXT_MONDAY], "squat")["target"] == 0
    assert plan_revs(config, tracker) == revs
    # The next day's first read seals Tuesday and rewrites the week, once.
    go_to(clock, WEDNESDAY)
    state = client.get("/api/state").json()
    assert item(state["sections"][tracker]["plans"][NEXT_MONDAY], "squat")["target"] == 1
    assert state["sections"][tracker]["revs"][NEXT_MONDAY] == revs[NEXT_MONDAY] + 1
    after = plan_revs(config, tracker)
    assert after == {**revs, NEXT_MONDAY: revs[NEXT_MONDAY] + 1}
    client.get("/api/state")
    assert plan_revs(config, tracker) == after


def test_a_seal_keeps_the_rev_of_every_week_that_reads_the_same(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The pin for the rewrite at each seal: a run with no change reads the same each day, so
    each day's first read seals a day and writes no week."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    stored = rows(config, "SELECT week, items_json, rev FROM plans ORDER BY week")
    for day in ("2026-10-27", "2026-10-28", "2026-11-03", "2026-11-10"):
        go_to(clock, day)
        assert client.get("/api/state").json()["sections"][tracker]["revs"] == plan_revs(
            config, tracker
        )
        yesterday = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
        assert sealed(config)[-1][0] == yesterday
        assert rows(config, "SELECT week, items_json, rev FROM plans ORDER BY week") == stored
    assert set(plan_revs(config, tracker).values()) == {1}


def alices_run(client: TestClient, config: Config, clock: Clock) -> dict[str, Any]:
    """Alice's run, two days in, with a change, a late mark and two sealed days."""
    made = started(client, config)
    tracker = made["tracker"]["id"]
    go_to(clock, IMPORT_DAY)
    apply(client, tracker, SQUAT_50, IMPORT_DAY, reason="Felt easy")
    tick(client, tracker, NEXT_MONDAY, "squat", 1, "great")
    client.get("/api/state")
    return made


def test_export_carries_the_library_and_the_runs(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    record = client.get(f"/api/programmes/{made['run']['programmeId']}").json()
    assert exported["programmes"] == [
        {
            "id": record["id"],
            "doc": record["doc"],
            "createdAt": record["createdAt"],
            "updatedAt": record["updatedAt"],
        }
    ]
    [run] = exported["runs"]
    assert {k: v for k, v in run.items() if k not in ("changes", "days", "marks")} == {
        "tracker": tracker,
        "programmeId": record["id"],
        "doc": doc(),
        "params": {},
        "start": NEXT_MONDAY,
    }
    assert run["changes"] == [
        {
            "seq": 1,
            "madeAt": clock.now,
            "from": "2026-10-28",
            "change": SQUAT_50,
            "reason": "Felt easy",
            "source": "app",
            "undoneBy": None,
        }
    ]
    assert [(d["date"], d["programmeWeek"], d["sealedAt"]) for d in run["days"]] == [
        (NEXT_MONDAY, 1, clock.now),
        ("2026-10-27", 1, clock.now),
    ]
    assert run["days"][0]["plan"]["activities"]["squat"]["values"]["weight"] == 40
    assert run["marks"] == [
        {
            "date": "2026-10-27",
            "item": "squat",
            "mark": "great",
            "enteredAt": clock.now,
            "source": "app",
            "late": True,
        }
    ]


def squat_done(client: TestClient, tracker: str) -> int:
    """The squat's work done in the run's first week."""
    run = run_of(client, tracker)
    [squat] = [a for a in run["work"]["activities"] if a["key"] == "squat"]
    done: int = squat["weeks"][0]["done"]
    return done


def test_a_counted_mark_records_its_sets_and_counts_its_share_of_the_work(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """K198: each mark event records the day's count in `sets` (NULL for none), the export
    carries it on the event only when there is one, and the work chart counts min(count, sets)
    / sets of the day's session."""
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    url = f"/api/ticks/{tracker}/{NEXT_MONDAY}/squat/2"
    without = squat_done(client, tracker)
    assert client.put(url, json={"mark": "great-solid"}).status_code == 200
    whole = squat_done(client, tracker)
    r = client.put(url, json={"mark": "partial-solid", "sets": 2})
    assert r.json()["counts"] == [0, 0, 2, 0, 0, 0, 0]
    # The beginner programme's squat is 5 sets: 2 of them is 2/5 of the session.
    assert squat_done(client, tracker) - without == (whole - without) * 2 // 5 > 0
    # A count past the sets counts the whole session.
    client.put(url, json={"mark": "great-solid", "sets": 7})
    assert squat_done(client, tracker) == whole
    client.put(url, json={"mark": "partial-solid", "sets": 2})
    assert rows(config, "SELECT item_id, mark, sets FROM mark_events ORDER BY id") == [
        ("squat", "great", None),
        ("squat", "great-solid", None),
        ("squat", "partial-solid", 2),
        ("squat", "great-solid", 7),
        ("squat", "partial-solid", 2),
    ]
    exported = client.get("/api/export").json()
    marks = exported["runs"][0]["marks"]
    assert [m.get("sets") for m in marks] == [None, None, 2, 7, 2]
    assert "sets" not in marks[0]
    assert marks[2] == {
        "date": "2026-10-28",
        "item": "squat",
        "mark": "partial-solid",
        "enteredAt": clock.now,
        "source": "app",
        "late": False,
        "sets": 2,
    }
    # A count that is no count, or beside no mark, reads as none; the run still comes in.
    changed = copy.deepcopy(exported)
    changed["runs"][0]["marks"][1]["sets"] = "3"
    changed["runs"][0]["marks"][3]["sets"] = 21
    changed["runs"][0]["marks"].append({**marks[2], "mark": None, "sets": 2})
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, changed)
        assert r.json()["runs"] == 1
        assert rows(config, "SELECT mark, sets FROM mark_events WHERE user_id = 2 ORDER BY id") == [
            ("great", None),
            ("great-solid", None),
            ("partial-solid", 2),
            ("great-solid", None),
            ("partial-solid", 2),
            (None, None),
        ]
        section = bob.get("/api/state").json()["sections"][tracker]
        assert section["counts"] == {NEXT_MONDAY: {"squat": [0, 0, 2, 0, 0, 0, 0]}}
        assert squat_done(bob, tracker) == squat_done(client, tracker)


def test_an_account_without_programmes_exports_as_before(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    exported = client.get("/api/export").json()
    assert "programmes" not in exported
    assert "runs" not in exported


def test_import_brings_the_library_and_a_run_with_its_tracker(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    exported = client.get("/api/export").json()
    alices = run_of(client, tracker)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, exported)
        assert r.status_code == 200, r.text
        assert r.json() == {
            "trackers": 1,
            "weeks": 8,
            "ticks": 1,
            "details": 2,
            "settings": False,
            "conversations": 0,
            "programmes": 1,
            "runs": 1,
        }
        assert run_of(bob, tracker) == alices
        assert {**bob.get("/api/export").json(), "exportedAt": ""} == {
            **exported,
            "exportedAt": "",
        }
        # The same file again adds nothing.
        again = post_import(bob, exported).json()
        assert (again["programmes"], again["runs"], again["weeks"]) == (0, 0, 0)
        assert len(rows(config, "SELECT 1 FROM mark_events")) == 2


def test_a_programme_tracker_the_account_has_takes_nothing_from_a_file(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    file = client.get("/api/export").json()
    before = client.get("/api/export").json()
    changed = copy.deepcopy(file)
    # A mark on a locked day, a week outside the run and a note: none of them come in.
    changed["sections"][tracker]["log"][NEXT_MONDAY]["bench"] = ["great"] + [None] * 6
    changed["sections"][tracker]["plans"]["2027-01-04"] = [{"id": "x", "name": "X"}]
    changed["details"][tracker]["bench"] = {"notes": "Mine."}
    changed["runs"][0]["changes"] = []
    r = post_import(client, changed).json()
    assert (r["weeks"], r["ticks"], r["details"], r["runs"]) == (0, 0, 0, 0)
    assert {**client.get("/api/export").json(), "exportedAt": ""} == {**before, "exportedAt": ""}


def test_a_run_with_a_broken_log_imports_as_an_ordinary_tracker(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    file = client.get("/api/export").json()
    file["runs"][0]["changes"][0]["from"] = "soon"
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file).json()
        assert (r["trackers"], r["runs"], r["programmes"]) == (1, 0, 1)
        assert bob.get(f"/api/runs/{tracker}").status_code == 404
        assert len(plans(bob, tracker)) == 8
        # As an ordinary tracker it takes the generic writes.
        week = plans(bob, tracker)[NEXT_MONDAY]
        assert bob.put(
            f"/api/plans/{tracker}/{NEXT_MONDAY}", json={"items": week, "rev": 1}
        ).json() == {"rev": 2}


def test_a_file_run_needs_its_tracker_new_to_the_account(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """A run in a file whose tracker the account already has as an ordinary one is passed
    over; the tracker's data merges as before."""
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    file = client.get("/api/export").json()
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert (
            bob.post(
                "/api/trackers", json={"name": "Mine", "kind": "strength", "id": tracker}
            ).status_code
            == 201
        )
        r = post_import(bob, file).json()
        assert (r["trackers"], r["runs"]) == (0, 0)
        assert bob.get(f"/api/runs/{tracker}").status_code == 404
        assert r["weeks"] == 8


def test_a_library_programme_the_account_has_stays_and_a_broken_one_is_dropped(
    client: TestClient, config: Config, clock: Clock
) -> None:
    made = alices_run(client, config, clock)
    file = client.get("/api/export").json()
    record = file["programmes"][0]
    broken = {**record, "id": "xbroken", "doc": {**record["doc"], "weeks": 0}}
    other = {**record, "id": "xother", "doc": {**record["doc"], "name": "Other"}}
    changed = {
        **file,
        "programmes": [{**record, "doc": {**record["doc"], "name": "New"}}, broken, other],
    }
    r = post_import(client, changed).json()
    assert r["programmes"] == 1
    names = sorted(p["name"] for p in client.get("/api/programmes").json()["programmes"])
    assert names == [NAME, "Other"]
    assert made


@pytest.mark.parametrize(
    "spoil",
    [
        # The document fails the format.
        lambda run, file: run["doc"].update(weeks=0),
        # Its kind isn't its tracker's.
        lambda run, file: next(t for t in file["trackers"] if t["id"] == run["tracker"]).update(
            kind="mobility"
        ),
        # A parameter the programme lacks.
        lambda run, file: run.update(params={"shoe": 1}),
        # A sealed day that doesn't read as one.
        lambda run, file: run["days"][0].update(plan={"date": NEXT_MONDAY}),
        # A sealed day filed under another date.
        lambda run, file: run["days"][0].update(date="2026-10-29"),
        # A change the replay can't read.
        lambda run, file: run["changes"][0]["change"].update(value="x"),
    ],
)
def test_a_run_that_doesnt_read_is_passed_over(
    client: TestClient, config: Config, clock: Clock, spoil: Any
) -> None:
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    file = client.get("/api/export").json()
    spoil(file["runs"][0], file)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file).json()
        assert (r["trackers"], r["runs"]) == (1, 0)
        assert bob.get(f"/api/runs/{tracker}").status_code == 404


def log_row(seq: int, body: dict[str, Any], on: str, **extra: Any) -> dict[str, Any]:
    """A change as a file carries it."""
    row = {"seq": seq, "madeAt": START, "from": on, "change": body, "source": "app"}
    return {**row, "reason": None, "undoneBy": None, **extra}


def added(n: int) -> list[dict[str, Any]]:
    """A log that adds `n` activities to the programme's own 5."""
    new = {"name": "New", "sets": 3, "reps": 10, "target": 2}
    return [
        log_row(i, {"type": "add-activity", "activity": {**new, "key": f"x{i}"}}, NEXT_MONDAY)
        for i in range(1, n + 1)
    ]


END = {"type": "end-programme"}
REOPEN = {"type": "reopen-programme"}


@pytest.mark.parametrize(
    "spoil",
    [
        pytest.param({"changes": [log_row(1, body, "2026-10-28")]}, id=json.dumps(body))
        for body in (
            {"type": "pause-programme", "weeks": 0},
            {"type": "pause-programme", "weeks": -1},
            {"type": "pause-programme", "weeks": 53},
            {"type": "pause-activity", "activity": "squat", "weeks": 0},
            {"type": "go-to-week", "week": 0},
            {"type": "go-to-week", "week": 9},
            {"type": "edit-week", "activity": "squat", "week": 9, "field": "weight", "value": 50},
            {"type": "go-to-week"},
        )
    ]
    + [
        pytest.param(
            {"changes": [log_row(i, SQUAT_50, "2026-10-28") for i in range(1, 2002)]},
            id="a log too long",
        ),
        pytest.param(
            {
                "changes": [
                    log_row(1, {**SQUAT_50, "dropHandEdits": list(range(2000))}, "2026-10-28")
                ]
            },
            id="too many hand-edits dropped",
        ),
        pytest.param({"start": "2025-12-29"}, id="starts before any run could"),
        pytest.param({"start": TOO_FAR}, id="starts too far ahead"),
        pytest.param({"changes": [log_row(1, SQUAT_50, TOO_FAR)]}, id="a change too far ahead"),
        pytest.param(
            {"changes": [log_row(1, END, "2026-11-02"), log_row(2, REOPEN, "2026-10-28")]},
            id="re-opened before its end",
        ),
        pytest.param(
            {
                "changes": [
                    log_row(1, END, "2026-11-02"),
                    log_row(2, REOPEN, "2026-11-02", undoneBy=3),
                ]
            },
            id="an undone re-open",
        ),
        pytest.param(
            {
                "changes": [
                    log_row(1, END, "2026-11-02"),
                    log_row(2, REOPEN, "2026-11-02"),
                    log_row(3, {"type": "undo", "change": 2}, "2026-11-02"),
                ]
            },
            id="an undo of a re-open",
        ),
        pytest.param({"changes": added(26)}, id="31 activities on one day"),
    ],
)
def test_a_run_no_app_could_have_made_is_passed_over(
    client: TestClient,
    config: Config,
    clock: Clock,
    monkeypatch: pytest.MonkeyPatch,
    spoil: dict[str, Any],
) -> None:
    """A file's run is held to what a run in the app can be: its dates, the weeks of a pause, the
    programme's own weeks. Its tracker comes in as an ordinary one, and so does the rest of the
    file."""
    step = programme_replay._Sim._step

    def bounded(sim: programme_replay._Sim, day: date) -> None:
        if day.year > 2040:
            pytest.fail("the replay never ends")  # no Exception, so nothing takes it for a bad file
        step(sim, day)

    monkeypatch.setattr(programme_replay._Sim, "_step", bounded)
    made = alices_run(client, config, clock)
    tracker = made["tracker"]["id"]
    file = client.get("/api/export").json()
    file["runs"][0].update(days=[], marks=[])
    file["runs"][0].update(spoil)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file)
        assert r.status_code == 200, r.text
        assert (r.json()["trackers"], r.json()["runs"], r.json()["programmes"]) == (1, 0, 1)
        assert bob.get(f"/api/runs/{tracker}").status_code == 404
        assert len(plans(bob, tracker)) == 8


@pytest.mark.parametrize(
    "changes",
    [
        [log_row(1, {"type": "pause-programme", "weeks": 52}, NEXT_MONDAY)],
        [log_row(1, {"type": "pause-programme"}, NEXT_MONDAY)],
        [log_row(1, {"type": "go-to-week", "week": 8}, NEXT_MONDAY)],
        [log_row(1, SQUAT_50, LAST_DAY)],
        [log_row(1, END, "2026-11-02"), log_row(2, REOPEN, "2026-11-02")],
        [log_row(1, END, "2026-11-02"), log_row(2, REOPEN, "2026-11-09")],
        [
            log_row(1, SQUAT_50, NEXT_MONDAY, undoneBy=2),
            log_row(2, {"type": "undo", "change": 1}, NEXT_MONDAY),
        ],
        added(25),
    ],
)
def test_a_run_at_the_limits_of_the_app_comes_in(
    client: TestClient, config: Config, clock: Clock, changes: list[dict[str, Any]]
) -> None:
    made = alices_run(client, config, clock)
    file = client.get("/api/export").json()
    file["runs"][0].update(days=[], marks=[], changes=changes)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 1
        assert len(run_of(bob, made["tracker"]["id"])["log"]) == len(changes)


def months_old_run(client: TestClient, config: Config, clock: Clock) -> dict[str, Any]:
    """A file with a run paused since the first Monday of 2026, none of its days sealed."""
    alices_run(client, config, clock)
    file: dict[str, Any] = client.get("/api/export").json()
    pause = log_row(1, {"type": "pause-programme"}, "2026-01-05")
    file["runs"][0].update(start="2026-01-05", days=[], marks=[], changes=[pause])
    return file


def test_an_import_seals_a_runs_past_days_and_counts_them_in_the_quota(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The days a file's run leaves unsealed are sealed with the import, so what it stores is all
    there when the quota is checked, and the next read adds nothing."""
    file = months_old_run(client, config, clock)
    conn = connect(config.db_path)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 1
        days = "SELECT count(*) FROM programme_days WHERE user_id = 2"
        # 5 January to yesterday, 27 October.
        assert rows(config, days) == [(296,)]
        used = store.usage(conn, 2)
        bob.get("/api/state")
        assert rows(config, days) == [(296,)]
        assert store.usage(conn, 2) == used
    conn.close()
    # One byte short of that: the whole import is refused, and nothing of it stays.
    tight = replace(config, user_quota_bytes=used - 1)
    with TestClient(
        create_app(tight, run_backups=False), base_url=ORIGIN, headers={"Origin": ORIGIN}
    ) as carol:
        sign_up(carol, config, "carol@example.com")
        r = post_import(carol, file)
        assert (r.status_code, r.json()["error"]) == (413, "quota")
        assert rows(config, "SELECT 1 FROM programme_days WHERE user_id = 3") == []
        assert len(carol.get("/api/trackers").json()["trackers"]) == 3


def test_a_run_that_cant_be_sealed_costs_the_import_nothing_else(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    file = months_old_run(client, config, clock)

    def broken(*_: object) -> None:
        raise RuntimeError("engine broke")

    monkeypatch.setattr(transfer, "unsealed", broken)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file).json()
        assert (r["trackers"], r["runs"], r["programmes"]) == (1, 0, 1)
    assert rows(config, "SELECT 1 FROM programme_runs WHERE user_id = 2") == []


def test_an_import_never_replays_a_run_while_it_holds_the_write_lock(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Replaying a run takes time, and other people's saves must not wait for it."""
    file = months_old_run(client, config, clock)
    replay = programme_replay.replay
    saved = 0

    def while_replaying(*args: Any, **kwargs: Any) -> Any:
        nonlocal saved
        other = connect(config.db_path)
        other.execute("PRAGMA busy_timeout = 0")
        other.execute("UPDATE trackers SET rev = rev + 1 WHERE user_id = 1")
        other.close()
        saved += 1
        return replay(*args, **kwargs)

    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        monkeypatch.setattr(run_store, "replay", while_replaying)
        assert post_import(bob, file).json()["runs"] == 1
    assert saved == 2


def test_an_import_stops_at_the_run_the_account_has_no_room_for(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The runs after the one whose days pass the quota are never replayed."""
    file = months_old_run(client, config, clock)
    [run] = file["runs"]
    tracker = next(t for t in file["trackers"] if t["id"] == run["tracker"])
    file["trackers"] += [{**tracker, "id": f"more{i}"} for i in range(3)]
    file["runs"] += [{**run, "tracker": f"more{i}"} for i in range(3)]
    read = transfer._file_run
    checked: list[str] = []

    def counted(run: Any, *args: Any) -> Any:
        checked.append(run["tracker"])
        return read(run, *args)

    monkeypatch.setattr(transfer, "_file_run", counted)
    small = replace(config, user_quota_bytes=50_000)
    with TestClient(
        create_app(small, run_backups=False), base_url=ORIGIN, headers={"Origin": ORIGIN}
    ) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).status_code == 413
    assert checked == [tracker["id"]]


def future_runs(client: TestClient, config: Config, clock: Clock, n: int) -> dict[str, Any]:
    """An export with `n` runs that start next month, each on a tracker of its own."""
    alices_run(client, config, clock)
    file: dict[str, Any] = client.get("/api/export").json()
    [run] = file["runs"]
    tracker = next(t for t in file["trackers"] if t["id"] == run["tracker"])
    run = {**run, "start": "2026-11-30", "changes": [], "days": [], "marks": []}
    file["trackers"] = [{**tracker, "id": f"run{i}", "position": i} for i in range(n)]
    file["sections"] = {}
    file["runs"] = [{**run, "tracker": f"run{i}"} for i in range(n)]
    return file


def test_an_import_keeps_a_days_count_after_the_activity_ends(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """The week's plan no longer holds the activity, and an undo brings it back with its sets."""
    tracker = alices_run(client, config, clock)["tracker"]["id"]
    monday = (date.fromisoformat(NEXT_MONDAY) + timedelta(weeks=1)).isoformat()
    go_to(clock, monday)
    path = f"/api/ticks/{tracker}/{monday}/squat/0"
    assert client.put(path, json={"mark": "partial", "sets": 2}).status_code == 200
    apply(client, tracker, {"type": "end-activity", "activity": "squat"}, monday)
    file = client.get("/api/export").json()
    assert file["sections"][tracker]["counts"] == {monday: {"squat": [2, 0, 0, 0, 0, 0, 0]}}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 1
        assert bob.get("/api/export").json()["sections"] == file["sections"]


def test_an_import_counts_the_weeks_ahead_before_it_reads_the_next_run(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A run that starts next month has no past days, and its weeks count all the same."""
    file = future_runs(client, config, clock, 4)
    read = transfer._file_run
    sizes: list[int] = []

    def counted(*args: Any) -> Any:
        found = read(*args)
        assert found is not None
        sizes.append(found.size)
        return found

    monkeypatch.setattr(transfer, "_file_run", counted)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 4
        conn = connect(config.db_path)
        stored = conn.execute(
            "SELECT sum(length(CAST(items_json AS BLOB)) + ?) FROM plans WHERE section LIKE 'run%'",
            (store.PLAN_BYTES,),
        ).fetchone()[0]
        conn.close()
    assert sum(sizes) == stored > 0
    size = sizes[0]
    sizes.clear()
    small = replace(config, user_quota_bytes=size * 2 - 1)
    with TestClient(
        create_app(small, run_backups=False), base_url=ORIGIN, headers={"Origin": ORIGIN}
    ) as carol:
        sign_up(carol, config, "carol@example.com")
        assert post_import(carol, file).status_code == 413
    assert len(sizes) == 2


def test_an_import_keeps_no_replay_while_it_reads_the_next_run(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """One replay at a time is in memory, however many runs a file has."""
    file = future_runs(client, config, clock, 4)
    replay = programme_replay.replay
    made: list[weakref.ref[Any]] = []
    alive: list[int] = []

    def watched(*args: Any, **kwargs: Any) -> Any:
        gc.collect()
        alive.append(sum(ref() is not None for ref in made))
        found = replay(*args, **kwargs)
        made.append(weakref.ref(found))
        return found

    monkeypatch.setattr(run_store, "replay", watched)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["runs"] == 4
    assert alive == [0, 0, 0, 0]


def test_a_run_whose_tracker_doesnt_fit_costs_the_import_nothing(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Its tracker is over the account's most, so it is neither replayed nor counted."""
    file = future_runs(client, config, clock, 4)
    read = transfer._file_run
    checked: list[str] = []

    def counted(run: Any, *args: Any) -> Any:
        checked.append(run["tracker"])
        return read(run, *args)

    monkeypatch.setattr(transfer, "_file_run", counted)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        monkeypatch.setattr(
            transfer, "MAX_TRACKERS", len(bob.get("/api/state").json()["trackers"]) + 1
        )
        r = post_import(bob, file).json()
        assert (r["trackers"], r["runs"]) == (1, 1)
    assert checked == ["run0"]


def test_a_file_brings_at_most_max_trackers_programmes_and_runs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:

    monkeypatch.setattr(export_format, "MAX_TRACKERS", 1)
    entry = {"doc": {}, "createdAt": 1, "updatedAt": 1}
    two = [{**entry, "id": "a"}, {**entry, "id": "b"}]
    assert [p["id"] for p in export_format.normalise_programme_files(two)] == ["a"]
    runs: list[dict[str, Any]] = [{"tracker": t, "doc": {}, "start": TODAY} for t in ("a", "b")]
    assert [r["tracker"] for r in export_format.normalise_run_files(runs)] == ["a"]


@pytest.mark.parametrize(("name", "case"), fixture_cases("programmes"), ids=lambda v: str(v)[:40])
def test_the_files_programmes_and_runs_normalise(name: str, case: dict[str, Any]) -> None:
    parsed = parse_export(json.dumps(case["input"]))
    out = {k: v for k, v in parsed.items() if k in ("programmes", "runs")}
    assert out == case["expected"]


def test_a_start_a_change_an_end_and_a_reopen_have_a_last_day(
    client: TestClient, config: Config
) -> None:
    """A start is within 52 weeks, and the rest within 208 (K464). Each problem is a 400."""

    def day(weeks: int, days: int = 0) -> str:
        return (date.fromisoformat(TODAY) + timedelta(weeks=weeks, days=days)).isoformat()

    def late(field: str, message: str) -> dict[str, Any]:
        return {"error": "invalid", "errors": [{"path": field, "message": message}]}

    sign_up(client, config)
    programme = library(client)
    for on in (day(52, 1), "9999-12-31"):
        for path in ("start", "preview"):
            r = client.post(f"/api/programmes/{programme}/{path}", json={"start": on})
            by = "a programme starts by 22 October 2027 at the latest."
            assert (r.status_code, r.json()) == (400, late("start", by))
    assert start(client, programme, start=day(52)).status_code == 201

    tracker = start(client, programme, start=TODAY).json()["tracker"]["id"]
    for on in (day(208, 1), "9999-12-31"):
        r = change(client, tracker, SQUAT_50, on)
        by = "a change starts by 18 October 2030 at the latest."
        assert (r.status_code, r.json()) == (400, late("from", by))
        r = client.post(f"/api/runs/{tracker}/end", json={"from": on})
        by = "the programme ends by 18 October 2030 at the latest."
        assert (r.status_code, r.json()) == (400, late("from", by))
    assert client.post(f"/api/runs/{tracker}/end", json={"from": TODAY}).status_code == 200
    r = client.post(f"/api/runs/{tracker}/reopen", json={"from": day(208, 1), "rev": "x"})
    by = "the programme re-opens by 18 October 2030 at the latest."
    assert (r.status_code, r.json()) == (400, late("from", by))


def test_two_first_reads_of_the_day_seal_each_day_once(
    client: TestClient, config: Config, clock: Clock, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Another read seals the days between this read's load and its write lock. This one then
    seals from what is stored by then, not from what it loaded."""
    tracker = started(client, config, on=TODAY)["tracker"]["id"]
    go_to(clock, "2026-10-28")
    uid = rows(config, "SELECT id FROM users")[0][0]
    when = store.When(clock.now, config.timezone)
    real, others = run_store.load_run, 0

    def load(conn: sqlite3.Connection, *args: Any) -> Any:
        nonlocal others
        loaded = real(conn, *args)
        if others == 0:
            others += 1
            other = connect(config.db_path)
            try:
                run_store.read_run(other, uid, tracker, when)
            finally:
                other.close()
        return loaded

    monkeypatch.setattr(run_store, "load_run", load)
    conn = connect(config.db_path)
    try:
        assert run_store.read_run(conn, uid, tracker, when) is not None
    finally:
        conn.close()
    assert [day[0] for day in sealed(config)] == [
        (date.fromisoformat(THIS_WEEK) + timedelta(days=n)).isoformat() for n in range(9)
    ]


def test_programmes_are_worked_out_one_request_at_a_time(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A long programme's answer takes much memory while it is made, so opening, changing and
    previewing one, an import, a Work chart and an account's whole data share one turn. Other
    requests don't wait."""
    sign_up(client, config)
    making: list[str] = []
    most: list[int] = []

    def slow(name: str) -> Callable[..., Any]:
        def work(*_: Any, **__: Any) -> dict[str, Any]:
            making.append(name)
            most.append(len(making))
            time.sleep(0.03)
            making.remove(name)
            return {"exportedAt": "2026-12-29T12:00:00.000Z"}

        return work

    routes = {
        "run_store.read_run": ("GET", "/api/runs/p1", None),
        "run_changes.change_run": (
            "POST",
            "/api/runs/p1/changes",
            {"change": {}, "from": "2026-12-16"},
        ),
        "run_store.tracker_work": ("GET", "/api/trackers/exercise/work", None),
        "transfer.export_file": ("GET", "/api/export", None),
        "transfer.import_data": ("POST", "/api/import", {"format": "tracker-export", "version": 7}),
    }
    for name in routes:
        monkeypatch.setattr(f"tracker_api.{name}", slow(name))
    monkeypatch.setattr(queues, "MAX_PLACES", 15)
    with ThreadPoolExecutor(15) as pool:
        sent = [
            pool.submit(client.request, method, path, json=body)
            for method, path, body in list(routes.values()) * 3
        ]
        assert client.get("/api/trackers").status_code != 503
        assert {f.result().status_code for f in sent} == {200}
    assert len(most) == 15
    assert max(most) == 1


def test_a_files_run_stops_at_the_first_day_past_30_activities(
    client: TestClient, config: Config, clock: Clock, caplog: pytest.LogCaptureFixture
) -> None:
    """It isn't worked out to its end first, and the log says why it was passed over."""
    alices_run(client, config, clock)
    file = client.get("/api/export").json()
    file["runs"][0].update(days=[], marks=[], changes=added(26))
    days = 0
    settle = programme_replay._Sim._settle

    def counted(sim: programme_replay._Sim, day: date) -> None:
        nonlocal days
        days += 1
        settle(sim, day)

    with pytest.MonkeyPatch.context() as patch, other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        patch.setattr(programme_replay._Sim, "_settle", counted)
        with caplog.at_level("INFO", logger="tracker_api.transfer"):
            assert post_import(bob, file).json()["runs"] == 0
    first = date.fromisoformat(file["runs"][0]["start"])
    assert days <= 2 * ((date.fromisoformat(NEXT_MONDAY) - first).days + 1)
    assert "passed over" in caplog.text


@pytest.mark.parametrize("asks", ["app", "agent"])
def test_an_account_waits_for_at_most_12_large_answers(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch, asks: str
) -> None:
    """One more gets a 503 with no error code, which the app reads as offline. An agent gets an
    error it can read, for the call it sent. The places are free again after."""
    sign_up(client, config)
    token = client.post("/api/tokens", json={"name": "t", "scope": "read"}).json()["token"]
    go = threading.Event()

    def stuck(*_: Any, **__: Any) -> dict[str, Any]:
        assert go.wait(20)
        return {}

    def ask() -> Response:
        if asks == "app":
            return client.get("/api/runs/p1")
        return call(client, "tools/call", {"name": "goals", "arguments": {}}, token=token)

    monkeypatch.setattr(run_store, "read_run", stuck)
    monkeypatch.setattr(insights, "goals", stuck)
    assert queues.MAX_PLACES == 12
    with ThreadPoolExecutor(15) as pool:
        sent = [pool.submit(ask) for _ in range(15)]
        try:
            refused = [f.result() for f in islice(as_completed(sent, timeout=10), 3)]
        finally:
            go.set()
        answers = [f.result() for f in sent]
    if asks == "app":
        assert [(r.status_code, r.text, r.headers["Retry-After"]) for r in refused] == [
            (503, "busy", "5")
        ] * 3
        assert sorted(r.status_code for r in answers) == [200] * 12 + [503] * 3
    else:
        assert {r.status_code for r in answers} == {200}
        assert [r.json() for r in refused] == [
            {"jsonrpc": "2.0", "id": 1, "error": {"code": -32000, "message": queues.AGENT_BUSY}}
        ] * 3
        assert sum("result" in r.json() for r in answers) == 12
    assert ask().status_code == 200


def test_one_account_has_one_large_answer_at_a_time(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Page loads have a line of their own, and an account's page still waits for its own run."""
    sign_up(client, config)
    go, reading = threading.Event(), threading.Event()

    def stuck(*_: Any, **__: Any) -> dict[str, Any]:
        reading.set()
        assert go.wait(20)
        return {}

    monkeypatch.setattr(run_store, "read_run", stuck)
    monkeypatch.setattr(data, "state", lambda *_, **__: {})
    with ThreadPoolExecutor(2) as pool:
        run = pool.submit(client.get, "/api/runs/p1")
        try:
            assert reading.wait(10)
            page = pool.submit(client.get, "/api/state")
            assert not wait([page], timeout=0.3).done
        finally:
            go.set()
        assert run.result().status_code == page.result().status_code == 200


def test_an_agents_turn_is_over_before_its_answer_is_sent() -> None:
    """A slow reader holds its own account's place, and never the turn everybody shares."""

    async def run() -> list[tuple[bool, bool]]:
        large, one_sum, mine = asyncio.Semaphore(1), asyncio.Semaphore(1), asyncio.Semaphore(1)
        held: list[tuple[bool, bool]] = []

        async def receive() -> dict[str, Any]:
            return {"type": "http.request", "body": b"{}"}

        async def send(_: Any) -> None:
            held.append((large.locked() or one_sum.locked(), mine.locked()))

        async def answers(_: Any, __: Any, send: Any) -> None:
            assert large.locked() and one_sum.locked() and mine.locked()
            await send({"type": "http.response.start"})

        access = TrackerAccess.model_construct(user=SimpleNamespace(user_id=1))
        calls = queues.AgentCalls(answers, lambda _: large, lambda _: mine, one_sum)
        scope = {"user": SimpleNamespace(access_token=access)}
        await calls(scope, receive, send)
        assert not (large.locked() or one_sum.locked() or mine.locked())
        return held

    assert asyncio.run(run()) == [(False, True)]


#: The signed-in routes that work out no programme and read no account whole. A new route that
#: does either takes `SumTurn`; one that doesn't goes here.
WITHOUT_A_TURN = """
GET /api/ask
DELETE /api/ask/conversations
GET /api/ask/conversations
DELETE /api/ask/conversations/{conversation_id}
GET /api/ask/conversations/{conversation_id}
POST /api/auth/confirm/resend
POST /api/auth/keep
GET /api/auth/me
GET /api/connections
DELETE /api/connections/{grant_id}
PUT /api/details/{section}/{item_id}
PUT /api/details/{section}/{item_id}/{week}
PUT /api/plans/{section}/{week}
GET /api/programmes
POST /api/programmes
POST /api/programmes/validate
DELETE /api/programmes/{programme_id}
GET /api/programmes/{programme_id}
PUT /api/programmes/{programme_id}
POST /api/programmes/{programme_id}/publish
PUT /api/rest/{section}/{week}/{day}
PUT /api/settings
GET /api/shared-programmes
DELETE /api/shared-programmes/{shared_id}
GET /api/shared-programmes/{shared_id}
POST /api/shared-programmes/{shared_id}/copy
PUT /api/ticks/{section}/{week}/{item_id}/{day}
GET /api/tokens
POST /api/tokens
DELETE /api/tokens/{prefix}
GET /api/trackers
POST /api/trackers
PATCH /api/trackers/{tracker_id}
"""


def test_every_route_takes_a_turn_or_is_known_not_to_need_one(client: TestClient) -> None:
    def names(dependant: Any) -> set[str]:
        found = {getattr(dependant.call, "__name__", "")}
        return found.union(*(names(d) for d in dependant.dependencies))

    without = set()
    for route in client.app.routes:  # type: ignore[attr-defined]
        if isinstance(route, APIRoute):
            used = names(route.dependant)
            if "current_user" in used and not used & {"sum_turn", "read_turn", "brief_turn"}:
                without |= {f"{method} {route.path}" for method in route.methods or ()}
    assert without == set(WITHOUT_A_TURN.strip().splitlines())


def test_a_turn_is_given_back_once_its_route_returns(client: TestClient) -> None:
    """Without `scope="function"`, FastAPI holds a dependency until the answer is sent, and a slow
    reader would hold a turn everybody waits for. Each file of routes has to say it."""
    turns = {"sum_turn", "read_turn", "brief_turn", "signed_in_json", "import_text"}
    seen = set()

    def held(dependant: Any) -> list[str]:
        name = getattr(dependant.call, "__name__", "")
        if name in turns:
            seen.add(name)
        found = [name] if name in turns and dependant.scope != "function" else []
        return found + [n for d in dependant.dependencies for n in held(d)]

    routes = [r for r in client.app.routes if isinstance(r, APIRoute)]  # type: ignore[attr-defined]
    assert {r.path: held(r.dependant) for r in routes if held(r.dependant)} == {}
    assert seen == turns


def test_a_page_reads_its_data_while_somebody_elses_programme_is_worked_out(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Page loads have a line of their own, one at a time as well."""
    signed_in = []
    for email in ("alice@example.com", "bob@example.com"):
        client.cookies.clear()
        sign_up(client, config, email)
        signed_in.append({"Cookie": f"{config.cookie_name}={client.cookies[config.cookie_name]}"})
    client.cookies.clear()
    alice, bob = signed_in
    go = threading.Event()
    reading = most = 0

    def stuck(*_: Any, **__: Any) -> dict[str, Any]:
        assert go.wait(20)
        return {}

    def read(*_: Any, **__: Any) -> dict[str, Any]:
        nonlocal reading, most
        reading += 1
        most = max(most, reading)
        time.sleep(0.03)
        reading -= 1
        return {}

    monkeypatch.setattr(run_store, "read_run", stuck)
    monkeypatch.setattr(data, "state", read)
    with ThreadPoolExecutor(5) as pool:
        run = pool.submit(client.get, "/api/runs/p1", headers=alice)
        try:
            pages = [pool.submit(client.get, "/api/state", headers=bob) for _ in range(4)]
            assert [f.result(timeout=10).status_code for f in pages] == [200] * 4
        finally:
            go.set()
        assert run.result().status_code == 200
    assert most == 1


def test_waiting_answers_leave_room_for_other_requests(
    client: TestClient, config: Config, monkeypatch: pytest.MonkeyPatch
) -> None:
    """All accounts together wait for at most MAX_SUMS large answers and MAX_READS page loads,
    fewer than the server takes, and neither uses up the other's places."""
    assert queues.MAX_SUMS + queues.MAX_READS < 40  # api/Dockerfile's --limit-concurrency
    accounts = []
    for name in ("alice", "bob", "carol"):
        client.cookies.clear()
        sign_up(client, config, f"{name}@example.com")
        accounts.append({"Cookie": f"{config.cookie_name}={client.cookies[config.cookie_name]}"})
    client.cookies.clear()
    alice, bob, carol = accounts
    go = threading.Event()

    def stuck(*_: Any, **__: Any) -> dict[str, Any]:
        assert go.wait(20)
        return {}

    monkeypatch.setattr(run_store, "read_run", stuck)
    monkeypatch.setattr(data, "state", stuck)
    monkeypatch.setattr(queues, "MAX_SUMS", 3)
    monkeypatch.setattr(queues, "MAX_READS", 2)

    def refused(sent: list[Future[Any]], n: int) -> None:
        got = [f.result() for f in islice(as_completed(sent, timeout=10), n)]
        assert [r.status_code for r in got] == [503] * n

    with ThreadPoolExecutor(12) as pool:
        try:
            runs = [pool.submit(client.get, "/api/runs/p1", headers=a) for a in (alice, bob) * 2]
            refused(runs, 1)
            pages = [pool.submit(client.get, "/api/state", headers=carol) for _ in range(3)]
            refused(pages, 1)
            assert client.get("/api/auth/me", headers=carol).status_code == 200
        finally:
            go.set()
        assert sorted(f.result().status_code for f in runs) == [200] * 3 + [503]
        assert sorted(f.result().status_code for f in pages) == [200] * 2 + [503]


@pytest.mark.parametrize(
    ("body", "status"),
    [
        (b'{"jsonrpc": "2.0", "id": "a-1", "method": "tools/call"}', 200),
        (b'{"jsonrpc": "2.0", "method": "notifications/initialized"}', 503),
        (b"[1]", 503),
        (b"{not json", 503),
        (b'{"id": 1, "x": "' + b"y" * queues.LARGE_BODY + b'"}', 503),
    ],
    ids=["a call", "a notification", "a list", "not JSON", "too large to parse"],
)
def test_a_busy_server_answers_an_agents_call_in_words(body: bytes, status: int) -> None:
    answer = queues.agent_busy(body)
    assert answer.status_code == status
    if status == 200:
        assert json.loads(bytes(answer.body))["id"] == "a-1"
