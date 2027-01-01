"""The order of the programmes over REST (docs/specs/2027-01-01-programme-order.md): John's own
week, from Mon 28 Dec 2026, as the server keeps it, works it out and changes it."""

import json
from collections.abc import Callable, Mapping, Sequence
from datetime import date, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tracker_api import order_store, run_store, store
from tracker_api.config import Config
from tracker_api.db import connect

from .conftest import Clock
from .test_api import other_client, post_import, sign_up
from .test_programmes_api import add
from .test_runs_api import apply, go_to, rows, start

MON, TUE, WED, THU, FRI, SAT, SUN = (
    (date(2026, 12, 28) + timedelta(days=n)).isoformat() for n in range(7)
)
NEXT = [(date(2027, 1, 4) + timedelta(days=n)).isoformat() for n in range(7)]

KETTLEBELLS = {
    "swing": (2, ["mon", "thu"]),
    "clean": (2, ["mon", "thu"]),
    "getup": (1, ["mon"]),
    "squat": (1, ["thu"]),
}
CLUBS = {k: (2, ["tue", "fri"]) for k in ("in", "out", "cast")}
BODY = {k: (2, ["wed", "sat"]) for k in ("push", "hang", "back", "fold", "shin", "deck")} | {
    "run": (3, ["tue", "thu", "sat"])
}


def document(name: str, activities: Mapping[str, tuple[int, Sequence[str]]]) -> dict[str, Any]:
    return {
        "format": "tracker-programme/1",
        "name": name,
        "kind": "strength",
        "weeks": 8,
        "activities": [
            {"key": k, "name": k.title(), "target": target, "sets": 3, "reps": 5}
            | ({"recommendedDays": list(days)} if days else {})
            for k, (target, days) in activities.items()
        ],
    }


Programmes = dict[str, str]


def begin(client: TestClient, name: str, activities: Any, on: str = MON) -> str:
    made = add(client, document(name, activities))
    assert made.status_code == 201, made.text
    r = start(client, made.json()["id"], start=on)
    assert r.status_code == 201, r.text
    tracker: str = r.json()["tracker"]["id"]
    return tracker


@pytest.fixture
def johns(client: TestClient, config: Config, clock: Clock) -> Programmes:
    """Alice on John's Monday, with John's three programmes started and no order."""
    go_to(clock, MON)
    sign_up(client, config)
    return {
        "K": begin(client, "Kettlebells", KETTLEBELLS),
        "H": begin(client, "Heavy Clubs", CLUBS),
        "B": begin(client, "Bodyweight", BODY),
    }


def state(client: TestClient) -> dict[str, Any]:
    r = client.get("/api/state")
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


def order(client: TestClient) -> dict[str, Any]:
    found: dict[str, Any] = state(client)["order"]
    return found


def put(client: TestClient, places: Any, rev: Any) -> Any:
    return client.put("/api/order", json={"places": places, "rev": rev})


def save(client: TestClient, johns: Programmes, letters: str) -> dict[str, Any]:
    """Arrange the order, `-` for a rest day."""
    now = state(client).get("order")
    r = put(client, [johns.get(c) for c in letters], now and now["rev"])
    assert r.status_code == 200, r.text
    saved: dict[str, Any] = r.json()["order"]
    return saved


def mark(client: TestClient, tracker: str, day: str, *items: str, to: str | None = "great") -> None:
    on = date.fromisoformat(day)
    monday = (on - timedelta(days=on.weekday())).isoformat()
    for item in items:
        r = client.put(f"/api/ticks/{tracker}/{monday}/{item}/{on.weekday()}", json={"mark": to})
        assert r.status_code == 200, r.text


def live_the_week(client: TestClient, clock: Clock, johns: Programmes) -> None:
    """What John marked from Monday to Thursday; it is Friday after."""
    go_to(clock, TUE)
    mark(client, johns["K"], TUE, "swing", "clean", "squat")
    mark(client, johns["B"], TUE, "push", "run")
    go_to(clock, WED)
    mark(client, johns["B"], WED, "push", "hang", "back", "fold")
    go_to(clock, THU)
    mark(client, johns["H"], THU, "in", "out", "cast")
    mark(client, johns["B"], THU, "push", "hang", "back", "fold", "run")
    go_to(clock, FRI)


