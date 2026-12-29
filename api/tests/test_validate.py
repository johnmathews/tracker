"""The request-level checks shared by the REST routes and the MCP tools."""

import json
from typing import Any

import pytest

from tracker_api.types import CARDIO, FOOD, MOBILITY, STRENGTH
from tracker_api.validate import (
    RECOMMENDED_COLOURS,
    TODAY_BORDERS,
    TODAY_WIDTHS,
    Invalid,
    PlanDaysInvalid,
    SectionData,
    check_day,
    check_item_id,
    check_plan_body,
    counted_sets,
    is_recovery,
    is_steps,
    keep_counted,
    keeps_count,
    merge_counts,
    merge_settings,
    merge_summary,
    normalise_cardio,
    normalise_count,
    normalise_counts,
    normalise_distance,
    normalise_exercise,
    normalise_group,
    normalise_mobility,
    normalise_portable,
    pack_counts,
    parse_export,
    recovery_days,
    strict_kind_item,
    tick_mark,
    tick_sets,
    unpack_counts,
    week_key,
)
from tracker_api.values import js_trim


def test_week_key_accepts_any_dated_shape_and_rejects_the_rest() -> None:
    # REST keeps the loose shape: old clients may send a non-Monday or a non-date.
    assert week_key("2026-10-19") == "2026-10-19"
    assert week_key("2026-02-31") == "2026-02-31"
    for bad in (
        "not-a-week",
        "2026-10-19\n",
        "\u0662\u0660\u0662\u0666-\u0661\u0660-\u0661\u0669",
        "",
        "2026-1-9",
    ):
        with pytest.raises(Invalid):
            week_key(bad)


def test_check_plan_body() -> None:
    """`days` left out is None, which keeps the saved day values; sent, it must be an object."""
    assert check_plan_body({"items": [{"id": "a"}], "rev": 0}) == ([{"id": "a"}], 0, None)
    days = {"0": {"a": {"reps": 3}}}
    assert check_plan_body({"items": [], "rev": 2, "days": days}) == ([], 2, days)
    not_days: object
    for not_days in (None, [], "0", 0, True):
        with pytest.raises(PlanDaysInvalid) as e:
            check_plan_body({"items": [], "rev": 0, "days": not_days})
        assert [p.path for p in e.value.problems] == ["days"]
    bad: list[dict[str, Any]] = [
        {},
        {"items": [], "rev": -1},
        {"items": [], "rev": True},
        {"items": [], "rev": 1.0},
        {"items": [], "rev": "1"},
        {"items": {}, "rev": 0},
        {"items": None, "rev": 0},
        {"rev": 0},
        {"items": []},
    ]
    for body in bad:
        with pytest.raises(Invalid):
            check_plan_body(body)


def test_check_item_id_is_one_to_128_characters() -> None:
    assert check_item_id("a") == "a"
    assert check_item_id("x" * 128) == "x" * 128
    for bad in ("", "x" * 129):
        with pytest.raises(Invalid):
            check_item_id(bad)


def test_check_day_is_zero_to_six() -> None:
    assert [check_day(d) for d in range(7)] == list(range(7))
    for bad in (-1, 7):
        with pytest.raises(Invalid):
            check_day(bad)


def test_tick_mark_reads_mark_or_the_old_done_flag() -> None:
    assert tick_mark({"mark": "partial-hatch"}) == "partial-hatch"
    assert tick_mark({"mark": None}) is None
    assert tick_mark({"done": True}) == "great"
    assert tick_mark({"done": False}) is None
    # `mark` wins over `done`; an invalid `mark` is not rescued by a valid `done`.
    assert tick_mark({"mark": "missed", "done": True}) == "missed"
    bad: list[dict[str, Any]] = [
        {"mark": "GREAT"},
        {"mark": True},
        {"mark": 1},
        {"mark": ["great"]},
        {"mark": "x", "done": True},
        {"done": 1},
        {"done": None},
        {},
    ]
    for body in bad:
        with pytest.raises(Invalid):
            tick_mark(body)


def test_strict_item_returns_a_normalised_exercise() -> None:
    result = strict_kind_item(
        STRENGTH.id, {"id": "pu", "name": "  Push-ups ", "reps": 10, "sets": 3, "target": 4}
    )
    assert result.problems == []
    assert result.item == {"id": "pu", "name": "Push-ups", "sets": 3, "reps": 10, "target": 4}


def test_strict_item_returns_a_food_with_a_target_and_no_note() -> None:
    """An item keeps no notes: they are its details, one copy for every week (D3)."""
    result = strict_kind_item(FOOD.id, {"id": "v", "name": "Veg", "target": 9, "notes": " raw "})
    assert result.problems == []
    assert result.item == {"id": "v", "name": "Veg", "target": 7}


