"""Reading an export file of any version (src/lib/transfer.ts): its trackers, their data, Ask's
conversations, programmes and runs."""

import copy
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any, Literal, cast

from .day_values import normalise_plan_days_by_week
from .item_details import normalise_details_by_week, normalise_details_map, normalise_notes
from .mark_values import is_mark, normalise_count, normalise_counts, normalise_log, normalise_rest
from .plan_items import NORMALISERS, normalise_plans
from .settings import MAX_DAILY_PICK, MIN_DAILY_PICK, normalise_portable
from .shapes import (
    ANSWERED,
    MAX_ANSWER,
    MAX_CONVERSATION_TURNS,
    MAX_CONVERSATIONS,
    MAX_POSITION,
    MAX_QUESTION,
    MAX_REASON,
    MAX_RUN_ACTIVITIES,
    MAX_TIME,
    MAX_TITLE,
    MAX_TRACKER_NAME,
    MAX_TRACKERS,
    STOPS,
    AskStop,
    Conversation,
    DetailsByItem,
    DetailsMap,
    ImportData,
    MarkEventFile,
    ProgrammeFile,
    RunChangeFile,
    RunDayFile,
    RunFile,
    SectionData,
    TrackerInfo,
    Turn,
    as_dict,
    first_week,
    is_conversation_id,
    is_date,
    is_item_id,
    is_tracker_colour,
    is_tracker_id,
    is_week,
)
from .types import SECTION_TYPES, SECTIONS, TYPES, Section, TypeId
from .values import as_number, clamp, normalise_text, parse_json, to_int

EXPORT_FORMAT = "tracker-export"
#: Files exported under the app's earlier names (Fitness Planner, and Exercise Planner before it)
#: carry these formats; they import as if current.
OLD_EXPORT_FORMATS = ("fitness-planner-export", "exercise-planner-export")
#: Version 7 files keep each item's details by week: `details[tracker][item][monday]`, every row,
#: a cleared week's `{}` included. Version 6 files carry the account's trackers (K123), and each
#: tracker's plans and log under `sections` and its items' details under `details`, both keyed by
#: tracker id, one document per item. A file of version 6 or older puts each document at its
#: tracker's first week (`first_week`, D3), so every week shows it. Version 5 files
#: carry the first three trackers under fixed keys (`exercise`, `cardio`, `diet`), each with its
#: items' details (notes and fields) beside its plans and log. Version 4 files may carry a note on
#: an exercise or a food in a week's plan (K43); it lifts into the item's details on import, the
#: latest week's winning. Version 3 files carry a mark per day with its drawing (`great`,
#: `partial-solid`, `missed-hatch` … or null). Version 2 files carry the kinds alone, which read
#: as the zigzag; version 1 files a `true` per done day, which reads as `great`. All seven import.
#: Settings may carry My goals (`goals`) and the limits note (`limits`, K107) with no new version,
#: as `foodPick` came: a reader from before them drops the key, and a file without them reads as
#: none. Ask's conversations (`conversations`) came the same way, and so did Daily goal
#: (`dailyGoal`, K85): a file without it reads as on, Cardio (`cardio`, K90): a file without it
#: has none, the week title (`weekTitle`, K131): a file without it reads as dates, the press
#: animation (`pressAnimation`, K206): a file without it has none picked, and the week view
#: (`weekView`): a file without it reads as Mon-Sun. The
#: programme library (`programmes`) and the programme runs (`runs`: each with its log, sealed days
#: and mark events) came the same way: a reader from before them drops the keys, and the runs'
#: trackers then read as ordinary ones, with their plans and marks.
EXPORT_VERSION = 7
#: The last version whose notes live in plan items.
LAST_ITEM_NOTES_VERSION = 4
#: The last version whose sections are the first three trackers' fixed keys.
LAST_FIXED_VERSION = 5
#: The last version with one details document per item, before they had weeks.
LAST_ONE_DOC_VERSION = 6
READ_VERSIONS = (
    1,
    2,
    3,
    LAST_ITEM_NOTES_VERSION,
    LAST_FIXED_VERSION,
    LAST_ONE_DOC_VERSION,
    EXPORT_VERSION,
)


class ExportError(ValueError):
    """An export file rejected whole: `code` is `json`, `format` or `version`."""

    def __init__(self, code: Literal["json", "format", "version"]) -> None:
        super().__init__(code)
        self.code = code


