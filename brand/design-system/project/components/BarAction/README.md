One of the Header's actions: a Lucide icon at the week's size with its name in a Tooltip, or, with Settings › Labs' Names under the icons on, the icon over its name.

## Use

- Only in the Header (K47), for its actions, at its end, in three groups (K351, request point 6), 8u apart inside a group and `--bar-group-gap`, max(24px, 32u), between groups. The tracker's group, in Edit plan only: "Add tracker" (`layers-plus`, K124, K362: trackers are a stack of screens and it adds one; unlike the band's bare + for Add exercise, and nothing else uses it), then for the tracker on show "Delete tracker" (`trash-2`), named "Delete tracker, Strength" so the shown name sits inside it (WCAG label in name), which asks first in the ConfirmDialog (K316). The pages' group: "Programmes" (`calendar-range`) and "Ask" (`message-circle`, only while the API answers questions). The page's own group: "Settings" (`sliders-horizontal`, K337: the gear is the edit toggle's), "Print…" (`printer`), "Full screen" (`maximize`, or `minimize` and "Exit full screen"; K49) and "Profile" (`circle-user-round`; K106), the trigger of the account's Menu. The markup and the tab order follow the groups, and a group wraps whole, never inside itself. Delete tracker follows the tracker on show as the screens move; a short screen's bar has none, its lines keeping theirs. The bar has no Add of the tracker's among its actions: the week's + and the A key open the add page (K318), and with Settings › Labs › Tracker name as the title on, the + at the bar's start is an IconButton (Header, K350). Edit plan has no Done: the pressed edit toggle at the bar's start (an IconButton, K294), E or Esc leave it (K91). Elsewhere, an action is a Button or an IconButton.
- **Icons only, the default (K336).** The icon alone, at the week's size, in `ink`: max(26px, 30u) in a max(44px, 48u) square on a laptop (IconButton `week`, K305), so it matches the week's arrows and the edit toggle beside it. Folded (a phone or an upright iPad, `n`), the icon is 26n and the box at least max(44px, 26n + 18px) tall; the groups share the line, spread to its ends, each icon beside the next (K351). The name is visually hidden and stays the accessible name, so a screen reader hears "Settings" as before. A **Tooltip** under the icon shows the name: after 400ms of hover, at once on keyboard focus (Tab). The bar's tooltips are one group, so moving along the bar shows each next name at once. A touch screen has no hover: the icons carry the meaning, and the Labs switch puts the names back.
- **Names under the icons (Settings › Labs, K336).** The icon over its name, centred: the name is `label` type (600, sentence case) at max(14px, 14u), 16n folded and 16px on a phone on its side that doesn't fold, 2u under the icon, 1.3 line height. The tile pads 4u above and below and 6u at the sides (4px folded), and is at least max(44px, 48u) wide, never narrower than its name folded. It has no Tooltip, since the name is on show. The band's and the bar's IconButtons that show their names take the same tile (IconButton, Named), so the Edit plan toggle is one width in the band and the bar.
- The icon is Lucide outline at the 1.5 stroke in `currentColor`, `aria-hidden="true"`. `radius-md`, no border.
- **A toggle** (`aria-pressed`) takes the selected segment's fill while on: `ink`, with the icon (and name) in `on-ink`. Never the pen. No Header action is a toggle now: Edit plan's toggle is an IconButton at the bar's start (K294), not a BarAction.
- **Its key** (K91): Settings, Programmes and Full screen each carry `aria-keyshortcuts` (S, P, F), the key that does the same on the week. Ask has no key (K346): A adds to the tracker on show. Print has no key of its own: ⌘P or Ctrl+P is the browser's (K178).

## States

- Hover: a `tile` fill, 120ms, none under reduced motion; icons only, the Tooltip after 400ms. Pressed and hovered keeps the `ink` fill.
- Focus: a solid 2px `focus` outline at 2px offset; icons only, the Tooltip at once.
- Pressed (a toggle that is on): `ink` fill, `on-ink` icon and name.
- Every action is at least 44px in both directions, on every layout.

## You provide

- `label`: the action's name, the accessible name and the Tooltip's words ("Full screen", "Settings", "Print…"); shown under the icon while `named`.
- `named`: the account's Names under the icons (the planner store's `iconNames`), off by default.
- The Lucide icon in the default slot.
- `pressed` for a toggle, left out for an ordinary action; `aria-keyshortcuts` for its key, if it has one; `aria-label` where the name should say more than the shown words ("Delete tracker, Strength"). The click handler.
