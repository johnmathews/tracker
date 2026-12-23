"""Write index.html for the calm-activity-modal mockup: `python3 gen.py`.

Every modal is drawn by `modal()` from the ItemPage card's compact markup, at u = 1, and a frame
zooms it to its screen (proto.css). The options only change the parts their question is about.
"""

from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).parent

X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
LIST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/></svg>'
CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
MINUS_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>'


def seg(label: str, options: list[str], chosen: str) -> str:
    buttons = "".join(
        f'<button type="button" aria-pressed="{"true" if o == chosen else "false"}">{o}</button>'
        for o in options
    )
    return f'<div class="kv"><span class="label">{label}</span><div class="seg" role="group" aria-label="{label}">{buttons}</div></div>'


def numbers(q2: str, phone: bool) -> str:
    cols = [("c-sets", "Sets", "3"), ("c-reps", "Reps", "12"), ("c-goal", "Times a week", "3")]
    if phone:
        rows = "".join(
            f'<div class="prow"><span class="label">{name}</span><span>{value}</span></div>'
            for _, name, value in cols
        )
        return f'<div class="prows">{rows}</div>'
    if q2 == "b":
        boxes = "".join(
            f'<label class="{c}"><span class="label">{name}</span><span class="bx">{value}</span></label>'
            for c, name, value in cols
        )
        return f'<div class="pboxes">{boxes}</div>'
    heads = "".join(f'<th scope="col">{name}</th>' for _, name, _ in cols)
    cells = "".join(
        f'<td class="{c}"><input value="{value}" aria-label="{name}"></td>' for c, name, value in cols
    )
    return f'<table class="ptable"><thead><tr>{heads}</tr></thead><tbody><tr>{cells}</tr></tbody></table>'


def plan(q2: str, phone: bool) -> str:
    return (
        '<section class="cm-sec"><h2>This week’s plan</h2><div class="cm-in">'
        + numbers(q2, phone)
        + seg("Measure", ["Reps", "Time", "Steps", "Run"], "Reps")
        + seg("Sides", ["Per set", "Each side"], "Per set")
        + seg("Weight", ["Bodyweight", "In kg"], "Bodyweight")
        + '<p class="fromline">Changes count from today, <strong>Wed 23 Dec</strong>. <u>Change day</u></p>'
        + "</div></section>"
    )


MENU = (
    '<ul class="menu" role="listbox" aria-label="Groups">'
    '<li role="option" aria-selected="true"><span>Core</span><span>3 activities</span></li>'
    '<li role="option" aria-selected="false"><span>Cooldown</span><span>2 activities</span></li>'
    '<li role="option" aria-selected="false"><span>New group “Co”</span></li>'
    "</ul>"
)


def group_section(state: str) -> str:
    if state == "empty":
        return (
            '<section class="cm-sec"><h2>Group</h2><div class="cm-in">'
            '<input placeholder="Add to a group" aria-label="Group">'
            '<p class="fromline">Activities in a group fold together in the week.</p>'
            "</div></section>"
        )
    if state == "menu":
        return (
            '<section class="cm-sec" style="position:relative;z-index:2"><div class="cm-hl"><h2>Group</h2>'
            f'<button type="button" class="qbtn">{MINUS_ICON}Remove from group</button></div><div class="cm-in">'
            '<div class="rel"><span class="gsec-line" style="gap:0">Co<span class="caret"></span></span>' + MENU + "</div>"
            '<p class="fromline">With Pull-ups, Dips and Rows.</p>'
            "</div></section>"
        )
    return (
        '<section class="cm-sec"><div class="cm-hl"><h2>Group</h2>'
        f'<button type="button" class="qbtn">{MINUS_ICON}Remove from group</button></div><div class="cm-in">'
        '<input value="Upper body" aria-label="Group">'
        '<p class="fromline">With Pull-ups, Dips and Rows.</p>'
        "</div></section>"
    )


def right(q3: str, state: str) -> str:
    out = group_section(state) if q3 == "2" else ""
    out += (
        '<section class="cm-sec"><div class="cm-hl"><h2>Notes</h2>'
        '<span class="sw">Show in the week <span class="track"><span class="thumb"></span></span></span></div>'
        '<div class="cm-in"><p class="note-body">Elbows at 45°. Slow on the way down.</p></div></section>'
        '<section class="cm-sec"><h2>Details</h2><div class="cm-in">'
        '<div class="kv"><span class="label">Equipment</span><input value="Floor"></div>'
        '<div class="kv"><span class="label">Muscle groups</span><input value="Chest, triceps"></div>'
        '<div class="kv"><span class="label">Link</span><input placeholder="Add a link"></div>'
        "</div></section>"
    )
    return out


