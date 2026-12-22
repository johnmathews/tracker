# 2026-12-22: Save, grips on the left, sliding right to group, and the sidebar's groups

> Purpose: what changed after John's fourteen notes on the sidebar and Edit plan and six more after trying them (K375 to K385),
> which options were picked, and what the drag's fault on a phone was.

## 1. What John asked for

Fourteen notes, most of them settled by their own words: a left-hand key for the sidebar, the cut
tails of the title's g and y, no focus ring after M, the sidebar's items regrouped, "Options",
"Activity name", and shortcuts that work with the sidebar open. Four needed a picture, in the mockup
`261222-save-grips-grouping`. John picked A for each:

- **Grouping:** slide a dragged row right to group it.
- **A phone's grips:** in front of the name.
- **Save:** a pale green, Delete's twin.
- **The sidebar's space:** 40px under Close, 56px between groups.

## 2. Decisions

- **Save finishes and closes.** Every change still saves as it is made, so × and Escape keep it
  too. John confirmed this before the mockup.
- **Holding still to group was dropped.** Drawn, it still grouped by accident: a row lined up with
  its new place sits exactly over the row it would group with. A sideways move can't happen by
  going up and down.
- **Q is the left-hand key.** The week's other keys were taken or sit on the right.
- **Escape over the sidebar only closes it.** Every other shortcut closes it and then acts.

## 3. Problems met

- **Rows jumped beside an open group on a phone.** An open group's heading has a cell that isn't
  drawn there, and its empty box sits at the window's corner. The drag took the row to start at the
  top of the window. This was there before, and made grouping by accident more likely. Empty boxes
  are left out now, and `e2e/groups.spec.ts` drags beside an open group.
- **The grip's fill covered the name** once the grip moved in front of it, so a phone's has none.
- **Two refs to one element.** A second `useTemplateRef('root')` in the activity page emptied the
  first, and focus after a failed Save went nowhere.

## 4. What is deliberately not done

- A phone's Edit plan line keeps the tick alone: the word would take the name's room.
- The sidebar's item stays "Finish editing", and Options reads "Done" while arranging.

## 5. Round two: six notes after trying it

John tried the first round and wrote six more notes. The mockup `261222-margins-keys-dialogs` drew
four of them, and John picked A for each, with "Remove" in place of "Delete" in the modals.

- **The margins are halved (K381).** Menu's icon stood 48px in at 1280 wide and 77px in on
  John's 2576px screen, and Close's 20px in on both, because the page's margin grew with the window
  and the sidebar's padding didn't. Both now come from one variable. The grips moved in front of the names on a laptop, since
  half the margin no longer holds them.
- **The sidebar's text was fixed at 16px (K382)** while the page grew by 1.6 on John's screen.
- **C, T, D and ? (K383).** The list of shortcuts is its own component.
- **Red Remove in the questions (K384),** in the activity modal's frame.
- **Options in the foot (K385).**

What the checks found:

- With the grip's room inside the name cell, the longest names passed the column's least width, and
  the 14-day view's boxes changed by 0.7px as Edit plan opened. The least is 344u now.
- With a key at its end, "Delete tracker" had an `aria-label` that didn't hold everything the item
  shows. The tracker's name moved into the item's words.
- On a phone on its side, "Programmes library" and "Profile" were cut once every item had a key. The
  keys are left out there.
- Renaming a tracker in Edit plan moved the page to the tracker before it. It did so before this work
  too, on every tracker but the first; a test that began to fail often showed it. The cursor sat in
  the space the page keeps clear for the bar, so the browser scrolled to bring it out.

- Two browser tests failed now and then because they acted before the app was ready. One clicked a
  food while the page still glided to it. The other opened Settings in the moment the window
  narrowed; it failed 10 times in 80 on `main` too. The first now opens the food by its address, and
  the second waits for the new width.

"Delete tracker" keeps its name in the sidebar, as John wrote it, while the question it opens says
"Remove".

## 6. Shipped

John tried round two and said to push. It went to `main` as one commit (f63a885) at 13:42 CET, on
top of the change that splits the browser tests in four. CI passed, the Docker workflow published
both images at 13:50 CET, and the design system artifact was updated with the changed cards.

## 7. Two faults from John's iPhone, and the wrap-up

John arranged a plan on the live site and sent two screenshots. A reload hid the first fault, and
John's recording after it showed Edit plan working.

- **One tracker's name over another's rows (K387).** Confirmed, in WebKit and in Chromium's touch
  input: a row held near the window's edge scrolled the page past its own tracker. The page was also
  placed again under the finger. One drag to the top moved through three trackers and lost the move.
  The page now stops at the tracker's own edge, and is placed again only when the row is let go.
- **An activity with no boxes, at the foot (K386).** Confirmed from the data: two activities had
  almost the same name. The one without boxes was planned only in the week of 7 December. A phone
  holds four weeks of days and shows one, and it listed the activities of all four. It now lists
  those of the weeks on show.

The new browser tests for both fail on the version that was live and pass on this one.

The code review of the day's earlier work found nothing high. Fixed from it:

- Save with an empty name says a name is missing. It used to close and keep the old name.
- A shortcut pressed over the sidebar gives the keyboard's focus back where it was.
- Shortcuts work while the sidebar is still sliding out.
- The address for a new item in a programme's tracker opens the week.
- The shortcuts list closes on sign-out, and the arrow keys can scroll it.
- A row just under its own group no longer offers to join it.

The documentation check found cards and pages that still said "Done" and "Delete", or drew the old
sidebar. They are corrected.

The keyboard's hidden button on the week still said "Done" in Edit plan. John asked for "Save", as the
visible one says (K388).

### 7.1 What is deliberately not done

- The short screen's media query stays repeated in five files.
- The New tracker card's preview still draws the old bar of buttons.

### 7.2 Shipped

John said to push. K386 to K388 went to `main` at 14:53 CET (2be0f13). CI passed, the Docker workflow
published both images, and the live site had the new version at 15:01 CET. The design system
artifact was updated with the changed cards.

Before the push the unit suite timed out in a few places, in different tests each run, while two
other projects' suites were running on the Mac. The whole suite passed with a longer time limit, and
in CI with the usual one.
