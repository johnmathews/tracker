# Development

> Purpose
>
> The toolchain, the scripts, the code conventions, the style guide and the design gate, and how
> the tests are organised.

## 1. Toolchain

- Node `^22.18.0 || >=24.12.0` (from `engines` in `package.json`). CI runs Node 22.
- **npm 11.** npm 10.9, which ships with Node 22, crashes during install with
  `Cannot read properties of null (reading 'edgesOut')` while resolving this dependency tree's peer
  sets. Install npm 11 first (`npm install -g npm@11`) or run it ad hoc with
  `npx -y npm@11 install`. CI and the Dockerfile both do the former.
- Vue 3.5, Pinia 4, Vite 8, Tailwind CSS 4, TypeScript 6, Vitest 4 with jsdom, ESLint 10 + oxlint,
  Prettier with `prettier-plugin-tailwindcss`.
- The UI layer: shadcn-vue components on Reka UI 2 (owned source in `src/components/ui/`),
  Lucide icons (`@lucide/vue`), and the Source Serif 4 and Source Sans 3 Fontsource variable
  packages. The design system's scripts (`scripts/check_design_system.py`,
  `scripts/design_preview.py`) need only Python 3's standard library. So does
  `python3 scripts/app_icon.py --check`. Writing the icons' PNGs and `favicon.ico` also needs
  `rsvg-convert` and ImageMagick (`brew install librsvg imagemagick`).
- Running the app needs the API: the README's Getting started shows how. `npm run dev` forwards
  `/api` and the three OAuth discovery paths to `http://127.0.0.1:8000` (`API_URL` overrides it), so the browser sees one origin as it
  does behind nginx. `scripts/compose-smoke.sh` runs both images together and checks them through
  nginx.
- The API in `api/` uses Python 3.13 with uv, FastAPI, pytest with coverage, ruff and mypy
  (strict). [api.md](api.md) §10 has its commands. Its tests run the same `fixtures/transfer/` cases
  as Vitest, so a validation rule changed in `src/lib/storage.ts` must change in
  the API's twin too ([api.md](api.md) §9 names the files), and the reverse. The settings are the same way, in
  `src/lib/accountSettings.ts`, `api/src/tracker_api/settings.py` and `fixtures/settings.json`.

## 2. Scripts

| Script                            | Does                                                                        |
| --------------------------------- | --------------------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server with Vue devtools                                           |
| `npm run build`                   | `type-check` and `build-only` in parallel; either failing fails it          |
| `npm run build-only`              | `vite build` into `dist/` without type-checking                             |
| `npm run preview`                 | serve `dist/`                                                               |
| `npm test`                        | run the Vitest suite once, on five workers (CI: Vitest's default)           |
| `npm run test:watch`              | Vitest in watch mode                                                        |
| `npm run test:coverage`           | suite plus v8 coverage (per-file text table, HTML in `coverage/`)           |
| `npm run type-check`              | `vue-tsc --build` across the app, node and test configs                     |
| `npm run lint`                    | `lint:oxlint` then `lint:eslint`, read-only (CI runs this)                  |
| `npm run lint-fix`                | both linters with `--fix`                                                   |
| `npm run format` / `format:check` | Prettier over `src/`, `fixtures/`, `e2e/` and `playwright.config.ts`        |
| `npm run tokens`                  | regenerate `src/styles/tokens.css` from the design system's tokens          |
| `npm run test:e2e`                | the Playwright browser checks in `e2e/` against their own build (§3.3)      |

The linters ignore `design_handoff_exercise_planner/`, which holds vendored prototype code, and
build and coverage output. ESLint also ignores Playwright's `playwright-report/` and
`test-results/`.

## 3. Conventions

- Prettier (`.prettierrc.json`): no semicolons, single quotes, print width 100. The Tailwind plugin
  sorts class lists in templates. It reads the theme from `src/styles/main.css`. `.prettierignore`
  keeps it off the generated `src/styles/tokens.css`. `.editorconfig` sets indentation for
  editors, and `.vscode/extensions.json` recommends the Vue and lint extensions.
- `@/` resolves to `src/` in Vite (`vite.config.ts`) and TypeScript (`tsconfig.app.json`).
- Components use `<script setup lang="ts">` and Tailwind utility classes, with no `<style>` blocks.
  A class list used more than once in a component goes in a constant in its script.
- **Role utilities only.** Colours come from the roles (`bg-canvas`, `text-ink-secondary`,
  `border-control-border`, `text-pen`), never a palette class, a hex value or an arbitrary colour.
  The palette is switched off, so a class such as `bg-red-500` silently draws nothing.
  [brand.md](brand.md) §3 says what each role means. `pen` is for done, a met day and a met week's count, nothing else.
  `caution-ink` is kept for InlineMessage's caution tone; nothing on the planner uses it (K28).
  `paused-ink` is for a pause and nothing else: the programme grid's "Paused until …" line (K166),
  and the lead of the week view's paused row and of the item page's lede (K169).
- **Type-style classes for text.** Set text with `display`, `title-1`, `title-2`, `body-large`,
  `body`, `caption`, `label` or `note`, rather than font-size and line-height utilities. The type
  classes sit in Tailwind's `components` layer, so a utility beside one wins as it reads
  (`caption font-semibold` is semibold): add one only where a card asks for it. Numbers take
  `tabular-nums`.
- **Primitives before raw elements.** Use the components in `src/components/ui/` (Button,
  IconButton, TextField, Dialog, `useConfirm`) rather than a raw `<button>`, `<input>` or
  `window.confirm`. A component the system lacks starts as a card, then a primitive
  ([brand.md](brand.md) §10).
- **Icons** are Lucide (`@lucide/vue`) at `:stroke-width="1.5"`, 20px in buttons and 16px beside
  text, never a Unicode glyph or emoji. An icon-only button is an IconButton with a `label`.
- **Ids.** TextField and TextArea forward `id` (and `inputmode`, `autocomplete`, `data-*`) to the
  real control, and generate an id with Vue's `useId()` when none is given. Pass a fixed `id` only
  where a test or another element needs it (the sign-in, sign-up and link forms).
- Tests find elements by role, label, `data-testid`, `data-slot` or state attributes (`data-today`,
  `data-tone`, `data-met`, `data-shown`, `aria-pressed`, `aria-current`), never by styling classes.

### 3.1 The style guide

`npm run dev` serves the living style guide at <http://localhost:5173/styleguide>: every primitive
and planner component, in each state, rendered by its real source. Its Theme menu switches the
look, and the address keeps it (`/styleguide?theme=dark`), so a link or a browser test opens
either theme. It needs no API and no sign-in, and the production build leaves it out.
The browser suite's own build keeps it (§3.3).
Add a section for each new component in `src/styleguide/sections/` and one entry in
`src/styleguide/sections.ts`. A component that reads the stores, as ItemPage does, gets a Pinia of
its own in its section (`ItemPageSection.vue` sets one up with the card's items), so edits there
save nowhere. Show one example at a time if two would repeat the same landmarks: ItemPage's section
picks its state with a SegmentedControl, because two pages on one screen would repeat the same
named regions, which axe's `landmark-unique` rule fails.

A component that needs the server's data, as the programme primitives do, gets example data built
in the browser in the shapes the API sends (`sections/programmeExamples.ts`: a run, its grid, and a
fake server that answers the ChangeSheet's preview and confirm without a request). The web image
leaves the root `fixtures/` out and type-checks the style guide, so a section never imports it or
anything under `__tests__`. A test fails while a folder in `src/components/ui/` has no section
(`src/styleguide/__tests__/complete.spec.ts`).

### 3.2 The design gate and the tokens

The design system's source is `brand/design-system/` ([brand.md](brand.md)). After any change to
it, run the gate, which must exit 0:

```bash
python3 scripts/check_design_system.py brand/design-system --complete
```

It checks contrast in both themes for every role pair, the three pens included, the token shapes, the banned words,
and that every required component has a card. After a change to `tokens.json`, regenerate the app's
tokens with `npm run tokens` and commit `src/styles/tokens.css` with it. Never edit that file by
hand. After a change to the DayMark's box or tick paths, or to `pen` or `on-ink`, redraw the app
icon and favicon with `python3 scripts/app_icon.py` and commit what it writes in `public/` and
`brand/design-system/project/assets/AppIcon/` (K139).

### 3.3 Lint rules, e2e suite and CI checks

`npm run lint` enforces the conventions above, so a break fails CI rather than review:

- **Tailwind classes** (`eslint-plugin-better-tailwindcss`, read against `src/styles/main.css`): an
  unknown class fails, and with the default palette switched off `bg-red-500` is unknown. So do
  conflicting, duplicate and deprecated classes, an arbitrary colour (`bg-[#…]`, `text-[rgb(…)]`)
  and a colour utility on a raw variable (`bg-[var(--canvas)]`). The type styles (`caption`,
  `title-2`, …) are known because `tokens.css` is imported into the `components` layer, which also
  lets a utility beside them win (`caption font-semibold` is semibold).
- **Template accessibility** (`eslint-plugin-vuejs-accessibility`, recommended rules): a click
  handler on a non-interactive element, a control without a label, and so on. The explicit grid roles
  on `tr` and `th` are allowed, since `gridNav` and the specs find cells by role. A line that disables a
  rule gives its reason beside it, such as the hidden username field password managers use
  (`PasswordForm.vue`). `grep -rn "eslint-disable.*vuejs-accessibility" src` lists them.
- **`v-html`** (`vue/no-v-html`): each use is between a disable and an enable comment that says why its
  HTML is safe.
- **Single-word names** are kept where the design system or shadcn-vue gives them, such as Banner, Dialog and
  Tabs in `src/components/ui/`. Each opens with a comment that
  disables `vue/multi-word-component-names` and says whose name it is.
- **No `<style>` blocks** in components (`vue/no-restricted-block`): styling is utilities on roles.

`npm run test:e2e` builds the app into `node_modules/.e2e/` with Vite's `e2e` mode, which keeps the
style guide in, and runs the Playwright suite in `e2e/` against `vite preview` of that build. An
edit made during the run changes nothing under test. The port comes from the checkout's path
(`playwright.config.ts`), so suites in two worktrees run side by side, each on its own code. A run
never uses a server that is already up: a taken port stops it. A second run in the same checkout
needs its own `E2E_PORT=<port>`, `--output <dir>` and `--trace=off`, since runs delete each other's
trace files in `test-results/`.

Locally, run the specs for the screens a change touches: `npm run test:e2e -- e2e/notes.spec.ts`.
GitHub runs the whole suite on every push to `main`. Run it all locally only for a change that
reaches every screen, such as `e2e/support.ts`, `playwright.config.ts`, the tokens or a dependency
upgrade.

The app opens on its Today screen (K432). `openApp` goes on to the first tracker, which most specs are
about; `openApp(page, { today: true })` stays on Today. After a reload, `toTracker(page)` does the same.

`/api` is mocked with `page.route` and the clock
is fixed to Wednesday 21 October 2026, so every run sees the same week. The mock
(`e2e/support.ts`) answers `GET /api/state` with details by item and week (`detailsByWeek`, K194) and keeps the tracker, plan,
mark and details writes, so a later read returns what the app wrote. `labsOn(picks)` is a `seed`
for `openApp` that saves Today's highlight on the account (the `HeaderLabs` type: `todayBorder`,
and `todayFill` and `nameTitle` for an account from before K363 and K373, which the app ignores),
on top of any settings an earlier seed gave.

The fixed clock never ticks, and Vue skips a handler when an event carries a time no later than the
handler's own. Inside a dialog that stops focus handlers, so in the Settings dialog the arrow keys
move the focus and open no tab. The app itself is fine. Before testing focus in a dialog, move
the clock on: `page.clock.setFixedTime(TODAY.getTime() + 1000)`, as `connections.spec.ts` does.

The sidebar (K369) holds every page and action the bar's buttons once opened, so the helpers go
through it. `menuBox` gives the box of the Menu in sight: the week band's, Edit plan's, or on a
short screen the one on the line of the screen in the window (K374), never an inert copy beyond an
end (K100). `openSidebar` presses Menu there, as a pointer does, and waits with `sidebarSettled` until
the sidebar's 240ms slide has finished. `pickInSidebar(page, testid)` opens it, presses the item
(`sidebar-settings`, `sidebar-edit-plan`, `sidebar-delete-<id>`, …) and waits for the sidebar to
close. `callUpBar` brings the bar into view before a test presses its controls, since on the
planner's screens it is out of sight: it picks the sidebar's edit item and waits for Edit plan. On
a short screen the bar stays out of sight until a week brings it down.

A test that fails at random is removed, not skipped or retried until it passes. A flaky test costs
more than it catches (John, 2026-12-10). Never time the browser's scroll momentum frame by frame:
a busy runner drops frames, and the test reads a stop. On that ground three tests went on
2026-12-10: a fast swipe on a phone (K116, K118), one trackpad flick moving one screen (K45, K94)
and Add tracker's place on a phone's bar (K124). JOH-34 records what each one checked. On
2026-12-19 a trackpad's sideways swipe moving the week by one (K272) went too; JOH-50 records it.

- `a11y.spec.ts`: axe (WCAG 2.0–2.2 A and AA plus best practice) on the style guide in both themes,
  and on the app's (its mocked week holds every kind of mark) week view, the bar called up, Edit plan, another week with "View current week" in the bar and the band (K130), Settings on each of its tabs, Labs included (K119), an item's page (desktop with words selected in its notes and the FormatBar over them, folded at 390px, and while arranging at both sizes, with nothing scrolling sideways), a cardio item's page with its name field and Remove, and renaming one in Edit plan (K120, K257), the new item page (K104), the new tracker page with Mobility chosen and its name asked for (desktop and folded at 390px, K124), the Delete tracker dialog (K122), a tracker being renamed in Edit plan's line, Edit plan with Save's Tooltip open and then with Names under the icons on the band's Menu and on Edit plan's Menu and Save (K336, K371), the Ask page (an answer with the history beside it, its Remove all question open, and at 375px with the history drawer open), the folded week at 375px, the sidebar open at 1280px and 390px, Edit plan's green Save (K369, K371), and at 844×390 the sidebar open and then Edit plan's line (K374),
  sign-in, and create an account (empty and with errors showing), in light and dark. The style
  guide's run first finds its tracker sections on the page: SectionHeader in Edit plan, BarAction's
  Edit plan actions ("Delete tracker, Strength", K316, K318), and the new tracker page's four kinds; and the focus ring's shape, a solid 2px outline at 2px offset. Two
  "dark really is dark" tests guard the audit: on the style guide and on the app, the `.dark` class
  must be set and `--canvas` must differ from light, so a dark audit can never quietly re-run
  light.
- `phone.spec.ts`: no sideways scroll at 375px on the style guide, sign-in, create an account,
  the folded week and Edit plan, the Ask page (empty with no goals yet, and with an answer and its
  history drawer open) and the Settings page (its four tabs wrapped onto two lines, and each tab), and every cell of the folded week stays on screen as the keyboard
  walks it. `expectNoAxeViolations` runs axe from a custom `AXE_SOURCE` that leaves a tracker hidden on the
  week's screens (`[data-tracker-off]`, K356) out of the colour-contrast rule; every other rule still
  reads it. With Ask on, the sidebar's ten items sit one under another inside the screen, and
  Edit plan's line keeps Menu, the name and Save left to right on one line, none over another
  (K369, K371).
- `week-icons.spec.ts`: the week's icons since the sidebar (K368, K369, K373) in a real layout, at
  1280×800 and 390×844. The band holds Menu alone at its start, before the tracker's name and level
  with it, in ink-secondary: a 30px icon in a 48px target at 1280×800, 26px in 44px at 390px. Edit
  plan's bar puts its Menu where the band's stood, drawn as the band's, and ends with Save, its tick alone
  at the same size on a phone and its word beside it on a laptop (K377), as far in from the right as Menu is from the left, with no arrows and no actions.
  Menu, a phone's Save and, on the week, the bar's arrows each have a Tooltip with their name on keyboard
  focus, inside the window (K336); folded, the focus keeps the page still, since a scroll under a
  Tooltip closes it. With Names under the icons, Menu and Save show their names uncut (the band's in
  ink-secondary) with no Tooltip, Menu one width in both, the name clear of it, and the arrows
  bare with their Tooltips. The sidebar names and acts on Cardio after its arrow (Add cardio,
  Progress of Cardio), and Food's has Add and no Progress. At 1280×800 by keyboard, back from the
  Work page and from the new item page focus is on the band's Menu, the band naming that tracker
  (K373); a Tab into Menu leaves the page where it was; Edit plan's bar is the band's height, so
  the days' row stays put as Edit plan opens and closes by Save; and a click under the last row
  shows nothing. The A key (K346): at 1280×800 the sidebar's Add carries A and Ask C, and A
  opens the new item page for the tracker on show, "New food" on Food, focus back on Menu; at
  844×390 it adds to the screen showing most.
- `text-size.spec.ts`: the names' and the sidebar's text (K391, K392). At 1288 × 645 and 1850 × 1142
  the names shrink with their details at 90% and 70%, never under 16px, while every box keeps its
  size and its row. An account with no pick has 90% and 75%; Labs tunes each, and a reload keeps them. A
  phone, upright and on its side, and a tablet keep their sizes.
- `ui-size.spec.ts`: Interface size (K410) and Settings' sizes (K411). At 1850 × 1142 and
  2576 × 1281, 75% makes the names and the Settings dialog three quarters while every box keeps its
  size. At 1288 × 645 and 70% a name is never under 16px and no Settings tab scrolls sideways. Five
  presses on − without moving the pointer give 75%, the page resizes once they pause, and a reload
  keeps it. Settings' controls match the activity modal's. A phone and a tablet don't change.
- `labs.spec.ts`: Settings › Labs. The Activity sections look saves and is still picked after a
  reload (K325). Names under the icons (K336), turned on, saves with the account, and a second
  device on the same account shows the names after a reload: Menu on the week, the sidebar's
  Close, and Menu and Save in Edit plan, the week's arrows bare and no Tooltip on a named control.
  Today's highlight (K363) follows Names under the icons and saves on its own under `todayBorder`,
  with no `todayFill` or `nameTitle`, and a reload keeps it; Fill today's name, "Today's border"
  and Tracker name as the title (K373) are gone; Labs shows the account's pick and sends nothing
  for an old `todayFill` or `nameTitle`.
- `measures.spec.ts`: what a food or a habit records each day (K424 to K428). In both themes a yes or no
  steps tick, cross, empty, a traffic light green, yellow and red with no symbol, and a count of 5
  yellow to 4 and green at 5, the inks read as painted and each day's words in its name. At 1280px
  and 375px the item's page makes a food a count of 5 cups, Measure on one line, a unit of "3" refused, and New tracker
  offers Habits, with no sideways scroll and no axe violation. The week's chip says "5 cups a day". At six
  widths from 320px to 2240px the goal's sentence sits under Measure, each half on one line inside
  the tile (K428).
- `today.spec.ts`: the Today screen (K432, K517). At 1280 × 800 the app opens on it, today's plan
  over what was missed, with a tile for each tracker, each as wide as its longest row, in a centred block (K439).
  At 2000, 1280 and 1024px wide the block keeps within 50%, 75% or 100% of the page and cuts nothing
  off. Labs › Width of Today changes it, and a reload keeps the pick (K440). Planned for today, each plan is beside its
  name, and six planned over three missed fit a 2576 × 1303 window at 90% (K508). Labs › Columns of Today gives
  the six two columns, read down and then across, one in a window too narrow for two, and a reload keeps it (K509). A tile that no longer fits
  beside another in a narrower window goes under it. At 2304 × 1145 a tile stands under a shorter one, 20u
  from the others, in the trackers' order for Tab, and closing Edit plan on a tracker goes there at once, with
  the tiles in place (K501). A mark made here shows in the tracker and one made
  there shows here, under the same name. It says when nothing is planned. Another week and Edit plan
  leave it out, H brings it back, from Edit plan by way of another page too, and a tracker on show stays put as it
  comes and goes. A push moves
  on from it and wraps round over it, and its arrow and a tracker's name go to the tracker. By
  keyboard, Skip to today, then each row's mark and name; closing an activity goes back to the row.
  Tab goes down every row to the first tracker and back up, each stop in sight.
  The sidebar has no tracker's group on it, A and D do nothing and E opens the first tracker. On a
  phone it is one column with marks of 44px and no sideways scroll at 375px, and it goes as the strip
  scrolls today away. At 800 × 380 its own line has Menu and its title. All three sizes pass axe,
  the laptop and the phone in both themes.
- `plan-press.spec.ts`: a press straight after typing in a plan's box (K430). On an exercise, a food and
  a cardio item a day and Save don't move under the button held down, and both the press and the new
  goal are kept. The same for Change day after the reps or the sets. A goal over its limit still says
  so, and a press on the scrim still saves a good one.
- `today-order.spec.ts`: Today with an order of programmes (K517). The lists are the session, every
  day's foods and what was missed, or tomorrow's session, and marking a row moves none. On Monday it
  still has what was missed on Saturday, and offline it has Monday's session. Planned borders are 3:1
  on the page and on a tile, and axe passes in both themes.
- `programme-order.spec.ts`: the Order tab (K520). A drag, the keys and a pick each save once, and
  Escape puts a place back. It shows an order changed on another device, and goes back to the saved one
  when a move can't be saved. Use this order starts the offer from Monday, and so does a first move of it, before the move is saved.
  A finger drags by the grip while the page stays put, a press held on a row selects no words, each grip and name has 44px, and the five tabs fit one line on a phone. axe passes in both themes.
- `recommended-days.spec.ts`: recommended days (K415 to K417, K518). In both themes each of the seven
  colours draws the border of every planned day's box, past days too, at the plain box's weight and at
  3:1 or more on the page, computed in the test since axe doesn't measure an SVG's stroke; paper keeps
  the plain box. A marked day keeps the colour, and so does a week whose goal is met; None has none. On a
  phone the border is 3.25 units, marked or not. Labs saves a colour and a reload keeps it. On the activity's page at 1280px and 375px the
  seven days sit in one row, save as pressed and colour the week; on the phone each has a touch area
  of 44px or more. A line under the days says what they and the goal mean together while the two
  differ, on an exercise and on a food, starting level with the first day (K429).
- `group-layout.spec.ts`: Settings › Labs › Activity group (K407, K408). Name line is every
  account's until it picks; Section saves and is still picked after a reload, and each draws the
  group where it says. Name line: no Group label, a press on "Add to a group" puts the activity in a
  group, shown in brackets in the name's serif at its size; a new group, Escape and an emptied field
  each do what they say. Section: the Group section first in the right column, headed like Notes;
  the line under it names the group's others, "Remove from group" on the heading line clears it, and
  a new group with no others shows no line. In both a new activity's group waits for its name. On a
  phone a long group wraps under the name. The frozen clock moves on before each press in the
  modal, as the field and the menu's options are made after the last move (§3.3).
- `labs-header.spec.ts`: the tracker's name as the title (K350, mockup `261219-name-title`),
  everyone's header since K373, with the sidebar (K366 to K372, mockups `261221-edit-menu` and
  `261221-sidebar`). At 1288×645 and 1440×900 the band's title is the tracker on show's name,
  centred, the h1 still the week for a screen reader and no title line over the grid; Menu alone
  at the start and nothing at the end. Menu opens the sidebar from the left edge, the window's
  height and max(320px, 340u) wide, with its three groups and ten items in order, the person's group at its
  foot with no heading on screen, Close at the top left with its X on the items' icons' line, and
  40px and 56px over the headings (K375); Close, Escape, the scrim and an item each close it. Edit tracker from
  it moves neither the bar nor the page, keeps Menu in place, ends the line with the green Save,
  and centres the name in the gap between them, with no groups; Save goes back to the week as it
  was. A long name slides from its place on the week to the gap's middle, by that distance in
  240ms, and not under reduced motion. By the keyboard, Menu opens the sidebar with focus on
  the panel and no ring, Close the first Tab stop, and Escape gives it back; M and Q open and close
  it with focus back where it was, no ring on the page, and A closes it and opens the new item page
  (K376); focus goes back where it was when a key acts while the sidebar slides out (K389); the name's tails are inside its box in both modes; Edit plan puts focus on the line's Menu,
  where the item reads Finish editing, the tab order is Menu, the name, Save, and Save puts focus
  on the band's Menu. With Names under the icons, "Strength & Mobility" is centred on the week and
  in the gap (K365, K370); a long name on another week overlaps nothing in either mode, with or
  without Names under the icons; a name drops a size at a time to the section title's, then is
  cut; Edit plan's daily target sits in the grid's empty corner. E keeps the tracker on show both
  ways, resting where it was, on every tracker at 1288×645, 1440×900 and 390×844, and on a laptop
  on a tall tracker scrolled partway (K115); scrolled down in Edit plan, it is back at its top. At 390×844 the band is one line (Menu and the name),
  Edit plan's is Menu, the name whole and centred in the gap, and Save, the daily target on a short
  line under it, and the sidebar is the window's height; on another week the link follows the
  name, cut, and fills the room between the ends (K358), and the band keeps its height. From 320 to
  430 wide a long name leaves Menu and Save whole and pressable, and the sidebar's Add exercise
  opens the new item page. At 844×390 (K374, mockup `261222-landscape-sidebar`) each title line
  keeps Menu alone, the name and the week, with no gear, + or Work; in Edit plan the green Save
  follows the week at the line's end and leaves Edit plan; a line's Menu opens a sidebar 700px
  wide, its three groups side by side, each of its ten items 44px tall and whole in the window,
  Close on the title line's height; and with a long name, Menu, and in Edit plan the week and Save, stay whole
  and pressable. Manage trackers' heading is in one place on Today, Strength, Food and Programmes (K441), at six
  screen sizes from a phone on its side to 1920×1080, with Ask on and off.
- `phone-header.spec.ts`: the phone's band and bar at 390×844 with touch (K358 to K361, as K369
  and K373 have them). "Strength & Mobility" shows whole between Menu and the empty end, as wide as
  Menu (K368), icons only, and with Names under the icons the name has the room between them; Edit
  plan, Settings from the sidebar, back and Save leave the bar out of sight and the band pressable,
  while keyboard focus still brings it down; with names, with Ask or without, the bar holds no
  groups on the week or in Edit plan, and every sidebar item is inside the window, the sidebar
  ending 56px or more from the far edge; in Edit plan a row's grip is level with its name, with a
  note or without.
