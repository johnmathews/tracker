"""The MCP tools for programmes (docs/specs/2026-11-17-programmes.md §11.3).

They let an agent write a programme in the `tracker-programme/1` format, save it to the library,
start it, change it, end it, restart it and re-open it, and arrange the order the programmes take
turns in (docs/specs/2027-01-01-programme-order.md §8). A change, an end, a restart, a re-open and
an order each preview first, and apply only when they come back with `confirm` and the preview's
`rev` (P2). Every change and every mark on a programme tracker records the connection as its source
(P5)."""

import logging
import sqlite3
from collections.abc import Mapping, Sequence
from datetime import date, timedelta
from typing import Annotated, Any, NotRequired, TypedDict

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field

from . import (
    edits,
    insights,
    order_store,
    order_words,
    programme_library,
    run_changes,
    run_store,
    store,
    tracker_store,
)
from .config import Config
from .mcp_tools import (
    ADDING,
    READ_ONLY,
    REPLACING,
    SETTING,
    dates_of,
    how_many,
    now,
    read_as_caller,
    source,
    write_as_caller,
)
from .programme import FORMAT, ProgrammeError, ProgrammeInvalid, programme_schema
from .programme_replay import CHANGE_KEYS, CHANGE_TYPES
from .shapes import Tracker

log = logging.getLogger(__name__)


class ChangeType(TypedDict):
    type: str
    #: The keys the change takes besides `type`.
    keys: list[str]
    does: str


class ProgrammeFormat(TypedDict):
    format: str
    #: The format's JSON Schema (draft 2020-12), as `GET /api/programme.schema.json` serves it.
    schema: dict[str, Any]
    example: dict[str, Any]
    changes: list[ChangeType]
    notes: list[str]


class RunListed(TypedDict):
    """A run as the state lists it, with its tracker's id and name."""

    tracker: str
    trackerName: str
    programmeId: str | None
    #: The programme's name.
    name: str
    status: str
    week: int | None
    weeks: int
    start: str
    end: str | None
    pausedUntil: str | None
    #: A paused run's first paused day and its reason.
    pausedSince: str | None
    pauseReason: str | None
    rev: str


class ProgrammeList(TypedDict):
    programmes: list[programme_library.ProgrammeSummary]
    runs: list[RunListed]
    #: The order of the programmes, its seven places from today's; None when there is none, or it
    #: can't be read.
    order: list[order_words.PlaceListed] | None
    this_week: str
    today: str


class ProgrammeRead(TypedDict):
    """One of the two, the other None."""

    programme: programme_library.ProgrammeRecord | None
    #: As `GET /api/runs/{tracker}` gives it, its grid from this week on; its `work` keeps
    #: every week.
    run: dict[str, Any] | None


class ProgrammeSaved(TypedDict):
    programme: programme_library.ProgrammeRecord


class SharedRead(TypedDict):
    """The shared library's summaries, or one shared programme with its document; the other
    None."""

    programmes: list[programme_library.SharedSummary] | None
    programme: programme_library.SharedRecord | None


class ProgrammeStarted(TypedDict):
    tracker: Tracker
    run: dict[str, Any]


class ProgrammeChange(TypedDict):
    """A preview (`preview` true), or the change applied. `stale` says a confirm came with a rev
    that isn't this change's preview on the run as it is, so this is a fresh preview of the change
    sent and nothing changed. `message` says what to do next."""

    preview: bool
    stale: bool
    message: str
    #: The log entry: a preview's as it would be, or the applied one.
    change: dict[str, Any]
    #: A preview's: the rev that confirms this change alone, each cell before and after, the
    #: hand-edits that block it, the activities that end short, and the change it undoes or item
    #: it deletes.
    rev: NotRequired[str]
    cells: NotRequired[list[dict[str, Any]]]
    blocking: NotRequired[list[dict[str, Any]]]
    endsShort: NotRequired[list[dict[str, Any]]]
    undoes: NotRequired[int | None]
    deletes: NotRequired[str | None]
    #: An applied change's run, as `get_programme` gives it.
    run: NotRequired[dict[str, Any]]


class ProgrammeEnd(TypedDict):
    """End programme previewed (`preview` true), or the run ended. `stale` says a confirm came
    with a rev that isn't this end's preview on the run as it is, so this is a fresh preview and
    nothing changed. `message` says what the end does and what to do next."""

    preview: bool
    stale: bool
    message: str
    #: A preview's: the rev that confirms this end alone, and the end: `{from, reason,
    #: lastWeek}`, the Monday of the last week the tracker shows (null for none).
    rev: NotRequired[str]
    end: NotRequired[dict[str, Any]]
    #: An ended run's tracker, with its `endWeek`, and the run, as `get_programme` gives it.
    tracker: NotRequired[Tracker]
    run: NotRequired[dict[str, Any]]


class ProgrammeRestart(TypedDict):
    """A restart previewed (`preview` true), or the new run started. `stale` says a confirm came
    with a rev that isn't this restart's preview as things are now, so this is a fresh preview and
    nothing changed. `message` says what the restart does and what to do next."""

    preview: bool
    stale: bool
    message: str
    #: A preview's: the rev that confirms this restart alone, and the restart: `{name, start,
    #: firstWeek: {from, to}, weeks, end, oldEndsFrom}`, `oldEndsFrom` null when the old run has
    #: ended by the start.
    rev: NotRequired[str]
    restart: NotRequired[dict[str, Any]]
    #: A restart's new tracker and its run, as `get_programme` gives it, and the old tracker.
    tracker: NotRequired[Tracker]
    run: NotRequired[dict[str, Any]]
    old: NotRequired[Tracker]


class ProgrammeReopen(TypedDict):
    """A re-open previewed (`preview` true), or the run re-opened. `stale` says a confirm came
    with a rev that isn't this re-open's preview on the run as it is, so this is a fresh preview
    and nothing changed. `message` says what the re-open does and what to do next."""

    preview: bool
    stale: bool
    message: str
    #: A preview's: the rev that confirms this re-open alone, and the re-open: `{from, reason,
    #: week, paused: {from, to} | null, end, lastWeek}`.
    rev: NotRequired[str]
    reopen: NotRequired[dict[str, Any]]
    #: A re-opened run's tracker, with its `endWeek`, and the run, as `get_programme` gives it.
    tracker: NotRequired[Tracker]
    run: NotRequired[dict[str, Any]]


