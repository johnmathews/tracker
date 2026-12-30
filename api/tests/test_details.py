"""Item details (notes and fields, a document per item and week): the document's rules, the
endpoints, the state, the quota, export version 7, the import merge and the version 4 lift."""

import json
import sqlite3
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import replace
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tracker_api import store
from tracker_api.config import Config
from tracker_api.data import put_settings
from tracker_api.data import state as read_state
from tracker_api.db import connect, reading, transaction
from tracker_api.export_format import parse_export
from tracker_api.insights import details_source
from tracker_api.item_details import (
    details_fit,
    encode_details,
    normalise_details,
    normalise_details_by_week,
)
from tracker_api.shapes import (
    MAX_DETAILS_BYTES,
    MAX_DETAILS_NOTES,
    MAX_FIELD,
    MAX_FIELDS,
    Details,
    Invalid,
)
from tracker_api.store import When
from tracker_api.transfer import export_file
from tracker_api.validate import check_details_id
from tracker_api.week_store import (
    put_details,
    put_plan,
    put_plan_locked,
    set_details_locked,
    stored_items,
)

from .conftest import Clock
from .fixtures import read_fixture
from .test_api import DAY, PASSWORD, PUSHUPS, WEEK, other_client, post_import, sign_up, usage

# The conftest clock's week is WEEK, so the route without a week writes it.
EARLIER = "2026-10-12"
NEXT_WEEK = "2026-10-26"
LATER = "2026-11-02"
PU = "/api/details/exercise/pu"
PU_WEEK = f"{PU}/{WEEK}"


def state(client: TestClient) -> Any:
    return client.get("/api/state").json()


def by_week(client: TestClient, section: str = "exercise") -> Any:
    return state(client)["detailsByWeek"][section]


def shows(client: TestClient, item_id: str, week: str, section: str = "exercise") -> Any:
    """What `week` shows for the item, read from the state's rows by `details_source` (D2)."""
    rows = by_week(client, section).get(item_id, {})
    source = details_source(rows, week)
    return None if source is None else rows[source]


# --- F1: notes were one copy for every week ------------------------------------------------------


def test_a_note_belongs_to_its_week_and_later_weeks_without_a_row(
    client: TestClient, config: Config
) -> None:
    """F1. A note written on one week reached every week, so an edit in November changed what
    October showed. A note belongs to the week it is written for, and to the later weeks without
    a row of their own; a week with its own row keeps it. Plans still drop notes."""
    sign_up(client, config)
    with_note = PUSHUPS | {"notes": "Slow on the way down."}
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [with_note], "rev": 0})
    client.put(f"/api/plans/exercise/{NEXT_WEEK}", json={"items": [PUSHUPS], "rev": 0})
    plans = state(client)["exercise"]["plans"]
    assert plans[WEEK] == plans[NEXT_WEEK] == [PUSHUPS]
    r = client.put(PU_WEEK, json={"details": {"notes": "Slow on the way down."}, "rev": 0})
    assert r.json() == {"rev": 1}
    r = client.put(f"{PU}/{LATER}", json={"details": {"notes": "Faster now."}, "rev": 0})
    assert r.json() == {"rev": 1}
    assert by_week(client) == {
        "pu": {WEEK: {"notes": "Slow on the way down."}, LATER: {"notes": "Faster now."}}
    }
    assert state(client)["detailRevsByWeek"]["exercise"] == {"pu": {WEEK: 1, LATER: 1}}
    # The week after WEEK follows it; LATER and every week after it follow LATER.
    assert shows(client, "pu", NEXT_WEEK) == {"notes": "Slow on the way down."}
    assert shows(client, "pu", LATER) == {"notes": "Faster now."}
    assert shows(client, "pu", "2026-11-30") == {"notes": "Faster now."}
    # A week before every row reads the earliest (F3); an app edit asks the server to pin it (D5).
    assert shows(client, "pu", EARLIER) == {"notes": "Slow on the way down."}


def test_a_weeks_write_leaves_the_week_before_as_it_was(client: TestClient, config: Config) -> None:
    """A write for the week of 23 November leaves the week of 16 November's document as it was."""
    sign_up(client, config)
    november = {"notes": "Three sets.", "fields": {"equipment": "Bar"}}
    r = client.put(f"{PU}/2026-11-16", json={"details": november, "rev": 0})
    assert r.json() == {"rev": 1}
    r = client.put(f"{PU}/2026-11-23", json={"details": {"notes": "Four sets."}, "rev": 0})
    assert r.json() == {"rev": 1}
    assert shows(client, "pu", "2026-11-16") == november
    assert shows(client, "pu", "2026-11-23") == {"notes": "Four sets."}
    assert shows(client, "pu", "2026-11-30") == {"notes": "Four sets."}


