"""The programme format (spec docs/specs/2026-11-17-programmes.md §3): parsing, validation, the
JSON Schema, parameters and the expansion of values, progressions and overrides.

The cases live in `fixtures/programmes/` so the web app's tests can read them too: `valid/` holds
documents that parse, `invalid.json` each broken document with every error it must report, and
`expansions/` golden weeks worked by hand (the mockup's numbers and the spec's §7.1 table).
"""

import json
from collections.abc import Mapping
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from jsonschema import Draft202012Validator

from tracker_api import plan_items, shapes
from tracker_api.programme import (
    FORMAT,
    MAX_ACTIVITIES,
    MAX_KEY,
    MAX_PARAMS,
    MAX_PROBLEMS,
    MAX_REPS,
    MAX_WEEKS,
    SCHEMA_PATH,
    Limit,
    PlanValues,
    ProgrammeError,
    ProgrammeInvalid,
    Resolved,
    Scale,
    Series,
    check_programme,
    parse_programme,
    programme_schema,
    resolve,
    round_to_step,
)
from tracker_api.programme_replay import Change, Run, replay

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures" / "programmes"
VALID = sorted((FIXTURES / "valid").glob("*.json"))
EXPANSIONS = sorted((FIXTURES / "expansions").glob("*.json"))
INVALID: list[dict[str, Any]] = json.loads((FIXTURES / "invalid.json").read_text(encoding="utf-8"))
#: The rules the JSON Schema can't express, which the Python validator alone enforces. Each
#: invalid fixture the schema accepts names one of them.
PYTHON_ONLY = {
    "activity keys are unique",
    "a reference names one of the programme's parameters",
    "a parameter's min, max and default agree",
    "a parameter's value fits each place that uses it",
    "a weight or distance step is in hundredths",
    "every week's value fits the item",
    "override weeks are within the programme's weeks",
    "a week has at most one override",
    "an override names the programme's activities",
    "an override changes only fields the activity has",
}


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def planned(
    resolved: Resolved, behind: Mapping[str, int] | None = None
) -> list[dict[str, PlanValues]]:
    """Each programme week's values, by activity, as a run of the programme shows them on its
    Sunday. An activity in `behind` is paused for that many weeks from the start."""
    start = date(2026, 11, 23)
    pauses = [
        Change(
            seq=n,
            from_date=start,
            made_at=datetime(2026, 11, 23),
            body={"type": "pause-activity", "activity": key, "weeks": weeks},
        )
        for n, (key, weeks) in enumerate((behind or {}).items(), start=1)
    ]
    weeks = replay(Run(resolved=resolved, start=start), pauses).weeks
    assert len(weeks) == resolved.programme.weeks
    return [
        {key: act.values for key, act in week.days[6].activities.items() if act.values is not None}
        for week in weeks
    ]


def spec_example() -> dict[str, Any]:
    doc: dict[str, Any] = load(FIXTURES / "valid" / "spec-example.json")
    return doc


def errors_of(doc: object) -> list[tuple[str, str]]:
    return sorted((e.path, e.message) for e in check_programme(doc))


# ---- §3.1 and §3.4: the document and its validation ----


@pytest.mark.parametrize("path", VALID, ids=lambda p: p.stem)
def test_each_valid_fixture_parses_with_no_errors(path: Path) -> None:
    doc = load(path)
    assert check_programme(doc) == []
    programme = parse_programme(doc)
    assert programme.name == doc["name"]
    assert programme.kind == doc["kind"]
    assert programme.weeks == doc["weeks"]
    assert [a.key for a in programme.activities] == [a["key"] for a in doc["activities"]]


@pytest.mark.parametrize("case", INVALID, ids=lambda c: c["name"])
def test_each_invalid_fixture_reports_every_error_with_its_path(case: dict[str, Any]) -> None:
    expected = sorted((e["path"], e["message"]) for e in case["errors"])
    assert errors_of(case["document"]) == expected
    with pytest.raises(ProgrammeInvalid) as raised:
        parse_programme(case["document"])
    assert sorted((e.path, e.message) for e in raised.value.errors) == expected


def test_invalid_fixtures_have_unique_names_and_cover_every_python_only_rule() -> None:
    names = [c["name"] for c in INVALID]
    assert len(names) == len(set(names))
    assert {c["pythonOnly"] for c in INVALID if not c["schemaRejects"]} == PYTHON_ONLY


