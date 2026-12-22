"""Writes index.html from the options below (run it, then mockup.py build)."""
import html, json, re, pathlib
here = pathlib.Path(__file__).parent
tpl = pathlib.Path(here / "../261221-sidebar/index.html").read_text()
style = re.search(r"<style>.*?</style>", tpl, re.S).group(0)
measure = re.findall(r"<script>\s*// Measures.*?</script>", tpl, re.S)[0]
def dev(cap, **cfg):
    return f'<p class="caption pane-label">{cap}</p><div class="device" data-cfg="{html.escape(json.dumps(cfg))}"></div>'
def panes(*ds):
    return '<div class="panes">' + "".join(f'<div class="pane" data-theme="{t}"><p class="label pane-label">{t.title()}</p>{"".join(ds)}</div>' for t in ("light", "dark")) + "</div>"
def q(n, title, body): return f'<section class="option"><div class="option-head"><h2 class="title-2" id="q{n}">{n}. {title}</h2></div><p class="body">{body}</p></section>'
def opt(i, title, body, *ds, rec=False):
    return f'<section class="option" id="{i}"{" data-recommended" if rec else ""}><div class="option-head"><h3 class="title-2">{title}</h3><span class="label option-tag">Option {i[-1].upper()}</span></div><p class="body">{body}</p>{panes(*ds)}</section>'
L, F = dict(shape="laptop"), dict(shape="phone")
foot = [880, 620, 400, 130]
body = [
 q(1, "Grouping while you drag", "Today the middle half of every row groups, and a row lined up with its new place sits exactly there. A row also has to travel its whole height before the others make room; in both options below that is now half. Drag a grip in any window to try it."),
 opt("q1a", "A. Slide right to group", "Dragging up and down only moves a row, in and out of the list. To group it, slide it right about 36px: it steps in, the row above it lights up, and a tag names the group. Slide back to cancel.", dev("Laptop. Drag Squats up, then right", **L, group="slide"), dev("Phone", **F, group="slide"), rec=True),
 opt("q1b", "B. Hold still to group", "Dragging only moves a row until it stays still over another row for half a second. A pause over the right place, to check it before letting go, groups too.", dev("Laptop. Drag Squats onto Push-ups and wait", **L, group="hold"), dev("Phone", **F, group="hold")),
 q(2, "The phone’s grips", "Both put the grips on the left. The boxes don’t move."),
 opt("q2a", "A. In front of the name", "The dots start on the page’s left edge line, and names and notes move right 26px while you edit.", dev("Phone, Edit plan", **F, grip="line"), rec=True),
 opt("q2b", "B. In the margin", "Names stay where they are. The dots sit 2px from the screen’s edge, where a swipe back starts, and their touch area covers the start of each name.", dev("Phone, Edit plan", **F, grip="margin")),
 q(3, "Save’s green", "Save finishes and closes, in the activity modal and in Edit plan, in one look for both. A phone’s band keeps the tick alone. The modal’s Options button is here too."),
 opt("q3a", "A. Pale green", "Green words on a pale fill: Delete’s twin, as you described.", dev("The modal", **L, view="modal", save="pale"), dev("Edit plan’s line, laptop", **L, save="pale", crop=[900, 0, 540, 110]), dev("Phone, the modal", **F, view="modal", save="pale"), dev("Phone, Edit plan’s line", **F, save="pale", crop=[0, 0, 390, 90]), rec=True),
 opt("q3b", "B. Solid green", "The green Done has now. Stronger than Delete beside it.", dev("The modal’s foot", **L, view="modal", save="solid", crop=[700, 560, 560, 160]), dev("Edit plan’s line, laptop", **L, save="solid", crop=[900, 0, 540, 110]), dev("Phone, Edit plan’s line", **F, save="solid", crop=[0, 0, 390, 90])),
 q(4, "Space in the sidebar", "The new order and names are in both. On a short window the space shrinks before anything has to scroll."),
 opt("q4a", "A. Roomier", "40px under Close and 56px between the groups (28px each today).", dev("Laptop", **L, view="side", space="even"), dev("Phone", **F, view="side", space="even")),
 opt("q4b", "B. Roomiest", "64px under Close and 88px between the groups, so the groups fill the height.", dev("Laptop", **L, view="side", space="open"), dev("Phone", **F, view="side", space="open"), rec=True),
]
measures = [("candidate-save-ink","candidate-save-fill","Save’s words on the pale green"),("candidate-save-ink","candidate-save-fill-hover","Save under the pointer"),("on-ink","pen","Save’s words on the solid green"),("error-ink","danger-fill","Delete’s words, for comparison"),("ink-secondary","canvas","A grip on the page"),("on-ink","ink","The tag")]
ms = "".join(f'<li data-fg="var(--{a})" data-bg="var(--{b})" data-min="4.5">{t}</li>' for a, b, t in measures)
title = "Save, grips, grouping and the sidebar’s space"
(here / "index.html").write_text(f'''<!DOCTYPE html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="claude:search" content="A design mockup for a weekly training tracker with four choices: how dragging a row groups it, where a phone's drag grips sit, the look of a green Save button, and the space between a sidebar's groups. Live windows in light and dark; readers drag the rows and pick an option for each.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="proto.css">
{style}
<main class="mockup-page">
<header class="mockup-head"><p class="caption mockup-meta">Mockup · 2026-12-22 · Tracker</p><h1 class="title-1">{title}</h1>
<p class="body">Four calls. The grips are live in every window: drag one. To try them at full size, on a phone too, <a href="try.html">open one window</a>.</p></header>
{"".join(body)}
<section class="option"><div class="option-head"><h2 class="title-2">Contrast</h2></div><ul class="measures caption">{ms}</ul></section>
</main>
<script src="proto.js"></script>
{measure}
''')