def test_the_route_without_a_week_writes_the_current_week(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """D8: a tab on older code still saves and conflicts as before. Its route writes the current
    week's row, and its revisions are that row's, whatever other weeks hold."""
    sign_up(client, config)
    client.put(f"{PU}/{NEXT_WEEK}", json={"details": {"notes": "next"}, "rev": 0})
    assert client.put(PU, json={"details": {"notes": "Slow."}, "rev": 0}).json() == {"rev": 1}
    assert client.put(PU, json={"details": {"notes": "Slower."}, "rev": 1}).json() == {"rev": 2}
    r = client.put(PU, json={"details": {"notes": "stale"}, "rev": 1})
    conflict = {"error": "conflict", "details": {"notes": "Slower."}, "rev": 2}
    assert (r.status_code, r.json()) == (409, conflict)
    assert by_week(client) == {"pu": {WEEK: {"notes": "Slower."}, NEXT_WEEK: {"notes": "next"}}}
    exercise = state(client)["exercise"]
    assert exercise["details"] == {"pu": {"notes": "Slower."}}
    assert exercise["detailRevs"] == {"pu": 2}
    # A week on, the route writes that week's row: the next week's, at its own revision.
    clock.advance(7 * DAY)
    old = state(client)
    assert old["details"]["exercise"] == {"pu": {"notes": "next"}}
    assert old["detailRevs"]["exercise"] == {"pu": 1}
    assert client.put(PU, json={"details": {"notes": "on"}, "rev": 1}).json() == {"rev": 2}
    assert by_week(client)["pu"] == {WEEK: {"notes": "Slower."}, NEXT_WEEK: {"notes": "on"}}
    # Another week on, the current week has no row: the item reads 0 and shows the latest one.
    clock.advance(7 * DAY)
    old = state(client)
    assert old["details"]["exercise"] == {"pu": {"notes": "on"}}
    assert old["detailRevs"]["exercise"] == {"pu": 0}


def test_plans_stored_with_notes_read_without_them(client: TestClient, config: Config) -> None:
    """A plan written before details keeps its items' notes in the database until it is next
    written (migration 7 copies them, D3). Nothing reads them from there: not the state, not an
    export, and not the plan write's same-items check (P7) or its conflict copy."""
    sign_up(client, config)
    conn = connect(config.db_path)
    try:
        stored = json.dumps([PUSHUPS | {"notes": "old copy"}])
        conn.execute("INSERT INTO plans VALUES (1, 'exercise', ?, ?, 1, NULL)", (WEEK, stored))
    finally:
        conn.close()
    assert state(client)["exercise"]["plans"] == {WEEK: [PUSHUPS]}
    exported = client.get("/api/export").json()
    assert exported["sections"]["exercise"]["plans"] == {WEEK: [PUSHUPS]}
    url = f"/api/plans/exercise/{WEEK}"
    # A device that missed rev 1 sends the same items: the same plan, not a conflict.
    assert client.put(url, json={"items": [PUSHUPS], "rev": 0}).json() == {"rev": 1}
    r = client.put(url, json={"items": [], "rev": 0})
    assert (r.status_code, r.json()) == (
        409,
        {"error": "conflict", "items": [PUSHUPS], "rev": 1, "days": {}},
    )


def test_stored_items_drop_notes_and_pass_anything_else_through() -> None:
    assert stored_items('[{"id": "a", "notes": "x", "target": 2}, 3, "b"]') == [
        {"id": "a", "target": 2},
        3,
        "b",
    ]


# --- the document ---------------------------------------------------------------------------------


def test_normalise_details_trims_cuts_and_drops_blanks() -> None:
    assert normalise_details(
        {
            "notes": " \n **Slow** down.\t ",
            "fields": {"equipment": "  Mat ", "works": " \n ", "link": 3, "colour": "red"},
            "other": "ignored",
        }
    ) == {"notes": "**Slow** down.", "fields": {"equipment": "Mat", "colour": "red"}}
    assert normalise_details({}) == {}
    assert normalise_details({"notes": "   ", "fields": {"works": ""}}) == {}
    assert normalise_details({"notes": 42, "fields": ["equipment"]}) == {}
    bad: object
    for bad in (None, [], "notes", 3, True):
        assert normalise_details(bad) is None


def test_details_by_week_keep_a_cleared_week_and_drop_what_cant_be_a_row() -> None:
    """Rows by item and week, as the state carries them: a cleared week stays `{}`, since it is
    the week's own row (D2). A week that isn't a Monday key, a document that isn't an object or
    is over the cap, an unusable item id and an item left with no weeks drop out."""
    big = {"notes": "é" * MAX_DETAILS_NOTES}
    assert normalise_details_by_week(
        {
            "pu": {
                WEEK: {"notes": " Slow. ", "other": 1},
                NEXT_WEEK: {},
                LATER: {"notes": "  "},
                "2026-10-20": {"notes": "a Tuesday"},
                "2026-02-30": {"notes": "no such day"},
                "week": {"notes": "not a week"},
                EARLIER: "notes",
                "2026-11-09": big,
            },
            "sq": {"2026-10-20": {"notes": "only a Tuesday"}},
            "kh": "not weeks",
            "__proto__": {WEEK: {"notes": "x"}},
            "x" * 129: {WEEK: {"notes": "x"}},
        }
    ) == {"pu": {WEEK: {"notes": "Slow."}, NEXT_WEEK: {}, LATER: {}}}
    bad: object
    for bad in (None, [], "details", 3):
        assert normalise_details_by_week(bad) == {}


def test_notes_cut_at_twenty_thousand_code_points() -> None:
    emoji = "😀" * (MAX_DETAILS_NOTES + 5)
    out = normalise_details({"notes": emoji})
    assert out is not None
    assert out["notes"] == "😀" * MAX_DETAILS_NOTES
    # Cut, then trimmed again, as plan notes are.
    out = normalise_details({"notes": "a" * (MAX_DETAILS_NOTES - 1) + " b"})
    assert out == {"notes": "a" * (MAX_DETAILS_NOTES - 1)}


def test_field_keys_values_and_their_count() -> None:
    fields = {
        "equipment": "x" * (MAX_FIELD + 3),
        "Equipment": "capital",
        "1st": "digit first",
        "a-b": "hyphen",
        "_a": "underscore first",
        "": "empty",
        "a" * 32: "thirty-two",
        "a" * 33: "thirty-three",
        "z9_": "ok",
    }
    out = normalise_details({"fields": fields})
    assert out == {"fields": {"equipment": "x" * MAX_FIELD, "a" * 32: "thirty-two", "z9_": "ok"}}
    many = {f"f{i}": str(i) for i in range(MAX_FIELDS + 4)}
    out = normalise_details({"fields": {"blank": " ", **many}})
    assert out is not None
    # Blanks do not take a place; the first 32 that count are kept.
    assert list(out["fields"]) == [f"f{i}" for i in range(MAX_FIELDS)]


def test_the_notes_switch_is_kept_only_as_true() -> None:
    """K335: `notesHidden` hides the notes from the app's week. It stays only as true, after the
    notes and fields, and anything else is notes on show. The notes themselves are untouched."""
    assert normalise_details({"notesHidden": True, "notes": " Slow. "}) == {
        "notes": "Slow.",
        "notesHidden": True,
    }
    out = normalise_details({"notesHidden": True, "fields": {"equipment": "Mat"}, "notes": "x"})
    assert list(out or {}) == ["notes", "fields", "notesHidden"]
    assert normalise_details({"notesHidden": True}) == {"notesHidden": True}
    shown: object
    for shown in (False, None, 1, "true", [True], {"on": True}):
        assert normalise_details({"notes": "Slow.", "notesHidden": shown}) == {"notes": "Slow."}
    assert encode_details({"notes": "a", "notesHidden": True}) == '{"notes":"a","notesHidden":true}'


def test_the_notes_switch_fixture_reads_as_the_app_reads_it() -> None:
    """The shared fixture (fixtures/transfer/parse/notes-hidden.json), which the app's tests read
    too: each week's row keeps its own switch, and a row that only hides the notes stays."""
    case = read_fixture("parse/notes-hidden.json")
    rows = case["input"]["details"]["exercise"]
    expected = case["expected"]["data"]["sections"]["exercise"]["details"]
    assert normalise_details_by_week(rows) == expected
    assert expected["pu"]["2026-11-09"] == {"notesHidden": True}


def test_recommended_days_are_codes_in_week_order_each_once() -> None:
    """K415: the days an item is best done on come last in its details, and go with no day left."""
    out = normalise_details({"recommendedDays": ["sat", "wed", "sat"], "notes": "x"})
    assert out == {"notes": "x", "recommendedDays": ["wed", "sat"]}
    assert list(out) == ["notes", "recommendedDays"]
    others: list[object] = [None, [], "wed", ["Wed"], [2], [["wed"]], {"wed": True}, True]
    for other in others:
        assert normalise_details({"recommendedDays": other}) == {}, other
    assert encode_details({"recommendedDays": ["wed"]}) == '{"recommendedDays":["wed"]}'


def test_the_recommended_days_fixture_reads_as_the_app_reads_it() -> None:
    """fixtures/transfer/parse/recommended-days.json, which the app's tests read too."""
    case = read_fixture("parse/recommended-days.json")
    rows = case["input"]["details"]["exercise"]
    expected = case["expected"]["data"]["sections"]["exercise"]["details"]
    assert normalise_details_by_week(rows) == expected


def test_the_document_size_is_measured_as_stored() -> None:
    doc: Details = {"notes": "é" * MAX_DETAILS_NOTES}
    assert len(encode_details(doc).encode()) > MAX_DETAILS_BYTES
    assert not details_fit(doc)
    assert details_fit({"notes": "a" * MAX_DETAILS_NOTES})
    small: Details = {"notes": "é", "fields": {"a": "b"}}
    assert encode_details(small) == '{"notes":"é","fields":{"a":"b"}}'


# --- the endpoint ---------------------------------------------------------------------------------


def test_details_revisions_and_conflicts(client: TestClient, config: Config) -> None:
    """Each week's row has its own revision: a write conflicts only with its own week's row."""
    sign_up(client, config)
    first = {"notes": "Slow.", "fields": {"equipment": "Mat"}}
    assert client.put(PU_WEEK, json={"details": first, "rev": 0}).json() == {"rev": 1}
    second = {"notes": "Slower.", "fields": {"equipment": "Mat", "colour": "red"}}
    assert client.put(PU_WEEK, json={"details": second, "rev": 1}).json() == {"rev": 2}
    r = client.put(PU_WEEK, json={"details": {"notes": "stale"}, "rev": 1})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "details": second, "rev": 2})
    # A stale write of what the server already holds is not a conflict (P7).
    assert client.put(PU_WEEK, json={"details": second, "rev": 1}).json() == {"rev": 2}
    assert client.put(PU_WEEK, json={"details": second, "rev": 0}).json() == {"rev": 2}
    # The next week has no row yet: a stale rev conflicts with none, and rev 0 creates it.
    r = client.put(f"{PU}/{NEXT_WEEK}", json={"details": {"notes": "x"}, "rev": 2})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "details": None, "rev": 0})
    assert client.put(f"{PU}/{NEXT_WEEK}", json={"details": first, "rev": 0}).json() == {"rev": 1}
    s = state(client)
    assert s["detailsByWeek"]["exercise"] == {"pu": {WEEK: second, NEXT_WEEK: first}}
    assert s["detailRevsByWeek"]["exercise"] == {"pu": {WEEK: 2, NEXT_WEEK: 1}}
    assert s["exercise"]["details"] == {"pu": second}
    assert s["exercise"]["detailRevs"] == {"pu": 2}


