Every keyboard shortcut of the app in one small dialog, which the ? key opens and closes on any page.

## Use

- **John's pick (2026-12-22, mockup `261222-margins-keys-dialogs`, 3 A, K383).** The ConfirmDialog's frame: the title "Keyboard shortcuts" and × over a 1px `line`, then the list. At most max(640px, 820u) wide, on the `scrim` at 40%.
- **Two columns,** 48u apart, and one under 640px. A group never breaks across them. The body scrolls inside when a window is too short. It takes focus on Tab, so the arrow keys scroll it.
- **The groups,** each a heading in `label` type and `ink-secondary`: This tracker (add an activity, Edit plan, delete the tracker), The week (the weeks, a day's mark, full screen), Go to (Home, Menu, Ask, New tracker, Customise trackers, Programmes library, Settings, its Labs tab) and Anywhere (back, Escape, Q or X to close what's open, this list).
- **Keys that don't work here (John's pick, 2026-12-23, mockup `261223-ask-and-page-heads`, Q3 A, K400).** Off the week, This tracker and The week are greyed: names and keys in `ink-secondary`, each key at weight 400 in a `line` border with no fill, and the heading ends with "· on a tracker only" at 0.88 of the text, weight 400. They stay in the list, so it reads the same everywhere.
- **A shortcut:** its name at the left, its keys at the right, max(36px, 36u) tall over a 1px `line`, at the pages' label size, max(16px, 19u).
- **A key:** a cap with its letter in 600 `ink`, on `tile` with a 1px `control-border` and `radius-sm`, at 0.88 of the text. Two keys for one job have "or" between them.
- Ask is listed only while the API answers questions, and Full screen only where the browser has one. A shortcut added to the app is added here too.

## States

| State | Look |
| --- | --- |
| Open | The panel on the scrim, focus on it with no ring. |
| Off the week | This tracker and The week greyed, with why (K400). |
| A phone | One column, scrolling inside the panel. |

## Accessibility

- A modal dialog named by its title (Reka's Dialog). Focus goes to the panel itself, so no ring shows until Tab, whose first stop is ×. Escape, ×, the scrim, ?, Q and X close it, and focus goes back where it was.
- Opened over the Sidebar, it closes the Sidebar first (K376). It doesn't open while typing in a field or over another dialog.
- Each group is a section named by its `<h3>`, and its shortcuts are a description list: the name, then its keys in `<kbd>`.
- A key's `ink` on `tile` is 14.4:1 in light and 12.0:1 in dark (measured on the mockup). A greyed key's `ink-secondary` on `panel` is 6.8:1 and 7.1:1.

## You provide

- `open` (v-model) and `groups`, from `shortcutList` (`src/lib/shortcutList.ts`), told whether the week is on screen. A group's `off` greys it and says why.
