"""The account's settings: what each may be, and where it is saved.

`SETTINGS` is the one table of them. Reading a body or a file, reading and writing the database,
and keeping what a write leaves out all follow it, so a new setting is a line here, a key on
`Portable`, a column (db.py) and a line in `fixtures/settings.json`, which the web app's table
(src/lib/accountSettings.ts) is held to as well.
"""

import json
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any, Literal, NotRequired, TypeAliasType, TypedDict, cast

from .item_sections import ItemSections, normalise_item_sections
from .values import clamp, normalise_text, parse_json, to_int

MIN_DAILY_PICK, MAX_DAILY_PICK = 1, 8
#: My goals' length, in characters (code points).
MAX_GOALS = 1000
#: The limits note's length, in characters (code points), as My goals'.
MAX_LIMITS = 1000
DEFAULT_ACCENT = "#30d158"
DEFAULT_DAILY_PICK = 3
#: Foods a day (K57), in the same bounds as the daily pick.
DEFAULT_FOOD_PICK = 2
ACCENT_RE = re.compile(r"#[0-9a-fA-F]{6}")
#: How the app titles a week (K131): by its dates, or by its ISO week number.
type WeekTitle = Literal["dates", "number"]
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
#: How the week shows a rest day (K218): a band down the day, or the day's name alone. Saved with
#: the account; Band until it is set.
type RestLook = Literal["band", "name"]
#: The colour of a rest day (K218), one of four measured pairs. Saved with the account; Green
#: until it is set.
type RestColour = Literal["green", "blue", "violet", "sand"]
#: The days the week shows: Mon-Sun (`week`), or today and the 6 or 13 days before it (`last7`,
#: `last14`). Saved with the account; Mon-Sun until it is set. Only the app reads it.
type WeekView = Literal["week", "last7", "last14"]
type SectionLook = Literal["tiles", "dividers", "bands"]
#: Where the activity page shows an activity's group (the Labs tab, K407, K408): in brackets after
#: its name (`name`), or as a Group section of its own (`section`). Saved with the account; the
#: name line until it is set. Only the app reads it.
type GroupLayout = Literal["name", "section"]
#: The most of the page Today's tiles take, in percent (the Labs tab, K440). Saved with the
#: account; the app's default until it is set. Only the app reads it.
type TodayWidth = Literal[50, 75, 100]
#: How many columns Today's planned tile has (the Labs tab, K509). Saved with the account; one
#: until it is set. Only the app reads it.
type TodayColumns = Literal[1, 2]
#: Today's border (the Labs tab, K352): None, or a line round today's column in one of five
#: colours, Orange first. Saved with the account; None until it is set. Only the app reads it.
type TodayBorder = Literal["none", "orange", "pale-red", "ink", "violet", "sand"]
#: Recommended days' colour (the Labs tab, K416): None, or the border of a box still to do on one
#: of its item's recommended days. Saved with the account; Violet until it is set. Only the app
#: reads it.
type RecommendedColour = Literal[
    "none", "violet", "orange", "amber", "ink", "blue", "dark-green", "light-green"
]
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
    #: How many columns Today's planned tile has (the Labs tab, K509). Left out where it isn't
    #: known, which the app reads as one.
    todayColumns: NotRequired[TodayColumns]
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
    #: tab from before it, or an account that never set it): the app then uses its
    #: default, 90 for the names and 75 for the sidebar.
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


def normalise_goals(v: object) -> str:
    """My goals: text cut to MAX_GOALS characters; "" for anything that isn't a string or for
    nothing left. The web app's `normaliseGoals` does the same."""
    return normalise_text(v, MAX_GOALS) or ""


def normalise_limits(v: object) -> str:
    """The limits note, by My goals' rule: text cut to MAX_LIMITS characters; "" for anything
    that isn't a string or for nothing left. The web app's `normaliseLimits` does the same."""
    return normalise_text(v, MAX_LIMITS) or ""


def _same(v: object) -> object:
    return v


@dataclass(frozen=True)
class Setting:
    """One setting of the account: its key in a body, a file and the app, and its column."""

    key: str
    column: str
    #: The value as it is kept, or None where `v` is not one: then the setting counts as not given.
    read: Callable[[object], object]
    #: What a body or a file that doesn't give it reads as; None leaves the key out.
    blank: object = None
    #: What the saved settings have until something gives one; None leaves the key out, and the app
    #: shows a default of its own.
    default: object = None
    #: The values it takes, for one that takes a few; None for the rest.
    choices: tuple[str | int, ...] | None = None
    #: Between the value and its column.
    to_column: Callable[[Any], object] = _same
    from_column: Callable[[Any], object] = _same

    def given(self, values: Mapping[str, object]) -> object:
        """Its value in `values`; None where they don't give one."""
        return self.read(values[self.key]) if self.key in values else None


def _choice(key: str, column: str, of: TypeAliasType, default: str | None = None) -> Setting:
    """A setting that takes the words, or the whole numbers, of the Literal `of`."""
    choices: tuple[str | int, ...] = of.__value__.__args__

    def read(v: object) -> str | int | None:
        # By type too: True is 1 to Python, and 75.0 is 75.
        return next((c for c in choices if type(v) is type(c) and v == c), None)

    return Setting(key, column, read, default=default, choices=choices)


def _flag(key: str, column: str, default: bool | None = None) -> Setting:
    """A setting that is on or off."""

    def read(v: object) -> bool | None:
        return v if isinstance(v, bool) else None

    return Setting(key, column, read, default=default, to_column=int, from_column=bool)