def test_a_write_without_the_days_key_keeps_the_days_the_week_shows(
    client: TestClient, config: Config
) -> None:
    """K419: a tab on code older than recommended days reads them, drops them and sends the rest.
    Its note is saved and the days stay, in the week's own row and in a later week's first row.
    An empty list clears them."""
    sign_up(client, config)
    days = {"notes": "Slow.", "recommendedDays": ["wed", "sat"]}
    assert client.put(PU_WEEK, json={"details": days, "rev": 0}).json() == {"rev": 1}
    r = client.put(PU_WEEK, json={"details": {"notes": "Slower."}, "rev": 1})
    assert r.json() == {"rev": 2}
    kept = {"notes": "Slower.", "recommendedDays": ["wed", "sat"]}
    assert by_week(client) == {"pu": {WEEK: kept}}
    # A repeat of that write on a stale revision is still the same write.
    r = client.put(PU_WEEK, json={"details": {"notes": "Slower."}, "rev": 1})
    assert (r.status_code, r.json()) == (200, {"rev": 2})
    r = client.put(f"{PU}/{NEXT_WEEK}", json={"details": {"notes": "Next."}, "rev": 0})
    assert r.json() == {"rev": 1}
    assert by_week(client)["pu"][NEXT_WEEK] == {
        "notes": "Next.",
        "recommendedDays": ["wed", "sat"],
    }
    cleared = {"notes": "Slower.", "recommendedDays": []}
    assert client.put(PU_WEEK, json={"details": cleared, "rev": 2}).json() == {"rev": 3}
    assert by_week(client)["pu"][WEEK] == {"notes": "Slower."}


def test_a_stale_rev_for_missing_details_conflicts_with_none(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    r = client.put(PU, json={"details": {"notes": "x"}, "rev": 3})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "details": None, "rev": 0})


# --- JOH-9: the server writes an edit's pins ------------------------------------------------------

#: Weeks before EARLIER, for rows older than the ones above.
TWO_BACK = "2026-10-05"
OLD = "2026-09-28"


def put_pinned(client: TestClient, week: str, notes: str, rev: int = 0) -> Any:
    """Write `notes` as the week's row, asking the server to pin its neighbours."""
    return client.put(f"{PU}/{week}", json={"details": {"notes": notes}, "rev": rev, "pin": True})


