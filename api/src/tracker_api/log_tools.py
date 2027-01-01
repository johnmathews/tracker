"""The MCP tools for trackers, plans, marks, rest days and goals (docs/api.md §3.1)."""

import sqlite3
from datetime import date, timedelta
from typing import Annotated, Literal, TypedDict

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field

from . import api_tokens, edits, insights, order_words
from .config import Config
from .mcp_tools import (
    ADDING,
    READ_ONLY,
    REMOVING,
    SETTING,
    caller,
    dates_of,
    now,
    read_as_caller,
    source,
    write_as_caller,
)
from .shapes import Mark, Weekday
from .types import Section


class WhoAmI(TypedDict):
    email: str
    scope: api_tokens.TokenScope


class TrackerListResult(insights.TrackerList):
    this_week: str
    today: str


class WeekSummaryResult(insights.WeekSummary):
    #: The tracker's id.
    tracker: str
    this_week: str
    today: str


class WeeksResult(insights.Weeks):
    this_week: str
    today: str


class ItemHistoryResult(insights.ItemHistory):
    this_week: str
    today: str


class GoalsResult(insights.Goals):
    """`note` is the "Your goals" note and `limits` the limits note, each "" when there is none."""

    this_week: str
    today: str


class ConsistencyResult(insights.Consistency):
    """`today` is already in insights' result."""

    this_week: str


