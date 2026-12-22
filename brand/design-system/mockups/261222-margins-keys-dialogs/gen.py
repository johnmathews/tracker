"""Writes index.html from the options below (run it, then mockup.py build)."""
import html, json, pathlib, re
here = pathlib.Path(__file__).parent
tpl = (here / "../261221-sidebar/index.html").read_text()
style = re.search(r"<style>.*?</style>", tpl, re.S).group(0)
measure = re.findall(r"<script>\s*// Measures.*?</script>", tpl, re.S)[0]
def dev(cap, **cfg):
    return f'<p class="caption pane-label">{cap}</p><div class="device" data-cfg="{html.escape(json.dumps(cfg))}"></div>'
def panes(ds, wide=False, themes=("light", "dark")):
    return f'<div class="panes{" one" if wide else ""}">' + "".join(f'<div class="pane" data-theme="{t}"><p class="label pane-label">{t.title()}</p>{"".join(ds)}</div>' for t in themes) + "</div>"
def q(n, title, body): return f'<section class="option"><div class="option-head"><h2 class="title-2" id="q{n}">{n}. {title}</h2></div><p class="body">{body}</p></section>'
def opt(i, title, body, content, rec=False, tag=True):
    t = f'<span class="label option-tag">Option {i[-1].upper()}</span>' if tag else ""
    return f'<section class="option" id="{i}"{" data-recommended" if rec else ""}><div class="option-head"><h3 class="title-2">{title}</h3>{t}</div><p class="body">{body}</p>{content}</section>'
BIG, LAP = dict(W=2576, H=1281), dict(W=1440, H=900)
def margins(pad):
    d = [dev("Your big screen, 2576 × 1281. Press Menu, then Close", **BIG, pad=pad), dev("The same with the menu open", **BIG, pad=pad, view="side")]
    e = [dev("Laptop, 1440 × 900", **LAP, pad=pad), dev("Laptop, menu open", **LAP, pad=pad, view="side"), dev("Laptop, Edit plan: the grips go in front of the names", **LAP, pad=pad, view="edit")]
    return panes(d, wide=True, themes=("light",)) + panes(e)
def text(t): return panes([dev("Your big screen, its left third", **BIG, text=t, view="side", crop=[0, 0, 1000, 1281]), dev("Laptop, its left half", **LAP, text=t, view="side", crop=[0, 0, 702, 900])])
def dlg(view, look, crop, cap="Laptop, 1440 × 900"): return panes([dev(cap, **LAP, view=view, look=look, crop=crop)])
body = [
 q(1, "The page’s margins", "Menu and Close now sit in exactly the same place, and the sidebar’s icons and headings line up with the activity names. The week widens to fill the room. The margins are 77px on your big screen today."),
 opt("q1a", "A. Half of today’s", "24 units: 38px on your big screen, 27px on a laptop. In Edit plan the grips no longer fit beside the week, so they stand in front of the names, as on your phone.", margins("a"), rec=True),
 opt("q1b", "B. As wide as it goes", "16 units: 26px on your big screen, 18px on a laptop. The menu button’s own box nearly touches the window’s edge.", margins("b")),
 q(2, "The sidebar’s text", "It is a fixed 16px today, so it stays small while the week grows. Both options grow with the window, icons and width too."),
 opt("q2a", "A. The size of labels everywhere else", "The same as Measure, Sides and Weight in the activity modal: 30px on your big screen, 21px on a laptop.", text("a"), rec=True),
 opt("q2b", "B. A step smaller", "26px on your big screen, 18px on a laptop. The sidebar is a little narrower.", text("b")),
 q(3, "The ? list", "Every shortcut, with the new ones: C for Ask, T for New tracker and D for Delete tracker. Esc, × or ? again closes it."),
 opt("q3a", "A. Two columns", "Everything in one look, with no scrolling.", dlg("keys", "a", [220, 130, 1000, 640]), rec=True),
 opt("q3b", "B. One column", "Narrower and taller. It scrolls on a small window.", dlg("keys", "b", [220, 0, 1000, 900])),
 q(4, "The delete dialogs", "The activity modal’s look for every delete question: a line under the title, a line over the buttons, and the pale red Delete."),
 opt("q4a", "A. Cancel stays plain", "Delete is the only coloured button, so it’s clear which one acts.", dlg("delete", "a", [320, 250, 800, 400]), rec=True),
 opt("q4b", "B. A green Keep", "Delete and a green button side by side, like Delete and Save. The green tick reads “Keep”, as there is nothing to save here.", dlg("delete", "b", [320, 250, 800, 400])),
 q(5, "Options at the foot", "As you asked, so there is nothing to pick: Options at the left, on the line of Delete and Save. While you arrange the sections it reads “Done”, in the same place."),
 opt("q5a", "The activity modal", "Adding an activity has Options and Save.", panes([dev("Laptop, 1440 × 900", **LAP, view="act", crop=[170, 200, 1100, 500]), dev("Phone", W=390, H=844, view="act")]), tag=False),
]
measures = [("error-ink", "danger-fill", "Delete"), ("save-ink", "save-fill", "Keep and Save"), ("ink-secondary", "panel", "A shortcut’s letter in the sidebar"), ("ink", "tile", "A key in the ? list"), ("ink-secondary", "canvas", "A grip on the page")]
ms = "".join(f'<li data-fg="var(--{a})" data-bg="var(--{b})" data-min="4.5">{t}</li>' for a, b, t in measures)
title = "Margins, sidebar text, shortcuts and delete"
(here / "index.html").write_text(f'''<!DOCTYPE html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="claude:search" content="A design mockup for a weekly training tracker with four choices: the page's margins, the sidebar's text size, a keyboard shortcuts list, and the delete dialogs' buttons. Windows drawn at real size in light and dark.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="proto.css">
{style}
<main class="mockup-page">
<header class="mockup-head"><p class="caption mockup-meta">Mockup · 2026-12-22 · Tracker</p><h1 class="title-1">{title}</h1>
<p class="body">Four calls, and one change to look over. Menu and Close work in the windows of question 1.</p></header>
{"".join(body)}
<section class="option"><div class="option-head"><h2 class="title-2">Contrast</h2></div><ul class="measures caption">{ms}</ul></section>
</main>
<script src="proto.js"></script>
{measure}
''')
