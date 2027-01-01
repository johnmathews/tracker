"""What an account's data looks like: the types of its items, marks, day values, details, trackers,
Ask conversations and files, how much each may hold, and which ids and dates count (the types and
bounds of src/lib/storage.ts)."""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any, Literal, NotRequired, TypedDict, TypeIs

from .settings import Portable
from .types import CARDIO, FOOD, HABIT, STRENGTH, TypeId

MIN_TARGET, MAX_TARGET = 0, 7
NEW_EXERCISE_TARGET = STRENGTH.new_target
NEW_CARDIO_TARGET = CARDIO.new_target
NEW_FOOD_TARGET = FOOD.new_target
NEW_HABIT_TARGET = HABIT.new_target
MAX_WEIGHT = 500
MAX_SETS = 20
MAX_DURATION = 3600
#: A cardio item's duration in seconds (K90): a day at most.
MAX_CARDIO_DURATION = 86_400
#: A cardio item's distance in km (K90).
MAX_DISTANCE = 1000
#: A plan item's note's length, in characters, from export version 4 (K43).
MAX_NOTES = 500
#: An item's name, in characters, for `strict_kind_item` (MCP writes) and an activity's in a
#: programme. REST and the web app set no cap.
MAX_NAME = 80
#: An item's id, in characters: the bounds of the ticks and details paths, and of MCP writes.
MAX_ITEM_ID = 128
#: A group's name (K277), in characters once trimmed: as the app's `MAX_GROUP_NAME`.
MAX_GROUP = 40
#: What a count counts (K424), in characters once trimmed: "cups".
MAX_UNIT = 20
#: An item's details: its notes in code points, each field's text in code points, how many fields,
#: and the whole document as stored (compact JSON, UTF-8) in bytes.
MAX_DETAILS_NOTES = 20_000
MAX_FIELD = 500
MAX_FIELDS = 32
MAX_DETAILS_BYTES = 32 * 1024
#: Ask's history, in characters (code points): a conversation's title, a question, an answer.
MAX_TITLE = 80
MAX_QUESTION = 2000
MAX_ANSWER = 64_000
#: What one file may bring: conversations, and turns in each. The rest are dropped.
MAX_CONVERSATIONS = 500
MAX_CONVERSATION_TURNS = 200
#: A time in Unix seconds is a whole number from 0 to JavaScript's largest safe integer.
MAX_TIME = 2**53 - 1
#: A tracker's name, in characters (code points).
MAX_TRACKER_NAME = 60
#: An account's trackers, ended ones included: a create or an import adds none past it.
MAX_TRACKERS = 100
#: A tracker's position: a sort key, from 0.
MAX_POSITION = 10_000
# `[0-9]` rather than `\d`, which in Python also matches non-ASCII digits; fullmatch rather than
# `$`, which in Python also matches before a trailing newline.
WEEK_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
#: A conversation's id: URL-safe, as `secrets.token_urlsafe` makes them, so it can sit in a path.
CONVERSATION_ID_RE = re.compile(r"[A-Za-z0-9_-]{1,64}")
#: A details field's key: lower case, a letter first, at most 32 characters.
FIELD_KEY_RE = re.compile(r"[a-z][a-z0-9_]{0,31}")
#: A tracker's id: URL-safe, as the app's `newId` makes them, so it can sit in a path.
TRACKER_ID_RE = re.compile(r"[A-Za-z0-9_-]{1,64}")
type Item = dict[str, Any]
type Plans = dict[str, list[Item]]
#: How a marked day went: done well, done in part, or too difficult. Every kind counts.
type MarkKind = Literal["great", "partial", "missed"]
MARK_KINDS: tuple[MarkKind, ...] = ("great", "partial", "missed")
#: A marked day: its kind, and the drawing a press chose for it (K17). The zigzag is the plain
#: kind, as every mark stored before drawings reads; the solid and the hatch add theirs.
type Mark = Literal[
    "great",
    "partial",
    "missed",
    "great-solid",
    "partial-solid",
    "missed-solid",
    "great-hatch",
    "partial-hatch",
    "missed-hatch",
]
#: Every mark, drawing first, as the web app's press steps through them.
MARKS: tuple[Mark, ...] = (
    "great",
    "partial",
    "missed",
    "great-solid",
    "partial-solid",
    "missed-solid",
    "great-hatch",
    "partial-hatch",
    "missed-hatch",
)
#: One item's week: a mark or None for each day, Monday first.
type Days = list[Mark | None]
type Log = dict[str, dict[str, Days]]
#: The most sets a day can count (K198): an item's most sets.
MAX_COUNT = MAX_SETS
#: Bits a day's count takes in `ticks.counts`: day d holds bits 5d to 5d + 4.
COUNT_BITS = 5
COUNT_MASK = (1 << COUNT_BITS) - 1
#: One item's sets counted in a week (K198), Monday first: 0 for a day without a count. A count
#: is only kept on a marked day, beside its mark.
type Counts = list[int]
#: Each week's counted items by item id; a row with no count is left out.
type CountLog = dict[str, dict[str, Counts]]
NO_COUNTS: Counts = [0] * 7
#: What a strength or mobility item counts besides reps and time (K238-K241, Steps and Run).
#: Absent, an item counts reps, or time when it has a duration. `steps` is reps in every way but
#: its word; `run` has no sets, reps, duration or per-side, and its day's count is recovery days.
type Measure = Literal["steps", "run"]
MEASURES: tuple[Measure, ...] = ("steps", "run")
#: A run's most days of recovery (K238-K241). A run's day stores recovery days + 1, so 0 still
#: means no count: 1 to MAX_RECOVERY_COUNT.
RECOVERY_MAX = 3
MAX_RECOVERY_COUNT = RECOVERY_MAX + 1
#: How a food or a habit is answered each day (K424), kept apart from an exercise's `Measure`:
#: `light` is good, in between or bad, and `count` a number against the item's `perDay`. Absent,
#: the item is yes or no.
type AnswerMeasure = Literal["light", "count"]
ANSWER_MEASURES: tuple[AnswerMeasure, ...] = ("light", "count")
#: Yes or no as a client writes it (K427). It is stored as no `measure`; a plan write whose item
#: has no `measure` key at all keeps the saved one (`keep_measures`).
YES_MEASURE = "yes"
#: A count's number a day: 1 to a day's largest count.
MIN_PER_DAY, MAX_PER_DAY = 1, MAX_COUNT
#: A tracker's rest days (K218): each Monday to a 7-bit mask of its rest days, Monday in bit 0,
#: as `rest_days` stores them. A week with no rest day is left out.
type RestLog = dict[str, int]
#: The widest rest mask: all seven days.
ALL_DAYS = 0b1111111
#: One item's values on one day, by field, where they differ from the item's own: a number, or a
#: bool for `perSide`. A field the item leaves out is 0 here (`false` for `perSide`).
type DayValues = dict[str, int | float | bool]
#: A week's day values (docs/api.md §3, Day values): for Monday ("0") to Saturday ("5"), each
#: item's values by item id where they differ from its own in the week's items, which hold the
#: values in force at the end of the week, Sunday's. `{"2": {"pu": {"reps": 12}}}`. An item or a
#: day with none is left out, so `{}` is a week with none.
type PlanDays = dict[str, dict[str, DayValues]]
#: A tracker's day values by week, as `GET /state` sends them under `days` and a file carries
#: them under `planDays`: only weeks with any.
type PlanDaysByWeek = dict[str, PlanDays]
#: The days a week's day values may name: Monday to Saturday. Sunday's are the item's own.
DAY_KEYS: tuple[str, ...] = ("0", "1", "2", "3", "4", "5")
#: The days of the week by code, Monday first: an activity's recommended days (K415), in its
#: details and in a programme's document. The app's WEEKDAYS.
type Weekday = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
WEEKDAYS: tuple[Weekday, ...] = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


