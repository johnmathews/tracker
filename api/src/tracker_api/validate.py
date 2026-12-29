"""The port of src/lib/storage.ts's normalisers and src/lib/transfer.ts's parse and merge rules.

Each function mirrors its TypeScript namesake. Where Python's defaults differ from JavaScript's,
the code follows JavaScript: halves round up (`Math.round`), `True` is not a number, `NaN` is not
JSON, and week keys need ASCII digits with nothing after them. `tests/test_parity.py` runs the
shared fixtures in `fixtures/transfer/` to keep the two in step.
"""

import copy
import json
import math
import re
import sys
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta
from fractions import Fraction
from typing import Any, Literal, NotRequired, TypedDict, TypeIs, cast

from .item_sections import ItemSections, normalise_item_sections

# Re-exported: the rest of the API reads the sections from here, beside the normalisers.
from .types import CARDIO, FOOD, HABIT, MOBILITY, SECTION_TYPES, STRENGTH, TYPES, TypeId
from .types import SECTIONS as SECTIONS
from .types import Section as Section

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

MIN_TARGET, MAX_TARGET = 0, 7
MIN_DAILY_PICK, MAX_DAILY_PICK = 1, 8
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
#: My goals' length, in characters (code points).
MAX_GOALS = 1000
#: The limits note's length, in characters (code points), as My goals'.
MAX_LIMITS = 1000
#: An item's name, in characters, for `strict_item` (MCP writes). REST and the web app set no cap.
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
DEFAULT_ACCENT = "#30d158"
DEFAULT_DAILY_PICK = 3
#: Foods a day (K57), in the same bounds as the daily pick.
DEFAULT_FOOD_PICK = 2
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
ACCENT_RE = re.compile(r"#[0-9a-fA-F]{6}")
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
_COUNT_MASK = (1 << COUNT_BITS) - 1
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


#: How the app titles a week (K131): by its dates, or by its ISO week number.
type WeekTitle = Literal["dates", "number"]
WEEK_TITLES: tuple[WeekTitle, ...] = ("dates", "number")
DEFAULT_WEEK_TITLE: WeekTitle = "dates"

