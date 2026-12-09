"""The shared fixtures through the Python port: what src/lib/__tests__/transfer.spec.ts runs, the
details source rule's cases in fixtures/insights/details-source/, and which items count sets
(fixtures/counted-sets.json, run by src/lib/__tests__/counts.spec.ts too), all shared with the
web app."""

import json
from pathlib import Path
from typing import Any

import pytest

from tracker_api.edits import counted_mark
from tracker_api.insights import details_source
from tracker_api.validate import (
    MARKS,
    RECOVERY_MAX,
    Days,
    ExportError,
    counted_sets,
    days_to_masks,
    first_week,
    keep_counted,
    keeps_count,
    masks_to_days,
    merge_conversations,
    merge_settings,
    merge_summary,
    merge_tracked,
    normalise_mark,
    parse_export,
    recovery_days,
)

from .fixtures import fixture_cases, read_fixture

PARSE = fixture_cases("parse")
MERGE = fixture_cases("merge")
SETTINGS = read_fixture("merge-settings.json")["cases"]
CONVERSATIONS = read_fixture("merge-conversations.json")["cases"]
DETAILS_SOURCE_DIR = (
    Path(__file__).resolve().parents[2] / "fixtures" / "insights" / "details-source"
)
DETAILS_SOURCE: list[tuple[str, Any]] = [
    (p.name, json.loads(p.read_text(encoding="utf-8")))
    for p in sorted(DETAILS_SOURCE_DIR.glob("*.json"))
]
COUNTED_SETS_FILE: dict[str, Any] = json.loads(
    (Path(__file__).resolve().parents[2] / "fixtures" / "counted-sets.json").read_text(
        encoding="utf-8"
    )
)
COUNTED_SETS: list[dict[str, Any]] = COUNTED_SETS_FILE["cases"]
#: A run's day (K238-K241): its press cycle, the counts a write keeps, and their recovery days.
RECOVERY: dict[str, Any] = COUNTED_SETS_FILE["recovery"]


def run_parse(text: str, week: str | None = None) -> dict[str, Any]:
    try:
        return {"ok": True, "data": parse_export(text, week=week)}
    except ExportError as e:
        return {"ok": False, "error": e.code}


def test_finds_the_fixture_files() -> None:
    assert len(PARSE) >= 14
    assert len(MERGE) >= 6
    assert len(SETTINGS) >= 14
    assert len(CONVERSATIONS) >= 5
    assert len([n for n, _ in PARSE if n.startswith("conversations")]) >= 4
    assert len([n for n, _ in PARSE if n.startswith("limits")]) >= 4
    assert len([n for n, _ in PARSE if n.startswith("v6-")]) >= 5
    assert len([n for n, _ in PARSE if n.startswith("v7-")]) >= 1
    assert "cleared-details-are-the-accounts.json" in [n for n, _ in MERGE]
    assert len([c for c in SETTINGS if "limits" in c["description"]]) >= 4
    assert len(DETAILS_SOURCE) >= 5
    assert len(COUNTED_SETS) >= 10
    assert len([n for n, _ in PARSE if n.startswith("rest")]) >= 4
    assert len([n for n, _ in MERGE if n.startswith("rest")]) >= 3
    assert "rest-settings.json" in [n for n, _ in PARSE]
    assert len([c for c in SETTINGS if "restLook" in json.dumps(c)]) >= 3
    assert {"week-view.json", "week-view-unknown.json"} <= {n for n, _ in PARSE}
    assert len([c for c in SETTINGS if "weekView" in json.dumps(c)]) >= 3


@pytest.mark.parametrize(("name", "case"), PARSE, ids=[n for n, _ in PARSE])
def test_parse(name: str, case: dict[str, Any]) -> None:
    """A case with a `week` reads it as the importing side's current week (D3)."""
    text = case["inputText"] if "inputText" in case else json.dumps(case["input"])
    assert run_parse(text, case.get("week")) == case["expected"]


@pytest.mark.parametrize(("name", "case"), DETAILS_SOURCE, ids=[n for n, _ in DETAILS_SOURCE])
def test_details_source(name: str, case: dict[str, Any]) -> None:
    """D2: a week reads its own row, else the latest earlier one, else the earliest; an own row
    holding `{}` is the week's and does not fall through."""
    rows = case["rows"]
    source = details_source(rows, case["week"])
    assert source == case["expected"]["source"]
    assert (None if source is None else rows[source]) == case["expected"]["details"]


@pytest.mark.parametrize("case", COUNTED_SETS, ids=[c["name"] for c in COUNTED_SETS])
def test_counted_sets(case: dict[str, Any]) -> None:
    """K198, K207: a strength or mobility item with 1 or more sets counts them, as `countedSets`."""
    assert counted_sets(case["kind"], case["item"]) == case["sets"]


