A panel that slides in from the left over the page, holding the app's actions in groups; Menu opens it, for everyone (K373).

## Use

- **John's pick (2026-12-21, mockup `261221-sidebar`, K369).** Full height from the left edge, over the page, on `panel` with a 1px `line` on its open edge and the `overlay` shadow, over the `scrim` at 40%. 320px wide, and never closer than 56px to the far edge, so a phone shows a strip of the week beside it. The same on a laptop and a phone: it never docks.
- **It slides** in and out over 240ms, `cubic-bezier(0.2, 0, 0, 1)`, the scrim fading with it. Under reduced motion it is there at once.
- **Menu opens it** wherever Menu stands: at the week band's start, at the start of Edit plan's line, and on a short screen at the start of each tracker's title line, where it opens the Sidebar for that line's tracker (K374).
- **The head** is the band's height, with Close (Lucide `x`, at the week's size, "Close the menu") at its top left, level with Menu, its X on the items' icons' line, 20px in (K372).
- **The body** scrolls on its own. Each **group** has a heading, then its items 2px apart. The **foot** group is pinned to the bottom over a `line`, with no heading on screen (`labelHidden`): its name is for a screen reader only.
- **An item:** the Menu card's, at least 48px tall, `space-3` at the sides, a 22px Lucide icon then its name in `label` type, `ink`, `radius-md`, the `tile` under the pointer. At its end, in `caption` type and `ink-secondary`, its key ("A", "E", "P", "S") or a detail (Profile's email). An item that goes to a page is a link; one that acts is a button.
- **A heading:** `label` type in `ink-secondary`, on the items' left edge, 28px under Close or the item before it (K372).
- **In the app** (AppSidebar): the tracker on show's group, headed by its name (Add exercise, A, `plus`, for a tracker that takes one; Edit plan, E, `pencil`, or **Finish editing**, `check`, in Edit plan; Delete tracker, `trash-2`, asked first in the ConfirmDialog); **Trackers** (New tracker, `layers-plus`; Programmes library, P, `library-big`); and the person's in the foot, "You" for a screen reader (Ask, `message-circle`, while the API answers questions; **Progress**, `trending-up`, the tracker's Work page, or Programme on a programme's tracker; Settings, S, `sliders-horizontal`; Print…, `printer`, with no key, since ⌘P is the browser's; Profile, `circle-user-round`, with the email). P is Programmes' key (K178, K373). Picking an item closes it. **M** opens it and closes it (K372). Full screen has no item; F still works.
- **A short screen** (a phone on its side, 540px tall or less; K374, mockup `261222-landscape-sidebar`): 660px wide, never closer than 56px to the window's far edge, so every item is in sight in 390px. The three groups stand side by side, a column each, 8px apart with a 1px `line` between, the person's last with no heading on screen and no line above it. Each heading tops its column, 4px down. Items are 44px tall, the least a target may be (48px elsewhere). Close sits on a 52px line, its X centred on it.
- For a short set of actions that don't fit a bar. Not for content or forms: those are a page or a Dialog. Not for a list to come back to beside the page: that is a SidePanel.

## States

| State | Look |
| --- | --- |
| Closed | Nothing; Menu in the band, `aria-expanded="false"`. |
| Open | The panel from the left, the scrim over the page. |
| Open, a short screen | 660px wide, a column per group, 44px items (K374). |
| Hover | The item's `tile`. |
| Focus | The solid 2px `focus` outline, inset 2px so the body's edge doesn't cut it. |

## Accessibility

- A modal dialog named "Menu" (Reka's Dialog): focus goes to Close on open and stays inside. Escape, Close, a press on the scrim or its toggle key (`toggleKey`, M in the app) closes it.
- On close, focus goes back to Menu if the keyboard opened it; after a press it goes nowhere, so a touch screen doesn't scroll (K100). The app moves it to the Menu that stands where the old one was when Edit plan opens or closes. A page an item opens gives focus back to Menu as it closes (K373): on a short screen, the Menu of the line it was opened from (K374).
- Each group is a list named by its heading. A key is shown `aria-hidden` and named in `aria-keyshortcuts`. An item's name starts with its visible words (WCAG label in name).
- `ink` on `panel` is 16.7:1 in light and 13.1:1 in dark; `ink-secondary` on `panel` 6.8:1 and 7.1:1 (measured on the mockup).

## You provide

- `open` (v-model), `label` if not "Menu", and `toggleKey`, the key that closes it from inside as it opened it.
- The groups (SidebarGroup with a `label`, and `labelHidden` for no heading on screen) in the default slot, and the foot group in the `foot` slot.
- Each SidebarItem's icon (the `icon` slot), its words, and `href` for a link or a `select` handler; `keys` for its key, or `detail` for words at its end.
- A `closeAutoFocus` handler to say where focus goes on close.
