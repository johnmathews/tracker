"""Export and import (docs/api.md §3): an account as one file, and a file merged into one."""

import json
import logging
import sqlite3
import time
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, NotRequired, TypedDict, cast
from zoneinfo import ZoneInfo

from .ask_history import insert_conversation, load_conversations
from .config import DEFAULT_TIMEZONE
from .data import load_settings, put_settings
from .day_values import encode_plan_days
from .db import reading, transaction
from .export_format import EXPORT_FORMAT, EXPORT_VERSION, merge_conversations
from .item_details import encode_details
from .mark_values import days_to_masks, keep_counted, merge_counts, merge_summary, pack_counts
from .order_store import export_order, import_order
from .programme import MAX_ACTIVITIES, MAX_SPAN, parse_programme, whole_in
from .programme_library import MAX_PROGRAMMES, encode_programme, programme_problems
from .programme_replay import (
    END_PROGRAMME,
    REOPEN_PROGRAMME,
    Change,
    day_from_json,
    latest_day,
    most_at_once,
)
from .run_store import (
    Loaded,
    RunWeeks,
    ending_of,
    insert_days,
    run_ids,
    run_weeks,
    set_status,
    store_weeks,
    stored_run,
    unsealed,
    with_sealed_days,
)
from .settings import merge_settings
from .shapes import (
    MAX_TRACKERS,
    DetailsMap,
    ExportData,
    ImportData,
    MarkEventFile,
    ProgrammeFile,
    RunChangeFile,
    RunFile,
    SectionData,
    TrackerInfo,
)
from .store import RUN_ROW_BYTES, When, check_growth, usage
from .tracker_store import insert_tracker, load_trackers, next_position
from .types import SECTION_TYPES, TypeId
from .week_store import (
    insert_mark_events,
    load_counts,
    load_details,
    load_log,
    load_plan_days,
    load_plans,
    load_rest,
    plan_bytes,
)

log = logging.getLogger(__name__)


class ImportResult(TypedDict):
    #: Trackers the file added.
    trackers: int
    weeks: int
    ticks: int
    details: int
    settings: bool
    conversations: int
    #: Rest days the file added (K218): present only when the file carries any.
    rest: NotRequired[int]
    #: Library programmes and runs the file added: present only when the file carries a list.
    programmes: NotRequired[int]
    runs: NotRequired[int]
    #: Whether the programmes' order came in: present only when the file carries one.
    order: NotRequired[bool]


def _export_programmes(conn: sqlite3.Connection, user_id: int) -> list[dict[str, Any]]:
    return [
        {
            "id": r["id"],
            "doc": json.loads(r["doc_json"]),
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
        }
        for r in conn.execute(
            "SELECT id, doc_json, created_at, updated_at FROM programmes WHERE user_id = ?"
            " ORDER BY created_at, id",
            (user_id,),
        )
    ]


def _event_json(r: sqlite3.Row) -> MarkEventFile:
    """One mark event as a file carries it; `sets` only when the day had a count (K198)."""
    event: MarkEventFile = {
        "date": r["date"],
        "item": r["item_id"],
        "mark": r["mark"],
        "enteredAt": r["entered_at"],
        "source": r["source"],
        "late": bool(r["late"]),
    }
    if r["sets"]:
        event["sets"] = r["sets"]
    return event


