# 2026-12-22: the sidebar header for everyone, and a phone on its side

> Purpose: why the Labs header became everyone's header (K373), how a phone on its side keeps a
> title line per tracker with a three-column sidebar (K374), and what the move cost.

## 1. What John asked for

After trying the sidebar on his iPhone, John asked for M as the sidebar's key, for the header to
be "on and universal not a labs feature", and how the sidebar and top row would work on the phone
in landscape. He picked:

- **Graduate it all.** Tracker name as the title and the sidebar are everyone's header. The Labs
  switch, the old band (week date, gear, +, Work) and the bar's three groups of BarActions go.
- **A, Menu alone** (mockup `261222-landscape-sidebar`): a short screen's title line is Menu, the
  name and Week 52; in Edit plan, Menu, the name, Week 52 ⌄ and the green Done.
- **A, a column per group:** the sidebar on a short screen is 660px wide, its three groups side by
  side, so every item is in sight without scrolling.

## 2. Decisions

- **K373.** The `nameTitle` setting stays in the API, which validates, stores and exports it as
  it does `todayFill`. The app neither reads nor sends it, and an import leaves it out. A user who
  had the switch off sees the new header on the next load; nothing asks.
- **P belongs to Programmes.** The sidebar had shown "P" on Print…, but P has opened Programmes
  since K178. The hint moved to Programmes library.
- **K374.** Each title line's Menu first makes its tracker the one on show, then opens the
  sidebar, so the sidebar's tracker group is that line's. The daily target moved back onto the
  line in Edit plan (it was in the More menu, now gone). The bar brought down by Week 52 ⌄ holds
  only the week's arrows.

## 3. Problems met

- **Focus back to which Menu.** With Menus on every line, `focusSidebarToggle` used to pick the
  first laid-out one. The sidebar now remembers the Menu that opened it, and falls back to the
  tracker on show's line, then any Menu in view.
- **Done's focus on a short screen.** Done looked for its line's Menu after leaving Edit plan, by
  which time Done had left the page with the line's end, so focus fell to the body. It now finds
  the Menu first.
- **An inert copy in the way.** The looped screens keep an inert copy beyond each end, and its
  Menu comes first in the page. Scripts and e2e helpers pick the Menu inside the viewport, and so
  does the app now: focus after Delete tracker had landed on the copy's Menu, then the body.
- **A tap that never rests.** With the sidebar over the page, the screens track no touch, and the
  lift took that as a possible scroll. The page then waited for a `scrollend` a tap never sends,
  and the copies beyond each end were never redrawn. Each touch now records whether it scrolled.
- **A live region keeps its header.** Reka hides the page behind a dialog with the aria-hidden
  package, which leaves `[aria-live]` elements shown. The daily target's announcement in the
  grid's corner kept the corner header in, with every word of its name hidden; axe flagged it.
- **A long name on a short line.** In Edit plan on a 667px-wide phone on its side, the name field
  wrapped and pushed the rows down. It keeps to one line with an ellipsis now.
- **Around 150 unit tests and 20 e2e files** pressed the old gear, +, Work or bar buttons. Tests
  whose subject survived reach it through the sidebar now (`sidebarKit.ts` in unit tests,
  `openSidebar`, `pickInSidebar` and `menuBox` in `e2e/support.ts`); tests of removed controls
  were deleted.
