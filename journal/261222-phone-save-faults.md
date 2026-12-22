# 2026-12-22: the faults the phone and Save fixes brought

> Purpose: what a code review found in K386 to K388 after they went live, what was fixed (K389), and
> what the tests showed. Tracked as JOH-60.

## 1. The faults

The review read `f66e9a5..2f867b8` after the push and named six. The five below were each
reproduced with a failing test before the fix. §2 is the sixth.

- **A typed name could be lost.** A press on Save that slid off, or a right-click on it, left a flag
  set, and the name field stopped saving. The blur now waits only while the press lasts.
- **A tracker looked empty on a phone.** A deleted tracker, or one made after the weeks on show, had
  no rows and offered "Add exercise". It keeps the rows of the weeks the strip holds.
- **An earlier week's row showed a later change.** Its words now come from the same weeks as the rows.
- **The page rested in the wrong place after a row was put back by touch.** The row was measured
  while it slid. It is measured before.
- **The keyboard's place was lost while the sidebar closed.** M, ? and D now keep the earlier place.

## 2. The unconfirmed one

The review suspected that rows changing in a tracker above would move the page. They don't: in
Chromium and in WebKit the browser's snap keeps the page where it was, with 3, 8 and 14 rows either
way.

The same probe showed a real fault beside it. With the page at the foot of a tall tracker, a swipe to
a week with fewer rows moved the page on to the next tracker, in both engines. It now stays on the
tracker being read (`holdTracker`).

## 3. A choice: the tracker's screen stays

Taking a deleted tracker's screen away on a phone was the other way to fix the empty look. It would
match a laptop. It was turned down because a phone moves through the weeks on a tracker's own strip:
an account whose only tracker is deleted, or made this week, would be left with no strip to swipe.

## 4. What the review of this change found

- The page could be moved back while a pull or a slide was taking it to the next tracker. The hold now
  leaves a moving page alone.
- One new browser test didn't check that rows had gone. It does now.

## 5. The order of the review

The review of the earlier work ran after the push, so its faults were live for some hours. This time
it ran before.

## 6. When "View current week" shows

John swiped back a few days on the iPhone and saw no link. Today was still on screen, so the rule of
K252 hid it. John's rule is simpler, and K390 records it: the link shows whenever no day of the
current week is visible. Only a swipe that hides today but leaves earlier days of its week changes.

## 7. The jump to another tracker

John swiped back to last week on the last tracker, on the iPhone, and landed on the tracker before it.
No desktop browser did the same, so a recorder in the page logged the swipe on the phone (Firefox on
iOS, which runs on WebKit).

- A sideways swipe sets the other trackers' snap points aside until the finger lifts (`guard`).
- As they came back, the page went from 2623 to 0 within 17 ms. No script had scrolled it.
- The script then found the page far above the tracker the touch began on, took that for a pull past its
  top, and glided on to the tracker before (`overrun`).

WebKit's public source suggests why: after a layout it can keep the number of the snap point it was on,
and with the others set aside the last tracker is number 0. A bare page with the same sizes did not
jump in desktop WebKit, so that part is a reading and not a measurement.

`unguard()` now notes where the page is, lays it out with the points back, and puts it back if it moved.
The test replays the recorded swipe; without the fix it glides to the tracker before.

John then repeated the swipe on the iPhone with the recorder on. The page went to 0 as the finger lifted
on five swipes, and was put back each time before a frame was drawn. It stayed on the last tracker.

## 8. Shipped

John said to push. K389 and K390 went to `main` at 21:26 CET (dccc429). CI passed, the Docker workflow
published both images, and the live site had the new version at 21:35 CET. The design system artifact
was updated with the two changed cards (Header, WeekGrid).

A second review ran before the push. It found no fault in the code, and one browser test that would
have passed with the old rule for "View current week". That test now fails on the old rule.

## 9. Five mockups removed

John asked for five decided mockups to be removed. `docs/brand.md` §11 lists them. A row in
`e2e/tenRows.ts` has a new name, as long as the old one, since the tests that use it measure widths.

## 10. What the wrap-up found

A check of the docs against the shipped code found no wrong claim about the main fixes. It found two
gaps in the cards: PlannerScreen still had the old rule for "View current week", and WeekGrid did not
say that the page stays on the tracker being read. Both are filled. The README and WeekGrid now say
when an empty tracker has no Add row, and K130, K244, K276 and K386 name the decisions that amend them.

The same check led to a fault that is older than this work (JOH-61). On a phone, the sidebar and the A
key still offer an add on a deleted tracker. The exercise is saved to the current week and never shows.
It is confirmed in a throwaway test and not fixed here.

## 11. Example rows

`e2e/tenRows.ts` and eleven mockups have new example rows. The test names are about as wide as the old
ones, since the tests measure widths. The mockups' decisions and measurements are unchanged. The
claude.ai pages of the five removed mockups are deleted.