class Details(TypedDict, total=False):
    """One item's details for one week (D1). A key is left out when blank, and `notesHidden`
    while the notes show, so `{}` is a week with none."""

    notes: str
    #: Text fields by key. The type's field list (types.py) names the ones the app shows; keys it
    #: does not list are kept, so changing the list never loses text.
    fields: dict[str, str]
    #: The notes are hidden from the app's week (K335): kept only as true. The notes themselves
    #: stay, for the item's page, the export and an agent.
    notesHidden: Literal[True]
    #: The days the item is best done on (K415), in week order, each once; left out for none.
    recommendedDays: list[Weekday]


#: Each item's details by item id, as one week shows them; an item with none (an empty document)
#: is left out. A version 6 file carries this shape, and so do the state's older keys (D8). The
#: app's `DetailsByItem` (src/lib/storage.ts).
type DetailsByItem = dict[str, Details]
#: One item's rows: each Monday with a row of its own to its document. A row holding `{}` is a week
#: cleared on purpose (D2), so it stays.
type WeekDetails = dict[str, Details]
#: Each item's rows by item id, then week, as `item_details` stores them, `GET /state` sends
#: them (`detailsByWeek`) and a version 7 file carries them. The app's `DetailsMap`.
type DetailsMap = dict[str, WeekDetails]