def _export_runs(conn: sqlite3.Connection, user_id: int) -> list[RunFile]:
    runs: list[RunFile] = []
    for row in conn.execute(
        "SELECT tracker_id, programme_id, doc_json, params_json, start_date FROM programme_runs"
        " WHERE user_id = ? ORDER BY tracker_id",
        (user_id,),
    ).fetchall():
        key = (user_id, row["tracker_id"])
        runs.append(
            {
                "tracker": row["tracker_id"],
                "programmeId": row["programme_id"],
                "doc": json.loads(row["doc_json"]),
                "params": json.loads(row["params_json"]),
                "start": row["start_date"],
                "changes": [
                    {
                        "seq": r["seq"],
                        "madeAt": r["made_at"],
                        "from": r["from_date"],
                        "change": json.loads(r["change_json"]),
                        "reason": r["reason"] or None,
                        "source": r["source"],
                        "undoneBy": r["undone_by"],
                    }
                    for r in conn.execute(
                        "SELECT seq, made_at, from_date, change_json, reason, source, undone_by"
                        " FROM run_changes WHERE user_id = ? AND tracker_id = ? ORDER BY seq",
                        key,
                    )
                ],
                "days": [
                    {
                        "date": r["date"],
                        "programmeWeek": r["programme_week"],
                        "plan": json.loads(r["items_json"]),
                        "sealedAt": r["sealed_at"],
                    }
                    for r in conn.execute(
                        "SELECT date, programme_week, items_json, sealed_at FROM programme_days"
                        " WHERE user_id = ? AND tracker_id = ? ORDER BY date",
                        key,
                    )
                ],
                "marks": [
                    _event_json(r)
                    for r in conn.execute(
                        "SELECT date, item_id, mark, entered_at, source, late, sets"
                        " FROM mark_events WHERE user_id = ? AND tracker_id = ? ORDER BY id",
                        key,
                    )
                ],
            }
        )
    return runs


def _import_programmes(
    conn: sqlite3.Connection, user_id: int, programmes: list[ProgrammeFile]
) -> int:
    """Add the file's library programmes the account has no id for, up to MAX_PROGRAMMES, each
    with its times. One the format refuses, or over the size cap, is passed over."""
    taken = {
        r["id"] for r in conn.execute("SELECT id FROM programmes WHERE user_id = ?", (user_id,))
    }
    added = 0
    for p in programmes:
        if p["id"] in taken or len(taken) >= MAX_PROGRAMMES or programme_problems(p["doc"]):
            continue
        conn.execute(
            "INSERT INTO programmes (user_id, id, name, doc_json, rev, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, 1, ?, ?)",
            (
                user_id,
                p["id"],
                parse_programme(p["doc"]).name,
                encode_programme(p["doc"]),
                p["createdAt"],
                p["updatedAt"],
            ),
        )
        taken.add(p["id"])
        added += 1
    return added


#: No run is older than this: the app had no programmes before November 2026.
FIRST_RUN = date(2026, 1, 1)
#: The changes a file's run may have, each hand-edit a change drops counted as one more.
MAX_RUN_LOG = 2000


def _change_fits(body: Mapping[str, object], weeks: int) -> bool:
    """Whether a file's change has the weeks one made in the app has: a pause's 1 to MAX_SPAN,
    or none given, and a programme week from 1 to the programme's `weeks`."""
    kind = body.get("type")
    if kind in ("pause-programme", "pause-activity") and "weeks" in body:
        return whole_in(body["weeks"], 1, MAX_SPAN) is not None
    if kind in ("go-to-week", "edit-week"):
        return whole_in(body.get("week"), 1, weeks) is not None
    return True


def _reopens_fit(changes: list[RunChangeFile]) -> bool:
    """Whether each re-open in a file's log can lift its end: none is undone, and none is from a
    day before its end's (K165). The app makes no other."""
    undone = {c["seq"] for c in changes if c["undoneBy"] is not None}
    undone |= {c["change"]["change"] for c in changes if c["change"].get("type") == "undo"}
    end: str | None = None
    for c in sorted(changes, key=lambda c: c["seq"]):
        kind = c["change"].get("type")
        if kind == END_PROGRAMME:
            end = c["from"]
        elif kind == REOPEN_PROGRAMME:
            if c["seq"] in undone or (end is not None and c["from"] < end):
                return False
            end = None
    return True


@dataclass(frozen=True)
class _FileRun:
    """A file's run that passed `_file_run`, with the rows an import writes for it. It holds
    their text and never the replay they come from, which is many times larger."""

    run: RunFile
    status: str
    #: The past days the import seals.
    days: Mapping[date, tuple[int | None, str]]
    weeks: RunWeeks

    @property
    def size(self) -> int:
        """The new days' and the weeks' share of the quota, as `usage` counts them."""
        days = sum(len(text.encode()) + RUN_ROW_BYTES for _, text in self.days.values())
        return days + sum(plan_bytes(text, None) for text in self.weeks.items.values())


