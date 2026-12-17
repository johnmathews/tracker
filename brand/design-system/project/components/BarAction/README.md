A tile in the Header for one of its actions: a Lucide icon with its name under it, as big as the week below it.

## Use

- Only in the Header (K47), for its actions, at its end: "Ask" (`message-circle`), "Settings" (`settings`), "Print…" (`printer`), "Full screen" (`maximize`, or `minimize` and "Exit full screen"; K49), "Profile" (`circle-user-round`; K106), the trigger of the account's Menu. In Edit plan, "Add tracker" (`plus`, K124), then for the tracker on show "Delete tracker" (`trash-2`), named "Delete tracker, Strength" so the shown name sits inside it (WCAG label in name), which asks first in the ConfirmDialog (K316). It follows the tracker on show as the screens move; a short screen's bar has none, its lines keeping theirs. The bar has no Add of the tracker's: the week's + and the A key open the add page (K318). Edit plan has no Done: the pressed edit toggle at the bar's start (an IconButton, K294), E or Esc leave it (K91). Elsewhere, an action is a Button or an IconButton.
- The icon over its name, centred, `radius-md`, no border. The icon is Lucide outline at the 1.5 stroke in `currentColor`, `aria-hidden="true"`; the name is `label` type (600, sentence case) in `ink`, and it is the accessible name.
- Its sizes follow the screen with the Header (PlannerScreen's `u`): the icon is the week's, max(26px, 30u), as big as the band's icons and Edit plan's line (IconButton `week`, K305); the name max(14px, 14u) under it (K306), 2u between them, 4u × 8u padding, at least max(76px, 84u) wide so a short name doesn't make a thin target. So the bar fits the week band's height (K306). On a phone on its side that doesn't fold, the name is 16px. Folded (a phone or an upright iPad, `n`), the icon is 26n and the name 16n, and the tiles share the Header's second row equally, none narrower than its name: where they don't fit one row they wrap onto another (K317). In Edit plan on a laptop a tile is its name's width with 6u either side, at least 48u, so the nine fit beside the week (K317).
- **A toggle** (`aria-pressed`) takes the selected segment's fill while on: `ink`, with the icon and name in `on-ink`. Never the pen. No Header action is a toggle now: the Edit plan toggle (K48) went with K82, and the filled Done (K82) with K91. Edit plan's toggle is an IconButton at the bar's start (K294), not a BarAction.
- **Its key** (K91, K109): Ask, Settings, Programmes and Full screen each carry `aria-keyshortcuts` (A, S, P, F), the key that does the same on the week. Print has no key of its own: ⌘P or Ctrl+P is the browser's (K178).

## States

- Hover: a `tile` fill, 120ms, none under reduced motion. Pressed and hovered keeps the `ink` fill.
- Focus: a solid 2px `focus` outline at 2px offset.
- Pressed (a toggle that is on): `ink` fill, `on-ink` icon and name.
- Every tile is at least 44px in both directions, on every layout.

## You provide

- `label`: the action's name, shown under the icon and used as the accessible name ("Full screen", "Settings", "Print…").
- The Lucide icon in the default slot.
- `pressed` for a toggle, left out for an ordinary action; `aria-keyshortcuts` for its key, if it has one. The click handler.
