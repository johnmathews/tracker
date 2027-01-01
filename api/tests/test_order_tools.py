"""The order of the programmes for agents and Ask (docs/specs/2027-01-01-programme-order.md §8):
`list_programmes`, `set_programme_order`, and each activity's `planned_days`. John's own week, as
in `test_order_api`, over MCP with a token."""

import json
import sqlite3
from collections.abc import Iterator
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tracker_api import api_tokens, ask, auth, order_store, store
from tracker_api.app import create_app
from tracker_api.config import Config

from .conftest import ORIGIN, Clock
from .test_api import sign_up
from .test_ask import KEY, Upstream, answer, ask_events, tool_round
from .test_mcp import broken_run, call, refused, result, tool, write
from .test_order_api import (
    BODY,
    CLUBS,
    FRI,
    KETTLEBELLS,
    MON,
    NEXT,
    SAT,
    SUN,
    THU,
    Programmes,
    begin,
    live_the_week,
    save,
    state,
)
from .test_runs_api import go_to, rows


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


@pytest.fixture
def writer(conn: sqlite3.Connection, config: Config, johns: Programmes) -> str:
    """A write token of Alice's, named as an agent's connection is."""
    return api_tokens.create_token(conn, config, "alice@example.com", "agent", "write")


# --- list_programmes ------------------------------------------------------------------------------


