The header over the planner's screens: on the week, the band with Menu alone at its start and the tracker on show's name centred; in Edit plan, the bar in the band's place with Menu, the name as its field and the green Save. It is the same for everyone (K373): every action is in the Sidebar, which Menu opens.

## On the week: the band (K350, K365, K373)

- **One line** (mockup `261219-name-title`): **Menu** at its start (K368, mockup `261221-sidebar`), the tracker on show's name as its title, or "Today" on the Today screen, with no colour (K432), and nothing at its end. The name is in the week's type, `title-1` at `--fs-title` (max(30px, 40u), 30n folded), in `ink`, and follows the screens as they move. Its box reaches 0.2em past its line, above and below, so the tails of g and y show whole. The empty end is as wide as Menu, so the name is centred on the page (K365). A name too long drops a size at a time to the section title's size (`--fs-section`), then is cut with an ellipsis, the whole name in its tooltip. At 390px "Strength & Mobility" shows whole.
- **The tracker's colour** (K434, mockup `261229-today-and-colours`, 2A): a line under the name, exactly as wide as the name, max(5px, 5u) thick with 2px corners, starting 0.6em under the name's middle, clear of the tails of g and y. It is `tracker-<colour>`, one of seven, picked on CustomiseTrackersPage. A tracker with none has no line, and nothing moves. The name stays in `ink`.
- **The week is the page's `<h1>`**, for a screen reader only: "21–27 December", or "Week 52" when Settings says so (K131), with the dates for a screen reader. The band's name is `aria-hidden`; each screen's `<h2>` names the tracker (PlannerScreen).
- **"View current week"** (K130) follows the name on another week, the two centred together: a quiet link, max(15px, 17u) in `ink-secondary`, underlined, with a 44px target. In a rolling window it says "View today" (K246). On a phone's strip in Mon–Sun it shows once no day of the current week is on show (K390).
- **Pinned at the top** (K86, K88, K233): the band's height is `--week-band`, 85px at 1280 × 800 with its rule, 28u above the line and 12u below, and 24u more in an unfolded window 900px tall or more, 36u from 1100px, for the dots under the name (K444, K499, PositionDots), which the bar keeps empty in Edit plan. Once a screen is under it, a 1px `line` shows at its foot. It is the one thing pinned along the window's top edge, so iOS Safari fills the status bar with its `canvas`.
- **Menu** (K369): an IconButton at the week's size (30px in 48px on a laptop, 26px in 44px on a phone; IconButton `week`, K305), Lucide `menu` (three lines), named "Menu", `aria-haspopup="dialog"`, `aria-expanded` and `aria-keyshortcuts="M Q"`, in `ink-secondary` (`ink` on hover), its icon on the margin (`--band-pad-x`, K381). It has a Tooltip, "Menu", or its name under it with Names under the icons on (K336). A press doesn't focus it, so a touch screen never scrolls to it (K100).
- **The Sidebar** (its card) holds every action, in three groups: the tracker on show's, headed by its name (Add exercise, or a programme's Add activity, A (K511); Edit tracker, or a programme's Edit programme, E (K512), reading Finish editing in Edit plan; Ask, C; Progress or Programme), or on Today a group named "Today" with Ask in it (K441); Manage trackers (New tracker, T; Customise trackers, R; Programmes library, P; Delete tracker, D); and the person's, pinned to its foot with no heading on screen (Print…, Settings, S, Profile) (K375). **M** or **Q** opens it and closes it (K372, K376). Picking Edit tracker, Edit programme or Finish editing by the keyboard puts focus on the Menu that takes the old one's place. A page the Sidebar opens gives focus back to Menu as it closes (K373). Full screen has no item; F still works. Sign out is on the ProfilePage.

## In Edit plan: the bar (K370, K371, K373)

- **The bar takes the band's place**, the same height, its line where the band's is, so the days' row stays put. It holds **Menu** where the band's stood, the tracker on show's name as a **TitleField** that renames it, and **Save** at its end. Enter or a press away saves the name; Escape puts the old one back; an empty name says "Enter a name." under it. While the field has focus it keeps the tracker it names, so a scroll under it can't move a draft onto another tracker. On another week "View current week" follows the name, as on the band. The tracker's colour is under the name here too (K434), and grows with it as it is typed; an empty name has its message there instead.
- **The name is centred in the gap** between Menu and Save (K370), and slides there from its place on the band as Edit plan opens, and back as it closes: 240ms, `cubic-bezier(0.2, 0, 0, 1)`, along the line only. Under reduced motion it moves straight there. Neither the bar nor the page moves (K210's slide doesn't play).
- **Save** (K371, K377): on a laptop the save Button, a pale green "✓ Save"; folded, IconButton's `save` variant, the tick alone at the week's size. Both are named "Save, finish editing", key E. Every change is saved as it is made, so Save only leaves Edit plan. If it had focus, focus goes to the band's Menu.
- **No week arrows and no week label** in Edit plan: ← and → and the week swipe still move the week. Edit plan draws no line along the window's top: the bar in view says it is on (K314).
- Closing a new activity in Edit plan puts focus on Menu (K318).

## Out of sight (K25, K292)