def test_a_programme_runs_up_to_156_weeks_and_an_increase_every_52() -> None:
    """K182: three years, with an override in the last week. `every` keeps 1 to 52 (the
    invalid fixtures refuse 157 weeks and an `every` of 53)."""
    doc = spec_example()
    doc["weeks"] = 156
    doc["overrides"][0]["weeks"] = [4, 156]
    doc["activities"][0]["weight"]["max"] = 150
    doc["activities"][1]["duration"]["every"] = 52
    assert check_programme(doc) == []
    assert Draft202012Validator(programme_schema()).is_valid(doc)
    doc["weeks"] = 157
    assert errors_of(doc) == [("weeks", "give a whole number from 1 to 156.")]


def test_an_error_reads_as_its_path_then_its_sentence() -> None:
    """The spec's §3.4 example, word for word."""
    doc = spec_example()
    doc["activities"].append(
        {"key": "row", "name": "Row", "weight": {"start": 30, "add": 2.5, "rate": 5}}
    )
    assert [str(e) for e in check_programme(doc)] == [
        "activities[2].weight.rate: a progression has add or rate, not both."
    ]
    assert str(ProgrammeError("", "a programme is a JSON object.")) == (
        "a programme is a JSON object."
    )


def test_parse_reports_every_error_in_one_exception() -> None:
    case = next(c for c in INVALID if c["name"] == "every-error-at-once")
    with pytest.raises(ProgrammeInvalid) as raised:
        parse_programme(case["document"])
    assert len(raised.value.errors) == 5
    assert str(raised.value).startswith("5 problems: ")


def test_a_document_with_decimals_parses_as_one_with_floats() -> None:
    """`json.loads(..., parse_float=Decimal)` and plain floats give the same programme."""
    text = (FIXTURES / "valid" / "beginner-5x5.json").read_text(encoding="utf-8")
    assert parse_programme(json.loads(text, parse_float=Decimal)) == parse_programme(
        json.loads(text)
    )


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), Decimal("NaN"), Decimal("Infinity")])
def test_a_number_must_be_finite(bad: object) -> None:
    doc = spec_example()
    doc["activities"][1]["sets"] = bad
    assert errors_of(doc) == [
        ("activities[1].sets", "give a whole number from 1 to 20, a parameter or a progression.")
    ]


def test_the_name_is_trimmed_and_optional_fields_default() -> None:
    doc = load(FIXTURES / "valid" / "minimal.json")
    doc["name"] = "  Push-ups  "
    programme = parse_programme(doc)
    assert programme.name == "Push-ups"
    assert programme.description is None
    assert programme.daily_target == 3  # the kind's default (types.STRENGTH)
    assert programme.params == {}
    assert programme.overrides == ()
    (push_ups,) = programme.activities
    assert push_ups.notes is None
    assert push_ups.link is None
    assert push_ups.per_side is None


def test_a_cardio_programme_has_no_daily_target() -> None:
    assert parse_programme(load(FIXTURES / "valid" / "cardio.json")).daily_target is None


def test_recommended_days_are_read_in_week_order_and_checked() -> None:
    """K415: codes from mon to sun, each once; a document without them is as valid as before."""
    raw = load(FIXTURES / "valid" / "format-example.json")
    assert parse_programme(raw).activity("squat").recommended_days == ("mon", "wed", "fri")
    assert parse_programme(raw).activity("plank").recommended_days == ()
    raw["activities"][0]["recommendedDays"] = ["sat", "wed"]
    assert parse_programme(raw).activity("squat").recommended_days == ("wed", "sat")
    others: list[object] = [[], ["Wed"], ["wed", "wed"], ["wed", 3], "wed", None, {"wed": True}]
    for other in others:
        raw["activities"][0]["recommendedDays"] = other
        (error,) = check_programme(raw)
        assert error.path == "activities[0].recommendedDays", other
        assert error.message.startswith("give a list of days, each once, from mon, tue"), other


def test_activity_text_fields_are_kept() -> None:
    programme = parse_programme(load(FIXTURES / "valid" / "beginner-5x5.json"))
    assert programme.description is not None
    squat = programme.activity("squat")
    assert squat.name == "Back squat"
    assert squat.notes == "Belt from week 5."
    mobility = parse_programme(load(FIXTURES / "valid" / "mobility.json"))
    hip = mobility.activity("hip-flexor")
    assert hip.link == "https://example.com/hip-flexor"
    assert hip.per_side is True
    with pytest.raises(KeyError):
        programme.activity("bench-press")