class ProgrammeOrderSet(TypedDict):
    """An order previewed (`preview` true), or saved. `stale` says a confirm came with a rev that
    isn't these places' preview on the order as it is, so this is a fresh preview and nothing
    changed. `message` says what the order does and what to do next."""

    preview: bool
    stale: bool
    message: str
    #: A preview's: the rev that confirms these places alone.
    rev: NotRequired[str]
    #: The seven places from today's, as `list_programmes` gives them.
    order: list[order_words.PlaceListed]


#: What the instructions say about programmes (programmes spec §11.3).
PROGRAMMES_HELP = (
    "A programme is a plan of several weeks, written as a JSON document: call "
    "`programme_format` for its schema and a worked example, write the document, and send it to "
    "`save_programme`, which checks it, lists every problem to fix, and adds it to the person's "
    "library. `start_programme` starts it as a tracker of its own. A programme tracker's plan "
    "comes from its programme: change it with `change_programme`, which shows a preview before "
    "anything changes, never with `add_item`, `update_item` or `remove_item`. End a run early "
    "with `end_programme`, which previews the end first. `restart_programme` starts a run again "
    "from week 1 as a new tracker, after a preview too, and `reopen_programme` carries on a run "
    "End programme stopped, where it stopped. The programmes can take turns through seven "
    "repeating places, the order: `list_programmes` gives it, and `set_programme_order` arranges "
    "it, after a preview. A programme's days before today are locked, and its marks "
    "stay open for today and yesterday. `list_shared_programmes` lists the shared library, "
    "programmes anyone with an account can copy, and `copy_programme` copies one into the "
    "person's library, to adjust with `save_programme` and start like any other."
)
#: The worked example `programme_format` gives: the spec's §3.1 document with walking lunges
#: that count steps and a run added (K238-K241), the same as
#: fixtures/programmes/valid/format-example.json, kept here so the package needs no repo file.
EXAMPLE: dict[str, Any] = {
    "format": FORMAT,
    "name": "Beginner 5\u00d75",
    "description": "Three full-body sessions a week, adding weight each week, with walking "
    "lunges and two runs.",
    "kind": "strength",
    "weeks": 8,
    "dailyTarget": 2,
    "params": {
        "squat": {"label": "Squat start", "unit": "kg", "default": 40},
        "rate": {"label": "Weekly increase", "unit": "%", "default": 5},
    },
    "activities": [
        {
            "key": "squat",
            "name": "Back squat",
            "notes": "Belt from week 5.",
            "recommendedDays": ["mon", "wed", "fri"],
            "target": 3,
            "sets": 5,
            "reps": 5,
            "weight": {"start": "$squat", "rate": "$rate", "step": 2.5},
        },
        {
            "key": "plank",
            "name": "Plank",
            "target": 3,
            "sets": 3,
            "duration": {"start": 30, "add": 5, "every": 2, "max": 90},
        },
        {
            "key": "lunges",
            "name": "Walking lunges",
            "target": 2,
            "measure": "steps",
            "perSide": True,
            "sets": 3,
            "reps": {"start": 10, "add": 2, "every": 2},
        },
        {
            "key": "park-run",
            "name": "Park run",
            "notes": "Mark the days of recovery it needs: 0 for an easy run.",
            "target": 2,
            "measure": "run",
        },
    ],
    "overrides": [
        {
            "weeks": [4, 8],
            "label": "Deload",
            "activities": {"*": {"sets": 3, "weight": {"scale": 0.9}}},
        }
    ],
}
#: What each type of change does (programmes spec §7; `programme_replay`'s docstring).
CHANGES_DO: dict[str, str] = {
    "pause-programme": "Pauses the whole programme from the day: for `weeks` weeks (1 to 52), or "
    "until a resume-programme when `weeks` is left out.",
    "resume-programme": "Restarts a paused programme at the week it paused on (`at`: "
    '"paused", the default) or the week after ("next").',
    "go-to-week": "Moves the programme to programme week `week` from the day: back, to repeat "
    "weeks, or on, to skip them. A paused activity stays where it is.",
    "pause-activity": "Pauses one activity (`activity`, its key) for `weeks` weeks, or until "
    "resumed. The others carry on, and it resumes where it stopped.",
    "resume-activity": "Restarts a paused activity where it stopped. `values`, such as "
    '{"weight": 70}, sets new values as it comes back.',
    "add-activity": "Adds an activity (`activity`), written as the format writes one, with a key "
    "the programme doesn't have. It starts at its own week 1.",
    "end-activity": "Ends one activity from the day. Past days keep it; one with no past days is "
    "deleted outright.",
    "set-value": "Sets one field (`field`: target, sets, reps, duration, weight or distance) to "
    "`value` from the day on, keeping its increase: from 10 kg to 12.5 kg. The weeks after "
    "continue from the new value.",
    "set-increase": "Sets a progression's increase from the next programme week: `add`, a fixed "
    "amount, or `rate`, a percent a week. It continues from the value shown this week.",
    "set-parameter": "Sets a parameter (`param`, its key) to `value` for every field that uses "
    "it, as set-value or set-increase would.",
    "edit-week": "Sets one field for one programme week only (`week`): a hand-edit. Later "
    "changes keep it, and their previews say so. Setting target to 0 makes the week a rest: "
    "the activity's progression stops that week and picks up at the setting before it.",
    "undo": "Reverses an earlier change (`change`, its `seq` in the log) whose effect starts "
    "today or later.",
}
#: How a programme is written, saved, started and changed, for `programme_format`.
FORMAT_NOTES = [
    "Write a document that follows `schema`; `example` is a valid one. Each numeric field is a "
    'number, a parameter ("$squat"), or a progression with `start` and `add` or `rate`.',
    'A strength or mobility activity may have a `measure`, which holds for every week: "steps" '
    'counts its reps as steps (walking lunges, a bear crawl), and "run" is a run, with only '
    "`target` and `weight`: no sets, reps, duration or perSide. Its marked days count the days "
    "of recovery it needs. Left out, an activity counts reps, or time with a duration.",
    "An activity may have `recommendedDays`, the days of the week it is best done on, such as "
    '["wed", "sat"]. The week colours those days\' boxes; any day still counts. In the order the '
    "programmes take turns in, the days most activities share are the programme's sessions. With "
    "Mon and Thu shared, an activity on Mon alone is in the first session, and one with any other "
    "day stays out of the order. Leave the days out of the activity's `notes`: its page "
    'shows them beside the notes, so "Mon and Thu." there says them twice.',
    "An override is an exception week. Its values replace the computed ones for the weeks it "
    "names, and the week after carries on as if it hadn't happened, as after a deload. A target "
    "of 0 is a rest: the activity has no sessions that week, its progression stops, and the week "
    "after picks up at the setting before the rest. A back squat from 40 kg at 2.5 kg a week, "
    "with a rest in week 4, runs 40, 42.5, 45, rest, 45, 47.5, 50. An edit-week that sets "
    "target to 0 is a rest too.",
    "save_programme checks a document and gives every problem with its path; fix them all and "
    "send the whole document again. With `programme` and `rev` it replaces that programme.",
    "start_programme starts a library programme as a new tracker, from a date today or later, "
    "with values for its parameters. The run keeps its own copy of the document.",
    "change_programme takes one change, below, from a day today or later. It previews first: "
    "show the person what the change does, then send the same change with confirm true and "
    "the preview's rev.",
    "set-value, set-increase, set-parameter and resume-activity also take `dropHandEdits`: the "
    "seqs of the hand-edits a preview says block it, dropped with the change.",
    "end_programme ends a run from a day today or later, keeping its marks, weeks and log. It "
    "previews first too: show the person, then send the same call with confirm true and the "
    "preview's rev.",
    "restart_programme starts a run again from week 1 as a new tracker, from the run's own copy "
    "of the programme, ending the old run from that day if it is still going. It previews first "
    "too.",
    "reopen_programme carries on a run End programme stopped part way, at the programme week it "
    "stopped in: the days from the end count as a pause. It previews first too.",
    "Days before today are locked: no change reaches them. Marks stay open for today and "
    "yesterday, and yesterday's is recorded as late.",
]