- `today-border.spec.ts`: Today's highlight (K363, mockup `261221-today-loop-and-add-tracker`),
  and its fill even round the name and rounded at every corner, plain and resting (K364, mockup
  `261221-today-fill-round`).
  On a laptop at 1280×900, in both themes, each colour fills today's heading down to the day names'
  rule, 6px in from the column's edges and rounded at the top, over a rest band, its words in the
  colour's `-on` at 4.5:1 or more on the fill, computed in the test since axe can't see it; an
  account's stored `todayFill` off doesn't stop the fill; None marks nothing (K36). Folded at
  375×800 and on a phone's strip at 390×844, the name's button (and the names' copy) is filled with
  no ring. "No line anywhere" is measured as every border, outline and box-shadow in the grid and
  the names' copy being the same as with None, in every colour.
- `row-lines.spec.ts`: a two-line row's name line (K354): a row without a note centres its name
  line in the row, level with its grip; a row with a note keeps its name on the first line and its
  note on the second.
- `edit-plan-line.spec.ts`: Edit plan's line (K369 to K373) at 1280×800 and 390×844: for each
  tracker on show the sidebar's first group, headed by its name, holds Add ("Add exercise", "Add
  cardio", "Add food"), Finish editing and Progress, and Manage trackers holds Delete tracker ("Delete tracker, Strength"), and the
  screen has no +, bin or pen; the sidebar's Delete tracker asks first and Cancel keeps the tracker
  with focus on Edit plan's Menu; by the keyboard (M, then the item), Escape in the question closes
  only the question, Edit plan and the tracker staying (K336); Delete ends Cardio, the page rests
  on Food under the bar, focus is on Menu and the line names Food; the A key opens Cardio's new
  item page and closing it puts focus on Edit plan's Menu (K318). At 1280×800 the name renames the
  tracker: plain text outside Edit plan; a press puts the cursor in it with no ring and no fill,
  and Enter saves, Edit plan staying on; Escape puts the old name back; Tab from Menu reaches it
  with the focus ring; an empty name waits with "Enter a name." on Enter, and a press away puts
  the old name back. With Ask on, at 1280×800 and 1024×768 on this week and at 1280×800 and
  1440×900 on another, icons only and with Names under the icons, Menu, the name, "View current
  week" on another week, and Save stay whole in the window on one line with no sideways scroll,
  every shown name uncut (K370, K371).
- `tight-list.spec.ts`: a list taller than the window (K303). At 390×844 nine rows tighten (4px
  above each name, 52px lines of boxes, the boxes as before), five fit with today's sizes and no
  mark, Edit plan keeps the tight rows, and the mark never flips across resizes; with the browser
  snapping, a tight screen's stops follow its tightened height (K101). At 844×390 and 800×380
  nine rows are 46px, five fit at 52px with no mark, and Edit plan keeps them. At 1280×800 nine
  rows, two with notes, each take their own height with 2px round each name and all nine show
  whole; six rows that fit keep today's sizes; Edit plan opened from a tight list moves no row; the
  mark holds through 800, 1000 and 800 tall again; and a folded group keeps its names' line.
- `item-panel.spec.ts`: Add and an activity's page in the PageDialog (K313, K319) at 1280×800 and
  390×844: the sidebar's Add opens `#/new/exercise` in a modal at x 160, y 48, 960 × 704, over the
  scrim at 0.4; the new row shows in the week behind as the name is entered;
  Escape, × and a press on the scrim close it (the press marking nothing under it) with focus back on the
  band's Menu, Edit plan's Menu after the A key (K318, K373) or the activity's name; focus stays inside while it is open; a
  reload on the new item's address opens the week with the modal over it, and the browser's Back
  closes it; on a phone it covers the screen, × at its top; and the screens' snap doesn't move
  as it opens and closes.
- `modals.spec.ts`: the modals and fields (K319–K322, mockup `261217-modals-and-fields`) at
  1280×800 and 1440×900: an activity's page 960u wide, centred, as tall as its content up to
  48u from the top and the bottom (K330), over the scrim, its kind in the head with the name under
  it and a line under the head, Options in the foot level with Save (K385), focus on the name; the plan's
  numbers a box each, its label over it (K406); Measure, Sides and Weight beside their
  labels (label x aligned, value x 124u on), the group right after the name with no label (K407), and
  the details beside their labels; two columns (K327: the plan with Work under its boxes at
  the left, Notes, Details and Recent weeks at the right) and Remove and Save in the foot (K332, K377); the head staying
  put as the body scrolls; no × (K404), Escape, Save and Back closing it with focus on the name,
  a press on the scrim marking nothing. The new activity modal, from the sidebar's Add: the plan
  beside Notes, Measure beside its label, Escape back to the band's Menu. New tracker, from the
  sidebar, over Edit plan: the list 264px at the left, the new tile reading "Climbing", "Mobility ·
  new", Cancel and Add tracker in the foot, Escape back to Edit plan's Menu (K373), Add tracker
  adding it, the band then naming it. At 390×844 the activity page
  covering the screen, the plan's numbers as rows within the screen (K348), Measure, Sides and Weight under their
  labels, one column, nothing sideways; New tracker a page with the list under the form,
  Escape going back. axe, light and dark, on the three modals.
- `activity-modal.spec.ts`: the compact activity modal (K326 to K331, mockup
  `261217-compact-activity-modal`). At 1280×800 a new exercise and Squats with its Work and eight
  recent weeks fit with no scrolling, measured as the mockup does (the panel with its body whole
  against 704px), in tiles, and the numbers for dividers and bands are logged; the head holds the
  kind, the name and the group in brackets after it (K407); the plan's boxes (K406), the kg box right after In kg at 36px,
  Options at the foot's left end, Remove and Save at its right end, one 16px body size, Details' words never cut, and axe. The three looks
  drawn (a tile's fill and edge, a divider's line after each heading and between the columns, a
  heading's band). Contrast computed in light and dark on tiles (headings and hints on a tile, a
  box's edge, numbers and "kg" in their boxes, a chosen segment, a met count in `ink` with its
  `pen` underline) and on dark dividers and bands. Options' tiles by keyboard (K334): a
  move across with focus kept on the grip, down and up, an end that says the place and moves
  nothing, and the page laid out as arranged after Escape. At 390×844 the sheet covers the
  screen, the name in the body, one column with Remove in the foot, the plan's numbers as rows
  (K348), Measure over its segments, the kg box on In kg's line, every control (the boxes, the
  choices, the kg box, Options and Remove) drawn 36px with a 44px touch area (K349), one column of tiles when arranging, nothing sideways and axe. On a phone, for each kind, open and
  new, each number is a label tied to its box and nothing runs past the tile, and In kg's box keeps
  its line beside the switch (K329). `SHOTS=<folder>` saves
  screenshots.