def test_an_activity_keeps_its_measure_and_a_run_only_target_and_weight() -> None:
    """K238-K241: `measure` is a flag, as perSide is; a run's values are its target and weight."""
    programme = parse_programme(load(FIXTURES / "valid" / "steps-and-run.json"))
    lunges, park_run, ruck = programme.activities
    assert (lunges.measure, lunges.per_side, set(lunges.values)) == (
        "steps",
        True,
        {"target", "sets", "reps"},
    )
    assert (park_run.measure, park_run.per_side, set(park_run.values)) == ("run", None, {"target"})
    assert (ruck.measure, set(ruck.values)) == ("run", {"target", "weight"})
    assert parse_programme(spec_example()).activities[0].measure is None


def test_the_format_string_is_the_first_version() -> None:
    assert FORMAT == "tracker-programme/1"


# ---- The JSON Schema ----


def test_the_committed_schema_is_the_generated_one() -> None:
    """`programme.schema.json` is written from `programme_schema()`; regenerate it with
    `uv run python -m tracker_api.programme > src/tracker_api/programme.schema.json`."""
    generated = json.dumps(programme_schema(), ensure_ascii=False, indent=2) + "\n"
    assert SCHEMA_PATH.read_text(encoding="utf-8") == generated


def test_the_schema_is_a_valid_2020_12_schema() -> None:
    Draft202012Validator.check_schema(programme_schema())
    assert SCHEMA_PATH.parent.name == "tracker_api"


def test_the_schema_uses_the_item_caps() -> None:
    defs = programme_schema()["$defs"]
    assert defs["strength.weight.literal"]["maximum"] == shapes.MAX_WEIGHT
    assert defs["strength.sets.literal"]["maximum"] == shapes.MAX_SETS
    assert defs["strength.duration.literal"]["maximum"] == shapes.MAX_DURATION
    assert defs["cardio.duration.literal"]["maximum"] == shapes.MAX_CARDIO_DURATION
    assert defs["cardio.distance.literal"]["maximum"] == shapes.MAX_DISTANCE
    assert defs["strength.reps.literal"]["maximum"] == MAX_REPS


@pytest.mark.parametrize("path", VALID, ids=lambda p: p.stem)
def test_the_schema_accepts_each_valid_fixture(path: Path) -> None:
    assert list(Draft202012Validator(programme_schema()).iter_errors(load(path))) == []


@pytest.mark.parametrize("case", INVALID, ids=lambda c: c["name"])
def test_the_schema_rejects_each_invalid_fixture_it_can_express(case: dict[str, Any]) -> None:
    """A document the schema accepts but the validator rejects breaks a Python-only rule."""
    valid = Draft202012Validator(programme_schema()).is_valid(case["document"])
    assert valid is not case["schemaRejects"]


# ---- §3.2: values and progressions ----


def test_rounding_goes_to_the_nearest_step_with_halves_up() -> None:
    assert round_to_step(Decimal("33.75"), Decimal("2.5")) == Decimal("35")
    assert round_to_step(Decimal("33.74"), Decimal("2.5")) == Decimal("32.5")
    assert round_to_step(Decimal("12.25"), Decimal("0.5")) == Decimal("12.5")
    assert round_to_step(Decimal("2.5"), Decimal("1")) == Decimal("3")
    assert round_to_step(Decimal("1277.76"), Decimal("60")) == Decimal("1260")


def test_rounding_a_huge_value_does_not_raise() -> None:
    assert round_to_step(Decimal("1E+80"), Decimal("0.01")) == Decimal("1E+80")


def test_add_steps_every_n_weeks() -> None:
    """`start + add * floor((n - 1) / every)`."""
    series = Series(start=Decimal(30), add=Decimal(5), every=2, step=Decimal(5))
    assert [series.value(n) for n in range(1, 7)] == [30, 30, 35, 35, 40, 40]


def test_rate_compounds_every_n_weeks() -> None:
    """`start * (1 + rate / 100) ^ floor((n - 1) / every)`."""
    series = Series(start=Decimal(100), rate=Decimal(10), every=2, step=Decimal("0.01"))
    assert [series.value(n) for n in range(1, 6)] == [100, 100, 110, 110, 121]


def test_the_value_is_capped_at_max_before_it_is_rounded() -> None:
    series = Series(start=Decimal(80), add=Decimal(7), max=Decimal(91), step=Decimal(5))
    assert [series.raw(n) for n in (1, 2, 3)] == [80, 87, 91]
    assert [series.value(n) for n in (1, 2, 3)] == [80, 85, 90]


def test_a_scale_applies_after_the_cap_and_before_the_rounding() -> None:
    series = Series(start=Decimal(100), max=Decimal(90), step=Decimal("2.5"))
    assert series.value(1, Scale(Decimal("0.9"))) == Decimal("80")  # 90 * 0.9 = 81 → 80
    assert series.value(1, Scale(Decimal("1.1"))) == Decimal("100")  # 99 → 100, past max
    assert series.value(1, Decimal("70")) == Decimal("70")