@pytest.mark.parametrize("case", RECOVERY["keep"], ids=lambda c: f"count {c['count']}")
def test_a_runs_count_is_kept_up_to_4_and_reads_as_recovery_days(case: dict[str, Any]) -> None:
    """K238-K241: a write keeps a run's count from 1 to 4, dropping a higher one (K200), and the
    readers give each count less 1, so the stored +1 never shows."""
    item = RECOVERY["item"]
    assert RECOVERY["max"] == RECOVERY_MAX
    kept = case["count"] if keeps_count("strength", item, case["count"]) else 0
    assert kept == case["kept"]
    assert recovery_days([case["count"]]) == [case["recoveryDays"]]
    week = "2026-10-19"
    counts = {week: {item["id"]: [case["count"], 0, 0, 0, 0, 0, 0]}}
    expected = {week: {item["id"]: [kept, 0, 0, 0, 0, 0, 0]}} if kept else {}
    assert keep_counted(counts, "mobility", {week: [item]}) == expected


def test_a_runs_press_cycle_lands_on_counts_it_keeps_each_great_solid() -> None:
    """K238-K241: the app steps the cycle; every count it lands on is one a write keeps, and
    `mark_day` gives it the same mark (`edits.counted_mark`)."""
    item = RECOVERY["item"]
    tracker: Any = {"id": "exercise", "name": "Exercise", "kind": "strength"}
    assert [c["count"] for c in RECOVERY["press"]] == list(range(RECOVERY_MAX + 2))
    for step in RECOVERY["press"] + RECOVERY["back"]:
        assert keeps_count("strength", item, step["next"])
        if step["next"]:
            assert counted_mark(tracker, item, step["next"], None) == step["mark"]
        else:
            assert step["mark"] is None


@pytest.mark.parametrize(("name", "case"), MERGE, ids=[n for n, _ in MERGE])
def test_merge(name: str, case: dict[str, Any]) -> None:
    assert merge_tracked(case["existing"], case["incoming"]) == case["expected"]
    assert merge_summary(case["existing"], case["incoming"]) == case["summary"]


@pytest.mark.parametrize("case", SETTINGS, ids=[c["description"] for c in SETTINGS])
def test_merge_settings(case: dict[str, Any]) -> None:
    assert merge_settings(case["existing"], case["incoming"]) == case["expected"]


@pytest.mark.parametrize("case", CONVERSATIONS, ids=[c["description"] for c in CONVERSATIONS])
def test_merge_conversations(case: dict[str, Any]) -> None:
    merged = merge_conversations(case["existing"], case["incoming"])
    assert merged == case["expected"]
    assert len(merged) - len(case["existing"]) == case["added"]


def test_merge_conversations_does_not_alias_its_inputs() -> None:
    incoming: Any = [
        {
            "id": "a",
            "title": "A",
            "createdAt": 1,
            "updatedAt": 1,
            "turns": [{"question": "Q", "answer": "A", "stop": "end_turn", "askedAt": 1}],
        }
    ]
    merged = merge_conversations([], incoming)
    merged[0]["turns"][0]["answer"] = "Changed"
    assert incoming[0]["turns"][0]["answer"] == "A"


def test_sample_export_parses_to_itself() -> None:
    """The version 5 sample maps onto the first three trackers' ids, with no trackers of its
    own. Each item's document goes at its tracker's first week (D3)."""
    sample = read_fixture("sample/export.json")
    data = parse_export(json.dumps(sample))
    sections = {}
    for k in ("exercise", "cardio", "diet"):
        week = first_week(sample[k]["plans"], sample[k]["log"])
        details = {item_id: {week: doc} for item_id, doc in sample[k]["details"].items()}
        sections[k] = {**sample[k], "details": details}
    assert data == {"trackers": [], "sections": sections, "settings": sample["settings"]}


def test_version_7_sample_parses_to_itself() -> None:
    """The version 7 sample is already normal: its trackers, and per tracker id its section with
    its rows by week beside it, a cleared week's `{}` included."""
    sample = read_fixture("sample/export-v7.json")
    data = parse_export(json.dumps(sample))
    assert data == {
        "trackers": sample["trackers"],
        "sections": {
            t["id"]: {**sample["sections"][t["id"]], "details": sample["details"][t["id"]]}
            for t in sample["trackers"]
        },
        "settings": sample["settings"],
        "conversations": sample["conversations"],
    }
    assert data["sections"]["xmgx1k2a9"]["details"]["ohp"]["2026-10-19"] == {}


def test_version_6_sample_puts_each_document_at_its_trackers_first_week() -> None:
    """The version 6 sample holds one document per item. Each goes at the Monday of its tracker's
    first plan or log week (D3), so every week shows it."""
    sample = read_fixture("sample/export-v6.json")
    data = parse_export(json.dumps(sample))
    firsts = {"exercise": "2026-09-21", "cardio": "2026-10-12", "diet": "2026-09-21"}
    firsts |= {"xmgx1k2a9": "2026-10-12", "xmgx1k3b7": "2026-10-05"}
    for t in sample["trackers"]:
        section = sample["sections"][t["id"]]
        assert first_week(section["plans"], section["log"]) == firsts[t["id"]]
        assert data["sections"][t["id"]] == {
            **section,
            "details": {
                item_id: {firsts[t["id"]]: doc}
                for item_id, doc in sample["details"][t["id"]].items()
            },
        }