def test_a_pinned_first_note_pins_the_week_before_with_nothing(
    client: TestClient, config: Config
) -> None:
    """K194: no row is earlier than the edit, so the week before keeps what it showed, which for
    an item with no rows is nothing (`{}`). The reply names the pin and its revision."""
    sign_up(client, config)
    r = put_pinned(client, WEEK, "First.")
    assert r.json() == {"rev": 1, "pins": {EARLIER: {"details": {}, "rev": 1}}}
    assert by_week(client) == {"pu": {EARLIER: {}, WEEK: {"notes": "First."}}}
    assert state(client)["detailRevsByWeek"]["exercise"] == {"pu": {EARLIER: 1, WEEK: 1}}
    assert shows(client, "pu", TWO_BACK) == {}


def test_a_pinned_edit_before_every_row_pins_what_the_week_before_showed(
    client: TestClient, config: Config
) -> None:
    """The earliest-row fallback showed the later row on every earlier week: the pin keeps it
    there."""
    sign_up(client, config)
    client.put(f"{PU}/{LATER}", json={"details": {"notes": "Later."}, "rev": 0})
    r = put_pinned(client, WEEK, "Now.")
    assert r.json() == {"rev": 1, "pins": {EARLIER: {"details": {"notes": "Later."}, "rev": 1}}}
    assert shows(client, "pu", TWO_BACK) == {"notes": "Later."}
    assert shows(client, "pu", NEXT_WEEK) == {"notes": "Now."}


def test_a_pinned_edit_on_an_earlier_week_pins_the_week_after(
    client: TestClient, config: Config
) -> None:
    """K194: an edit on a week before the server's current one changes only that week. The week
    after it, with no row of its own, keeps what it showed; a row is earlier, so nothing before."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    r = put_pinned(client, EARLIER, "Last week only.")
    assert r.json() == {"rev": 1, "pins": {WEEK: {"details": {"notes": "Old."}, "rev": 1}}}
    assert shows(client, "pu", TWO_BACK) == {"notes": "Old."}
    assert shows(client, "pu", EARLIER) == {"notes": "Last week only."}
    assert shows(client, "pu", WEEK) == shows(client, "pu", LATER) == {"notes": "Old."}


def test_a_pinned_edit_on_the_current_or_a_later_week_pins_nothing_after(
    client: TestClient, config: Config
) -> None:
    """On the server's current week and later, the weeks after follow the edit."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    assert put_pinned(client, WEEK, "This week.").json() == {"rev": 1, "pins": {}}
    assert put_pinned(client, LATER, "Later.").json() == {"rev": 1, "pins": {}}
    assert shows(client, "pu", NEXT_WEEK) == {"notes": "This week."}
    assert set(by_week(client)["pu"]) == {TWO_BACK, WEEK, LATER}


def test_a_pinned_edit_pins_nothing_after_when_that_week_has_its_own_row(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    client.put(PU_WEEK, json={"details": {"notes": "Mine."}, "rev": 0})
    assert put_pinned(client, EARLIER, "Last week.").json() == {"rev": 1, "pins": {}}
    assert shows(client, "pu", WEEK) == {"notes": "Mine."}


def test_the_week_after_follows_the_servers_clock(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """JOH-10a: the server's week decides the pins, whatever week the device thinks it is. A week
    on, the week that was current is an earlier one, so an edit there pins the week after."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    clock.advance(7 * DAY)
    r = put_pinned(client, WEEK, "That week only.")
    assert r.json() == {"rev": 1, "pins": {NEXT_WEEK: {"details": {"notes": "Old."}, "rev": 1}}}


def test_no_pins_on_a_conflict_a_write_already_stored_or_without_pin(
    client: TestClient, config: Config
) -> None:
    """Pins go with a write that saves. A conflict and a stale write of the stored document save
    nothing, so they pin nothing; and a write without `pin`, as an older tab sends it, pins
    nothing either and replies as before."""
    sign_up(client, config)
    assert client.put(PU_WEEK, json={"details": {"notes": "A"}, "rev": 0}).json() == {"rev": 1}
    assert by_week(client) == {"pu": {WEEK: {"notes": "A"}}}
    assert put_pinned(client, WEEK, "A", rev=0).json() == {"rev": 1, "pins": {}}
    r = put_pinned(client, WEEK, "B", rev=0)
    assert (r.status_code, r.json()) == (
        409,
        {"error": "conflict", "details": {"notes": "A"}, "rev": 1},
    )
    body = {"details": {"notes": "C"}, "rev": 0, "pin": False}
    assert client.put(f"{PU}/{EARLIER}", json=body).json() == {"rev": 1}
    assert by_week(client) == {"pu": {EARLIER: {"notes": "C"}, WEEK: {"notes": "A"}}}


def test_a_pin_counts_towards_the_quota_and_a_refused_one_saves_nothing(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    client.put(f"{PU}/{LATER}", json={"details": {"notes": "x" * 100}, "rev": 0})
    room = usage(config) + 20
    with other_client(replace(config, user_quota_bytes=room)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        # The edit fits, but its pin (a copy of the 100-character note) does not.
        r = c.put(PU_WEEK, json={"details": {"notes": "y"}, "rev": 0, "pin": True})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert by_week(client) == {"pu": {LATER: {"notes": "x" * 100}}}


def test_a_stale_device_cannot_hide_a_newer_note_joh_9(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """JOH-9. The server holds note A. Two weeks ago, another device wrote note B for its week. A
    phone offline since before then knows only A, and edits last week. Its pins came from its
    cache, so it pinned this week with A, and the server stored it: this week and later showed A,
    hiding B, with no conflict. The server pins from its own rows now, so this week keeps B; and
    the phone's old pin, sent as before, conflicts with B rather than replacing it."""
    sign_up(client, config)
    client.put(f"{PU}/{OLD}", json={"details": {"notes": "A"}, "rev": 0})
    clock.advance(-14 * DAY)  # two weeks ago, the other device's current week was TWO_BACK
    assert put_pinned(client, TWO_BACK, "B").json() == {"rev": 1, "pins": {}}
    clock.advance(14 * DAY)
    r = put_pinned(client, EARLIER, "A, edited")
    assert r.json() == {"rev": 1, "pins": {WEEK: {"details": {"notes": "B"}, "rev": 1}}}
    assert shows(client, "pu", OLD) == {"notes": "A"}
    assert shows(client, "pu", TWO_BACK) == {"notes": "B"}
    assert shows(client, "pu", EARLIER) == {"notes": "A, edited"}
    assert shows(client, "pu", WEEK) == shows(client, "pu", LATER) == {"notes": "B"}
    stale = client.put(PU_WEEK, json={"details": {"notes": "A"}, "rev": 0})
    assert (stale.status_code, stale.json()) == (
        409,
        {"error": "conflict", "details": {"notes": "B"}, "rev": 1},
    )


def put_pinned_from(client: TestClient, week: str, notes: str, current: str) -> Any:
    """`put_pinned` from a device whose current week was `current` when the edit was made."""
    body = {"details": {"notes": notes}, "rev": 0, "pin": True, "current": current}
    return client.put(f"{PU}/{week}", json=body)


def test_an_edit_sent_after_the_week_changed_pins_by_the_week_it_was_made_in(
    client: TestClient, config: Config
) -> None:
    """K195: an edit of a device's current week, sent once the server's week has moved on (a save
    at Sunday midnight, an offline edit synced on Monday), still carries into the weeks after it,
    as the screen said when it was made. The server's week alone would make it a past-week edit
    and pin the week after with the old note."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    r = put_pinned_from(client, EARLIER, "Sunday night.", current=EARLIER)
    assert r.json() == {"rev": 1, "pins": {}}
    assert shows(client, "pu", WEEK) == shows(client, "pu", LATER) == {"notes": "Sunday night."}


def test_an_edit_of_a_past_week_by_the_device_pins_the_week_after_whatever_the_server_week(
    client: TestClient, config: Config
) -> None:
    """A device whose week is ahead of the server's (east of Amsterdam, near midnight) edits what
    it shows as last week: only that week changes, as its screen said."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Old."}, "rev": 0})
    r = put_pinned_from(client, WEEK, "Device's last week.", current=NEXT_WEEK)
    assert r.json() == {"rev": 1, "pins": {NEXT_WEEK: {"details": {"notes": "Old."}, "rev": 1}}}
    assert shows(client, "pu", NEXT_WEEK) == {"notes": "Old."}