#: What a press plays on a day box (K204): one of nine animations, Random or None. Saved with the
#: account (K206), with no default: unpicked, each device plays Pop, or None under reduced motion.
type PressAnimation = Literal[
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
]
PRESS_ANIMATIONS: tuple[PressAnimation, ...] = (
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

#: How the week shows a rest day (K218): a band down the day, or the day's name alone. Saved with
#: the account; Band until it is set.
type RestLook = Literal["band", "name"]
REST_LOOKS: tuple[RestLook, ...] = ("band", "name")
DEFAULT_REST_LOOK: RestLook = "band"

#: The colour of a rest day (K218), one of four measured pairs. Saved with the account; Green
#: until it is set.
type RestColour = Literal["green", "blue", "violet", "sand"]
REST_COLOURS: tuple[RestColour, ...] = ("green", "blue", "violet", "sand")
DEFAULT_REST_COLOUR: RestColour = "green"

#: The days the week shows: Mon-Sun (`week`), or today and the 6 or 13 days before it (`last7`,
#: `last14`). Saved with the account; Mon-Sun until it is set. Only the app reads it.
type WeekView = Literal["week", "last7", "last14"]
WEEK_VIEWS: tuple[WeekView, ...] = ("week", "last7", "last14")
DEFAULT_WEEK_VIEW: WeekView = "week"
type SectionLook = Literal["tiles", "dividers", "bands"]
SECTION_LOOKS: tuple[SectionLook, ...] = ("tiles", "dividers", "bands")
#: Where the activity page shows an activity's group (the Labs tab, K407, K408): in brackets after
#: its name (`name`), or as a Group section of its own (`section`). Saved with the account; the
#: name line until it is set. Only the app reads it.
type GroupLayout = Literal["name", "section"]
GROUP_LAYOUTS: tuple[GroupLayout, ...] = ("name", "section")
#: The most of the page Today's tiles take, in percent (the Labs tab, K440). Saved with the
#: account; the app's default until it is set. Only the app reads it.
type TodayWidth = Literal[50, 75, 100]
TODAY_WIDTHS: tuple[TodayWidth, ...] = (50, 75, 100)
#: Today's border (the Labs tab, K352): None, or a line round today's column in one of five
#: colours, Orange first. Saved with the account; None until it is set. Only the app reads it.
type TodayBorder = Literal["none", "orange", "pale-red", "ink", "violet", "sand"]
TODAY_BORDERS: tuple[TodayBorder, ...] = ("none", "orange", "pale-red", "ink", "violet", "sand")
#: Recommended days' colour (the Labs tab, K416): None, or the border of a box still to do on one
#: of its item's recommended days. Saved with the account; Violet until it is set. Only the app
#: reads it.
type RecommendedColour = Literal[
    "none", "violet", "orange", "amber", "ink", "blue", "dark-green", "light-green"
]
RECOMMENDED_COLOURS: tuple[RecommendedColour, ...] = (
    "none",
    "violet",
    "orange",
    "amber",
    "ink",
    "blue",
    "dark-green",
    "light-green",
)
#: A text size (the Labs tab, K391): a whole percent of the size the text had, from 70 to 110.
MIN_TEXT_SIZE = 70
MAX_TEXT_SIZE = 110
#: The clicks of a mouse wheel that move on to the next tracker (K420), the app's range.
MIN_WHEEL_CLICKS = 1
MAX_WHEEL_CLICKS = 6


class Portable(TypedDict):
    """The settings that belong to the person rather than the device: everything but the theme."""

    accent: str
    dailyPick: int
    foodPick: int
    #: My goals, in the person's words; "" when there are none.
    goals: str
    #: The limits note (K107): what the person has to work around; "" when there is none.
    limits: str
    #: Daily goal (K85): whether exercises a day and foods a day apply. Off, they are kept but
    #: nothing reads them: no day is met, and the insights give no daily target. Left out where it
    #: isn't known (a file or a tab from before it), which reads as on; settings the API has saved
    #: always have it.
    dailyGoal: NotRequired[bool]
    #: The week title (K131): each week titled by its dates ("9 to 15 November") or by its ISO week
    #: number ("Week 46"). Saved with the account (K132). Left out where it isn't known (a file or
    #: a tab from before it), which reads as dates; settings the API has saved always have it.
    weekTitle: NotRequired[WeekTitle]
    #: The press animation (K204), saved with the account (K206). Left out while it is unpicked,
    #: even in settings the API has saved: unpicked lets each device choose by reduced motion.
    pressAnimation: NotRequired[PressAnimation]
    #: Rest days (K218): Band or Name only. Left out where it isn't known (a file or a tab from
    #: before it), which reads as Band; settings the API has saved always have it.
    restLook: NotRequired[RestLook]
    #: Rest day colour (K218). Left out where it isn't known, which reads as Green; settings the
    #: API has saved always have it.
    restColour: NotRequired[RestColour]
    #: The week view: Mon-Sun, Last 7 days or Last 14 days. Left out where it isn't known (a file
    #: or a tab from before it), which reads as Mon-Sun; settings the API has saved always have it.
    weekView: NotRequired[WeekView]
    #: Shade even weeks: whether Last 7 days, Last 14 days and the phone's strip give even-numbered
    #: weeks a darker background. Left out where it isn't known (a file or a tab from before it, or
    #: an account that never set it), which reads as off.
    shadeWeeks: NotRequired[bool]
    #: How the activity page sets its sections apart (the Labs tab): tiles, dividers or bands.
    #: Left out where it isn't known (a file or a tab from before it, or an account that never
    #: set it), which reads as tiles.
    sectionLook: NotRequired[SectionLook]
    #: Where the activity page shows an activity's group (the Labs tab, K407, K408): the name
    #: line or a section. Left out where it isn't known (a file or a tab from before it, or an
    #: account that never set it), which reads as the name line.
    groupLayout: NotRequired[GroupLayout]
    #: The most of the page Today's tiles take, in percent (the Labs tab, K440). Left out where it
    #: isn't known, which the app reads as its own default.
    todayWidth: NotRequired[TodayWidth]
    #: Names under the icons (the Labs tab): whether the bar's and the week band's icons show
    #: their names under them. Left out where it isn't known (a file or a tab from before it, or
    #: an account that never set it), which reads as off: icons only.
    iconNames: NotRequired[bool]
    #: Tracker name as the title (the Labs tab, K350): whether the week's band shows the tracker
    #: on show's name in place of the week. Left out where it isn't known (a file or a tab from
    #: before it, or an account that never set it), which reads as off.
    nameTitle: NotRequired[bool]
    #: Today's border (the Labs tab, K352): None or one of its colours. Left out where it isn't
    #: known, which reads as None.
    todayBorder: NotRequired[TodayBorder]
    #: Recommended days' colour (the Labs tab, K416). Left out where it isn't known, which reads
    #: as Violet.
    recommendedColour: NotRequired[RecommendedColour]
    #: Fill today's name (the Labs tab, K353): whether today's name is filled in the border's
    #: colour. Left out where it isn't known, which reads as off.
    todayFill: NotRequired[bool]
    #: The activity names' and the sidebar's text on a laptop or desktop (the Labs tab, K391): each
    #: a whole percent of the size it had, 70 to 110. Left out where it isn't known (a file or a
    #: tab from before it, or an account that never set it): the app then uses its default, 90.
    nameSize: NotRequired[int]
    sidebarSize: NotRequired[int]
    #: The size of the whole interface on a laptop or desktop (the Labs tab, K410): a whole percent,
    #: in the text sizes' range. Left out where it isn't known: the app then uses 100.
    uiSize: NotRequired[int]
    #: How many clicks of a mouse wheel, at a tracker's edge, move on to the next (the Labs tab,
    #: K420): a whole number, 1 to 6. Left out where it isn't known: the app then uses 2 (K436).
    wheelClicks: NotRequired[int]
    #: Each type's item-page arrangement (K66, P29); left out while every page has the default.
    itemSections: NotRequired[ItemSections]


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


class Summary(TypedDict):
    weeks: int
    ticks: int
    details: int
    #: The rest days a merge adds (K218); present only when the file carries any.
    rest: NotRequired[int]


class ExportError(ValueError):
    """An export file rejected whole: `code` is `json`, `format` or `version`."""

    def __init__(self, code: Literal["json", "format", "version"]) -> None:
        super().__init__(code)
        self.code = code


def as_number(v: object) -> float | None:
    """What JavaScript's JSON.parse makes of `v`, when that is a finite number; else None.

    JavaScript has one number type: an integer past a double's range parses as Infinity, and a
    large one rounds to the nearest double. `bool` is not a number.
    """
    if isinstance(v, bool) or not isinstance(v, int | float):
        return None
    if isinstance(v, int):
        if abs(v) > sys.float_info.max:
            return None
        v = float(v)
    return v if math.isfinite(v) else None


def js_round(x: float) -> int:
    """`Math.round`: halves go up (2.5 → 3, -2.5 → -2), not to even as `round()` does."""
    floor = math.floor(x)
    return floor + 1 if x - floor >= 0.5 else floor


def to_int(v: object, fallback: int) -> int:
    n = as_number(v)
    return fallback if n is None else js_round(n)


def clamp(n: int, lo: int, hi: int) -> int:
    return max(lo, min(hi, n))


def whole(x: float) -> int | float:
    """12.0 → 12, so JSON output matches JavaScript's (which has one number type)."""
    return int(x) if x.is_integer() else x


def _hundredths(v: object, cap: float) -> int | float | None:
    """A positive number rounded to 2 decimals and capped; None for anything else."""
    n = as_number(v)
    if n is None:
        return None
    scaled = n * 100
    # Scaling can overflow to ±Infinity, which Math.round passes through and the cap then catches.
    x = js_round(scaled) / 100 if math.isfinite(scaled) else scaled
    return whole(min(cap, x)) if x > 0 else None


def normalise_weight(v: object) -> int | float | None:
    """A usable weight in kg, rounded to 2 decimals and capped; None means "no weight"."""
    return _hundredths(v, MAX_WEIGHT)


def normalise_distance(v: object) -> int | float | None:
    """A usable distance in km, rounded and capped as a weight is; None means "no distance"."""
    return _hundredths(v, MAX_DISTANCE)


BLANK = " \t\n\r"

#: What JavaScript's `String.prototype.trim` takes from a string's ends: its WhiteSpace (tab,
#: vertical tab, form feed, space, no-break space, U+FEFF and every Zs space) and LineTerminator
#: (line feed, carriage return, U+2028, U+2029). Python's `str.strip()` differs: it keeps U+FEFF
#: and takes U+0085 and U+001C to U+001F.
JS_SPACE = (
    "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a"
    "\u2028\u2029\u202f\u205f\u3000\ufeff"
)


def js_trim(text: str) -> str:
    """`text` trimmed as the app's `trim()` trims it (JS_SPACE), so a name the app saves and the
    API checks are the same name."""
    return text.strip(JS_SPACE)


def normalise_text(v: object, limit: int) -> str | None:
    """A usable text: a string with spaces, tabs and line breaks trimmed from its ends, cut to
    `limit` code points and trimmed again; None for anything else or for nothing left."""
    if not isinstance(v, str):
        return None
    text = v.strip(BLANK)[:limit].strip(BLANK)
    return text or None


def normalise_notes(v: object) -> str | None:
    """A plan item's note from export version 4 (K43): text cut to MAX_NOTES characters. The web
    app's `normaliseNotes` does the same."""
    return normalise_text(v, MAX_NOTES)


def normalise_goals(v: object) -> str:
    """My goals: text cut to MAX_GOALS characters; "" for anything that isn't a string or for
    nothing left. The web app's `normaliseGoals` does the same."""
    return normalise_text(v, MAX_GOALS) or ""


def normalise_limits(v: object) -> str:
    """The limits note, by My goals' rule: text cut to MAX_LIMITS characters; "" for anything
    that isn't a string or for nothing left. The web app's `normaliseLimits` does the same."""
    return normalise_text(v, MAX_LIMITS) or ""


def normalise_fields(v: object) -> dict[str, str]:
    """Text fields: keys matching FIELD_KEY_RE, any of them (D2), with text cut to MAX_FIELD code
    points; blanks drop out, and the first MAX_FIELDS that remain are kept."""
    fields: dict[str, str] = {}
    if not isinstance(v, dict):
        return fields
    for key, raw in v.items():
        if len(fields) == MAX_FIELDS:
            break
        text = normalise_text(raw, MAX_FIELD)
        if text is not None and FIELD_KEY_RE.fullmatch(key):
            fields[key] = text
    return fields


def normalise_weekdays(v: object) -> list[Weekday]:
    """Recommended days (K415): the codes in WEEKDAYS that a list holds, in week order, each once;
    anything else drops out. As the app's `normaliseWeekdays`."""
    if not isinstance(v, list):
        return []
    return [day for day in WEEKDAYS if day in v]


def normalise_details(v: object) -> Details | None:
    """An item's details document, or None when `v` is not an object. Blank notes and an empty
    `fields` are left out, so an item with no details is `{}`. `notesHidden` stays only as true
    (K335): anything else is notes on show, and leaves it out. Other keys are dropped. The keys
    come in the app's order, notes, fields, notesHidden, then recommendedDays (K415), which is
    left out with no day in it. The size cap is separate
    (`details_fit`): normalising never refuses. The app's `normaliseDetails`."""
    if not isinstance(v, dict):
        return None
    out: Details = {}
    notes = normalise_text(v.get("notes"), MAX_DETAILS_NOTES)
    if notes is not None:
        out["notes"] = notes
    fields = normalise_fields(v.get("fields"))
    if fields:
        out["fields"] = fields
    if v.get("notesHidden") is True:
        out["notesHidden"] = True
    days = normalise_weekdays(v.get("recommendedDays"))
    if days:
        out["recommendedDays"] = days
    return out


def encode_details(details: Details) -> str:
    """The stored form: compact JSON with text as written, so its UTF-8 length is what the
    quota and the size cap count. JavaScript's `JSON.stringify` writes the same text."""
    return json.dumps(details, ensure_ascii=False, separators=(",", ":"))


def details_fit(details: Details) -> bool:
    """Whether a document is within MAX_DETAILS_BYTES as stored."""
    return len(encode_details(details).encode()) <= MAX_DETAILS_BYTES


def is_item_id(v: object) -> TypeIs[str]:
    """An id the ticks and details paths can name: a string of 1 to MAX_ITEM_ID characters."""
    return isinstance(v, str) and 1 <= len(v) <= MAX_ITEM_ID


def normalise_details_map(v: object) -> DetailsByItem:
    """A file's details for one section: a usable document per usable item id. Documents that are
    empty or over the size cap drop out, as does a `__proto__` key (JavaScript would set the
    object's prototype instead)."""
    out: DetailsByItem = {}
    if not isinstance(v, dict):
        return out
    for item_id, raw in v.items():
        details = normalise_details(raw)
        if is_item_id(item_id) and item_id != "__proto__" and details and details_fit(details):
            out[item_id] = details
    return out


def normalise_details_by_week(v: object) -> DetailsMap:
    """Rows by item and week: a usable document per Monday key per usable item id. A cleared
    week's `{}` stays, since it is the week's own row (D2). A week that isn't a Monday key, a
    document that isn't an object or is over the size cap, an unusable item id and `__proto__`
    drop out, and so does an item left with no weeks."""
    out: DetailsMap = {}
    if not isinstance(v, dict):
        return out
    for item_id, weeks in v.items():
        if not is_item_id(item_id) or item_id == "__proto__" or not isinstance(weeks, dict):
            continue
        kept: WeekDetails = {}
        for week, raw in weeks.items():
            details = normalise_details(raw)
            if is_monday(week) and details is not None and details_fit(details):
                kept[week] = details
        if kept:
            out[item_id] = kept
    return out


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


def normalise_exercise(v: object) -> Item | None:
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    out: Item = {"id": v["id"], "name": v["name"]}
    measure = v.get("measure")
    if measure in MEASURES:
        out["measure"] = measure
    # A run keeps no sets, reps, duration or per-side, and steps no duration (K238-K241).
    run = measure == "run"
    sets = 0 if run else to_int(v.get("sets"), 0)
    if sets > 0:
        out["sets"] = min(MAX_SETS, sets)
    out["reps"] = 0 if run else max(0, to_int(v.get("reps"), 0))
    duration = 0 if measure in MEASURES else to_int(v.get("duration"), 0)
    if duration > 0:
        out["duration"] = min(MAX_DURATION, duration)
    if isinstance(v.get("perSide"), bool) and not run:
        out["perSide"] = v["perSide"]
    weight = normalise_weight(v.get("weight"))
    if weight is not None:
        out["weight"] = weight
    out["target"] = clamp(to_int(v.get("target"), NEW_EXERCISE_TARGET), MIN_TARGET, MAX_TARGET)
    group = normalise_group(v.get("group"))
    if group is not None:
        out["group"] = group
    # An item keeps no `notes` (D3): they are the item's details, kept by week (K194).
    return out


def normalise_group(v: object) -> str | None:
    """An exercise's group (K277): its name trimmed, 1 to MAX_GROUP characters, else None (no
    group). As the app's `normaliseGroup` (src/lib/rowOrder.ts)."""
    if not isinstance(v, str):
        return None
    name = js_trim(v)
    return name if 1 <= len(name) <= MAX_GROUP else None


def normalise_cardio(v: object) -> Item | None:
    """A cardio item (K90): a duration in whole seconds and a distance in km, either, both or
    neither; an exercise's sets, reps, weight and per-side drop out."""
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    out: Item = {"id": v["id"], "name": v["name"]}
    duration = to_int(v.get("duration"), 0)
    if duration > 0:
        out["duration"] = min(MAX_CARDIO_DURATION, duration)
    distance = normalise_distance(v.get("distance"))
    if distance is not None:
        out["distance"] = distance
    out["target"] = clamp(to_int(v.get("target"), NEW_CARDIO_TARGET), MIN_TARGET, MAX_TARGET)
    return out


def normalise_mobility(v: object) -> Item | None:
    """A mobility item: an exercise's sets, reps or hold time and each side, with no weight
    (W8), and steps or a run as an exercise has them. As the web app's `normaliseMobility`."""
    item = normalise_exercise(v)
    if item is not None:
        item.pop("weight", None)
    return item


def normalise_per_day(v: object) -> int:
    """A count's number a day (K424): a whole number from MIN_PER_DAY to MAX_PER_DAY, past them
    the nearest end, and 1 for anything that isn't a whole number."""
    n = as_number(v)
    if n is None or not n.is_integer():
        return MIN_PER_DAY
    return clamp(int(n), MIN_PER_DAY, MAX_PER_DAY)


def is_word(text: str) -> bool:
    """Whether a unit is a word (K428): it has a letter. The app's `\\p{L}`, which is what
    `isalpha` asks of a character."""
    return any(c.isalpha() for c in text)


def normalise_unit(v: object) -> str | None:
    """What a count counts (K424): text trimmed and cut to MAX_UNIT characters; None for anything
    else or for no letter left (K428). Trimmed again after the cut, so a stored unit reads as
    itself."""
    if not isinstance(v, str):
        return None
    unit = js_trim(js_trim(v)[:MAX_UNIT])
    return unit if is_word(unit) else None


def _normalise_answered(v: object, new_target: int) -> Item | None:
    """A food's or a habit's item (K424): its goal, and its `measure` unless it is yes or no.
    Only a count keeps `perDay` and `unit`. An exercise's measure is none here, and its other
    fields drop out. Both sides are held to fixtures/measures.json."""
    if (
        not isinstance(v, dict)
        or not isinstance(v.get("id"), str)
        or not isinstance(v.get("name"), str)
    ):
        return None
    target = clamp(to_int(v.get("target"), new_target), MIN_TARGET, MAX_TARGET)
    out: Item = {"id": v["id"], "name": v["name"], "target": target}
    measure = v.get("measure")
    if measure in ANSWER_MEASURES:
        out["measure"] = measure
    if measure == "count":
        out["perDay"] = normalise_per_day(v.get("perDay"))
        unit = normalise_unit(v.get("unit"))
        if unit is not None:
            out["unit"] = unit
    return out


def normalise_food(v: object) -> Item | None:
    return _normalise_answered(v, NEW_FOOD_TARGET)


def normalise_habit(v: object) -> Item | None:
    return _normalise_answered(v, NEW_HABIT_TARGET)


type Normaliser = Callable[[object], Item | None]

#: Each kind's item normaliser.
KIND_NORMALISERS: dict[TypeId, Normaliser] = {
    STRENGTH.id: normalise_exercise,
    CARDIO.id: normalise_cardio,
    FOOD.id: normalise_food,
    MOBILITY.id: normalise_mobility,
    HABIT.id: normalise_habit,
}
#: Each of the first three trackers' item normaliser, through its kind.
NORMALISERS: dict[Section, Normaliser] = {
    name: KIND_NORMALISERS[tracker_type.id] for name, tracker_type in SECTION_TYPES.items()
}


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


MAX_DAYS_PROBLEMS = 50
"""The most problems a refused `days` names: enough to fix a real body by, and a bad body's answer
stays small however many keys it holds."""


class PlanDaysInvalid(ValueError):
    """A plan write's `days` the server can't take, with its first `MAX_DAYS_PROBLEMS` problems.
    REST answers it 400 `invalid` with the problems under `errors`, and nothing changes."""

    def __init__(self, problems: Sequence[Problem]) -> None:
        self.problems = tuple(problems[:MAX_DAYS_PROBLEMS])
        super().__init__("; ".join(f"{p.path}: {p.message}" for p in self.problems))


DAYS_NOT_AN_OBJECT = (
    "give the day values as an object by day, 0 (Monday) to 5 (Saturday), or leave days out to"
    " keep the saved ones."
)
NOT_A_DAY = (
    "a day's values go on day 0 (Monday) to 5 (Saturday); Sunday's are the item's own, in items."
)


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


class PlanTooLong(Invalid):
    """A write would give a week's plan more than MAX_PLAN_ITEMS; nothing was changed."""

    def __init__(self) -> None:
        super().__init__(f"a week holds at most {MAX_PLAN_ITEMS} items. Remove one first")


def check_plan_body(body: dict[str, Any]) -> tuple[list[Any], int, dict[str, Any] | None]:
    """A plan write's `items` (a list), `rev` (an int from 0 up, not a bool) and `days`, the
    week's day values as sent, which `check_plan_days` reads against the items once they are
    normalised. `days` is None when the body leaves it out, which keeps the saved ones (D4); one
    that isn't an object, null included, is PlanDaysInvalid."""
    items, rev = body.get("items"), body.get("rev")
    if not isinstance(items, list) or type(rev) is not int or rev < 0:
        raise Invalid("items must be a list and rev a whole number from 0")
    if "days" not in body:
        return items, rev, None
    days = body["days"]
    if not isinstance(days, dict):
        raise PlanDaysInvalid([Problem("days", DAYS_NOT_AN_OBJECT)])
    return items, rev, days


def check_details_body(
    body: dict[str, Any],
) -> tuple[dict[str, Any], int, bool, str | None]:
    """A details write's `details` (an object), `rev` (an int from 0 up, not a bool), `pin` (a
    bool; false when absent, as an older tab sends it): whether the server writes the edit's pins
    (`data.put_details`), and `current`, the device's current week when the edit was made (a
    Monday), which decides the pins in place of the server's week (K195); None when absent."""
    details, rev, pin = body.get("details"), body.get("rev"), body.get("pin", False)
    if not isinstance(details, dict) or type(rev) is not int or rev < 0:
        raise Invalid("details must be an object and rev a whole number from 0")
    if not isinstance(pin, bool):
        raise Invalid("pin must be true or false")
    if "current" not in body:
        return details, rev, pin, None
    current = body["current"]
    if not is_monday(current):
        raise Invalid("current must be a Monday such as 2026-10-19")
    return details, rev, pin, current


def check_item_id(item_id: str) -> str:
    if not 1 <= len(item_id) <= MAX_ITEM_ID:
        raise Invalid(f"item id must be 1 to {MAX_ITEM_ID} characters")
    return item_id


def check_details_id(item_id: str) -> str:
    """An id the details path can name: `check_item_id`'s, with no `/` and not `.` or `..`.
    Starlette decodes `%2F` before routing, and browsers fold dot segments out of a path, so a
    write for such an id would never reach its item. The app's `isDetailsId` is the same rule.
    Plans and ticks keep any id (an import may carry one); only details refuse these."""
    if "/" in item_id or item_id in (".", ".."):
        raise Invalid("item id must not hold a / or be . or ..")
    return check_item_id(item_id)


def check_rest_body(body: dict[str, Any]) -> bool:
    """A rest write's `rest`: true to make the day a rest day, false to clear it (K218)."""
    rest = body.get("rest")
    if not isinstance(rest, bool):
        raise Invalid("rest must be true or false")
    return rest


def check_day(day: int) -> int:
    if not 0 <= day <= 6:
        raise Invalid("day must be 0 (Monday) to 6 (Sunday)")
    return day


def check_tracker_id(v: object) -> str:
    if not is_tracker_id(v):
        raise Invalid("a tracker id is 1 to 64 letters, digits, - or _")
    return v


def check_tracker_name(v: object) -> str:
    """A tracker's name, trimmed: 1 to MAX_TRACKER_NAME characters. Need not be unique."""
    name = v.strip(BLANK) if isinstance(v, str) else ""
    if not 1 <= len(name) <= MAX_TRACKER_NAME:
        raise Invalid(f"name must be 1 to {MAX_TRACKER_NAME} characters")
    return name


def check_kind(v: object) -> TypeId:
    if isinstance(v, str) and v in TYPES:
        return v
    raise Invalid(f"kind must be {' or '.join(TYPES)}")


def week_monday(v: object, today: date) -> str:
    """The Monday of the week `v` (a date written YYYY-MM-DD, any day of it) falls in, or of
    today's week when `v` is None, as a week key."""
    day = today
    if v is not None:
        try:
            day = date.fromisoformat(week_key(v) if isinstance(v, str) else "")
        except ValueError:
            raise Invalid("week must be a date such as 2026-10-19") from None
    return (day - timedelta(days=day.weekday())).isoformat()


def _whole(v: object, lo: int, hi: int, what: str) -> int:
    if type(v) is not int or not lo <= v <= hi:
        raise Invalid(f"{what} must be a whole number from {lo} to {hi}")
    return v


class TrackerChanges(TypedDict, total=False):
    """What a `PATCH /api/trackers/{id}` changes: any of these, at least one."""

    name: str
    position: int
    dailyTarget: int | None
    #: None takes the colour away.
    colour: TrackerColour | None


def check_tracker_patch(body: dict[str, Any], kind: TypeId) -> tuple[TrackerChanges, int]:
    """A tracker write's changes and `rev` (a whole number from 0). The daily target is a whole
    number from 1 to 8 for a kind with one, and null for a kind without. The colour (K434) is one of
    TRACKER_COLOURS, or null for none."""
    rev = body.get("rev")
    if type(rev) is not int or rev < 0:
        raise Invalid("rev must be a whole number from 0")
    changes: TrackerChanges = {}
    if "name" in body:
        changes["name"] = check_tracker_name(body["name"])
    if "position" in body:
        changes["position"] = _whole(body["position"], 0, MAX_POSITION, "position")
    if "dailyTarget" in body:
        target = body["dailyTarget"]
        if TYPES[kind].daily_target is None:
            if target is not None:
                raise Invalid(f"a {kind} tracker has no daily target")
            changes["dailyTarget"] = None
        else:
            changes["dailyTarget"] = _whole(target, MIN_DAILY_PICK, MAX_DAILY_PICK, "dailyTarget")
    if "colour" in body:
        colour = body["colour"]
        if colour is not None and not is_tracker_colour(colour):
            raise Invalid(f"colour must be null or one of {', '.join(TRACKER_COLOURS)}")
        changes["colour"] = colour
    if not changes:
        raise Invalid("send name, position, dailyTarget or colour")
    return changes, rev


def tick_mark(body: dict[str, Any]) -> Mark | None:
    """`{"mark": ...}`, or `{"done": bool}` from a client (or a queued tick) from before marks
    had kinds: true is `great`, false clears the day."""
    if "mark" in body:
        mark = body["mark"]
        if mark is not None and not is_mark(mark):
            raise Invalid("mark is not one of the nine marks")
        return mark
    done = body.get("done")
    if not isinstance(done, bool):
        raise Invalid("send mark, or done as true or false")
    return "great" if done else None


def tick_sets(body: dict[str, Any], mark: Mark | None) -> int:
    """A tick's counted sets (K198): `sets` is 1 to MAX_COUNT beside a mark, or null or left
    out for no count (0). A count with no mark to sit beside is refused."""
    sets = body.get("sets")
    if sets is None:
        return 0
    if type(sets) is not int or not 1 <= sets <= MAX_COUNT:
        raise Invalid(f"sets must be a whole number from 1 to {MAX_COUNT}, or null")
    if mark is None:
        raise Invalid("sets needs a mark")
    return sets


@dataclass(frozen=True)
class StrictItem:
    """`item` is the normalised item, or None with `problems` saying why in plain English."""

    item: Item | None
    problems: list[str] = field(default_factory=list)


def strict_item(section: Section, raw: object) -> StrictItem:
    """`strict_kind_item` for one of the first three trackers."""
    return strict_kind_item(SECTION_TYPES[section].id, raw)


def strict_kind_item(kind: TypeId, raw: object) -> StrictItem:
    """Like the kind's normaliser, but names what is wrong rather than dropping the item.

    Follows the web app's rules (`src/stores/planner.ts`): names are trimmed and may not be empty,
    and an exercise (strength or mobility) counts reps or seconds, not both, and has a group of
    at most MAX_GROUP characters, or none. A food's or a habit's `perDay` and `unit` need a count
    (K424). It also caps names at `MAX_NAME`.
    """
    if not isinstance(raw, dict):
        return StrictItem(None, ["item is not an object"])
    problems: list[str] = []
    item_id = raw.get("id")
    if not isinstance(item_id, str):
        problems.append("id is missing")
    elif not 1 <= len(item_id) <= MAX_ITEM_ID:
        problems.append(f"id must be 1 to {MAX_ITEM_ID} characters")
    name = raw.get("name")
    name = name.strip() if isinstance(name, str) else ""
    if not name:
        problems.append("name is empty")
    elif len(name) > MAX_NAME:
        problems.append(f"name is over {MAX_NAME} characters")
    if kind in (STRENGTH.id, MOBILITY.id):
        problems += _measure_problems(raw)
        problems += _group_problems(raw.get("group"))
    if TYPES[kind].great_only:
        problems += _answer_problems(raw)
    if problems:
        return StrictItem(None, problems)
    item = KIND_NORMALISERS[kind]({**raw, "name": name})
    # The checks above cover what the normaliser rejects, so it never returns None here.
    assert item is not None
    return StrictItem(item)


def _group_problems(group: object) -> list[str]:
    """What is wrong with an exercise's group (K277): text, at most MAX_GROUP characters once
    trimmed. None, or text that is blank once trimmed, is no group."""
    if group is None:
        return []
    if not isinstance(group, str):
        return ["group must be text"]
    if len(js_trim(group)) > MAX_GROUP:
        return [f"group is over {MAX_GROUP} characters"]
    return []


def _measure_problems(raw: Mapping[str, Any]) -> list[str]:
    """What an exercise's fields get wrong for its measure (K238-K241): a measure that is none,
    sets, reps, seconds or per-side on a run, seconds on steps, and reps and seconds both."""
    measure = raw.get("measure")
    reps, duration = to_int(raw.get("reps"), 0), to_int(raw.get("duration"), 0)
    if measure is not None and measure not in MEASURES:
        return ["measure must be steps or run, or left out for reps or time"]
    if measure == "run":
        given = {
            "sets": to_int(raw.get("sets"), 0) > 0,
            "reps": reps > 0,
            "seconds": duration > 0,
            "per_side": raw.get("perSide") is True,
        }
        has = [word for word, yes in given.items() if yes]
        return [f"a run has no {', '.join(has)}"] if has else []
    if measure == "steps" and duration > 0:
        return ["steps take no seconds"]
    if reps > 0 and duration > 0:
        return ["give reps or seconds, not both"]
    return []


def _answer_problems(raw: Mapping[str, Any]) -> list[str]:
    """What a food's or a habit's measure gets wrong (K424): a measure that is none, `perDay` or
    `unit` without a count, `perDay` out of its range, and a unit that isn't text, is over
    MAX_UNIT characters or is no word (K428). A `perDay` or `unit` of None is one not given."""
    measure = raw.get("measure")
    if measure is not None and measure != YES_MEASURE and measure not in ANSWER_MEASURES:
        return ["measure must be yes, light or count"]
    per_day, unit = raw.get("perDay"), raw.get("unit")
    if measure != "count":
        given = {"per_day": per_day is not None, "unit": unit is not None}
        has = [word for word, yes in given.items() if yes]
        return [f"only a count has {' and '.join(has)}: set measure to count"] if has else []
    problems: list[str] = []
    if per_day is not None and (
        type(per_day) is not int or not MIN_PER_DAY <= per_day <= MAX_PER_DAY
    ):
        problems.append(f"per_day must be a whole number from {MIN_PER_DAY} to {MAX_PER_DAY}")
    if unit is not None and not isinstance(unit, str):
        problems.append("unit must be text")
    elif unit is not None and len(js_trim(unit)) > MAX_UNIT:
        problems.append(f"unit is over {MAX_UNIT} characters")
    elif unit is not None and js_trim(unit) and not is_word(unit):
        problems.append("unit must be a word, such as cups")
    return problems


def is_mark(v: object) -> TypeIs[Mark]:
    return isinstance(v, str) and v in MARKS


def normalise_mark(v: object) -> Mark | None:
    """One stored day: a mark as it is, a `true` from before marks had kinds as `great`, else
    None. Nothing else counts: not `1`, `"true"` or `"GREAT"`."""
    if v is True:
        return "great"
    return v if is_mark(v) else None


def normalise_days(v: list[Any]) -> Days:
    """Exactly seven days, each a mark or None."""
    return [normalise_mark(v[i]) if i < len(v) else None for i in range(7)]


def normalise_log(v: object) -> Log:
    log: Log = {}
    if not isinstance(v, dict):
        return log
    for week, entries in v.items():
        if not is_week(week) or not isinstance(entries, dict):
            continue
        # JavaScript drops a `__proto__` entry: assigning it sets the object's prototype instead.
        log[week] = {
            i: normalise_days(d)
            for i, d in entries.items()
            if isinstance(d, list) and i != "__proto__"
        }
    return log


def normalise_count(v: object) -> int:
    """One day's count: a whole number from 0 to MAX_COUNT, else 0 (no count)."""
    n = as_number(v)
    if n is None or not n.is_integer() or not 0 <= n <= MAX_COUNT:
        return 0
    return int(n)


def plan_source(plans: Mapping[str, object], week: str) -> str | None:
    """The week whose plan `week` shows: its own; else the latest earlier planned week (carry
    forward); else, for weeks before the first plan, the earliest one. None when nothing is
    planned yet. An empty plan is a plan."""
    if week in plans:
        return week
    # `YYYY-MM-DD` keys sort chronologically as strings.
    keys = sorted(plans)
    earlier = [k for k in keys if k < week]
    if earlier:
        return earlier[-1]
    return keys[0] if keys else None


def default_items(tracker_id: str) -> list[Item]:
    """The items a week shows while nothing is planned (spec §4, "Default items"): storage.ts's
    defaultExercises on the `exercise` tracker and defaultFoods on the `diet` tracker. Every
    other tracker starts empty: `cardio` (an account from before Cardio shows an empty section)
    and each tracker the person makes."""
    if tracker_id == "exercise":
        return [
            {"id": "pu", "name": "Push-ups", "reps": 10, "target": 4},
            {"id": "pl", "name": "Pull-ups", "reps": 3, "target": 4},
            {"id": "sq", "name": "Squats", "reps": 15, "target": 4},
            {"id": "be", "name": "Back extensions", "reps": 12, "target": 3},
            {"id": "kh", "name": "Kettlebell halos", "reps": 8, "perSide": True, "target": 3},
        ]
    if tracker_id == "diet":
        return [
            {"id": "veg", "name": "Vegetables", "target": 7},
            {"id": "fruit", "name": "Fruit", "target": 5},
            {"id": "fish", "name": "Fish", "target": 2},
            {"id": "nuts", "name": "Nuts", "target": 3},
        ]
    return []


def details_source(rows: Mapping[str, Details], week: str) -> str | None:
    """The week whose row an item's details in `week` come from (D2), by `plan_source`'s rule:
    its own row; else the latest earlier one; else, for weeks before every row, the earliest.
    None when the item has no rows. A row holding `{}` is the week's own, so a week cleared on
    purpose shows none and does not fall through. Its cases are in fixtures/insights/details-source/
    (tests/test_parity.py), shared with the web app's `detailsSource`."""
    return plan_source(rows, week)


def week_items(tracker_id: str, plans: Mapping[str, list[Item]], week: str) -> list[Item]:
    """The items `week` shows: its plan source's, or the tracker's defaults. A copy, safe to
    change."""
    source = plan_source(plans, week)
    return copy.deepcopy(plans[source]) if source is not None else default_items(tracker_id)


#: The fields that follow the day which every stored item keeps, at 0 too. Any other is left out
#: of an item at its none (0, or false for `perSide`), as the kinds' normalisers leave it out.
_ALWAYS_KEPT = frozenset({"reps", "target"})


def day_items(
    items: Sequence[Item], days: Mapping[str, Mapping[str, DayValues]], day: int
) -> list[Item]:
    """The week's items as they stand on `day`, 0 (Monday) to 6 (Sunday), given the week's day
    values (docs/api.md §3, Day values). Each item's values for that day are laid over it, and a
    field at its none (0, or false for `perSide`) is left out unless every item keeps it (`reps`,
    `target`), so a day's item reads as a stored one does. Sunday's are the items themselves, and
    so is every day of a week with none (`{}`), such as a week carried forward. Pass only a week's
    own day values, read against these items (`normalise_plan_days`). An item with day values is a
    new dict; one without is the item itself, so neither is changed in place. The app's
    `dayItems` (src/lib/plans.ts), held to the same cases by fixtures/plan-days/."""
    on_day = days.get(str(day), {}) if 0 <= day < 6 else {}
    out: list[Item] = []
    for it in items:
        values = on_day.get(it["id"])
        if not values:
            out.append(it)
            continue
        item: dict[str, Any] = dict(it)
        for name, value in values.items():
            if name not in _ALWAYS_KEPT and (value is False or value == 0):
                item.pop(name, None)
            else:
                item[name] = value
        out.append(item)
    return out


def week_goal_from(targets: Iterable[int | float]) -> int:
    """A week's goal from its days' targets (§6.2 of the programmes spec, K163, and D3 of plain
    trackers' day values): their sum over 7, rounded up. A day not given counts 0. A week with one
    target all week keeps it: 3 + 3 then 5 from Wednesday is 5, and 3 + 3 then 0 is 1. Exact: a
    Fraction, never a float. Programmes' `week_goal` and `week_goal_of` both count by it."""
    total = sum((Fraction(t) for t in targets), Fraction(0))
    return math.ceil(total / 7)


def week_goal_of(item: Mapping[str, Any], days: Mapping[str, Mapping[str, DayValues]]) -> int:
    """An item's goal for a week with day values `days` (D3): its seven days' targets, Monday's to
    Saturday's from `days` where they differ and Sunday's its own, by `week_goal_from`. A week with
    none keeps the item's own target. The app's `weekGoal` (src/lib/tracker.ts)."""
    own = item["target"]
    targets = [days.get(str(day), {}).get(item["id"], {}).get("target", own) for day in range(6)]
    return week_goal_from([*targets, own])


#: The kinds whose items have a measure (K424): food and habits.
MEASURED_KINDS: tuple[TypeId, ...] = tuple(t.id for t in TYPES.values() if t.great_only)


def mark_counts(kind: TypeId, mark: str | None) -> bool:
    """Whether a day's mark counts towards a goal (K425): only a great one, in any drawing, on
    food and habits, and every mark on the other kinds. The kind decides, not the item's measure.
    A day that doesn't count is still answered when it has a mark: ask `mark is not None`."""
    if mark is None:
        return False
    return not TYPES[kind].great_only or mark.split("-")[0] == "great"


#: The tracker kinds whose items count sets (K198). A food's or a habit's count is no set, and a
#: run is only on these kinds.
COUNTED_KINDS: tuple[TypeId, ...] = (STRENGTH.id, MOBILITY.id)


def is_recovery(item: Mapping[str, object] | None) -> bool:
    """Whether `item`, an exercise, is a run (K238-K241), whose day's count is recovery days + 1.
    Ask only of COUNTED_KINDS."""
    return item is not None and item.get("measure") == "run"


def is_steps(item: Mapping[str, object] | None) -> bool:
    """Whether `item` counts steps (K238-K241): reps in every way but the word."""
    return item is not None and item.get("measure") == "steps"


def counted_sets(kind: str, item: Mapping[str, object] | None) -> int:
    """The number a day of `item` counts against (K198, K207): its sets when it has 1 or more on a
    strength or mobility tracker, timed, by reps or by steps, and a count's `perDay` on a food or
    habit tracker (K424), else 0, as the app's `countedSets` (`fixtures/counted-sets.json` and
    `fixtures/measures.json` hold both to the same cases). 0 means the item never keeps a count.
    A run counts 1 (K238-K241), so its day is always `great-solid`, and its count is recovery
    days + 1 (`recovery_days`)."""
    if item is None:
        return 0
    if kind in MEASURED_KINDS:
        return normalise_per_day(item.get("perDay")) if item.get("measure") == "count" else 0
    if kind not in COUNTED_KINDS:
        return 0
    if is_recovery(item):
        return 1
    sets = item.get("sets", 0)
    return sets if type(sets) is int and sets >= 1 else 0


def keeps_count(kind: str, item: Mapping[str, object] | None, count: int) -> bool:
    """Whether a day of `item` keeps `count` (K200): an item that counts sets keeps 1 to
    MAX_COUNT, and a run 1 to MAX_RECOVERY_COUNT (K238-K241). 0, no count, fits any item."""
    if count == 0:
        return True
    if not counted_sets(kind, item):
        return False
    run = kind in COUNTED_KINDS and is_recovery(item)
    return count <= (MAX_RECOVERY_COUNT if run else MAX_COUNT)


def recovery_days(counts: Sequence[int]) -> list[int | None]:
    """A run's days as recovery days (K238-K241): each stored count less 1, so an easy run reads
    0, and None for a day without a count or with one no run keeps. The one place the stored +1
    comes off."""
    return [n - 1 if 1 <= n <= MAX_RECOVERY_COUNT else None for n in counts]


def keep_counted(
    counts: CountLog, kind: str, plans: Plans, plan_days: PlanDaysByWeek | None = None
) -> CountLog:
    """`counts` left only on items that count sets (`counted_sets`) in the plan each week shows
    (`plan_source`), as a tick write keeps them (JOH-15), and on a run only from 1 to
    MAX_RECOVERY_COUNT (`keeps_count`). Each day is judged by the item as it stands that day
    (`day_items`, D6), with the week's own day values in `plan_days`, by week: a week carried
    forward has none. A week with no plan shows the defaults, which have no sets, so it keeps
    none. A row or week left with nothing drops out."""
    out: CountLog = {}
    for week, rows in counts.items():
        source = plan_source(plans, week)
        own = (plan_days or {}).get(week, {}) if source == week else {}
        by_day = [
            {it["id"]: it for it in day_items(plans[source], own, day)}
            if source is not None
            else {}
            for day in range(7)
        ]
        kept: dict[str, Counts] = {}
        for i, row in rows.items():
            days = [
                n if keeps_count(kind, by_day[day].get(i), n) else 0 for day, n in enumerate(row)
            ]
            if any(days):
                kept[i] = days
        if kept:
            out[week] = kept
    return out


def normalise_counts(v: object, log: Log) -> CountLog:
    """A file's counted sets (K198), `{week: {item: [seven counts]}}`. A count stays only on a
    day `log` marks; any other day, or a value that is no count, reads as 0. A row left with no
    count drops out, and so does a week left with no row."""
    out: CountLog = {}
    if not isinstance(v, dict):
        return out
    for week, entries in v.items():
        if not is_week(week) or not isinstance(entries, dict):
            continue
        marks = log.get(week, {})
        rows: dict[str, Counts] = {}
        for item_id, raw in entries.items():
            if not isinstance(raw, list) or item_id == "__proto__":
                continue
            days = marks.get(item_id, [None] * 7)
            counts = [
                normalise_count(raw[i]) if i < len(raw) and days[i] is not None else 0
                for i in range(7)
            ]
            if any(counts):
                rows[item_id] = counts
        if rows:
            out[week] = rows
    return out


def normalise_rest(v: object) -> RestLog:
    """A file's rest days (K218), `{monday: mask}`. A key that isn't a Monday written
    `YYYY-MM-DD` drops, as does a value that isn't a whole number from 1 to 127."""
    out: RestLog = {}
    if not isinstance(v, dict):
        return out
    for week, raw in v.items():
        n = as_number(raw)
        if is_monday(week) and n is not None and n.is_integer() and 1 <= n <= ALL_DAYS:
            out[week] = int(n)
    return out


def pack_counts(counts: Sequence[int]) -> int:
    """Seven counts as `ticks.counts`: day d in bits 5d to 5d + 4."""
    return sum((c & _COUNT_MASK) << (COUNT_BITS * d) for d, c in enumerate(counts[:7]))


def unpack_counts(packed: int) -> Counts:
    """`ticks.counts` as seven counts, Monday first."""
    return [(packed >> (COUNT_BITS * d)) & _COUNT_MASK for d in range(7)]


def normalise_kind_items(kind: TypeId, v: list[Any]) -> list[Item]:
    """A plan's items for a tracker of `kind`, dropping any that fail validation."""
    normalise = KIND_NORMALISERS[kind]
    return [it for it in map(normalise, v) if it is not None]


def normalise_plans(kind: TypeId, v: object) -> Plans:
    plans: Plans = {}
    if not isinstance(v, dict):
        return plans
    for week, items in v.items():
        if is_week(week) and isinstance(items, list):
            plans[week] = normalise_kind_items(kind, items)
    return plans


#: The fields that follow the day (D2), by kind, in the order the stored form keeps them. An
#: item's name, group, measure and unit, and which items the week has, stay the same all week.
DAY_FIELDS: dict[TypeId, tuple[str, ...]] = {
    STRENGTH.id: ("sets", "reps", "duration", "perSide", "weight", "target"),
    MOBILITY.id: ("sets", "reps", "duration", "perSide", "target"),
    CARDIO.id: ("duration", "distance", "target"),
    FOOD.id: ("perDay", "target"),
    HABIT.id: ("perDay", "target"),
}


def keep_measures(
    kind: TypeId, raw_items: Sequence[Any], shown: Sequence[Item]
) -> tuple[list[Any], frozenset[str]]:
    """A client's items with the measures an older tab would erase (K427), and the ids kept.

    Code from before measures drops `measure`, `perDay` and `unit`, so a food or a habit sent
    with no `measure` key takes all three from the item of its id in `shown`, the items the week
    shows, whatever `perDay` or `unit` it has itself. One sent with `measure` is as sent, `yes`
    included, and one `shown` lacks is yes or no. An exercise's items are as sent."""
    if not TYPES[kind].great_only:
        return list(raw_items), frozenset()
    saved = {it["id"]: it for it in shown if it.get("measure") in ANSWER_MEASURES}
    out: list[Any] = []
    kept: set[str] = set()
    for raw in raw_items:
        if isinstance(raw, dict) and "measure" not in raw and isinstance(raw.get("id"), str):
            item = saved.get(raw["id"])
            if item is not None:
                rest = {k: v for k, v in raw.items() if k not in ("perDay", "unit")}
                raw = rest | {k: item[k] for k in ("measure", "perDay", "unit") if k in item}
                kept.add(item["id"])
        out.append(raw)
    return out, frozenset(kept)


def keep_per_day(
    raw_days: Mapping[str, object], saved: PlanDays, kept: frozenset[str]
) -> dict[str, object]:
    """A client's day values with the saved `perDay` of each item in `kept` (`keep_measures`,
    K427): the code that dropped the item's `perDay` dropped its days' too. A `perDay` sent stays
    as sent."""
    out: dict[str, object] = dict(raw_days)
    for day, entries in saved.items():
        for item_id, values in entries.items():
            if item_id not in kept or "perDay" not in values:
                continue
            on_day = out.get(day, {})
            sent = on_day.get(item_id, {}) if isinstance(on_day, dict) else None
            if isinstance(on_day, dict) and isinstance(sent, dict):
                out[day] = {**on_day, item_id: {"perDay": values["perDay"], **sent}}
    return out


#: A key a JSON path names after a dot; any other is quoted, as `programme.json_path` does.
_PLAIN_KEY_RE = re.compile(r"[A-Za-z0-9_*-]+")


def key_path(base: str, key: str) -> str:
    """The path to `key` inside `base`, written as a programme's problems are: `days.2.pu`, or
    `days.2["Push ups"]` for a key that isn't letters, digits, `_`, `*` or `-`."""
    if _PLAIN_KEY_RE.fullmatch(key):
        return f"{base}.{key}"
    return f"{base}[{json.dumps(key, ensure_ascii=False)}]"


def day_value(item: Mapping[str, Any], field: str) -> int | float | bool:
    """An item's value of a field that follows the day, with a field it leaves out at its none: 0,
    or false for `perSide`. A day's value and the item's own compare by it."""
    if field == "perSide":
        return item.get("perSide") is True
    value: int | float = item.get(field, 0)
    return value


def _listed(words: Sequence[str]) -> str:
    """`a, b and c`."""
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def _plan_days(
    kind: TypeId, items: Sequence[Item], raw: Mapping[str, object], path: str
) -> tuple[PlanDays, list[Problem]]:
    """A week's day values read against its items, and every problem found on the way. Each
    item's given values are laid over the item and the result normalised by the kind's rules, so
    a value is rounded and clamped as the item's own field is, and a measure's rules hold (a run
    keeps no reps on any day). A field whose day value then equals the item's drops out, and so
    does an item or a day left with none. What a problem names is left out of the result."""
    fields = DAY_FIELDS[kind]
    normalise = KIND_NORMALISERS[kind]
    by_id: dict[str, Item] = {}
    for it in items:
        base = normalise(it)
        # `__proto__` would be the object's prototype to the app, so no day value names it.
        if base is not None and base["id"] != "__proto__":
            by_id.setdefault(base["id"], base)
    problems: list[Problem] = []
    found: dict[str, dict[str, DayValues]] = {}
    for day, entries in raw.items():
        at_day = key_path(path, day)
        if day not in DAY_KEYS:
            problems.append(Problem(at_day, NOT_A_DAY))
            continue
        if not isinstance(entries, dict):
            problems.append(Problem(at_day, "give the day's values as an object by item id."))
            continue
        for item_id, values in entries.items():
            at_item = key_path(at_day, item_id)
            item = by_id.get(item_id)
            if item is None:
                problems.append(
                    Problem(
                        at_item,
                        f"the week's items have no {item_id}, so it has no day values:"
                        " give them only for an item in items.",
                    )
                )
                continue
            if not isinstance(values, dict):
                problems.append(
                    Problem(at_item, 'give the item\'s values as an object by field: {"reps": 12}.')
                )
                continue
            given: dict[str, object] = {}
            for name, value in values.items():
                at_field = key_path(at_item, name)
                if name not in fields:
                    problems.append(
                        Problem(
                            at_field,
                            f"{name} doesn't change by day: a {kind} item's day values are"
                            f" {_listed(fields)}.",
                        )
                    )
                elif name == "perSide" and not isinstance(value, bool):
                    problems.append(Problem(at_field, "give true or false for each side."))
                elif name != "perSide" and as_number(value) is None:
                    problems.append(Problem(at_field, f"give {name} as a number, 0 for none."))
                else:
                    given[name] = value
            on_day = normalise({**item, **given})
            if on_day is None:  # never: the item normalised, and the values are its own fields
                continue
            changed: DayValues = {
                f: day_value(on_day, f)
                for f in fields
                if day_value(on_day, f) != day_value(item, f)
            }
            if changed:
                found.setdefault(day, {})[item_id] = changed
    # Days Monday first, and each day's items in the plan's order, so equal values read equal.
    days: PlanDays = {}
    for day in DAY_KEYS:
        if day in found:
            days[day] = {i: found[day][i] for i in by_id if i in found[day]}
    return days, problems


def check_plan_days(kind: TypeId, items: Sequence[Item], raw: Mapping[str, object]) -> PlanDays:
    """A plan write's `days` read against its items (`_plan_days`), or PlanDaysInvalid with every
    problem: a day other than "0" to "5", an item the items lack, a field the kind doesn't change
    by day, a value of the wrong type, or a day or item that isn't an object."""
    days, problems = _plan_days(kind, items, raw, "days")
    if problems:
        raise PlanDaysInvalid(problems)
    return days


def normalise_plan_days(kind: TypeId, items: Sequence[Item], raw: object) -> PlanDays:
    """A week's day values read against its items by `check_plan_days`' rules, except that what
    that refuses drops out: for stored day values, which a write of the items alone may have
    left behind, and a file's. Anything but an object is none."""
    if not isinstance(raw, dict):
        return {}
    return _plan_days(kind, items, raw, "days")[0]


def normalise_plan_days_by_week(kind: TypeId, plans: Plans, raw: object) -> PlanDaysByWeek:
    """A file's day values, `{week: days}`, each week read against its plan in `plans`
    (`normalise_plan_days`). A week without a plan there, or left with none, drops out."""
    out: PlanDaysByWeek = {}
    if not isinstance(raw, dict):
        return out
    for week, days in raw.items():
        if week in plans:
            found = normalise_plan_days(kind, plans[week], days)
            if found:
                out[week] = found
    return out


def encode_plan_days(days: PlanDays) -> str | None:
    """A week's day values as `plans.days_json` holds them: None (NULL) for none."""
    return json.dumps(days) if days else None


def is_week_title(v: object) -> TypeIs[WeekTitle]:
    return v in WEEK_TITLES


def is_press_animation(v: object) -> TypeIs[PressAnimation]:
    return isinstance(v, str) and v in PRESS_ANIMATIONS


def is_rest_look(v: object) -> TypeIs[RestLook]:
    return isinstance(v, str) and v in REST_LOOKS


def is_rest_colour(v: object) -> TypeIs[RestColour]:
    return isinstance(v, str) and v in REST_COLOURS


def is_week_view(v: object) -> TypeIs[WeekView]:
    return isinstance(v, str) and v in WEEK_VIEWS


def is_section_look(v: object) -> TypeIs[SectionLook]:
    return isinstance(v, str) and v in SECTION_LOOKS


def is_group_layout(v: object) -> TypeIs[GroupLayout]:
    return isinstance(v, str) and v in GROUP_LAYOUTS


def is_today_width(v: object) -> TypeIs[TodayWidth]:
    return isinstance(v, int) and not isinstance(v, bool) and v in TODAY_WIDTHS


def is_text_size(v: object) -> TypeIs[int]:
    """A whole percent from MIN_TEXT_SIZE to MAX_TEXT_SIZE; a boolean is not a number here."""
    return isinstance(v, int) and not isinstance(v, bool) and MIN_TEXT_SIZE <= v <= MAX_TEXT_SIZE


def is_wheel_clicks(v: object) -> TypeIs[int]:
    """A whole number from MIN_WHEEL_CLICKS to MAX_WHEEL_CLICKS; a boolean is not a number here."""
    return (
        isinstance(v, int) and not isinstance(v, bool) and MIN_WHEEL_CLICKS <= v <= MAX_WHEEL_CLICKS
    )


def is_today_border(v: object) -> TypeIs[TodayBorder]:
    return isinstance(v, str) and v in TODAY_BORDERS


def is_tracker_colour(v: object) -> TypeIs[TrackerColour]:
    return isinstance(v, str) and v in TRACKER_COLOURS


def is_recommended_colour(v: object) -> TypeIs[RecommendedColour]:
    return isinstance(v, str) and v in RECOMMENDED_COLOURS


def normalise_portable(v: dict[str, Any]) -> Portable:
    accent = v.get("accent")
    out: Portable = {
        "accent": accent
        if isinstance(accent, str) and ACCENT_RE.fullmatch(accent)
        else DEFAULT_ACCENT,
        "dailyPick": clamp(
            to_int(v.get("dailyPick"), DEFAULT_DAILY_PICK), MIN_DAILY_PICK, MAX_DAILY_PICK
        ),
        "foodPick": clamp(
            to_int(v.get("foodPick"), DEFAULT_FOOD_PICK), MIN_DAILY_PICK, MAX_DAILY_PICK
        ),
        "goals": normalise_goals(v.get("goals")),
        "limits": normalise_limits(v.get("limits")),
    }
    # Kept only when it is a boolean, as storage.ts keeps it: anything else is not known.
    daily_goal = v.get("dailyGoal")
    if isinstance(daily_goal, bool):
        out["dailyGoal"] = daily_goal
    # Kept only when it is one of the two titles: anything else is not known.
    week_title = v.get("weekTitle")
    if is_week_title(week_title):
        out["weekTitle"] = week_title
    # Kept only when it is one of the eleven choices: anything else is not picked.
    press_animation = v.get("pressAnimation")
    if is_press_animation(press_animation):
        out["pressAnimation"] = press_animation
    # Kept only when each is one of its choices (K218): anything else is not known.
    rest_look, rest_colour = v.get("restLook"), v.get("restColour")
    if is_rest_look(rest_look):
        out["restLook"] = rest_look
    if is_rest_colour(rest_colour):
        out["restColour"] = rest_colour
    # Kept only when it is one of the three views: anything else is not known.
    week_view = v.get("weekView")
    if is_week_view(week_view):
        out["weekView"] = week_view
    # Kept only when it is a boolean, as `dailyGoal` is: anything else is not known.
    shade_weeks = v.get("shadeWeeks")
    if isinstance(shade_weeks, bool):
        out["shadeWeeks"] = shade_weeks
    # Kept only when it is one of the three looks: anything else is not known.
    section_look = v.get("sectionLook")
    if is_section_look(section_look):
        out["sectionLook"] = section_look
    # Kept only when it is one of the two layouts, as `sectionLook` is: anything else is not known.
    group_layout = v.get("groupLayout")
    if is_group_layout(group_layout):
        out["groupLayout"] = group_layout
    today_width = v.get("todayWidth")
    if is_today_width(today_width):
        out["todayWidth"] = today_width
    # Kept only when it is a boolean, as `shadeWeeks` is: anything else is not known.
    icon_names = v.get("iconNames")
    if isinstance(icon_names, bool):
        out["iconNames"] = icon_names
    # The header experiment's switches the same way, and Today's border only when it is one of
    # its choices: anything else is not known.
    name_title, today_fill = v.get("nameTitle"), v.get("todayFill")
    if isinstance(name_title, bool):
        out["nameTitle"] = name_title
    if isinstance(today_fill, bool):
        out["todayFill"] = today_fill
    today_border = v.get("todayBorder")
    if is_today_border(today_border):
        out["todayBorder"] = today_border
    recommended_colour = v.get("recommendedColour")
    if is_recommended_colour(recommended_colour):
        out["recommendedColour"] = recommended_colour
    # The text sizes the same way, each on its own.
    name_size, sidebar_size = v.get("nameSize"), v.get("sidebarSize")
    if is_text_size(name_size):
        out["nameSize"] = name_size
    if is_text_size(sidebar_size):
        out["sidebarSize"] = sidebar_size
    ui_size = v.get("uiSize")
    if is_text_size(ui_size):
        out["uiSize"] = ui_size
    wheel_clicks = v.get("wheelClicks")
    if is_wheel_clicks(wheel_clicks):
        out["wheelClicks"] = wheel_clicks
    item_sections = normalise_item_sections(v.get("itemSections"))
    if item_sections:
        out["itemSections"] = item_sections
    return out


def is_conversation_id(v: object) -> TypeIs[str]:
    return isinstance(v, str) and CONVERSATION_ID_RE.fullmatch(v) is not None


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


def _reject_constant(name: str) -> None:
    raise ValueError(name)


_SURROGATE = re.compile(r"[\ud800-\udfff]")
_SURROGATE_ESCAPE = re.compile(r"\\u[dD][89a-fA-F]")


def _has_surrogate(parsed: object) -> bool:
    """Whether any text in parsed JSON, a key included, holds a lone surrogate. An escaped pair has
    been read as the one character it stands for."""
    left = [parsed]
    while left:
        v = left.pop()
        if isinstance(v, str):
            if _SURROGATE.search(v):
                return True
        elif isinstance(v, list):
            left.extend(v)
        elif isinstance(v, dict):
            left.extend(v)
            left.extend(v.values())
    return False


def parse_json(text: str) -> object:
    """`JSON.parse`, which has no NaN or Infinity; None for anything that is not JSON.

    Two cases differ from JavaScript on purpose. Nesting deep enough to exhaust Python's recursion
    limit, which no export comes near, and strings holding a lone surrogate (`"\\ud800"`), which
    SQLite cannot store as UTF-8, both count as not JSON.
    """
    try:
        parsed = json.loads(text, parse_constant=_reject_constant)
    except (ValueError, RecursionError):
        return None
    # Only an escape can make one, or text that never was UTF-8.
    if (_SURROGATE_ESCAPE.search(text) or _SURROGATE.search(text)) and _has_surrogate(parsed):
        return None
    return parsed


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


def is_tracker_id(v: object) -> TypeIs[str]:
    """A tracker id: URL-safe, 1 to 64 characters, and not `__proto__`, which JavaScript would
    take for the object's prototype."""
    return isinstance(v, str) and TRACKER_ID_RE.fullmatch(v) is not None and v != "__proto__"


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


def _dict(v: object) -> dict[str, Any]:
    return v if isinstance(v, dict) else {}


# --- programmes and runs in a file (docs/specs/2026-11-17-programmes.md §11.2) ------------------

#: A change's reason and a run's source, in characters.
MAX_REASON = 500
MAX_SOURCE = 100


def is_date(v: object) -> TypeIs[str]:
    """A calendar date written YYYY-MM-DD."""
    if not isinstance(v, str) or not is_week(v):
        return False
    try:
        date.fromisoformat(v)
    except ValueError:
        return False
    return True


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
    `seq` or two sealed days with one date drop it. Missing lists read as empty, missing
    parameters as none, and a missing programme id as null."""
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
        sections, details = _dict(parsed.get("sections")), _dict(parsed.get("details"))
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
    return cast(ImportData, data)


NO_DAYS: Days = [None] * 7


def merge_tracked(existing: SectionData, incoming: SectionData) -> SectionData:
    """Merge without deleting: existing weeks keep their plan, and per week, item and day a
    marked day keeps its mark while an empty one takes the file's. Details merge by item: an
    item with any rows keeps them all, and one with none takes all of the file's. A cleared row
    (`{}`) is the account's own, so an item whose rows are all cleared takes nothing (F6).
    A day's counted sets (K198) go with its mark: a marked day keeps its count, and an empty one
    takes the file's. `counts` is left out when no day has one. Rest days (K218) add up, per
    week and day: a merge never clears one. `rest` is left out when there are none. Day values
    go with their week's plan: an existing week keeps its own, none included, and a week the
    file adds brings the file's. `planDays` is left out when there are none. Returns new
    objects."""
    plans = copy.deepcopy(existing["plans"])
    for week, items in incoming["plans"].items():
        if week not in plans:
            plans[week] = copy.deepcopy(items)
    details = copy.deepcopy(existing["details"])
    for item_id, rows in incoming["details"].items():
        if item_id not in details:
            details[item_id] = copy.deepcopy(rows)
    log: Log = {}
    for week in {**existing["log"], **incoming["log"]}:
        mine = existing["log"].get(week, {})
        theirs = incoming["log"].get(week, {})
        log[week] = {
            i: [
                a if a is not None else b
                for a, b in zip(mine.get(i, NO_DAYS), theirs.get(i, NO_DAYS), strict=True)
            ]
            for i in {**mine, **theirs}
        }
    out: SectionData = {"plans": plans, "log": log, "details": details}
    counts = merge_counts(existing, incoming)
    if counts:
        out["counts"] = counts
    rest = merge_rest(existing, incoming)
    if rest:
        out["rest"] = rest
    plan_days = copy.deepcopy(existing.get("planDays", {}))
    for week, days in incoming.get("planDays", {}).items():
        if week not in existing["plans"]:
            plan_days[week] = copy.deepcopy(days)
    if plan_days:
        out["planDays"] = plan_days
    return out


def merge_rest(existing: SectionData, incoming: SectionData) -> RestLog:
    """The rest days a merge keeps (K218): the account's and the file's, OR-ed per week."""
    mine, theirs = existing.get("rest", {}), incoming.get("rest", {})
    return {w: mine.get(w, 0) | theirs.get(w, 0) for w in {**mine, **theirs}}


def merge_counts(existing: SectionData, incoming: SectionData) -> CountLog:
    """The counted sets a merge keeps (K198): each day's count comes from the side whose mark
    the day keeps, the account's when it has one, else the file's. Rows with no count drop."""
    mine_counts, theirs_counts = existing.get("counts", {}), incoming.get("counts", {})
    out: CountLog = {}
    for week in {**mine_counts, **theirs_counts}:
        mine_log = existing["log"].get(week, {})
        rows: dict[str, Counts] = {}
        for item_id in {**mine_counts.get(week, {}), **theirs_counts.get(week, {})}:
            marks = mine_log.get(item_id, NO_DAYS)
            mine = mine_counts.get(week, {}).get(item_id, NO_COUNTS)
            theirs = theirs_counts.get(week, {}).get(item_id, NO_COUNTS)
            row = [mine[d] if marks[d] is not None else theirs[d] for d in range(7)]
            if any(row):
                rows[item_id] = row
        if rows:
            out[week] = rows
    return out


def merge_summary(existing: SectionData, incoming: SectionData) -> Summary:
    """What a merge would add: weeks that gain a plan, empty days that gain a mark, and items
    that gain details, counted by item rather than by row. An item gains details when it has no
    rows and the file brings a document for it: rows that are all cleared bring nothing to show.
    When the file carries rest days (K218), `rest` counts the days it adds."""
    weeks = sum(1 for w in incoming["plans"] if w not in existing["plans"])
    ticks = 0
    for week, entries in incoming["log"].items():
        for item_id, days in entries.items():
            mine = existing["log"].get(week, {}).get(item_id, NO_DAYS)
            ticks += sum(1 for i, m in enumerate(days) if m is not None and mine[i] is None)
    details = sum(
        1
        for i, rows in incoming["details"].items()
        if i not in existing["details"] and any(rows.values())
    )
    out: Summary = {"weeks": weeks, "ticks": ticks, "details": details}
    if "rest" in incoming:
        had = existing.get("rest", {})
        out["rest"] = sum(
            (days & ~had.get(week, 0)).bit_count() for week, days in incoming["rest"].items()
        )
    return out


def merge_settings(existing: Portable | None, incoming: Portable | None) -> Portable | None:
    """Saved settings win; the file's apply only where none are saved, the rest look and colour
    (K218) and the week view included. The exceptions are My goals and the limits note: each of
    the file's fills a saved one that is empty, and never replaces one that isn't."""
    if existing is None:
        return incoming
    merged = existing
    # A file read without a note has none to give, as in the web app. Settings from before the
    # limits note may lack its key, which reads as empty.
    goals = incoming.get("goals") if incoming is not None else None
    if not existing["goals"] and goals:
        merged = {**merged, "goals": goals}
    limits = incoming.get("limits") if incoming is not None else None
    if not existing.get("limits") and limits:
        merged = {**merged, "limits": limits}
    return merged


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


type Masks = tuple[int, int, int, int, int]


def _mask(days: Days, keep: Callable[[Mark], bool]) -> int:
    return sum(1 << i for i, m in enumerate(days[:7]) if m is not None and keep(m))


def days_to_masks(days: Days) -> Masks:
    """Seven marks as the `ticks` row's 7-bit masks, Monday in bit 0: `days` holds every marked
    day; `partial` and `missed` the days of that kind, and `solid` and `hatch` the days in that
    drawing, all inside `days`."""
    return (
        _mask(days, lambda m: True),
        _mask(days, lambda m: m.startswith("partial")),
        _mask(days, lambda m: m.startswith("missed")),
        _mask(days, lambda m: m.endswith("-solid")),
        _mask(days, lambda m: m.endswith("-hatch")),
    )


def masks_to_days(days: int, partial: int, missed: int, solid: int, hatch: int) -> Days:
    """A `ticks` row's masks as seven marks: a marked day in neither kind's mask is `great`, and
    in neither drawing's mask is the zigzag."""
    out: Days = []
    for i in range(7):
        bit = 1 << i
        if not days & bit:
            out.append(None)
            continue
        kind = "partial" if partial & bit else "missed" if missed & bit else "great"
        drawing = "-solid" if solid & bit else "-hatch" if hatch & bit else ""
        out.append(cast(Mark, kind + drawing))
    return out