#: What each tool that gives the order says about it.
ORDER_HELP = (
    "The order is seven places that repeat, today's first, each with its `place` (a programme's "
    "tracker by name, or `rest`), its `tracker` id, its session's `activities`, whether it is a "
    "`rest` (a programme that is paused or has ended rests too), and the `day` and `date` it "
    "comes next if each session is done on its day. A day with no session done moves the rest "
    "along. A session done on another programme's day has its day in `done`, and its next place "
    "is passed over once."
)


def _problems(
    field: str,
    what: str,
    verb: str,
    errors: Sequence[ProgrammeError],
    paths: Mapping[str, str] | None = None,
) -> ToolError:
    """Every problem, one a line as `path: sentence`, after a line that says nothing was done.
    A path names the argument (`paths` renames the API's), and the document's root is `field`."""

    def where(path: str) -> str:
        return (paths or {}).get(path, path) or field

    lines = "\n".join(f"- {where(e.path)}: {e.message}" for e in errors)
    return ToolError(
        f"{field}: the {what} has {how_many(len(errors), 'problem')}, so nothing was {verb}. "
        f"Fix each one and send it again.\n{lines}"
    )


def _json_object(field: str, value: dict[str, Any] | str) -> dict[str, Any]:
    """An argument that is a JSON object. Some agents send one as JSON text: the SDK reads text
    that holds JSON as the object it holds before the tool runs, so text that gets here is none."""
    if isinstance(value, str):
        raise ToolError(f"{field}: is not a JSON object; send the object itself")
    return value


def _upcoming(run: dict[str, Any], today: date) -> dict[str, Any]:
    """A run with its grid's weeks from this one on. The weeks before are history, which
    `weeks` and `week_summary` read."""
    this_week = insights.monday_of(today).isoformat()
    grid = run["grid"]
    weeks = [w for w in grid["weeks"] if w["monday"] >= this_week]
    return {**run, "grid": {**grid, "weeks": weeks}}


def _no_programme(programme_id: str) -> ToolError:
    return ToolError(
        f"programme: no programme {programme_id} in the library; list_programmes lists them"
    )


def _no_shared(shared_id: str) -> ToolError:
    return ToolError(
        f"programme: no programme {shared_id} in the shared library; list_shared_programmes "
        "lists them"
    )


def _library_full(field: str) -> ToolError:
    held = how_many(programme_library.MAX_PROGRAMMES, "programme")
    return ToolError(
        f"{field}: the library holds {held}, the most it can; delete one in the app first"
    )


def _not_a_run(tracker: Tracker) -> ToolError:
    return ToolError(
        f"tracker: {tracker['name']} is not a programme tracker; list_programmes lists the runs"
    )


def _unreadable(tracker: Tracker, e: store.RunUnreadable, *, changing: bool) -> ToolError:
    """A stored run that fails to load or replay: logged with its cause, as REST's 500
    `run-unreadable` is, and told to the agent in a sentence it can pass on."""
    log.error("run %s can't be read", e.tracker_id, exc_info=e)
    nothing = ", so nothing was changed" if changing else ""
    return ToolError(
        f"tracker: {tracker['name']}'s programme can't be read right now{nothing}. The fault "
        "is the server's and is logged; the other trackers still answer. Try again later."
    )


def _quota(done: str) -> ToolError:
    return ToolError(f"quota: {edits.account_full(done)}")