def _at_week(docs: DetailsByItem, week: str) -> DetailsMap:
    """Each item's one document as its only row, at `week`. The app's `detailsAtWeek`."""
    return {item_id: {week: doc} for item_id, doc in docs.items()}


def lift_notes(section: Section, v: object) -> DetailsByItem:
    """A version 4 file's plan notes as details (D3): per item, the note from the latest week
    whose copy of the item has one, the first such copy in that week. Only items the plan keeps
    count. Migration 7 (db.py) reads stored plans by the same rule."""
    out: DetailsByItem = {}
    if not isinstance(v, dict):
        return out
    normalise = NORMALISERS[section]
    weeks = sorted((w for w, items in v.items() if is_week(w) and isinstance(items, list)))
    for week in reversed(weeks):
        for raw in v[week]:
            if normalise(raw) is None:
                continue
            item_id, notes = raw["id"], normalise_notes(raw.get("notes"))
            if notes is not None and is_item_id(item_id) and item_id != "__proto__":
                out.setdefault(item_id, {"notes": notes})
    return out


def normalise_title(v: object) -> str:
    """A conversation's title, trimmed and cut as a note is but to MAX_TITLE characters; "" for
    anything that isn't a string or for nothing left."""
    return normalise_text(v, MAX_TITLE) or ""


def normalise_answer(v: str, stop: AskStop) -> str:
    """An answer as it is kept: trimmed and cut to MAX_ANSWER characters for a turn that ended
    with one, and "" for any other, so a refusal's partial text is never kept."""
    return (normalise_text(v, MAX_ANSWER) or "") if stop in ANSWERED else ""


def _time(v: object) -> int | None:
    n = as_number(v)
    if n is None or not n.is_integer() or not 0 <= n <= MAX_TIME:
        return None
    return int(n)


def normalise_turn(v: object) -> Turn | None:
    """A usable turn, or None: the question is trimmed and cut to MAX_QUESTION characters and
    must not be blank; the answer must be a string; the stop one of STOPS; `askedAt` a time.
    Any other key is dropped, so no tool call or thinking block is ever kept."""
    if not isinstance(v, dict):
        return None
    question = normalise_text(v.get("question"), MAX_QUESTION) or ""
    answer, stop, asked_at = v.get("answer"), v.get("stop"), _time(v.get("askedAt"))
    if not question or not isinstance(answer, str) or stop not in STOPS or asked_at is None:
        return None
    kind = cast(AskStop, stop)
    return {
        "question": question,
        "answer": normalise_answer(answer, kind),
        "stop": kind,
        "askedAt": asked_at,
    }


def normalise_conversation(v: object) -> Conversation | None:
    """A usable conversation, or None: a URL-safe id, a title that isn't blank, two times and a
    list of turns. Turns that fail drop out, and only the first MAX_CONVERSATION_TURNS stay."""
    if not isinstance(v, dict) or not is_conversation_id(v.get("id")):
        return None
    title = normalise_title(v.get("title"))
    created, updated = _time(v.get("createdAt")), _time(v.get("updatedAt"))
    turns = v.get("turns")
    if not title or created is None or updated is None or not isinstance(turns, list):
        return None
    kept = [t for t in map(normalise_turn, turns) if t is not None]
    return {
        "id": v["id"],
        "title": title,
        "createdAt": created,
        "updatedAt": updated,
        "turns": kept[:MAX_CONVERSATION_TURNS],
    }


def normalise_conversations(v: list[Any]) -> list[Conversation]:
    """A file's conversations: the valid ones, the first of each id, at most MAX_CONVERSATIONS."""
    out: list[Conversation] = []
    seen: set[str] = set()
    for conversation in map(normalise_conversation, v):
        if conversation is None or conversation["id"] in seen:
            continue
        seen.add(conversation["id"])
        out.append(conversation)
        if len(out) == MAX_CONVERSATIONS:
            break
    return out


def section(name: Section, v: object, *, item_notes: bool, week: str) -> SectionData:
    """One of the first three trackers' sections in a file of version 5 or older. With
    `item_notes` (version 4 or older) the details come from the plans' notes, and any `details`
    key is not read. Each item's document goes at the section's first week, or at `week`, the
    importing side's current week, with neither (D3)."""
    if not isinstance(v, dict):
        return {"plans": {}, "log": {}, "details": {}}
    raw = v.get("plans")
    plans = normalise_plans(SECTION_TYPES[name].id, raw)
    log = normalise_log(v.get("log"))
    docs = lift_notes(name, raw) if item_notes else normalise_details_map(v.get("details"))
    return {"plans": plans, "log": log, "details": _at_week(docs, first_week(plans, log) or week)}