def test_strict_item_accepts_a_duration_alone() -> None:
    result = strict_kind_item(STRENGTH.id, {"id": "pl", "name": "Plank", "duration": 60})
    assert result.problems == []
    assert result.item is not None
    assert result.item["duration"] == 60
    assert result.item["reps"] == 0


def test_strict_item_reports_each_problem_instead_of_dropping_the_item() -> None:
    empty = strict_kind_item(STRENGTH.id, {"id": "a", "name": "   "})
    assert empty.item is None
    assert empty.problems == ["name is empty"]

    long = strict_kind_item(FOOD.id, {"id": "a", "name": "x" * 81})
    assert long.item is None
    assert long.problems == ["name is over 80 characters"]
    assert strict_kind_item(FOOD.id, {"id": "a", "name": "x" * 80}).problems == []

    both = strict_kind_item(STRENGTH.id, {"id": "a", "name": "Row", "reps": 5, "duration": 30})
    assert both.item is None
    assert both.problems == ["give reps or seconds, not both"]

    many = strict_kind_item(STRENGTH.id, {"id": "a", "name": "", "reps": 5, "duration": 30})
    assert many.problems == ["name is empty", "give reps or seconds, not both"]


def test_strict_item_reports_a_missing_id_or_a_non_object() -> None:
    assert strict_kind_item(STRENGTH.id, "pushups").problems == ["item is not an object"]
    assert strict_kind_item(STRENGTH.id, {"name": "Row"}).problems == ["id is missing"]
    assert strict_kind_item(STRENGTH.id, {"id": "a", "name": 5}).problems == ["name is empty"]
    assert strict_kind_item(FOOD.id, {"id": "a" * 129, "name": "Row"}).problems == [
        "id must be 1 to 128 characters"
    ]


def test_strict_item_keeps_a_cardio_session_and_drops_an_exercises_fields() -> None:
    """K90: a cardio item has a duration and a distance; sets, reps, weight and per-side drop."""
    raw = {"id": "cy", "name": " Cycling ", "duration": 1800, "distance": 20.5, "reps": 3}
    assert strict_kind_item(CARDIO.id, raw).item == {
        "id": "cy",
        "name": "Cycling",
        "duration": 1800,
        "distance": 20.5,
        "target": 3,
    }


@pytest.mark.parametrize("raw", [None, [], "Cycling", {"id": "cy"}, {"name": "Cycling"}])
def test_normalise_cardio_drops_an_item_without_an_id_and_a_name(raw: object) -> None:
    assert normalise_cardio(raw) is None


def test_normalise_distance_rounds_and_caps_like_a_weight() -> None:
    assert [normalise_distance(v) for v in (5, 21.0975, 0.004, 0, -2, 1e400, "5", True)] == [
        5,
        21.1,
        None,
        None,
        None,
        None,
        None,
        None,
    ]
    assert normalise_distance(2e300) == 1000


def test_daily_goal_is_kept_only_as_a_boolean() -> None:
    """K85, as storage.ts's normalisePortableSettings reads it: a boolean is kept, and anything
    else, or nothing, leaves the key out (not known), which reads as on."""
    assert normalise_portable({"dailyGoal": True})["dailyGoal"] is True
    assert normalise_portable({"dailyGoal": False})["dailyGoal"] is False
    assert "dailyGoal" not in normalise_portable({})
    others: list[Any] = [None, 0, 1, "false", "", [], {}]
    for other in others:
        assert "dailyGoal" not in normalise_portable({"dailyGoal": other}), other


def test_icon_names_is_kept_only_as_a_boolean() -> None:
    """Names under the icons (K336), as storage.ts's normalisePortableSettings reads it: a
    boolean is kept, and anything else, or nothing, leaves the key out (not known), which reads
    as icons only. A file carries it through the parse."""
    assert normalise_portable({"iconNames": True})["iconNames"] is True
    assert normalise_portable({"iconNames": False})["iconNames"] is False
    assert "iconNames" not in normalise_portable({})
    others: list[Any] = [None, 0, 1, "true", "", [], {}]
    for other in others:
        assert "iconNames" not in normalise_portable({"iconNames": other}), other
    file = {"format": "tracker-export", "version": 7, "settings": {"iconNames": True}}
    named = parse_export(json.dumps(file))["settings"]
    assert named is not None and named["iconNames"] is True


def test_header_labs_switches_are_kept_only_as_booleans() -> None:
    """Tracker name as the title and Fill today's name (K350, K353), as storage.ts's
    normalisePortableSettings reads them: a boolean is kept, and anything else, or nothing,
    leaves the key out (not known), which reads as off. A file carries each through the parse."""
    for key in ("nameTitle", "todayFill"):
        assert normalise_portable({key: True})[key] is True, key
        assert normalise_portable({key: False})[key] is False, key
        assert key not in normalise_portable({}), key
        others: list[Any] = [None, 0, 1, "true", "", [], {}]
        for other in others:
            assert key not in normalise_portable({key: other}), (key, other)
        file = {"format": "tracker-export", "version": 7, "settings": {key: True}}
        on = parse_export(json.dumps(file))["settings"]
        assert on is not None and on[key] is True, key