def add_programme_reads(server: MCPServer, config: Config) -> None:
    """The programme format, the library and the runs (programmes spec §11.3)."""

    @server.tool(
        title="Programme format",
        description="How to write a programme: a plan of several weeks as a JSON document in the "
        f"`{FORMAT}` format. Gives the format's JSON Schema (`schema`), a worked example "
        "(`example`), each type of change `change_programme` takes (`changes`, with the keys "
        "each takes and what it does), and short `notes` on saving, starting and changing one. "
        "Call it before writing a programme for `save_programme`.",
        annotations=READ_ONLY,
    )
    def programme_format() -> ProgrammeFormat:
        return {
            "format": FORMAT,
            "schema": programme_schema(),
            "example": EXAMPLE,
            "changes": [
                {"type": kind, "keys": list(CHANGE_KEYS[kind]), "does": CHANGES_DO[kind]}
                for kind in CHANGE_TYPES
            ],
            "notes": FORMAT_NOTES,
        }

    @server.tool(
        title="List programmes",
        description="The person's programme library (`programmes`: each one's `id`, `name`, "
        "`kind`, `weeks`, number of `activities` and `rev`, without the document) and every run "
        "(`runs`: each programme tracker's id and name, the programme, its `status` (upcoming, "
        "running, paused or ended), this programme `week` of `weeks`, its `start` and `end`, "
        "and, while paused, `pausedSince`, `pausedUntil` and `pauseReason`), and the `order` the "
        "programmes take turns in, null when there is none or it can't be read. "
        f"{ORDER_HELP} The result also has `this_week` and `today`.",
        annotations=READ_ONLY,
    )
    def list_programmes() -> ProgrammeList:
        when = now(config)

        def read(c: sqlite3.Connection, uid: int, today: date) -> ProgrammeList:
            summaries = run_store.run_summaries(c, uid, when)
            runs: list[RunListed] = [
                {"tracker": t["id"], "trackerName": t["name"], **summaries[t["id"]]}  # type: ignore[typeddict-item]
                for t in tracker_store.load_trackers(c, uid)
                if t["id"] in summaries
            ]
            return {
                "programmes": programme_library.list_programmes(c, uid),
                "runs": runs,
                "order": order_words.order_listed(c, uid, order_words.read_order(c, uid, when)),
                **dates_of(today),
            }

        return read_as_caller(config, read, when.today)

    @server.tool(
        title="Get programme",
        description="One programme: give `programme`, a library programme's id, for its "
        "document (`doc`) and `rev`; or `tracker`, a programme tracker's id or name, for its "
        "run: the programme's copy (`doc`), the `params` in force, its `status`, this "
        "programme `week` of `weeks`, `clock` (today's programme week and each activity's "
        "state and activity week), `log` (every change, newest first: when it was made, the "
        "day it took effect, the change, the reason and who made it), `endsShort`, `grid`, "
        "the weeks from this one on with each activity's values, and `work`, every week's "
        "work planned and done from the first week: `total` in kg over the weighted "
        "activities (null when none has weight; `leftOut` names the others), and each "
        "activity's own, in its `measure` (work in kg, reps, seconds, distance in km or time "
        "in min). Any mark counts a session in full; `done` is null for a week to come. Read a "
        "run before changing it, and its log to explain why a value changed.",
        annotations=READ_ONLY,
    )
    def get_programme(
        programme: Annotated[
            str | None, Field(description="A library programme's id, from list_programmes.")
        ] = None,
        tracker: Annotated[
            str | None,
            Field(description="A programme tracker's id, or its name in any case."),
        ] = None,
    ) -> ProgrammeRead:
        if (programme is None) == (tracker is None):
            raise ToolError(
                "programme: give programme (a library id) or tracker (a running one), not both"
            )

        def read(c: sqlite3.Connection, uid: int, today: date) -> ProgrammeRead:
            if programme is not None:
                record = programme_library.load_programme(c, uid, programme)
                if record is None:
                    raise _no_programme(programme)
                return {"programme": record, "run": None}
            found = insights.tracker_of(c, uid, tracker)
            when = now(config)
            try:
                run = run_store.read_run(c, uid, found["id"], when)
            except store.RunUnreadable as e:
                raise _unreadable(found, e, changing=False) from None
            if run is None:
                raise _not_a_run(found)
            return {"programme": None, "run": _upcoming(run, when.today)}

        return read_as_caller(config, read)

    @server.tool(
        title="List shared programmes",
        description="The shared library: programmes anyone with an account can copy into their "
        "own library, which an admin publishes in the app. Without `programme`, `programmes` "
        "lists each one's `id`, `name`, `description`, `kind`, `weeks`, number of `activities` "
        "and `updatedAt`, the newest first. With `programme`, a shared programme's id, "
        "`programme` is that one with its document (`doc`). `copy_programme` copies one into "
        "the person's library.",
        annotations=READ_ONLY,
    )
    def list_shared_programmes(
        programme: Annotated[
            str | None,
            Field(description="A shared programme's id, from list_shared_programmes."),
        ] = None,
    ) -> SharedRead:
        def read(c: sqlite3.Connection, uid: int, today: date) -> SharedRead:
            if programme is None:
                return {"programmes": programme_library.list_shared(c), "programme": None}
            found = programme_library.load_shared(c, programme)
            if found is None:
                raise _no_shared(programme)
            return {"programmes": None, "programme": found}

        return read_as_caller(config, read)