def tracked(kind: TypeId, v: object, details: object, *, undated: str | None) -> SectionData:
    """One tracker's data in a file of version 6 or 7: its section and its details, read apart.
    A version 7 file's details are rows by week (`undated` None). A version 6 file's are one
    document per item, which goes at the tracker's first week, or at `undated`, the importing
    side's current week, with neither (D3). The section's counted sets (K198) come along when
    any day has one (`normalise_counts`), its rest days (K218) when it has any
    (`normalise_rest`), and its plans' day values when it has any, each week read against the
    file's plan for it (`normalise_plan_days_by_week`): none takes a new version."""
    raw: dict[str, Any] = v if isinstance(v, dict) else {}
    plans = normalise_plans(kind, raw.get("plans"))
    log = normalise_log(raw.get("log"))
    out: SectionData
    if undated is None:
        out = {"plans": plans, "log": log, "details": normalise_details_by_week(details)}
    else:
        docs = normalise_details_map(details)
        out = {
            "plans": plans,
            "log": log,
            "details": _at_week(docs, first_week(plans, log) or undated),
        }
    counts = normalise_counts(raw.get("counts"), log)
    if counts:
        out["counts"] = counts
    rest = normalise_rest(raw.get("rest"))
    if rest:
        out["rest"] = rest
    plan_days = normalise_plan_days_by_week(kind, plans, raw.get("planDays"))
    if plan_days:
        out["planDays"] = plan_days
    return out


def _week_or_none(v: object) -> str | None:
    return v if isinstance(v, str) and is_week(v) else None


def normalise_tracker(v: object, position: int) -> TrackerInfo | None:
    """A file's tracker, or None: it needs a tracker id, a kind the registry has (the first three
    ids their own kind) and a name that isn't blank, cut to MAX_TRACKER_NAME characters. A bad
    position reads as `position`, a bad daily target as the kind's default, and a bad week as
    none. A colour (K434) this version doesn't know is dropped."""
    if not isinstance(v, dict) or not is_tracker_id(v.get("id")):
        return None
    tracker_id, kind = v["id"], v.get("kind")
    first = SECTION_TYPES.get(cast(Section, tracker_id))
    name = normalise_text(v.get("name"), MAX_TRACKER_NAME)
    if kind not in TYPES or (first is not None and first.id != kind) or name is None:
        return None
    default = TYPES[kind].daily_target
    daily = None
    if default is not None:
        daily = clamp(to_int(v.get("dailyTarget"), default), MIN_DAILY_PICK, MAX_DAILY_PICK)
    tracker: TrackerInfo = {
        "id": tracker_id,
        "name": name,
        "kind": kind,
        "position": clamp(to_int(v.get("position"), position), 0, MAX_POSITION),
        "dailyTarget": daily,
        "startWeek": _week_or_none(v.get("startWeek")),
        "endWeek": _week_or_none(v.get("endWeek")),
    }
    colour = v.get("colour")
    if is_tracker_colour(colour):
        tracker["colour"] = colour
    return tracker


def normalise_trackers(v: object) -> list[TrackerInfo]:
    """A file's trackers: the valid ones, the first of each id, at most MAX_TRACKERS."""
    out: list[TrackerInfo] = []
    if not isinstance(v, list):
        return out
    seen: set[str] = set()
    for i, raw in enumerate(v):
        tracker = normalise_tracker(raw, i)
        if tracker is None or tracker["id"] in seen:
            continue
        seen.add(tracker["id"])
        out.append(tracker)
        if len(out) == MAX_TRACKERS:
            break
    return out


# --- programmes and runs in a file (docs/specs/2026-11-17-programmes.md §11.2) ------------------

MAX_SOURCE = 100


def normalise_reason(v: object) -> str | None:
    """A change's reason: text trimmed and cut to MAX_REASON characters; None for none."""
    return normalise_text(v, MAX_REASON)


def _whole_at_least(v: object, lo: int) -> int | None:
    return v if type(v) is int and v >= lo else None


def normalise_programme_file(v: object) -> ProgrammeFile | None:
    """A file's library programme, or None: a URL-safe id, a document object and two times."""
    if not isinstance(v, dict) or not is_tracker_id(v.get("id")):
        return None
    doc, created, updated = v.get("doc"), _time(v.get("createdAt")), _time(v.get("updatedAt"))
    if not isinstance(doc, dict) or created is None or updated is None:
        return None
    return {"id": v["id"], "doc": doc, "createdAt": created, "updatedAt": updated}