- `back-arrow.spec.ts`: the way back (K311, K397) at 1280×800 and 390×844: on Work, opened by the
  sidebar's Progress, a link named by its tracker beside Menu, the title centred, returning to the
  week with focus on Menu (K373); on a laptop Settings is a dialog with × at its top right and no
  way back (K339), and on a phone a page with the title under the line; and axe on Work and
  Settings with the link in focus, in both themes.
- `page-head.spec.ts`: every other page's top line, sidebar and keys (K397 to K402). At 1288×645,
  1440×900 and 2576×1281: Menu and the title where the week has them, at its size, and Ask's centred
  column, 95-character lines and question box. On a laptop: the way back names the tracker the page
  was opened from and the week rests on it, with no extra history entry; H from another tracker and
  another page, and Home in the sidebar; M, Q and the sidebar's items on a page; a tracker added over
  Programmes; the way back after H and B, in the app and on the week it names; focus on Menu after
  picking the page on screen in the sidebar; the browser's Back closing the sidebar; Work printed at
  the paper's width; a long name cut before the title; the greyed ? list; and axe in both themes. On
  a phone: Ask's line, the title under it, nothing sideways; Programmes' control sizes left as they
  were; and Esc with the sidebar open on New tracker closing the sidebar only.
- `escape-back.spec.ts`: Esc as Back (K323) at 1280×800: from the Settings and Profile dialogs
  (K339), Ask and a Work page back to the week, focus on Menu, whose sidebar opened the page (K373); Esc in
  Ask's question box going back, with the draft still there on return; a confirm (Remove all
  conversations) taking the first Esc, the page staying, and the next Esc going back; and Esc on
  the week changing nothing.
- `plan-changes.spec.ts`: at 390px, Push Ups raised to 15 on a Wednesday: the from-day line and
  sentence, the chip "2 × 12 → 15 from Wed", each day's boxes counted against its own reps, the
  next week plain again; Change day picking an earlier day, and another week's seven days with
  Monday first (K286–K288).
- `plain-work.spec.ts`: a plain activity's Work chart labelled by date, and the tracker's Work page,
  opened by a tap on the sidebar's Progress (K372), with its total and what it leaves out (K289),
  back to the week with focus on Menu (K373); Food's sidebar has no Progress.
- `programmes.spec.ts`: Add activity from the sidebar and by A, on a phone and a laptop (K511); the Programmes page and a run's overview against a mocked API
  (`e2e/fixtures/programmes/`): starting a programme from the Library and the overview opening;
  pausing an activity from its page, then the overview and the week showing the pause; focus
  staying on the preview bar after Show it in the plan; at phone width, a locked day not pressing
  and the overview's table scrolling inside itself, not the page; a second, non-admin account
  copying from the shared library, the copy landing in view with focus on its name (K174), and seeing no publishing;
  the page's sizes on a laptop (K402): a name as big as the week's, and every button on a line the same
  height; the sidebar's Programme on a programme tracker, named "Week 1 of 8. Open the programme", with
  Add activity (K511) and Edit programme (K519) before it (K372); back from an overview it opened, the week on that tracker, or from one opened by its
  address, focus on Menu (K302, K373); Esc (K323) from an overview the sidebar's Programme opened
  back to the week, from an overview opened on the Programmes page back there and then on to the
  week, focus on Menu, and an open More menu taking the first Esc; Preview on
  a shared row opening its
  Dialog, by week number, and copying from it (K173); the admin publishing from a row's More
  menu, its preview, then the Shared chip; an ended-early run's overview offering Re-open and
  Restart, each through its sheet; the overview's Work tab (the whole programme, then a chart per
  activity, two to a row, one at phone width with nothing scrolling sideways) and an activity's
  work under its step chart (K180); and axe on the Programmes page (opened to start), the overview
  (with a paused activity), its Work tab, the Library tab with the shared section, a shared programme's Preview, the Publish dialog and the
  Re-open sheet, in both themes. The mock answers 415 to a write with no JSON content type, as the
  server does. `generate.py` writes the replies from the real API, with fixed ids.
- `builder.spec.ts`: the programme builder against the same saved replies (`e2e/builder-support.ts`):
  a programme built from empty, its weeks shown and saved to the Library; a problem beside its
  field and on its closed card, with Save waiting for the fix; Save changes sending the loaded
  rev, and on a 409 Escape keeping the edits and Save mine saving at the server's rev; an
  exception week resting two activities (K191); and Esc as its Back (K323): with changes it asks
  "Leave without saving?", Esc closes the question and keeps the draft, and Leave goes to
  Programmes; Settings, Profile and New tracker each opened over the builder without a question, the
  draft still there as it closes and the next way out asking; a tracker added there asking before
  the week opens, Cancel keeping the builder with no dialog over it and Leave opening the week on the
  tracker; closing the tab warning with Settings open; and the addresses that do leave asking:
  another page's while a dialog is open, a dialog's over another page, and an item's naming no item
  (JOH-63).
- `connections.spec.ts`: Settings › Connections (its tab pressed, at `#/settings/connections`;
  creating a token, shown once with Copy, then removed; axe with the banner in both themes; no
  sideways scroll at 375px; the address opening the tab, the arrow keys moving to Your data and
  writing its address, and a reload keeping it, K119) and the consent
  screen (a wrong password shown on both fields, then Connect returning to the app; axe signed out
  and with a refusal in both themes; a phone).
- `notes.spec.ts`: an item's note on one line under the name and chips, and a press opening it
  whole in a popover whose link opens a new tab, focus moving to the link and back to the cell on
  Escape (K43), and a long note opening in a panel that fits the window and scrolls. The mocked
  state (`e2e/support.ts`) has details with notes for Push-ups and Kettlebell halos, so the axe
  checks cover the note line too.
- `arrange.spec.ts`: moving rows in Edit plan by a grip (K276): Tab to a row's grip, then Space, ↑
  or ↓, then Space moves it; a drag by the grip moves it and, straight up over another row, never
  groups it (K378); the week outside Edit plan has no grips;
  and on a phone the grip is in front of the name, 44px, its dots on the page's edge line (K379).
- `focus-ring.spec.ts`: no control has a ring or a Tooltip after a run of shortcuts (K409), such as
  S, Escape, Q, Q; focus is still on Menu, and Tab brings the ring back. Tab, Enter and Escape alone
  keep it.
- `sidebar-keys.spec.ts`: at 1280×800, 1440×900 and 2576×1281 the sidebar's Close is where Menu
  is, to the pixel, on the names' line, its items are 75% of the pages' labels (K391), its width is a
  laptop's (K394), its email's line is as tall as its letters (K393), and Edit plan
  moves the names and no day (K381, K382); the same place on a phone. C opens Ask, T New tracker, D
  the question that removes the tracker on show, and ? the list of shortcuts, over the sidebar too,
  in two columns, with axe in light and dark (K383, K384). L opens Settings on Labs and goes to it
  from another tab (K396). Q and X each close Settings, a question over an activity, the activity and
  the list, one a press, and are letters in New tracker's name (K395).
- `arrange-sections.spec.ts`: arranging an activity's page by its tiles (K334) at 1280×800: the
  tiles at full size with a grip and Show on each heading line, the content out of the Tab order,
  a hidden tile dashed; a mouse drag of Notes to the left column (the tile following the pointer,
  the slot under the plan) and the keyboard's Space, arrows and Space, each step's words in the
  live region, both holding through a reload; no transition and no animation under reduced
  motion, a 160ms transition and slides without it. At 390×844 by touch: a finger on a grip drags
  a tile in the one column with the body still, and a finger on a tile's content scrolls the body.
- `groups.spec.ts`: groups of activities (K277 to K283): two activities grouped in Edit plan
  by sliding one right, folding under one row that a press opens; axe on a folded group, with its numbers at 4.5:1 on
  each pen, in both themes; renaming a group by a click on its name and by the keys, Escape
  putting the name back; Tab out of a new name renaming the group with focus kept on the new
  row's grip; a drop that makes a group opening its name, selected; axe with the name
  open; no focus ring from a shortcut after a click on a heading or a box (K283); and on a phone,
  an open group's activities in by 16px with the rule on the name's line, and a row dragged beside
  an open group leaving the others in place, then joining it when slid right (K378).
- `group-stops.spec.ts`: an open group shows whole at a touch stop (K403). At 390×844 by touch,
  fifteen exercises with four in Core: K101's plain stops would cut the open group, one of the
  laid stops shows it, and at rest there the heading and all four members are in the window
  under the band and the day names; folded, the stops are K101's again. At 1280×800 no stops.
- `edit-size.spec.ts`: Edit plan's rows (and boxes, where they are checked) the same size as the
  view's (K281): Last 14 days and Mon–Sun with more rows than fit at 1280×800, a few rows sharing
  the screen at 1512×860, Last 7 days at 900×700, and Last 14 days on an upright iPad (820×1180)
  and phone (390×844).
- `short-screen.spec.ts`: a phone on its side (K284, K285, K295, K298, K374) at 844×390, 750×340
  and 667×375 by touch: the first row's top, the whole rows on show and each row's height the same
  in Edit plan as in the view, with Strength first and with a programme tracker first; each line
  starting with Menu, a 44px target level with the title, which stays put in Edit plan; Edit plan's
  title line Menu, the name as its field, the daily target, which steps there, the week and the
  green Save, left to right inside the window, with no +, More or pen (K308); the line's Menu
  opening the sidebar for its tracker, whose Delete tracker asks first (Cancel puts focus back on
  Menu) and whose Add opens the new item page; the bar kept out of sight in Edit plan, every
  tracker's "Week N ⌄" bringing it down with only the week's arrows, both in the window, a press
  outside putting it back with Edit plan staying on, and a line's Save leaving Edit plan; the bar
  brought down fitting the window's width (K299, K373); the first tracker's line Menu, the title
  and the page's title, the others Menu with no + or Work, nothing in the grid's corner; at
  844×390 the title line (Menu, the title, the week) above the grid with five 52px rows under it;
  Edit plan from the strip's end on a Monday editing today's week, also after turning from
  upright; a tap into Edit plan making the copies beyond each end afresh, each inert and holding
  its screen's week (K100); and on a laptop the page's title kept to the bar.
- `item-page.spec.ts`: a press on a name opens its page in the modal (K319), named "Exercise", the
  name and Group in its head (K330), its sections in order (This week's plan, Notes, Details,
  Recent weeks, K65, K104) in two columns (the plan at the left, the rest at the
  right, K327, K331) and Delete in the foot (K332), the plan's boxes under its heading (K406), and Save or the browser's Back returns with focus on the name (no ×, K404). Enter on a name's cell opens it in one press. A note typed on the page shows
  in the row on every week (markdown typed turning into its format), words selected get the
  FormatBar and Bold reaches the row (K255), the name renames with a click, Enter and Escape
  (K257), and on a touch phone the FormatBar sits full width along the bottom while the notes are
  edited (K256). An address that can't be a link gets its message, the bar clear of the words (K480). A plan change shows in this week's row. Recent weeks match the log, print
  keeps the head, the notes and the details only, and at 390px the page folds to one column in the
  same order with Delete in the foot, each heading over its content, with nothing scrolling sideways, and on paper the
  modal prints alone (no ×, the week left out). Arranging (K66),
  by keyboard: Space on Show Details hides it, Space on Move Recent weeks then ArrowUp twice takes it
  to the top of the right column with focus kept, ArrowLeft carries it across to the left column
  at the same place, and Space puts it down (K327, K334); Escape leaves with focus on Options;
  the arrangement, its `left` with it, reaches the mocked server's settings, every exercise's page follows, a food's
  page doesn't, and a reload reads it back. Folded, each section's controls sit on its heading's
  line. The mock keeps `PUT /api/settings` and returns it from `GET /api/state`, as the API does.
- `week-sizing.spec.ts`: every row one height (K340, K341), with ten made-up Strength & Mobility
  rows from `e2e/tenRows.ts`, three of them with notes. At each screen
  size every row is two lines tall, the note's line blank in a row without one, and a day's box is
  the row less 8px, from 44px to 86% of the day's width or 144px, its square the box less 12px. At
  3840×2160 the rows grow past the type's cap and leave at most a row under the grid.
- `name-line.spec.ts`: a row's name line (K342, K343), with the same ten rows: the chips sit on
  the name's baseline with no fill and the count is their size; the name column fits "Rope swings
  3 × 15 each side 6 kg" whole, and a tracker of short names keeps the 344u floor; the count's
  contrast on green and yellow paper is measured in both themes, since axe skips the boxes.
- `sticky-days.spec.ts`: the day names stay (K344). After a long list scrolls, they stand at the
  band's foot, and in Edit plan at the bar's foot; a box reached by the keyboard never rests under
  them; a row carried up to them scrolls the page (K276); a second tracker's names take over from
  the first's, never stacked. On a phone's strip and the 14-day window, an aria-hidden copy sticks
  in their place and lies over the grid's own names, lines up after a sideways scroll, marks a rest day when pressed, keeps the
  rest-day buttons in the tree once with axe passing, and moves nothing new under reduced motion;
  print shows the names once, at the table's top.
- `empty-tracker.spec.ts`: an empty tracker's Add (K338, mockup `261218-bar-and-empty-tracker`):
  one quiet row under the day names, "+ Add exercise" (or "Add food"), on the week and in Edit
  plan; a press opens the new item page and cancelling puts focus back on the row's button; a
  programme tracker shows no row; the row sits in the grid and leaves the name column as it was.