def test_no_increase_is_a_constant() -> None:
    series = Series(start=Decimal("41.3"), step=Decimal("0.5"))
    assert {series.value(n) for n in range(1, 53)} == {Decimal("41.5")}


def test_the_engine_works_in_decimals() -> None:
    """0.1 + 0.2 is 0.3 here, so the rounding never sees float noise at a half."""
    series = Series(start=Decimal("0.1"), add=Decimal("0.2"), step=Decimal("0.01"))
    assert series.raw(2) == Decimal("0.3")
    # 2.675 is a half in decimals (it rounds up to 2.68); as a float it is 2.67499999...
    assert Series(start=Decimal("2.675"), step=Decimal("0.01")).value(1) == Decimal("2.68")


def test_spec_7_1_before_row() -> None:
    """10 kg at 10% a week, rounded to 0.5 kg: 10, 11, 12, 13.5, 14.5."""
    resolved = resolve(parse_programme(load(FIXTURES / "valid" / "ten-kg.json")))
    weights = [week["lift"]["weight"] for week in planned(resolved)[:5]]
    assert weights == [10, 11, 12, 13.5, 14.5]


def test_a_series_can_continue_from_a_later_week() -> None:
    """The spec's §7.1 After row: from week 3's shown 12 kg at 15%. `origin` is the activity
    week whose value is `start`; the replay (W2) starts a segment this way."""
    after = Series(start=Decimal(12), rate=Decimal(15), step=Decimal("0.5"), origin=3)
    assert [after.value(n) for n in (3, 4, 5)] == [12, 14, 16]
    with pytest.raises(ValueError, match="before its origin"):
        after.value(2)


def test_a_series_keeps_its_rule_for_the_replay() -> None:
    resolved = resolve(parse_programme(spec_example()), {"squat": 50})
    squat = resolved.series["squat"]["weight"]
    assert squat == Series(start=Decimal(50), rate=Decimal(5), step=Decimal("2.5"))
    plank = resolved.series["plank"]["duration"]
    assert plank == Series(
        start=Decimal(30), add=Decimal(5), every=2, max=Decimal(90), step=Decimal(5)
    )
    assert resolved.series["squat"]["sets"] == Series(start=Decimal(5), step=Decimal(1))


def test_default_steps() -> None:
    """Defaults: weight 0.5 kg, distance 0.1 km, duration 5 s, others 1. A bare value keeps the
    item's own precision (whole numbers, or hundredths for weight and distance)."""
    doc = spec_example()
    doc["activities"] = [
        {"key": "a", "name": "A", "sets": {"start": 3}, "reps": {"start": 5}},
        {"key": "b", "name": "B", "duration": {"start": 30}, "weight": {"start": 40}},
        {"key": "c", "name": "C", "target": 2, "weight": 41.25, "duration": 33},
    ]
    doc["overrides"] = []
    resolved = resolve(parse_programme(doc))
    steps = {k: {f: s.step for f, s in fields.items()} for k, fields in resolved.series.items()}
    assert steps == {
        "a": {"target": 1, "sets": 1, "reps": 1},
        "b": {"target": 1, "duration": 5, "weight": Decimal("0.5")},
        "c": {"target": 1, "weight": Decimal("0.01"), "duration": 1},
    }
    assert planned(resolved)[0]["c"] == {
        "target": 2,
        "weight": 41.25,
        "duration": 33,
    }
    cardio = resolve(parse_programme(load(FIXTURES / "valid" / "cardio.json")))
    assert cardio.series["run"]["distance"].step == Decimal("0.1")


def test_output_values_have_the_item_shapes() -> None:
    resolved = resolve(parse_programme(load(FIXTURES / "valid" / "cardio.json")))
    week = planned(resolved)[2]
    run = week["run"]
    assert type(run["target"]) is int
    assert type(run["duration"]) is int
    assert type(run["distance"]) is int  # 4 km: whole, as values.whole() writes it
    assert type(week["long-ride"]["distance"]) is float  # 24.2
    item = plan_items.normalise_cardio({"id": "x", "name": "Run", **run})
    assert item == {"id": "x", "name": "Run", **run}


# ---- §3.3: overrides ----


def test_an_override_does_not_change_the_series() -> None:
    """The week after a deload continues as if the deload hadn't happened."""
    resolved = resolve(parse_programme(spec_example()))
    weights = [week["squat"]["weight"] for week in planned(resolved)[2:5]]
    assert weights == [45, 42.5, 47.5]  # 46.305 * 0.9 in week 4; 48.62 in week 5


