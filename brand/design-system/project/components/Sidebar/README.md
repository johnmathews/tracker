A panel that slides in from the left over the page, holding the app's actions in groups; Menu opens it, for everyone (K373).

## Use

- **John's pick (2026-12-21, mockup `261221-sidebar`, K369).** Full height from the left edge, over the page, on `panel` with a 1px `line` on its open edge and the `overlay` shadow, over the `scrim` at 40%. max(320px, 340u) wide, or max(280px, 300u) on a laptop (K394), growing with the window as the page does (K382), and never closer than 56px to the far edge, so a phone shows a strip of the week beside it. The same on a laptop and a phone: it never docks.
- **It slides** in and out over 240ms, `cubic-bezier(0.2, 0, 0, 1)`, the scrim fading with it. Under reduced motion it is there at once.
- **Menu opens it** wherever Menu stands: at the start of every page's top line (PageHead card, K398), at the week band's start, at the start of Edit plan's line, and on a short screen at the start of each tracker's title line, where it opens the Sidebar for that line's tracker (K374).
- **The head** has Close (Lucide `x`, at the week's size, "Close the menu") at its top left, exactly where Menu stands under it, so one spot opens and closes it (K381). Its X, the headings and the items' icons are on the page's edge line, with the week's names.
- **The body** scrolls on its own. Each **group** has a heading, then its items 2px apart. The **foot** group is pinned to the bottom over a `line`, with no heading on screen (`labelHidden`): its name is for a screen reader only.
- **An item:** the Menu card's, max(48px, 52u) tall, `space-3` at the sides, a max(22px, 26u) Lucide icon then its name in `label` type at the size of the pages' labels, max(16px, 19u) (K382, mockup `261222-margins-keys-dialogs`, 2 A; 75% of it on a laptop, below), `ink`, `radius-md`, the `tile` under the pointer. At its end, in `caption` type and `ink-secondary`, its key ("A", "E", "C", "T", "R", "P", "D", "S") or a detail (Profile's email). An item that goes to a page is a link; one that acts is a button.
- **On a laptop or desktop (K391, mockup `261223-desktop-text-size`):** the words, the headings, the keys, the detail and the icons are 75% of these sizes, or the share picked in Settings › Labs, Sidebar text, from 70% to 110%. The words are never under 14px and the icons never under 20px. It is max(280px, 300u) wide, whatever its text's size (K394). The rows keep their height. A phone and a tablet keep the full sizes and width.
- **The key and the detail** have a line 1.375 of their size, so a cut email keeps the foot of a g or a y (K393).
- **A heading:** `label` type in `ink-secondary`, the items' size, on the items' left edge.
- **The space over a heading (K375, mockup `261222-save-grips-grouping`, 4 A):** 40px under Close, 56px under the group before it. A window too short for both takes it from the two together, down to 16px each, before the body scrolls.
- **Manage trackers stays put (K441, mockup `261229-sidebar-steady`, A):** it is at one height on every screen, so the eye finds it. The first group's place is always four items tall, the most a tracker has, however few it holds. It is kept empty on Today while Ask is off. The items a screen leaves out further down (Delete tracker, Print…) are made up at the body's end, so a low window shrinks the space over the headings by the same amount everywhere. On a short screen, on every page, Manage trackers is the middle column.
- **In the app** (AppSidebar): the tracker on show's group, headed by its name (Add exercise, A, `plus`, the kind's own words, or on a programme's tracker **Add activity**, which opens the programme's overview with the ChangeSheet's Add activity open, and none once the programme has ended (K511, mockup `261231-programme-menu`); **Edit tracker**, E, `pencil`, on a programme's tracker **Edit programme**, so the two kinds are told apart (K512), or **Finish editing**, `check`, while editing; Ask, C, `message-circle`, while the API answers questions; **Progress**, `trending-up`, the tracker's Work page, or Programme on a programme's tracker); **Manage trackers** (New tracker, `layers-plus`; Customise trackers, R, `palette`, K431, K442; Programmes library, P, `library-big`; Delete tracker, `trash-2`, for the tracker on show, asked first in the ConfirmDialog); and the person's in the foot, "You" for a screen reader (Print…, `printer`, with no key, since ⌘P is the browser's; Settings, S, `sliders-horizontal`; Profile, `circle-user-round`, with the email). On **Today** the first group is "Today", with Ask in it (K441), and in a week with no trackers it is "Go to", with Ask in it. P is Programmes' key (K178, K373). Picking an item closes it. **M** opens it and closes it (K372), and so does **Q**, under the left hand (K376). The week's other keys work over it: it closes, then the key does its work, so A opens the new item page. Escape only closes it. Full screen has no item; F still works.
- **On every other page (K398):** what acts on a tracker is left out, and Print… with it. **Go to** comes first: Home (H, `house`, the Today screen, K432) and Ask (C). Then Manage trackers without Delete tracker, and the person's foot. The item of the page on screen sits on `tile` with `aria-current="page"`.
- **A short screen** (a phone on its side, 540px tall or less; K374, mockup `261222-landscape-sidebar`): 700px wide, never closer than 56px to the window's far edge, so every item is in sight in 390px. The three groups stand side by side, a column each, 8px apart with a 1px `line` between, the person's last with no heading on screen and no line above it. Each heading tops its column, 4px down. Items are 44px tall, the least a target may be, and on a touch screen they leave their keys out: the columns are narrow and a phone has no keyboard. Close is on the title line's height, where the line's Menu stands (K381).
- For a short set of actions that don't fit a bar. Not for content or forms: those are a page or a Dialog. Not for a list to come back to beside the page: that is a SidePanel.