@pytest.mark.parametrize("key", ["nameSize", "sidebarSize", "uiSize"])
def test_a_text_size_is_kept_only_as_a_whole_percent_in_range(key: str) -> None:
    """The text sizes (K391) and the interface's size (K410): a whole percent from 70
    to 110. Anything else, or nothing, leaves the key out (not known), which the app reads as its
    default. A file carries it through."""
    for size in (70, 85, 90, 110):
        assert normalise_portable({key: size}).get(key) == size
    assert key not in normalise_portable({})
    others: list[Any] = [None, 69, 111, 0, -90, 90.5, "90", True, False, "", [], {}]
    for other in others:
        assert key not in normalise_portable({key: other}), other
    file = {"format": "tracker-export", "version": 7, "settings": {key: 80}}
    sized = parse_export(json.dumps(file))["settings"]
    assert sized is not None and sized.get(key) == 80


def test_wheel_clicks_are_kept_only_as_a_whole_number_in_range() -> None:
    """The mouse wheel's clicks to the next tracker (K420): a whole number from 1 to 6. Anything
    else, or nothing, leaves the key out, which the app reads as 3. A file carries it through."""
    for clicks in range(1, 7):
        assert normalise_portable({"wheelClicks": clicks}).get("wheelClicks") == clicks
    assert "wheelClicks" not in normalise_portable({})
    others: list[Any] = [None, 0, 7, -1, 2.5, "3", True, False, "", [], {}]
    for other in others:
        assert "wheelClicks" not in normalise_portable({"wheelClicks": other}), other
    file = {"format": "tracker-export", "version": 7, "settings": {"wheelClicks": 2}}
    kept = parse_export(json.dumps(file))["settings"]
    assert kept is not None and kept.get("wheelClicks") == 2


def test_today_width_is_kept_only_as_one_of_its_three() -> None:
    """The most of the page Today's tiles take (K440): 50, 75 or 100. Anything else, or nothing,
    leaves the key out, a `todayLayout` from before it too. A file carries it through."""
    assert list(TODAY_WIDTHS) == [50, 75, 100]
    for width in TODAY_WIDTHS:
        assert normalise_portable({"todayWidth": width}).get("todayWidth") == width
    assert "todayLayout" not in normalise_portable({"todayLayout": "above"})
    others: list[Any] = [None, 0, 60, 125, 75.5, "75", "above", "", True, [], {}]
    for other in others:
        assert "todayWidth" not in normalise_portable({"todayWidth": other}), other
    file = {"format": "tracker-export", "version": 7, "settings": {"todayWidth": 75}}
    kept = parse_export(json.dumps(file))["settings"]
    assert kept is not None and kept.get("todayWidth") == 75


def test_recommended_colour_is_kept_only_as_one_of_its_choices() -> None:
    """Recommended days' colour (K416): None or one of the seven colours, Violet first. Anything
    else, or nothing, leaves the key out, which reads as Violet."""
    choices = ["none", "violet", "orange", "amber", "ink", "blue", "dark-green", "light-green"]
    assert list(RECOMMENDED_COLOURS) == choices
    for choice in choices:
        assert normalise_portable({"recommendedColour": choice})["recommendedColour"] == choice
    others: list[Any] = [None, "green", "Violet", "dark green", "", 1, True, [], {}]
    for other in others:
        assert "recommendedColour" not in normalise_portable({"recommendedColour": other}), other


def test_today_border_is_kept_only_as_one_of_its_choices() -> None:
    """Today's border (K352): None or one of the five colours, Orange first. Anything else, or
    nothing, leaves the key out (not known), which reads as None. A file carries it through."""
    choices = ["none", "orange", "pale-red", "ink", "violet", "sand"]
    assert list(TODAY_BORDERS) == choices
    for choice in choices:
        assert normalise_portable({"todayBorder": choice})["todayBorder"] == choice
    assert "todayBorder" not in normalise_portable({})
    others: list[Any] = [None, "green", "Orange", "pale red", "", 1, True, [], {}]
    for other in others:
        assert "todayBorder" not in normalise_portable({"todayBorder": other}), other
    file = {"format": "tracker-export", "version": 7, "settings": {"todayBorder": "ink"}}
    bordered = parse_export(json.dumps(file))["settings"]
    assert bordered is not None and bordered["todayBorder"] == "ink"


def test_an_export_carries_daily_goal_and_saved_settings_keep_theirs() -> None:
    """A file with Daily goal off reads as off; one from before it has none. An import keeps
    the account's saved value, as it keeps the targets."""
    file = {"format": "tracker-export", "version": 5, "settings": {"dailyGoal": False}}
    off = parse_export(json.dumps(file))["settings"]
    assert off is not None and off["dailyGoal"] is False
    older = parse_export(json.dumps({**file, "settings": {"dailyPick": 4}}))["settings"]
    assert older is not None and "dailyGoal" not in older
    assert merge_settings(None, off) == off
    saved = normalise_portable({"dailyPick": 4})
    assert merge_settings(saved, off) == saved