def letters(johns: Programmes, found: Mapping[str, Any], *days: str) -> str:
    """The programme planned on each day, `-` for none."""
    names = {v: k for k, v in johns.items()}
    return "".join(names[found["days"][d]["tracker"]] if d in found["days"] else "-" for d in days)


# ---- John's week ----


def test_an_account_with_no_order_is_offered_one_from_its_recommended_days(
    client: TestClient, johns: Programmes
) -> None:
    found = state(client)
    assert "order" not in found
    names = {v: k for k, v in johns.items()} | {None: "-"}
    assert "".join(names[t] for t in found["orderOffer"]["places"]) == "KHBKHB-"
    assert found["orderOffer"]["goals"] == {johns["K"]: 2, johns["H"]: 2, johns["B"]: 2}
    assert [r["date"] for r in found["orderOffer"]["rows"]] == [MON, TUE, WED, THU, FRI, SAT, SUN]


def test_an_account_with_no_programme_has_no_order_and_no_offer(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    assert not {"order", "orderOffer"} & set(state(client))


def test_a_first_order_counts_what_was_done_this_week(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    live_the_week(client, clock, johns)
    found = save(client, johns, "KHBKHB-")
    assert found["from"] == MON and found["today"] == FRI
    assert letters(johns, found, MON, TUE, WED, THU) == "KKHH"
    assert letters(johns, found, FRI, SAT, SUN, *NEXT) == "KH-KHBKHB-"[:10]
    row = found["rows"][0]
    assert row == {
        "tracker": johns["K"],
        "items": ["swing", "clean", "squat"],
        "runs": True,
        "date": FRI,
        "done": None,
    }
    assert [(r["tracker"] == johns["B"], r["done"]) for r in found["rows"] if r["done"]] == [
        (True, THU)
    ]


def test_todays_lists_are_the_mockups(client: TestClient, clock: Clock, johns: Programmes) -> None:
    live_the_week(client, clock, johns)
    lists = save(client, johns, "KHBKHB-")["lists"]
    assert lists["today"] == {"tracker": johns["K"], "items": ["swing", "clean"]}
    assert lists["missed"] == [
        {"tracker": johns["K"], "item": "getup", "date": TUE},
        {"tracker": johns["B"], "item": "shin", "date": THU},
        {"tracker": johns["B"], "item": "deck", "date": THU},
    ]
    assert lists["tomorrow"] == {"tracker": johns["H"], "items": ["in", "out", "cast"]}
    assert not lists["restToday"] and not lists["restTomorrow"]


def test_a_mark_made_today_moves_no_row_and_tomorrow_follows_it(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    live_the_week(client, clock, johns)
    before = save(client, johns, "KHBKHB-")
    mark(client, johns["K"], FRI, "swing", "clean")
    mark(client, johns["H"], FRI, "in", "out", "cast")
    after = order(client)
    assert after["lists"] == before["lists"]
    # The clubs were done a day early, so Saturday's place is passed over.
    assert letters(johns, after, FRI, SAT, SUN) == "K-K"
    assert [r["done"] for r in after["rows"]][:3] == [None, FRI, THU]


def test_the_run_keeps_its_own_days(client: TestClient, johns: Programmes) -> None:
    found = save(client, johns, "KHBKHB-")
    assert "run" not in found["members"][0]["items"][johns["B"]]
    assert found["sessions"][johns["K"]] == {
        "count": 2,
        "items": {"swing": [1, 2], "clean": [1, 2], "getup": [1], "squat": [2]},
    }


# ---- As days go by ----


def test_days_are_kept_once_their_marks_lock(
    client: TestClient, config: Config, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    found = order(client)
    kept = rows(config, "SELECT date, tracker_id FROM programme_order_days ORDER BY date")
    assert [tuple(r) for r in kept] == [(MON, johns["K"]), (TUE, johns["K"]), (WED, johns["H"])]
    assert rows(config, "SELECT base_date FROM programme_orders")[0][0] == THU
    assert letters(johns, found, MON, TUE, WED, THU, FRI, SAT, SUN) == "KKHHKH-"


def test_a_session_marked_the_day_after_moves_the_order(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    go_to(clock, TUE)
    assert letters(johns, order(client), TUE, WED) == "KH"
    mark(client, johns["K"], MON, "swing", "clean", "getup")
    assert letters(johns, order(client), MON, TUE, WED) == "KHB"


def test_reading_every_day_or_after_a_gap_gives_the_same_order(
    client: TestClient, clock: Clock, johns: Programmes, monkeypatch: pytest.MonkeyPatch
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    go_to(clock, NEXT[3])
    # Kept from day to day, and worked out from Thursday's base in one go.
    with monkeypatch.context() as patch:
        patch.setattr(order_store, "_readable", lambda *_: False)
        at_once = order(client)
    assert order(client) == at_once
    assert letters(johns, at_once, *NEXT[:4]) == "KKKK"


# ---- Changing it ----


def test_a_change_counts_from_today_and_keeps_the_days_before(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    found = save(client, johns, "HBK-HBK")
    assert letters(johns, found, MON, TUE, WED, THU) == "KKHH"
    # Bodyweight's place, done out of turn on Thursday, is still passed over.
    assert letters(johns, found, FRI, SAT, SUN, NEXT[0]) == "HK-H"


def test_a_change_made_on_an_old_order_is_refused_with_the_new_one(
    client: TestClient, johns: Programmes
) -> None:
    old = save(client, johns, "KHBKHB-")
    new = save(client, johns, "HKBHKB-")
    r = put(client, [johns["B"]] * 7, old["rev"])
    assert r.status_code == 409
    assert r.json() == {"error": "conflict", "order": new}
    assert order(client) == new


def test_the_offer_started_as_it_is_has_the_rows_it_was_offered_with(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    """The app shows the offer's rows to change, and starts the offer before it saves the change."""
    live_the_week(client, clock, johns)
    offer = state(client)["orderOffer"]
    r = put(client, offer["places"], None)
    assert r.status_code == 200
    assert r.json()["order"]["rows"] == offer["rows"]


def test_a_first_order_made_twice_is_refused(client: TestClient, johns: Programmes) -> None:
    save(client, johns, "KHBKHB-")
    assert put(client, [None] * 7, None).json()["error"] == "conflict"


@pytest.mark.parametrize(
    "places",
    [None, "KHB", [], [None] * 6, [None] * 8, ["nobody"] * 7, [3] * 7, [["x"]] * 7, ["diet"] * 7],
)
def test_places_an_account_cant_have_are_refused(
    client: TestClient, johns: Programmes, places: Any
) -> None:
    r = put(client, places, None)
    assert (r.status_code, r.json()["error"]) == (400, "invalid")
    assert "order" not in state(client)


def test_another_accounts_programme_is_refused_and_its_order_unseen(
    client: TestClient, config: Config, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert "order" not in state(bob)
        assert put(bob, [johns["K"]] * 7, None).status_code == 400


def test_a_full_account_cant_arrange_an_order(
    client: TestClient, config: Config, clock: Clock, johns: Programmes
) -> None:
    conn = connect(config.db_path)
    when = store.When(clock.now, ZoneInfo("Europe/Amsterdam"))
    used = store.usage(conn, 1)
    with pytest.raises(store.QuotaExceeded):
        order_store.save_order(conn, 1, [johns["K"]] * 7, None, when, quota=used)
    assert rows(config, "SELECT 1 FROM programme_orders") == []
    order_store.save_order(conn, 1, [johns["K"]] * 7, None, when, quota=used + 5000)
    assert store.usage(conn, 1) > used
    conn.close()


# ---- Programmes that change ----


def test_an_activity_given_other_days_counts_from_today(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    order(client)
    found = state(client)
    rev = found["detailRevsByWeek"][johns["K"]]["getup"][MON]
    r = client.put(
        f"/api/details/{johns['K']}/getup/{MON}",
        json={"details": {"recommendedDays": ["mon", "thu"]}, "rev": rev},
    )
    assert r.status_code == 200, r.text
    after = order(client)
    assert after["days"][FRI]["items"] == ["swing", "clean", "getup", "squat"]
    assert after["days"][TUE]["items"] == ["swing", "clean", "getup"]
    assert order(client) == after


def test_an_ended_programmes_places_are_rest_days(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    r = client.post(f"/api/runs/{johns['H']}/end", json={"from": TUE})
    assert r.status_code == 200, r.text
    found = order(client)
    assert letters(johns, found, MON, TUE, WED, THU, FRI, SAT, SUN) == "K-BK-B-"
    assert [r["runs"] for r in found["rows"]] == [True, False, True, True, False, True, False]
    go_to(clock, TUE)
    found = order(client)
    assert johns["H"] not in found["goals"]
    # Its place may stay, and it can't get a new one.
    saved = put(client, [johns["H"], *[johns["K"]] * 6], found["rev"])
    assert saved.status_code == 200, saved.text


def test_a_restarted_programme_takes_its_places(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    new = restart(client, johns["K"], THU)
    found = order(client)
    assert found["days"][MON]["tracker"] == johns["K"]
    assert found["days"][THU] == {"tracker": new, "items": ["swing", "clean", "getup"]}
    assert [s["from"] for s in found["members"]] == [MON, THU]
    go_to(clock, THU)
    assert new in {r["tracker"] for r in order(client)["rows"]}


def restart(client: TestClient, tracker: str, on: str) -> str:
    path = f"/api/runs/{tracker}/restart"
    preview = client.post(path, json={"start": on})
    assert preview.status_code == 200, preview.text
    made = client.post(path, json={"start": on, "preview": False, "rev": preview.json()["rev"]})
    assert made.status_code in (200, 201), made.text
    new: str = made.json()["tracker"]["id"]
    return new


@pytest.mark.parametrize(("first", "second"), [(MON, MON), (TUE, THU), (THU, TUE)])
def test_a_programme_restarted_twice_keeps_its_places(
    client: TestClient, clock: Clock, johns: Programmes, first: str, second: str
) -> None:
    save(client, johns, "KHBKHB-")
    newest = restart(client, restart(client, johns["K"], first), second)
    go_to(clock, THU)
    found = order(client)["rows"]
    assert [r["runs"] for r in found if r["tracker"] == newest] == [True, True]
    assert {r["tracker"] for r in found} == {newest, johns["H"], johns["B"], None}


def test_a_restart_from_tomorrow_shows_today(client: TestClient, johns: Programmes) -> None:
    save(client, johns, "HKBKHB-")
    new = restart(client, johns["K"], TUE)
    found = order(client)
    assert found["lists"]["tomorrow"] == {"tracker": new, "items": ["swing", "clean", "getup"]}
    assert found["lists"]["restTomorrow"] is False
    assert found["days"][TUE]["tracker"] == new
    # Every place has its day, and rests only where a rest day is.
    assert [r["date"] for r in found["rows"]] == [MON, TUE, WED, THU, FRI, SAT, SUN]
    assert [r["runs"] for r in found["rows"]] == [True] * 6 + [False]


def test_a_run_that_cant_be_read_rests_and_nothing_is_kept_meanwhile(
    client: TestClient, config: Config, clock: Clock, johns: Programmes, monkeypatch: Any
) -> None:
    save(client, johns, "KHBKHB-")
    go_to(clock, THU)
    real = run_store.load_run

    def broken(conn: Any, user_id: int, tracker: str, when: Any) -> Any:
        if tracker == johns["H"]:
            raise ValueError("broken")
        return real(conn, user_id, tracker, when)

    with monkeypatch.context() as patch:
        patch.setattr(run_store, "load_run", broken)
        assert order(client) is not None
        assert rows(config, "SELECT 1 FROM programme_order_days") == []
    assert order(client) is not None
    assert len(rows(config, "SELECT 1 FROM programme_order_days")) == 2


def test_a_stored_order_that_doesnt_read_leaves_the_state_answering(
    client: TestClient, config: Config, johns: Programmes, caplog: pytest.LogCaptureFixture
) -> None:
    save(client, johns, "KHBKHB-")
    conn = connect(config.db_path)
    conn.execute("UPDATE programme_orders SET state_json = '{}'")
    conn.close()
    assert not {"order", "orderOffer"} & set(state(client))
    assert "the order can't be read" in caplog.text


# ---- Export and import ----


def exported(client: TestClient) -> dict[str, Any]:
    r = client.get("/api/export")
    assert r.status_code == 200, r.text
    found: dict[str, Any] = r.json()
    return found


def test_an_export_carries_the_order_and_an_import_gives_it_back(
    client: TestClient, config: Config, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    before, file = order(client), exported(client)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file)
        assert r.status_code == 200, r.text
        assert r.json()["order"] is True
        assert order(bob) == before
        # An account with an order keeps its own.
        assert post_import(bob, file).json()["order"] is False


def test_an_export_without_an_order_says_nothing_of_it(
    client: TestClient, johns: Programmes
) -> None:
    assert "order" not in exported(client)


def without_a_run(file: dict[str, Any]) -> None:
    file["runs"].pop()


def with_no_state(file: dict[str, Any]) -> None:
    file["order"]["state"] = {}


def from_long_ago(file: dict[str, Any]) -> None:
    file["order"]["first"] = file["order"]["base"] = "0001-01-01"


def from_the_future(file: dict[str, Any]) -> None:
    file["order"]["base"] = "2999-01-01"


def with_odd_days(file: dict[str, Any]) -> None:
    file["order"]["days"] = {MON: {"tracker": "x", "items": [3]}}


def with_odd_spans(file: dict[str, Any]) -> None:
    file["order"]["spans"] = [{"from": "then"}]


def with_no_edits(file: dict[str, Any]) -> None:
    del file["order"]["edits"]


def with_no_turns(file: dict[str, Any]) -> None:
    file["order"]["state"]["turns"] = {}


def with_many_edits(file: dict[str, Any]) -> None:
    days = (date.fromisoformat(MON) + timedelta(days=n) for n in range(5000))
    file["order"]["edits"] = [{"day": d.isoformat()} for d in days]


def with_many_sessions(file: dict[str, Any]) -> None:
    for turns in file["order"]["state"]["turns"].values():
        turns["sessions"] = [["swing"]] * 5000


def with_long_sessions(file: dict[str, Any]) -> None:
    tracker = file["runs"][0]["tracker"]
    long = {tracker: [[str(n) for n in range(5000)]]}
    file["order"]["edits"] = [{"day": MON, "sessions": long}]


@pytest.mark.parametrize(
    "spoil",
    [
        without_a_run,
        with_no_state,
        from_long_ago,
        from_the_future,
        with_odd_days,
        with_odd_spans,
        with_no_edits,
        with_no_turns,
        with_many_edits,
        with_many_sessions,
        with_long_sessions,
    ],
)
def test_a_files_order_that_doesnt_fit_is_left_out(
    client: TestClient,
    config: Config,
    johns: Programmes,
    spoil: Callable[[dict[str, Any]], None],
) -> None:
    save(client, johns, "KHBKHB-")
    file = json.loads(json.dumps(exported(client)))
    spoil(file)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        r = post_import(bob, file)
        assert r.status_code == 200, r.text
        assert r.json()["order"] is False
        assert "order" not in state(bob)


def test_what_a_files_order_has_of_other_programmes_is_dropped(
    client: TestClient, config: Config, johns: Programmes
) -> None:
    """As an account's own order has of a programme removed since."""
    save(client, johns, "KHBKHB-")
    before, file = order(client), exported(client)
    turns = file["order"]["state"]["turns"]
    turns |= {f"gone{n}": turns[johns["K"]] for n in range(3)}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["order"] is True
        assert order(bob)["rows"] == before["rows"]
        assert set(exported(bob)["order"]["state"]["turns"]) == set(johns.values())


def test_an_order_saved_while_a_read_takes_up_new_sessions_is_kept(
    client: TestClient, config: Config, clock: Clock, johns: Programmes, monkeypatch: Any
) -> None:
    found = save(client, johns, "KHBKHB-")
    rev = state(client)["detailRevsByWeek"][johns["K"]]["getup"][MON]
    real = order_store._fresh_sessions
    calls = []

    def meanwhile(*args: Any) -> Any:
        """Another device saves between this read's look at the order and its write."""
        fresh = real(*args)
        calls.append(1)
        if len(calls) == 1:
            other = connect(config.db_path)
            when = store.When(clock.now, ZoneInfo("Europe/Amsterdam"))
            order_store.save_order(other, 1, [johns["B"]] * 7, None, when, quota=10**9)
            other.close()
        return fresh

    r = client.put(
        f"/api/details/{johns['K']}/getup/{MON}",
        json={"details": {"recommendedDays": ["mon", "thu"]}, "rev": rev},
    )
    assert r.status_code == 200, r.text
    with monkeypatch.context() as patch:
        # The save's own check of `rev` isn't what is tested: take the order as it stands.
        patch.setattr(order_store, "_fresh_sessions", meanwhile)
        patch.setattr(order_store, "_rev", lambda *_: None)
        order(client)
    assert {row["tracker"] for row in order(client)["rows"]} == {johns["B"]}
    assert found["rows"][0]["tracker"] == johns["K"]


def test_a_files_planned_days_outside_its_order_are_left_out(
    client: TestClient, config: Config, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    live_the_week(client, clock, johns)
    order(client)
    file = exported(client)
    day = file["order"]["days"][MON]
    file["order"]["days"] |= {"2020-01-06": day, NEXT[6]: day}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, file).json()["order"] is True
        found = order(bob)["days"]
    assert MON in found
    assert not {"2020-01-06", NEXT[6]} & set(found)


def test_a_missed_activity_that_todays_session_has_is_listed_once(
    client: TestClient, clock: Clock, johns: Programmes
) -> None:
    save(client, johns, "KKBKHB-")
    # Two of three make it a session, and the swing was left out of it.
    mark(client, johns["K"], MON, "clean", "getup")
    go_to(clock, TUE)
    lists = order(client)["lists"]
    assert lists["today"] == {"tracker": johns["K"], "items": ["swing", "clean", "squat"]}
    assert lists["missed"] == []


@pytest.mark.parametrize(
    "body",
    [
        {"type": "end-activity", "activity": "getup"},
        {"type": "pause-activity", "activity": "getup"},
    ],
)
def test_a_missed_activity_the_programme_ended_or_paused_is_listed_no_more(
    client: TestClient, clock: Clock, johns: Programmes, body: dict[str, Any]
) -> None:
    save(client, johns, "KHBKHB-")
    mark(client, johns["K"], MON, "swing", "clean")
    go_to(clock, TUE)
    assert [m["item"] for m in order(client)["lists"]["missed"]] == ["getup"]
    apply(client, johns["K"], body, TUE)
    assert order(client)["lists"]["missed"] == []


def test_a_files_order_never_replaces_the_accounts(
    client: TestClient, config: Config, johns: Programmes
) -> None:
    save(client, johns, "KHBKHB-")
    file = exported(client)
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        own = {"K": begin(bob, "Rowing", CLUBS)}
        before = save(bob, own, "K-K-K--")
        # The file's programmes are new to the account, and still its order stays out.
        added = post_import(bob, file).json()
        assert (added["runs"], added["order"]) == (3, False)
        assert order(bob) == before