def name_and_group(q3: str, state: str) -> str:
    """The head's name and, for Option 1 or today, the group beside it."""
    name = '<h1 class="title-1">Push-ups</h1>'
    if q3 == "today":
        return (
            f"{name}"
            '<div class="cm-group"><span class="label">Group</span><input value="Upper body" aria-label="Group"></div>'
        )
    if q3 == "2":
        return name
    if state == "empty":
        grp = '<span class="grp empty">Add to a group</span>'
    elif state == "menu":
        grp = f'<span class="grp empty rel" style="color:var(--ink)">Co<span class="caret"></span>{MENU}</span>'
    else:
        grp = '<span class="grp">(Upper body)</span>'
    return f'<span class="g1">{name}{grp}</span>'


def modal(q1: str = "today", q2: str = "today", q3: str = "1a", state: str = "set",
          phone: bool = False, close: bool = False) -> str:
    attrs = f'data-q1="{q1}" data-q2="{q2}" data-q3="{q3}"'
    today_th = " today-th" if q2 == "today" else ""
    close_btn = f'<button type="button" class="ib" aria-label="Close">{X_ICON}</button>' if close else ""
    foot = (
        f'<div class="cm-foot"><span class="btn start">{LIST_ICON}Options</span>'
        f'<span class="btn save">{CHECK_ICON}Save</span></div>'
    )
    if phone:
        cols = f'<div class="cm-cols"><div class="cm-col">{plan(q2, True)}{right(q3, state)}</div></div>'
        return (
            f'<div class="sheet{today_th}" {attrs}>'
            f'<div class="cm-body"><div class="p-title">{name_and_group(q3, state)}</div>{cols}</div>{foot}</div>'
        )
    cols = (
        f'<div class="cm-cols"><div class="cm-col">{plan(q2, False)}</div>'
        f'<div class="cm-col">{right(q3, state)}</div></div>'
    )
    return (
        f'<div class="sheet{today_th}" {attrs}>'
        f'<div class="cm-head"><div class="cm-id">{name_and_group(q3, state)}</div>{close_btn}</div>'
        f'<div class="cm-body">{cols}</div>{foot}</div>'
    )


SCREENS = {
    "desktop": (1440, 840, 1.35, 0.8, "1920 × 1080 desktop, cropped to the modal"),
    "laptop": (1280, 800, 1.0, 0.9, "1280 × 800 laptop"),
    "phone": (390, 844, 1.0, 1.0, "390 × 844 phone"),
}


def frame(screen: str, theme: str, body: str, note: str = "") -> str:
    w, h, z, k, name = SCREENS[screen]
    cls = "frame phone" if screen == "phone" else "frame"
    cap = f"{name}, {theme}" + (f". {note}" if note else "")
    return (
        f'<figure style="margin:0"><div class="{cls}" data-theme="{theme}" '
        f'style="--w:{w};--h:{h};--k:{k};--z:{z}"><div class="screen">{body}</div></div>'
        f'<figcaption class="cap">{cap}</figcaption></figure>'
    )


def pair(screen: str, body: str, note: str = "") -> str:
    return f'<div class="stack">{frame(screen, "light", body, note)}{frame(screen, "dark", body, note)}</div>'


def phones(*bodies: tuple[str, str]) -> str:
    figs = "".join(frame("phone", theme, body, note) for body, note in bodies for theme in ("light", "dark"))
    return f'<div class="phones">{figs}</div>'


def option(oid: str, title: str, tag: str, text: str, inner: str, measures: str = "",
           recommended: bool = False) -> str:
    rec = " data-recommended" if recommended else ""
    ms = f'<ul class="measures caption">{measures}</ul>' if measures else ""
    return (
        f'<section class="option" id="{oid}"{rec} aria-labelledby="{oid}-h">'
        f'<div class="option-head"><h3 class="title-2" id="{oid}-h">{title}</h3>'
        f'<span class="label option-tag">{tag}</span></div>'
        f'<p class="body">{text}</p>{inner}{ms}</section>'
    )


def measure(fg: str, bg: str, minimum: str, text: str) -> str:
    return f'<li data-fg="{fg}" data-bg="{bg}" data-min="{minimum}">{text}</li>'


LABS = (
    '<div class="labs"><div class="kv" style="grid-template-columns:auto auto;justify-content:start;column-gap:16px">'
    '<span class="label">Activity group</span><div class="seg" role="group" aria-label="Activity group">'
    '<button type="button" aria-pressed="true">Name line</button><button type="button" aria-pressed="false">Section</button></div></div>'
    '<p class="fromline" style="font-size:14px;line-height:20px;margin-top:6px">Where an activity’s group shows: in brackets after its name, or as a section of its own.</p></div>'
)