def test_put_details_needs_the_current_week_to_pin(config: Config) -> None:
    """The week after is pinned by the server's week (`config.this_week()`), never a default."""
    conn = connect(config.db_path)
    try:
        with pytest.raises(ValueError, match="current_week"):
            put_details(conn, 1, "exercise", "pu", {}, 0, quota=1000, week=WEEK, pin=True)
    finally:
        conn.close()


def test_an_empty_document_clears_but_keeps_the_revision(
    client: TestClient, config: Config
) -> None:
    """A cleared week keeps its row, `{}`: it shows nothing, and the weeks after it follow it
    rather than an earlier week's note (D2)."""
    sign_up(client, config)
    client.put(f"{PU}/{EARLIER}", json={"details": {"notes": "earlier"}, "rev": 0})
    client.put(PU_WEEK, json={"details": {"notes": "x"}, "rev": 0})
    assert client.put(PU_WEEK, json={"details": {"notes": "  "}, "rev": 1}).json() == {"rev": 2}
    s = state(client)
    assert s["detailsByWeek"]["exercise"] == {"pu": {EARLIER: {"notes": "earlier"}, WEEK: {}}}
    assert s["detailRevsByWeek"]["exercise"] == {"pu": {EARLIER: 1, WEEK: 2}}
    assert shows(client, "pu", WEEK) == shows(client, "pu", NEXT_WEEK) == {}
    assert shows(client, "pu", EARLIER) == {"notes": "earlier"}
    assert s["exercise"]["details"] == {}
    assert s["exercise"]["detailRevs"] == {"pu": 2}
    # A device that still holds rev 1 conflicts with the cleared copy, not with nothing.
    r = client.put(PU_WEEK, json={"details": {"notes": "old"}, "rev": 1})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "details": {}, "rev": 2})
    # The export keeps the cleared week too, so an import elsewhere clears it there as well.
    assert client.get("/api/export").json()["details"]["exercise"] == {
        "pu": {EARLIER: {"notes": "earlier"}, WEEK: {}}
    }


