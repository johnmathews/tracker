# Which week do Notes and Details belong to

**Question:** how the item page says which week its Notes and Details belong to, and how far an
edit reaches, now that they belong to weeks (an edit on this week reaches the weeks after it; an
edit on an earlier week changes only that week). The plan, Recent weeks, Remove and every colour
stay as they are.

**Status:** decided: B (decision ID assigned in W9).

**Link:** https://claude.ai/artifact/3pxStW7GC25fgbC12887yr

## Options

Every option shows the page opened from this week, from the week of 19 October (editing the notes),
and from a week whose plan doesn't hold the item. In that last case Notes and Details are
read-only, from the week of the latest plan, as the plan section already is (F4). No colour is new:
every line is `ink-secondary` on `canvas`.

- **A. The headings name the week**, as the plan's does: "This week's notes" / "Notes for the week
  of 19 October", and the same for Details; "Latest notes" and "Latest details" for an item not in
  the week. On an earlier week a line under each heading reads "An edit here changes only the week
  of 19 October." This week has no line. (Recommended: it reuses the page's own pattern, and the
  warning shows only where an edit behaves differently.)
- **B. One line under the name** for the whole page, on every week: "Notes and details for the week
  of 19 October. An edit changes only that week." The headings stay "Notes" and "Details".
- **C. Only while editing:** the notes field's hint and a hint under the Details fields say "Saves
  to the week of 19 October only." (or "Saves to this week and the weeks after it.").

## Decision

B, one line under the name. John, 2026-11-29: "B. One line under the name". The headings stay
"Notes" and "Details". On this week the line reads "Notes and details for this week. An edit
carries on into the weeks after it." On an earlier week: "Notes and details for the week of 19
October. An edit changes only that week." For an item not in the week opened, the line replaces
the plan's own line: "Kettlebell swings isn't in this week's plan. Its plan, notes and details are
from the week of 12 October.", and the plan, notes and details are read-only.

## Rounds

- **1, 2026-11-29:** the first options, A to C. John picked B.
