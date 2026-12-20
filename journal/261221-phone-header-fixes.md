# The phone's band and bar, from John's iPhone

> Purpose
>
> Records the five faults John's iPhone screenshots of 2026-12-20 showed after K345 to K357 went
> live, the fixes (K358 to K361, `docs/decisions.md` §4.56), and what the review got wrong first.
> John checked the fixes on his iPhone over Tailscale before the push: "Much improved."

## 1. The request

Four screenshots, 23:22 to 23:28 on 2026-12-20, with "How many problems can you identify?", then
"Let's fix those issues and ship them".

## 2. The first count was too high

The first read listed 12 problems and 3 smaller points, judged against K336 to K344. K345 to K357
had landed 45 minutes earlier and decided three of them: the bar's three groups and their order
(K351), no week line with the name as the title (K350), and a row without a note centring its name
(K354). Checking `origin/main` before counting would have caught that. Two more were design
questions, not faults.

## 3. The five faults and their causes

- **The name cut with room spare, and "S…" with names on** (K358). Both end columns held the
  wider end's width as their least, so the name could never leave the centre. Each end now keeps
  its own.
- **The bar left over the week** (K359). The fixed bar slid down on `focus-within`. Back from
  Settings puts focus on its Settings, and a press out of Edit plan leaves it there. It now slides
  for `:focus-visible` only. The e2e helper `callUpBar` had been stepping round this for a while.
- **The named bar wrapping to the edge** (K360). The unseen [Add tracker, Delete tracker] group was
  laid out on the folded week, and the actions' line was `basis-full` with 6px margins, 12px too
  wide.
- **The grip above a centred name** (K361). `folded:self-start` kept it at the row's top after K354
  moved the name to the middle.

## 4. Lessons

- A long name off centre moves toward the narrower end. On a phone that is the right (Work is
  narrower than the gear and +). A test first written as "left of centre" was wrong; it now checks
  the name fills the room between the ends.
- A test that encodes a fault ("the unit centred" while the name is cut) passes until the fault is
  fixed. It was rewritten to the rule.
- Two `rolling-days.spec.ts` tests clicked the phone bar's week arrows straight after Settings,
  which only worked because the bar was stuck down. A touch user can't reach those arrows on the
  week, so the tests now press them from the keyboard (`pressInBar`).

## 5. Open

- **Add tracker's icon:** John asked to see alternatives to the second "+" in Edit plan. From the
  mockup `261221-today-loop-and-add-tracker` he picked D, `layers-plus`. Built as K362 (§6).
- **Today's border on a phone:** John, after the fixes: "can we have one big loop around all the
  activities for day, instead of each individual activity on today's column being in its own
  box?" Shown the options in the same mockup, he chose none: "Let's remove the loop option
  entirely and just have the current day highlighted as with existing options." Asked where:
  "Everywhere". Built as K363 (§6).
- **Names on touch:** left to the Labs switch ("Leave as is").

## 6. The two follow-ups (K362, K363)

Both built on 2026-12-21 from the mockup `261221-today-loop-and-add-tracker`, now marked decided
(`docs/decisions.md` §4.57).

- **K362, Add tracker's icon.** Lucide's `layers-plus` in place of `plus` in Edit plan's bar, so it
  no longer reads as a second "+" under the band's Add exercise. The Header and BarAction cards and
  the style guide's bar draw it. A unit test checks the icon.
- **K363, Today's highlight.** No line anywhere. A colour fills today's day name: the heading's
  cell on a laptop, as K353's fill drew it, and the name's button on a phone. The "Fill today's
  name" switch is gone, and Labs calls the setting "Today's highlight". The key stays `todayBorder`,
  so nothing migrates. The API keeps `todayFill` (stored, validated, exported); the app stopped
  reading and sending it, which was clean because a body without the key keeps the saved value.
- **What went with the line.** The rows' cells no longer carry `data-today`, and `todayAt` (today's
  place inside a cell across several days) is gone, since nothing painted them any more. Today's
  heading and its copy over a sideways grid keep `data-today` for the fill. `--today-w` went too.
- **Testing "no line".** The e2e spec records every border, outline and box-shadow in the grid and
  the names' copy under None, then checks each colour paints exactly the same lines. Its first run
  failed on a pseudo-element now drawn (the heading's fill) that had been skipped under None; an
  undrawn pseudo-element now counts as one with no lines.
