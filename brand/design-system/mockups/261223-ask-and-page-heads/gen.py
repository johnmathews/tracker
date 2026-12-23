"""Writes index.html from the template's frame and the options below. Run: python3 gen.py"""

import json
import re
from pathlib import Path

HERE: Path = Path(__file__).parent
PAGE: Path = HERE / "index.html"


def device(label: str, theme: str = "light", cls: str = "", **cfg: object) -> str:
    data = json.dumps(cfg, separators=(",", ":"))
    return (
        f'<div class="{cls}"><p class="caption device-label">{label}</p>'
        f"<div class=\"device\" data-theme=\"{theme}\" data-cfg='{data}'></div></div>"
    )


def option(key: str, title: str, text: str, body: str, rec: bool = False) -> str:
    mark = " data-recommended" if rec else ""
    return (
        f'<section class="option"{mark} id="{key}"><div class="option-head"><h3 class="title-2">{title}</h3>'
        f'<span class="label option-tag">Option {key[-1].upper()}</span></div><p class="body">{text}</p>{body}</section>'
    )


def question(n: int, title: str, text: str) -> str:
    return f'<header class="mockup-head"><h2 class="title-1" id="q{n}">{n}. {title}</h2><p class="body">{text}</p></header>'


def keys(mode: str) -> str:
    return "".join(
        f'<div><p class="caption device-label">{t.capitalize()}</p><div class="keys" data-theme="{t}" data-mode="{mode}"></div></div>'
        for t in ("light", "dark")
    )


BIG: dict[str, object] = {"W": 2576, "H": 1281}
LAP: dict[str, object] = {"W": 1440, "H": 900}
PH: dict[str, object] = {"W": 390, "H": 844}
duo = '<div class="duo">{}</div>'.format

parts: list[str] = [
    '<header class="mockup-head"><p class="caption mockup-meta">Mockup · 2026-12-23 · Tracker</p>'
    '<h1 class="title-1">Ask, the way back, and Programmes</h1>'
    '<p class="body"><b>Decided on 2026-12-23: A for all four questions.</b></p><p class="body">Four questions. Menu works in every window, so press the three lines to see the sidebar on these pages.</p>'
    '<p class="body">In every option: Ask shows the document view with no switch, and M or Q opens the sidebar on every page. '
    "H goes to your first tracker from anywhere. B and Esc go back one step.</p></header>",
    question(1, "The top of every page", "How Ask, Programmes, a programme and Progress say where you are and how to get back. Today each has a bare arrow, with the title under it."),
    device("Today, on a laptop", **LAP, head="now", wide=""),
    option("q1a", "The tracker’s own top line", "Menu stands where it does on a tracker, the title is centred at the same size, and the way back is the tracker’s name. A programme opened from Programmes says Programmes there instead.",
           device("Laptop", **LAP, head="a") + duo(device("Dark", "dark", **LAP, head="a") + device("The sidebar open on Ask", **LAP, head="a", side=True)) + duo(device("Phone", cls="phone", **PH, head="a") + device("Phone, dark", "dark", "phone", **PH, head="a")), True),
    option("q1b", "The title at the left", "The same Menu and named way back, with the title under them at the left, as today.",
           device("Laptop", **LAP, head="b") + duo(device("Dark", "dark", **LAP, head="b") + device("Phone", cls="phone", **PH, head="b"))),
    option("q1c", "The arrow alone", "As A, but the way back stays an arrow, with its name in a tooltip.",
           device("Laptop", **LAP, head="c") + duo(device("Dark", "dark", **LAP, head="c") + device("Phone", cls="phone", **PH, head="c"))),
    question(2, "Ask’s answer, wider and centred", "The answer’s lines are 40% longer, 95 characters from 68, and the question box is as wide as the text. On a window without the room, the text takes what there is. A phone stays as it is."),
    device("Today, on a window the size of yours", **BIG, head="now", wide=""),
    option("q2a", "The question beside the answer", "Your question stays at the left of its answer, and the two are centred together.",
           device("A window the size of yours", **BIG) + duo(device("Dark", "dark", **BIG) + device("Laptop", **LAP)), True),
    option("q2b", "The question above the answer", "One column in the middle of the page, with your question as its heading.",
           device("A window the size of yours", **BIG, wide="wide stack") + duo(device("Dark", "dark", **BIG, wide="wide stack") + device("Laptop", **LAP, wide="wide stack"))),
    question(3, "The shortcuts list, opened on Ask", "A, E and the week’s keys only work on a tracker. T, P, S and C work on the week alone today, and would work on every page."),
    option("q3a", "Greyed", "The keys that don’t work here are grey, and their headings say why.", duo(keys("grey")), True),
    option("q3b", "Left out", "The list shows only the keys that work on this page. It is shorter, but you can’t look up a tracker’s keys from here.", duo(keys("hide"))),
    question(4, "Programmes, checked against the tracker", "What I found. Edit and Build a programme are buttons that missed the page’s sizes, so they are smaller than the ones beside them. "
             "The other buttons are 60 units tall, where an activity’s window has 36. Its names are smaller than the tracker’s, and its text is larger."),
    device("Today, on a window the size of yours", **BIG, view="prog", head="now", compact=False),
    device("Today’s Add tab", **{**BIG, "H": 900}, view="add", head="now", compact=False),
    option("q4a", "The tracker’s sizes", "Names and text are the tracker’s, buttons are the activity window’s, and every button on a line matches. The top follows question 1.",
           device("A window the size of yours", **BIG, view="prog") + duo(device("Dark", "dark", **LAP, view="prog") + device("The Add tab", **LAP, view="add")), True),
    option("q4b", "Only the faults", "Edit and Build a programme match their neighbours. The large buttons and the text stay.",
           device("A window the size of yours", **BIG, view="prog", compact=False, fixed=True) + duo(device("Dark", "dark", **LAP, view="prog", compact=False, fixed=True) + device("The Add tab", **LAP, view="add", compact=False, fixed=True))),
    '<section class="option"><h2 class="title-2">Contrast</h2><ul class="measures caption">'
    '<li data-fg="var(--ink-secondary)" data-bg="var(--canvas)" data-min="4.5">The way back</li>'
    '<li data-fg="var(--ink-secondary)" data-bg="var(--tile)" data-min="4.5">The way back, under the pointer</li>'
    '<li data-fg="var(--ink-secondary)" data-bg="var(--panel)" data-min="4.5">A greyed key</li></ul></section>',
]

text: str = PAGE.read_text()
body: str = '<main class="mockup-page">\n' + "\n".join(parts) + "\n</main>\n<script src=\"proto.js\"></script>"
text = re.sub(r"<main.*?</main>(\n<script src=\"proto.js\"></script>)?", lambda _: body, text, flags=re.S)
if "proto.css" not in text:
    text = text.replace('<link rel="stylesheet" href="tokens.css">', '<link rel="stylesheet" href="tokens.css">\n<link rel="stylesheet" href="proto.css">')
PAGE.write_text(text)