def test_week_title_is_kept_only_as_dates_or_number() -> None:
    """K131: "dates" or "number" is kept, and anything else, or nothing, leaves the key out (not
    known), which reads as dates."""
    assert normalise_portable({"weekTitle": "dates"})["weekTitle"] == "dates"
    assert normalise_portable({"weekTitle": "number"})["weekTitle"] == "number"
    assert "weekTitle" not in normalise_portable({})
    others: list[Any] = [None, "weeks", "Number", " number", "", 46, True, [], {}]
    for other in others:
        assert "weekTitle" not in normalise_portable({"weekTitle": other}), other


def test_an_export_carries_the_week_title_and_saved_settings_keep_theirs() -> None:
    """K132: a file's week title reads as it was; one from before it has none. An import keeps
    the account's saved value."""
    file = {"format": "tracker-export", "version": 6, "settings": {"weekTitle": "number"}}
    number = parse_export(json.dumps(file))["settings"]
    assert number is not None and number["weekTitle"] == "number"
    older = parse_export(json.dumps({**file, "settings": {"dailyPick": 4}}))["settings"]
    assert older is not None and "weekTitle" not in older
    assert merge_settings(None, number) == number
    saved = normalise_portable({"dailyPick": 4, "weekTitle": "dates"})
    assert merge_settings(saved, number) == saved


def test_the_press_animation_is_kept_only_as_one_of_its_eleven_choices() -> None:
    """K206: the nine animations, Random and None are kept; anything else, or nothing, leaves the
    key out (unpicked), which plays Pop, or None under reduced motion. No default is written."""
    from tracker_api.validate import PRESS_ANIMATIONS, is_press_animation

    assert PRESS_ANIMATIONS == (
        "pop",
        "wiggle",
        "stardust",
        "explosion",
        "fireworks",
        "whirlpool",
        "stamp",
        "splat",
        "ripple",
        "random",
        "none",
    )
    for choice in PRESS_ANIMATIONS:
        assert is_press_animation(choice)
        assert normalise_portable({"pressAnimation": choice})["pressAnimation"] == choice
    assert "pressAnimation" not in normalise_portable({})
    others: list[Any] = [None, "confetti", "Pop", " pop", "", 1, True, [], {}]
    for other in others:
        assert not is_press_animation(other), other
        assert "pressAnimation" not in normalise_portable({"pressAnimation": other}), other


def test_an_export_carries_the_press_animation_and_saved_settings_keep_theirs() -> None:
    """K206: a file's pick reads as it was, and one from before it has none. An import keeps the
    account's saved settings, an unpicked animation included."""
    file = {"format": "tracker-export", "version": 7, "settings": {"pressAnimation": "ripple"}}
    picked = parse_export(json.dumps(file))["settings"]
    assert picked is not None and picked["pressAnimation"] == "ripple"
    older = parse_export(json.dumps({**file, "settings": {"dailyPick": 4}}))["settings"]
    assert older is not None and "pressAnimation" not in older
    assert merge_settings(None, picked) == picked
    saved = normalise_portable({"dailyPick": 4})
    assert merge_settings(saved, picked) == saved


def test_the_limits_note_normalises_and_merges_like_my_goals() -> None:
    """K107: up to 1,000 code points, trimmed, "" for blank or anything that isn't a string. A file
    from before it reads as none. An import fills a saved empty note and never replaces one."""
    from tracker_api import validate

    assert validate.MAX_LIMITS == 1000
    assert validate.normalise_limits(" \n\tNo running.\n") == "No running."
    assert validate.normalise_limits("🦵" * 1001) == "🦵" * 1000
    others: list[Any] = [None, 0, True, [], {}, "  \n"]
    for other in others:
        assert validate.normalise_limits(other) == "", other
    assert normalise_portable({})["limits"] == ""
    assert normalise_portable({"limits": " Knees. "})["limits"] == "Knees."
    file = {"format": "tracker-export", "version": 5, "settings": {"limits": "Knees."}}
    incoming = parse_export(json.dumps(file))["settings"]
    assert incoming is not None and incoming["limits"] == "Knees."
    empty = normalise_portable({"dailyPick": 4, "goals": "Mine."})
    assert merge_settings(empty, incoming) == {**empty, "limits": "Knees."}
    mine = normalise_portable({"dailyPick": 4, "goals": "Mine.", "limits": "Wrists."})
    assert merge_settings(mine, incoming) == mine
    # Each note fills on its own: goals from the file and limits from the account.
    both = normalise_portable({"goals": "Theirs.", "limits": "Ankles."})
    blank = normalise_portable({"limits": "Wrists."})
    assert merge_settings(blank, both) == {**blank, "goals": "Theirs."}
    # A file read without its limits has none to give.
    assert merge_settings(empty, normalise_portable({"goals": "", "limits": ""})) == empty