#: The tracker a tool acts on when it is given none: the account's first strength tracker, the
#: one every tool acted on before trackers were the account's own.
DEFAULT_TRACKER = "exercise"
TRACKER_HELP = (
    "Which tracker: its `id`, or its name in any case, as `list_trackers` gives them. Defaults "
    "to `exercise`, the first Strength tracker."
)
SECTION_HELP = (
    "The old name for `tracker`, kept so older clients keep working: `exercise`, `cardio` or "
    "`diet`. Give `tracker` instead."
)
WEEK_HELP = "The week, as its Monday written YYYY-MM-DD. Defaults to the current week."
COUNT_HELP = "How many weeks back to look, this week included: 1 to 26. Defaults to 8."
TrackerArg = Annotated[str | None, Field(description=TRACKER_HELP)]
SectionArg = Annotated[Section | None, Field(description=SECTION_HELP)]
WeekArg = Annotated[str | None, Field(description=WEEK_HELP)]
#: What each tool that takes a tracker says about the weeks it shows in (spec §2).
SHOWN_HELP = (
    "A tracker shows from the week it was created in up to the week it was deleted from; a "
    "week it doesn't show in is refused."
)
CARRIED_HELP = (
    "A change to a week applies to that week and to the later weeks that carry its plan "
    "forward, as in the app. A week with no plan of its own first gets a copy of the plan it "
    "shows (`copied_from`), so the week it was carried from never changes."
)
UNDO_HELP = (
    "The result has the week's items `before` and `after`, in these words and with their notes, "
    "so a change can be undone by hand. update_item's change counts from a day, `from` in its "
    "result, and its `before` and `after` are the items as they stand that day: to undo it, send "
    "the fields it changed at their `before` values, with `from_date` set to that `from`. A "
    "change from a day also replaces a later change that week to the same field, which that undo "
    "doesn't bring back: `week_summary`'s `changes` shows any before the change."
)
#: update_item's day (W6): the change counts from it, and the days before keep their values.
FROM_DATE_HELP = (
    "The day the change counts from, YYYY-MM-DD, a day of `week`. The fields given that follow "
    "the day (sets, reps, seconds, per_side, weight_kg, distance_km, per_day, times_a_week) take "
    "their new values from it to Sunday, and the days before keep theirs: 15 reps from today, a "
    "Wednesday, leaves Monday's and Tuesday's 12. Monday changes the whole week. Defaults to "
    "today in the current week and to Monday in any other week. A name, group, measure or unit "
    "is the week's whatever the day, and so is the `per_day` of an item whose measure changes. A "
    "note goes to the current week."
)
ItemIdArg = Annotated[str, Field(description="The item's `id`, from `week_summary` or `goals`.")]
SetsArg = Annotated[
    int | None, Field(description="Strength and mobility only: sets, 0 to 20 (0 clears).")
]
#: A cardio session runs up to a day (shapes.MAX_CARDIO_DURATION).
RepsArg = Annotated[
    int | None,
    Field(
        description="Strength and mobility only: reps a set, 0 to 9999, or steps a set for an "
        "item whose `measure` is steps. Giving reps clears `seconds`. A run has none."
    ),
]
#: What an exercise counts (K238-K241), or how a food or a habit is answered (K424).
MeasureArg = Annotated[
    Literal["reps", "time", "steps", "run", "yes", "light", "count"] | None,
    Field(
        description="Not for cardio. On a food or a habit, how a day is answered: `yes` (the "
        "default) is yes or no; `light` is a traffic light, good, in between or bad; `count` is a "
        "number against a target, `per_day`, such as 5 cups of water a day. On a strength or "
        "mobility item, what the exercise counts: `reps` (the default) and `time` (give "
        "`seconds`) are as before; `steps` is reps in every way, sets and per-side included, but "
        "counts steps a set (give them as `reps`), for walking lunges or a bear crawl; `run` has "
        "no sets, reps, seconds or per-side, and setting it clears them: its day counts recovery "
        "days (`mark_day`'s `recovery_days`). Left out, the item keeps its measure."
    ),
]
#: A count's number a day and its unit (K424).
PerDayArg = Annotated[
    int | None,
    Field(
        description="Only for a food or a habit whose `measure` is count: the number that makes a "
        "day good, 1 to 20. A new count has 1 unless it is given."
    ),
]
UnitArg = Annotated[
    str | None,
    Field(
        description="Only for a food or a habit whose `measure` is count: what is counted, a word "
        "such as cups or hours, up to 20 characters. Empty clears it."
    ),
]
SecondsArg = Annotated[
    int | None,
    Field(
        description="Strength and mobility: seconds a set for a timed exercise or a hold, 0 to "
        "3600 (0 clears); giving seconds sets `reps` to 0. Cardio: the whole session's "
        "seconds, 0 to 86400 (1800 is 30 min; 0 clears)."
    ),
]
PerSideArg = Annotated[
    bool | None, Field(description="Strength and mobility only: done on each side.")
]
WeightArg = Annotated[
    float | None,
    Field(
        description="Strength trackers only: weight in kg, 0 to 500 (0 is bodyweight). A "
        "mobility item has no weight."
    ),
]
DistanceArg = Annotated[
    float | None, Field(description="Cardio trackers only: distance in km, 0 to 1000 (0 clears).")
]
TimesArg = Annotated[int | None, Field(description="The goal: times a week, 0 to 7.")]
GroupArg = Annotated[
    str | None,
    Field(
        description="A strength or mobility item's group, up to 40 characters: items with the "
        "same group (case aside) fold together under its name in the week, the way Push Ups, "
        "Sideways and Lizard sit under Push Ups. Joining a group puts the item at the top of "
        "it; a group the week doesn't have yet starts where the item is. On update_item an "
        "empty text takes the item out of its group, to just after it."
    ),
]
#: What the reads of many items say about their notes.
NOTES_CUT = (
    'Notes are cut at 500 characters, ending in "…"; `item_history` gives an item\'s whole note.'
)
#: K85: the app's Daily goal switch, off, takes the daily targets and the met days away.
DAILY_GOAL_OFF = (
    "While Daily goal is off, `daily_target`, each day's `met` and `days_met` are null: there is "
    "no daily target, so say nothing about met days. A cardio tracker has no daily target ever, "
    "so its are always null; that is not Daily goal turned off."
)
NOTE_HELP = (
    "A `note` applies from the current week on, whatever `week` names: later weeks show it "
    "unless they have a note of their own, and earlier weeks keep theirs. Changing it changes "
    "no week's plan. `week_summary`, `weeks` and `goals` give each week's own note, cut at 500 "
    'characters, ending in "…"; `item_history` gives the current week\'s whole note: read it '
    "there before writing a note back."
)
NoteArg = Annotated[
    str | None,
    Field(
        description="The item's note in markdown, up to 20,000 characters, from the current "
        "week on; earlier weeks keep theirs, and empty clears it. It replaces the whole note: "
        "read that with `item_history` first, since the other reads cut it at 500."
    ),
]
#: Recommended days (K415), kept with the note and following its rule.
RecommendedDaysArg = Annotated[
    list[Weekday] | None,
    Field(
        description="The days of the week the item is best done on, each once: mon, tue, wed, "
        "thu, fri, sat or sun. The app colours those days' boxes; they change no goal and no plan. "
        "An activity of a programme with a place in the order is planned by its session instead: "
        "its days say which of the programme's sessions it is in. Leave them out of the `note`, "
        "which shows beside them. From the current week on, as a note; [] clears them."
    ),
]
MARK_HELP = (
    "How the day went: `great` (done), `partial` (done in part) or `missed` (too "
    "difficult), each alone (the zigzag) or with `-solid` or `-hatch`, the drawings the app "
    "offers; null clears the day. Strength, cardio and mobility trackers take any of them. A food "
    "or a habit takes the marks its `measure` has: yes or no takes `great` (yes) and `missed` "
    "(no); `light` takes `great` (good), `partial` (in between) and `missed` (bad); `count` takes "
    "its number in `sets` instead. Always give it. With `sets` or `recovery_days`, send null: the "
    "count sets the mark."
)
#: What the week reads say about rest days (K218, K219).
REST_HELP = (
    "Each day has `rest`: true for a rest day, one the person chose to rest so the body can "
    "recover, which is not a missed day. A day's `met` and `days_met` count marks only; "
    "`consistency` counts a rest day as met."
)
#: What the readers say about which days count (K425).
DONE_HELP = (
    "`done` is the days that count towards the goal, and a day's `count` the items that do. On "
    "strength, cardio and mobility trackers every mark counts, `partial` and `missed` ones too. On "
    "food and habit trackers only a `great` day counts."
)
#: What the reads say about a food's and a habit's measure (K424).
ANSWERS_HELP = (
    "A food's or a habit's `measure` is `light` for a traffic light (great is good, partial in "
    "between, missed bad) or `count` for a number a day, with `per_day`, the number that makes the "
    "day great, and `unit`, what is counted, when it has one. Without `measure` it is yes or no "
    "(great is yes, missed is no)."
)
#: What the readers say about counted sets (K198) and a count's numbers (K424).
COUNTS_HELP = (
    "An item whose sets were counted has `counts`: the sets done each day, Monday first, 0 for a "
    "day without a count. An exercise's `measure` is `steps` when its reps are steps, and `run` "
    "for a run, which has `recovery_days` instead of `counts`: the days of recovery the run "
    "needs, 0 (an easy run) to 3, Monday first, null for a day without. A food or a habit that "
    f"is a count has its number each day in `counts`, such as cups. {ANSWERS_HELP} {DONE_HELP}"
)
#: What the reads of a week say about an item's amounts and a plan changed mid-week (W5, D7).
AMOUNTS_HELP = (
    "Each item has its amounts as they stand on the week's last day, each only when it has one: "
    "an exercise's `sets`, then `seconds` (a set's) for a timed exercise or a hold, `steps` for "
    "one whose `measure` is steps (a set's; `update_item` takes them as `reps`) or else `reps`, "
    "then `per_side` and `weight_kg` (a run has only its weight); a cardio item's `seconds` (the "
    "whole session's) and `distance_km`; a count's `per_day`. A plan can change during the week "
    "from a chosen day, and the earlier days keep their own values: then the item has `changes`, "
    "each stretch of days in a row, `from` and `to` (dates), with the values that change, such "
    "as `reps` 12 from Monday to Tuesday and 15 from Wednesday to Sunday. A stretch's `target` "
    "is the times-a-week goal those days count at, and the item's `target` is the week's, their "
    "sum over 7, rounded up. A week whose values hold all week has no `changes`."
)
#: What the week reads say about the days an item is for (K415, and the order's spec §8).
DAYS_HELP = (
    "An item's `recommended_days` are the days it is best done on. An activity of a programme in "
    "the order the programmes take turns in (`list_programmes`) also has `planned_days`: the days "
    "of that week the order plans it, past and to come, [] for none. Go by those when it has them."
)
SETS_HELP = (
    "How many sets were done that day, 1 to 20 (K198), for a strength or mobility item "
    "with 1 or more sets in that week's plan, steps included, and never a run. For a food or a "
    "habit whose `measure` is count, the day's number, such as 3 cups. It sets the mark: "
    "`great-solid` once the count reaches the item's sets or `per_day`, `partial-solid` below "
    "them. A `mark` sent beside it must be that mark. Left out, the day keeps no count."
)
RECOVERY_HELP = (
    "A run's days of recovery after that day's run, 0 (an easy run) to 3 (K238-K241). Only for "
    "an item whose `measure` is run. The day is then marked `great-solid`, whatever the number. "
    "Left out, the day keeps no count."
)
DailyArg = Annotated[int | None, Field(description="1 to 8. Left as it is when not given.")]
#: What the instructions and each tool say a tracker is.
TRACKERS_HELP = (
    "The person keeps their own trackers, each with an id, a name and a kind: `strength` "
    "(exercises with sets, reps, seconds or steps, and weight; or a run), `cardio` (sessions "
    "with a time and a distance, and no daily target), `food` (foods eaten), `mobility` "
    "(stretches and holds with sets, reps, seconds or steps, and no weight; or a run) or `habit` "
    "(sleep, reading and the like). A run counts the days of recovery it needs, not sets. A food "
    "or a habit is yes or no, a traffic light, or a count such as 5 cups a day. Call "
    "`list_trackers` to see them."
)
PROGRAMME_TRACKER_HELP = (
    "A programme tracker's items are refused: its plan comes from its programme, so change it "
    "with `change_programme`."
)