def test_sections_and_users_keep_their_own_details(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    client.put(PU_WEEK, json={"details": {"notes": "exercise"}, "rev": 0})
    client.put(f"/api/details/diet/pu/{WEEK}", json={"details": {"notes": "food"}, "rev": 0})
    alice = state(client)
    assert alice["detailsByWeek"]["exercise"] == {"pu": {WEEK: {"notes": "exercise"}}}
    assert alice["detailsByWeek"]["diet"] == {"pu": {WEEK: {"notes": "food"}}}
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert state(bob)["detailsByWeek"]["exercise"] == {}
        assert bob.put(PU_WEEK, json={"details": {"notes": "bob"}, "rev": 0}).json() == {"rev": 1}
    assert by_week(client) == {"pu": {WEEK: {"notes": "exercise"}}}


def test_details_are_validated_like_stored_data(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    sent = {
        "notes": "  Keep the elbows in.  ",
        "fields": {"equipment": " Mat ", "colour": "red", "Bad Key": "x", "works": 3},
        "extra": True,
    }
    client.put(PU, json={"details": sent, "rev": 0})
    assert state(client)["exercise"]["details"]["pu"] == {
        "notes": "Keep the elbows in.",
        "fields": {"equipment": "Mat", "colour": "red"},
    }


def test_unknown_field_keys_survive_a_round_trip(client: TestClient, config: Config) -> None:
    """D2: the field list will change as John iterates, so text in a field the registry does not
    list yet (or any more) is kept."""
    sign_up(client, config)
    doc = {"fields": {"tempo": "3-1-1", "equipment": "Bench"}}
    client.put(PU, json={"details": doc, "rev": 0})
    assert state(client)["exercise"]["details"]["pu"] == doc
    assert client.get("/api/export").json()["details"]["exercise"]["pu"] == {WEEK: doc}


def test_hiding_the_notes_holds_from_its_week_on_and_round_trips(
    client: TestClient, config: Config
) -> None:
    """K335: the app hides an item's notes from the week as a write of the week's row with the
    switch, pinned as any edit is. Earlier weeks keep the notes on show, the weeks after follow,
    and the state, the export and an import carry the switch."""
    sign_up(client, config)
    client.put(f"{PU}/{TWO_BACK}", json={"details": {"notes": "Slow."}, "rev": 0})
    hidden = {"notes": "Slow.", "notesHidden": True}
    r = client.put(PU_WEEK, json={"details": hidden, "rev": 0, "pin": True, "current": WEEK})
    assert r.json() == {"rev": 1, "pins": {}}
    assert shows(client, "pu", TWO_BACK) == shows(client, "pu", EARLIER) == {"notes": "Slow."}
    assert shows(client, "pu", WEEK) == shows(client, "pu", LATER) == hidden
    # The older one-document key carries it too.
    assert state(client)["exercise"]["details"]["pu"] == hidden
    exported = client.get("/api/export").json()
    assert exported["details"]["exercise"]["pu"] == {TWO_BACK: {"notes": "Slow."}, WEEK: hidden}
    # Showing them again is a write without it.
    r = client.put(PU_WEEK, json={"details": {"notes": "Slow."}, "rev": 1})
    assert r.json() == {"rev": 2}
    assert shows(client, "pu", LATER) == {"notes": "Slow."}
    # Another account's import brings it back as it was exported.
    with other_client(config) as bob:
        sign_up(bob, config, "bob@example.com")
        assert post_import(bob, exported).status_code == 200
        assert by_week(bob)["pu"] == {TWO_BACK: {"notes": "Slow."}, WEEK: hidden}


def test_a_switch_alone_is_a_row_of_its_own(client: TestClient, config: Config) -> None:
    """The switch can be set before any notes are written: the row holds it alone, and a note
    written into that week later keeps it."""
    sign_up(client, config)
    assert client.put(PU_WEEK, json={"details": {"notesHidden": True}, "rev": 0}).json() == {
        "rev": 1
    }
    assert by_week(client) == {"pu": {WEEK: {"notesHidden": True}}}
    doc = {"notes": "Later.", "notesHidden": True}
    client.put(PU_WEEK, json={"details": doc, "rev": 1})
    assert shows(client, "pu", WEEK) == doc


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/api/details/other/pu", {"details": {}, "rev": 0}),
        ("/api/details/food/pu", {"details": {}, "rev": 0}),
        (f"/api/details/exercise/{'x' * 129}", {"details": {}, "rev": 0}),
        (PU, {"details": [], "rev": 0}),
        (PU, {"details": "notes", "rev": 0}),
        (PU, {"details": None, "rev": 0}),
        (PU, {"rev": 0}),
        (PU, {"details": {}}),
        (PU, {"details": {}, "rev": -1}),
        (PU, {"details": {}, "rev": True}),
        (PU, {"details": {}, "rev": 1.0}),
        # The week route takes a Monday, a real date, written YYYY-MM-DD.
        (f"/api/details/other/pu/{WEEK}", {"details": {}, "rev": 0}),
        (f"{PU}/2026-10-20", {"details": {}, "rev": 0}),
        (f"{PU}/2026-02-30", {"details": {}, "rev": 0}),
        (f"{PU}/2026-10-5", {"details": {}, "rev": 0}),
        (f"{PU}/20261019", {"details": {}, "rev": 0}),
        (f"{PU}/week", {"details": {}, "rev": 0}),
        (PU_WEEK, {"details": {}, "rev": -1}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": 1}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": "yes"}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": None}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": True, "current": "2026-10-20"}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": True, "current": 20261019}),
        (PU_WEEK, {"details": {}, "rev": 0, "pin": True, "current": None}),
    ],
)
def test_bad_details_writes_are_400(
    client: TestClient, config: Config, path: str, body: dict[str, Any]
) -> None:
    sign_up(client, config)
    r = client.put(path, json=body)
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})


def test_a_document_over_32_kb_is_refused(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    big = {"notes": "é" * MAX_DETAILS_NOTES}
    r = client.put(PU, json={"details": big, "rev": 0})
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})
    assert state(client)["exercise"]["detailRevs"] == {}
    # 32 fields of 500 three-byte characters pass each cap but not the document's.
    fields = {f"f{i}": "€" * MAX_FIELD for i in range(MAX_FIELDS)}
    r = client.put(PU, json={"details": {"fields": fields}, "rev": 0})
    assert (r.status_code, r.json()) == (413, {"error": "too-large"})


@pytest.mark.parametrize("item_id", ["a/b", "/", ".", ".."])
def test_details_ids_the_path_cant_name_are_invalid(item_id: str) -> None:
    """A browser folds `.` and `..` out of a path, and Starlette decodes `%2F` before routing, so
    a details write for such an id never reaches its item. The app never queues one
    (`isDetailsId`); the route refuses them by the same rule."""
    with pytest.raises(Invalid):
        check_details_id(item_id)


@pytest.mark.parametrize("encoded", ["%2E", "%2E%2E"])
def test_the_details_route_refuses_dot_ids(
    client: TestClient, config: Config, encoded: str
) -> None:
    sign_up(client, config)
    r = client.put(f"/api/details/exercise/{encoded}", json={"details": {"notes": "x"}, "rev": 0})
    assert (r.status_code, r.json()) == (400, {"error": "invalid"})
    assert state(client)["exercise"]["detailRevs"] == {}