def test_list_programmes_gives_the_seven_places_from_today_in_names_and_days(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    live_the_week(client, clock, johns)
    save(client, johns, "KHBKHB-")
    places = tool(client, writer, "list_programmes")["order"]
    assert places[0] == {
        "place": "Kettlebells",
        "tracker": johns["K"],
        "activities": ["Swing", "Clean", "Squat"],
        "rest": False,
        "day": "fri",
        "date": FRI,
        "done": None,
    }
    assert [(p["place"], p["day"]) for p in places] == [
        ("Kettlebells", "fri"),
        ("Heavy Clubs", "sat"),
        ("Bodyweight", None),
        ("rest", "sun"),
        ("Kettlebells", "mon"),
        ("Heavy Clubs", "tue"),
        ("Bodyweight", "wed"),
    ]
    # Bodyweight's session was done out of turn on Thursday, so its next place is passed over.
    assert (places[2]["date"], places[2]["done"]) == (None, THU)
    assert places[3] == {
        "place": "rest",
        "tracker": None,
        "activities": [],
        "rest": True,
        "day": "sun",
        "date": SUN,
        "done": None,
    }


def test_list_programmes_says_a_place_whose_programme_has_nothing_to_do_is_a_rest(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    save(client, johns, "KHBKHB-")
    r = client.post(f"/api/runs/{johns['H']}/end", json={"from": THU})
    assert r.status_code == 200, r.text
    places = tool(client, writer, "list_programmes")["order"]
    assert [(p["place"], p["rest"]) for p in places[3:6]] == [
        ("Kettlebells", False),
        ("Heavy Clubs", True),
        ("Bodyweight", False),
    ]


def test_list_programmes_gives_no_order_for_an_account_with_none(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    assert tool(client, writer, "list_programmes")["order"] is None


def test_an_order_that_cant_be_read_leaves_the_tools_answering(
    client: TestClient,
    conn: sqlite3.Connection,
    johns: Programmes,
    writer: str,
    caplog: pytest.LogCaptureFixture,
) -> None:
    save(client, johns, "KHBKHB-")
    conn.execute("UPDATE programme_orders SET state_json = '{}'")
    listed = tool(client, writer, "list_programmes")
    assert listed["order"] is None
    assert len(listed["runs"]) == 3
    assert "the order can't be read" in caplog.text


# --- set_programme_order --------------------------------------------------------------------------

TURNS = ["Kettlebells", "Heavy Clubs", "Bodyweight", "Kettlebells", "Heavy Clubs", "Bodyweight"]
WEEK = [*TURNS, "rest"]
OTHER = ["Heavy Clubs", "Kettlebells", "rest", "Bodyweight", "rest", "rest", "rest"]


def arrange(client: TestClient, token: str, places: Any, **extra: Any) -> Any:
    return write(client, token, "set_programme_order", {"places": places, **extra})


def arranged(client: TestClient, token: str, places: Any) -> Any:
    """Preview an order, then confirm it with the preview's rev."""
    rev = arrange(client, token, places)["rev"]
    out = arrange(client, token, places, confirm=True, rev=rev)
    assert out["preview"] is False, out
    return out


def names(out: dict[str, Any]) -> list[str]:
    return [p["place"] for p in out["order"]]


def stored(config: Config) -> list[tuple[Any, ...]]:
    """Everything the account's order has in the database."""
    return [
        tuple(r)
        for table in ("programme_orders", "programme_order_days")
        for r in rows(config, f"SELECT * FROM {table}")  # noqa: S608
    ]


def test_a_preview_writes_nothing_and_its_rev_saves_the_order(
    client: TestClient, config: Config, clock: Clock, johns: Programmes, writer: str
) -> None:
    live_the_week(client, clock, johns)
    preview = arrange(client, writer, WEEK)
    assert (preview["preview"], preview["stale"]) == (True, False)
    assert preview["message"].startswith("Nothing has changed yet.")
    assert f"confirm true and rev {preview['rev']}." in preview["message"]
    assert [(p["place"], p["date"]) for p in preview["order"][:2]] == [
        ("Kettlebells", FRI),
        ("Heavy Clubs", SAT),
    ]
    assert stored(config) == []
    assert "order" not in state(client)

    out = arrange(client, writer, WEEK, confirm=True, rev=preview["rev"])
    assert (out["preview"], out["stale"], out["message"]) == (False, False, "Saved the order.")
    assert out["order"] == preview["order"]
    assert "rev" not in out
    assert tool(client, writer, "list_programmes")["order"] == out["order"]
    assert [r["date"] for r in state(client)["order"]["rows"]] == [p["date"] for p in out["order"]]


def test_a_preview_of_another_order_leaves_the_one_there_is(
    client: TestClient, config: Config, johns: Programmes, writer: str
) -> None:
    arranged(client, writer, WEEK)
    before, kept = stored(config), state(client)["order"]
    assert names(arrange(client, writer, OTHER)) == OTHER
    assert stored(config) == before
    assert state(client)["order"] == kept


def test_places_take_names_in_any_case_ids_and_rest(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    places = [" kettlebells ", johns["H"], "BODYWEIGHT", "Rest", johns["K"], "heavy clubs", "rest"]
    out = arranged(client, writer, places)
    assert [p["tracker"] for p in out["order"]] == [
        johns["K"],
        johns["H"],
        johns["B"],
        None,
        johns["K"],
        johns["H"],
        None,
    ]
    # The same places named another way are the same order, so the rev confirms them.
    rev = arrange(client, writer, OTHER)["rev"]
    ids = [johns["H"], johns["K"], "rest", johns["B"], "rest", "rest", "rest"]
    assert arrange(client, writer, ids, confirm=True, rev=rev)["preview"] is False


def test_the_message_says_which_day_the_first_place_is(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    """A first order counts from this week's Monday, and any other from today."""
    go_to(clock, FRI)
    first = arrange(client, writer, WEEK)["message"]
    assert f"Its first place is Monday {MON}'s" in first
    arranged(client, writer, WEEK)
    assert f"Its first place is today's, {FRI}" in arrange(client, writer, OTHER)["message"]


@pytest.mark.parametrize("confirm", [{"rev": "0123456789abcdef"}, {"places": OTHER}])
def test_a_confirm_with_another_rev_or_other_places_previews_again(
    client: TestClient, config: Config, johns: Programmes, writer: str, confirm: dict[str, Any]
) -> None:
    arguments = {"places": WEEK, "rev": arrange(client, writer, WEEK)["rev"], **confirm}
    out = arrange(client, writer, confirm=True, **arguments)
    assert (out["preview"], out["stale"]) == (True, True)
    assert out["rev"] != arguments["rev"]
    assert out["message"].startswith("That rev doesn't confirm this order:")
    assert names(out) == arguments["places"]
    assert stored(config) == []


def test_an_order_changed_since_the_preview_previews_again_and_writes_nothing(
    client: TestClient, config: Config, johns: Programmes, writer: str
) -> None:
    save(client, johns, "KHBKHB-")
    rev = arrange(client, writer, OTHER)["rev"]
    save(client, johns, "BHKBHK-")
    before = stored(config)
    out = arrange(client, writer, OTHER, confirm=True, rev=rev)
    assert (out["preview"], out["stale"], names(out)) == (True, True, OTHER)
    assert stored(config) == before
    assert arrange(client, writer, OTHER, confirm=True, rev=out["rev"])["preview"] is False


def test_a_rev_from_yesterday_previews_again(
    client: TestClient, config: Config, clock: Clock, johns: Programmes, writer: str
) -> None:
    """The first place is today's, so the same places a day later are another order."""
    save(client, johns, "KHBKHB-")
    rev = arrange(client, writer, OTHER)["rev"]
    go_to(clock, THU)
    state(client)  # the days that are final are stored first, as any read does
    before = stored(config)
    assert arrange(client, writer, OTHER, confirm=True, rev=rev)["stale"] is True
    assert stored(config) == before


@pytest.mark.parametrize("after", ["read_order", "preview_order"])
def test_an_order_changed_while_a_confirm_is_handled_previews_again(
    client: TestClient,
    conn: sqlite3.Connection,
    clock: Clock,
    config: Config,
    johns: Programmes,
    writer: str,
    monkeypatch: pytest.MonkeyPatch,
    after: str,
) -> None:
    """The save checks the order's own rev under the write lock, so another device's change made
    after the confirm's order was read, or its places checked, is never written over."""
    save(client, johns, "KHBKHB-")
    rev = arrange(client, writer, OTHER)["rev"]
    real = getattr(order_store, after)
    theirs = [johns[c] if c != "-" else None for c in "BHKBHK-"]

    def then_changed(*args: Any) -> Any:
        found = real(*args)
        monkeypatch.setattr(order_store, after, real)
        when = store.When(clock.now, config.timezone)
        now = order_store.read_order(conn, 1, when)
        assert now is not None
        order_store.save_order(conn, 1, theirs, now["rev"], when, quota=config.user_quota_bytes)
        return found

    monkeypatch.setattr(order_store, after, then_changed)
    out = arrange(client, writer, OTHER, confirm=True, rev=rev)
    assert (out["preview"], out["stale"], names(out)) == (True, True, OTHER)
    assert [r["tracker"] for r in state(client)["order"]["rows"]] == theirs
    assert arrange(client, writer, OTHER, confirm=True, rev=out["rev"])["preview"] is False


SEND = 'send Kettlebells, Heavy Clubs or Bodyweight, or "rest" for a rest day.'


@pytest.mark.parametrize(
    ("places", "line"),
    [
        (
            ["Kettlebels", *WEEK[1:]],
            f"- places[0]: no programme has the id or name 'Kettlebels'; {SEND}",
        ),
        ([*WEEK[:6], ""], f"- places[6]: this place is blank; {SEND}"),
        (
            ["Strength", *WEEK[1:]],
            f"- places[0]: Strength is a tracker without a programme, so it can't have a place; "
            f"{SEND}",
        ),
        (
            WEEK[:5],
            "- places: the order has seven places, and this has 5; send all seven, each a "
            'programme\'s tracker by name or id, or "rest".',
        ),
        (
            [*WEEK, "rest"],
            "- places: the order has seven places, and this has 8; send all seven, each a "
            'programme\'s tracker by name or id, or "rest".',
        ),
    ],
)
@pytest.mark.parametrize("confirm", [{}, {"confirm": True, "rev": "0123456789abcdef"}])
def test_places_an_account_cant_have_are_refused_with_what_to_send(
    client: TestClient,
    config: Config,
    johns: Programmes,
    writer: str,
    places: list[str],
    line: str,
    confirm: dict[str, Any],
) -> None:
    text = refused(client, writer, "set_programme_order", {"places": places, **confirm})
    assert text == (
        "places: the order has 1 problem, so nothing was saved. Fix each one and send it again.\n"
        + line
    )
    assert stored(config) == []


def test_every_problem_is_listed_at_once(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    places = ["Yoga", "rest", "Food", *["rest"] * 4]
    text = refused(client, writer, "set_programme_order", {"places": places, "confirm": True})
    assert "the order has 3 problems" in text
    assert "- places[0]: no programme has the id or name 'Yoga';" in text
    assert "- places[2]: Food is a tracker without a programme" in text
    assert "- rev: give the rev of the preview." in text


def test_an_ended_programme_cant_be_given_a_place_but_keeps_the_one_it_has(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    r = client.post(f"/api/runs/{johns['H']}/end", json={"from": THU})
    assert r.status_code == 200, r.text
    arranged(client, writer, WEEK)
    go_to(clock, THU)
    assert names(arranged(client, writer, [*WEEK[1:], "rest"]))[0] == "Heavy Clubs"
    arranged(client, writer, ["Kettlebells", *["rest"] * 6])
    text = refused(client, writer, "set_programme_order", {"places": WEEK})
    assert (
        "- places[1]: Heavy Clubs has ended, so it can't have a place; send Kettlebells or "
        'Bodyweight, or "rest" for a rest day.'
    ) in text


def test_a_name_two_programmes_share_is_refused_with_their_ids(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    other = begin(client, "Kettlebells", KETTLEBELLS)
    text = refused(
        client, writer, "set_programme_order", {"places": ["Kettlebells", *["rest"] * 6]}
    )
    assert "- places[0]: 2 programmes are named Kettlebells; send the id of one: " in text
    assert johns["K"] in text and other in text
    out = arranged(client, writer, [other, *["rest"] * 6])
    assert out["order"][0]["tracker"] == other


def test_a_name_an_ended_programme_shares_is_the_running_one(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    """A restart's new tracker takes the old one's name."""
    preview = write(client, writer, "restart_programme", {"tracker": johns["K"]})
    again = {"tracker": johns["K"], "confirm": True, "rev": preview["rev"]}
    new = write(client, writer, "restart_programme", again)["tracker"]["id"]
    assert arranged(client, writer, WEEK)["order"][0]["tracker"] == new


def test_a_programme_that_cant_be_read_cant_be_given_a_place(
    client: TestClient, johns: Programmes, writer: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    broken_run(monkeypatch, johns["H"])
    text = refused(client, writer, "set_programme_order", {"places": WEEK})
    assert "- places[1]: Heavy Clubs's programme can't be read right now; send" in text


def test_an_account_with_no_programme_is_told_to_start_one(
    client: TestClient, conn: sqlite3.Connection, config: Config, johns: Programmes
) -> None:
    """Another account's programmes can't be named, by name or id, and aren't told of."""
    auth.signup(conn, config, "bob@example.com", "correct horse battery")
    bobs = api_tokens.create_token(conn, config, "bob@example.com", "phone", "write")
    for place in ("Kettlebells", johns["K"]):
        arguments = {"places": [place, *["rest"] * 6]}
        text = refused(client, bobs, "set_programme_order", arguments)
        assert text.endswith(
            f"- places[0]: no programme has the id or name {place!r}; none is running: start "
            'one with start_programme, or send "rest" for a rest day.'
        )
    assert stored(config) == []


def test_a_full_account_saves_no_order(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    johns: Programmes,
    writer: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    real = order_store.save_order
    used = store.usage(conn, 1)
    monkeypatch.setattr(order_store, "save_order", lambda *a, quota: real(*a, quota=used))
    rev = arrange(client, writer, WEEK)["rev"]
    arguments = {"places": WEEK, "confirm": True, "rev": rev}
    text = refused(client, writer, "set_programme_order", arguments)
    assert text.startswith("quota: the account is full, so nothing was saved")
    assert stored(config) == []


# --- planned_days ---------------------------------------------------------------------------------


def days_of(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Each activity's planned days by its id; "none" for one the order doesn't plan."""
    return {it["id"]: it.get("planned_days", "none") for it in items}


def test_a_week_gives_the_days_the_order_plans_each_activity(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    """Past days, the days marked and the days to come, beside the recommended days."""
    live_the_week(client, clock, johns)
    save(client, johns, "KHBKHB-")
    week = tool(client, writer, "week_summary", tracker="Kettlebells")
    assert days_of(week["items"]) == {
        "swing": ["mon", "tue", "fri"],
        "clean": ["mon", "tue", "fri"],
        "getup": ["mon", "tue"],
        "squat": ["fri"],
    }
    squat = next(it for it in week["items"] if it["id"] == "squat")
    assert squat["recommended_days"] == ["thu"]
    # Bodyweight was done out of turn, so the order planned it on no day this week. The run has a
    # day of its own, so it isn't in the order.
    body = tool(client, writer, "week_summary", tracker="Bodyweight")["items"]
    assert days_of(body) == {k: "none" if k == "run" else [] for k in BODY}
    assert next(it for it in body if it["id"] == "run")["recommended_days"] == ["tue", "thu", "sat"]
    ahead = tool(client, writer, "week_summary", tracker="Kettlebells", week=NEXT[0])["items"]
    assert days_of(ahead) == {
        "swing": ["mon", "thu"],
        "clean": ["mon", "thu"],
        "getup": ["mon"],
        "squat": ["thu"],
    }


def test_the_other_week_tools_give_the_planned_days_too(
    client: TestClient, clock: Clock, johns: Programmes, writer: str
) -> None:
    """In each week's own days, and none before the order began."""
    go_to(clock, NEXT[0])
    save(client, johns, "HKBHKB-")
    weeks = tool(client, writer, "weeks", tracker="Kettlebells", start=MON, end=NEXT[0])["weeks"]
    assert set(days_of(weeks[0]["items"]).values()) == {"none"}
    assert days_of(weeks[1]["items"])["swing"] == ["tue", "fri"]
    history = tool(client, writer, "item_history", tracker="Kettlebells", item_id="squat")
    assert (history["recommended_days"], history["planned_days"]) == (["thu"], ["fri"])
    trackers = {t["name"]: t["items"] for t in tool(client, writer, "goals")["trackers"]}
    assert days_of(trackers["Heavy Clubs"]) == {k: ["mon", "thu"] for k in CLUBS}
    assert days_of(trackers["Bodyweight"])["run"] == "none"
    assert set(days_of(trackers["Strength"]).values()) == {"none"}


def test_a_programme_with_no_place_keeps_its_recommended_days_alone(
    client: TestClient, johns: Programmes, writer: str
) -> None:
    week = tool(client, writer, "week_summary", tracker="Heavy Clubs")
    assert set(days_of(week["items"]).values()) == {"none"}
    save(client, johns, "KBKB---")
    week = tool(client, writer, "week_summary", tracker="Heavy Clubs")
    assert set(days_of(week["items"]).values()) == {"none"}
    assert week["items"][0]["recommended_days"] == ["tue", "fri"]


def test_an_order_that_cant_be_read_leaves_the_week_answering(
    client: TestClient, conn: sqlite3.Connection, johns: Programmes, writer: str
) -> None:
    save(client, johns, "KHBKHB-")
    conn.execute("UPDATE programme_orders SET state_json = '{}'")
    week = tool(client, writer, "week_summary", tracker="Kettlebells")
    assert set(days_of(week["items"]).values()) == {"none"}


def test_an_ordinary_trackers_week_never_reads_the_order(
    client: TestClient, johns: Programmes, writer: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Working the order out replays every programme, which an ordinary tracker has no use for."""
    save(client, johns, "KHBKHB-")
    read: list[int] = []
    monkeypatch.setattr(order_store, "read_order", lambda *_: read.append(1))
    tool(client, writer, "week_summary", tracker="Strength")
    tool(client, writer, "weeks", tracker="Strength")
    tool(client, writer, "item_history", tracker="Strength", item_id="x")
    assert read == []
    tool(client, writer, "week_summary", tracker="Kettlebells")
    assert read == [1]


def test_the_week_tools_say_what_planned_days_are(client: TestClient, writer: str) -> None:
    listed = result(call(client, "tools/list", token=writer))["tools"]
    tools = {t["name"]: t["description"] for t in listed}
    for name in ("week_summary", "weeks", "item_history", "goals"):
        assert "`planned_days`" in tools[name], name


# --- Ask ------------------------------------------------------------------------------------------


@pytest.fixture
def upstream() -> Upstream:
    return Upstream()


@pytest.fixture
def asker(
    client: TestClient,
    conn: sqlite3.Connection,
    config: Config,
    johns: Programmes,
    upstream: Upstream,
) -> Iterator[TestClient]:
    """Alice's session in an app with Ask on, and Alice let in to it."""
    conn.execute("UPDATE users SET ask = 1")
    app = create_app(
        replace(config, anthropic_api_key=KEY), run_backups=False, ask_client=upstream.client
    )
    with TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN}) as c:
        c.cookies.update(client.cookies)
        yield c


def opening(upstream: Upstream) -> str:
    text: str = upstream.requests[0]["messages"][0]["content"][0]["text"]
    return text


def test_ask_reads_the_order_and_each_activitys_planned_days(
    client: TestClient, clock: Clock, johns: Programmes, asker: TestClient, upstream: Upstream
) -> None:
    live_the_week(client, clock, johns)
    save(client, johns, "KHBKHB-")
    args = {"tracker": johns["K"], "week": MON}
    upstream.replies = [tool_round("week_summary", args), answer("Kettlebells today.")]
    ask_events(asker, {"question": "What do I do today?", "today": FRI})
    inside = opening(upstream).split("<order>\n", 1)[1].split("\n</order>", 1)[0]
    places = [json.loads(line) for line in inside.split("\n")]
    assert [(p["place"], p["date"]) for p in places[:2]] == [
        ("Kettlebells", FRI),
        ("Heavy Clubs", SAT),
    ]
    assert places[0]["activities"] == ["Swing", "Clean", "Squat"]
    sent = upstream.requests[1]["messages"][-1]["content"][0]["content"]
    week = json.loads(sent if isinstance(sent, str) else sent[0]["text"])
    assert days_of(week["items"])["swing"] == ["mon", "tue", "fri"]


@pytest.mark.parametrize(
    ("name", "args"),
    [
        ("goals", {}),
        ("weeks", {"start": MON, "end": MON}),
        ("item_history", {"item_id": "swing", "weeks": 1}),
    ],
)
def test_asks_other_tools_give_the_planned_days(
    client: TestClient,
    johns: Programmes,
    asker: TestClient,
    upstream: Upstream,
    name: str,
    args: dict[str, Any],
) -> None:
    save(client, johns, "KHBKHB-")
    arguments = args if name == "goals" else {"tracker": johns["K"], **args}
    upstream.replies = [tool_round(name, arguments), answer("Fine.")]
    ask_events(asker, {"question": "What do I do today?", "today": MON})
    assert '\\"planned_days\\":[\\"mon\\",\\"thu\\"]' in json.dumps(
        upstream.requests[1]["messages"]
    )


def test_ask_says_nothing_of_an_order_there_isnt(asker: TestClient, upstream: Upstream) -> None:
    upstream.replies = [answer("Fine.")]
    ask_events(asker, {"question": "What do I do today?", "today": MON})
    assert "<order>" not in opening(upstream)


def test_asks_prompt_explains_the_order_and_ask_cant_change_it() -> None:
    for words in ("take turns", "planned_days", "recommended_days", "moves the rest along"):
        assert words in ask.SYSTEM_PROMPT, words
    assert "set_programme_order" not in ask.TOOL_NAMES