class Tracked(TypedDict):
    """One tracker's plans, log, counted sets and rest days, and its items' details as one week
    shows them."""

    plans: Plans
    log: Log
    counts: CountLog
    details: DetailsByItem
    #: The rest days (K218) by Monday; `{}` for none.
    rest: RestLog


class SectionData(TypedDict):
    """One tracker's data in a file, as `parse_export` reads it and the import merges it: its
    plans and log, and its items' rows by week. The app's `SectionData` (src/lib/transfer.ts)."""

    plans: Plans
    log: Log
    details: DetailsMap
    #: The sets counted on marked days (K198); left out when no day has a count.
    counts: NotRequired[CountLog]
    #: The rest days (K218) by Monday; left out when there are none.
    rest: NotRequired[RestLog]
    #: The plans' day values by week, read against each week's plan; left out when there are
    #: none.
    planDays: NotRequired[PlanDaysByWeek]


#: The colours a tracker can have (K434): no green or red, which are a day's marks. The app's
#: `TRACKER_COLOURS` (src/lib/trackers.ts) holds the same seven.
type TrackerColour = Literal["blue", "teal", "violet", "pink", "orange", "yellow", "brown"]
TRACKER_COLOURS: tuple[TrackerColour, ...] = (
    "blue",
    "teal",
    "violet",
    "pink",
    "orange",
    "yellow",
    "brown",
)


class TrackerInfo(TypedDict):
    """A tracker as an export file carries it (spec §1, §2)."""

    id: str
    name: str
    kind: TypeId
    #: The sort key of the week's order, from 0.
    position: int
    #: How many items a day make a met day; None for a kind with no daily target.
    dailyTarget: int | None
    #: The Monday of the week it was created in; None for the first three.
    startWeek: str | None
    #: The Monday of the first week it no longer shows in; None while it is live.
    endWeek: str | None
    #: The colour of the line under its name (K434); left out for none.
    colour: NotRequired[TrackerColour]


class Tracker(TrackerInfo):
    """A stored tracker: its revision counts its changes, as a plan's does."""

    rev: int


#: How an Ask turn ended: with an answer (`end_turn`, or `max_tokens` cut short), or without one.
type AskStop = Literal["end_turn", "max_tokens", "refused", "error", "cancelled"]
STOPS: tuple[AskStop, ...] = ("end_turn", "max_tokens", "refused", "error", "cancelled")
#: The stops that keep their answer; any other turn's answer is "".
ANSWERED: tuple[AskStop, ...] = ("end_turn", "max_tokens")


class Turn(TypedDict):
    """One question in a conversation and how it was answered; text only."""

    question: str
    answer: str
    stop: AskStop
    askedAt: int


class Conversation(TypedDict):
    id: str
    title: str
    createdAt: int
    updatedAt: int
    turns: list[Turn]


class ProgrammeFile(TypedDict):
    """A library programme as a file carries it (docs/specs/2026-11-17-programmes.md §11.2). The
    document is checked against the format on import, not here."""

    id: str
    doc: dict[str, Any]
    createdAt: int
    updatedAt: int


#: One entry in a run's log as a file carries it. `from` is a keyword, hence the call form.
RunChangeFile = TypedDict(
    "RunChangeFile",
    {
        "seq": int,
        "madeAt": int,
        "from": str,
        "change": dict[str, Any],
        "reason": str | None,
        "source": str,
        "undoneBy": int | None,
    },
)


class RunDayFile(TypedDict):
    """A sealed day: the plan in force that day, as `programme_replay.day_to_json` wrote it."""

    date: str
    #: None before the run's start.
    programmeWeek: int | None
    plan: dict[str, Any]
    sealedAt: int


class MarkEventFile(TypedDict):
    """One mark on a programme tracker, as it was entered (spec §8)."""

    date: str
    item: str
    #: None for a cleared day.
    mark: Mark | None
    enteredAt: int
    source: str
    late: bool
    #: The day's counted sets (K198), 1 to 20; left out when the day has no count.
    sets: NotRequired[int]


class RunFile(TypedDict):
    """A programme run as a file carries it: the run's own copy of the document, the parameters
    it started with, its start, and its evidence. Its status is worked out, so it isn't read."""

    tracker: str
    programmeId: str | None
    doc: dict[str, Any]
    params: dict[str, Any]
    start: str
    changes: list[RunChangeFile]
    days: list[RunDayFile]
    marks: list[MarkEventFile]