def _file_run(run: RunFile, kind: str, when: When) -> _FileRun | None:
    """A file's run ready to store, or None for one that can't be: its dates are ones a run can
    have, its log no longer than MAX_RUN_LOG, its document passes the format and has the tracker's
    kind, its parameters fit, its changes are ones the app could have made, every sealed day
    reads, and its log replays. The replay comes last, on a run the checks before it keep to a few
    years."""
    first, last = FIRST_RUN.isoformat(), latest_day(when.today).isoformat()
    log_rows = run["changes"]
    dates = [run["start"], *(c["from"] for c in log_rows), *(d["date"] for d in run["days"])]
    if not all(first <= day <= last for day in dates):
        log.info("a run in an import has a date no run can have, so it is passed over")
        return None
    try:
        if sum(1 + len(c["change"].get("dropHandEdits") or ()) for c in log_rows) > MAX_RUN_LOG:
            raise ValueError
        started = stored_run(run["doc"], run["params"], run["start"])
        programme = started.programme
        if programme.kind != kind or not _reopens_fit(log_rows):
            raise ValueError
        if not all(_change_fits(c["change"], programme.weeks) for c in log_rows):
            raise ValueError
        sealed = {date.fromisoformat(d["date"]): day_from_json(d["plan"]) for d in run["days"]}
        for d in run["days"]:
            plan = sealed[date.fromisoformat(d["date"])]
            if plan.programme_week != d["programmeWeek"] or plan.date.isoformat() != d["date"]:
                raise ValueError
        changes = tuple(
            Change(
                seq=c["seq"],
                from_date=date.fromisoformat(c["from"]),
                made_at=when.local(c["madeAt"]),
                body=c["change"],
                reason=c["reason"],
                undone_by=c["undoneBy"],
            )
            for c in sorted(log_rows, key=lambda c: c["seq"])
        )
        loaded = Loaded(
            tracker_id=run["tracker"],
            programme_id=run["programmeId"],
            doc=run["doc"],
            params=run["params"],
            run=started,
            changes=changes,
            sources={c["seq"]: c["source"] for c in log_rows},
            made={c["seq"]: c["madeAt"] for c in log_rows},
            sealed=sealed,
            ending=ending_of(changes),
            stored_status="running",
            most=MAX_ACTIVITIES,
        )
        days = unsealed(loaded, when)
        loaded = with_sealed_days(loaded, days)
        rp = loaded.replay(until=when.today)
        if most_at_once(rp) > MAX_ACTIVITIES:
            raise ValueError
        weeks = run_weeks(rp, when.today, ended_after=loaded.ended_after)
        return _FileRun(run, loaded.status(rp, when.today), days, weeks)
    except Exception as e:  # whatever a file holds, a run that doesn't read costs only itself
        # The error's class alone: its message can quote the file.
        log.info("a run in an import doesn't read (%s), so it is passed over", type(e).__name__)
        return None


def _file_runs(
    runs: list[RunFile], kinds: Mapping[str, str], when: When, quota: int
) -> list[_FileRun]:
    """A file's runs ready to store, for the trackers of `kinds`. Raises QuotaExceeded as soon as
    their days and weeks alone are over the quota, so the runs after that are never replayed."""
    out: list[_FileRun] = []
    size = 0
    for run in runs:
        if run["tracker"] not in kinds:
            continue
        ready = _file_run(run, kinds[run["tracker"]], when)
        if ready is not None:
            out.append(ready)
            size += ready.size
            check_growth(0, size, quota)
    return out


def _import_run(conn: sqlite3.Connection, user_id: int, run: RunFile) -> None:
    key = (user_id, run["tracker"])
    conn.execute(
        "INSERT INTO programme_runs"
        " (user_id, tracker_id, programme_id, doc_json, params_json, start_date, status, rev)"
        " VALUES (?, ?, ?, ?, ?, ?, 'running', 1)",
        (
            *key,
            run["programmeId"],
            encode_programme(run["doc"]),
            json.dumps(run["params"]),
            run["start"],
        ),
    )
    conn.executemany(
        "INSERT INTO run_changes (user_id, tracker_id, seq, made_at, from_date, change_json,"
        " reason, source, undone_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                *key,
                c["seq"],
                c["madeAt"],
                c["from"],
                json.dumps(c["change"], ensure_ascii=False),
                c["reason"] or "",
                c["source"],
                c["undoneBy"],
            )
            for c in run["changes"]
        ],
    )
    conn.executemany(
        "INSERT INTO programme_days (user_id, tracker_id, date, programme_week, items_json,"
        " sealed_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (
                *key,
                d["date"],
                d["programmeWeek"],
                json.dumps(d["plan"], ensure_ascii=False, separators=(",", ":")),
                d["sealedAt"],
            )
            for d in run["days"]
        ],
    )
    insert_mark_events(conn, user_id, run["tracker"], run["marks"])