# --- counted sets (K198) -------------------------------------------------------------------------


def test_tick_sets_is_a_count_beside_a_mark_or_none() -> None:
    assert tick_sets({"mark": "great-solid"}, "great-solid") == 0
    assert tick_sets({"mark": "great-solid", "sets": None}, "great-solid") == 0
    assert tick_sets({"mark": None}, None) == 0
    assert tick_sets({"sets": 1}, "partial-solid") == 1
    assert tick_sets({"sets": 20}, "great-solid") == 20
    for bad in (0, 21, -3, 2.0, "2", True, False, [2], {"n": 2}):
        with pytest.raises(Invalid):
            tick_sets({"sets": bad}, "great-solid")
    with pytest.raises(Invalid, match="needs a mark"):
        tick_sets({"sets": 2}, None)


def test_counts_pack_five_bits_a_day() -> None:
    counts = [1, 0, 20, 3, 0, 0, 31]
    assert pack_counts(counts) == 1 | 20 << 10 | 3 << 15 | 31 << 30
    assert unpack_counts(pack_counts(counts)) == counts
    assert pack_counts([0] * 7) == 0
    assert unpack_counts(0) == [0] * 7
    # Seven days at most: an eighth never reaches the column.
    assert pack_counts([1] * 9) == pack_counts([1] * 7)


@pytest.mark.parametrize(
    ("raw", "count"),
    [
        (0, 0),
        (1, 1),
        (20, 20),
        (3.0, 3),
        (21, 0),
        (-1, 0),
        (2.5, 0),
        ("2", 0),
        (True, 0),
        (None, 0),
    ],
)
def test_normalise_count(raw: object, count: int) -> None:
    assert normalise_count(raw) == count


def test_normalise_counts_keeps_a_count_only_on_a_marked_day() -> None:
    _ = None
    week = "2026-10-19"
    log: Any = {week: {"pu": ["great-solid", _, "partial-solid", _, _, _, _], "sq": [_] * 7}}
    raw = {
        week: {"pu": [3, 2, "1", 4], "sq": [1] * 7, "row": [1] * 7, "__proto__": [1] * 7},
        "2026-10-26": {"pu": [1] * 7},
        "not-a-week": {"pu": [1] * 7},
        "2026-11-02": "not rows",
    }
    assert normalise_counts(raw, log) == {week: {"pu": [3, 0, 0, 0, 0, 0, 0]}}
    assert normalise_counts([1, 2], log) == {}
    assert normalise_counts({week: {"pu": "no list"}}, log) == {}


@pytest.mark.parametrize(
    ("kind", "item", "sets"),
    [
        ("strength", {"id": "pu", "sets": 3}, 3),
        ("mobility", {"id": "hh", "sets": 2}, 2),
        ("strength", {"id": "pu", "sets": 1}, 1),
        ("mobility", {"id": "hh", "sets": 1, "reps": 0, "duration": 60}, 1),
        ("strength", {"id": "pu", "sets": 0}, 0),
        ("strength", {"id": "pu"}, 0),
        ("strength", {"id": "pu", "sets": True}, 0),
        ("strength", None, 0),
        ("food", {"id": "veg", "sets": 3}, 0),
        ("cardio", {"id": "run", "sets": 3}, 0),
    ],
)
def test_counted_sets(kind: str, item: Any, sets: int) -> None:
    """K198, K207: only a strength or mobility item with 1 or more sets counts them."""
    assert counted_sets(kind, item) == sets


def test_keep_counted_reads_each_weeks_plan_source() -> None:
    """JOH-15: a count stays on an item that counts sets in the plan its week shows: its own,
    else the latest earlier one, else the earliest. Rows and weeks left empty drop out."""
    row = [2, 0, 0, 0, 0, 0, 0]
    plans: Any = {
        "2026-10-12": [{"id": "pu", "sets": 3}, {"id": "sq", "sets": 0}],
        "2026-10-26": [{"id": "sq", "sets": 3}],
    }
    counts: Any = {
        "2026-10-05": {"pu": row},  # before every plan: the earliest one
        "2026-10-19": {"pu": row, "sq": row},  # carries 12 October forward
        "2026-10-26": {"pu": row, "sq": row},  # its own plan
    }
    assert keep_counted(counts, "strength", plans) == {
        "2026-10-05": {"pu": row},
        "2026-10-19": {"pu": row},
        "2026-10-26": {"sq": row},
    }
    assert keep_counted(counts, "food", plans) == {}
    assert keep_counted(counts, "strength", {}) == {}
    # A programme's activity can end after its day was marked: `gone` keeps what no plan judges.
    assert keep_counted(counts, "strength", plans, gone=True) == {
        "2026-10-05": {"pu": row},
        "2026-10-19": {"pu": row},
        "2026-10-26": {"pu": row, "sq": row},
    }