def test_details_ids_with_dots_or_other_characters_are_fine(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    for item_id in ("a.b", "...", "a%20b%3F"):
        r = client.put(f"/api/details/diet/{item_id}", json={"details": {"notes": "x"}, "rev": 0})
        assert r.json() == {"rev": 1}
    assert set(state(client)["diet"]["detailRevs"]) == {"a.b", "...", "a b?"}


def test_an_item_id_of_128_characters_is_fine(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    r = client.put(f"/api/details/diet/{'v' * 128}", json={"details": {"notes": "x"}, "rev": 0})
    assert r.json() == {"rev": 1}


# --- the quota ------------------------------------------------------------------------------------


def test_details_count_towards_the_quota(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    assert usage(config) == 0
    client.put(PU, json={"details": {"notes": "é"}, "rev": 0})
    # The stored JSON's bytes, as UTF-8: {"notes":"é"} is 14.
    assert usage(config) == len('{"notes":"é"}'.encode()) + store.DETAILS_BYTES == 14 + 64
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [PUSHUPS], "rev": 0})
    assert usage(config) == 14 + 64 + len(json.dumps([PUSHUPS])) + store.PLAN_BYTES


def test_the_quota_refuses_details_growth_but_not_shrinking(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    assert client.put(PU, json={"details": {"notes": "x" * 100}, "rev": 0}).json() == {"rev": 1}
    room = usage(config) + 10
    with other_client(replace(config, user_quota_bytes=room)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        r = c.put(PU, json={"details": {"notes": "x" * 120}, "rev": 1})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        r = c.put("/api/details/exercise/sq", json={"details": {"notes": "x" * 20}, "rev": 0})
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
        assert c.put(PU, json={"details": {"notes": "x" * 105}, "rev": 1}).json() == {"rev": 2}
        assert c.put(PU, json={"details": {"notes": "x"}, "rev": 2}).json() == {"rev": 3}
        # The plan quota sees the details' bytes too.
        assert usage(config) == len('{"notes":"x"}') + store.DETAILS_BYTES


# --- export and import ----------------------------------------------------------------------------


def test_export_is_version_7_with_every_row(client: TestClient, config: Config) -> None:
    """Version 7 holds each item's rows by week: every row, a cleared week's `{}` included."""
    sign_up(client, config)
    october = {"notes": "October.", "fields": {"tempo": "3-1-1"}}
    client.put(f"{PU}/{EARLIER}", json={"details": october, "rev": 0})
    client.put(PU_WEEK, json={"details": {"notes": "Slow."}, "rev": 0})
    client.put(f"{PU}/{LATER}", json={"details": {}, "rev": 0})
    client.put("/api/details/diet/veg", json={"details": {"fields": {"serving": "80 g"}}, "rev": 0})
    exported = client.get("/api/export").json()
    assert exported["version"] == 7
    assert exported["sections"]["exercise"] == {"plans": {}, "log": {}}
    assert exported["details"] == {
        "exercise": {"pu": {EARLIER: october, WEEK: {"notes": "Slow."}, LATER: {}}},
        "cardio": {},
        "diet": {"veg": {WEEK: {"fields": {"serving": "80 g"}}}},
    }


def v5(exercise_details: dict[str, Any], **extra: Any) -> dict[str, Any]:
    return {
        "format": "tracker-export",
        "version": 5,
        "exercise": {"details": exercise_details, **extra},
    }


def test_import_keeps_an_items_rows_and_adds_an_item_with_none(
    client: TestClient, config: Config
) -> None:
    """An item with any rows keeps them all. A cleared row (`{}`) is the account's own, so the
    file's notes don't come back over it (F6). An item with no rows takes the file's."""
    sign_up(client, config)
    client.put(PU, json={"details": {"notes": "mine"}, "rev": 0})
    client.put("/api/details/exercise/sq", json={"details": {}, "rev": 0})  # cleared, rev 1
    r = post_import(
        client,
        v5({"pu": {"notes": "theirs"}, "sq": {"notes": "squats"}, "pl": {"fields": {"a": "b"}}}),
    )
    assert r.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 1,
        "settings": False,
        "conversations": 0,
    }
    # The file has no plans or marks, so its document lands at the current week (D3).
    assert by_week(client) == {
        "pu": {WEEK: {"notes": "mine"}},
        "sq": {WEEK: {}},
        "pl": {WEEK: {"fields": {"a": "b"}}},
    }
    assert state(client)["detailRevsByWeek"]["exercise"] == {
        "pu": {WEEK: 1},
        "sq": {WEEK: 1},
        "pl": {WEEK: 1},
    }
    # The same file again adds nothing.
    again = post_import(client, v5({"pu": {"notes": "theirs"}, "sq": {"notes": "squats"}}))
    assert again.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "settings": False,
        "conversations": 0,
    }


def test_an_imported_document_lands_at_its_trackers_first_week(
    client: TestClient, config: Config
) -> None:
    """A version 6 file holds one document per item. It goes in at the tracker's first plan or
    tick week in the file, so every week shows it (D3), as the migration placed them. The
    account's own earlier plan doesn't move it: the weeks before it read the earliest row."""
    sign_up(client, config)
    client.put("/api/plans/exercise/2026-10-05", json={"items": [PUSHUPS], "rev": 0})
    marks = {EARLIER: {"pu": ["great", None, None, None, None, None, None]}}
    r = post_import(client, v5({"pu": {"notes": "theirs"}}, log=marks))
    assert (r.json()["details"], r.json()["ticks"]) == (1, 1)
    assert by_week(client) == {"pu": {EARLIER: {"notes": "theirs"}}}
    for week in ("2026-10-05", EARLIER, WEEK, LATER):
        assert shows(client, "pu", week) == {"notes": "theirs"}
    # A tracker with no plans or marks takes it at the current week.
    r = post_import(
        client,
        {"format": "tracker-export", "version": 5, "diet": {"details": {"veg": {"notes": "Raw"}}}},
    )
    assert r.json()["details"] == 1
    assert by_week(client, "diet") == {"veg": {WEEK: {"notes": "Raw"}}}


def test_a_version_7_file_brings_an_items_rows_at_their_weeks(
    client: TestClient, config: Config
) -> None:
    """An item with no rows takes every row of the file's, each at its own week and revision 1,
    a cleared week included. An item with a row keeps its own, whatever weeks the file has."""
    sign_up(client, config)
    client.put(f"{PU}/{EARLIER}", json={"details": {"notes": "mine"}, "rev": 0})
    rows = {EARLIER: {"notes": "October."}, LATER: {"notes": "November."}, "2026-11-09": {}}
    file = {
        "format": "tracker-export",
        "version": 7,
        "details": {"exercise": {"pu": {WEEK: {"notes": "theirs"}}, "sq": rows}},
    }
    r = post_import(client, file)
    assert r.json()["details"] == 1
    assert by_week(client) == {"pu": {EARLIER: {"notes": "mine"}}, "sq": rows}
    assert state(client)["detailRevsByWeek"]["exercise"]["sq"] == dict.fromkeys(rows, 1)
    assert shows(client, "sq", WEEK) == {"notes": "October."}
    assert shows(client, "sq", LATER) == {"notes": "November."}
    assert shows(client, "sq", "2026-11-16") == {}
    assert post_import(client, file).json()["details"] == 0


def test_a_files_document_over_32_kb_drops_out(client: TestClient, config: Config) -> None:
    """A write over the cap is refused; in a file, that one document is left out (normalisers
    drop rather than refuse) and the rest imports."""
    big = {"notes": "é" * MAX_DETAILS_NOTES}
    data = parse_export(json.dumps(v5({"pu": big, "sq": {"notes": "fine"}})), week=WEEK)
    assert data["sections"]["exercise"]["details"] == {"sq": {WEEK: {"notes": "fine"}}}
    sign_up(client, config)
    r = post_import(client, v5({"pu": big, "sq": {"notes": "fine"}}))
    assert r.json() == {
        "trackers": 0,
        "weeks": 0,
        "ticks": 0,
        "details": 1,
        "settings": False,
        "conversations": 0,
    }


def test_a_version_4_import_lifts_notes_into_details(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    client.put("/api/details/exercise/kh", json={"details": {"notes": "my halos"}, "rev": 0})
    squats = {"id": "sq", "name": "Squats", "reps": 15, "target": 4}
    r = post_import(
        client,
        {
            "format": "tracker-export",
            "version": 4,
            "exercise": {
                "plans": {
                    "2026-10-12": [
                        PUSHUPS | {"notes": "older"},
                        squats | {"notes": "squat note"},
                        {"id": "kh", "name": "Halos", "reps": 8, "target": 2, "notes": "theirs"},
                    ],
                    WEEK: [PUSHUPS | {"notes": " newest \n"}, squats | {"notes": "  "}],
                },
                # A version 4 file has no details; any found are not read.
                "details": {"be": {"notes": "ignored"}},
            },
            "diet": {"plans": {WEEK: [{"id": "veg", "name": "Veg", "notes": "Not juice"}]}},
        },
    )
    assert r.json() == {
        "trackers": 0,
        "weeks": 3,
        "ticks": 0,
        "details": 3,
        "settings": False,
        "conversations": 0,
    }
    s = state(client)
    assert s["exercise"]["details"] == {
        "kh": {"notes": "my halos"},
        "pu": {"notes": "newest"},
        "sq": {"notes": "squat note"},
    }
    assert s["diet"]["details"] == {"veg": {"notes": "Not juice"}}
    # The plans keep no notes.
    for items in s["exercise"]["plans"].values():
        assert all("notes" not in item for item in items)


def test_import_counts_details_towards_the_quota(client: TestClient, config: Config) -> None:
    sign_up(client, config)
    with other_client(replace(config, user_quota_bytes=50)) as c:
        c.post("/api/auth/login", json={"username": "alice@example.com", "password": PASSWORD})
        r = post_import(c, v5({"pu": {"notes": "x" * 100}}))
        assert (r.status_code, r.json()) == (413, {"error": "quota"})
    assert usage(config) == 0
    assert state(client)["exercise"]["detailRevs"] == {}


# --- one read, one moment: what a read returns was all stored at the same time --------------------


@contextmanager
def saves_between_reads(
    conn: sqlite3.Connection, config: Config, user_id: int
) -> Iterator[Callable[[], int]]:
    """While open, another device saves before every statement `conn` runs: each save writes the
    plan and the note of WEEK in one transaction, both at the next revision and both saying it.
    Yields how many saves there have been."""
    phone = connect(config.db_path)
    saves = 0

    def save(_: str = "") -> None:
        nonlocal saves
        text = f"v{saves + 1}"
        with transaction(phone):
            put_plan(
                phone, user_id, "exercise", WEEK, [PUSHUPS | {"name": text}], saves, quota=100_000
            )
            put_details(
                phone, user_id, "exercise", "pu", {"notes": text}, saves, quota=100_000, week=WEEK
            )
        saves += 1

    save()
    conn.set_trace_callback(save)
    try:
        yield lambda: saves
    finally:
        conn.set_trace_callback(None)
        phone.close()


def test_a_state_read_pairs_each_document_with_its_own_revision(
    client: TestClient, config: Config, clock: Clock
) -> None:
    """A device sends back the revision it read with its next edit. An old note under a newer
    revision would pass the conflict check and overwrite the newer note."""
    sign_up(client, config)
    conn = connect(config.db_path)
    uid = conn.execute("SELECT id FROM users").fetchone()["id"]
    with saves_between_reads(conn, config, uid) as saves:
        s = read_state(conn, uid, When(clock.now, ZoneInfo("UTC")))
        assert saves() > 5
    assert not conn.in_transaction
    conn.close()
    section = s["sections"]["exercise"]
    note = s["detailsByWeek"]["exercise"]["pu"][WEEK]["notes"]
    assert note == f"v{s['detailRevsByWeek']['exercise']['pu'][WEEK]}"
    assert section["plans"][WEEK][0]["name"] == f"v{section['revs'][WEEK]}"
    # Saved together, so read together.
    assert note == section["plans"][WEEK][0]["name"]


def test_an_export_holds_one_moment(client: TestClient, config: Config, clock: Clock) -> None:
    """A plan and a note saved together are in the file together, or neither is."""
    sign_up(client, config)
    conn = connect(config.db_path)
    uid = conn.execute("SELECT id FROM users").fetchone()["id"]
    with saves_between_reads(conn, config, uid) as saves:
        file = export_file(conn, uid, clock.now)
        assert saves() > 5
    assert not conn.in_transaction
    conn.close()
    plan = file["sections"]["exercise"]["plans"][WEEK][0]["name"]
    assert file["details"]["exercise"]["pu"][WEEK]["notes"] == plan


def test_reading_joins_the_transaction_it_is_in(config: Config, client: TestClient) -> None:
    """Inside a write transaction, a read sees that transaction's own writes and leaves it open.
    On its own, it ends its transaction, a failed read too."""
    conn = connect(config.db_path)
    with transaction(conn):
        with reading(conn):
            pass
        assert conn.in_transaction
    with pytest.raises(ZeroDivisionError), reading(conn):
        1 / 0  # noqa: B018
    assert not conn.in_transaction
    conn.close()


def test_a_write_that_is_part_of_another_needs_its_transaction(
    client: TestClient, config: Config
) -> None:
    """Without one, each statement would be saved alone, and a failure half-way would stay."""
    sign_up(client, config)
    conn = connect(config.db_path)
    with pytest.raises(RuntimeError, match="transaction"):
        put_plan_locked(conn, 1, "exercise", WEEK, [PUSHUPS], 0, quota=100_000)
    with pytest.raises(RuntimeError, match="transaction"):
        set_details_locked(conn, 1, "exercise", "pu", week=WEEK, quota=100_000, notes="Slow.")
    assert client.get("/api/state").json()["exercise"]["plans"] == {}
    conn.close()


def test_settings_and_the_targets_are_saved_together_or_not_at_all(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    conn = connect(config.db_path)
    conn.execute(
        "CREATE TRIGGER fail BEFORE UPDATE ON trackers BEGIN SELECT raise(ABORT, 'no'); END"
    )
    with pytest.raises(sqlite3.IntegrityError):
        put_settings(conn, 1, {"accent": "#bf5af2", "dailyPick": 6})
    assert client.get("/api/state").json()["settings"] is None
    conn.close()
