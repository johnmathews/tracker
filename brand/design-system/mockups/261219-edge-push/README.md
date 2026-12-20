# How hard should it be to push past the edge of a tracker?

**Question:** how the page moves from a tracker to the next with a mouse wheel, a trackpad and a
finger (point 1 of John's feedback of 2026-12-19). John: "when i go to see the activities at the
bottom of the list i usually scroll too far and fall on to the next tracker, which is frustrating.
it should take a bit more scroll distance to push the app 'over the edge and on to the next
tracker'". He wants it for all inputs. Design D1, "edge push", from the run's research report
(`research/A-paging-and-boxes.md`).

Edge push stops every scroll at a tracker's edge. Moving on takes a second, deliberate push. Both
questions are decided; the constants stay on sliders in `try.html`, to tune by feel.

**Status:** decided (2026-12-19): edge push, option A (no hint), on every tracker

**Built:** K345 (2026-12-19/20), with the constants as drawn. One change in the build: moving up lands on the previous tracker's top on every device, not its foot as this page's rule 2 draws it. John, 2026-12-20: "Top, everywhere" (K116 for all). A move the wheel didn't make (a scrollbar drag, the keyboard) still goes up to the earlier screen's foot. John on the local stack, 2026-12-20: "the scroll works well with a mouse."

**Link:** https://claude.ai/artifact/UgamCarz8hWAbYxD1XBXgQ (its try page has the decided defaults and sliders)

A live prototype. `proto.js` and `proto.css` (from `261218-week-rows` and `261211-week-paging`)
draw the week band and three trackers as screens: Strength & Mobility with 15 rows (taller than the
window), Eating & Drinking with 3 rows, and Cardio with 6. `index.html` shows the decided
behaviour in scaled 1280 × 800 frames and a phone pair, light and dark. `try.html` is the page
itself at full size, for a laptop or an iPhone. Its panel switches to today's behaviour to
compare, tunes the constants and the theme, and writes out what the page is doing ("at its foot.
Push down: 2 of 4 clicks"). URL: `try.html?o=a|today&fit=1|0&ws=0.30&cl=4&ts=0.40&rs=650&t=light|dark`.

## 1. What the edge shows while you push (decided: A)

- **A. It just holds.** Nothing changes while you push; a finger's pull stretches the page and
  springs back if short. **Decided.**
- B (the arrow's ring fills) and C (B, and the tracker eases on) are off the page: "a good ui
  should not require hints."

## 2. Trackers that fit the window (decided: every tracker)

- **Every tracker pushes.** Every move between trackers takes the push. It reverses K95 ("scroll
  twice, move twice"). **Decided**, with two rules for every input:
  1. A scroll or swipe that scrolls a tracker never also moves on: it stops at the edge.
  2. A scroll or swipe that moves on never also scrolls the tracker it lands on.
- Only the edges of tall trackers (the round 1 recommendation) was not chosen.

## The behaviour

- **Wheel and trackpad.** A step that would cross the edge scrolls only to the edge. A gesture
  that moved the page inside the tracker has arrived: the rest of it (momentum, a fast spin) is
  held at the edge until the wheel is still for 150ms, or MomentumWatch sees a new swipe or click
  inside it (rule 1). After a move, the rest of the gesture is ignored on the new tracker (rule 2,
  K94). A new push from the edge builds up and moves on once it reaches `EDGE_WHEEL_SHARE` of
  the window under the band, or `EDGE_CLICKS` clicks. A push is forgotten after `EDGE_RESET_MS`
  with no push, or when you turn back.
- **How a click is told from a trackpad:** a wheel event with `deltaMode` lines, or one of 50px
  or more after 100ms with no wheel event. Its pixels don't count towards the trackpad sum; the
  steps of a fast spin (under 100ms apart) count as pixels.
- **Finger.** At the edge (resting on the tall tracker's foot stop, or a fitting tracker's top),
  the first `touchmove` past the edge is taken (`preventDefault` on a `passive: false` listener).
  The page doesn't scroll; the trackers move by a damped `translateY` (iOS's bounce formula), and
  snapping is off while they do. On lifting, a pull of `EDGE_TOUCH_SHARE` of the screen or more
  moves on; a shorter one springs back. A swipe that starts inside a tracker scrolls it natively;
  while it runs, the other trackers stop being snap positions, so the browser's own snap brings a
  drag or fling that went past the edge back to it (rule 1). A pull takes the whole touch, so
  nothing scrolls after the move (rule 2).
- **The page ends** are edges too: the same push wraps round (K92).

## The constants

Four clicks and 650ms are John's. The trackpad and finger values are the lead's equivalents,
to tune once he has tried them (the round 1 defaults, scaled the same way).

| Constant | Value | Slider | Meaning |
| --- | --- | --- | --- |
| `EDGE_CLICKS` | 4 (was 2) | 1–6 | mouse wheel clicks |
| `EDGE_WHEEL_SHARE` | 0.30 (was 0.15) | 0.05–0.60 | trackpad or fast spin: share of the window under the band (214px at 1280 × 800) |
| `EDGE_TOUCH_SHARE` | 0.40 (was 0.25) | 0.10–0.60 | finger: share of the screen (338px on a 390 × 844 iPhone) |
| `EDGE_RESET_MS` | 650 (was 400) | 200–1200 | a push is forgotten after this long without one |

## What stays

- One gesture moves one tracker; its momentum never moves a second (K94, K96). The sprint is
  260ms, a jump under reduced motion (K45).
- The ends wrap round (K92).
- ← and → move the week. A scrollbar drag and the keyboard settle on the nearer tracker at rest
  (K38). The arrows move at once.
- A wheel the other way stops a sprint (K89). A pinch and a sideways swipe stay the browser's.
- On touch the browser still snaps inside a tall tracker (K98, K101, K103, K118).

## What was checked, and what wasn't

Round 2, Playwright on Chromium, every check passing three runs in a row:

- **Mouse clicks** (`mouse.wheel`, 100px): the click that reaches the foot stops there; three more
  hold; the fourth moves on. Eating & Drinking (fits) holds three and moves at the fourth. Six
  clicks 700ms apart never move on.
- **Rule 1, wheel:** a 2400px stream from the tall tracker's top, and trackpad-like swipes of
  374, 757 and 1524px (synthetic wheel events every 16ms, with momentum) from inside, all stop at
  the foot and never move on.
- **Rule 2, wheel:** a swipe from the foot lands on Eating & Drinking's top and stays; a swipe up
  lands at Strength & Mobility's foot without scrolling it; a 1524px swipe past the end wraps to
  Strength & Mobility's top and stays there; a fast spin of eight clicks moves one tracker.
- **Touch** (390 × 844, CDP `Input.dispatchTouchEvent`): a 250px pull springs back; a 400px pull
  moves on and rests at the next top (rule 2), and up from Eating & Drinking it rests at Strength
  & Mobility's foot. A 600px flick, a slow 700px drag and a fast 700px drag from inside all end
  at the foot (rule 1).
- **Only a real device can check:** iOS Safari cancelling the first `touchmove`, iOS's snap
  honouring the snap positions switched off mid-swipe, the feel of the stretch, the address bar
  changing the height mid-pull, and real Mac mouse and trackpad deltas (the panel's "Last input"
  shows how each was read).

## Drawn differently from the app

- Folded, the "Back to" arrow sits at the end of the title's line, not centred, so it can't cover
  a long title. Cardio's rows are made up. Edit plan and short screens aren't drawn.

## Decision

Decided by John on 2026-12-19 (his words under Rounds, 2): edge push, option A, on every
tracker, with the two rules above and the values in The constants. Recorded as K345, with moving
up amended to land on the top (Built, above).

## Rounds

- **1, 2026-12-19:** the first options, as a live prototype.
- **2, 2026-12-19:** John's picks. Q1: "we defintiely want 'edge push' - option A with the
  mousewheel needing '4 clicks'. i havent tried with trackpad or finger, so give equivalent
  resistive values. i said to 'forget a push after' 650ms. i do not want the play the hint anyway
  - a good ui should not require hints." Q2: "Every tracker, and lets say that the scroll or swipe
  that scrolls a tracker cannot also be used to move to the next tracker, and a scroll that moves
  to another tracker cannot also scroll a tracker." B, C and Play anyway taken off; try.html
  defaults to A, every tracker, 4 clicks, 0.30, 0.40, 650ms; a touch swipe from inside now held
  at the edge by the browser's snap.
