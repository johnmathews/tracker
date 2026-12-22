# The sidebar, and the rule lifted

> Purpose: why the header's actions moved into Edit's menu and then into a sidebar, what the
> name's slide does, and the traps met on the way (K366 to K372).

## 1. The ask

John sent six changes in one message, with a laptop crop of a tracker and one of the new exercise
page:

1. The rule under the day names sat closer to the first row of boxes than boxes sit to each other.
2. "New exercise" over Name, on the new item page, should go.
3. Edit plan's toggle should move to the right, after Work, and be called "Edit".
4. "Add exercise" should be "Add".
5. In Edit plan the name should sit in the middle of the gap between the bar's two ends, and
   slide there.
6. Edit should open a menu holding Profile, Ask, Work, Full screen, Print, Settings, Programmes,
   Add tracker and Delete tracker, which then leave the bar.

Asked how Edit plan opens once Edit is a menu, he chose "Always a menu": Edit plan is its first
item, Done in Edit plan.

## 2. The picks

Mockup `261221-edit-menu` asked three things. John took the recommended option each time:

- the rule as far above the first box as box to box (C);
- two lines in the menu, under Edit plan and over Add tracker (A);
- the name centred on the page on the week, and in the gap in Edit plan (A).

John tried Edit as a menu in the local stack and asked for a sidebar instead: Menu at the band's
left, the sidebar sliding in, Work and Add in it, Profile at its foot, Print above Profile, and no
Full screen (the F key stays). Mockup `261221-sidebar` took three rounds:

- round 1 settled the + ("Move it") and the mode's name ("Keep a broader name": Edit plan also
  renames the tracker and sets the daily target);
- round 2: over the week behind the scrim on a laptop too (A); three groups by scope, this
  tracker, every tracker, and the person, with Work renamed History; the sidebar is a panel, not
  a mode; Done at the line's end, "a green tick, quite clear";
- round 3: Done as a filled pen-green button (A).

After trying it on 2026-12-22, John asked for six adjustments (K372): Close at the top left, more
room above the headings, no "You" heading, Work's item as "Progress" with Work's chart icon,
"Finish editing" for the item in Edit plan, and a key to toggle the sidebar. M (for Menu) was
free, so it opens the sidebar and, from inside, closes it.

## 3. What was built

- The rule's lift is half the gap between two boxes, worked out in CSS from the row's cap.
  A rest day's first cell draws the band through the new space, because `print.spec.ts` allows
  pseudo-elements on day cells only.
- The first build, `EditMenu.vue`, was one Menu per place. The sidebar replaced it: a new
  primitive in `src/components/ui/sidebar/` on Reka's modal Dialog, filled by `AppSidebar.vue`,
  opened by `SidebarToggle.vue` (Menu) from the band or Edit plan's line, with one open state
  shared between them (`src/composables/sidebar.ts`). Done is IconButton's new `done` variant.
- The band's end is empty, and `--band-side` falls back to Menu's width, so the name stays
  centred on the page.
- Under the switch the bar has no groups, so `--bar-groups-w` and its measuring are gone.
- The slide plays `translate` on the incoming name from the outgoing one's centre. With
  "Strength" Menu and Done are near the same width, so both places are near the page's centre. A
  long name moves further.

## 4. Traps

- **Fonts in a worktree.** `node_modules` was a symlink into the main checkout, and Vite refused
  to serve the fonts from outside the worktree. The preview and the e2e run drew fallback fonts.
  A real `npm ci` in the worktree fixed it.
- **Fitting to a float.** `fitBandName` first compared the words' width with the room exactly.
  A field that shrinks to its words has their width as its room, so rounding read as overflow and
  the name dropped 2px it didn't need to. One layout unit (1/64px) of slack fixed it, and still
  catches the phone case, where whole pixels let "Strength & Mobility" be cut.
- **Focus after Edit plan or Done.** Reka focuses menu items from script as the pointer moves,
  so `:focus-visible` can't tell a tap from a key. The item now notes its own pointerdown or
  keydown. Leaving Edit plan unmounts the bar's menu with its trigger, so Reka moves no focus
  then, and EditMenu moves it itself. Entering Edit plan, the band's menu closes afterwards, and
  the Menu's new `closeAutoFocus` event stops it pulling focus back to the hidden trigger.
- **Escape in the menu.** The app's single-key shortcuts didn't count an open menu as owning the
  keys, so Escape closed the menu and left Edit plan as well. `ownedElsewhere` now includes
  `role="menu"`.
- **One dev server per project.** With the preview running on 5173, the e2e server on 5179
  wouldn't start ("Found another Vite dev process for this project"). The preview has to stop
  while e2e runs.
- **Shared open state in unit tests.** The sidebar's open state is module-level, so an app left
  mounted by one test left it open for the next. AppSidebar resets it on unmount, and the spec
  unmounts its app after each test.
- **Attributes on the `<li>`.** SidebarItem's root is the list item, so a test id or label landed
  there and not on the button. It now takes `inheritAttrs: false` and binds them to the button.
- **A press before the sidebar settles.** A press on the scrim or a tap on an item while the
  sidebar slides in either misses or lands before Reka listens for a press outside. The e2e
  helper `sidebarSettled` waits for the slide to finish.
- **Label in name.** Add exercise's own label, "Add exercise to Strength", left the key it shows,
  "A", out of its name, which axe flags. Its group's heading already names the tracker, so the
  item has no label of its own.
- **A key inside a dialog.** The page's shortcuts stand down while any dialog is open (K91), so M
  pressed in the sidebar reached nothing. The Sidebar closes itself on its own `toggleKey`.
- **Close's line.** Close's X has to sit on the items' icons' line, but the week's IconButton grows
  with the screen. A fixed 11px matched at 1280 and missed by a pixel at 1440. The padding is now
  worked out from `--week-ib` and `--week-ib-icon`.
