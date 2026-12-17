A 44px square button that shows one Lucide icon and carries its meaning in an accessible label, or a larger square at the week's size.

## Use

- For actions whose icon is understood at a glance and repeats often: previous and next week (`chevron-left`, `chevron-right`), close (`x`), clear a search, the Stepper's `minus` and `plus`, and a section's Move up and Move down (`arrow-up`, `arrow-down`) while the item page is arranged (K66, at Edit plan's max(44px, 52u)).
- **Quiet** (the default): no border, `ink` icon, a `tile` fill on hover and while its popover or menu is open (`aria-expanded="true"`).
- **Outlined:** 1px `control-border`, for a button that sits alone in a form or beside fields.
- **The week's size** (`size="week"`, K305): one size for every icon by the week, so they keep the grid's scale in the view and in Edit plan: a 30px icon in a 48px target on a 1280×800 laptop (`--week-ib-icon`, `--week-ib`: max(26px, 30u) in max(44px, 48u)), growing with the screen as the grid does, and exactly a phone's 26px in 44px when folded or on a phone on its side. In `ink-secondary`, `ink` on hover. It is the size of the week band's edit toggle, Add and Work (K304), Edit plan's pressed toggle in the bar, a tracker's title-line icons (Edit plan's + and bin, K307; a short screen's toggle, Add, Work and More), and the way back on a page (`arrow-left`, "Back to the week", with a Tooltip; K311). The Header's arrows and BarActions draw their icons at the same size (K305).
- **A toggle** (`aria-pressed`): the edit toggle (K293, K294), Lucide's `square-pen` at the week's size, named "Edit plan", at the week band's left end beside Add (K304) and on a short screen at the start of each tracker's title line. Pressed, in Edit plan, it draws exactly as unpressed: `ink-secondary`, `ink` and the `tile` on hover, no ink square (K315). `aria-pressed="true"` tells a screen reader Edit plan is on, and the bar in view shows it. The press changes the mode, so the pressed one at the start of Edit plan's bar is the same control in the same place.
- **A link** (`href`): the same square as an `<a>`, for a control that goes somewhere: the week band's Work (`trending-up`, "Work for Strength", or a programme's "Week 4 of 8. Open the programme"; K296), alone at the band's right end (K304), and the way back on a page (`arrow-left`, "Back to the week", K311), each at the week's size in `ink-secondary`. A screen reader calls it a link, and Enter follows it.
- The icon is 20px, Lucide outline at 1.5px stroke in `currentColor`, `aria-hidden="true"`. The hit area is 44 × 44px, `radius-md`, on every layout; where a page sizes it to the screen it only grows: the week's size (above), the week's arrows in the Header (max(48px, 48u) with a max(28px, 30u) icon, K305), and Edit plan's remove and a Dialog's Close (max(44px, 52u) with a 28u icon, K54, K55). The Header's Settings is a BarAction.
- Not for actions people meet once or rarely (sign out, import, export): use a Button with words. Never an emoji or a Unicode glyph in place of the icon.

## States

- Hover and open: `tile` fill, 120ms, none under reduced motion.
- Pressed (a toggle that is on): drawn as at rest; `aria-pressed` adds nothing to the look (K315).
- Focus: a solid 2px `focus` outline at 2px offset.
- Disabled: 40% opacity, only when the action cannot happen at all. A step at its limit (the Stepper) or a move at an end (the item page's first section's Move up) uses `aria-disabled` so focus stays put: the press does nothing, the icon fades to 40% and there is no hover fill.

## You provide

- `label` (required): the accessible name, as a verb phrase or the thing it opens: "Previous week", "Next week", "Close", "Clear search", "Move Notes up". An action on one thing names it, since a list of "Delete" buttons is useless out of context. The component sets it as `aria-label`; a button without one must not render.
- `icon`: the Lucide name. `variant` (`quiet`, `outlined`), `size` (`base`, 44px; `week`), the click handler, and `aria-expanded` and `aria-controls` when it opens something. `aria-pressed` for a toggle. `href` for a link, which then takes no `type`.
