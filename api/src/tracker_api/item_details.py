"""An item's details as they are stored: its notes, fields and recommended days, by week."""

import json
from collections.abc import Mapping

from .plan_items import plan_source
from .shapes import (
    FIELD_KEY_RE,
    MAX_DETAILS_BYTES,
    MAX_DETAILS_NOTES,
    MAX_FIELD,
    MAX_FIELDS,
    MAX_NOTES,
    WEEKDAYS,
    Details,
    DetailsByItem,
    DetailsMap,
    Weekday,
    WeekDetails,
    is_item_id,
    is_monday,
)
from .values import normalise_text


def normalise_notes(v: object) -> str | None:
    """A plan item's note from export version 4 (K43): text cut to MAX_NOTES characters. The web
    app's `normaliseNotes` does the same."""
    return normalise_text(v, MAX_NOTES)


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


def details_source(rows: Mapping[str, Details], week: str) -> str | None:
    """The week whose row an item's details in `week` come from (D2), by `plan_source`'s rule:
    its own row; else the latest earlier one; else, for weeks before every row, the earliest.
    None when the item has no rows. A row holding `{}` is the week's own, so a week cleared on
    purpose shows none and does not fall through. Its cases are in fixtures/insights/details-source/
    (tests/test_parity.py), shared with the web app's `detailsSource`."""
    return plan_source(rows, week)
