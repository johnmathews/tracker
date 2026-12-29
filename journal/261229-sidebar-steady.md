# 2026-12-29: Manage trackers holds still, and Customise trackers

> Purpose: why the sidebar's Manage trackers moved, what holds it now, and the new name for Arrange
> trackers. The decisions are K441 and K442.

## 1. What John saw

On Today the sidebar has no tracker's group, so Manage trackers was the first group and stood higher:
"lets keep it in the same place so its easier to spot". John also asked for a new name for Arrange
trackers, since the colours are picked there too "and that isnt obvious from the "arrange" title".

## 2. The pick

The mockup `261229-sidebar-steady` had three ways: the first group's place always four items tall (A),
Ask always in the foot (B), and Manage trackers first (C). John picked A, and Customise trackers over
Order and colours and Set up trackers.

## 3. Worth knowing

- Manage trackers moved on trackers too, by one item: a programme has no Add exercise.
- Holding the first group's height is not enough. In a low window the space over the headings shrinks
  to fit (K375), and it shrinks less when Delete tracker or Print… is left out. `SidebarRest` stands in
  for the items a screen leaves out, so the space shrinks alike everywhere.
- On a phone on its side only the week's sidebar had columns: `short:` reaches the planner's screens alone.
  The new e2e test found it on Programmes. The sidebar has a variant of its own now, `low:`.
- The address is `#/customise-trackers`. `#/arrange-trackers` still opens the page, for a bookmark or a
  tab left open.
- Names inside the code that are about moving things (`arrangeTrackers`, `listArrange.ts`) keep "arrange".
- The first push failed CI on a test that has nothing to do with the sidebar: it opened four pages in turn,
  had taken 2.6 to 4.7s in the six runs before, and passed the 5s limit on a slower runner. It is split, with
  the two others that came within 0.6s of the limit. The limit itself is unchanged.
- The wrap-up's docs audit found seven gaps, all wording: `low:` was in no doc, six older decisions and
  three cards did not mention K441 or K442, and the style guide's Sidebar section still had the groups
  from before K375 and the 660px width. The section now also opens the sidebar as on Today. Measured in
  Chromium at four window sizes, Manage trackers was at the same height in both.

## 4. What is deliberately not done

- No colour picker on a tracker's own screen: John said it isn't needed.
