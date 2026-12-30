"""The tracker-type registry: the same as src/lib/trackerTypes.ts, through a shared fixture."""

import json
import sqlite3
from pathlib import Path
from typing import Any, get_args

from tracker_api import auth, plan_items, shapes, tracker_store
from tracker_api.config import Config
from tracker_api.types import SECTION_TYPES, SECTIONS, TYPES, Section

#: The registry both sides must match: src/lib/__tests__/trackerTypes.spec.ts reads it too.
EXPECTED: dict[str, Any] = json.loads(
    (Path(__file__).resolve().parents[2] / "fixtures" / "types" / "registry.json").read_text(
        encoding="utf-8"
    )
)


def test_sections_map_to_types_as_the_web_app_does() -> None:
    assert {s: t.id for s, t in SECTION_TYPES.items()} == EXPECTED["sections"]
    assert SECTIONS == ("exercise", "cardio", "diet")


def test_a_new_account_starts_with_the_web_app_s_three_trackers(
    conn: sqlite3.Connection, config: Config
) -> None:
    """Their names (K123: the Exercises tracker reads "Strength") and kinds, in order."""
    uid = auth.signup(conn, config, "new@example.com", "correct horse battery")
    trackers = tracker_store.load_trackers(conn, uid)
    assert {t["id"]: t["name"] for t in trackers} == EXPECTED["names"]
    assert [(t["id"], t["kind"]) for t in trackers] == list(EXPECTED["sections"].items())


def test_types_have_the_web_apps_fields_pick_and_goal() -> None:
    types = {
        t.id: {
            "pickKey": t.pick_key,
            "newTarget": t.new_target,
            "dailyTarget": t.daily_target,
            "greatOnly": t.great_only,
            "fields": [{"key": f.key, "label": f.label} for f in t.fields],
        }
        for t in TYPES.values()
    }
    assert types == EXPECTED["types"]


def test_types_are_keyed_by_id_with_unique_field_keys() -> None:
    for type_id, tracker_type in TYPES.items():
        assert tracker_type.id == type_id
        keys = [f.key for f in tracker_type.fields]
        assert len(set(keys)) == len(keys)


def test_section_literal_matches_the_registry() -> None:
    # A section added to one and not the other would type-check and fail here.
    assert get_args(Section) == SECTIONS


def test_the_normalisers_read_the_registry() -> None:
    expected = {
        "exercise": plan_items.normalise_exercise,
        "cardio": plan_items.normalise_cardio,
        "diet": plan_items.normalise_food,
    }
    assert expected == plan_items.NORMALISERS
    targets = (shapes.NEW_EXERCISE_TARGET, shapes.NEW_CARDIO_TARGET, shapes.NEW_FOOD_TARGET)
    assert targets == tuple(SECTION_TYPES[s].new_target for s in ("exercise", "cardio", "diet"))
    assert {
        "strength": plan_items.normalise_exercise,
        "cardio": plan_items.normalise_cardio,
        "food": plan_items.normalise_food,
        "mobility": plan_items.normalise_mobility,
        "habit": plan_items.normalise_habit,
    } == plan_items.KIND_NORMALISERS
    # A file reads as trackers and their data by id, plus settings and Ask's conversations.
    assert set(shapes.ExportData.__annotations__) == {
        "trackers",
        "sections",
        "settings",
        "conversations",
    }


def test_cardio_has_no_daily_pick() -> None:
    """K90: Cardio has weekly goals only, so no setting names a number a day for it, and a new
    cardio tracker has no daily target."""
    assert SECTION_TYPES["cardio"].pick_key is None
    assert [t.pick_key for t in TYPES.values() if t.pick_key] == ["dailyPick", "foodPick"]
    assert [t.id for t in TYPES.values() if t.daily_target is None] == ["cardio"]


def test_the_exercise_kind_is_strength() -> None:
    """K123: the old `exercise` type is the `strength` kind; the tracker keeps its id."""
    assert list(TYPES) == ["strength", "cardio", "food", "mobility", "habit"]
    assert SECTION_TYPES["exercise"].id == "strength"


def test_mobility_is_strength_without_weight() -> None:
    """W8: a mobility item has sets, then reps or a hold time, each side, and no weight; its
    tracker has a daily target of its own, kept only on the tracker."""
    mobility = TYPES["mobility"]
    assert mobility.fields == TYPES["strength"].fields
    assert (mobility.pick_key, mobility.daily_target) == (None, 3)
    held = {"id": "h", "name": "Hip hold", "sets": 2, "duration": 45, "perSide": True}
    assert plan_items.normalise_mobility({**held, "weight": 10, "distance": 3}) == {
        **held,
        "reps": 0,
        "target": 3,
    }
    assert plan_items.normalise_mobility({"id": "c", "name": "Cat-cow", "reps": 10}) == {
        "id": "c",
        "name": "Cat-cow",
        "reps": 10,
        "target": 3,
    }
    assert plan_items.normalise_mobility({"id": 1}) is None
    both = plan_items.strict_kind_item(
        "mobility", {"id": "b", "name": "B", "reps": 5, "duration": 9}
    )
    assert both.problems == ["give reps or seconds, not both"]