def normalise_programme_files(v: list[Any]) -> list[ProgrammeFile]:
    """A file's library: the valid programmes, the first of each id, at most MAX_TRACKERS (the
    library's cap)."""
    out: list[ProgrammeFile] = []
    seen: set[str] = set()
    for programme in map(normalise_programme_file, v):
        if programme is None or programme["id"] in seen:
            continue
        seen.add(programme["id"])
        out.append(programme)
        if len(out) == MAX_TRACKERS:
            break
    return out


def _run_change(v: object) -> RunChangeFile | None:
    if not isinstance(v, dict):
        return None
    seq, made, body = _whole_at_least(v.get("seq"), 0), _time(v.get("madeAt")), v.get("change")
    source, undone = v.get("source"), v.get("undoneBy")
    if seq is None or made is None or not is_date(v.get("from")) or not isinstance(body, dict):
        return None
    if not isinstance(source, str) or not 1 <= len(source) <= MAX_SOURCE:
        return None
    if undone is not None and _whole_at_least(undone, seq + 1) is None:
        return None
    reason = v.get("reason")
    if reason is not None and not isinstance(reason, str):
        return None
    return {
        "seq": seq,
        "madeAt": made,
        "from": v["from"],
        "change": body,
        "reason": normalise_reason(reason),
        "source": source,
        "undoneBy": undone,
    }


def _run_day(v: object) -> RunDayFile | None:
    if not isinstance(v, dict) or not is_date(v.get("date")):
        return None
    week, plan, sealed_at = v.get("programmeWeek"), v.get("plan"), _time(v.get("sealedAt"))
    if week is not None and _whole_at_least(week, 1) is None:
        return None
    if not isinstance(plan, dict) or sealed_at is None:
        return None
    return {"date": v["date"], "programmeWeek": week, "plan": plan, "sealedAt": sealed_at}


def _mark_event(v: object) -> MarkEventFile | None:
    if not isinstance(v, dict) or not is_date(v.get("date")) or not is_item_id(v.get("item")):
        return None
    mark, entered, source, late = (
        v.get("mark"),
        _time(v.get("enteredAt")),
        v.get("source"),
        v.get("late"),
    )
    if mark is not None and not is_mark(mark):
        return None
    if entered is None or not isinstance(late, bool):
        return None
    if not isinstance(source, str) or not 1 <= len(source) <= MAX_SOURCE:
        return None
    event: MarkEventFile = {
        "date": v["date"],
        "item": v["item"],
        "mark": mark,
        "enteredAt": entered,
        "source": source,
        "late": late,
    }
    # The day's counted sets (K198) are optional: a value that is no count, or a count beside no
    # mark, reads as none rather than costing the run its evidence.
    sets = normalise_count(v.get("sets"))
    if sets and mark is not None:
        event["sets"] = sets
    return event


def _all[T](raw: object, read: Callable[[object], T | None]) -> list[T] | None:
    """Every entry of a list read by `read`, or None when any fails: a run comes whole or not at
    all. A missing list reads as empty."""
    if raw is None:
        return []
    if not isinstance(raw, list):
        return None
    out: list[T] = []
    for entry in raw:
        read_one = read(entry)
        if read_one is None:
            return None
        out.append(read_one)
    return out


def normalise_run_file(v: object) -> RunFile | None:
    """A file's run, or None. It comes whole or not at all: a bad tracker id, programme id,
    document, parameters or start, any bad change, sealed day or mark event, two changes with one
    `seq`, two sealed days with one date or over MAX_RUN_ACTIVITIES activities drop it. Missing
    lists read as empty, missing parameters as none, and a missing programme id as null."""
    if not isinstance(v, dict) or not is_tracker_id(v.get("tracker")):
        return None
    programme_id, doc, params = v.get("programmeId"), v.get("doc"), v.get("params", {})
    if programme_id is not None and not is_tracker_id(programme_id):
        return None
    if not isinstance(doc, dict) or not isinstance(params, dict) or not is_date(v.get("start")):
        return None
    changes = _all(v.get("changes"), _run_change)
    days = _all(v.get("days"), _run_day)
    marks = _all(v.get("marks"), _mark_event)
    if changes is None or days is None or marks is None:
        return None
    if len({c["seq"] for c in changes}) < len(changes) or len({d["date"] for d in days}) < len(
        days
    ):
        return None
    listed = doc.get("activities")
    added = sum(
        1 for c in changes if c["change"].get("type") == "add-activity" and c["undoneBy"] is None
    )
    if added + (len(listed) if isinstance(listed, list) else 0) > MAX_RUN_ACTIVITIES:
        return None
    return {
        "tracker": v["tracker"],
        "programmeId": programme_id,
        "doc": doc,
        "params": params,
        "start": v["start"],
        "changes": changes,
        "days": days,
        "marks": marks,
    }