# --- steps and run (K238-K241) -------------------------------------------------------------------


@pytest.mark.parametrize("normalise", [normalise_exercise, normalise_mobility])
def test_steps_keep_an_exercises_fields_but_seconds(normalise: Any) -> None:
    raw = {"id": "wl", "name": "Walking lunges", "measure": "steps", "sets": 3, "reps": 20}
    raw |= {"perSide": True, "duration": 30, "target": 2}
    assert normalise(raw) == {
        "id": "wl",
        "name": "Walking lunges",
        "measure": "steps",
        "sets": 3,
        "reps": 20,
        "perSide": True,
        "target": 2,
    }


def test_a_run_keeps_its_weight_and_target_and_drops_the_rest() -> None:
    raw = {"id": "pr", "name": "Park run", "measure": "run", "sets": 3, "reps": 10}
    raw |= {"duration": 60, "perSide": True, "weight": 10, "target": 2}
    run = {"id": "pr", "name": "Park run", "measure": "run", "reps": 0, "target": 2}
    assert normalise_exercise(raw) == {**run, "weight": 10}
    # A mobility item has no weight anyway.
    assert normalise_mobility(raw) == run


@pytest.mark.parametrize("measure", ["reps", "time", "RUN", 1, None, ["run"]])
def test_a_measure_that_is_none_drops_out(measure: object) -> None:
    raw = {"id": "pu", "name": "Push-ups", "measure": measure, "sets": 3, "reps": 10}
    assert normalise_exercise(raw) == {
        "id": "pu",
        "name": "Push-ups",
        "sets": 3,
        "reps": 10,
        "target": 3,
    }


def test_strict_item_names_what_a_measure_gets_wrong() -> None:
    def problems(**raw: Any) -> list[str]:
        return strict_kind_item(STRENGTH.id, {"id": "a", "name": "A", **raw}).problems

    assert problems(measure="run", sets=3, reps=5, duration=30, perSide=True) == [
        "a run has no sets, reps, seconds, per_side"
    ]
    assert problems(measure="run", reps=0, perSide=False, weight=10) == []
    assert problems(measure="steps", reps=20, duration=30) == ["steps take no seconds"]
    assert problems(measure="steps", sets=3, reps=20, perSide=True) == []
    assert problems(measure="walk") == [
        "measure must be steps or run, or left out for reps or time"
    ]
    assert strict_kind_item(STRENGTH.id, {"id": "a", "name": "A", "measure": "run"}).item == {
        "id": "a",
        "name": "A",
        "measure": "run",
        "reps": 0,
        "target": 3,
    }


def test_a_run_counts_one_set_and_keeps_a_count_up_to_4() -> None:
    """A run's count is recovery days + 1: 1 to 4. A higher one is dropped, its mark kept."""
    run = {"id": "pr", "measure": "run"}
    steps = {"id": "wl", "measure": "steps", "sets": 3}
    assert (counted_sets("strength", run), counted_sets("mobility", run)) == (1, 1)
    assert counted_sets("cardio", run) == 0
    assert counted_sets("strength", steps) == 3
    assert is_recovery(run) and not is_recovery(steps) and not is_recovery(None)
    assert is_steps(steps) and not is_steps(run) and not is_steps(None)
    assert [keeps_count("strength", run, n) for n in (0, 1, 4, 5, 20)] == [
        True,
        True,
        True,
        False,
        False,
    ]
    assert [keeps_count("strength", steps, n) for n in (0, 1, 20, 21)] == [True, True, True, False]
    assert keeps_count("food", {"id": "veg"}, 0)
    assert not keeps_count("food", {"id": "veg"}, 1)
    assert recovery_days([1, 2, 3, 4, 5, 0, 20]) == [0, 1, 2, 3, None, None, None]
    plans: Any = {"2026-10-19": [run, steps]}
    counts: Any = {"2026-10-19": {"pr": [1, 4, 5, 0, 0, 0, 0], "wl": [5, 0, 0, 0, 0, 0, 2]}}
    assert keep_counted(counts, "strength", plans) == {
        "2026-10-19": {"pr": [1, 4, 0, 0, 0, 0, 0], "wl": [5, 0, 0, 0, 0, 0, 2]}
    }
    gone: Any = {"2026-10-19": {"pr": [5, 0, 0, 0, 0, 0, 0]}}
    assert keep_counted(gone, "strength", plans) == {}