def add_programme_writes(server: MCPServer, config: Config) -> None:
    """Saving, starting, changing, ending, restarting and re-opening a programme, and arranging
    their order. Each needs a write token."""

    @server.tool(
        title="Save programme",
        description="Check a programme document and add it to the person's library, or, with "
        "`programme` and its `rev`, replace that one. Write the document with "
        "`programme_format`'s schema and example. A document with any problem is never stored: "
        "the error lists every problem, one a line, each with its path in the document and a "
        "sentence, so fix them all and send the whole document again. The result is the stored "
        "programme with its `id` and `rev`; `start_programme` starts it. Runs already started "
        "keep their own copy. Needs a write token.",
        annotations=REPLACING,
    )
    def save_programme(
        doc: Annotated[
            dict[str, Any] | str,
            Field(description=f"The programme: a `{FORMAT}` document, as an object."),
        ],
        programme: Annotated[
            str | None,
            Field(description="To replace a library programme: its id. Left out, it is added."),
        ] = None,
        rev: Annotated[
            int | None,
            Field(description="With `programme`: its rev, from list_programmes or get_programme."),
        ] = None,
    ) -> ProgrammeSaved:
        def write(c: sqlite3.Connection, uid: int) -> ProgrammeSaved:
            document = _json_object("doc", doc)
            problems = programme_library.programme_problems(document)
            if problems:
                raise _problems("doc", "programme", "saved", problems)
            try:
                if programme is None:
                    record = programme_library.add_programme(
                        c,
                        uid,
                        document,
                        config.clock(),
                        quota=config.user_quota_bytes,
                        make_id=edits.new_id,
                    )
                    return {"programme": record}
                if rev is None:
                    raise ToolError(
                        "rev: give the programme's rev, from list_programmes or get_programme, "
                        "to replace it"
                    )
                result = programme_library.replace_programme(
                    c, uid, programme, document, rev, config.clock(), quota=config.user_quota_bytes
                )
            except programme_library.TooManyProgrammes:
                raise _library_full("doc") from None
            except store.QuotaExceeded:
                raise _quota("saved") from None
            if result is None:
                raise _no_programme(programme)
            if isinstance(result, programme_library.ProgrammeConflict):
                raise ToolError(
                    f"rev: the programme changed since rev {rev}; it is at rev "
                    f"{result.programme['rev']} now. Read it with get_programme, then send the "
                    "document again with that rev"
                )
            return {"programme": result.programme}

        return write_as_caller(config, write)

    @server.tool(
        title="Copy programme",
        description="Copy a shared programme, from list_shared_programmes, into the person's "
        "library. The copy is theirs: a new library programme with its own `id`, at rev 1, "
        "with the shared programme's name, and no link back, so later publishes don't change "
        "it. Adjust it with `save_programme` and start it with `start_programme`, as any "
        "library programme. The result is the stored programme. Needs a write token.",
        annotations=ADDING,
    )
    def copy_programme(
        programme: Annotated[
            str, Field(description="The shared programme's id, from list_shared_programmes.")
        ],
    ) -> ProgrammeSaved:
        def write(c: sqlite3.Connection, uid: int) -> ProgrammeSaved:
            try:
                record = programme_library.copy_shared(
                    c,
                    uid,
                    programme,
                    config.clock(),
                    quota=config.user_quota_bytes,
                    make_id=edits.new_id,
                )
            except ProgrammeInvalid as e:
                raise _problems("programme", "programme", "copied", e.errors) from None
            except programme_library.TooManyProgrammes:
                raise _library_full("programme") from None
            except store.QuotaExceeded:
                raise _quota("copied") from None
            if record is None:
                raise _no_shared(programme)
            return {"programme": record}

        return write_as_caller(config, write)

    @server.tool(
        title="Start programme",
        description="Start a library programme as a new tracker of its kind: a run. It starts "
        "on `start`, today or later (today when left out), with `params`, values for the "
        "programme's parameters (each defaults to the programme's), and the tracker's `name` "
        "(the programme's when left out). Every week of the run is written as the tracker's "
        "plans, so the read tools show them. Problems are listed one a line, each with its "
        "path, and nothing is started. The result is the new tracker and its run, as "
        "`get_programme` gives it. Needs a write token.",
        annotations=ADDING,
    )
    def start_programme(
        programme: Annotated[
            str, Field(description="The library programme's id, from list_programmes.")
        ],
        start: Annotated[
            str | None,
            Field(description="The first day, YYYY-MM-DD, today or later. Defaults to today."),
        ] = None,
        params: Annotated[
            dict[str, Any] | None,
            Field(
                description="A value for each parameter to set, by its key, such as "
                '{"squat": 50}. The others take their defaults.'
            ),
        ] = None,
        name: Annotated[
            str | None,
            Field(
                description="The tracker's name, up to 60 characters. Defaults to the programme's."
            ),
        ] = None,
    ) -> ProgrammeStarted:
        def write(c: sqlite3.Connection, uid: int) -> ProgrammeStarted:
            when = now(config)
            try:
                started = run_changes.start_programme(
                    c,
                    uid,
                    programme,
                    start=start,
                    params=params,
                    name=name,
                    when=when,
                    quota=config.user_quota_bytes,
                    make_id=edits.new_id,
                )
            except ProgrammeInvalid as e:
                raise _problems("programme", "start", "started", e.errors) from None
            except store.TooManyTrackers:
                raise _too_many_trackers(c, uid) from None
            except store.QuotaExceeded:
                raise _quota("started") from None
            if started is None:
                raise _no_programme(programme)
            return {"tracker": started.tracker, "run": _upcoming(started.run, when.today)}

        return write_as_caller(config, write)

    @server.tool(
        title="Change programme",
        description="Change a running programme from a day, today or later: pause or resume "
        "it, go to a week, pause, resume, add or end an activity, set a value or an increase, "
        "set a parameter, edit one week, or undo a change. `programme_format` lists each type "
        "of change and its keys. Days before today never change. It previews first: the "
        "result's `cells` give each changed value before and after, `blocking` the hand-edits "
        "that keep their value (send their seqs in `dropHandEdits` to drop them), and "
        "`endsShort` the activities that end before their last week. Show the person the "
        "preview; nothing changes until the same call comes back with `confirm` true and the "
        "preview's `rev`, which confirms that change, date and reason alone (the run's own `rev` "
        "from get_programme confirms nothing). If the programme changed since, or the confirm "
        "differs, the result is a fresh preview with `stale` true, and nothing changed. "
        "Problems are listed one a line, each with its "
        "path. Needs a write token.",
        annotations=SETTING,
    )
    def change_programme(
        tracker: Annotated[
            str, Field(description="The programme tracker's id, or its name in any case.")
        ],
        change: Annotated[
            dict[str, Any] | str,
            Field(
                description="The change, tagged by `type`, such as "
                '{"type": "pause-activity", "activity": "squat", "weeks": 2}.'
            ),
        ],
        from_date: Annotated[
            str | None,
            Field(
                description="The first day it applies, YYYY-MM-DD, today or later. Defaults "
                "to today."
            ),
        ] = None,
        reason: Annotated[
            str | None,
            Field(description="Why, in the person's words, up to 500 characters. Kept in the log."),
        ] = None,
        confirm: Annotated[
            bool, Field(description="True to apply the change previewed with `rev`.")
        ] = False,
        rev: Annotated[
            str | None, Field(description="With `confirm`: the preview's `rev`.")
        ] = None,
    ) -> ProgrammeChange:
        who = source()

        def write(c: sqlite3.Connection, uid: int) -> ProgrammeChange:
            found = edits.find(c, uid, tracker)
            body = _json_object("change", change)
            when = now(config)
            on = from_date if from_date is not None else when.today.isoformat()
            try:
                out = run_changes.change_run(
                    c,
                    uid,
                    found["id"],
                    body,
                    on,
                    reason=reason,
                    confirm=confirm,
                    rev=rev,
                    when=when,
                    quota=config.user_quota_bytes,
                    source=who,
                )
            except ProgrammeInvalid as e:
                raise _problems(
                    "change", "change", "changed", e.errors, {"from": "from_date"}
                ) from None
            except store.RunEnded:
                raise ToolError(
                    f"tracker: {found['name']} has ended, so its programme takes no more "
                    "changes. restart_programme starts it again as a new run from week 1, and "
                    "reopen_programme carries it on where it stopped"
                ) from None
            except store.StaleRun as e:
                return _previewed(
                    e.preview,
                    stale=True,
                    message="That rev doesn't confirm this change: the programme changed since "
                    "its preview, or the change, its date or its reason isn't the one previewed. "
                    "Nothing was changed. This is the change sent, previewed on the programme as "
                    "it is now: show it, then confirm with this rev.",
                )
            except store.QuotaExceeded:
                raise _quota("changed") from None
            except store.RunUnreadable as e:
                raise _unreadable(found, e, changing=True) from None
            if out is None:
                raise _not_a_run(found)
            if out["preview"]:
                return _previewed(
                    out,
                    stale=False,
                    message="Nothing has changed yet. Show the person this preview; to apply "
                    "it, call change_programme again with the same arguments, confirm true and "
                    f"rev {out['rev']}.",
                )
            return {
                "preview": False,
                "stale": False,
                "message": f"Changed from {out['change']['from']}.",
                "change": out["change"],
                "run": _upcoming(out["run"], when.today),
            }

        return write_as_caller(config, write)

    @server.tool(
        title="End programme",
        description="End a programme tracker's run from a day, today or later, as End programme "
        "does in the app. The tracker then shows in no week after the one holding the day "
        "before; its marks, weeks, notes and log stay, days from that day on aren't sealed, and "
        "the run takes no more changes. It previews first: the result's `end` gives the from "
        "day, the reason and `lastWeek`, the Monday of the last week the tracker shows. Show the "
        "person the preview; nothing changes until the same call comes back with `confirm` true "
        "and the preview's `rev`, which confirms that day and reason alone. If the programme "
        "changed since, or the confirm differs, the result is a fresh preview with `stale` true, "
        "and nothing changed. Needs a write token.",
        # Like change_programme: it deletes nothing, and a second confirm is refused as ended.
        annotations=SETTING,
    )
    def end_programme(
        tracker: Annotated[
            str, Field(description="The programme tracker's id, or its name in any case.")
        ],
        from_date: Annotated[
            str | None,
            Field(
                description="The first day without the programme, YYYY-MM-DD, today or later. "
                "Defaults to today."
            ),
        ] = None,
        reason: Annotated[
            str | None,
            Field(description="Why, in the person's words, up to 500 characters. Kept in the log."),
        ] = None,
        confirm: Annotated[
            bool, Field(description="True to end it as previewed with `rev`.")
        ] = False,
        rev: Annotated[
            str | None, Field(description="With `confirm`: the preview's `rev`.")
        ] = None,
    ) -> ProgrammeEnd:
        who = source()

        def write(c: sqlite3.Connection, uid: int) -> ProgrammeEnd:
            found = edits.find(c, uid, tracker)
            when = now(config)
            name = found["name"]
            try:
                if not confirm:
                    preview = run_changes.preview_end(
                        c, uid, found["id"], from_date, reason=reason, when=when
                    )
                    if preview is None:
                        raise _not_a_run(found)
                    return _end_previewed(name, preview, stale=False)
                out = run_changes.end_run(
                    c,
                    uid,
                    found["id"],
                    from_date,
                    reason=reason,
                    when=when,
                    source=who,
                    previewed=True,
                    rev=rev,
                )
            except ProgrammeInvalid as e:
                raise _problems(
                    "tracker", "end", "ended", e.errors, {"from": "from_date"}
                ) from None
            except store.RunEnded:
                raise ToolError(
                    f"tracker: {name} has ended, or already has an end day, so there is nothing "
                    "to end. restart_programme starts it again as a new run from week 1. "
                    "reopen_programme carries on a run that End programme ended."
                ) from None
            except store.StaleRun as e:
                return _end_previewed(name, e.preview, stale=True)
            except store.RunUnreadable as e:
                raise _unreadable(found, e, changing=True) from None
            if out is None:
                raise _not_a_run(found)
            return {
                "preview": False,
                "stale": False,
                "message": f"Ended from {out.run['ended']['from']}.",
                "tracker": out.tracker,
                "run": _upcoming(out.run, when.today),
            }

        return write_as_caller(config, write)

    @server.tool(
        title="Restart programme",
        description="Start a programme tracker's run again from week 1, as a new tracker: from "
        "`start`, today or later (today when left out), named `name` (the old tracker's name when "
        "left out). It starts from the run's own copy of the programme and the parameters the run "
        "started with, so it works after the library programme is edited or deleted. A run still "
        "going on that day ends from it, as end_programme ends one, keeping its marks, weeks, "
        "notes and log. It previews first: the result's `restart` gives the new tracker's name, "
        "its start, week 1's dates (`firstWeek`), its weeks, its last day, and `oldEndsFrom`, the "
        "day the old run ends from (null when it has ended by then). Show the person the preview; "
        "nothing changes until the same call comes back with `confirm` true and the preview's "
        "`rev`. If the programme or the account's trackers changed since, or the confirm differs, "
        "the result is a fresh preview with `stale` true, and nothing changed. Problems are "
        "listed one a line, each with its path. Needs a write token.",
        # Like start_programme: each confirm adds a tracker. The end it may write deletes nothing.
        annotations=ADDING,
    )
    def restart_programme(
        tracker: Annotated[
            str, Field(description="The programme tracker's id, or its name in any case.")
        ],
        start: Annotated[
            str | None,
            Field(
                description="The new run's first day, YYYY-MM-DD, today or later. Defaults to "
                "today."
            ),
        ] = None,
        name: Annotated[
            str | None,
            Field(
                description="The new tracker's name, up to 60 characters. Defaults to the old "
                "tracker's."
            ),
        ] = None,
        confirm: Annotated[
            bool, Field(description="True to restart it as previewed with `rev`.")
        ] = False,
        rev: Annotated[
            str | None, Field(description="With `confirm`: the preview's `rev`.")
        ] = None,
    ) -> ProgrammeRestart:
        who = source()

        def write(c: sqlite3.Connection, uid: int) -> ProgrammeRestart:
            found = edits.find(c, uid, tracker)
            when = now(config)
            old = found["name"]
            try:
                if not confirm:
                    preview = run_changes.preview_restart(
                        c, uid, found["id"], start=start, name=name, when=when
                    )
                    if preview is None:
                        raise _not_a_run(found)
                    return _restart_previewed(old, preview, stale=False)
                out = run_changes.restart_run(
                    c,
                    uid,
                    found["id"],
                    start=start,
                    name=name,
                    rev=rev,
                    when=when,
                    quota=config.user_quota_bytes,
                    make_id=edits.new_id,
                    source=who,
                )
            except ProgrammeInvalid as e:
                raise _problems("tracker", "restart", "restarted", e.errors) from None
            except store.StaleRun as e:
                return _restart_previewed(old, e.preview, stale=True)
            except store.TooManyTrackers:
                raise _too_many_trackers(c, uid) from None
            except store.QuotaExceeded:
                raise _quota("restarted") from None
            except store.RunUnreadable as e:
                raise _unreadable(found, e, changing=True) from None
            if out is None:
                raise _not_a_run(found)
            new = out.new
            return {
                "preview": False,
                "stale": False,
                "message": f"Restarted from {new.run['start']}.",
                "tracker": new.tracker,
                "run": _upcoming(new.run, when.today),
                "old": out.old,
            }

        return write_as_caller(config, write)

    @server.tool(
        title="Re-open programme",
        description="Carry on a programme tracker's run that End programme stopped part way, "
        "from a day, today or later and no earlier than the end's own day. The days from the end "
        "to the day before count as a pause of the whole programme, and the run resumes at the "
        "programme week it stopped in. Days before the end stay as they are, and the run takes "
        "changes again. A run that ran to its last week has nothing to re-open: restart_programme "
        "starts it again. Nor has a run a restart ended, since the new run replaces it. It "
        "previews first: the result's `reopen` gives the day, the reason, "
        "`week` (the programme week it resumes at), `paused` (the paused days, null for none), "
        "the run's new last day and `lastWeek`, the Monday of its last week. Show the person the "
        "preview; nothing changes until the same call comes back with `confirm` true and the "
        "preview's `rev`, which confirms that day and reason alone. If the programme changed "
        "since, or the confirm differs, the result is a fresh preview with `stale` true, and "
        "nothing changed. Needs a write token.",
        # Like end_programme: it deletes nothing, and a second confirm is refused as not ended.
        annotations=SETTING,
    )
    def reopen_programme(
        tracker: Annotated[
            str, Field(description="The programme tracker's id, or its name in any case.")
        ],
        from_date: Annotated[
            str | None,
            Field(
                description="The first day the programme runs again, YYYY-MM-DD, today or "
                "later. Defaults to today."
            ),
        ] = None,
        reason: Annotated[
            str | None,
            Field(description="Why, in the person's words, up to 500 characters. Kept in the log."),
        ] = None,
        confirm: Annotated[
            bool, Field(description="True to re-open it as previewed with `rev`.")
        ] = False,
        rev: Annotated[
            str | None, Field(description="With `confirm`: the preview's `rev`.")
        ] = None,
    ) -> ProgrammeReopen:
        who = source()

        def write(c: sqlite3.Connection, uid: int) -> ProgrammeReopen:
            found = edits.find(c, uid, tracker)
            when = now(config)
            name = found["name"]
            try:
                if not confirm:
                    preview = run_changes.preview_reopen(
                        c, uid, found["id"], from_date, reason=reason, when=when
                    )
                    if preview is None:
                        raise _not_a_run(found)
                    return _reopen_previewed(name, preview, stale=False)
                out = run_changes.reopen_run(
                    c,
                    uid,
                    found["id"],
                    from_date,
                    reason=reason,
                    rev=rev,
                    when=when,
                    quota=config.user_quota_bytes,
                    source=who,
                )
            except ProgrammeInvalid as e:
                raise _problems(
                    "tracker", "re-open", "re-opened", e.errors, {"from": "from_date"}
                ) from None
            except store.CantReopen as e:
                if e.restarted:
                    raise ToolError(
                        f"tracker: {name} was restarted from week 1 as a new tracker, which "
                        "replaces this run, so there is nothing to re-open"
                    ) from None
                raise ToolError(
                    f"tracker: {name} ran to its end, or was ended before it started, so there "
                    "is nothing to re-open. restart_programme starts it again from week 1"
                    if e.finished
                    else f"tracker: {name} hasn't been ended, so there is nothing to re-open"
                ) from None
            except store.StaleRun as e:
                return _reopen_previewed(name, e.preview, stale=True)
            except store.QuotaExceeded:
                raise _quota("re-opened") from None
            except store.RunUnreadable as e:
                raise _unreadable(found, e, changing=True) from None
            if out is None:
                raise _not_a_run(found)
            return {
                "preview": False,
                "stale": False,
                "message": f"Re-opened from {out.run['log'][0]['from']}.",
                "tracker": out.tracker,
                "run": _upcoming(out.run, when.today),
            }

        return write_as_caller(config, write)

    @server.tool(
        title="Set programme order",
        description="Arrange the order the running programmes take turns in, as the Order tab "
        f"does in the app. {ORDER_HELP} `places` is all seven. The first is today's, and earlier "
        "days keep what was planned; only an account's first order counts from this week's "
        "Monday, so its first place is Monday's. A programme without a place keeps its "
        "activities' recommended days. It previews first: the result's `order` gives the places "
        "from today's as they would be. Show the person the preview; nothing changes until the "
        "same call comes back with `confirm` true and the preview's `rev`, which confirms those "
        "places alone. If the order changed since, or the confirm differs, the result is a fresh "
        "preview with `stale` true, and nothing changed. Problems are listed one a line, each "
        "with its path. Needs a write token.",
        # Like change_programme: the same confirm again changes nothing more.
        annotations=SETTING,
    )
    def set_programme_order(
        places: Annotated[
            list[str],
            Field(
                description="The seven places in turn, each a programme's tracker by its name "
                'in any case or its id, or "rest" for a rest day, such as ["Kettlebells", '
                '"Heavy Clubs", "rest", "Kettlebells", "Heavy Clubs", "rest", "rest"].'
            ),
        ],
        confirm: Annotated[
            bool, Field(description="True to save the order previewed with `rev`.")
        ] = False,
        rev: Annotated[
            str | None, Field(description="With `confirm`: the preview's `rev`.")
        ] = None,
    ) -> ProgrammeOrderSet:
        def write(c: sqlite3.Connection, uid: int) -> ProgrammeOrderSet:
            when = now(config)
            order = order_store.read_order(c, uid, when)
            errors: list[ProgrammeError] = []
            wanted: list[str | None] = []
            try:
                wanted = order_words.places_sent(c, uid, order, places, when)
            except ProgrammeInvalid as e:
                errors += e.errors
            if confirm and rev is None:
                errors.append(ProgrammeError("rev", "give the rev of the preview."))
            if errors:
                raise _problems("places", "order", "saved", errors)
            found = order_words.preview(c, uid, order, wanted, when)
            if confirm and found.rev == rev:
                try:
                    saved = order_store.save_order(
                        c, uid, wanted, found.made_on, when, quota=config.user_quota_bytes
                    )
                except order_store.OrderMoved as e:
                    found = order_words.preview(c, uid, e.order, wanted, when)
                except store.QuotaExceeded:
                    raise _quota("saved") from None
                else:
                    return {
                        "preview": False,
                        "stale": False,
                        "message": "Saved the order.",
                        "order": order_words.places_listed(c, uid, saved["rows"]),
                    }
            return {
                "preview": True,
                "stale": confirm,
                "message": _order_message(found, when.today, stale=confirm),
                "rev": found.rev,
                "order": order_words.places_listed(c, uid, found.rows),
            }

        return write_as_caller(config, write)