def normalise_run_files(v: list[Any]) -> list[RunFile]:
    """A file's runs: the valid ones, the first for each tracker, at most MAX_TRACKERS."""
    out: list[RunFile] = []
    seen: set[str] = set()
    for run in map(normalise_run_file, v):
        if run is None or run["tracker"] in seen:
            continue
        seen.add(run["tracker"])
        out.append(run)
        if len(out) == MAX_TRACKERS:
            break
    return out


def parse_export(text: str, *, week: str | None = None) -> ImportData:
    """Read an export file, or raise ExportError. Valid files normalise like stored data.

    A file from before version 6 maps its fixed keys onto the first three trackers' ids. A file
    of version 6 or 7 is read for the first three ids and for each of its trackers, by that
    tracker's kind; data under any other id is dropped.

    Every version reads as rows by week. A file of version 6 or older holds one document per
    item, which goes at its tracker's first week (`first_week`, D3), so every week shows it.
    `week`, a Monday, is the importing side's current week: it takes the documents of a tracker
    with no plans or log. Without one it is today's Monday by the machine's clock."""
    undated = week or (date.today() - timedelta(days=date.today().weekday())).isoformat()
    parsed = parse_json(text)
    if parsed is None:
        raise ExportError("json")
    if not isinstance(parsed, dict):
        raise ExportError("format")
    if parsed.get("format") not in (EXPORT_FORMAT, *OLD_EXPORT_FORMATS):
        raise ExportError("format")
    version = as_number(parsed.get("version"))
    if version is None or version not in READ_VERSIONS:
        raise ExportError("version")
    settings = parsed.get("settings")
    data: dict[str, object] = {}
    if version <= LAST_FIXED_VERSION:
        item_notes = version <= LAST_ITEM_NOTES_VERSION
        data["trackers"] = []
        data["sections"] = {
            name: section(name, parsed.get(name), item_notes=item_notes, week=undated)
            for name in SECTIONS
        }
    else:
        trackers = normalise_trackers(parsed.get("trackers"))
        kinds: dict[str, TypeId] = {name: t.id for name, t in SECTION_TYPES.items()}
        kinds.update({t["id"]: t["kind"] for t in trackers})
        sections, details = as_dict(parsed.get("sections")), as_dict(parsed.get("details"))
        one_doc = undated if version <= LAST_ONE_DOC_VERSION else None
        data["trackers"] = trackers
        data["sections"] = {
            tracker_id: tracked(
                kind, sections.get(tracker_id), details.get(tracker_id), undated=one_doc
            )
            for tracker_id, kind in kinds.items()
        }
    data["settings"] = normalise_portable(settings) if isinstance(settings, dict) else None
    # Conversations that aren't a list read as none, as in a file from before them.
    conversations = parsed.get("conversations")
    if isinstance(conversations, list):
        data["conversations"] = normalise_conversations(conversations)
    # The library and the runs likewise: a file from before them has none.
    programmes, runs = parsed.get("programmes"), parsed.get("runs")
    if isinstance(programmes, list):
        data["programmes"] = normalise_programme_files(programmes)
    if isinstance(runs, list):
        data["runs"] = normalise_run_files(runs)
    if isinstance(parsed.get("order"), dict):
        data["order"] = parsed["order"]
    return cast(ImportData, data)


def merge_conversations(
    existing: list[Conversation], incoming: list[Conversation]
) -> list[Conversation]:
    """The account's conversations as they are, then the file's whose id isn't among them, in the
    file's order and the first of each id: an import never changes a conversation it has.
    Returns new objects."""
    out = copy.deepcopy(existing)
    seen = {c["id"] for c in existing}
    for conversation in incoming:
        if conversation["id"] not in seen:
            seen.add(conversation["id"])
            out.append(copy.deepcopy(conversation))
    return out