def test_an_activity_override_beats_star_field_by_field() -> None:
    programme = parse_programme(load(FIXTURES / "valid" / "beginner-5x5.json"))
    assert programme.override_at(4, "deadlift", "sets") == Decimal(1)
    assert programme.override_at(4, "deadlift", "weight") == Scale(Decimal("0.9"))
    assert programme.override_at(4, "squat", "sets") == Decimal(3)
    assert programme.override_at(5, "squat", "sets") is None
    assert programme.label_at(4) == "Deload"
    assert programme.label_at(5) is None


def test_a_star_override_skips_activities_without_the_field() -> None:
    resolved = resolve(parse_programme(spec_example()))
    assert "weight" not in planned(resolved)[3]["plank"]


def test_an_override_without_a_label() -> None:
    doc = spec_example()
    del doc["overrides"][0]["label"]
    programme = parse_programme(doc)
    assert programme.label_at(4) is None
    assert programme.override_at(4, "squat", "sets") == Decimal(3)


# ---- K192: a rest stops the progression ----


def rest_doc(*overrides: dict[str, Any], weeks: int = 7, **squat: Any) -> dict[str, Any]:
    """John's example (K192): a back squat from 40 kg, 2.5 kg a week, and a bench beside it.
    `squat` replaces the squat's own fields."""
    return {
        "format": FORMAT,
        "name": "Rest weeks",
        "kind": "strength",
        "weeks": weeks,
        "activities": [
            {
                "key": "squat",
                "name": "Back squat",
                "target": 3,
                "sets": 5,
                "reps": 5,
                "weight": {"start": 40, "add": 2.5},
                **squat,
            },
            {
                "key": "bench",
                "name": "Bench press",
                "target": 3,
                "sets": 5,
                "reps": 5,
                "weight": {"start": 30, "add": 2.5},
            },
        ],
        "overrides": list(overrides),
    }


def rest(*weeks: int, key: str = "squat", **fields: Any) -> dict[str, Any]:
    """An exception week: a rest (target 0) for `key` unless `fields` says otherwise."""
    return {"weeks": list(weeks), "activities": {key: fields or {"target": 0}}}


STRAIGHT = [40, 42.5, 45, 47.5, 50, 52.5, 55]
#: (id, overrides, the squat's own fields, its weight in programme weeks 1 to 7, the activity
#: weeks). The web's grid, the draft and a run all compute these.
REST_CASES: list[tuple[str, list[dict[str, Any]], dict[str, Any], list[Any], list[int]]] = [
    ("no rest", [], {}, STRAIGHT, [1, 2, 3, 4, 5, 6, 7]),
    ("john", [rest(4)], {}, [40, 42.5, 45, 45, 45, 47.5, 50], [1, 2, 3, 3, 3, 4, 5]),
    ("two in a row", [rest(4, 5)], {}, [40, 42.5, 45, 45, 45, 45, 47.5], [1, 2, 3, 3, 3, 3, 4]),
    ("week 1", [rest(1)], {}, [40, 40, 42.5, 45, 47.5, 50, 52.5], [1, 1, 2, 3, 4, 5, 6]),
    ("last week", [rest(7)], {}, [40, 42.5, 45, 47.5, 50, 52.5, 52.5], [1, 2, 3, 4, 5, 6, 6]),
    (
        "star",
        [{"weeks": [4], "activities": {"*": {"target": 0}}}],
        {},
        [40, 42.5, 45, 45, 45, 47.5, 50],
        [1, 2, 3, 3, 3, 4, 5],
    ),
    (
        "own target beats star",
        [{"weeks": [4], "activities": {"*": {"target": 0}, "squat": {"target": 2}}}],
        {},
        STRAIGHT,
        [1, 2, 3, 4, 5, 6, 7],
    ),
    (
        "scale to 0",
        [rest(4, target={"scale": 0.1})],
        {},
        [40, 42.5, 45, 45, 45, 47.5, 50],
        [1, 2, 3, 3, 3, 4, 5],
    ),
    ("scale to 2", [rest(4, target={"scale": 0.5})], {}, STRAIGHT, [1, 2, 3, 4, 5, 6, 7]),
    (
        "deload",
        [rest(4, sets=3, weight={"scale": 0.9})],
        {},
        [40, 42.5, 45, 43, 50, 52.5, 55],  # 47.5 x 0.9 = 42.75, shown as 43
        [1, 2, 3, 4, 5, 6, 7],
    ),
    (
        "every 2",
        [rest(4)],
        {"weight": {"start": 40, "add": 2.5, "every": 2}},
        [40, 40, 42.5, 42.5, 42.5, 42.5, 45],
        [1, 2, 3, 3, 3, 4, 5],
    ),
    ("base target 0", [rest(4)], {"target": 0}, STRAIGHT, [1, 2, 3, 4, 5, 6, 7]),
]