def _order_message(found: order_words.Preview, today: date, *, stale: bool) -> str:
    """What an order's preview does and how to confirm it: first that nothing has changed yet, or
    for a stale confirm, why nothing changed."""
    first = (
        f"Its first place is Monday {insights.monday_of(today).isoformat()}'s, since the "
        "account's first order counts from this week's Monday and takes in what was done since."
        if found.made_on is None
        else f"Its first place is today's, {today.isoformat()}, and earlier days keep what was "
        "planned."
    )
    said = (
        "That rev doesn't confirm this order: the order changed since its preview, or the places "
        "aren't the ones previewed. Nothing was changed. This is the order sent, previewed as "
        "things are now."
        if stale
        else "Nothing has changed yet."
    )
    return (
        f"{said} {first} `order` gives the seven places from today's. Show the person this "
        "preview; to save it, call set_programme_order again with the same places, confirm true "
        f"and rev {found.rev}."
    )


def _reopen_previewed(name: str, preview: dict[str, Any], *, stale: bool) -> ProgrammeReopen:
    """A re-open's preview, with a message that says what it does and how to confirm it: first
    that nothing has changed yet, or for a stale confirm, why nothing changed."""
    reopen = preview["reopen"]
    on, paused, week = reopen["from"], reopen["paused"], reopen["lastWeek"]
    gap = (
        "It re-opens on the day it was to end, so no day is paused."
        if paused is None
        else f"The days from {paused['from']} to {paused['to']} count as a pause of the whole "
        "programme."
    )
    last = (
        "It has no last week while the programme is paused with no end date."
        if week is None
        else f"Its last week is now the week of {week}."
    )
    ended = on if paused is None else paused["from"]
    said = (
        f"{name} re-opens from {on}, at programme week {reopen['week']}. {gap} {last} Days "
        f"before {ended} stay as they are, and the run takes changes again. Show the person this "
        "preview; to re-open it, call reopen_programme again with the same arguments, confirm "
        f"true and rev {preview['rev']}."
    )
    first = (
        "That rev doesn't confirm this re-open: the programme changed since its preview, or its "
        "day or its reason isn't the one previewed. Nothing was changed. This is the re-open "
        "sent, previewed on the programme as it is now."
        if stale
        else "Nothing has changed yet."
    )
    return {
        "preview": True,
        "stale": stale,
        "message": f"{first} {said}",
        "rev": preview["rev"],
        "reopen": reopen,
    }