def test_a_files_counts_parse_beside_its_log() -> None:
    """A version 7 section's `counts` normalise against its log; a section without any has no
    key, so a file from before K198 reads as it did."""
    _ = None
    week = "2026-10-19"
    file = {
        "format": "tracker-export",
        "version": 7,
        "trackers": [],
        "sections": {
            "exercise": {
                "log": {week: {"pu": ["partial-solid", _, _, _, _, _, _]}},
                "counts": {week: {"pu": [1, 5, 0, 0, 0, 0, 0]}},
            },
            "diet": {"log": {}, "counts": {week: {"veg": [1] * 7}}},
        },
    }
    data = parse_export(json.dumps(file))
    assert data["sections"]["exercise"]["counts"] == {week: {"pu": [1, 0, 0, 0, 0, 0, 0]}}
    assert "counts" not in data["sections"]["diet"]
    assert "counts" not in data["sections"]["cardio"]


def test_a_merge_takes_each_days_count_with_its_mark() -> None:
    """A marked day keeps its own count, or none; an empty day takes the file's mark and count.
    The summary still counts the days that gained a mark."""
    _ = None
    week = "2026-10-19"
    mine: SectionData = {
        "plans": {},
        "log": {week: {"pu": ["great", "partial-solid", _, _, _, _, _]}},
        "details": {},
        "counts": {week: {"pu": [0, 2, 0, 0, 0, 0, 0]}},
    }
    theirs: SectionData = {
        "plans": {},
        "log": {
            week: {
                "pu": ["partial-solid", "great-solid", "great-solid", _, _, _, _],
                "sq": ["great-solid", _, _, _, _, _, _],
            }
        },
        "details": {},
        "counts": {week: {"pu": [1, 3, 3, 0, 0, 0, 0], "sq": [3, 0, 0, 0, 0, 0, 0]}},
    }
    assert merge_counts(mine, theirs) == {
        week: {"pu": [0, 2, 3, 0, 0, 0, 0], "sq": [3, 0, 0, 0, 0, 0, 0]}
    }
    assert merge_summary(mine, theirs)["ticks"] == 2
    # Nothing counted on either side: no week.
    plain: SectionData = {"plans": {}, "log": mine["log"], "details": {}}
    assert merge_counts(plain, plain) == {}
    # A row whose counts all sit under the account's own uncounted marks drops.
    under: SectionData = {**theirs, "counts": {week: {"pu": [1, 0, 0, 0, 0, 0, 0]}}}
    assert merge_counts(plain, under) == {}


def test_the_rest_look_and_colour_are_kept_only_as_their_choices() -> None:
    """K218: Band or Name only, and Green, Blue, Violet or Sand, in those words. Anything else,
    or nothing, leaves the key out (not known), so saved settings keep theirs."""
    from tracker_api.validate import REST_COLOURS, REST_LOOKS

    assert REST_LOOKS == ("band", "name")
    assert REST_COLOURS == ("green", "blue", "violet", "sand")
    for look in REST_LOOKS:
        assert normalise_portable({"restLook": look})["restLook"] == look
    for colour in REST_COLOURS:
        assert normalise_portable({"restColour": colour})["restColour"] == colour
    assert "restLook" not in normalise_portable({})
    assert "restColour" not in normalise_portable({})
    others: list[Any] = [None, "Band", " band", "", "stripe", "teal", "Green", 1, True, [], {}]
    for other in others:
        out = normalise_portable({"restLook": other, "restColour": other})
        assert "restLook" not in out and "restColour" not in out, other


def test_the_week_view_is_kept_only_as_one_of_its_three_choices() -> None:
    """Mon-Sun (`week`), Last 7 days (`last7`) or Last 14 days (`last14`), in those words, Mon-Sun
    until it is set. Anything else, or nothing, leaves the key out (not known), so saved settings
    keep theirs."""
    from tracker_api.validate import DEFAULT_WEEK_VIEW, WEEK_VIEWS, is_week_view

    assert WEEK_VIEWS == ("week", "last7", "last14")
    assert DEFAULT_WEEK_VIEW == "week"
    for view in WEEK_VIEWS:
        assert is_week_view(view)
        assert normalise_portable({"weekView": view})["weekView"] == view
    assert "weekView" not in normalise_portable({})
    others: list[Any] = [None, "Week", " week", "", "last", "last21", "7", 7, 14, True, [], {}]
    for other in others:
        assert not is_week_view(other), other
        assert "weekView" not in normalise_portable({"weekView": other}), other


def test_check_rest_body_takes_true_or_false_only() -> None:
    from tracker_api.validate import check_rest_body

    assert check_rest_body({"rest": True}) is True
    assert check_rest_body({"rest": False}) is False
    bad: list[Any] = [{}, {"rest": None}, {"rest": 1}, {"rest": 0}, {"rest": "true"}, {"rest": []}]
    for body in bad:
        with pytest.raises(Invalid, match="rest must be true or false"):
            check_rest_body(body)