@pytest.mark.parametrize(
    ("overrides", "squat", "weights", "activity_weeks"),
    [case[1:] for case in REST_CASES],
    ids=[case[0] for case in REST_CASES],
)
def test_a_rest_stops_the_series_and_picks_up_at_the_previous_setting(
    overrides: list[dict[str, Any]], squat: dict[str, Any], weights: list[Any], activity_weeks: Any
) -> None:
    """K192: in a week whose target an exception puts at 0, the activity week doesn't advance,
    and the week after repeats the one before the rest. Deloads still don't bend the series."""
    resolved = resolve(parse_programme(rest_doc(*overrides, **squat)))
    weeks = [week["squat"] for week in planned(resolved)[:7]]
    assert [w["weight"] for w in weeks] == weights
    assert resolved.activity_weeks("squat") == tuple(activity_weeks)


def test_a_rest_week_shows_the_value_it_comes_back_at_with_no_sessions() -> None:
    resolved = resolve(parse_programme(rest_doc(rest(4))))
    week = planned(resolved)[3]
    assert week["squat"] == {"target": 0, "sets": 5, "reps": 5, "weight": 45}
    # The bench doesn't rest, so its week runs on.
    assert week["bench"] == {"target": 3, "sets": 5, "reps": 5, "weight": 37.5}
    assert resolved.activity_weeks("bench") == (1, 2, 3, 4, 5, 6, 7)


def test_a_week_limit_names_the_programme_week_a_rest_moves_it_to() -> None:
    """The range check follows the rest-shifted activity weeks: 525 kg is activity week 6, which
    a rest in week 4 moves from programme week 6 to 8."""
    heavy = {"weight": {"start": 400, "add": 25}}
    [error] = check_programme(rest_doc(weeks=8, **heavy))
    assert error.message == "week 6 comes to 525 kg. The most is 500."
    assert error.limit is not None and error.limit.weeks == (6, 7, 8)
    [error] = check_programme(rest_doc(rest(4), weeks=8, **heavy))
    assert error.message == "week 8 comes to 525 kg. The most is 500."
    assert error.limit == Limit(activity="squat", field="weight", week=8, weeks=(8,))


# ---- Parameters ----


def test_parameters_default_to_the_programmes() -> None:
    resolved = resolve(parse_programme(spec_example()))
    assert resolved.params == {"squat": Decimal(40), "rate": Decimal(5)}


def test_given_parameters_replace_the_defaults() -> None:
    resolved = resolve(parse_programme(spec_example()), {"squat": 60, "rate": 2.5})
    assert resolved.params == {"squat": Decimal(60), "rate": Decimal("2.5")}
    assert planned(resolved)[1]["squat"]["weight"] == 62.5  # 61.5 → 62.5


@pytest.mark.parametrize(
    ("given", "errors"),
    [
        ({"bench": 50}, [("params.bench", "the programme has no parameter called bench.")]),
        ({"squat": "60"}, [("params.squat", "give a number.")]),
        ({"squat": True}, [("params.squat", "give a number.")]),
        ({"squat": None}, [("params.squat", "give a number.")]),
        (
            {"Squat start": 1},
            [('params["Squat start"]', "the programme has no parameter called Squat start.")],
        ),
        ({"squat": 600}, [("activities[0].weight", "week 1 comes to 600 kg. The most is 500.")]),
        (
            {"rate": 1500},
            [
                (
                    "activities[0].weight.rate",
                    "$rate is 1,500. A rate is above -100 and at most 1,000.",
                )
            ],
        ),
        (
            {"squat": 0.5},
            [("activities[0].weight", "week 1 comes to 0 kg. It must be above 0.")],
        ),
    ],
)
def test_given_parameters_are_checked(
    given: dict[str, object], errors: list[tuple[str, str]]
) -> None:
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(parse_programme(spec_example()), given)
    assert sorted((e.path, e.message) for e in raised.value.errors) == errors


def test_given_parameters_are_held_to_min_and_max() -> None:
    programme = parse_programme(load(FIXTURES / "valid" / "beginner-5x5.json"))
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(programme, {"squat": 10, "rate": 25})
    assert sorted((e.path, e.message) for e in raised.value.errors) == [
        ("params.rate", "the most it can be is 20."),
        ("params.squat", "the least it can be is 20."),
    ]


def test_given_parameters_must_be_an_object() -> None:
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(parse_programme(spec_example()), [40])  # type: ignore[arg-type]
    assert [str(e) for e in raised.value.errors] == [
        "params: give the parameter values as an object."
    ]