def _too_many_trackers(conn: sqlite3.Connection, user_id: int) -> ToolError:
    held = len(tracker_store.load_trackers(conn, user_id))
    return ToolError(
        f"tracker: the account has {held} trackers, the most it can hold; delete one in the app "
        "first"
    )


def _restart_previewed(old: str, preview: dict[str, Any], *, stale: bool) -> ProgrammeRestart:
    """A restart's preview, with a message that says what it does and how to confirm it: first
    that nothing has changed yet, or for a stale confirm, why nothing changed."""
    restart = preview["restart"]
    start, week = restart["start"], restart["firstWeek"]
    ends = restart["oldEndsFrom"]
    before = date.fromisoformat(ends) - timedelta(days=1) if ends is not None else None
    stops = (
        f"{old}, the run now, has ended. Its marks, weeks, notes and log stay, and the new run "
        "replaces it, so it can't be re-opened."
        if before is None
        else f"{old}, the run now, ends from {ends}, so its last day is {before.isoformat()}. "
        "Its marks, weeks, notes and log stay."
    )
    said = (
        f"{restart['name']} starts again from week 1 on {start}, as a new tracker. Week 1 runs "
        f"{week['from']} to {week['to']}, and the run has {how_many(restart['weeks'], 'week')}, to "
        f"{restart['end']}. {stops} Show the person this preview; to restart it, call "
        "restart_programme again with the same arguments, confirm true and rev "
        f"{preview['rev']}."
    )
    first = (
        "That rev doesn't confirm this restart: the programme or the account's trackers changed "
        "since its preview, or its start or its name isn't the one previewed. Nothing was "
        "changed. This is the restart sent, previewed as things are now."
        if stale
        else "Nothing has changed yet."
    )
    return {
        "preview": True,
        "stale": stale,
        "message": f"{first} {said}",
        "rev": preview["rev"],
        "restart": restart,
    }