- `settings-dialog.spec.ts`: Settings and Profile as dialogs on a laptop (K339). S opens Settings
  over the week with focus on its open upright tab; Esc, ×, and the browser's Back close it, focus
  back where it was or on Menu (Edit plan's over Edit plan, K373), and a Tooltip on Menu leaves
  Escape to the dialog; a reload of `#/settings/labs` shows the week under
  it, on Labs; its edges stay put on every tab; Profile is a narrow dialog with focus in Your goals,
  Sign out's question opens over it, and Ask's "Add your goals" opens it over Ask; Settings opens
  offline before the account has loaded (F17); on a phone both stay pages with the way back by the tracker's name.
- `position-dots.spec.ts`: the dots that show where you are (K443, K444). At six window sizes the row
  has 24px targets clear of the name and the day names, with 24u of its own from 900px tall and 36u from 1100px, midway between the colour line and the hairline (K499), and no
  day or row moves as Edit plan opens and closes; scrolled inside a tall tracker the dots stay clear
  of the stuck day names; the filled dot and the band's name change in the same frame, by a dot, the
  wheel and an arrow; the keyboard; a column that takes no press on a phone and an iPad held
  upright, and a row that takes none on a wide touch screen; none with one screen, on paper or on a
  phone on its side; and with forced colours the line fills the dot on show.
- `current-tracker.spec.ts`: only the current tracker shows (K356, K357), every frame sampled in
  Chromium and WebKit. At rest only the tracker the band names shows, its copies too, and the
  others take no taps; through a pull, the wheel's second click, an arrow and a wrap at no frame are
  two trackers above opacity 0.5 or two rows of day names showing under the band; a pull swaps at
  the threshold with the finger down, back under it and again, a flick from its shorter distance,
  and never for a short pull; a pull's move on and an arrow's slide are eased in and out over half
  a second, each frame against `slideEase` (the 0.4s spring back is checked in jsdom only: its
  frame-sampled e2e flaked in WebKit and was removed, JOH-56); round the wrap
  the copy is current through the lift; reduced motion swaps at once; Tab into the next tracker
  shows it at once; a scrollbar drag switches where the tracker showing most does; a tap during a
  move on marks nothing; four wheel clicks with Delete tracker's question open move nothing, and
  Escape then closes only the question, focus on Edit plan's Menu;
  a push takes keyboard focus from the hidden tracker to the new one's heading, and Space then
  changes no mark.
- `screens.spec.ts`: a tall Strength screen, a tall Cardio screen and a tall Food screen
  (`openApp`'s `moreExercises`, `moreCardio` and `moreFoods`), wheel-scrolled down and back up a notch at a time at 1280×800: each scrolls as usual, stops at its
  foot and its top, never rests showing part of both, and reaches Food (K38, K345); a rotation (and back, and a phone on
  its side) never leaves it resting across two screens (K40); a short trackpad fling reaches
  Cardio before the fling has ended (K45); each resting place is measured from the fixed week's foot
  (K88). Edge push (K345, K420): a click past a tall tracker's foot rests at the foot; from there one
  click holds and the second moves on, and a short tracker needs two too (K436); Labs' Scrolling at
  Normal takes three, kept over a reload (K500), and two small trackpad scrolls move on at Sensitive (K498); clicks of 13px count too (K421); a pause of more than
  650ms between clicks, or a wheel turned back, starts the count again; two clicks move once and
  four twice, a click made mid-sprint let go (K96); each push the same way moves one screen and
  keeps going round (K94); a push the other way at an end wraps back, never swallowed (K89, K92);
  and two swipes move twice, the second made while the first still coasts.
  In Edit plan each screen is at least the window less the bar, a mouse wheel's notches never rest
  across two, and Cardio and then Food (by the arrow) rest just under the sticky bar (K99).
  Cardio's two rows stop at 74g with a mouse, from the top of their screen, the arrow at its foot
  (K110, K114, K347); with a mouse a three-row tracker's box is 75px at 1440×900 and an eight-row
  one with notes 69px, and 54.4px at 1288×645, as Strength with notes is, while an iPad held
  sideways keeps 82g, a three-row box 67.6px;
  Edit plan's screens and bar hold no + or bin, the sidebar holding Add and Delete tracker for the
  tracker on show (K369, K373); print
  gives each tracker the week shows a page of its own (K97); Edit plan draws no line along the
  window's top, the bar's canvas there (K314); after the A key's add page the page rests on Strength, not
  Cardio, focus back on Edit plan's Menu (K111, K318, K373); and Edit plan on and off keeps Cardio, then Food, just under
  the band (K115). Menu at the band's left end, level with the name and the band keeping its
  height, opens the sidebar, whose Edit tracker opens Edit plan with the bar's Menu where the band's
  stood, drawn as the band's in ink-secondary, ink with the tile under the pointer (K315), and Save
  at the bar's end closes it; by the keyboard focus goes from Menu to Menu and back (K369, K371); a
  mouse held a second, or a double-click, in the margin opens nothing and leaves Edit plan on
  (K292–K294); and the bar takes the band's place in a frame, in and out, nothing sliding or
  fading, under reduced motion too, while the page stays put (K210 as K350 amends it).
- `touch.spec.ts`: a phone held upright (390×844, `isMobile`, `hasTouch`), the browser snapping.
  Edge push (K345): touches from John's iPhone (`phone-touches.json`) replayed at their own pace as
  touch events: a pull past an edge moves on smoothly, a quick pull moves on short of 0.32 of the
  window, a tap's finger shifting a few pixels is no pull, and a move on carries on from where it
  was when the phone draws a frame late; a row the browser takes back mid-carry rests
  the page where the row stands again (K389). The day names (K344): no row shows between the band and
  the names while a pull moves the screens, springs back or moves on; the names stand at the
  band's foot in the frame a scroll lands; the grid's own names lie over their copy while the days
  move sideways, and the copy over them once they rest. Only the tracker the band names shows in
  full, round the wrap too (K356). Also:
  Edit plan draws no line along the top there either (K314);
  on an iPad held upright (820×1180), since a phone has the strip of days instead (K252),
  a sideways swipe goes to the next or the previous week, one starting on a day box marking
  nothing, the tracker on show resting just under the band each time (K234), while a scroll up or
  down and a short sideways movement leave the week alone (K231); and, on the phone again, along the top edge only the
  week band is pinned, Menu inside it (K233, K369); a tap on the band's Menu opens the sidebar and
  a tap on its Edit tracker opens Edit plan, the folded bar's line Menu at its left, Save at its right
  and the name centred between them (K370), and Save closes it, while a finger held on the margin
  or a row's name opens nothing (K292, K294).
- `week-title.spec.ts`: "View current week" (K130) follows the tracker's name, on its line in Edit
  plan's bar and in the band in the week view, the two centred together, only on another week;
  ← and → move the week and leave a grid's cells alone (K133); Settings' Week title (K131), "Date"
  or "Week number", titles the band's h1 and the bar's label "Week 43", the dates read aloud after
  it, and sends `weekTitle` (K132). At 390px the band's link follows the name at its 30px as a
  quiet link (15px, `ink-secondary`, underlined, a 44px target; K235), the band keeping its height
  and the first screen under it, nothing sticking out for "20–26 October 2025"; Edit plan's bar
  shows it too.
- `rolling-days.spec.ts`: the Week view (K243–K253). At 1280 wide, Last 7 days ends on today and a
  press on last Saturday saves to last week; Last 14 days has 14 columns across three weeks, and
  Mon–Sun is the week again; week 42 is shaded in Last 14 days once Shade even weeks is on, and
  nothing in Mon–Sun (K248, K301); the
  days slide and the names hold still when the window moves, and fade in with nothing sliding under
  reduced motion (K249, K250). At 390 wide a phone's strip of days (K252): Mon–Sun runs back a day
  at a time to this Sunday with the title following; the arrows scroll 7 days, View today goes
  back, and earlier weeks load; View current week shows once no day of this week is on show (K390);
  the page stays on the tracker being read as rows go, above it or in it (K389; a removed tracker's
  place is `trackers.spec.ts`'s, K510); Edit plan opens on
  the week on show and the strip comes back to it.
  On its side at 750×340, Last 14 days fits every day at 18px type and Last 7 days keeps a seventh
  each, and each tracker's name heads its screen after the edit toggle, no handle pinned (K251,
  K295); on paper, Last 14 days prints all fourteen days across landscape A4 (K247).
- `demo.spec.ts`: the visitor demo at 375px against the mocked API (K212–K217). Try the demo lands
  in the week with the DemoNotice line, and Keep this account turns it into a member; the sign-in
  card says an ended demo was deleted, and the device holds none of its data; and axe finds
  nothing, and nothing scrolls sideways, on the sign-in card and on the week with the notice, in
  both themes.
- `customise-trackers.spec.ts`: Customise trackers (K431). On a laptop a modal: a mouse drag puts a
  tracker first, the week behind stays on its tracker, and after a
  reload the new first one comes right after Today; R opens it, and the keyboard moves, puts back and puts
  down. On a phone a page, moved by a finger with the page still. The colours (K435): a click and the
  arrow keys pick one, saved at once and there after a reload, with a drag still working after it; the
  swatches' targets, and no sideways scroll at 375px. axe in both themes, at rest and with a tracker
  picked up.
- `tracker-colour.spec.ts`: the line under a tracker's name (K434): its colour, thickness and
  width in the band, Edit plan's bar and a phone on its side, none without a colour, a long name's
  line cut with it, none on paper, and each of the seven at least 3:1 on the page in both themes.
- `trackers.spec.ts`: the account's own trackers (K122–K126). A removed tracker is off Last 7 and Last
  14 days while today is on show, and off a phone at once, with its dot; last week keeps it, and the
  page rests on a neighbour as this week comes back, never on Today; a long tracker keeps its place as
  a removed one over it goes (K510). The sidebar's New tracker opens New
  tracker, a modal on a laptop (K322, K369); a new tracker shows last with its name, focus back on
  Edit plan's Menu (K373), the sidebar's Delete tracker naming it (K316), and the tracker before it
  gains an arrow to it. Its name in Edit plan's bar renames it: Enter saves, Escape restores, and
  Edit plan stays on (K308, K370). Cancel adds nothing, focus back on Menu, and an empty name is
  asked for. A Mobility tracker
  made in the week before takes an item by hold time with no Weight field, is marked, carries
  into this week, and the sidebar's Delete tracker takes it off this week and the next while the week before
  keeps it with its mark. A press
  on an exercise with 2 sets counts one, amber then green and on past the goal; a long press takes
  one off and opens no Edit plan; a triple press empties it; each sends its tick (K198, K201).

CI (`.github/workflows/ci.yml`) runs three jobs on every pull request and every push to `main`.
`check` runs `npm audit --omit=dev` (only what the app ships), lint, format, types, unit tests with
coverage, the build, the design gate and
"tokens.css is current" (`npm run tokens` followed by
`git diff --exit-code src/styles/tokens.css`), and "App icon is current"
(`python3 scripts/app_icon.py --check`). `check` also fails if the style
guide is in the production build. `e2e` runs `npm run test:e2e` as four shards, a quarter of the
suite on each of four runners, keeping traces of a failure. Each shard has 15 minutes; when one
nears 10, add a fifth in `ci.yml`. `api` checks the Python service. One convention has no check yet: unit
tests should not query styling classes.

## 4. Tests

The app's tests sit in `__tests__/` next to the code they cover (the API's are in `api/tests/`,
listed in [api.md](api.md) §10):

- `src/lib/__tests__/dates.spec.ts`: Monday maths, offsets, year boundary, the 2026-10-25 week (a
  DST change in EU timezones), labels, the ISO week number across 2026's week 53 (K131), and the
  rolling windows' days and titles (K243, K246).
- `src/lib/__tests__/daySlide.spec.ts`: the days sliding when the window moves (K249): out and in
  by the days moved, no further than the days shown, a scrolled grid keeping its place, a fade
  under reduced motion (K250), stopping when a new move starts, and nothing without `animate`.
- `src/lib/__tests__/dayStrip.spec.ts`: a phone's strip of days (K252): the last day on show from
  the scroll, the scroll that puts a day at the right edge, near its start within two screens, and
  the rest a moment after the last scroll where the browser has no `scrollend`.
- `src/lib/__tests__/accountSettings.spec.ts`: every setting in `fixtures/settings.json` against the
  app's table (`PICKS`): its values and nothing else, its default until the account's is known, its
  setter, and signing out. `api/tests/test_settings.py` runs the API's table against the same file.
- `src/lib/__tests__/storage.spec.ts`: v2 plan validation and round-trip, migration from the v1
  (prototype) format, log normalisation, sets and weight, diet parsing, settings parsing,
  skip-unchanged writes, storage that throws, a cardio item's time and distance and no default
  cardio (K90), `migrateKeyPrefix` moving `fitness-planner-` and
  `exercise-planner-` keys to `tracker-`, the newer name's copy winning (K44), and
  `normalisePortableSettings` keeping `shadeWeeks` only as a boolean (K301) and `todayBorder` only
  as None or one of the five colours, Orange first, else each left out and read as off (K352),
  `recommendedColour` only as None or one of the seven (K416), and
  leaving `todayFill` and `nameTitle` out whatever they hold (K363, K373); `wheelClicks` only as 1 to 6,
  read as Sensitive up to 2 and Normal from 3 (K500).
- `src/lib/__tests__/brickWall.spec.ts`: where Today's tiles go (K501): each in the highest place it fits, in the
  order that makes the list shortest, the trackers' own order unless another is shorter.
- `src/lib/__tests__/plans.spec.ts`: which week's plan a week shows (own, carried forward, earliest,
  none) and plan copies; day values (K286): `changeFrom` counting a change from a day (reps and
  seconds moving together), the normaliser dropping what doesn't fit, and `planChanges`.
