# Save, grips, grouping and the sidebar's space

**Question:** four calls on John's notes of 2026-12-22: how a dragged row groups, where a phone's grips sit on the left, Save's green in the activity modal and Edit plan, and the space between the sidebar's groups. The rows, boxes, fields and the sidebar's items stay.

**Status:** picked, A for all four (John, 2026-12-22)

**Link:** https://claude.ai/artifact/5itiijEAFvs4AdJtxFfH1r (slug `263dec1f-e34c-4f24-bb25-03908a765be1`)

`gen.py` writes `index.html`; `proto.js` and `proto.css` draw every window; `try.html` is one window at full size.

## Decided before the mockup (John, 2026-12-22)

- Save finishes and closes. Changes still save as they are made, and × keeps them too.
- The tracker's group holds Add, Edit plan, Ask and Progress. "Manage trackers" holds New tracker, Programmes library and Delete tracker. The foot holds Print…, Settings and Profile.

## Options

1. **Grouping.** A (recommended): a drag only moves a row; sliding it 36px right groups it. B: holding still over a row for half a second groups it. In both, rows make room at half a row's travel, not a whole one.
2. **The phone's grips.** A (recommended): in front of the name, which moves 26px right in Edit plan. B: in the 16px margin, over the name's start.
3. **Save's green.** A (recommended): green words on a pale fill, Delete's twin. B: the pen's solid green, as Done has now.
4. **The sidebar's space.** A: 40px under Close, 56px between groups. B (recommended): 64px and 88px. Today both are 28px.

## Picks

John, 2026-12-22: "the mockup - option A for every quesiton in it." Slide right to group; a phone's grips in front of the name; the pale green; 40px and 56px in the sidebar. Built as K375 to K380 (docs/decisions.md §4.61).

## Rounds

- **1, 2026-12-22:** the first options. Holding still was the first idea for 1. Drawn, it still groups by accident: a row lined up with its new place sits exactly over the row it would group with.