@pytest.mark.parametrize(
    ("raw", "rest"),
    [
        ({"2026-10-19": 4}, {"2026-10-19": 4}),
        ({"2026-10-19": 127.0}, {"2026-10-19": 127}),
        ({"2026-10-19": 0}, {}),
        ({"2026-10-19": 128}, {}),
        ({"2026-10-19": -1}, {}),
        ({"2026-10-19": 1.5}, {}),
        ({"2026-10-19": True}, {}),
        ({"2026-10-19": "4"}, {}),
        ({"2026-10-21": 4}, {}),
        ({"2026-02-30": 4}, {}),
        ({"__proto__": 4}, {}),
        ([], {}),
        (None, {}),
    ],
)
def test_normalise_rest(raw: object, rest: dict[str, int]) -> None:
    """A file's rest days: each Monday to a 7-bit mask of days, 1 to 127, Monday in bit 0."""
    from tracker_api.validate import normalise_rest

    assert normalise_rest(raw) == rest


def test_the_summary_counts_the_rest_days_a_file_adds() -> None:
    """K218: only the days the account hasn't; and no rest count when the file carries none."""
    mine: SectionData = {"plans": {}, "log": {}, "details": {}, "rest": {"2026-10-19": 1}}
    theirs: SectionData = {"plans": {}, "log": {}, "details": {}, "rest": {"2026-10-19": 3}}
    assert merge_summary(mine, theirs) == {"weeks": 0, "ticks": 0, "details": 0, "rest": 1}
    plain: SectionData = {"plans": {}, "log": {}, "details": {}}
    assert "rest" not in merge_summary(mine, plain)


def test_an_exercise_keeps_its_group_trimmed_and_drops_a_bad_one() -> None:
    """K277: 1 to 40 characters once trimmed, on strength and mobility items alike; anything
    else is no group. A cardio item and a food have none."""
    base = {"id": "pu", "name": "Push Ups", "reps": 10, "target": 3}
    assert normalise_exercise({**base, "group": "  Push Ups "})["group"] == "Push Ups"  # type: ignore[index]
    assert normalise_mobility({**base, "group": "Hips"})["group"] == "Hips"  # type: ignore[index]
    run = normalise_exercise({**base, "measure": "run", "group": "Runs"})
    assert run is not None and run["group"] == "Runs"
    for bad in ("", "   ", "x" * 41, 7, None, ["Push Ups"]):
        item = normalise_exercise({**base, "group": bad})
        assert item is not None and "group" not in item
    assert normalise_group("x" * 40) == "x" * 40
    cardio = strict_kind_item(CARDIO.id, {"id": "c", "name": "Ride", "group": "Bikes"}).item
    assert cardio is not None and "group" not in cardio


def test_strict_item_names_a_bad_group() -> None:
    base = {"id": "pu", "name": "Push Ups", "reps": 10}
    assert strict_kind_item(STRENGTH.id, {**base, "group": "x" * 41}).problems == [
        "group is over 40 characters"
    ]
    assert strict_kind_item(MOBILITY.id, {**base, "group": 3}).problems == ["group must be text"]
    item = strict_kind_item(STRENGTH.id, {**base, "group": " Push Ups "}).item
    assert item is not None and item["group"] == "Push Ups"
    blank = strict_kind_item(STRENGTH.id, {**base, "group": " "}).item
    assert blank is not None and "group" not in blank


def test_js_trim_takes_what_javascripts_trim_takes() -> None:
    # The WhiteSpace and LineTerminator code points of ECMAScript, and nothing else.
    assert (
        js_trim("\ufeff\t\v\f \u00a0\u1680\u2000\u200aname\u2028\u2029\u202f\u205f\u3000\n\r")
        == "name"
    )
    assert (
        js_trim("\u0085\u001c\u001d\u001e\u001fname\u0085")
        == "\u0085\u001c\u001d\u001e\u001fname\u0085"
    )
    assert js_trim("a b") == "a b"


def test_a_files_run_with_over_200_activities_is_dropped() -> None:
    """The document's and the added ones, ended or not; an undone add doesn't count."""
    from tracker_api.validate import MAX_RUN_ACTIVITIES, normalise_run_file

    def run(adds: int, undone: int = 0) -> dict[str, Any]:
        changes = [
            {
                "seq": n,
                "madeAt": 1,
                "from": "2026-12-16",
                "change": {"type": "add-activity", "activity": {"key": f"x{n}"}},
                "source": "app",
                "undoneBy": 5000 if n <= undone else None,
            }
            for n in range(1, adds + 1)
        ]
        doc = {"activities": [{"key": "squat"}, {"key": "row"}]}
        return {"tracker": "p1", "doc": doc, "start": "2026-12-14", "changes": changes}

    assert normalise_run_file(run(MAX_RUN_ACTIVITIES - 2)) is not None
    assert normalise_run_file(run(MAX_RUN_ACTIVITIES - 1)) is None
    assert normalise_run_file(run(MAX_RUN_ACTIVITIES - 1, undone=1)) is not None