def export_file(conn: sqlite3.Connection, user_id: int, now: int) -> dict[str, Any]:
    """The file Settings → Export writes, version 7: the trackers, ended ones included, each
    tracker's plans and log under `sections` and its items' details under `details`, both by
    tracker id; the settings; Ask's conversations, which only the server holds; and, when the
    account has any, the programme library (`programmes`), the runs (`runs`), each with its log,
    sealed days and mark events, and the programmes' order (`order`). Seal the runs first
    (`seal_runs`): an export is a read, all of it at one moment (`reading`).

    Version 7 holds every row of each item's details by week (`load_details`), a cleared week's
    `{}` included, without revisions."""
    with reading(conn):
        trackers: list[TrackerInfo] = []
        sections: dict[str, Any] = {}
        details: dict[str, DetailsMap] = {}
        for t in load_trackers(conn, user_id):
            info: dict[str, Any] = {k: v for k, v in t.items() if k != "rev"}
            trackers.append(info)  # type: ignore[arg-type]
            plans = load_plans(conn, user_id, t["id"])
            sections[t["id"]] = {"plans": plans, "log": load_log(conn, user_id, t["id"])}
            # Counted sets (K198) take no new version: only a section with any carries them. Rest
            # days (K218) and the plans' day values (`planDays`) likewise.
            counts = load_counts(conn, user_id, t["id"])
            if counts:
                sections[t["id"]]["counts"] = counts
            rest = load_rest(conn, user_id, t["id"])
            if rest:
                sections[t["id"]]["rest"] = rest
            plan_days = load_plan_days(conn, user_id, t["id"], t["kind"], plans)
            if plan_days:
                sections[t["id"]]["planDays"] = plan_days
            details[t["id"]] = load_details(conn, user_id, t["id"])
        file: dict[str, Any] = {
            "format": EXPORT_FORMAT,
            "version": EXPORT_VERSION,
            # JavaScript's toISOString shape, milliseconds included.
            "exportedAt": datetime.fromtimestamp(now, UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "trackers": trackers,
            "sections": sections,
            "details": details,
            "settings": load_settings(conn, user_id),
            "conversations": load_conversations(conn, user_id),
        }
        # The library and the runs come with no new version, and only when the account has any, so
        # a file without them reads as it did.
        programmes, runs = _export_programmes(conn, user_id), _export_runs(conn, user_id)
        if programmes:
            file["programmes"] = programmes
        if runs:
            file["runs"] = runs
        order = export_order(conn, user_id)
        if order is not None:
            file["order"] = order
    return file


def _new_trackers(have: Collection[str], data: ExportData) -> list[TrackerInfo]:
    """The file's trackers that an account with the ids `have` takes: those it has no id for, in
    the file's order, up to MAX_TRACKERS in all."""
    new = [t for t in data["trackers"] if t["id"] not in have]
    return sorted(new, key=lambda t: t["position"])[: max(0, MAX_TRACKERS - len(have))]


def _add_trackers(conn: sqlite3.Connection, user_id: int, data: ExportData) -> dict[str, TypeId]:
    """Add the file's trackers the user has no id for, after the user's own in the file's order,
    up to MAX_TRACKERS; each keeps its name, kind, daily target, weeks and colour. A
    tracker the user has is never changed, and never ended. Returns the kind of every tracker the
    user now has."""
    have = {t["id"]: t["kind"] for t in load_trackers(conn, user_id)}
    position = next_position(conn, user_id)
    for t in _new_trackers(have, data):
        insert_tracker(conn, user_id, {**t, "position": position})
        have[t["id"]] = t["kind"]
        position += 1
    return have


def import_data(
    conn: sqlite3.Connection,
    user_id: int,
    data: ExportData,
    *,
    quota: int,
    when: When | None = None,
) -> ImportResult:
    """Merge a parsed export in, never deleting (architecture.md §4); returns what it added.

    The file's trackers the user lacks come first (`_add_trackers`). Then each tracker's data
    merges by id: a file from before version 6 has only the first three. Data for a tracker the
    user doesn't have, or has with another kind, is passed over.

    Programmes (docs/specs/2026-11-17-programmes.md §11.2): the file's library programmes the
    account has no id for are added. A run comes whole, with its log, sealed days and mark
    events, and only with a tracker this import adds; one the app could not have made, or whose
    document, parameters, days or log don't read, is passed over (`_file_run`), and its tracker
    comes in as an ordinary one. A programme tracker the account already has takes nothing from a
    file: its plans are its run's, and its past days are locked. `when` is today and the time zone
    the log's times are read in; it defaults as `state`'s does.

    The runs are checked, and what each one stores worked out, before the transaction: a replay
    takes time, and other people's writes would wait for it. A stored run has its days up to
    yesterday sealed and its weeks written here, not at the next read, so the quota counts all of
    it (K459).

    The programmes' order comes in only when the account has none and this import adds every
    programme it names (`import_order`); the result says under `order` whether it did.

    Details merge by item. An item with any rows keeps them all. A cleared row
    (`{}`) is the account's own, so an item whose rows are all cleared takes nothing (F6). An item
    with no rows takes every row of the file's, each at revision 1. The file's rows already have
    their weeks: `parse_export` puts a version 6 file's documents at each tracker's first week
    (D3).

    Rest days (K218) add up, per week and day: an import never clears one. The
    result counts the days added under `rest` when the file carries any. Their rows count
    towards the quota, as every row the import adds does.

    A plan's day values come only with a week the import adds, as its plan does, so a week the
    account has keeps its own, none included. A run that is stored takes its tracker's day values
    off again: a programme tracker's plans hold none."""
    weeks = ticks = details = rest_added = 0
    when = when or When(int(time.time()), ZoneInfo(DEFAULT_TIMEZONE))
    kinds: dict[str, TypeId] = {s: t.id for s, t in SECTION_TYPES.items()}
    kinds.update({t["id"]: t["kind"] for t in data["trackers"]})
    full = cast(ImportData, data)
    ours = {t["id"] for t in load_trackers(conn, user_id)}
    new = {t["id"]: t["kind"] for t in _new_trackers(ours, data)}
    ready = _file_runs(full.get("runs", []), new, when, quota)
    with_run = {r.run["tracker"] for r in ready}
    with transaction(conn):
        before = usage(conn, user_id)
        had = {t["id"] for t in load_trackers(conn, user_id)}
        locked = set(run_ids(conn, user_id))
        have = _add_trackers(conn, user_id, data)
        for section, incoming in data["sections"].items():
            if have.get(section) != kinds.get(section) or section in locked:
                continue
            existing: SectionData = {
                "plans": load_plans(conn, user_id, section),
                "log": load_log(conn, user_id, section),
                "details": load_details(conn, user_id, section),
                "counts": load_counts(conn, user_id, section),
                "rest": load_rest(conn, user_id, section),
            }
            # A day's count goes with the mark it keeps (K198). The file's counts stay only on an
            # item that counts sets on that day in the plan its week shows once merged: the
            # account's plan and day values for a week it has, else the file's (K200, D6). A
            # stored run keeps them on an activity that has ended since, too. The account's own
            # counts are never filtered, so an import deletes nothing.
            merged_days = {
                w: d for w, d in incoming.get("planDays", {}).items() if w not in existing["plans"]
            } | load_plan_days(conn, user_id, section, kinds[section], existing["plans"])
            file_side: SectionData = {
                **incoming,
                "counts": keep_counted(
                    incoming.get("counts", {}),
                    kinds[section],
                    {**incoming["plans"], **existing["plans"]},
                    merged_days,
                    gone=section in with_run,
                ),
            }
            counts = merge_counts(existing, file_side)
            summary = merge_summary(existing, incoming)
            weeks += summary["weeks"]
            ticks += summary["ticks"]
            details += summary["details"]
            rest_added += summary.get("rest", 0)
            # The file's rest days are OR-ed into the account's, so a day set stays set.
            conn.executemany(
                "INSERT INTO rest_days (user_id, section, week, days) VALUES (?, ?, ?, ?)"
                " ON CONFLICT (user_id, section, week) DO UPDATE SET days = days | excluded.days",
                [(user_id, section, w, days) for w, days in incoming.get("rest", {}).items()],
            )
            plan_days = incoming.get("planDays", {})
            for plan_week, items in incoming["plans"].items():
                if plan_week not in existing["plans"]:
                    conn.execute(
                        "INSERT INTO plans (user_id, section, week, items_json, days_json, rev)"
                        " VALUES (?, ?, ?, ?, ?, 1)",
                        (
                            user_id,
                            section,
                            plan_week,
                            json.dumps(items),
                            encode_plan_days(plan_days.get(plan_week, {})),
                        ),
                    )
            for log_week, entries in incoming["log"].items():
                for item_id, days in entries.items():
                    # An all-empty row is kept too, so an export of the result matches the file.
                    # A marked day keeps its mark: SET reads the old row, so `~days` masks off
                    # the days already marked before the file's are OR-ed in. The counts are
                    # merged above, the row's own on its marked days and the file's elsewhere.
                    row_counts = counts.get(log_week, {}).get(item_id, [])
                    conn.execute(
                        "INSERT INTO ticks (user_id, section, week, item_id,"
                        " days, partial, missed, solid, hatch, counts)"
                        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
                        " ON CONFLICT (user_id, section, week, item_id) DO UPDATE SET"
                        " days = days | excluded.days,"
                        " partial = partial | (excluded.partial & ~days),"
                        " missed = missed | (excluded.missed & ~days),"
                        " solid = solid | (excluded.solid & ~days),"
                        " hatch = hatch | (excluded.hatch & ~days),"
                        " counts = excluded.counts",
                        (
                            user_id,
                            section,
                            log_week,
                            item_id,
                            *days_to_masks(days),
                            pack_counts(row_counts),
                        ),
                    )
            # An item with any rows keeps them all, a cleared one too (F6); one with none takes
            # every row of the file's.
            conn.executemany(
                "INSERT INTO item_details (user_id, section, item_id, week, details_json, rev)"
                " VALUES (?, ?, ?, ?, ?, 1)",
                [
                    (user_id, section, item_id, row_week, encode_details(doc))
                    for item_id, by_week in incoming["details"].items()
                    if item_id not in existing["details"]
                    for row_week, doc in by_week.items()
                ],
            )
        # Saved settings stay, but the file's goals and limits fill empty ones (merge_settings).
        saved = load_settings(conn, user_id)
        merged = merge_settings(saved, data["settings"])
        applied = False
        if merged is not None and merged != saved:
            put_settings(conn, user_id, dict(merged))
            applied = True
        # Conversations the account has stay as they are; the file's others are added.
        kept = load_conversations(conn, user_id)
        added = merge_conversations(kept, data.get("conversations", []))[len(kept) :]
        for conversation in added:
            insert_conversation(conn, user_id, conversation)
        result: ImportResult = {
            "trackers": len(have) - len(had),
            "weeks": weeks,
            "ticks": ticks,
            "details": details,
            "settings": applied,
            "conversations": len(added),
        }
        if any("rest" in s for s in data["sections"].values()):
            result["rest"] = rest_added
        if "programmes" in full:
            result["programmes"] = _import_programmes(conn, user_id, full["programmes"])
        stored: set[str] = set()
        if "runs" in full:
            result["runs"] = 0
            for found in ready:
                tracker = found.run["tracker"]
                if tracker in had or tracker not in have:
                    continue
                _import_run(conn, user_id, found.run)
                insert_days(conn, user_id, tracker, found.days, when.now)
                # The plans came in with the tracker's data, before the run was read.
                conn.execute(
                    "UPDATE plans SET days_json = NULL WHERE user_id = ? AND section = ?",
                    (user_id, tracker),
                )
                set_status(conn, user_id, tracker, found.status)
                store_weeks(conn, user_id, tracker, found.weeks)
                result["runs"] += 1
                stored.add(tracker)
        if "order" in full:
            result["order"] = import_order(conn, user_id, full["order"], stored, when)
        # Raising inside the transaction rolls the whole merge back.
        check_growth(before, usage(conn, user_id), quota)
    return result