- `src/lib/__tests__/plan-days-parity.spec.ts`: every case in `fixtures/plan-days/` (each day's
  items, the week's goal and counted sets), the same cases the API's parity test runs.
- `fixtures/plan-days/`: a change from Monday, sets raised, lowered and from none, a goal raised and
  lowered to 0, weight and each side, a cardio session, a food goal, and a week with none.
- `src/composables/__tests__/exerciseForm.spec.ts`: digits-only sets/reps and decimal weight
  cleaning, loading and resetting the shared exercise form, a new exercise's one set of one rep
  (K104), an exercise saved without sets or reps loading as it is, a cleared field left out, and
  the Measure and per-side handlers.
- `src/composables/__tests__/cardioForm.spec.ts`: the cardio form (K90): empty for a new item, and
  an item's minutes loaded to two places and reported as seconds.
- `src/lib/__tests__/markdown.spec.ts`: a note's markdown (K43): emphasis, code, lists and links
  opening a new tab; raw HTML, script links and images never rendered; headings and rules left as
  text; and the row's one line, where a link is its text.
- `src/lib/__tests__/notesEditor.spec.ts`: the notes editor's markdown (K254): every sample note
  read and written back renders the same under `renderNote` (headings, rules, raw HTML, images and
  tables kept as their words, block HTML and checklists too), a stored link to an unsafe address loses it, and
  `safeLink` takes web addresses only.
- `src/lib/__tests__/format.spec.ts`: K14 as a test (K41). Each cache key version has a row
  recording what it stores (the marks, the fields an exercise, a cardio item and a food keep, the
  keys a cache holds, a cached section's and a cached tracker's; `-v5` added Cardio, K90; `-v6` the
  account's trackers, K123). It fails when the stored format changes under the same key, and when
  an older key isn't moved at sign-in.
- `src/lib/__tests__/transfer.spec.ts`: every case in `fixtures/transfer/` (parsing an export, and
  what a merge would add; the API's tests run the merge), plus building an export, a tracker's colour in it (K434), the merge summary and the download. Add a fixture rather
  than an inline case when the behaviour is part of the export contract: the API's tests
  (`api/tests/test_parity.py`) read the same files.
- `fixtures/transfer/parse/v6-*.json`: the version 6 cases: an empty file, sections by tracker id
  (a kind's unknown fields dropped, such as a mobility item's weight), the trackers list and its
  normal form, and a `trackers` that isn't a list. `v6-first-week.json` puts each document at its
  tracker's first week, and at the case's `week` for a tracker with no plans or log (D3). A parse
  case's `week` is the importing side's current week, which both runners pass to the parser.
- `fixtures/transfer/parse/v7-details.json`: a version 7 file's rows by week: a real Monday and an
  object kept, a cleared week's `{}` kept, the rest dropped.
- `fixtures/transfer/parse/v7-counts.json`: a version 7 file's counted sets (K198) beside its log:
  a count kept only on a day the log marks; one out of range, not a whole number, or on an empty
  day reads as 0, and a row or tracker left with none drops out.
- `fixtures/transfer/parse/groups.json`: an item's `group` (K277): kept trimmed as JavaScript's
  `trim()` trims (U+FEFF and every Unicode space, but not U+0085 or U+001C to U+001F), 1 to 40
  characters counted in code points (so 40 emoji fit), a run's included; a blank, over-long or
  non-text group drops the field; a food and a cardio item have none.
- `fixtures/transfer/parse/plan-days.json` and `plan-days-none.json`: a file's `planDays` (K286)
  kept for the weeks it brings, what doesn't fit dropped; a file without them reads as none.
- `fixtures/transfer/parse/notes-hidden.json` and `notes-hidden-v6.json`: an item's
  `notesHidden` (K335) kept beside the notes and fields, or alone, and only as `true`; a row or a
  version 6 document that only hides the notes stays; in a version 7 file each week keeps its own
  switch.
- `fixtures/transfer/parse/recommended-days.json`: an item's `recommendedDays` (K415) kept as known
  days, once each in week order, last in the document; anything else drops out.
- `fixtures/transfer/merge/plan-days-follow-plans.json`: day values come in only with a week the
  merge adds.
- `fixtures/transfer/merge/counts-follow-marks.json`: a day's count goes with its mark (K198). A
  marked day keeps its own mark and count; an empty one takes the file's mark with its count.
- `fixtures/transfer/merge/cleared-details-are-the-accounts.json`: F6. An item whose rows are all
  cleared keeps them, and the summary doesn't count an item the file brings only cleared rows for.
- `fixtures/transfer/sample/`: three pairs of a realistic `localStorage` snapshot and the export it
  makes. `storage-v7.json` is alice's cache under the `-v7` key, `tracker-cache-v7:alice`, which
  moves through each later key to the current `-v12` at sign-in as it is, since no day in it has a count (K198), and a `tracker-settings-v1` holding the dark theme. `export-v7.json` is the
  version 7 export it must produce. It has the first three trackers and two of the account's own
  (Upper body, and Swimming, ended), each tracker's `plans`, `log`, `details`, `revs` and
  `detailRevs`, the details by item and week. Push-ups has a second row with other notes, and the
  overhead press a cleared week (`{}`). `storage-v6.json` and `export-v6.json` are the pair from
  before details had weeks, one document per item, kept as inputs: the cache moves at sign-in and
  the file imports, each document at its tracker's first week (D3).
  `storage.json` and `export.json` are the version 5 pair, from before trackers: five
  weeks (2026-09-21 to 2026-10-19), four with data, and 2026-09-28 left empty so it carries the plan
  before it forward; plans edited over time (sets, weights, Back extensions removed, Plank added),
  108 ticks, a diet with an added food, cardio (Cycling with a time, Running with a distance and a
  Route, K90), details for Push-ups (notes and two fields), Fish (one field) and Running, and
  non-default settings. A cache format that changes the shape needs a new snapshot pair; `-v8` only
  added an optional `counts`, `-v10` an optional `measure` (K238, K239), `-v11` optional day values (`days`, K290) and `-v12` a food's optional `measure`, `perDay` and `unit` (K427), so the `-v7` pair stayed the sample. `App.spec.ts` seeds `storage-v7.json` and checks Export gives
  `export-v7.json`. It also imports each export into an empty account and checks the cache and the
  (fake) server both end up holding the sample, with the theme left on the device. To see the app
  populated while developing, import `fixtures/transfer/sample/export-v7.json` from Settings →
  Import… on a scratch origin. Tests read fixtures through `src/lib/__tests__/fixtures.ts`.
- `fixtures/types/registry.json`: the tracker-kind registry, the first three trackers' kinds and
  names, and each kind's fields, daily-target key, new tracker's daily target and new-item goal. `src/lib/__tests__/trackerTypes.spec.ts` and the
  API's `test_types.py` both check their registry against it, so a field added on one side only
  fails a suite.
- `fixtures/item-sections/normalise.json`: the item pages' arrangement (K66, P29), inputs and their
  normal form. `src/lib/__tests__/itemSections.spec.ts` and the API's `test_item_sections.py` both
  run every case, and the web spec also covers showing, hiding and moving a section, and the two
  columns (K327: `columnsOf`, `left` kept through Show and a move, and stored only when it is not
  the plan alone), and placing a dragged or carried tile (K334: `placeSection` in either column,
  at its end and in an empty one, folded; `stepSection` and its ends).
- `fixtures/measures.json`: a food's or a habit's item as stored, the number a day counts against, and
  which marks count on each kind (K424, K425). `src/lib/__tests__/measures.spec.ts` and
  `api/tests/test_measures.py` both read it.
- `fixtures/counted-sets.json`: which items count sets (K198, K207): a strength or mobility item
  with 1 set or more, and none with 0 sets, a non-number, cardio, a food or no item; steps as
  reps, and a run as 1 (K238, K240). Its `recovery` block holds a run's press cycle (0 to 4, then
  empty), its long press, and what a write keeps and reads as days, for `test_parity.py`.
- `fixtures/programmes/valid/steps-and-run.json` (with its expansion) and `format-example.json`
  (the MCP's `programme_format` example: the spec example plus a steps activity and a run).
  `src/lib/__tests__/counts.spec.ts` (`countedSets`) and the API's `test_parity.py`
  (`counted_sets`) both run every case.
- `src/lib/__tests__/trackerTypes.spec.ts`: also each type's cycle, which `cycleFor` reads, its
  labels, an exercise's chips (a run none, only its weight's, and "none" for its amount in a
  changed week, K354), cardio's time and distance and a food's none, cardio's missing daily
  target, mobility (its words, an exercise's plan without weight, its marks and daily target), the
  first three trackers' order (Strength, Cardio, Food) and `isSection`.
- `src/lib/__tests__/history.spec.ts`: an item's recent weeks (eight ending with the opened week,
  newest first, none before its first plan, goals from the plan each week shows, the default plan
  when nothing is planned, a counted day's `counts` and `sets` from the week's plan, K199), the
  plan holding an item closest to a week (K196), a week's count and whether it met its goal, and
  the line over the weeks in words.
- `src/lib/__tests__/routes.spec.ts`: the item page's address written and read back, addresses that
  name no section or no good id, the new item page's `#/new/<section>` (K104), the Settings tabs'
  `#/settings/<tab>` (K119: `#/settings` as the first, a tab Settings doesn't have read as none), the history mark for
  a page opened from the week, Back and `leaveForWeek` going back through history or replacing the
  entry, a modified press left to the browser, and `webHost`.
- `src/lib/__tests__/tracker.spec.ts`: the shared tick-per-day helpers (totals, day counts, goals
  met, toggling, ids), including that `toggleDay` changes a reactive log through its proxy.
- `src/lib/__tests__/counts.spec.ts`: counted sets (K198, K201, K207): which items count (the
  cases in `fixtures/counted-sets.json`), `nextCount`
  past the sets and stopping at 20, `fewerCount`, `prevMark`, `countDay` and `cycleDay` for each
  press, the counts beside the log, and normalising stored counts.
- `src/lib/__tests__/presses.spec.ts`: a day box's presses (K201), `pressHandlers` with fake timers:
  a tap counted once as it lifts, a long press stepping back at 500ms, the third quick tap
  emptying, taps further apart each counting, a scroll, a cancelled or dragged-off press and a
  right click doing nothing, a click with no pointer press first counting, Backspace and Delete,
  and the context menu kept back.
- `src/lib/__tests__/api.spec.ts`: how every kind of reply becomes a typed result (success, 204,
  401 for an ended session versus a wrong password, a 409 `conflict` versus any other 409 (a
  refusal with its code), gateway errors and network failures as
  offline, the API's own refusals with `Retry-After`).
- `src/lib/__tests__/nginx.spec.ts`: reads `nginx.conf`: the CSP is unchanged, and `/api/` proxies
  to `fitness-api:8000` through a variable upstream with the body cap and one `Cache-Control`.
  Each of the three OAuth discovery paths proxies the same way, any other `/.well-known/` path is
  a 404, and discovery answers carry `no-store`.
- `src/lib/__tests__/fakeApi.ts` (a helper, not a spec): an in-memory API installed as `fetch`. It
  keeps plan and details revisions and 409s, identical writes on a stale revision, a cleared
  details document keeping its revision, single-day marks (in the API's three masks,
  and the old `done` body), settings (an account's stored `todayFill` and `nameTitle` kept when a
  write leaves them out, as the API does), sessions,
  sign-up (`email`, `password` and `exists` refusals) and invite links. A details write with
  `pin` writes the pins as the API does (`pinNeighbours`) and answers `{rev, pins}`;
  `serverPins = false` makes it answer as an API from before K195. Controls let a test go offline, fail the next matching request, `hold()` every
  reply, `holdNext()` one, or `stall()` one forever. `signedIn.ts` sets up a browser already signed
  in as alice: the fake API, the remembered session, and an empty or given cache.
- `src/lib/__tests__/sidebarKit.ts` (a helper, not a spec): the sidebar in a mounted app (K369).
  jsdom lays nothing out, so `sidebarToggle` finds the Menu in place by its test id: Edit plan's
  line's, else the week band's, else a short screen's first line's (K374). `openSidebar` presses
  it, `sidebarItem(testid)` gives the open sidebar's item or null, and `pickInSidebar(testid)`
  opens the sidebar and presses the item, which closes it.
- `src/lib/__tests__/theme.spec.ts`: theme names and how System, Light and Dark resolve.
- `src/lib/__tests__/words.spec.ts`: small numbers as words (capitalised to open a sentence),
  singular and plural, and the app name (Tracker, with no monogram: K44).
- `src/lib/__tests__/utils.spec.ts`: `cn` (conflicting utilities, role colours kept apart from text
  sizes) and `joinIds`.
- `src/composables/__tests__/useConfirm.spec.ts`: the question, its verb and Cancel, true and false
  answers, Escape, focus returned, a newer question answering an older one false, and an open
  question answered false when the component that asked goes away or `dismissConfirm()` runs.
- `src/composables/__tests__/trackerLinks.spec.ts`: the band's short names (K336, K368): "Add",
  with the kind's words ("Add exercise", "Add cardio") held in its label and in `addWords`, and
  "Work", "Programme" on a programme's tracker held in its label, and none with no tracker on
  show.
- `src/composables/__tests__/useMediaQuery.spec.ts`: the media query's match, its updates, the
  listener removed with the scope, and a browser without `matchMedia`.
- `src/components/__tests__/CustomiseTrackersPage.spec.ts`: Customise trackers (K431): which trackers it
  lists and their lines, each row's colours (K435), a drag with its landing places, Escape, a cancelled touch, an
  order changed under it, the keyboard with each step said, and what `arrangeTrackers` refuses.
- `src/lib/__tests__/folded.spec.ts`: the two window sizes in `folded.ts` are the ones `main.css` uses.
- `src/composables/__tests__/tileArrange.spec.ts`: an activity page's tiles dragged by their grips
  (K334), on measured boxes: no lift under 4px, a tile carried across with the others closing its
  gap and the slot under the plan, a gap opened in its own column, no save where it started,
  Escape (heard by nothing else) and a cancelled pointer putting it back, the dialog's body
  scrolled near its foot, a slide on the drop and none under reduced motion, a press only on a
  grip; a key picking nothing up while a pointer has a grip; the keyboard's keys left alone until
  Space; and each place as it is said (`placeIn`).
  The pointer, keyboard and announcing code it shares with Edit plan's rows (`carry.ts`) is
  checked through it.
- `src/lib/__tests__/editBarMotion.spec.ts`: the Edit plan bar's motion (K210): the bar from above
  and the page from where it was, 300ms in and 200ms out, a fade and nothing moving under reduced
  motion, and nothing where the Web Animations API is missing.
- `src/composables/__tests__/hugTiles.spec.ts`: the width of Today's block, as wide as its tiles reach (K439).
- `src/composables/__tests__/screenSprint.spec.ts`: where a scroll goes (`sprintTarget`: nowhere
  inside a screen, on in the direction of travel across a line, to the larger screen with no
  direction, and only past a step when given one) and the composable: a moving scroll sprinting at
  once, a short one after a pause, a finger waiting to lift, the wheel swallowed during and after
  but let through the other way, every step let through cancelled and scrolled by script while a
  pinch, a sideways swipe, an inner scroll area and an uncancellable step stay the browser's
  (`wheeled()`, `scrollsInside`, K108), `sprintTo` (eased out in 260ms with a mouse, eased in and out on a touch screen, K357), a resize, reduced motion, switching off,
  the fixed week's height taken off the window, or Edit plan's sticky bar where the week isn't
  fixed, and a touch screen left to the browser's snapping, with snapping off during a sprint;
  on a touch screen, the copies beyond each end, resting on the real screen after a swipe onto one
  (by `scrollend` or a timer, never with a finger down or a sprint running), and the copies made
  afresh when a screen or `<html>`'s class changes, but not for a change elsewhere or inside a copy;
  `stopOffsets` and a tall screen's stops, only on the screen shown and never on a copy, left alone
  when right and following the window's and the screen's size, and only a changed screen's copy made
  afresh; `turnTarget`, and a slow drag past a fifth of the window turning to the next stop or
  back, never past the edges of the screen it began on, with snapping off while it would, a shorter drag or a fling left to the browser, a still
  finger counting as slow, a touch stopping the glide, snapping back on when it lands or after
  `GLIDE_MS`, and a jump when motion is reduced; the page put back when the
  browser moves it as the snap points return after a sideways swipe (`unguard`); `restOn` (a screen's top, its foot or the
  element in the middle, never across two) and `focusOnScreen` resting the page before focusing
  with `preventScroll`; `screenInView` and `restOnScreen`; `tallAbove`, and a touch from a screen's
  top freeing a tall screen above until the page rests, and the sprint waiting while the page
  eases under the Edit plan bar (`pageEasing`). Edge push (K345): `EdgePush` moving on at the mouse
  wheel's click Labs says, from the first to the sixth (K420), or a trackpad's 0.30 of the window,
  or the second of two small swipes, 30px or more each and less than 650ms apart, at Sensitive only (K498, K500),
  a swipe's first step never kept as a click, John's mouse (`mouse-wheel.json`) replayed (K421), John's Windows mouse (`mouse-wheel-windows.json`) replayed, a quick spin's
  clicks all counting, a first step that holds two included, and the rest of a turn held once it has moved on (K437), clicks and pixels never adding up,
  forgetting a push after 650ms, when the wheel turns back or at another screen's edge, holding
  what is left of a gesture that arrived and arming again for a new swipe or a click inside it;
  `SwipeWatch` finding the 13 swipes of John's MacBook recording
  (`src/composables/__tests__/fixtures/trackpad-swipes.json`, 90ms of silence, or a rebuild inside
  the coasting once a swipe is 200ms old) and nothing else, 37 replays of it driving the real
  wheel handler, and a step back under 6px held as the fingers settling;
  `edgeOf` at a tall screen's foot and top, a screen that fits at its rest, within a pixel and
  between two screens; `pullTarget` at 0.32 of the window (0.12 for a flick of 0.5px/ms), `pullReach` keeping a swap 8px
  longer, `slideEase` and `slideMs` (500ms, longer past about 1.7 windows, K357) and `rubberBand`
  at 0.55 at first; `stuckAt` and the day names over a grid's rows (K344); the
  composable scrolling a step only to the edge, two clicks held and the third moving on, a new
  count taken from the next click (K420), the
  wrap at 0.30 of the window, and a wheel turned round as a wrap lands taken as a push back; on a
  touch screen the first move past an edge taken and the screens following it damped, the stuck
  day names held, a short pull springing back over 400ms, a pull of 0.32 moving on, up to the top of the
  screen before (K116), a first move into the tracker left to the browser and that swipe held on
  it, a sideways swipe, a row's grip, an open dialog and a mouse's touch left alone, a cancelled
  touch springing back, reduced motion jumping, a new finger ending a spring, a pull swapping the
  current tracker at the threshold and back under it, only the current tracker showing
  (`data-tracker-off`, K356), and John's iPhone replayed (`phone-touches.json`: the flick, the drag
  past the edge, the 8px tap slop, a late frame carrying on) (K38, K40, K45,
  K88, K89, K98, K99, K100, K101, K102, K103, K108, K111, K115, K116, K118, K210, K345, K356,
  K357).
- `src/composables/__tests__/useKeyboardViewport.spec.ts`: the part of the screen a dialog sits in
  (K355). Null with nothing hidden, the visible part's top, height and bottom with the keyboard up,
  null again once it goes and while pinch-zoomed or without `visualViewport`; it listens only while
  a dialog is open and stops with its scope; the focused field scrolls into the scroller's view as
  the keyboard comes up, not on a pan; `cardInView` centres a card 16px from the visible part's
  edges, and only then.
- `src/composables/__tests__/fullscreen.spec.ts`: full screen unsupported (an iPhone), entering and
  leaving it, and a refusal leaving the page as it is (K34).
- `src/styles/__tests__/print.spec.ts`: the print block's literal colours match `tokens.json`'s light
  values, and the surfaces go transparent.
- `src/composables/__tests__/gridNav.spec.ts`: the grid keyboard model on a small table: the one
  tab stop (today, the first day, the last cell focused), arrows, Home and End with and without
  Ctrl, Space and Enter left to the DayMark, a cell's other
  controls (F2 in, not Enter, Escape out, parked when focus leaves), rows coming and going, and a name
  that is a link (its cell's widget, Enter its own in one press, Space doing nothing, F2 into the
  cell's other controls and Escape back to the link).
- `src/components/ui/__tests__/`: one spec per primitive (AnswerProgress, BarAction, Banner,
  BrandMark, Button, ChangeSheet, Checkbox, Chip, ColourSwatches, ConfirmDialog, DayMark, DaysField, Dialog, FormatBar, FromDay, HistoryList, IconButton,
  InlineMessage, Menu, NotesEditor, PageDialog, PageHead, Popover, PositionDots, ProgrammeChart, ProgrammeGrid, QuotaChip, RadioCard, SectionHeader, SegmentedControl, ShortcutsDialog, SidePanel, Sidebar, Stepper, Switch,
  Tabs, TextArea, TextField, TextLink, TitleField, Tooltip, Transcript, WorkChart), each checking its
  roles, accessible names, sizes, states and the role colours its card names. Examples: an
  IconButton renders nothing without a label, draws a toggle the same with `aria-pressed` true
  (no ink square, the tile on hover, K315), a link with `href` and the week's size, `--week-ib` and
  `--week-ib-icon` (K296, K305), the Tooltip hidden until hover or focus and gone on Escape, leaving the control's
  name alone (K312), SectionHeader's `start` slot opens its line
  and its `page` slot and `end` slot close it on a short screen (K295, K298), the `end` kept there
  in Edit plan for Save (K374), the Popover closes
  when focus leaves it (F14), the PageDialog is a modal dialog named by its title (an `h2`, or a
  small `p` with `kicker`) with × after the content's actions, its scrim catches a press on the
  page, Escape and × close it with focus back on its opener (or where the consumer puts it), a
  foot only when asked, `fit` and `full` heights, and wheel and touch events inside it never reach
  the page (K319), and compact: a line under its head, the name under the title and Group beside
  them, `data-compact` and `data-section-look`, and no places for them when not compact (K330); TextField, SegmentedControl and GroupField sit beside their label under
  `LABEL_COLUMN` and above it without (K321), the Stepper's limits stay focusable with `aria-disabled`.
  The Sidebar is a dialog named "Menu" with Close and the scrim, its groups lists named by their
  headings (the foot's with no heading on screen), an item a button or a link with its key as
  `aria-keyshortcuts`, focus back on Menu, Escape, Close and the toggle key closing it but not with
  a modifier or repeating, and a column per group on a short screen (K369, K372, K374).
  `transitions.spec.ts` checks no primitive animates `outline-color`, so the focus ring never fades
  in. `setup.ts` fills the jsdom gaps Reka UI's overlays reach for, and `notesKit.ts` drives a
  NotesEditor (Tiptap) and a TitleField under jsdom: the editor behind the element, notes typed as
  markdown, a name typed. NotesEditor's spec covers the formatted notes, markdown written back on
  each change and not on a change from elsewhere, the empty box, the count and error, and the
  FormatBar over a selection (each format, a link added and taken off, Escape, losing focus) and
  docked on a touch screen.
- `src/lib/__tests__/programmes.spec.ts`: the words around programmes (the app computes no plan
  value, P4): dates and a week's dates, each field's value and unit, the line under a value, the
  run's line (Started, paused, upcoming; K161), the validator's and the requests' problems, and
  each change's sentence. It reads the JSON in `src/lib/__tests__/programmes/`.
- `src/lib/__tests__/work.spec.ts`: the work charts' words (K179): amounts with a thousands
  separator (km with one decimal), the line over a chart with and without the work so far, a split
  week's name, the whole programme when no week is this week, and the sentence naming what the
  total leaves out. It reads `src/lib/__tests__/programmes/work.json`, a run's `work` made by hand
  in the API's shape (spec 2026-11-19-work-charts §3).
- `src/components/ui/__tests__/WorkChart.spec.ts`: the WorkChart card (K180, K181): a column per
  week outlined and filled, the weeks to come dashed, the band, the axis from 0, "Wk 1" or "Wk" in
  the axis, a shorter series laid on the grid's weeks, a long programme scrolling with the axis
  fixed and opening on this week, week numbers thinned and never touching this week's, the hidden
  table, and the panel under the pointer and the arrows.
- The order of the programmes: `src/lib/__tests__/programmeOrder.spec.ts` (reading the server's order,
  and what it plans on a day), `src/lib/__tests__/orderRows.spec.ts` (the tab's rows and their words),
  `src/stores/__tests__/syncOrder.spec.ts` (the order kept, re-read after a mark and saved),
  `src/components/__tests__/OrderTab.spec.ts`, `src/composables/__tests__/dayMarks.spec.ts` (which
  boxes are planned) and `src/styleguide/__tests__/orderSection.spec.ts`.
- `src/stores/__tests__/programmes.spec.ts`: the programmes store against a fake API: the page's
  data and why it couldn't load, offline, the library (add, problems, duplicate, delete), a start
  and its preview, a run's overview, a change's preview and confirm (a stale `rev` handing back a
  fresh preview), ending, and each tracker's run read once.
- `src/stores/__tests__/syncProgrammes.spec.ts`: the sync store's `today` and `runs`: kept for the
  next start, a damaged copy read as none, days before yesterday locked by the server's today,
  refused late marks and programme plan writes dropped with a notice (§8), an import passing the
  library and runs through, and a run or a Work chart that couldn't be read asked for again after
  the next good read.
- `src/components/__tests__/ProgrammesPage.spec.ts`, `ProgrammeOverview.spec.ts`,
  `ProgrammeWeek.spec.ts` and `ItemProgramme.spec.ts`: the Programmes page (its tabs, the start
  opened in place, the library's actions, adding, offline, the sidebar's way in, back to Menu), a
  run's overview (the plan, Work, Changes, the controls, Show it in the plan), a programme
  tracker's week (the sidebar's Programme named for the programme's week and opening the overview,
  Add activity opening it with the form open and none once it has ended (K511), Edit plan where
  another tracker has Edit tracker (K512), Delete tracker for it, locked days, a paused activity's sentence; K372) and a programme activity's page (its boxes, saving and Undo, the foot, its charts), all against `programmesApi.ts`,
  a helper.
- `src/lib/__tests__/programmeDraft.spec.ts`: the builder's draft model (spec
  2026-11-20-programme-builder §6): every valid fixture loads and saves back equal, keys in order;
  writing a field by path; a value's shape and switching it; Measure; keys from names, a loaded
  key kept, and an edited key followed into exception weeks and `"$key"` references (K185); a kind
  change's dropped fields; removals and the refused start value; problems by path; the rule line;
  exception weeks.
- `src/components/__tests__/ProgrammeBuilder.spec.ts`, `ActivityCard.spec.ts`, `ValueField.spec.ts`,
  `ExceptionWeekEditor.spec.ts`, `StartValueEditor.spec.ts` and `ProgrammeBuilderRoute.spec.ts`: the
  builder (K183 to K192) against a fake store: building the beginner 5×5 from empty and saving it
  with no `dailyTarget`, no Exercises a day field for any kind, the check a moment after the last
  change, problems beside their fields and on closed cards, a `dailyTarget` problem at the top of
  The programme, no problems and no line about weeks (K479) on an untouched new programme, a Library programme saved back
  unchanged, a loaded `dailyTarget` kept in its place, the conflict
  Dialog closed by Escape keeping the draft, the deload and the start values, leaving, and the two addresses.
- `src/styleguide/__tests__/builderSections.spec.ts`: the builder's style guide sections draw each
  state their cards show.
- `src/styleguide/__tests__/look.spec.ts`: the style guide's theme from the query string, the
  round trip back to it, and the class it sets.
- `src/styleguide/__tests__/complete.spec.ts`: a style guide section for every folder in
  `src/components/ui/`, and no two sections with one id.
- `src/styleguide/__tests__/programmeSections.spec.ts`: the ProgrammeGrid, ChangeSheet,
  ProgrammeChart and WorkChart sections draw each state their cards show under its id, and the fake server
  previews, refuses and finds a stale plan as the real one does.
- `src/stores/__tests__/planner.spec.ts`: stepping a day through its marks, totals, week navigation, goal clamping, adding,
  removal's effect on totals, settings, detail chips, editing exercises, sets, weekly plans
  (defaults, carry forward, a week getting its own plan), config mode,
  the midnight refresh, `adopt`, `adoptWeek` and `clear`, the theme being the only thing stored
  (merged into the settings key), the keys from before accounts never being written, and
  `savedSettings` (tracked in memory, set by adopting or changing settings, never by the theme),
  no shade until the account's Shade even weeks is known, and the stand-in never sent (K301),
  Today's highlight read as None until it is known, never a stand-in sent, and an account's
  `todayFill` and `nameTitle` never read back or sent (K363, K373),
  no note kept in the week (an exercise's notes are its details), and `clear` forgetting the
  details too.
- `src/stores/__tests__/plannerWindow.spec.ts`: the Week view's columns (K243): Mon–Sun by
  default, Last 7 days and Last 14 days ending on today, moving 7 days a press with a title by
  dates (K246), Edit plan showing the week holding the last day, no shade by default and, with
  Shade even weeks on, the shade on an even week's days (K248, K301) and the move the days slide
  by (K249).
- `src/stores/__tests__/plannerStrip.spec.ts`: the strip of days on a phone (K252): on only on a
  phone and out of Edit plan, its days back from today (Mon–Sun: this Sunday), more weeks loading
  once per ask with the last day kept, midnight, its title, the arrows, Edit plan from it and back,
  signing out, the weeks it spans, and when View current week and View today show (K390).
- `src/lib/__tests__/rowOrder.spec.ts`: a tracker's rows with its groups (K276 to K282): a
  group's name (trimmed, 1 to 40, one group whatever its case), blocks and rows, joining a group at
  its top in its spelling, grouping by a drop, renaming (merging into a group of that name), and
  moving a block or an item by keys and by a drag's middle.
- `src/lib/__tests__/groupDay.spec.ts`: a folded group's box for a day (K277, K278): the sets
  added up, a plain mark or a run adding 1, and the best mark's pen.
- `src/lib/__tests__/viewRows.spec.ts`: the view's rows as Edit plan opens (K281): each tracker's
  row measured (never an open group's heading nor a wrap copy, nor a tight list on a laptop, whose
  rows are each their own height, K303), Edit plan's rows held at that height with the day names'
  rule's lift (K366), and main.css sizing them again once it is forgotten.
- `src/composables/__tests__/tightList.spec.ts`: a list taller than the window (K303): a list
  ending below the window under the band is tight, a pixel of rounding is not; the mark measured
  on the list untightened, so a tightened list that fits stays tight, and one that fits again at
  today's sizes is unmarked; nothing decided in Edit plan or for a screen with no grid or height;
  and `useTightList` deciding as it mounts, when its rows change and when the window changes size.
- `src/lib/__tests__/today.spec.ts`: the Today screen's rule (K517): which days are planned, and
  whether an activity is for today, missed in the last 7 days, for tomorrow or on no list, by its own
  days or by the order; the words for the day it was missed; today's own mark never moving a row; when a row is done for each kind; and
  the words of the count and of how a week stands.
- `src/lib/__tests__/trackers.spec.ts`: a tracker's colour (K434): one of seven, none of them green or
  red, each a token.
- `src/composables/__tests__/openGroups.spec.ts`: which groups are open, per device, in
  `tracker-open-groups-v1` (K279): folded until opened, each tracker's apart, and a renamed group
  kept open under its new key (K282).
- `src/composables/__tests__/shortcuts.spec.ts`: a shortcut key taking focus off what a mouse or
  finger press left it on, so no ring shows, while focus moved by Tab or the arrows keeps its
  ring (K283); no shortcut while a dialog, an alert or a menu is open (K91, K369); and which dialog
  Q and X close, and when they don't (K395).
- `src/composables/__tests__/escapeBack.spec.ts`: Esc as Back (K323): it presses the page's
  `data-page-back` and takes the key; from a field, which loses focus first; nothing while the
  page isn't one opened from the week, or with no Back; an Esc a handler took, an open dialog,
  confirm, menu, list of options or popover left alone, while a tooltip doesn't hold it; a held
  key, a modifier and a key mid-composition left alone; and no listener once unmounted.
- `src/stores/__tests__/syncPlanDays.spec.ts`: day values through the sync store against the fake
  API (K286, K290): sent with every plan write (`{}` to clear), queued offline and kept through a
  reload, a 409 adopting the server's, and a `-v11` cache and outbox moving to `-v12`.
- `src/stores/__tests__/syncMeasures.spec.ts`: a food's measure through the sync store (K424, K427): said
  on every food of a plan write, yes or no too, never on an exercise, and left out of a write moved
  from a `-v11` outbox, so the server keeps its own.
- `src/stores/__tests__/work.spec.ts`: the Work store (K289): a plain tracker's work read once,
  offline, and a food or programme tracker never read.
- `src/components/__tests__/TrackerWorkPage.spec.ts`: the tracker's Work page: the total and its
  unit, the sentence naming what it leaves out, a null total, and each activity's chart.
- `src/stores/__tests__/syncGroups.spec.ts`: groups on the server (K277, K280): a group read from
  the server and kept in the cache, and a join and a leave sent as the week's plan in its new
  order.
- `src/components/__tests__/TrackerGridArrange.spec.ts` and `TrackerGridGroups.spec.ts`: the grid
  in Edit plan with grips (K276), and with groups folded, open and renamed (K277 to K282); a
  carried row put back unsaved when Edit plan closes, the week changes or a sync changes the items;
  and focus kept on the control Tab or a press reached when a blur renames a group.
- `src/components/ui/__tests__/GroupField.spec.ts`: the activity page's Group field (K280): the
  groups holding the words and then a new group, the list with sizes on focus, the arrows and
  Enter, saving on leaving, an empty field taking the item out, Escape, and waiting while a new
  item has no name; beside its label (K321, kept for the style guide); `place="name"`, the group in
  brackets in the name's serif that becomes the field in place on a press or focus (K407);
  `place="section"`, the Group section's field, and `groupMatesLine` (K408).
- `src/stores/__tests__/trackers.spec.ts`: the trackers store (K123): the account's trackers in
  the week's order, the weeks a tracker shows in (spec §2), creating one last and empty in the week
  on screen, the name rules and the 100-tracker cap, renaming, ending from the week on screen while
  earlier weeks keep its plans and marks, daily targets (none for cardio), and adopting and
  clearing. Per kind: the strength tracker's default exercises, marks, goals and plan fields; a
  mobility tracker by hold time or reps with no weight (K126); cardio (K90) with no default items,
  a time and a distance; food's default foods and eaten marks; weekly plans carried forward and kept
  apart per tracker; and the keys from before accounts never being read or written. Counted sets
  (K198, K201): a press counts past the sets up to 20, a long press takes one off or steps a mark
  back, a triple press empties, and red is never reached on an item with sets.
- `src/lib/__tests__/trackerView.ts`: a test helper, not a spec. It reads a tracker's items, plans
  and marks from the trackers store in one shape for every kind.
- `src/composables/__tests__/importSummary.spec.ts`: what an import adds (K123): trackers the account
  doesn't have and their data, data skipped for a tracker the account holds as another kind (as the
  API does), a file from before version 6 read onto the first three trackers, and details counted
  by item: an item with rows in any week, a cleared one too, is the account's, and an item the file
  brings only cleared rows for gains nothing.
- `src/stores/__tests__/details.spec.ts`: the details store: a note edited this week showing on
  the weeks after it and not before (owned plans included), an edit on an earlier week changing
  only that week by pinning its neighbours (K194), each edit's week and pins recorded for the sync
  store (`takeEdits`, K195), a cleared week kept, readers updating when an item's first details arrive, storing
  as the API would, fields beside the notes (unknown keys kept), and refusing a bad field key, notes
  over 20,000 characters or 32 KB, a field over 500 characters, a 33rd field and an id the API
  can't name.
- `src/stores/__tests__/syncCounts.spec.ts`: counted sets through the sync store against the fake
  API (K198, K201): each press's tick with its count (past the sets too, and an emptied day without
  one), the count in the cache and on the server, the server's counts read into the week, a queued
  tick's count, the `-v7` cache moved to `-v8`, counts in the export and the import, and which
  changes send a count.
- `src/stores/__tests__/syncDetails.spec.ts`: details through the sync store against the fake API:
  reading them and their revisions, sending with the revision last seen (a food's under `diet`, an
  id as a path segment), clearing as `{}`, waiting for the typing to pause while a tick goes at
  once, an offline edit surviving a reload, conflicts (the server's copy with the notice, a cleared
  copy, a create again, no notice for the same details), a 404 kept and retried while a tick's 404
  is dropped, `too-large` and `quota` dropped with a notice, the outbox read back, an import sending
  held details first and the file's rows by week, export writing every row at version 7, and
  sign-out. Also moving a `-v3` cache and outbox (notes lifted with the
  latest week winning, lifted notes sent only for a section with queued plan writes, an old tab
  ignored), and details in `diff` and `normaliseState`. The server's pins (K195): pin rows never
  sent on their own, `pin: true` on the edit kept through a replacement and a reload, the reply's
  pins taken, a read when they differ or a pinned edit conflicts, an older API's reply sending the
  device's pins, and JOH-9's stale device keeping the newer note.
- `src/stores/__tests__/sync.spec.ts`: the sync store against the fake API:
  - the cache shown at once, then the server's state; no cache, or a broken one;
  - a first tick creating the week's plan before the tick, and revisions carried forward;
  - diet, cardio and settings writes, a cardio conflict, a state with no cardio read as none
    (K90), and a toggle made while its write is in flight;
  - a tracker's colour (K434): sent when it changes and null for none, kept through a rename offline,
    never sent from a cache older than colours, and the server's taken from a conflict;
  - offline queueing, the backing-off retry timer, gateway errors as offline, and 401s handing
    control back;
  - conflicts (taking the server's copy with a notice, re-creating when the server has none, no
    notice for identical creates), and refused writes being dropped (with the account-full notice
    for `quota`);
  - reads that must not undo local edits, including one the watcher has not seen;
  - a read with the same answer as the last redrawing nothing, and a press writing out only its own
    tracker;
  - other tabs' cache and outbox writes (a cache adopted, never written back, even from older
    code), stop and forget, the old keys never written, `diff` and
    `normaliseState`;
  - the older caches and outboxes moved at sign-in, the newer winning, a `-v4` one moved as it
    is with nothing lifted (K90), and a tab from before
    the solid and hatch drawings unable to empty a `great-solid` day (K41);
  - `importFile`: queued writes first, then one server import and a read; offline, refused, a
    full account (`quota`), 401, and nobody signed in.
  - Today's highlight (K363, K373): sent in one settings write and cached, another device reading
    it, never sent before it is read when starting from an older tab's cache, an account's
    `todayFill` and `nameTitle` neither cached nor sent and kept by the server, and `diff` finding a
    changed pick and a first one.
  - `hold` and `release` (nothing sent or read while on hold, the stores kept, replies on their way
    ignored) and `rename` (the cache, outbox and runs moved to a kept demo's name);
  - Shade even weeks (K301): the switch sent in one settings write and cached, another device
    reading it, a switch never read from an older tab's cache never sent, and `diff` finding a
    changed or first pick.
- `src/lib/__tests__/problems.spec.ts`: the sentence for every sign-in, sign-up, link and sign-out refusal,
  including the minutes left on a lockout.
- `src/lib/__tests__/legacy.spec.ts`: reading the keys from before accounts (v2, the v1 migration,
  the accent and daily pick but never the theme, broken JSON, nothing worth offering).
- `src/components/__tests__/ImportPrompt.spec.ts`: the first-login prompt through the app: what it
  offers, Add (merged on the fake server, shown, remembered), Not mine, Later, offline, refused and
  over-quota imports, an account that already holds everything, a browser with no earlier log, waiting for
  the account's state, and per-user answers.
- `src/lib/__tests__/ask.spec.ts`: the Ask page's words: when asking opens again (a time today or
  tomorrow from `Retry-After`, or within a day), the unsynced-changes note in words, a kept turn as
  the Transcript draws it, and the history list's well-formed items.
- `src/stores/__tests__/ask.spec.ts`: the Ask store against the fake API: the questions left and
  the history, a question with the local date streamed and then listed, a blank or second
  question ignored, this device's changes sent first (F11), one draw per animation frame, Stop, a
  stream that ends without `done` or `error`, a refusal's text dropped, a full account, 429, 503
  `ask-off`, a deleted conversation's 404, opening and deleting conversations and why a delete
  failed, offline, Try again, an ended session, and everything forgotten on sign-out or another
  user.
- `src/stores/__tests__/syncLostReply.spec.ts`: a write saved on the server whose reply was lost (K445): the next
  edit goes again with no notice, for a plan, details and a tracker, and a real conflict still takes the
  server's copy.
- `src/stores/__tests__/syncStorageFull.spec.ts`: edits made while the browser's storage is full or blocked (K447):
  sent from memory, kept from the next read, and said to be unsaved.
- `src/stores/__tests__/syncNewestOld.spec.ts`: edits made offline under the storage version before this one,
  whatever its number, moved and sent.
- `src/lib/__tests__/fingerprint.spec.ts`: a value's short fingerprint: the same for the same value, and different
  for each of many.
- `src/styles/__tests__/designSystem.spec.ts`: the design-system gate requires every component that has a card.
- `src/composables/__tests__/carry.spec.ts`: a press on a grip follows the finger that made it, and no other.
- `src/stores/__tests__/session.spec.ts`: sign-in from a remembered user (online, offline, ended), a
  still-valid cookie, switching user, every login refusal, invite links, sign-out forgetting the
  device's data, and sign-out refused offline. For a demo: starting it, a remembered guest known
  before the server answers, the options saying whether it is on, an ended demo forgotten on the
  device (at once, on a reload, and leaving another tab's newer session alone), the ended line
  cleared by the next sign-in, a guest's sign-out deleting it, and keeping: refused while changes
  are unsent, the data moving to the email's name, the week staying on screen, a refusal carrying
  on as the guest, and another tab following or signing out meanwhile.
- `src/components/__tests__/Ask.spec.ts`: the Ask page in the mounted app: the sidebar's Ask
  only while the API says Ask is on, in the tracker's group, or Today's (K441), `#/ask` falling back to the week while it is off or unknown,
  focus in and out (back on Menu), signing out on it, the empty page with and without goals, the box named "Ask"
  with nothing beside it and the intro at 72ch (K83), Document with no switch, and with `viewSwitch` (K401) the View switch (Document first, Conversation
  remembered per device, an unknown stored value falling back; K84), an answer streamed
  and counted, Return sending (Shift+Return a new line, an input method's Return its own, nothing
  while an answer is written), Stop, a failed answer and Try again, the cap, offline, unsynced
  changes, a full account, and the history panel: grouped by Today, Last week and Earlier,
  deleting one or all after asking with focus kept in place, a failed delete, the strip the
  device remembers, and the drawer on a phone.
- `src/components/__tests__/SettingsAsk.spec.ts`: Settings' tabs (Appearance, Daily goal, Your
  data, Connections; no goals and no Sign out on any, K107, K119), each test opening its tab by
  address; Labs' Names under the icons (K336), turned on, showing the band's Menu's name, and off,
  Menu an icon alone named for a screen reader; Labs' Today's highlight (K363) after Names under
  the icons, None, filled swatches, no Fill today's name and no Tracker name as the title (K373),
  saving under `todayBorder` with no `todayFill`, a reload keeping it, and an account's saved
  `todayFill` left unread, unsent and kept by the server; Labs' Recommended days (K416) after it,
  Violet until picked, a pick saved and set on the root; Daily goal, on by default, unknown until read
  (K85); turned off it saves with the account, hides both steppers and every met day (exercises and
  foods), and back on the numbers return; an off read from the account goes with the next settings
  write. Week view (K243) saves with the account. Shade even weeks (K301) is a Switch under
  Appearance, off by default, with its hint; turned on it saves with the account and survives a
  reload, and an on in the cache shows while the server is out of reach. Labs' Interface size (K410)
  is first, at 100%; each press shows at once and the page resizes 600ms after the last, in one write;
  closing Settings applies a press still waiting, unless the account has changed. Labs' Scrolling
  (K500) has Sensitive chosen, saves a pick as the wheel's clicks, and shows an older count as the nearer choice. Labs' Width of Today
  (K440) has 75% chosen, with its hint, and sends nothing until a press; a pick is saved. So does Columns of Today (K509), with One. Then Export and Import with Ask's history (the server's conversations in the file, none
  or offline, goals or limits that fill empty ones, conversations already here left out of the
  count).
- `src/components/__tests__/Profile.spec.ts`: the Profile page at `#/profile` (K106): its sections,
  labels and hints, and the way back: × on a laptop, where Profile is a dialog (K339), the way back named by the tracker on a phone, and focus back on Menu (K373). Your goals and Your limits (K107):
  one save per pause in typing, at once on leaving the box or closing the page, nothing kept of a
  draft another tab signed out under, a note saved elsewhere never over a draft, closed until the
  saved note is known, a new account, and on a new account the other box still open once one note
  is saved. Profile in the sidebar (K369): its last item, with who is signed in, opening the page;
  Sign out on the page only, at once, asking first with unsent changes (focus back on Sign out
  after Cancel), and a refusal offline said under the button, which can try again.
- `src/components/__tests__/Connections.spec.ts`, `Connect.spec.ts` and
  `src/lib/__tests__/connections.spec.ts`: Settings › Connections, opened at
  `#/settings/connections`, the last tab (the address and Copy, the Apps
  and Tokens lists, the New banner, creating a token and showing it once, Remove after a
  confirm, the caps and the refusals), the consent screen at `#/connect/<id>` (signed in and
  out, Read only chosen, a wrong password, the lockout, an expired link, Deny) and the calls and
  wording behind them, all against the fake API.
- `src/components/__tests__/App.spec.ts`: the mounted app in jsdom. Covers rendering, the today
  column, stepping a cell through its marks with `aria-pressed` (a food only on and off), the goal stepper and its bounds,
  navigation, confirm-before-remove on the item's page outside Edit plan too (K120), print from the sidebar's Print…, the visibility and one-minute clock refresh, another
  tab's writes to the cache, Add opening the new item page over Edit plan and coming back with focus on Menu (K104, K369), the week band fixed above the screens, its h1 the week for a screen reader and the tracker on show's name on screen (K88, K373), the Settings page (the hash, focus on arrival and on the way back; no Ink setting, and a saved accent kept as it is; its tabs, K119: the order, only the open tab's section, each tab's address opening it, choosing a tab replacing the address so a reload keeps it, the address followed from tab to tab, focus back on Menu from any tab (K373), and a tab Settings doesn't have opening the week), and the
  theme: the `dark` class following the OS (with a stubbed `matchMedia`), the theme control and
  its persistence. Also adding an exercise with sets from the new item page, Edit plan's rows with
  no Stepper and no Edit button (K104), its bar Menu, the name and the green Save with the
  sidebar holding Add, Delete tracker and Finish editing (K369 to K371), normal mode hiding every editing control, export (with
  `URL.createObjectURL` stubbed) and import through the file input (summary, confirm, cancel,
  errors), Edit plan's daily targets (in each grid's corner on a laptop, K350, reading "per day",
  1–8, synced), and no Copy plan button (K58). Also an item's page: each name a link in both grids and
  Edit plan, the page with no bar and focus on its name, Back through history or replacing an
  address with focus on the name again, an address naming no item, an old address showing the
  closest plan holding the item (K196: the closest earlier, else the earliest later), waiting for the data, signing out on the page, another tab removing the item, and a
  note, a field or a plan change typed there showing on the week, and a food's goal set lower
  there. Tests that
  edit the plan mount with `mountConfig()`, which turns config mode on. Queries that would also
  match the diet grid scope to `[data-testid="exercise-grid"]`; the rest rely on exercise-only
  labels. Every mount is signed in as alice through
  `signedIn()`.
- `src/components/__tests__/Auth.spec.ts`: the sign-in form and its messages, an ended session, a
  double submit, creating an account (the link from sign-in, signing in by email, matching
  passwords, each refusal on its field or the form, offline, a double submit, back to sign in, and
  `#/signup` while signed in), invite and reset links (matching passwords, the length rule, expired links, a link
  pasted into a running tab), sign-out on the Profile page (with unsynced changes, and refused offline), and the sync
  status messages and triggers (loading, offline with and without a copy, retry, the conflict
  notice, focus, visibility and the minute tick). For the demo: Try the demo under the form (shown
  only where the API makes demos, offline refusal, starting once), the ended-demo line, and a
  member's ended session and sign-out question left as they were.
- `src/components/__tests__/Demo.spec.ts`: the visitor demo in the mounted app: the notice (local
  end time, never for a member), the keep dialog (opening from the notice, keeping, focus to the
  page's title, the busy label, a taken email, the length and matching rules, offline, unsent
  changes, Cancel and Close returning focus, starting afresh) and signing out of a demo ("End the
  demo?", Cancel, End demo, with changes waiting, a failure keeping the question open, and
  Profile saying "demo account").
- `src/components/ui/__tests__/DemoNotice.spec.ts`: the DemoNotice card (K217): the line's words,
  Keep this account as a button that looks like a TextLink, its event, and no live region.
- `src/components/__tests__/Planner.spec.ts`: the planner on the design system's marks, in the
  mounted app: a day that meets the daily pick (its name in pen, underlined, and its words, K30, K60),
  today (full-date names with "today", `aria-current`, no band, K36), rows with no goal or total
  (K33), Edit plan's rows (the week's columns: only the name in the
  name cell, K104, and no Remove, K120; stable row height), the keyboard (one tab stop per grid,
  arrows, the skip link, the arrows between the screens, the name as its cell's one control in Edit plan), an
  item's note on its own line, parked behind its cell and, from a row at the first week, the same on every week (K43, K194), and headings
  and print attributes. The layouts themselves (filling, folding, the out-of-sight navbar) depend on media
  queries jsdom doesn't apply, so the e2e suite covers them.
- `src/components/__tests__/TrackerRow.spec.ts`: one row on its own: a note's popover opening with
  the note rendered and its link opening a new tab, no note line without a note or with an empty
  one (K43), a long note kept to one line in the row and whole in a panel that scrolls, and no
  Remove cell (K120); no cell flagged for today (`data-today`), nor an unplanned day's or a
  paused stretch's, which places no share of today either: only the day name is highlighted
  (K363), and today's DayMark keeps its own flag.
- `src/components/__tests__/TrackerGrid.spec.ts`: one grid on its own: the names and the seven days
  with no Remove column or header (K120), and a day's press emitted as the item, the day and the
  press: `add`, `back` (Backspace) or `empty` (Delete) (K201); today's heading and the sideways grid's
  copy of the names flagged, and no row's cell, nothing in an empty tracker's row and nothing in a
  group's cells, folded or open (K363).
- `src/components/__tests__/NameTitle.spec.ts`: the tracker's name as the title (K350), with its colour's
  line under it while it has one (K434), everyone's
  header since K373, in the mounted app: the band names the tracker on show after Menu, centred
  between equal ends (each keeping its own least width, K358) with nothing at the right one and
  View current week after the name, the dots under it in order with its own filled, pressed only
  with a mouse, down the margin folded, and gone in Edit plan and on a short screen (K443), the week kept as its h1 for a screen reader, and on a
  programme tracker Edit programme in the sidebar, with no Add until its run is known (K511, K512); the screen's title line goes but on a short
  screen, its h2 kept, no title field and no arrow back, Edit plan's daily target in the grid's
  corner on a laptop and on a short line of its own folded; on a short screen (K374) each line
  Menu alone, the name and the week, the bar holding only the week, and a line's Menu opening the
  sidebar for its tracker, a column a group; Edit plan's bar starts with Menu and the name as its
  field, centred in the gap (K370), and ends with the green Save (K371, K377; no week arrows), renames
  the tracker on show (an empty name waits with a message), keeps the tracker it names while its
  field has focus, has no groups on the week or in Edit plan (K369), and plays no motion;
  `fitBandName` keeping the title's size, dropping just enough, stopping at the section title's
  size, and measuring nothing for a name out of sight; the sidebar (K369, K372): a dialog with the
  tracker's items under its name, Manage trackers, then You at the foot, each key on its item (M and
  Q on Menu; A, E, C, T, R, D, S and P; none on Print…), M and Q opening and closing it but not while typing or
  with a modifier, focus back where it was, E, A, P, T and S closing it and doing their work, Escape
  only closing it, D asking to remove the tracker on show and ? listing the shortcuts, with the
  sidebar open or not (K383), Ask in the first group with no tracker and the group's place without it (K441), Ask left out while the API doesn't answer and Progress on a tracker without one, Edit
  tracker (Finish editing in Edit plan), and each item's page.
- `src/lib/__tests__/nameSlide.spec.ts`: the name's slide (K370): from the old centre to the new,
  240ms, and nothing under reduced motion, for a move under half a pixel, out of sight or where
  the browser can't animate.
- `src/components/__tests__/PlanFields.spec.ts`: the plan's numbers (K406, K348): on a wider page a
  box each, its `<label for>` over it (`data-slot="plan-boxes"`); on a narrow page
  rows, each a label tied to its box (an exercise's Sets, its amount, whose label follows Measure,
  and Times a week; cardio's Time with "min" and Distance with "km", "Add" when empty, the names
  keeping the unit), a food's or a habit's goal as a sentence after Measure, its boxes named and its
  unit's message tied to it (K428), a run greying the Sets and amount rows at 40%, a typed
  number saving on leaving (K259), a press on a box's edge or unit putting the cursor in it, and In
  kg's box shrinking to 64px rather than leave its line (K329); a wide page keeping the table, each
  box named by its heading.
- `src/components/__tests__/ItemPage.spec.ts`: the item page on its own: the type and focus on the
  name, with no link back (the modal's × is the way back, K313) and Escape in a name with nothing
  to put back asking the modal to close, but not while it puts a name back (K262); layout A's
  sections in order, each labelled by its heading (K65), Delete in the foot with no heading
  (K331, K332), in two columns on a laptop and one folded (K327, `matchMedia` stubbed: an empty column
  left out, Delete staying in the foot with the plan hidden), the look as
  `data-section-look` from the store (K326), Measure, Sides and Weight beside their labels and the
  read-only lists as label and value (K321), notes (formatted and
  editable where they stand, K254, saving markdown when they lose focus or the page goes, K259,
  "Add notes" with none, no hint, K262, K264, read-only
  for an item not in the week, the count from 19,000, over 20,000 and over 32 KB, the server's copy
  arriving while editing), details (the type's fields, plain with their hints, Muscle groups, saved
  when left, the 500 limit, the Link's "Open … in a new
  tab", printing filled fields), this week's plan (a box for each number, its label over it, K406; the kg box with
  "kg" in it, K329; Seconds and Steps headings; each change applied as it is left or pressed, a number that
  isn't valid, whole numbers and Times a week typed 0 to 7, K269, the Weight switch, K268, another week, a food's goal, a cardio item's Minutes and Distance in km with their limits,
  K90, a mobility item's fields without Weight, K126), an item not in the week (its closest plan, read-only), the name as its field and Delete
  (K120, K257: the TitleField in the <h1> with nothing beside it, K261, with Edit plan on and off, saving on Enter
  and on a click away for every type, a pasted line break run into a space, Escape putting the
  old name back, "Enter a name." for an empty name on Enter and the old name back on a click
  away, a rename from elsewhere, and
  Delete outside Edit plan too, asking first, going back to the week, and doing nothing when the
  week changes while it asks),
  recent weeks, the Work legend beside its heading and a 158px chart under the fields, and
  arranging (K66, K334: on a laptop the tiles in two columns, each with a grip, its heading and
  Show, the content inert; folded one column; Show and a hidden tile; the keyboard's carry with
  each step's words and its save, Escape putting it back, a focus that leaves putting it down,
  "No sections in this column.", every section hidden), and the plan as rows under 440px of
  content and the table from 440px, nothing measured yet keeping the table, for a new cardio item
  too, and measuring stopping on leaving (K348).
- `src/components/__tests__/ItemPageNew.spec.ts`: the item page for a new item (K104, K259,
  K260): the item page's head with no Back, Add or Cancel, an empty name where the title goes, with
  "Name" in it (K258), no line under the name (K324), every row with Recent weeks empty and no
  Delete, Notes with "Add notes" (K262), one set of one rep three times a week and Bodyweight, the
  type's arrangement with the plan always shown, another week's heading; Enter or a click
  away from a name adding the item with the plan, notes and details typed before it, a press on Save
  that ends in no click too (K389), the page
  becoming the item's at its address, each field then saving as it is left; nothing added without
  a name or on Escape; a number with an error going in as the kind's start and kept to fix, notes
  or a detail too long kept unsaved; a timed, each-side, steps, run, mobility, cardio and food item.
- `src/components/__tests__/RecentWeeks.spec.ts`: the list labelled by its heading, newest first,
  "This week" and the dates read aloud, the marks as pictures hidden from a screen reader, each line
  as one sentence, a counted day's number at three quarters of the box and "Monday (2 of 3 sets)"
  aloud (K199), the count against the goal with a met week in pen and underlined, and the line
  over the list.
- `src/components/__tests__/Email.spec.ts`: Forgot your password? (offered only when the planner
  sends email, the same words whatever the answer, a malformed email, one request however often
  it's pressed) and confirming an email (the banner, Send it again, the banner still saying so on another
  screen, too soon, already confirmed,
  the link while signed in).
- `src/components/__tests__/PlannerScreen.spec.ts`: the planner's screens in the mounted app
  (K24–K27, K82, K99, K109, K113, K114, K292–K295): the `planner-screens` class, and Edit plan's sticky bar with its
  `edit-screens` class, screens at least the window less the bar, the arrows and `--bar-height`
  (the way on at the screen's foot, no Add or Delete tracker at a title line's end or in the bar,
  K369), no top-edge strip,
  the bar led by the week in `title-1` with no wordmark and "View current week" after its next-week arrow (K130),
  no action and no Save in the bar on the week, the keyboard's hidden "Edit tracker" ("Save" in Edit
  plan) after "Skip to today", and Edit plan's own Save the bar's green one (K371, K377); the week's keys
  (E in and out, Esc out of full screen and then Edit plan, F, P opening Programmes and printing
  nothing (K178), S, the sidebar's items naming A, E, P and S, C opening Ask only while it is offered (K383), ← and → moving the week on the week
  and in Edit plan but left to a grid's cells and a SegmentedControl (K133), and none in a field,
  with a modifier, repeating or under a dialog; K91; A opening the new item page of the tracker on
  show in both modes, "New food" on a food tracker, a programme's overview with the Add activity form open (K511), and on a short
  screen adding to the screen showing most, K318,
  K346), B back (K105) and L Settings on Labs (K396) on every page, H to the Today screen and out of Edit plan, M's sidebar on another page, and T and S there while the week's own keys do nothing (K398, K399); Menu at the band's left end (key M, at
  the week's size, in ink-secondary, before the name, on the screens only) opening the sidebar,
  whose Edit tracker opens Edit plan with the bar's own Menu, the name as its field and the green Save
  (`save` variant, key E), the item then reading Finish editing, and Save closing it, focus moving
  from Menu to Menu (K369, K371); no line along the window's top in Edit plan (K314); a pointer
  held a second, by mouse or finger, and a mouse's double-click on empty space opening nothing, on
  the screens or in Edit plan, and no handle drawn anywhere (K292); on a short screen every
  tracker's line starting with Menu, which opens the sidebar for its tracker, with no gear, + or
  Work, and in Edit plan each line ending with its week, which brings the bar down, and the green
  Save, which leaves Edit plan (K295, K374); the first tracker's line repeating the bar's title for
  the eye (K285); Escape taking focus out of the floating bar, and the four arrows between the
  three screens, named for where they go and each sprinting to its screen (K42, K90).
- `src/components/__tests__/TodayScreen.spec.ts`: the Today screen in the mounted app (K432, K433):
  first of the screens, its two lists by tracker with each plan in words, Planned's heading for a screen
  reader alone (K508), two columns asked for from four planned (K509), a mark made here showing
  in the tracker and the other way round, the same names as the tracker's marks, the
  lists the same with no recommended colour, nothing planned, days too few for the goal (K478), a rest day, midnight; gone in another
  week, in Edit plan and with no tracker; the messages moving with it; no tracker's group, A or D,
  and E opening the first tracker; H from another week and Edit plan; and the way back named Today
  or the tracker left.
- `src/components/__tests__/TrackerSection.spec.ts`: one TrackerSection per tracker in the
  mounted app (K123): the first three in order with their heading ids (`tracker-<id>-heading`),
  grids (`<id>-grid`), arrows (`to-<id>`, `back-to-<id>`) and kinds; four trackers, a new one
  last; adding items by kind (each kind's Add words and daily target, the new item page), and the
  A key opening the add page with focus back on Edit plan's Menu (K318, K369); a short screen's
  title renaming the tracker in Edit plan (K308: plain text outside Edit plan, a TitleField with no
  pen in it, and left to Edit plan's bar off a short screen; Enter or a click away saves the
  trimmed name, a long one cut, an unchanged one left alone; an empty name waits with a message on
  Enter and a click away puts the old one back; a rename from elsewhere followed while the draft
  is untouched; the plain title again when Edit plan closes); the sidebar's Add and Progress for
  the tracker on show, following it to the next screen, a food tracker with Add and no Progress,
  back from the new item page and the Work page with focus on the band's Menu and the page on that
  tracker, nothing under the last row on a press there, and no Work link left on the title line
  (K289, K369, K373); the sidebar's Delete tracker, named for the tracker on show, last in
  Manage trackers and following it to the next screen, the bar and the title line
  holding none, and only New tracker while no tracker is on show (K316, K369); on a phone's strip, a
  tracker made since the weeks on show keeping its rows with no Add, and a row's words read from
  those weeks (K389); a removed tracker with no screen this week and one in the weeks it had, and
  the arrows reaching those weeks with every tracker removed (K510); Delete tracker
  (K122: asking first, Cancel keeping it with focus on Menu, gone from this week and the weeks
  after, the week before keeping it with its marks, the page resting on the tracker before when
  the last goes, focus on Menu each time, and nothing ended when the week changes while it asks);
  the skip link going to the first screen, Today; New tracker (K124, K125, K322, K369: the first item of
  the sidebar's Manage trackers group on the week and in Edit plan, a link to `#/new-tracker` drawing
  Lucide's `layers-plus` and not a bare + (K362); a modal over Edit plan titled "New tracker", the
  trackers list with each tracker's kind and size, a programme's run as "a programme, week 3 of
  12", the new tile following the name and kind, Cancel and Add tracker in the foot; the
  registry's kinds with their lines, Mobility included, a name asked for, the cap, adding last
  from the week on screen with focus on Menu and the bar naming the new tracker, one tracker for
  two presses, and Cancel and Escape adding nothing, focus on Menu); and a short screen's title
  line (K284, K374): Menu, the name and, on the first line, the week, Menu opening the sidebar for
  its tracker; in Edit plan each line ending with its week, which brings the bar down, and the
  green Save, focus on the line's Menu when Save leaves Edit plan with focus on it; the daily target
  right after the title, held between 1 and 8, and none on a kind without one; and the line's
  sidebar deleting the tracker, asking first, focus back on that Menu after Cancel.

`vitest.config.ts` sets coverage thresholds (90% lines, functions, statements and branches, since
2026-12-11; they were 100, 100, 99 and 98), so `npm run test:coverage` and CI fail when coverage drops below them. Coverage covers
`src/` except `src/main.ts`, the tests themselves and `src/styleguide/`, which never ships and which the
browser suite covers. The
copied shadcn-vue source in `src/components/ui/` counts like any other code.

Every test that depends on the date pins the clock with `vi.useFakeTimers({ toFake: ['Date'] })`
(the minute-tick test also fakes `setInterval`), and all tests build dates with local-time
constructors, so they pass in any timezone. The browser checks are in §3.3.
