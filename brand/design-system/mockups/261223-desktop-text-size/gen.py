"""Writes index.html from the options below (run it, then mockup.py build)."""
import html, json, pathlib, re
here = pathlib.Path(__file__).parent
tpl = (here / "../261221-sidebar/index.html").read_text()
style = re.search(r"<style>.*?</style>", tpl, re.S).group(0)
measure = re.findall(r"<script>\s*// Measures.*?</script>", tpl, re.S)[0]
def dev(cap, **cfg):
    return f'<p class="caption pane-label">{cap}</p><div class="device" data-cfg="{html.escape(json.dumps(cfg))}"></div>'
def panes(body, wide=False, themes=("light", "dark")):
    return f'<div class="panes{" one" if wide else ""}">' + "".join(f'<div class="pane" data-theme="{t}"><p class="label pane-label">{t.title()}</p>{body}</div>' for t in themes) + "</div>"
def q(n, title, body): return f'<section class="option"><div class="option-head"><h2 class="title-2" id="q{n}">{n}. {title}</h2></div><p class="body">{body}</p></section>'
def opt(i, title, body, content, rec=False):
    return f'<section class="option" id="{i}"{" data-recommended" if rec else ""}><div class="option-head"><h3 class="title-2">{title}</h3><span class="label option-tag">Option {i[-1].upper()}</span></div><p class="body">{body}</p>{content}</section>'
LAP, BIG = dict(W=1288, H=645), dict(W=1850, H=1142)
def size(v, details="follow"):
    return panes(dev("A laptop window, 1288 × 645: the names", **LAP, names=v, details=details, crop=[0, 0, 640, 645])
      + dev("A big window, 1142 tall: the sidebar", **BIG, side=v, view="side", crop=[0, 0, 640, 1142]))
def labs(kind, pre):
    ctl = lambda k, l: f'<div data-control="{kind}" data-for="{k}" data-label="{l}"></div>'
    hint = "A share of the size they had: 100% is the old size. On a laptop or desktop only." if kind == "step" else "Large is the size they had. On a laptop or desktop only."
    return f'<div class="labs"><h3 class="title-2">Labs</h3><div class="controls">{ctl("names", "Activity names")}{ctl("side", "Sidebar text")}</div><p class="caption hint">{hint}</p></div>'
body = [
 '<section class="option"><div class="option-head"><h2 class="title-2">Try it</h2></div><p class="body">Press − and + and watch both windows. 100% is today. Menu and Close work too.</p>'
 '<div class="controls bar"><div data-control="step" data-for="names" data-label="Activity names"></div><div data-control="step" data-for="side" data-label="Sidebar text"></div>'
 '<div class="field"><span class="label" id="g-d">Sets, reps and notes</span><div class="seg" role="group" aria-labelledby="g-d"><button type="button" class="label" data-details="follow">Shrink too</button><button type="button" class="label" data-details="stay">Stay</button></div></div></div>'
 + dev("A laptop window, 1288 × 645, as in your first screenshot", **LAP, live=True) + dev("A big window, 1142 tall, as in your second", **BIG, live=True, view="side") + '</section>',
 q(1, "How much smaller", "The size everyone gets until they change it. Any mix works, such as names at 90% and the sidebar at 80%."),
 opt("q1a", "A. 90%", "A little smaller. Names go from 22px to 20px on the laptop window, and the sidebar from 27px to 24px on the big one.", size(90), rec=True),
 opt("q1b", "B. 80%", "Clearly smaller. Names at 17px on the laptop window, the sidebar at 22px on the big one.", size(80)),
 opt("q1c", "Today, 100%", "To compare.", size(100)).replace("Option C", "Now"),
 q(2, "Sets, reps and notes", "On a small laptop window the names are already close in size to “3 × 12” and the notes."),
 opt("q2a", "A. They shrink with the names", "The name stays clearly the biggest thing in its row. They never go under 16px.", panes(dev("Names at 90%", **LAP, names=90, crop=[0, 90, 640, 400])), rec=True),
 opt("q2b", "B. They stay as they are", "Only the names change. At 90% a name is 20px beside 18px.", panes(dev("Names at 90%", **LAP, names=90, details="stay", crop=[0, 90, 640, 400]))),
 q(3, "The control in Labs", "Both work here, and move the windows at the top."),
 opt("q3a", "A. Steps of 5%", "Fine tuning, from 70% to 110%.", panes(labs("step", "a")), rec=True),
 opt("q3b", "B. Small, Medium, Large", "Three sizes: 80%, 90% and 100%.", panes(labs("seg", "b"))),
]
measures = [("ink", "canvas", "A name"), ("ink-secondary", "canvas", "Sets, reps and notes"), ("ink", "panel", "A sidebar item"), ("ink-secondary", "panel", "A key and the email")]
ms = "".join(f'<li data-fg="var(--{a})" data-bg="var(--{b})" data-min="4.5">{t}</li>' for a, b, t in measures)
def width(w, least):
    return panes(dev("Your window, 1850 × 1142", **BIG, names=90, side=75, view="side", width=w, least=least, crop=[0, 0, 900, 1142])
      + dev("A small laptop window, 1288 × 645", **LAP, names=90, side=75, view="side", width=w, least=least, crop=[0, 0, 640, 645]))
new = [
 q(4, "How wide the sidebar is", "On a laptop or desktop, with its text at 75%. A phone keeps its width, upright and on its side."),
 opt("q4a", "A. As narrow as its text", "Three quarters of today’s width, as the text is three quarters of its size. On your window it goes from 485px to 364px. The email still shows whole.", width(255, 260), rec=True),
 opt("q4b", "B. A little narrower", "On your window, 428px.", width(300, 280)),
 opt("q4c", "C. As tight as it goes", "On your window, 314px. Too tight for an email as long as this one, which ends in “…”.", width(220, 250)),
 opt("q4d", "Today", "To compare: 485px on your window.", width(340, 320)).replace("Option D", "Now"),
]
settled = {1: "decided: names 90%, sidebar 75%", 2: "decided: A", 3: "decided: A"}
for n, words in settled.items():
    body = [re.sub(rf'(id="q{n}">[^<]*)', rf'\1 ({words})', b) for b in body]
body = [re.sub(r'(id="q4">[^<]*)', r'\1 (decided: B)', b) for b in new] + body
title = "Smaller names and sidebar text on a laptop"
(here / "index.html").write_text(f'''<!DOCTYPE html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="claude:search" content="A design mockup for a weekly training tracker: how much smaller the activity names and the sidebar's text are on a laptop, and the control in Labs that tunes them. Live steppers move real-size windows.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="proto.css">
{style}
<main class="mockup-page">
<header class="mockup-head"><p class="caption mockup-meta">Mockup · 2026-12-23 · Tracker</p><h1 class="title-1">{title}</h1>
<p class="body">All four questions are settled. A phone and a tablet stay exactly as they are.</p></header>
{"".join(body)}
<section class="option"><div class="option-head"><h2 class="title-2">Contrast</h2></div><ul class="measures caption">{ms}</ul></section>
</main>
<script src="proto.js"></script>
{measure}
''')