def _ref(tracker: str | None, section: Section | None) -> str:
    """The tracker a call names: `tracker`, or `section`, its old name, or the default. Both
    given must agree."""
    if tracker is not None and section is not None and tracker != section:
        raise ToolError("tracker: give tracker or section, not both")
    if tracker is not None:
        return tracker
    return section if section is not None else DEFAULT_TRACKER


def add_log_reads(server: MCPServer, config: Config) -> None:
    """The tools that read trackers, weeks and goals."""

    @server.tool(
        title="Who am I",
        description="The account this token acts as, and its scope (read or write). Call it to "
        "check the connection.",
        annotations=READ_ONLY,
    )
    def whoami() -> WhoAmI:
        user = caller()
        return {"email": user.username, "scope": user.scope}

    @server.tool(
        title="List trackers",
        description=f"{TRACKERS_HELP} Gives every tracker, deleted ones too, in the week's order: "
        "its `id`, `name`, `kind` and `daily_target` (how many items a day make a met day), the "
        "week it starts in (`start_week`, null for the first three) and the week it was deleted "
        "from (`end_week`, null while it is live), and whether this week shows it "
        "(`shows_this_week`). A deleted tracker's earlier weeks can still be read and changed. "
        f"{DAILY_GOAL_OFF} Call it first to learn the ids the other tools take.",
        annotations=READ_ONLY,
    )
    def list_trackers() -> TrackerListResult:
        today = config.today()
        return {**read_as_caller(config, insights.trackers, today), **dates_of(today)}

    @server.tool(
        title="Week summary",
        description="How one week of one tracker went: each item's marks against its "
        "times-a-week goal, which goals were met, and which days met the daily target, as the "
        f"app shows that week. {AMOUNTS_HELP} {COUNTS_HELP} {DAYS_HELP} {REST_HELP} "
        f"{DAILY_GOAL_OFF} Call it "
        "to answer 'how is my training going this week'. A week "
        "with no plan of its own shows the plan it carries forward (`plan_week`), or the "
        "defaults (`plan_week` is null; only the first Strength and Food trackers have any). "
        f"{SHOWN_HELP} The result also has `this_week` and `today`, the account's current week "
        f"and date. {NOTES_CUT}",
        annotations=READ_ONLY,
    )
    def week_summary(
        tracker: TrackerArg = None,
        week: WeekArg = None,
        section: SectionArg = None,
    ) -> WeekSummaryResult:
        today = config.today()
        shown = week or insights.monday_of(today).isoformat()
        ref = _ref(tracker, section)

        def read(c: sqlite3.Connection, uid: int, today: date) -> tuple[str, insights.WeekSummary]:
            found = insights.tracker_of(c, uid, ref)
            order = order_words.order_planning(c, uid, found["id"], now(config))
            return found["id"], insights.week_summary(c, uid, found["id"], shown, today, order)

        tracker_id, out = read_as_caller(config, read, today)
        return {**out, "tracker": tracker_id, **dates_of(today)}

    @server.tool(
        title="Weeks",
        description="Several weeks of one tracker side by side, oldest first, each shaped like "
        "`week_summary`: call it to compare weeks or see a trend over a month or two. At most 26 "
        "weeks. Defaults to the last 4 weeks ending this week. Weeks the tracker doesn't show in "
        f"are left out. {AMOUNTS_HELP} {ANSWERS_HELP} {DONE_HELP} {DAYS_HELP} {REST_HELP} "
        f"{NOTES_CUT}",
        annotations=READ_ONLY,
    )
    def weeks(
        tracker: TrackerArg = None,
        start: Annotated[
            str | None,
            Field(
                description="The first week, as its Monday YYYY-MM-DD. Defaults to 3 weeks "
                "before `end`."
            ),
        ] = None,
        end: Annotated[
            str | None,
            Field(
                description="The last week, as its Monday YYYY-MM-DD. Defaults to the current week."
            ),
        ] = None,
        section: SectionArg = None,
    ) -> WeeksResult:
        today = config.today()
        this_week = insights.monday_of(today).isoformat()
        last = end or this_week
        ref = _ref(tracker, section)

        def read(c: sqlite3.Connection, uid: int, today: date) -> insights.Weeks:
            # Three weeks before `end`. When `end` is no Monday the reader refuses it by name, so
            # `start` then falls back to a valid week and does not hide that.
            first = (
                start
                or (
                    date.fromisoformat(last if insights.is_monday(last) else this_week)
                    - timedelta(weeks=3)
                ).isoformat()
            )
            found = insights.tracker_of(c, uid, ref)["id"]
            order = order_words.order_planning(c, uid, found, now(config))
            return insights.weeks(c, uid, found, first, last, today, order)

        return {**read_as_caller(config, read, today), **dates_of(today)}

    @server.tool(
        title="Item history",
        description="One item of one tracker over the last weeks: its goal, amounts and marks "
        "in each week that shows it, and whether the goal was met. Call it for 'how are my squats "
        "going' or 'when did I go up to 15 reps'. Get `item_id` from `week_summary` or `goals`. "
        "Weeks that do not show the item, or not the tracker, have `in_plan` false and no "
        f"amounts. {AMOUNTS_HELP} {COUNTS_HELP} {DAYS_HELP} Both are the current week's. "
        "`notes` is the item's whole note in the current week, uncut (up to 20,000 characters), "
        "where the other reads cut it at 500: read it here before writing a note back.",
        annotations=READ_ONLY,
    )
    def item_history(
        item_id: Annotated[str, Field(description="The item's `id`, from `goals` or a week.")],
        tracker: TrackerArg = None,
        weeks: Annotated[int, Field(description=COUNT_HELP)] = 8,
        section: SectionArg = None,
    ) -> ItemHistoryResult:
        ref = _ref(tracker, section)
        today = config.today()

        def read(c: sqlite3.Connection, uid: int, today: date) -> insights.ItemHistory:
            found = insights.tracker_of(c, uid, ref)["id"]
            order = order_words.order_planning(c, uid, found, now(config))
            return insights.item_history(c, uid, found, item_id, weeks, today, order)

        return {**read_as_caller(config, read, today), **dates_of(today)}

    @server.tool(
        title="Goals",
        description="What this week asks for, per tracker this week shows (`trackers`, in the "
        "week's order): each tracker's `id`, `name`, `kind` and `daily_target`, and its items "
        "with their times-a-week goals (a cardio item with its `seconds` and `distance_km`, a food "
        f"or a habit with its measure). {ANSWERS_HELP} An "
        "item's goal is this week's: when it changes during the week, it counts each day's goal, "
        "their sum over 7, rounded up. An exercise's sets, reps and weight are in `week_summary`. "
        "Then `daily_goal`, the 'Your goals' note (`note`) and the limits note (`limits`: what the "
        "person has to work around, such as injuries, equipment, time or food), each in the "
        "person's own words and '' when there is none. While Daily goal is off, `daily_goal` is "
        "false and every daily target is null: say nothing about a number a day or met days. "
        "Call it for 'what are my goals' or before comparing progress with them. Always this "
        f"week's plan. A cardio tracker has no daily target. {DAYS_HELP} {NOTES_CUT}",
        annotations=READ_ONLY,
    )
    def goals() -> GoalsResult:
        today = config.today()

        def read(c: sqlite3.Connection, uid: int, today: date) -> insights.Goals:
            return insights.goals(c, uid, today, order_words.read_order(c, uid, now(config)))

        return {**read_as_caller(config, read, today), **dates_of(today)}

    @server.tool(
        title="Consistency",
        description="How steady one tracker has been: the share of days that met the daily "
        "target, the share of weekly goals met in finished weeks, and the current streaks (for a "
        "tracker that was deleted, the streaks it had when its last week ended). "
        "While Daily goal is off, and always for a cardio tracker, the daily target and every "
        "met-day field are null. Call it for 'am I consistent' or 'how long a streak do I "
        "have'. Counts the last weeks, this week included, up to today; weeks the tracker "
        "doesn't show in don't count. A rest day, one the person chose to rest, counts as met in "
        "`days_met`, `met_day_rate` and `met_day_streak`, so it keeps the run of met days going; "
        "today's counts at once. `rest_days` counts the rest days up to today, with or without a "
        "daily target.",
        annotations=READ_ONLY,
    )
    def consistency(
        tracker: TrackerArg = None,
        weeks: Annotated[int, Field(description=COUNT_HELP)] = 8,
        section: SectionArg = None,
    ) -> ConsistencyResult:
        ref = _ref(tracker, section)
        today = config.today()
        out = read_as_caller(
            config, lambda c, uid, today: insights.consistency(c, uid, ref, weeks, today), today
        )
        return {**out, **dates_of(today)}