def test_a_parameter_used_by_an_add_is_checked_as_an_add() -> None:
    doc = spec_example()
    doc["params"]["inc"] = {"label": "Increase", "unit": "kg", "default": 2.5}
    doc["activities"][0]["weight"] = {"start": "$squat", "add": "$inc", "step": 2.5}
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(parse_programme(doc), {"inc": -501})
    assert [str(e) for e in raised.value.errors] == [
        "activities[0].weight.add: $inc is -501. An add is from -500 to 500."
    ]


def test_a_bare_parameter_rounds_to_the_items_precision() -> None:
    doc = spec_example()
    doc["params"]["sets"] = {"label": "Sets", "unit": "sets", "default": 4.5}
    doc["activities"][0]["sets"] = "$sets"
    resolved = resolve(parse_programme(doc))
    assert planned(resolved)[0]["squat"]["sets"] == 5  # 4.5, halves up


# ---- Expansion ----


@pytest.mark.parametrize("path", EXPANSIONS, ids=lambda p: p.stem)
def test_golden_expansions(path: Path) -> None:
    """The values a run shows, by the engine that runs it. A golden's `activityWeeks` are of an
    activity that is weeks behind the programme, as a pause leaves it."""
    golden = load(path)
    doc = golden["document"] if "document" in golden else load(FIXTURES / golden["programme"])
    resolved = resolve(parse_programme(doc), golden["params"])
    for week in golden["weeks"]:
        n = week["programmeWeek"]
        behind = {key: n - at for key, at in week.get("activityWeeks", {}).items() if at != n}
        got = planned(resolved, behind)[n - 1]
        assert resolved.programme.label_at(n) == week["label"], f"week {n}"
        for key, expected in week["activities"].items():
            assert got[key] == expected, f"{key}, programme week {n}, {behind.get(key, 0)} behind"


def test_a_week_has_every_activity_in_the_programmes_order() -> None:
    resolved = resolve(parse_programme(load(FIXTURES / "valid" / "beginner-5x5.json")))
    week = planned(resolved, {"deadlift": 2})[5]
    assert list(week) == ["squat", "bench", "row", "deadlift", "plank"]
    assert week["deadlift"]["weight"] == 75
    assert week["squat"]["weight"] == 50


# ---- The check stops at the format's limits ----


@pytest.mark.parametrize("count", [0, MAX_ACTIVITIES + 1, 5000])
def test_the_wrong_number_of_activities_is_the_one_problem(count: int) -> None:
    """The activities past the count aren't read, and an override that names one of them is no
    second problem."""
    doc = spec_example()
    doc["activities"] = [{}] * count
    assert errors_of(doc) == [("activities", "give 1 to 30 activities.")]


def test_too_many_parameters_are_the_one_problem() -> None:
    doc = spec_example()
    doc["params"] |= {f"p{i}": {} for i in range(MAX_PARAMS)}
    assert errors_of(doc) == [("params", "a programme has at most 20 parameters.")]


def test_a_programme_has_at_most_one_override_for_each_week_it_can_have() -> None:
    doc = spec_example()
    doc["overrides"] = [{}] * (MAX_WEEKS + 1)
    assert errors_of(doc) == [("overrides", "a programme has at most 156 overrides.")]


def test_an_override_names_at_most_the_weeks_a_programme_can_have() -> None:
    doc = spec_example()
    doc["overrides"] = [{"weeks": [4] * (MAX_WEEKS + 1), "activities": {"*": {"sets": 2}}}]
    assert errors_of(doc) == [("overrides[0].weeks", "give at most 156 weeks.")]


def test_an_override_changes_at_most_the_activities_a_programme_can_have() -> None:
    doc = spec_example()
    many = {f"a{i}": {"sets": 2} for i in range(MAX_ACTIVITIES + 2)}
    doc["overrides"] = [{"weeks": [4], "activities": many}]
    assert errors_of(doc) == [("overrides[0].activities", 'give at most 30 activities and "*".')]


def test_every_week_can_have_an_override_that_names_every_activity() -> None:
    """The counts refuse nothing the format allows."""
    activities = [{"key": f"a{i}", "name": f"A {i}", "sets": 3} for i in range(MAX_ACTIVITIES)]
    each = {"*": {"sets": 2}} | {a["key"]: {"sets": 1} for a in activities}
    doc = {
        "format": FORMAT,
        "name": "Full",
        "kind": "strength",
        "weeks": MAX_WEEKS,
        "activities": activities,
        "overrides": [{"weeks": [w], "activities": each} for w in range(1, MAX_WEEKS + 1)],
    }
    assert check_programme(doc) == []


