# 2026-12-23: the top of every page, and Ask's width

> Purpose: why the pages beside the week got its top line, and what the build turned up. The
> decisions are K397 to K402.

## 1. What changed

- Ask, Programmes, a programme, Work and the builder start with the tracker's own top line: Menu, the
  way back by the tracker's name, and the title in the middle. A phone's Settings, Profile and New
  tracker have it too.
- The sidebar opens on every page. H goes to the first tracker, and B and Esc go back.
- The list of shortcuts greys what doesn't work on the page.
- Ask's answers are 40% wider, in one centred column with the question box. The View switch is hidden.
- Programmes, a programme and Work use the week's sizes.

## 2. What the build turned up

- **The way back now keeps its word.** The week used to come back on its first tracker after some
  pages. With a name on the link, it has to rest on that tracker, so App reads the tracker before
  the week is drawn again.
- **Two buttons on Programmes had the wrong size.** Edit and Build a programme are links dressed as
  buttons. The page's sizes look for `data-slot="button"`, which they lacked.
- **Ask left an extra step in the history.** Its arrow was a plain link, so Back after it returned to
  Ask. Every page now goes back through history when the week opened it.
- **Ask is off on a local stack.** It needs an Anthropic key. For the preview, `ANTHROPIC_BASE_URL`
  pointed the API at a small local server with one canned answer, and a dummy key turned Ask on.

## 3. Shipped

John tried the build locally and said to ship it. K397 to K402 went to `main` at 13:57 CET (f70b5fd). CI
passed, the Docker workflow published both images, and the live site had the new version at 14:06 CET.
The design system artifact has the changed cards and the new PageHead card.

## 4. Left open

`e2e/screens.spec.ts`, "two swipes move twice" (K95), fails now and then on a Mac. It failed 2 of 80
swipe checks on the code from before this change too, with the same gaps between steps. Fed one failed
run's gaps, `SwipeWatch` counts one swipe, not two: the test's second swipe slows to about 20% of the
first one's peak for a single step, close to the 25% the detector needs. The other failure isn't
explained. John said to leave it for now.

It is filed as JOH-62.

## 5. A review after shipping

A code review of the shipped change found seven faults. All were on the live site. Each now has a
browser test that failed before its fix.

1. **The way back could go to the wrong page, or leave the app.** App marks a page's history entry
   with how it was opened. It did so on Back too, from whichever page was on screen just before. H,
   then B, then the way back was enough to go wrong. An entry is now marked only while it is new.
2. **The builder could lose unsaved changes.** Opening Settings over it, and answering Leave, left
   its guard off. The next way out dropped the changes without asking.
3. **Esc with the sidebar open on a phone's New tracker page left the page**, and the typed name with
   it. The page had its own Esc handler, which didn't check for the sidebar. It now uses the one
   every other page uses.
4. **Picking the page on screen in the sidebar lost the keyboard's focus.** It goes back to Menu.
5. **A phone's buttons on Programmes, a programme and Work had changed size**, against K402.
6. **A Work page and a programme printed in a narrow column.** They print at the paper's width.
7. **The browser's Back between two pages left the sidebar open.** It closes.

The first print test passed on the faulty code. It measured Programmes, which doesn't print, so both
widths were zero. It measures a Work page now.

The documentation had 19 gaps, most of them in the README, which still said H goes back.

## 6. What is deliberately not done

- The builder asks "Leave without saving?" before Settings opens over it, though nothing is lost.
  Letting dialogs through needs care, because adding a tracker there does leave the builder.
- App and AppPageHead each work out the tracker the week will rest on. They agree today.

## 7. The fixes shipped

They went to `main` at 14:36 CET (e71daea, ff22a95). CI passed. The builder's question is filed as
JOH-63. The design system artifact has the four corrected cards.