def _whole(key: str, column: str, lo: int, hi: int) -> Setting:
    """A setting that is a whole number from `lo` to `hi`."""

    def read(v: object) -> int | None:
        return v if type(v) is int and lo <= v <= hi else None

    return Setting(key, column, read)


def _text(key: str, column: str, normalise: Callable[[object], str]) -> Setting:
    """A note in the person's words, "" for none. Only a string counts as given, so a tab that
    hasn't read the note sends none rather than erase it (F1)."""

    def read(v: object) -> str | None:
        return normalise(v) if isinstance(v, str) else None

    return Setting(key, column, read, blank="")


def _pick(key: str, column: str, default: int) -> Setting:
    """A daily target, which the `exercise` or `diet` tracker holds (K123)."""

    def read(v: object) -> int:
        return clamp(to_int(v, default), MIN_DAILY_PICK, MAX_DAILY_PICK)

    return Setting(key, column, read, blank=default)


def _accent(v: object) -> str:
    return v if isinstance(v, str) and ACCENT_RE.fullmatch(v) else DEFAULT_ACCENT


#: Every setting of the account.
SETTINGS: tuple[Setting, ...] = (
    Setting("accent", "accent", _accent, blank=DEFAULT_ACCENT),
    _pick("dailyPick", "daily_pick", DEFAULT_DAILY_PICK),
    _pick("foodPick", "food_pick", DEFAULT_FOOD_PICK),
    _text("goals", "goals", normalise_goals),
    _text("limits", "limits", normalise_limits),
    _flag("dailyGoal", "daily_goal", default=True),
    _choice("weekTitle", "week_title", WeekTitle, default="dates"),
    _choice("pressAnimation", "press_animation", PressAnimation),
    _choice("restLook", "rest_look", RestLook, default="band"),
    _choice("restColour", "rest_colour", RestColour, default="green"),
    _choice("weekView", "week_view", WeekView, default="week"),
    _flag("shadeWeeks", "shade_weeks"),
    _choice("sectionLook", "section_look", SectionLook),
    _choice("groupLayout", "group_layout", GroupLayout),
    _choice("todayWidth", "today_width", TodayWidth),
    _choice("todayColumns", "today_columns", TodayColumns),
    _flag("iconNames", "icon_names"),
    _flag("nameTitle", "name_title"),
    _choice("todayBorder", "today_border", TodayBorder),
    _flag("todayFill", "today_fill"),
    _choice("recommendedColour", "recommended_colour", RecommendedColour),
    _whole("nameSize", "name_size", MIN_TEXT_SIZE, MAX_TEXT_SIZE),
    _whole("sidebarSize", "sidebar_size", MIN_TEXT_SIZE, MAX_TEXT_SIZE),
    _whole("uiSize", "ui_size", MIN_TEXT_SIZE, MAX_TEXT_SIZE),
    _whole("wheelClicks", "wheel_clicks", MIN_WHEEL_CLICKS, MAX_WHEEL_CLICKS),
    # Read again on the way out, so a kind this version's registry lacks drops (P29).
    Setting(
        "itemSections",
        "item_sections",
        normalise_item_sections,
        to_column=lambda v: json.dumps(v, separators=(",", ":")),
        from_column=parse_json,
    ),
)


def _settings(value_of: Callable[[Setting], object]) -> Portable:
    """Settings with each one's value, None leaving its key out. So does `{}`, the arrangement of
    pages nobody has arranged."""
    values = ((s.key, value_of(s)) for s in SETTINGS)
    return cast("Portable", {key: v for key, v in values if v is not None and v != {}})


def normalise_portable(v: Mapping[str, object]) -> Portable:
    """A body's or a file's settings. A value a setting doesn't take counts as not given."""

    def value(s: Setting) -> object:
        given = s.given(v)
        return s.blank if given is None else given

    return _settings(value)


def settings_from_row(row: Mapping[str, Any]) -> Portable:
    """The saved settings, from their row. NULL, or a value this version doesn't take, is not set:
    it reads as the setting's default, or the key is left out."""

    def value(s: Setting) -> object:
        stored = row[s.column]
        given = None if stored is None else s.read(s.from_column(stored))
        if given is not None:
            return given
        return s.blank if s.default is None else s.default

    return _settings(value)


def settings_to_save(
    raw: Mapping[str, object], saved: Portable | None, targets: Mapping[str, int | None]
) -> Portable:
    """The settings a write leaves the account with. One it doesn't give, or gives a value it
    doesn't take, stays as `saved` has it: a tab from before a setting sends none, and one that
    hasn't read it leaves it out, and neither is a change (F1). `itemSections: {}` is the default
    arrangement, sent. A daily target left out stays as the trackers have it (`targets`), whichever
    device or agent set it last, with or without settings saved."""
    kept: Mapping[str, Any] = {**(saved or {}), **targets}

    def value(s: Setting) -> object:
        for found in (s.given(raw), kept.get(s.key), s.default):
            if found is not None:
                return found
        return s.blank

    return _settings(value)


def settings_columns(settings: Portable) -> dict[str, object]:
    """The settings as their row holds them, by column; NULL for a key left out."""
    values: Mapping[str, Any] = settings
    return {s.column: s.to_column(values[s.key]) if s.key in values else None for s in SETTINGS}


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
