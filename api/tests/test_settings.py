"""The account's settings: one table, held to the list the web app is held to as well."""

import json
import sqlite3
from typing import Any

import pytest

from tracker_api.data import load_settings, put_settings
from tracker_api.export_format import parse_export
from tracker_api.settings import SETTINGS, Portable, normalise_portable

from .fixtures import SETTINGS_FILE, setting_values
from .test_insights import add_user

LISTED: dict[str, dict[str, Any]] = SETTINGS_FILE["settings"]
NONE: dict[str, Any] = {}


def refused(key: str) -> list[Any]:
    """The fixture's odd values that this setting doesn't take. 1 is not true, and 75 not "75"."""
    takes = [(type(v), v) for v in setting_values(key)]
    return [v for v in SETTINGS_FILE["refused"] if (type(v), v) not in takes]


@pytest.fixture
def user(conn: sqlite3.Connection) -> int:
    return add_user(conn)


def test_the_table_holds_every_setting_there_is(conn: sqlite3.Connection) -> None:
    """A setting left out of the table would be accepted and never saved. The list both sides
    share, the settings' type and the database's columns each name the same ones."""
    keys = [s.key for s in SETTINGS]
    assert sorted(keys) == sorted([*SETTINGS_FILE["plain"], *LISTED])
    assert set(Portable.__annotations__) == set(keys)
    columns = {r["name"] for r in conn.execute("PRAGMA table_info(settings)")}
    # `today_layout` went out of use with K440, and its column stays for a rollback.
    assert {s.column for s in SETTINGS} == columns - {"user_id", "today_layout"}


@pytest.mark.parametrize("key", LISTED)
def test_a_setting_takes_its_choices_and_nothing_else(key: str) -> None:
    rule = LISTED[key]
    for value in setting_values(key):
        read: Any = normalise_portable({key: value}).get(key)
        assert (type(read), read) == (type(value), value)
    assert key not in normalise_portable({})
    for other in refused(key):
        assert key not in normalise_portable({key: other}), other
    if "from" in rule:
        for outside in (rule["from"] - 1, rule["to"] + 1, str(rule["from"])):
            assert key not in normalise_portable({key: outside}), outside
    [setting] = [s for s in SETTINGS if s.key == key]
    if "choices" in rule:
        assert setting.choices == tuple(rule["choices"])


@pytest.mark.parametrize("key", LISTED)
def test_a_setting_is_saved_and_kept_until_a_write_gives_another(
    conn: sqlite3.Connection, user: int, key: str
) -> None:
    rule = LISTED[key]
    # Nothing has given one yet: only the ones the API always saves are there.
    unset = [("saved" in rule, rule["default"])] if "saved" in rule else []
    first: Any = put_settings(conn, user, {"accent": "#30d158"})
    assert [(key in first, first[key])] == unset if unset else key not in first
    for value in setting_values(key):
        assert dict(put_settings(conn, user, {key: value}))[key] == value
        saved: Any = load_settings(conn, user)
        assert (type(saved[key]), saved[key]) == (type(value), value)
        # A write without it, or with one it doesn't take, is no change.
        for other in (NONE, *({key: v} for v in refused(key))):
            kept: Any = put_settings(conn, user, other)
            assert (type(kept[key]), kept[key]) == (type(value), value), other
    assert load_settings(conn, user) == kept


def test_every_setting_comes_back_together_and_through_a_file(
    conn: sqlite3.Connection, user: int
) -> None:
    everything = {
        "accent": "#0a84ff",
        "dailyPick": 5,
        "foodPick": 4,
        "goals": "Run 5 km.",
        "limits": "Knees.",
        "itemSections": {"food": {"order": ["history", "notes", "details", "plan"], "hidden": []}},
        **{key: setting_values(key)[-1] for key in LISTED},
    }
    sent = normalise_portable(everything)
    assert set(sent) == {s.key for s in SETTINGS}
    assert put_settings(conn, user, everything) == sent
    assert load_settings(conn, user) == sent
    # A setting that is gone, or from a newer version, is left out.
    file = {
        "format": "tracker-export",
        "version": 7,
        "settings": {**everything, "todayLayout": "above", "new": 1},
    }
    assert parse_export(json.dumps(file))["settings"] == sent