def _end_previewed(name: str, preview: dict[str, Any], *, stale: bool) -> ProgrammeEnd:
    """End programme's preview, with a message that says what the end does and how to confirm
    it: first that nothing has changed yet, or for a stale confirm, why nothing changed."""
    end = preview["end"]
    on = end["from"]
    week = end["lastWeek"]
    shows = (
        f"{name} then shows in no week."
        if week is None
        else f"Its last week is the week of {week}."
    )
    said = (
        f"{name} ends from {on}. {shows} Its marks, weeks, notes and log stay. Days from {on} on "
        "aren't sealed, and the run takes no more changes. Show the person this preview; to end "
        "it, call end_programme again with the same arguments, confirm true and rev "
        f"{preview['rev']}."
    )
    first = (
        "That rev doesn't confirm this end: the programme changed since its preview, or its day "
        "or its reason isn't the one previewed. Nothing was changed. This is the end sent, "
        "previewed on the programme as it is now."
        if stale
        else "Nothing has changed yet."
    )
    return {
        "preview": True,
        "stale": stale,
        "message": f"{first} {said}",
        "rev": preview["rev"],
        "end": end,
    }


def _previewed(preview: dict[str, Any], *, stale: bool, message: str) -> ProgrammeChange:
    """A change's preview without its grid, which is for the app's overview: `cells` says what
    changes."""
    kept = {k: v for k, v in preview.items() if k != "grid"}
    return {**kept, "stale": stale, "message": message}  # type: ignore[typeddict-item]
