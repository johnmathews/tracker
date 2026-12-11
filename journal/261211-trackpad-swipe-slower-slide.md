# A trackpad swipe and a slower week slide

> Purpose
>
> Records why the week now moves by a trackpad's sideways swipe and slides for longer
> (K270 to K272, 2026-12-11), and the two traps found while building the swipe.

## 1. The request

John, on the laptop's Last 14 days: ← and → move the window, "but swiping on the trackpad does
nothing. also, the animation to go from one week to the next is too fast. make it take twice as
long". He asked for the view as an Artifact he could comment on, element by element.

## 2. The mockup

`261211-week-paging` draws his own view (rows, notes and counts from his screenshot) as a live
prototype. The first version put it in scaled frames beside the options; it was republished as
the view alone at full size, as `261211-one-activity-page` had learned, so each element takes a
comment. Picks: 1B, 720ms easing in and out (K270); 2A, a 280ms fade under reduced motion (K271).
His Chrome asked for reduced motion on 2026-12-01, so the fade may be the change he called fast.

The desktop week band has no arrow buttons: the bar is hidden on the week, so "the left and right
arrows" are the ← and → keys. The first mockup drew ‹ and › and was corrected.

## 3. The swipe (K272)

A Mac trackpad's two-finger swipe reaches the page as wheel events with `deltaX`, not touches, so
K231's touch listeners never saw it. `useWeekSwipe` now also listens to the wheel, non-passive, and
takes the sideways steps, so Chrome's Back and Forward swipe doesn't fire; it also sets
`overscroll-behavior-x: none` on the root while the week is mounted. `SidewaysSwipe` moves one week
once a gesture has gone 40px and ignores its momentum, with `MomentumWatch` telling a new swipe
from momentum by speed.

Two traps:

- `MomentumWatch`'s mouse-wheel rule (a big step after 100ms of silence is a new click) would read
  a late step, merged while the page redraws the grid, as a new swipe and move a second week. A
  mouse has no sideways click, so the sideways watch is built with `clicks` false.
- Playwright's `page.mouse.wheel` waits for each step to land, 50 to 130ms apart, which reads as
  separate clicks and moved two weeks. The e2e sends the steps one a frame from the page instead.

## 4. A slide cut short showed the grid under the next one

John saw the marks "too big" while the days slid, then jump into place. In his Chrome on the local
stack, two moves 100ms apart reproduced it: the first slide, stopped by the second move, kept its
animation running out of sight, and its end took `data-sliding` off the grid in the middle of the
second slide. The grid's own days then showed under the copies, at the new window's row heights,
until the second slide landed. The 720ms slide made it far easier to hit. Stopping a slide now
cancels its animation, and `data-sliding` holds each slide's own token. The old copy also keeps its
own height now: a window can hold more or fewer rows than the one before.

## 5. Edit plan's frame (K273)

John: the blue frame round the window in Edit plan is "too overwhelmin". It is now a line along
the top only, 8px on a laptop (his pick on `edit.html`, over 4px as on the phone), 4px on a phone.