class ExportData(TypedDict):
    """A file as read: its trackers (none before version 6) and each tracker's data by id, its
    details by item and week. The first three ids are always there, so a file from before
    version 6 maps onto them."""

    trackers: list[TrackerInfo]
    sections: dict[str, SectionData]
    settings: Portable | None
    #: Present only when the file carries a list of them.
    conversations: NotRequired[list[Conversation]]


class ImportData(ExportData):
    """A file as read with its programmes: the library and the runs, each present only when the
    file carries a list. The web app reads a file as `ExportData` and has no programmes."""

    programmes: NotRequired[list[ProgrammeFile]]
    runs: NotRequired[list[RunFile]]
    #: The programmes' order as the file has it; `order_store.import_order` reads it.
    order: NotRequired[dict[str, Any]]


class Summary(TypedDict):
    weeks: int
    ticks: int
    details: int
    #: The rest days a merge adds (K218); present only when the file carries any.
    rest: NotRequired[int]


def is_item_id(v: object) -> TypeIs[str]:
    """An id the ticks and details paths can name: a string of 1 to MAX_ITEM_ID characters."""
    return isinstance(v, str) and 1 <= len(v) <= MAX_ITEM_ID


def _real_date(key: str) -> date | None:
    """A week key's date, or None when the key isn't a real date (`2026-02-30`)."""
    if not is_week(key):
        return None
    try:
        return date.fromisoformat(key)
    except ValueError:
        return None


def first_week(plans: Mapping[str, object], log: Mapping[str, object]) -> str | None:
    """The Monday of the earliest plan or log week that is a real date, or None with neither:
    where a tracker's details from before they had weeks go (D3), so every week shows them. A
    file's week keys are checked for shape alone, so a key that isn't a Monday counts as its
    week's. The app's `firstWeek` (src/lib/weekDetails.ts)."""
    days = [d for d in map(_real_date, (*plans, *log)) if d is not None]
    if not days:
        return None
    first = min(days)
    return (first - timedelta(days=first.weekday())).isoformat()


def is_week(key: str) -> bool:
    return WEEK_RE.fullmatch(key) is not None


def is_monday(key: object) -> bool:
    """A week key in full: `YYYY-MM-DD` in ASCII digits, a real date, and a Monday."""
    if not isinstance(key, str) or not is_week(key):
        return False
    try:
        return date.fromisoformat(key).weekday() == 0
    except ValueError:
        return False


class Invalid(ValueError):
    """A request rejected by a shared check. REST answers it `400 invalid`; MCP tools say why."""


@dataclass(frozen=True)
class Problem:
    """One problem with part of a request: where it is, as a JSON path (`days.2.pu.reps`), and a
    sentence saying what is wrong and what to send instead."""

    path: str
    message: str


def week_key(week: str) -> str:
    """`week` when it has the `yyyy-mm-dd` shape, else `Invalid`. Not checked as a date or a
    Monday: REST keeps this shape-only rule so older clients can't break. MCP tools also check
    `insights.is_monday`."""
    if not is_week(week):
        raise Invalid("week must look like 2026-10-19")
    return week


def monday_key(week: str) -> str:
    """`week` when it is a Monday written `YYYY-MM-DD`, else `Invalid`. Details by week check it
    in full, unlike `week_key`: their route is new, so no older client sends anything else."""
    if not is_monday(week):
        raise Invalid("week must be a Monday such as 2026-10-19")
    return week


#: The most items a week's plan may hold (K465). A plan already over it can be saved again with no
#: more items than it has, and a Work chart reads its first MAX_PLAN_ITEMS.
MAX_PLAN_ITEMS = 200
#: The most activities one run has in all, ended ones included: every day of a replay holds each.
MAX_RUN_ACTIVITIES = 200


def is_tracker_colour(v: object) -> TypeIs[TrackerColour]:
    return isinstance(v, str) and v in TRACKER_COLOURS


def is_conversation_id(v: object) -> TypeIs[str]:
    return isinstance(v, str) and CONVERSATION_ID_RE.fullmatch(v) is not None


def is_tracker_id(v: object) -> TypeIs[str]:
    """A tracker id: URL-safe, 1 to 64 characters, and not `__proto__`, which JavaScript would
    take for the object's prototype."""
    return isinstance(v, str) and TRACKER_ID_RE.fullmatch(v) is not None and v != "__proto__"


def as_dict(v: object) -> dict[str, Any]:
    return v if isinstance(v, dict) else {}


#: A change's reason and a run's source, in characters.
MAX_REASON = 500


def is_date(v: object) -> TypeIs[str]:
    """A calendar date written YYYY-MM-DD."""
    if not isinstance(v, str) or not is_week(v):
        return False
    try:
        date.fromisoformat(v)
    except ValueError:
        return False
    return True