- **On the week the bar is hidden above the top edge** and holds only the week's arrows and the week, centred: a `nav` labelled "Week", "Previous week" (`chevron-left`) and "Next week" (`chevron-right`), each a max(28px, 30u) icon in a max(48px, 48u) quiet square with a Tooltip, around the week label in `title-1` at `--bar-week` (the section titles' max(30px, 40u)), `tabular-nums`, `aria-live="polite"`, with a minimum width so the arrows never jump. "View current week" follows the next arrow on another week: a secondary Button, max(44px, 48u) tall.
- **The keyboard floats it** by focus: the bar slides over the screen in 160ms (none under `prefers-reduced-motion`) while keyboard focus is inside it (`:focus-visible`), with its `line` rule and `shadow-overlay`. Focus a press leaves in it doesn't float it (K359). Tab from the top of the page reaches "Skip to today", then "Edit tracker", or "Edit programme" on a programme's tracker ("Save" in Edit plan; K82, K91, K512), then the bar's controls. Escape takes focus out and hides it.
- **"Edit tracker" for the keyboard** (K82, K91; "Edit programme" on a programme's tracker, K512): the second Tab stop, out of sight until it has focus, then shown over the start of the bar like "Skip to today" (a `panel` pill with the focus ring). Pressing it opens Edit plan; in Edit plan it reads "Save" and goes back. Its key is E. A mouse or a finger uses the Sidebar's item or Save.
- No long press, no double-click and no handle opens Edit plan (K292): holding a finger or the mouse anywhere does nothing but a day box's or a day name's own long press (DayMark, K201).

## A short screen (K284, K374)

A phone on its side (landscape, 540px tall or less, as 844 × 390) has no band (mockup `261222-landscape-sidebar`).

- **Each tracker keeps its title line** (SectionHeader): Menu alone at its start, the name, and on the first tracker the week ("Week 52", K285), never cut. Menu opens the Sidebar for that line's tracker. The tracker's colour is a line under the name, as on the band (K434). The gear, +, Work and More are gone: the Sidebar holds them.
- **In Edit plan** the line is Menu, the name as its field, the daily target after it while Daily goal is on (a Stepper reading "3 per day"), "Week 52 ⌄", and the green Save, its tick alone. Each control is a 44px target reaching past the line, so the line keeps the title's height.
- **The bar stays out of sight** there in Edit plan too, and takes no room (`--bar-height` 0). "Week 52 ⌄", a button with `aria-expanded` and `aria-controls` on the bar, named "Week 52: week and actions", brings it down over the screen with the `overlay` shadow: the week's arrows and the week, centred, and nothing else. A press outside it, or Esc, puts it back, and Edit plan stays on.
- **The Sidebar** is 700px wide there, its three groups side by side (Sidebar, A short screen).

## Keys (K91)

On the week and in Edit plan: **E** goes into Edit plan and out again. **Esc** leaves full screen, or else puts the bar back, or else leaves Edit plan. **F** is full screen, where the browser has one. Print is the browser's ⌘P. **A** adds to the tracker on show, as the Sidebar's Add does ("New food" on a food tracker), and on a programme's tracker opens its overview with the Add activity form open, or does nothing once the programme has ended (K511); on a short screen it adds to the screen showing most (K109, K346). **D** asks to remove the tracker on show, on a short screen the one showing most (K383). ← and → go to the previous and the next week, except while focus is in something that moves by the arrows itself: a grid's cells, a SegmentedControl, tabs, a menu, a list or a slider (K133). A key does nothing while typing in a field, with Ctrl, ⌘ or Alt held, or while a dialog or popover is open; in a dialog Q and X close it (K395). The Sidebar is the exception (K376): it closes and the key does its work, and Escape only closes it. On a touch screen a sideways swipe on the week does what ← and → do (K231), and so does two fingers' sideways swipe on a trackpad, one week a swipe (K272). On every page, signed in (K399): **M** and **Q** open and close the Sidebar (K372, K376, K398), **H** goes to Today, back on this week and out of Edit plan if need be (K432), **B** goes back (K105), **C** opens Ask, while the API answers questions, **T** New tracker, **P** Programmes (K178) and **S** Settings, **L** opens Settings on Labs (K396), and **?** opens the list of them all (ShortcutsDialog, K383).

## Use

- `canvas` background with a 1px `line` rule below; no blur. No wordmark (K81): the product's name is in the page title and on the sign-in card.
- **Full width** on the page's own margins (the PlannerScreen's 24u at the sides, K381). Menu's icon is on the margin, on the names' line, and the Sidebar's Close is in the same place. Every size follows the screen through the PlannerScreen's `u`.
- **Folded** (held upright under 1000px wide, or any screen under 760px wide): the same one line, Menu and the name; in Edit plan, Menu, the name and Save's tick.
- Never `pen` in the band or the bar. Nothing in either prints: on paper the week heads each tracker's page (SectionHeader).
- The SettingsPage, the ProfilePage and the other pages have no bar (K52).

## States

- Menu, the arrows take `tile` on hover (Save its `save-fill-hover`) and a 2px `focus` outline at 2px offset.
- Every target is at least 44px. Nothing scrolls sideways down to 320px.

## You provide

- The tracker on show (its name, followed as the screens move), the rename handler, and the Edit plan state.
- The week label for the week on screen (its dates or its number, K131), and whether it is this week (to hide "View current week"). With Week view on Last 7 or Last 14 days (K243): the window's title, "Last 7 days" on the window ending today, else its dates (K246), and "View today" in place of "View current week".
- Handlers for previous, next and this week, and the Sidebar's open state.