def test_the_check_gives_the_first_problems_and_says_there_are_more() -> None:
    doc = {**spec_example(), **{f"extra-{i}": i for i in range(MAX_PROBLEMS + 50)}}
    errors = check_programme(doc)
    assert len(errors) == MAX_PROBLEMS + 1
    assert errors[0].path == "extra-0"
    assert errors[-1] == ProgrammeError(
        "", f"there are more problems than these {MAX_PROBLEMS}. Fix these first."
    )
    with pytest.raises(ProgrammeInvalid) as raised:
        parse_programme(doc)
    assert list(raised.value.errors) == errors


def test_parameter_values_stop_at_the_same_number_of_problems() -> None:
    given = {f"extra-{i}": 1 for i in range(MAX_PROBLEMS + 50)}
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(parse_programme(spec_example()), given)
    assert len(raised.value.errors) == MAX_PROBLEMS + 1


def test_a_full_programme_over_a_limit_in_every_field_gives_each_problem() -> None:
    """The builder marks every week over a limit (S2), so the most fields a programme can have
    must fit under the number of problems."""
    rising = {"start": 1, "add": 20, "step": 1}
    fields = {"sets": rising, "reps": {"start": 1000, "add": 1}, "weight": {"start": 500, "add": 1}}
    activities = [
        {"key": f"a{i}", "name": f"A {i}", "target": {"start": 7, "add": 1}, **fields}
        for i in range(MAX_ACTIVITIES)
    ]
    doc = {
        "format": FORMAT,
        "name": "Over",
        "kind": "strength",
        "weeks": 8,
        "activities": activities,
    }
    errors = check_programme(doc)
    assert len(errors) == 4 * MAX_ACTIVITIES
    assert all(e.limit is not None for e in errors)


def test_a_long_key_is_cut_short_in_its_problem() -> None:
    key = "k" * 10_000
    doc = spec_example()
    doc[key] = 1
    doc["overrides"] = [{"weeks": [4], "activities": {key: {"sets": 2}}}]
    top, override = check_programme(doc)
    assert top.path.startswith("k" * MAX_KEY) and top.path.endswith("…")
    assert override.path.startswith("overrides[0].activities.kkk")
    assert override.message.startswith("there is no activity called kkk")
    assert all(len(text) <= 501 for e in (top, override) for text in (e.path, e.message))


# ---- Week limits, for the builder's draft (docs/specs/2026-11-20-programme-builder.md S2) ----


def heavy_deadlift() -> dict[str, Any]:
    doc: dict[str, Any] = load(FIXTURES / "valid" / "beginner-5x5.json")
    doc["activities"][3]["weight"]["add"] = 90
    return doc


def test_a_week_limit_problem_names_its_activity_field_and_weeks() -> None:
    """The message names the first week over; `limit` holds every week over, as numbers."""
    [error] = check_programme(heavy_deadlift())
    assert (error.path, error.message) == (
        "activities[3].weight",
        "week 6 comes to 510 kg. The most is 500.",
    )
    assert error.limit == Limit(activity="deadlift", field="weight", week=6, weeks=(6, 7, 8))
    # The limit is extra: the error compares and prints as before.
    assert error == ProgrammeError("activities[3].weight", error.message)
    assert repr(error) == repr(ProgrammeError("activities[3].weight", error.message))


def test_a_week_back_under_the_limit_is_not_among_its_weeks() -> None:
    doc = heavy_deadlift()
    doc["overrides"].append({"weeks": [7], "activities": {"deadlift": {"weight": {"scale": 0.5}}}})
    [error] = check_programme(doc)
    assert error.limit is not None
    assert (error.limit.week, error.limit.weeks) == (6, (6, 8))


def test_a_limit_from_a_parameters_value_names_its_activity() -> None:
    with pytest.raises(ProgrammeInvalid) as raised:
        resolve(parse_programme(spec_example()), {"squat": 600})
    [error] = raised.value.errors
    assert error.limit is not None
    assert (error.limit.activity, error.limit.field, error.limit.week) == ("squat", "weight", 1)


def test_other_problems_carry_no_limit() -> None:
    doc = heavy_deadlift()
    doc["name"] = ""
    doc["activities"][0]["sets"] = 0
    errors = check_programme(doc)
    assert [(e.path, e.limit is None) for e in errors] == [
        ("name", True),
        ("activities[0].sets", True),
        ("activities[3].weight", False),
    ]


def test_rep_cap_is_the_formats_own() -> None:
    """validate.py has no cap on reps, so the format sets one."""
    assert MAX_REPS == 1000
