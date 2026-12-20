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
  mockup `261221-today-loop-and-add-tracker` he picked D, `layers-plus`. Built in a follow-up.
- **Today's border on a phone:** John, after the fixes: "can we have one big loop around all the
  activities for day, instead of each individual activity on today's column being in its own
  box?" Shown the options in the same mockup, he chose none: "Let's remove the loop option
  entirely and just have the current day highlighted as with existing options." Built in a
  follow-up, once its scope is confirmed.
- **Names on touch:** left to the Labs switch ("Leave as is").
