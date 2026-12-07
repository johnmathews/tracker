# Swipe between weeks

> Purpose: why a sideways swipe on a phone now changes the week, how it stays out of the page's
> scroll, and how it is tested (K231).

## 1. The request

John: "on desktop i can use the left and right arrow keys to go to the previous or next weeks. on
a touch screen (phone) i expect to be able to swipe left and right for the same result, but i
cannot swipe sideways." The keys have done this since K133. A touch screen had only the bar's
arrows, and the bar is out of sight on the planner's screens.

## 2. What was built

- `useWeekSwipe` (`src/composables/weekSwipe.ts`), mounted in `AppNavbar.vue` beside the keys, so
  it lives exactly where ← and → do: the week and Edit plan.
- It judges the finger when it lifts: one finger, at least 60px sideways, and at least twice as
  far sideways as up or down. A finger moving left brings in the next week.
- The listeners are passive touch events, not pointer events. Chrome sends `pointercancel` once it
  starts a scroll, and touch events keep coming. Passive listeners also leave the scroll-snap
  (K98) and the screen sprint's touch handling (K103, K116, K118) untouched.
- A swipe is left alone in a field, a dialog, a popover or anything that scrolls sideways (a work
  chart's plot), while a dialog or popover is open, on a pinch-zoomed page, and when the browser
  cancels the touch (iOS's edge swipe back).
- A swipe that starts on a day box marks nothing: `pressHandlers` already drops a press that
  moves more than 10px (K201).
- The week changes at once, as it does by the keys. A sliding transition would be a visual change,
  so it would start as a mockup.

## 3. Tests

- `src/composables/__tests__/weekSwipe.spec.ts`: the swipe rule and every case left alone.
- `App.spec.ts`: a swipe on the mounted app moves the week label.
- `e2e/touch.spec.ts`: swipes through Chrome's input pipeline (`Input.dispatchTouchEvent`) at
  390×844. Next, back and previous weeks; a swipe from a day box leaves the day as it was; a
  scroll up or down and a short movement keep the week. With the composable switched off, the
  test fails on its first swipe.

## 4. Two things seen on the phone

John tried the swipe on his iPhone over Tailscale: "The swiping works fine." He saw two other
things.

- **Part of another screen above the band (K233).** The strip behind the status bar showed the
  screen above: on the first tracker, the copy of the last (K100). Three fixes failed on the
  phone. A `::before` reaching above the band: Safari paints nothing pinned above the window's
  top. A canvas handle: no change. `viewport-fit=cover`: Safari gives a tab no safe-area inset.
  A temporary readout (`?vpdebug`) then showed the facts: Safari 27.2, `safe-area-inset-top` 0,
  the window 699px tall on an 844px screen, starting under the status bar. Five variants, each
  behind a link, followed. Only those without the handle, pinned on its own at the top centre,
  cleared the status bar: Safari fills it with a pinned header's colour only when nothing
  narrower is pinned along the edge. The week band now draws the handle, with the bar's events
  (`bandHandle`). John: "The bug is gone. It looks good."
- **The tracker out of place after a week change (K234).** The band is a row taller on another
  week, and the browser's snap rested the page across two screens. `App.vue` now notes the
  tracker on show before the change and rests it under the band after, as Edit plan does.
- **The padlock goes (K232).** "Let's remove that padlock icon from each day because it's visual
  clutter." `TrackerGrid.vue` no longer draws the `lock`. A locked day stays `aria-disabled`, its
  name still says "locked" to a screen reader, and its boxes still don't press. The PlannerScreen
  and WeekGrid cards and their previews lose it too.

## 5. A quieter "View current week" (K235)

With the status bar clean, John: "the "view current week" sits below the week number and takes a
lot of space. Let's move it to the side or something, so it isn't so prominent." Folded, the band
put a framed 44px Button under the title (K130, P2) and grew 50px on another week.

- The mockup `261207-current-week-button` drew three options on a 390px phone, in both themes,
  with a short and a long title: A, words in the band's top corner (recommended, since the band
  keeps its height); B, a back-arrow icon at the end of the title's line; C, a link under the
  title. John picked C.
- `WeekHeader.vue` keeps the Button and gives it a link look when folded: no frame, 15px in
  `ink-secondary`, underlined, on a 24px line. A `::before` 44px tall keeps the press target. It
  stays a Button because it acts; the TextLink card is for going somewhere.
- `main.css`: `--band-link-h` and `--band-link-text` replace the Button's height in the folded
  `--week-band` sum, and the gap is 4px, so the band grows 28px.
- The first try of the target measured 42px: an absolute `::before` sits inside the 1px border.
  A fixed `h-11`, centred, fixed it. `week-title.spec.ts` now checks the size, colour, underline,
  frame and target, and the 28px.
