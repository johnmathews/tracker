"""Item details (notes and fields, a document per item and week): the document's rules, the
endpoints, the state, the quota, export version 7, the import merge and the version 4 lift."""

import json
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tracker_api.config import Config
from tracker_api.data import stored_items
from tracker_api.db import connect
from tracker_api.insights import details_source
from tracker_api.validate import (
    MAX_DETAILS_BYTES,
    MAX_DETAILS_NOTES,
    MAX_FIELD,
    MAX_FIELDS,
    Details,
    Invalid,
    check_details_id,
    details_fit,
    encode_details,
    normalise_details,
    normalise_details_by_week,
    parse_export,
)

from .conftest import Clock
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
    # A week before every row reads the earliest (F3); the app pins it before such an edit (D5).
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
        conn.execute("INSERT INTO plans VALUES (1, 'exercise', ?, ?, 1)", (WEEK, stored))
    finally:
        conn.close()
    assert state(client)["exercise"]["plans"] == {WEEK: [PUSHUPS]}
    exported = client.get("/api/export").json()
    assert exported["sections"]["exercise"]["plans"] == {WEEK: [PUSHUPS]}
    url = f"/api/plans/exercise/{WEEK}"
    # A device that missed rev 1 sends the same items: the same plan, not a conflict.
    assert client.put(url, json={"items": [PUSHUPS], "rev": 0}).json() == {"rev": 1}
    r = client.put(url, json={"items": [], "rev": 0})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "items": [PUSHUPS], "rev": 1})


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


def test_a_stale_rev_for_missing_details_conflicts_with_none(
    client: TestClient, config: Config
) -> None:
    sign_up(client, config)
    r = client.put(PU, json={"details": {"notes": "x"}, "rev": 3})
    assert (r.status_code, r.json()) == (409, {"error": "conflict", "details": None, "rev": 0})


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
    assert usage(config) == len('{"notes":"é"}'.encode()) == 14
    client.put(f"/api/plans/exercise/{WEEK}", json={"items": [PUSHUPS], "rev": 0})
    assert usage(config) == 14 + len(json.dumps([PUSHUPS]))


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
        assert usage(config) == len('{"notes":"x"}')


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
