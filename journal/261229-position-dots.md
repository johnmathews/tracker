# 2026-12-29: dots that show where you are

> Purpose: why the week has a row of dots, how their place was chosen, and what to know before moving them.
> The decisions are K443 and K444.

## 1. What John asked for

With several trackers and Today, John could lose their place in the list, and asked for outlined dots, the
current one filled. The mockup `261229-position-dots` went three rounds: the left margin over the right, then a
row under the title for a large screen, with room of its own (E) or in the gap already there (D). John's pick
was an order: E, then D, then the column (A).

## 2. What "enough room" became

- **E from 900px tall.** Below that, 24u is better spent on the rows.
- **D in every shorter window that isn't folded.** The gap over the day names holds a 24px target down to the
  smallest size the page draws, so A is left with phones, tablets held upright and narrow windows.
- The window decides, not the tracker, so the dots don't change place between two trackers.

## 3. Worth knowing

- E's room is part of `--week-band`. Edit plan's bar, the sticky day names, the scroll padding and each
  screen's height all read that, so nothing else had to change for Edit plan to stay still.
- The mockup left out the band's hairline, and the dots sat almost on it in the app. They were moved by eye
  from the app's own screenshots.
- In D, scrolled inside a tall tracker, the day names stick closer to the band. The dots stay clear of the
  words, but take the top few pixels of the day name's button under them.
- Dots are named "Cardio", not "Go to Cardio", which is the arrows' name.

## 4. Shipping it

- John was given a local stack to try and said to ship it, with the 900px switch as proposed. Rebased over K441 and K442 (one conflict, in
  `docs/architecture.md`), the full browser suite ran locally: 814 passed, 2 skipped.
- CI passed on `d8f9aee`. The commit before it had failed on a `TrackerSection` test that ran past 5 s on
  GitHub, so that change went live with this one. The live CSS had the dots at 17:41 CET.
- One earlier full run showed 14 failures, all missing trace files, most likely (strongly supported) because a
  second Playwright run in the same checkout cleared `test-results/`. One Playwright run at a time per checkout.

## 5. Found after the push

- **Forced colours hid the filled dot** (confirmed in Chromium). The browser replaces every background there, so
  all the dots looked empty. The line of the dot on show now thickens to fill it, with a browser test that fails
  without it.
- The spec's "fills as the name changes" test failed once on a busy Mac: it began watching a frame late, so the
  press could come first (confirmed by reading it). It now looks at once.
- An audit of the docs against the shipped code corrected six places: the README (a row only), "the week's title"
  for the tracker's name in two places, two test descriptions in `docs/development.md`, and the Sidebar card, which
  gave its head the band's height.

## 6. What is deliberately not done

- The dots take no press on a touch screen, an iPad on its side included: 28u by 24u is too small for a finger.
- Not tried on a real iPhone. The phone layout was checked in Chromium's phone emulation only.
