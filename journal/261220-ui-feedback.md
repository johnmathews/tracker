# UI feedback of 19 December: edge push, one tracker at a time, and the phone

> Purpose
>
> Records John's seven points of 2026-12-19 and what he added while checking them, the decisions
> that answered them (K345 to K357, `docs/decisions.md` §4.55), the unit that built each, and the
> lessons worth keeping. John checked every change on the local stack, and the touch changes on
> his iPhone in Safari and Firefox over Tailscale, before the push.

## 1. The request

John sent seven points after using the week on a laptop and a phone. Four visual changes went
through mockups first (`brand/design-system/mockups/261219-*`): edge push, the box cap, the
tracker name as the title, and the phone's plan fields. Rows without a note and everything after
the first local check were built straight in at John's choice, and judged on the device.

## 2. The points

| # | John's point | Decision | Unit |
| --- | --- | --- | --- |
| 1 | Make it harder to scroll past a tracker | K345 | W1, W2 |
| 2 | `A` adds an activity | K346 | W3 |
| 3 | Smaller boxes on a laptop for a tracker with few rows | K347 | W4 |
| 4 | A Labs experiment: the tracker's name as the title, and a border on today's column | K350, K352, K353 | W7, W8, W9 |
| 5 | Edit mode only adds the right-hand icons | K351 | W6 |
| 6 | The right-hand icons sit in three groups | K351 | W6 |
| 7 | The phone's add-activity modal stops overflowing | K348, K349 | W5 |
| — | A row without a note centres its name; a run has no "Run" chip | K354 | W10 |
| — | The keyboard pushed the title field off a phone's screen, in every dialog | K355 | (rework) |
| — | Only the current tracker shows | K356 | W11 |
| — | Touch slides are slower, eased in and out | K357 | W12 |

## 3. What was built, and what was learned

### 3.1 The trackpad needs real swipes, not a guess

- A single "slightly bad" swipe on Strength ran to its foot and on into the next tracker. John
  asked for a 200ms gap between swipes.
- The 200ms gap made moving on impossible. A Mac swipe's coasting sends a step every ~8ms for more
  than a second, so the wheel never goes quiet for 200ms.
- The fix came from a recording of John's own swipes (`trackpad-swipes.json`, his bad, double and
  single swipes as time and step). `SwipeWatch` fits them: a swipe ends after 90ms of silence, or
  starts again once it is 200ms old and its steps rise, with steps back under 6px held. 37 replay
  tests guard it. John: "trackpad is great!"
- Lesson: a timing rule for an input device is tuned against recorded input. A plausible number
  can block the gesture entirely.

### 3.2 The phone needed a trace, then frame-by-frame recordings

- "Super unsmooth and imprecise" turned out to be four separate faults, found from a touch trace
  recorded on the phone (a temporary recorder, removed before the commit):
  1. The first tracker was 68px taller than the window.
  2. The pull threshold was measured against the window's tallest height.
  3. Taps were swallowed when a finger moved 2–5px.
  4. The first frame after a lift came late and jumped.
- An early diagnosis (100dvh larger than the window) was wrong. The window was 783px tall during
  the pulls; 655px was only its height at load. The trace settled it.
- Screen recordings found the rest: a see-through strip under the band, day names cut at a native
  scroll's start, and the band naming the wrong tracker during a wrap.
- In round 8 the recording showed that the "not smooth" John still felt was ours. Each swap froze
  Safari for 50–170ms, because opacity 0 made it repaint and `pointer-events: none` restyled every
  hidden cell. Opacity 0.01 with a clear `::after` cover brought a swap down to 1–3ms.
- Lesson: on iOS, measure before tuning. The recorder captured both moves at a clean 60fps, so
  every repeated frame was the phone's own.

### 3.3 One tracker at a time (K356) and the touch slide (K357)

- John asked for every tracker but the current one to be invisible, and for touch slides that
  start slow and end slow.
- The first build previewed the next tracker under the current one past the threshold. John saw
  two trackers and two rows of day names at once, and chose a swap at the threshold instead, with
  the finger still down.
- A touch slide takes 500ms on a cubic in-out ease; longer slides are paced so the middle never
  outruns a sixth of a window per frame. The spring back takes 400ms on the same ease. Laptop moves
  keep 260ms, eased out.
- John: "thats amazing! it works! lets ship it".

### 3.4 Smaller lessons

- An edit under `docs/` fully reloads the Vite dev server. During a phone check, edit docs last.
- The Vue DevTools overlay slows a phone. The dev server ran with `PLAYWRIGHT=1` for the phone
  checks.
- An e2e helper that adds and removes a `<style>` tag can race a resize and a route change. axe now
  narrows its colour-contrast rule instead of touching the page.

### 3.5 The wrap-up review

- An independent docs audit found 11 gaps against the shipped code. The worst were the README still
  describing a flick that jumps to the next tracker, and the Labs settings missing from the
  architecture doc's settings table. All 11 are fixed.
- A code review found the mouse wheel still moving the trackers behind a small dialog. With Delete
  tracker's question open, four clicks moved the page from Strength to Cardio, so Delete would have
  named the wrong tracker (confirmed: the new e2e test failed before the fix). The wheel now leaves
  the page alone while a modal is open.
- The same review found five smaller faults, all fixed with tests: keyboard focus left in a hidden
  tracker, day-name copies left raised after a tap on Android, snapping left off by a second finger,
  a swap that could stick, and focus lost to an inert copy when an item's page closed.
- This shell's default Node 26 breaks jsdom's `localStorage` (1,396 unit tests failed on it). CI runs
  Node 22, and the suite passes there. Run the unit tests with `fnm exec --using=22`.
- An edit to any file under `src/` mid-run reloads the dev server under the e2e suite: six tests
  failed at the second a fixture was edited, and passed when rerun.

## 4. What is deliberately not done

- A flick's slide starts from rest, as the eased start John asked for does. Starting it at the
  flick's speed would amend K357, so it waits for John's pick.
- Three touch moves the browser drives (the slow-drag turn, a drag carried past an end, the settle
  onto a tracker) keep the browser's smooth scroll, not the 0.5s ease. Fighting iOS's momentum
  jittered before (K98, K103).
- The slide still repeats more frames than Safari's own scrolling. A compositor transform could fix
  that; John found it smooth enough after round 8, so it was left.

## 5. Follow-ups

- JOH-53: a + on a programme tracker's band that changes the programme.
- The K210 reduced-motion fade e2e fails on this Mac and passes in CI.
- JOH-54: the removed flaky e2e "a wheel the other way is never held back" (K89, K345); jsdom
  still covers it.
- JOH-56: the removed flaky WebKit e2e for the 0.4s spring back; jsdom still covers it.
- JOH-55: `src/App.vue` picks Settings' form from a media-query ref that lags a resize by a frame.