def add_log_writes(server: MCPServer, config: Config) -> None:
    """Plans, marks, rest days and daily goals. Each needs a write token, and changes one thing as
    the app would."""

    @server.tool(
        title="Add item",
        description="Add an item to the top of a week's plan in one tracker, with a new id: an "
        "exercise to "
        "a strength or mobility tracker, a session to a cardio tracker, a food to a food "
        "tracker, a habit to a habit tracker. An exercise counts reps, seconds or steps "
        "(`measure`), or is a run, which has no sets, reps or seconds; a mobility item has no "
        "weight. A cardio item has `seconds` (the whole session), `distance_km`, either, both or "
        "neither. A food or a habit is yes or no unless `measure` makes it a traffic light "
        "(`light`) or a `count`, which has `per_day` and `unit`. A new item's goal is 3 times a "
        "week, and a new habit's 7, unless `times_a_week` is given. An exercise given a `group` "
        "the week has goes to the "
        f"top of that group instead. {SHOWN_HELP} {CARRIED_HELP} {NOTE_HELP} {UNDO_HELP} "
        f"{PROGRAMME_TRACKER_HELP} Needs a write token.",
        annotations=ADDING,
    )
    def add_item(
        name: Annotated[str, Field(description="The name, up to 80 characters.")],
        tracker: TrackerArg = None,
        week: WeekArg = None,
        measure: MeasureArg = None,
        sets: SetsArg = None,
        reps: RepsArg = None,
        seconds: SecondsArg = None,
        per_side: PerSideArg = None,
        weight_kg: WeightArg = None,
        distance_km: DistanceArg = None,
        per_day: PerDayArg = None,
        unit: UnitArg = None,
        times_a_week: TimesArg = None,
        group: GroupArg = None,
        note: NoteArg = None,
        recommended_days: RecommendedDaysArg = None,
        section: SectionArg = None,
    ) -> edits.PlanEdit:
        fields = {
            "name": name,
            "measure": measure,
            "sets": sets,
            "reps": reps,
            "seconds": seconds,
            "per_side": per_side,
            "weight_kg": weight_kg,
            "distance_km": distance_km,
            "per_day": per_day,
            "unit": unit,
            "times_a_week": times_a_week,
            "group": group,
            "note": note,
            "recommended_days": recommended_days,
        }
        ref, target = _ref(tracker, section), week or config.this_week()
        return write_as_caller(
            config, lambda c, uid: edits.add_item(c, config, uid, ref, target, fields)
        )

    @server.tool(
        title="Update item",
        description="Change one item in a week's plan: only the fields given change, and the "
        "item keeps its id and its marks. Use it to rename an item, change its goal "
        "(`times_a_week`), an exercise's measure, sets, reps, weight or group, a cardio item's "
        "seconds or distance, a food's or a habit's measure, number a day or unit, its note or its "
        "recommended days. A new measure keeps the item's marks. A change to an amount or the "
        "goal counts from a day "
        "(`from_date`), today by default in the current week: the days before it keep their "
        "values, as the reads' `changes` show, and `week_goal` in the result counts each day's "
        f"goal. {SHOWN_HELP} {CARRIED_HELP} "
        f"{NOTE_HELP} A note alone copies no week. {UNDO_HELP} {PROGRAMME_TRACKER_HELP} A note "
        "or `recommended_days` alone is still taken there, since neither changes a plan. "
        "Needs a write token.",
        annotations=SETTING,
    )
    def update_item(
        item_id: ItemIdArg,
        tracker: TrackerArg = None,
        week: WeekArg = None,
        from_date: Annotated[str | None, Field(description=FROM_DATE_HELP)] = None,
        name: Annotated[str | None, Field(description="A new name, up to 80 characters.")] = None,
        measure: MeasureArg = None,
        sets: SetsArg = None,
        reps: RepsArg = None,
        seconds: SecondsArg = None,
        per_side: PerSideArg = None,
        weight_kg: WeightArg = None,
        distance_km: DistanceArg = None,
        per_day: PerDayArg = None,
        unit: UnitArg = None,
        times_a_week: TimesArg = None,
        group: GroupArg = None,
        note: NoteArg = None,
        recommended_days: RecommendedDaysArg = None,
        section: SectionArg = None,
    ) -> edits.ItemUpdate:
        fields = {
            "name": name,
            "measure": measure,
            "sets": sets,
            "reps": reps,
            "seconds": seconds,
            "per_side": per_side,
            "weight_kg": weight_kg,
            "distance_km": distance_km,
            "per_day": per_day,
            "unit": unit,
            "times_a_week": times_a_week,
            "group": group,
            "note": note,
            "recommended_days": recommended_days,
        }
        ref, target = _ref(tracker, section), week or config.this_week()
        return write_as_caller(
            config,
            lambda c, uid: edits.update_item(
                c, config, uid, ref, target, item_id, fields, from_day=from_date
            ),
        )

    @server.tool(
        title="Remove item",
        description="Take one item out of a week's plan. Its marks stay stored but no longer "
        f"count, as in the app; adding it back gives it a new id. {SHOWN_HELP} {CARRIED_HELP} "
        f"`item` in the result is the removed item. {PROGRAMME_TRACKER_HELP} Needs a write "
        "token.",
        annotations=REMOVING,
    )
    def remove_item(
        item_id: ItemIdArg,
        tracker: TrackerArg = None,
        week: WeekArg = None,
        section: SectionArg = None,
    ) -> edits.PlanEdit:
        ref, target = _ref(tracker, section), week or config.this_week()
        return write_as_caller(
            config, lambda c, uid: edits.remove_item(c, config, uid, ref, target, item_id)
        )

    @server.tool(
        title="Mark day",
        description="Mark how one item went on one date, or clear the day. The item must be in "
        "that date's week, and the week must show the tracker. Marking a week with no plan of "
        "its own first gives it a copy of the plan it shows, as a tick in the app does, so "
        "later edits to the earlier week no longer reach it; later weeks that carry it forward "
        "follow it. The result has the day's mark `before` and `after`. On a programme tracker "
        "only today and yesterday can be marked: an earlier day is locked, and yesterday's mark "
        "is recorded as late (`late`, in the result only there). On a strength or mobility "
        "item with 1 or more sets that week, `sets` records how many sets were done; the mark "
        "then follows from it, and the result's `counts` has the week's counted sets. A food or a "
        "habit that is a count takes its number the same way, in `sets`. On a run, "
        "`recovery_days` records the days of recovery it needs, 0 to 3, instead; the day is "
        "then `great-solid`, and the result has the week's `recovery_days`. Needs a write token.",
        annotations=SETTING,
    )
    def mark_day(
        item_id: ItemIdArg,
        mark: Annotated[Mark | None, Field(description=MARK_HELP)],
        tracker: TrackerArg = None,
        date: Annotated[
            str | None, Field(description="The day, YYYY-MM-DD. Defaults to today.")
        ] = None,
        section: SectionArg = None,
        sets: Annotated[int | None, Field(description=SETS_HELP)] = None,
        recovery_days: Annotated[int | None, Field(description=RECOVERY_HELP)] = None,
    ) -> edits.MarkEdit:
        ref = _ref(tracker, section)

        def write(c: sqlite3.Connection, uid: int) -> edits.MarkEdit:
            day = config.today() if date is None else edits.parse_date(date)
            return edits.mark_day(
                c,
                config,
                uid,
                ref,
                day,
                item_id,
                mark,
                source=who,
                sets=sets,
                recovery=recovery_days,
            )

        who = source()

        return write_as_caller(config, write)

    @server.tool(
        title="Set rest day",
        description="Make one date a rest day in one tracker, or clear it with `rest` false: a "
        "day the person chose to rest so the body can recover, which is not a missed day. A rest "
        "day counts as met in `consistency` and keeps the run of met days going; marks on it "
        "still count as on any day. The date's week must show the tracker. It never changes a "
        "week's plan. A later date can be set, to plan a rest day ahead. On a programme tracker "
        "only today and yesterday can be set or cleared: an earlier day is locked. The result "
        "has the day's `before` and `after`, and the week's `rest`, Monday first. The same call "
        "again changes nothing. Needs a write token.",
        annotations=SETTING,
    )
    def set_rest_day(
        rest: Annotated[bool, Field(description="true makes the day a rest day; false clears it.")],
        tracker: TrackerArg = None,
        date: Annotated[
            str | None, Field(description="The day, YYYY-MM-DD. Defaults to today.")
        ] = None,
    ) -> edits.RestEdit:
        ref = _ref(tracker, None)

        def write(c: sqlite3.Connection, uid: int) -> edits.RestEdit:
            day = config.today() if date is None else edits.parse_date(date)
            return edits.set_rest_day(c, config, uid, ref, day, rest)

        return write_as_caller(config, write)

    @server.tool(
        title="Set daily targets",
        description="Set how many items a day make a day count as met, for one strength, food, "
        "mobility or habit tracker: give `tracker` and `daily_target`, 1 to 8. The older form "
        "still works: `exercises_a_day` sets the `exercise` tracker's and `foods_a_day` the "
        "`diet` tracker's. The result has each target `before` and `after`, and `daily_goal`. "
        "While Daily goal is off (`daily_goal` false) the numbers are saved but count only once "
        "it is back on, which only the app can do. A cardio tracker has no daily target. Needs a "
        "write token.",
        annotations=SETTING,
    )
    def set_daily_targets(
        tracker: Annotated[
            str | None,
            Field(
                description="Which tracker: its `id`, or its name in any case, as "
                "`list_trackers` gives them. Give `daily_target` with it."
            ),
        ] = None,
        daily_target: DailyArg = None,
        exercises_a_day: Annotated[
            int | None,
            Field(description="The older form: the `exercise` tracker's daily target, 1 to 8."),
        ] = None,
        foods_a_day: Annotated[
            int | None,
            Field(description="The older form: the `diet` tracker's daily target, 1 to 8."),
        ] = None,
    ) -> edits.TargetsEdit:
        if (tracker is None) != (daily_target is None):
            missing = "daily_target" if daily_target is None else "tracker"
            raise ToolError(f"{missing}: give tracker and daily_target together")
        return write_as_caller(
            config,
            lambda c, uid: edits.set_daily_targets(
                c,
                uid,
                None if tracker is None else {tracker: daily_target},
                exercises_a_day=exercises_a_day,
                foods_a_day=foods_a_day,
            ),
        )