def build() -> str:
    today = pair("desktop", modal(close=True, q3="today"), "Today, with × and the Group label")

    q1 = "".join([
        option("q1a", "A. A quiet chosen segment", "Question 1 · Option A",
               "The switch sits on the panel, as the table does. The chosen segment is a pale fill "
               "(tile-hover) inside a 1.5px ink ring, with ink words. Same height as today.",
               pair("desktop", modal(q1="a")),
               measure("var(--ink)", "var(--candidate-seg-fill)", "4.5", "Words on the chosen fill")
               + measure("var(--candidate-seg-ring)", "var(--panel)", "3", "The ring that marks the choice"),
               recommended=True),
        option("q1b", "B. Ink kept, shorter", "Question 1 · Option B",
               "The chosen segment stays ink, but each segment is 26px, 4px above and below the "
               "words, instead of 34px.",
               pair("desktop", modal(q1="b")),
               measure("var(--on-ink)", "var(--ink)", "4.5", "Words on the chosen segment")),
        option("q1c", "C. A softer ink", "Question 1 · Option C",
               "The chosen segment is ink-secondary instead of ink, with the same light words. Same height.",
               pair("desktop", modal(q1="c")),
               measure("var(--on-ink)", "var(--candidate-seg-soft)", "4.5", "Words on the chosen segment")
               + measure("var(--candidate-seg-soft)", "var(--panel)", "3", "The chosen segment against the panel")),
    ])

    q2 = "".join([
        option("q2a", "A. The table at the labels’ size", "Question 2 · Option A",
               "The headings grow with the screen, as Measure, Sides and Weight do: 16px on a laptop, "
               "21.6px here. The lines inside the table turn the quieter line colour; its edge stays. "
               "Drawn with question 1’s option A.",
               pair("desktop", modal(q1="a", q2="a")),
               measure("var(--control-border)", "var(--tile)", "3", "The table’s edge on the tile"),
               recommended=True),
        option("q2b", "B. A box for each number", "Question 2 · Option B",
               "No table: each number has its own box with its label over it, as In kg’s box is drawn. "
               "Labels at the labels’ size. Drawn with question 1’s option A.",
               pair("desktop", modal(q1="a", q2="b")),
               measure("var(--control-border)", "var(--tile)", "3", "A box’s edge on the tile")),
    ])

    q3 = "".join([
        option("q3a", "Option 1, A. The group at the name’s size", "Question 3 · Option 1 A",
               "No Group label. A grouped activity reads “Push-ups (Upper body)”, the group in the "
               "name’s serif at its size, in ink-secondary. A press on it edits it, with the groups "
               "offered under it. With no group, “Add to a group” sits there instead.",
               pair("laptop", modal(q3="1a"))
               + '<div class="closeups">'
               + frame("laptop", "light", modal(q3="1a", state="empty"), "No group yet")
               + frame("laptop", "light", modal(q3="1a", state="menu"), "Editing: typing “Co” offers Core, Cooldown and a new group")
               + "</div>",
               measure("var(--ink-secondary)", "var(--panel)", "4.5", "The group on the panel"),
               recommended=True),
        option("q3b", "Option 1, B. The group at the text size", "Question 3 · Option 1 B",
               "The same, but the group in the sans at the text size, 16px on a laptop, so it reads as a note on the name.",
               frame("laptop", "light", modal(q3="1b")),
               measure("var(--ink-secondary)", "var(--panel)", "4.5", "The group on the panel")),
        option("q3c", "Option 2. A Group section", "Question 3 · Option 2",
               "A section headed Group, at the size of Notes, first in the right column (Options › "
               "Arrange moves or hides it). Its field changes the group, and typing a new name "
               "makes one. Remove from group sits on the heading line, as Notes’ switch does. "
               "Under the field, the group’s other activities. Nothing in the head but the name.",
               pair("laptop", modal(q3="2"))
               + '<div class="closeups">'
               + frame("laptop", "light", modal(q3="2", state="empty"), "No group yet: no Remove")
               + frame("laptop", "light", modal(q3="2", state="menu"), "Changing: typing “Co” offers Core, Cooldown and a new group")
               + "</div>"),
        option("q3d", "On a phone", "Question 3 · Both options",
               "Option 1 puts the group after the name, wrapping under it when it is long. Option 2’s "
               "section comes after the plan.",
               phones((modal(q3="1a", phone=True), "Option 1 A"), (modal(q3="2", phone=True), "Option 2"))),
        option("q3e", "In Settings › Labs", "Question 3 · The switch",
               "Labs gains Activity group, with Name line (Option 1) first and chosen for every account.",
               f'<div class="panes"><div class="pane" data-theme="light">{LABS}</div><div class="pane" data-theme="dark">{LABS}</div></div>'),
    ])

    together = pair("desktop", modal(q1="a", q2="a"), "Question 1 A and question 2 A, with Option 1 A")

    tpl = (HERE / "page.html").read_text()
    return (
        tpl.replace("{{TODAY}}", today)
        .replace("{{Q1}}", q1)
        .replace("{{Q2}}", q2)
        .replace("{{Q3}}", q3)
        .replace("{{TOGETHER}}", together)
    )


if __name__ == "__main__":
    (HERE / "index.html").write_text(build())
    print("wrote index.html")