## States

| State | Look |
| --- | --- |
| Closed | Nothing; Menu in the band, `aria-expanded="false"`. |
| Open | The panel from the left, the scrim over the page. |
| Open, a short screen | 700px wide, a column per group, 44px items (K374). |
| Hover | The item's `tile`. |
| The page on screen | Its item on `tile` (K398). |
| Focus | The solid 2px `focus` outline, inset 2px so the body's edge doesn't cut it. |

## Accessibility

- A modal dialog named "Menu" (Reka's Dialog): focus goes to the panel itself on open, with no ring, and stays inside; Tab's first stop is Close (K376). Escape, Close, a press on the scrim or a toggle key (`toggleKeys`, M and Q in the app) closes it.
- On close, focus goes back to Menu if the keyboard pressed Menu. Opened by M or Q, it goes back to where it was, so no ring appears on Menu (K376); after a press it goes nowhere, so a touch screen doesn't scroll (K100). The app moves it to the Menu that stands where the old one was when Edit plan opens or closes. A page an item opens gives focus back to Menu as it closes (K373): on a short screen, the Menu of the line it was opened from (K374).
- Each group is a list named by its heading. A key is shown `aria-hidden` and named in `aria-keyshortcuts`. An item's name starts with its visible words (WCAG label in name). Delete tracker's is in its words, "Delete tracker" and the tracker's name for a screen reader only: with a key at its end an `aria-label` wouldn't hold all the item shows.
- `ink` on `panel` is 16.7:1 in light and 13.1:1 in dark; `ink-secondary` on `panel` 6.8:1 and 7.1:1 (measured on the mockup).

## You provide

- `open` (v-model), `label` if not "Menu", and `toggleKeys`, the keys that close it from inside as they opened it.
- The groups (SidebarGroup with a `label`, `labelHidden` for no heading on screen, `rows` for the least items its place is tall, and `empty` for the place alone) in the default slot, with a SidebarRest of the `rows` a screen is short of at their end, and the foot group in the `foot` slot.
- Each SidebarItem's icon (the `icon` slot), its words, and `href` for a link or a `select` handler; `keys` for its key, or `detail` for words at its end; `current` on the page's own.
- A `closeAutoFocus` handler to say where focus goes on close.