@pytest.mark.parametrize(
    ("plans", "log", "week"),
    [
        ({"2026-10-12": [], "2026-10-05": []}, {"2026-10-19": {}}, "2026-10-05"),
        ({"2026-10-12": []}, {"2026-09-28": {}}, "2026-09-28"),
        # A key that isn't a Monday counts as its week's Monday.
        ({"2026-10-14": []}, {}, "2026-10-12"),
        # A key that isn't a real date doesn't count.
        ({"2026-02-30": [], "2026-10-12": []}, {}, "2026-10-12"),
        ({"2026-02-30": []}, {}, None),
        ({}, {}, None),
        # A year before 100 reads as written; the app's `realDate` doesn't take it for 19xx.
        ({"0050-01-06": []}, {}, "0050-01-03"),
    ],
)
def test_first_week_is_the_earliest_real_date_as_its_monday(
    plans: dict[str, Any], log: dict[str, Any], week: str | None
) -> None:
    """D3's week, as `firstWeek` (src/lib/weekDetails.ts) reads it."""
    assert first_week(plans, log) == week


def test_json_numbers_keep_their_type() -> None:
    """Whole numbers come back as int, so the API's JSON reads 12 rather than 12.0."""
    data = parse_export(json.dumps(read_fixture("sample/export.json")))
    squats = data["sections"]["exercise"]["plans"]["2026-10-12"][2]
    assert squats["weight"] == 16
    assert type(squats["weight"]) is int


def test_merge_does_not_alias_its_inputs() -> None:
    week = "2026-10-19"
    incoming: Any = {
        "plans": {week: [{"id": "pu", "name": "Push-ups", "reps": 10, "target": 4}]},
        "log": {week: {"pu": ["great", None, None, None, None, None, None]}},
        "details": {"pu": {week: {"notes": "Slow.", "fields": {"equipment": "Mat"}}}},
    }
    existing: Any = {"plans": {}, "log": {}, "details": {"sq": {week: {"notes": "Mine."}}}}
    merged = merge_tracked(existing, incoming)
    merged["plans"][week][0]["reps"] = 99
    merged["log"][week]["pu"][1] = "partial"
    merged["details"]["pu"][week]["fields"]["equipment"] = "Bench"
    merged["details"]["sq"][week]["notes"] = "Changed."
    assert incoming["plans"][week][0]["reps"] == 10
    assert incoming["log"][week]["pu"][1] is None
    assert incoming["details"]["pu"][week]["fields"]["equipment"] == "Mat"
    assert existing["details"]["sq"][week]["notes"] == "Mine."


@pytest.mark.parametrize(
    ("value", "mark"),
    [
        (True, "great"),
        ("great", "great"),
        ("partial", "partial"),
        ("missed", "missed"),
        (None, None),
        (False, None),
        (1, None),
        (1.0, None),
        ("true", None),
        ("GREAT", None),
        ("", None),
        ({}, None),
        (["great"], None),
    ],
)
def test_normalise_mark(value: object, mark: str | None) -> None:
    """Only a literal `True` stands for a mark from before marks had kinds; `1 == True` is not."""
    assert normalise_mark(value) == mark


def test_masks_round_trip_every_mark() -> None:
    days: Days = ["great", "partial", "missed", None, "missed", "partial", "great"]
    assert days_to_masks(days) == (0b1110111, 0b0100010, 0b0010100, 0, 0)
    assert masks_to_days(*days_to_masks(days)) == days
    assert days_to_masks([None] * 7) == (0, 0, 0, 0, 0)
    # A row from before marks had kinds has only `days`: every marked day is a great zigzag.
    assert masks_to_days(0b0000101, 0, 0, 0, 0) == ["great", None, "great", None, None, None, None]


def test_masks_round_trip_every_drawing() -> None:
    days: Days = [
        "great-solid",
        "partial-hatch",
        "missed-solid",
        None,
        "great-hatch",
        "partial-solid",
        "missed-hatch",
    ]
    assert days_to_masks(days) == (0b1110111, 0b0100010, 0b1000100, 0b0100101, 0b1010010)
    assert masks_to_days(*days_to_masks(days)) == days
    for mark in MARKS:
        assert masks_to_days(*days_to_masks([mark] + [None] * 6))[0] == mark


def test_deliberate_divergences_from_javascript() -> None:
    """Inputs JavaScript accepts that the API refuses as `json`; neither can come from the app."""
    deep = (
        '{"format": "fitness-planner-export", "version": 1, "x": '
        + "[" * 100_000
        + "]" * 100_000
        + "}"
    )
    surrogate = (
        '{"format": "fitness-planner-export", "version": 1,'
        ' "exercise": {"log": {"2026-10-19": {"\\ud800": [true]}}}}'
    )
    for text in (deep, surrogate):
        with pytest.raises(ExportError, match="json"):
            parse_export(text)
