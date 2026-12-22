A Lucide icon at the week's size with its name in a Tooltip, or, with Settings › Labs' Names under the icons on, the icon over its name, drawn as one of the Header's actions.

**Kept in the system, unused in the app since K373.** The Header has no actions of its own now: the Sidebar holds them all (Sidebar, K369, K373). The card stays as the drawing of an icon over its name, which IconButton's named form and the Sidebar's Close still follow (IconButton, Named).

## Use

- **Where it stood** (K47, K351, until K373): at the Header's end, in three groups, 8u apart inside a group and `--bar-group-gap`, max(24px, 32u), between groups. The tracker's group, in Edit plan only: "Add tracker" (`layers-plus`, K124, K362) and "Delete tracker" (`trash-2`, named "Delete tracker, Strength"). The pages' group: "Programmes" (`calendar-range`) and "Ask" (`message-circle`). The page's own group: "Settings" (`sliders-horizontal`, K337), "Print…" (`printer`), "Full screen" (`maximize`, K49) and "Profile" (`circle-user-round`, K106), which opened the account's Menu. Each is an item in the Sidebar now, Full screen and the account's Menu aside: F still goes full screen, and Sign out is on the ProfilePage (K373).
- A new action goes in the Sidebar as a SidebarItem, or by the week as an IconButton. Elsewhere, an action is a Button or an IconButton.
- **Icons only, the default (K336).** The icon alone, at the week's size, in `ink`: max(26px, 30u) in a max(44px, 48u) square on a laptop (IconButton `week`, K305), so it matches the week's arrows. Folded (a phone or an upright iPad, `n`), the icon is 26n and the box at least max(44px, 26n + 18px) tall; the groups share the line, spread to its ends, each icon beside the next (K351). The name is visually hidden and stays the accessible name, so a screen reader hears "Settings" as before. A **Tooltip** under the icon shows the name: after 400ms of hover, at once on keyboard focus (Tab). The bar's tooltips are one group, so moving along the bar shows each next name at once. A touch screen has no hover: the icons carry the meaning, and Names under the icons puts the names back.
- **Names under the icons (Settings › Labs, K336).** The icon over its name, centred: the name is `label` type (600, sentence case) at max(14px, 14u), 16n folded and 16px on a phone on its side that doesn't fold, 2u under the icon, 1.3 line height. The tile pads 4u above and below and 6u at the sides (4px folded), and is at least max(44px, 48u) wide, never narrower than its name folded. It has no Tooltip, since the name is on show. The IconButtons that show their names take the same tile (IconButton, Named): Menu, Done and the Sidebar's Close.
- The icon is Lucide outline at the 1.5 stroke in `currentColor`, `aria-hidden="true"`. `radius-md`, no border.
- **A toggle** (`aria-pressed`) takes the selected segment's fill while on: `ink`, with the icon (and name) in `on-ink`. Never the pen. No action was a toggle at the end (K294).
- **Its key** (K91): an action with a key carries it in `aria-keyshortcuts`, as Settings (S), Programmes (P) and Full screen (F) did.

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
