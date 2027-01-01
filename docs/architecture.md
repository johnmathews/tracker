# Architecture

> Purpose
>
> How the planner is put together: the component tree, the Pinia stores, how data syncs with the
> API and what stays in `localStorage`, the decisions that depart from the design prototype, how
> the design system reaches the screen, and how programmes are built on trackers.

## 1. Overview

A Vue 3 SPA with accounts. The API service in `api/` ([api.md](api.md)) holds each user's data, and
the app syncs with it through the same origin (§7). Three Pinia stores hold what the app shows:
`planner` (the visible week, the mode, the mark set and the settings), `trackers` (the account's
trackers and, per tracker, its plans and log, which take their week from `planner`; K123) and
`details` (each item's notes and fields, by tracker, item and week, §3). Two more run the
account: `session` (who is signed in, and whether the API sends email and answers questions) and
`sync` (the per-user cache, the outbox of unsent writes, and reads). A sixth, `ask`, holds the Ask
page's conversation and history (§3), read through `request` and `stream` in `src/lib/api.ts`;
`src/lib/ask.ts` holds the page's words. A seventh, `programmes`, holds the programme library and
each programme run the page or the overview has read; `src/lib/programmes.ts` holds its types and
wording, and `sync` carries the server's `today` and the account's `runs` (§8). Every tracker tracks the same thing, a mark per day
against a weekly goal, through the pure helpers in `src/lib/tracker.ts`.

**Tracker kinds.** `src/lib/trackerTypes.ts` is the registry of tracker kinds: `strength` (the
old `exercise` type, K123), `cardio`, `food`, `mobility` (K126) and `habit` (sleep, reading and the like, K426). A kind is code; a tracker is data, each account's
own (`src/lib/trackers.ts`, below). A tracker's id is the stored name, in URLs, the database, the
cache and the outbox, where the API's paths still call it `section`. The first three trackers keep
the old section names as their ids: `SECTIONS` maps `exercise`, `cardio` and `diet` to their kinds,
and `FIRST_NAMES` names them Strength, Cardio and Food. Each kind gives:

- its name on the new tracker page's Kind control and the two lines under it (`label`,
  `settings`: "Strength", "Log sets, reps, steps, time, runs and weight."; K128, K238, K239), the label of one item and of several (`itemLabel`, `itemsLabel`: "Exercise",
  "Exercises", as in "Exercises a day"), and the Add button's words (`addLabel`: "Add exercise",
  "Add cardio", "Add food", "Add habit", and "Add exercise" again for mobility, K140), which start the week's
  Add's accessible name and an empty tracker's Add, the week's Add itself being named "Add"
  (K368);
- the plan fields an item has (`plan`: an exercise's for strength and mobility, cardio's, or a
  food's for food and habits) and whether an exercise's plan has a weight (`weighted`: strength only);
- whether only a green day counts towards its goals (`greatOnly`: food and habits, K425; `markCounts`
  in `src/lib/tracker.ts` reads it, as the API's `mark_counts` does);
- the marks a press steps through in each mark set (§6.2), and the sets a press counts on a
  strength or mobility item with 1 or more (`countedSets`, `nextCount`, K198, K207; the API's
  `counted_sets` is held to the same cases by `fixtures/counted-sets.json`), or a count's `perDay`
  on a food or a habit (K424, `fixtures/measures.json`);
- the chips beside a name in the week's rows (`exerciseDetails` lives here, and `planner.ts` re-exports it;
  `cardioDetails` gives a cardio item's time, then its distance: "30 min", "5 km"; `foodDetails` a count's target: "5 cups a day");
- the item page's fields, by key, label and the hint an empty one shows (strength and mobility:
  Equipment, Muscle groups under the key `works` (K263), Link; cardio: Route, Link; food: A serving,
  Examples; habit: Link);
- the daily target a new tracker of the kind starts with (`dailyTarget`: 3 for strength and
  mobility, none for cardio, 2 for food and habits), the setting the first tracker of the kind keeps it in
  step with (`pickKey`: none for cardio, mobility and habits), and a new item's goal;
- the normaliser its plan items go through (`normalise`; `normaliseMobility` is an exercise's
  without the weight).

`api/src/tracker_api/types.py` holds the same registry, and `fixtures/types/registry.json` keeps
the two in step: `trackerTypes.spec.ts` and `test_types.py` both read it. `defaultItems` gives the
items a tracker with no plan shows: today's default exercises and foods, on the `exercise` and
`diet` trackers only; every other tracker starts empty.

**Trackers** (K123, the spec `docs/specs/2026-11-14-account-trackers.md`). `src/lib/trackers.ts`
holds a tracker's shape, `{id, name, kind, position, dailyTarget, startWeek, endWeek, colour?}` (`Tracker`
adds the `rev`), and its rules, as the API's: `normaliseTracker` and `normaliseTrackers` (a URL-safe
id, a kind the registry has, the first three ids their own kind, a name of 1 to 60 characters, a
position from 0 to 10,000, a daily target of 1 to 8 or none), `showsIn` (a tracker shows in week W
when `startWeek <= W` or it has none, and `endWeek > W` or it has none), `inOrder` (by position,
then id), `isLive` (not gone by a week, a programme's end to come included), `nextPosition`,
`arrangedPositions` (the positions for a new order, K431) and `firstTrackers`, the three as the API's
migration made them. `colour` is one of `TRACKER_COLOURS`, or left out for none (K434): anything else
is dropped. `trackerTint` gives its token, `var(--tracker-<colour>)`. An element that shows the colour
sets it as `--tracker` and paints with `bg-tracker`, `border-tracker` or the class `tint-line`
(`main.css`), the line under the name in the band, Edit plan's bar and a short screen's title line.

**The item page.** `src/lib/routes.ts` reads and writes the item page's address,
`#/item/<tracker>/<id>`, and a new item's, `#/new/<tracker>` (the same page, K259); both open in the PageDialog over the page they were opened from (K313, K319: `isPanelHash`, and `markPanelOver` and `panelOver`, which note that page's address on the dialog's history entry under the marker `trackerPanelOver`); it checks their shape only, and
App checks the tracker against the loaded trackers once sync has loaded. `NEW_TRACKER_HREF`
(`#/new-tracker`, K124) is New tracker's address, and `CUSTOMISE_TRACKERS_HREF` (`#/customise-trackers`, K431; the old address `#/arrange-trackers` still opens it, K442) Customise trackers': in the PageDialog on a laptop, which App decides (K322), and a page of its own folded. It does the pages' Back (`backToWeek`, and `leaveForWeek`, which also closes the dialog: back through history when opened from the week, else the entry becomes the week) and the Link field's site (`webHost`).
It also holds the Settings tabs' addresses (K119): `SETTINGS_TABS`, `settingsHref` and
`parseSettingsHash`, which reads `#/settings` as the first tab and returns null for a tab Settings
doesn't have. `HOME_HREF` (`#/home`, K399) is Home's address: App writes the week's own in its place
at once, and rests the week on its Today screen (K432). `PROFILE_HREF` and `isProfileHash` are Profile's address. On a laptop App opens
Settings and Profile in the PageDialog over the page they were opened from (K339; an activity's has
no × on a laptop, `closeFoldedOnly`, K404, unless the page has no Save and asks for it back with the injected `keepClose`), with the same
`markPanelOver` and `panelOver` as an item's page. `workHref` and `parseWorkHash` write and read a plain tracker's Work page,
`#/work/<tracker>` (K289, K291); App sends a food, programme or unknown tracker's address back to
the week.
`src/lib/history.ts` gives an item's recent weeks (`itemHistory`, which takes the tracker's `counts`
and gives a week with a counted day its `counts` and the item's `sets` on each day, from the week's
own day values, K199) and the plan closest to a week
that holds it (`latestPlanWith`), from the log and the plans. `src/composables/itemSource.ts`
reads a tracker's plans, log and goal action from the trackers store, for the page and for the route that
checks the item exists.

**The item page's sections** (K66, P29). `src/lib/itemSections.ts` holds which of the page's
sections (`plan`, `group`, `notes`, `details`, `history`) each type's pages show, and in what order:
`{order, hidden}` per type id, every key once in `order`, `hidden` a subset in the default order.
The default order is `plan`, `group`, `notes`, `details`, `history` (K104 put the plan first; K408
added Group). `normaliseItemSections` drops unknown, repeated and non-string keys, puts each missing
one back before the next default-order key that is present (last when none is), so an arrangement
saved before Group gets it just before Notes, drops a type the registry lacks, and leaves out a type
with the default arrangement. `leaveOut(a, key)` and `putBack(next, before, key)` hand a page an
arrangement without a section it doesn't draw and restore that section, at its old place, to what
the page saves (ItemPage and Group, below). `api/src/tracker_api/item_sections.py` normalises the same way, and
`fixtures/item-sections/normalise.json` keeps the two in step (`itemSections.spec.ts`,
`test_item_sections.py`). The arrangement is the settings field `itemSections` (§3), so it syncs
and exports with the account.

`src/lib/words.ts` writes
small counts as words: `numberWord` ("two", or "Two" to open a sentence, figures from 11 up) and
`countOf` ("one change", "two changes"). `src/lib/plans.ts` decides which week's plan a week
shows; `src/lib/dates.ts` holds the week maths (Monday of a week, `YYYY-MM-DD` keys and back,
labels, `DAY_NAMES`); `src/lib/theme.ts` holds the theme names and `isDark`; `src/lib/presses.ts`
(`pressHandlers`, K201) tells a day box's press, long press and triple press apart, and its keys;
`src/lib/pressAnimation.ts` holds the press animations, when a press plays one
(`animationPen`) and Random's shuffled deck (`shuffledDeck`, `nextPressAnimation`, and `resetRandomDeck` for tests; K204, K208). `src/lib/editBarMotion.ts` (`playEditBarMotion`, K210) eases the bar and the page in and out as Edit plan opens and closes; App.vue plays it once the new layout is in, and `useScreenSprint` waits for it (`pageEasing`). The planner's screens
(§6.6) use `src/lib/screens.ts` (a section's screen classes), `useScreenSprint`
(`src/composables/screenSprint.ts`, never resting across two screens), `useBarEscape`
(`src/composables/barReveal.ts`, Escape out of the floating navbar, with the bar's id and
`barDown`), `useTrackerLinks` (`src/composables/trackerLinks.ts`, a tracker's Work and Add, which
the sidebar, Edit plan's line and an empty tracker show, K296, K373), `useTrackerOnShow`
(`src/composables/trackerOnShow.ts`, the tracker on show that the sidebar and Edit plan's bar act
on, K316), `fitBandName`
(`src/composables/bandName.ts`, the band's name sized to fit its room, K350),
`useKeyboardViewport` (`src/composables/useKeyboardViewport.ts`, the part of the screen a dialog
sits in with the keyboard up, K355), `useDeleteTracker`
(`src/composables/deleteTracker.ts`, Delete tracker asked first, K122), `useTightList` (`src/composables/tightList.ts`, a list taller than the
window marked `data-tight`, K303) and `useFullscreen`
(`src/composables/fullscreen.ts`, the browser's full screen). The Profile page and the bar's profile
menu share `useSignOut` (`src/composables/signOut.ts`: sign out at once, or ask first while changes
are unsent; a visitor demo always asks "End the demo?", with the verb "End demo", since signing out
deletes it). `src/composables/keepAccount.ts` holds the `OPEN_KEEP_ACCOUNT` injection key, which
App.vue provides so that DemoStatus's link opens the keep dialog. The Profile page's two notes
share `useNoteDraft` (`src/composables/noteDraft.ts`:
a draft saved when typing pauses for 600 ms or the box loses focus, editable only once the note is
known).

The large files that held several jobs are split by job (moving code only); each keeps its name:

- **`App.vue`** picks the screen. `src/composables/` holds the rest: `linkScreens.ts` (the screens a
  link opens), `accountLook.ts` (the account's look on `<html>`), `staysOnShow.ts` (the tracker on
  show staying put as the page changes), `syncTriggers.ts` (when to sync) and `appKeys.ts` (the
  shortcuts).
- **`ItemPage.vue`** takes its plan's fields from `planForm.ts` and its days from `planDays.ts`.
- **`SettingsPage.vue`** holds the tabs. Its long ones are in `src/components/settings/`:
  SettingsAppearance, SettingsData (with `dataFile.ts`, export and import) and SettingsLabs. An
  import waiting for its answer stays while another tab is open.
- **`ProgrammesPage.vue`** holds the tabs and the library's rows. `src/components/programmes/` holds
  StartProgramme (with `programmeStart.ts`), AddProgramme (with `programmeAdd.ts`) and OrderTab (with
  `orderArrange.ts` for moving a place, and `src/lib/orderRows.ts` for its rows).
  `referenceLibrary.ts` is the shared library and `programmeLanding.ts` a new row coming into sight.
- **`src/stores/sync.ts`** sends, reads and settles conflicts. `src/lib/` holds what it stands on:
  `syncFormat.ts` (what is kept on the device, by version), `syncOps.ts` (the changes to send, and
  finding them), `outbox.ts` (`createOutbox`, the queue in storage), `syncUpgrade.ts` (older versions'
  caches and queues moved to today's) and `syncNotices.ts` (what it says when a change isn't kept).
- **The account's settings** are in one table, `PICKS` in `src/lib/accountSettings.ts`: which values
  each takes, and what shows until the account's is known. `src/stores/accountPicks.ts` makes the
  planner store's state and setters from it, and reading, sending, comparing and signing out follow
  it too. A new setting is a key in `PortableSettings` and a line in `PICKS`. In the API it is a key
  in `Portable` and a line in `SETTINGS` (`api/src/tracker_api/settings.py`), and a column added by a
  migration step. It also needs a line in `fixtures/settings.json`, which holds the two tables to
  each other.

What several screens share has one home:

- `src/lib/folded.ts`: `FOLDED` and `SHORT`, the two window sizes the code asks about. A test holds
  them to `main.css`.
- `src/composables/nameField.ts` (`useNameField`): a tracker's name being typed in Edit plan, on
  the bar's line and on a short screen's title lines.
- `src/composables/previewConfirm.ts` (`usePreviewConfirm`): a change to a run, previewed and then
  confirmed, in the ChangeSheet and the RunActionSheet.

The API has a second client besides the app: agents that connect over MCP (`mcp_server.py`). Their
tools read through `insights.py` and write through `edits.py`, so they follow the same rules as the
app. [api.md](api.md) §3.1 describes the endpoint and [mcp.md](mcp.md) how to connect an agent.

An agent signs in one of two ways. A personal token (`trk_…`) is created in Settings ›
Connections and sent as a header. Or claude.ai and Claude Code connect by URL with OAuth, which
the API serves itself in two modules: `oauth.py` holds the rules (clients, pending requests,
codes, connections, rotating refresh tokens, access tokens) and knows nothing about HTTP, and
`oauth_api.py` holds the routes ([api.md](api.md) §3.3). `mcp_server.py` checks a bearer token by
its prefix, so the same endpoint takes both. The one place the browser app meets OAuth is the
consent screen: Claude sends the person's browser to `/api/oauth/authorize`, which answers a 302
to the app at `#/connect/<id>` (`ConnectPage.vue`). The page approves or denies through the API
and then leaves for the address the API gives, Claude's callback. The app's calls, for that page and for
Settings › Connections, are in `src/lib/connections.ts`. The OAuth discovery documents
live outside `/api/` (`/.well-known/…`), so nginx and the Vite dev server forward those three
paths to the API as well ([deployment.md](deployment.md) §2).

Every screen is built from the primitives in `src/components/ui/` (§6.3), which follow the design
system's cards ([brand.md](brand.md)). `TrackerGrid` and `TrackerRow` (on the `DayMark`, `Chip`
and `Popover` primitives) take props, emit `toggle`, and serve every section. They are the same in
Edit plan: no Remove column (K120).
`TrackerGrid` runs the grid's keyboard model (`useGridNav`, §6.5) and links each name to its item's
page, the one place an item is renamed or removed. `TrackerSection` wires them to the trackers
store, one per tracker the week shows (K123), and its Add button opens the page for a new item (K104, K259).
On the week, Add and Work are the sidebar's Add exercise and Progress, for the tracker on show
(`AppSidebar`, K369, K373); on a short screen a title line's Menu opens it for that line's
tracker (K374). Both read `useTrackerLinks`, so they say the same: Work's address and name
(the Work page, or a programme tracker's overview named for its week; none for a food tracker),
Add's name, and the edit item's (`editWords`: "Edit programme" on a programme tracker, "Edit tracker" on
any other, K512, K519; these documents call the mode Edit plan on both). On a programme tracker Add is
"Add activity" until the run has ended: it sets the programmes store's `adding` and goes to the
overview, which reads and clears it as it mounts and opens the ChangeSheet on Add activity once the
run has loaded, unless something else is open over the page by then (`somethingOverThePage`), and
focus goes to the overview's own Add activity as the sheet closes (K511). A week with no rows has no worded Add on a programme. The blank space under a grid takes no press
(K297).
The item page, new item or not, draws the plan's controls with `PlanFields.vue`, which shows the
fields of the kind's `plan`, and an exercise's Weight only for a `weighted` kind. Measure offers
Reps, Time, Steps and Run (`MEASURE_OPTIONS` in `trackerTypes.ts`, K238, K239): Steps names the
amount "Steps", and a run disables Sets, the amount and Sides in place. A food or a habit has its
Measure (`LOG_OPTIONS`) and then its goal, a sentence with the boxes in it (K428), whose state is
`useMeasureForm`'s (`src/composables/measureForm.ts`). Every box is a `PlanBox.vue`. It takes an
exercise's field state and input cleaning through
`useExerciseForm` (`src/composables/exerciseForm.ts`) and the `PerSideToggle` segmented control,
and a cardio item's Minutes and Distance in km through `useCardioForm`
(`src/composables/cardioForm.ts`), which stores the minutes as seconds. `planErrors.ts` (in
`src/composables/`) says when a number is over its limit, and `src/lib/itemPage.ts` holds the two
pages' section, row and arranging classes. `src/lib/problems.ts` turns a sign-in, sign-up, link or
sign-out refusal into a sentence for the forms, and `describeConnectProblem` does the same for the consent screen; `src/composables/importSummary.ts` says what an import would add,
for Settings → Import… and the first-login prompt.

```
App.vue                 picks the screen (a link, planner, Settings, an item's page, the new
│                       item page, the new tracker page, Ask, sign-up, reset or sign-in), the .dark class, clock
│                       refresh, sync triggers (focus, visibility, online, minute tick,
│                       storage), the planner-screens class (§6.6), the one ConfirmHost, and
│                       on every page the keys H, B, M, Q, C, T, R, P, S, L and ? (K399, K431), Q or X to
│                       close the dialog on top (K395), and Esc
│                       back from the pages opened from the week (useEscapeBack, K323)
├── ConfirmEmail.vue    a confirm-your-email link (#/confirm/<t>), signed in or out: confirms it
├── PasswordForm.vue    an invite or reset link (#/invite/<t>, #/reset/<t>): choose a password
├── SignupForm.vue      #/signup: email and password twice; field and form-level refusals
├── ForgotForm.vue      #/forgot: an email; then the same words whether or not it has an account
├── LoginForm.vue       email and password; explains refusals; notes an ended
│                       session or an ended demo; links to #/signup, and to #/forgot where the API
│                       sends email; and, where the API makes demo accounts, Try the demo under an
│                       "or" rule (K217)
│   (all five inside AuthCard.vue: a centred Panel with the BrandMark)
├── AppNavbar.vue       the Header card: Skip to today and a hidden Edit tracker ("Save" in Edit
│                       plan) for the keyboard; no actions of its own since K373 (AppSidebar
│                       holds them); in Edit plan the band's line drawn again: Menu
│                       (SidebarToggle), the tracker on show's name as a TitleField centred in
│                       the gap, which slides there from the band's (nameSlide, K370), and the
│                       green Save at the end (K371, K377); out of sight on the week, and on a short
│                       screen, ‹ the week › as the page's title (K81), by its dates or its
│                       number (K131); the week's keys E, Esc, F and A (A adds to the
│                       tracker on show, K346), ← and → (useShortcuts, K91, K109, K133, K178,
│                       K346, K372), and a sideways swipe for the week on a touch screen other than a phone's strip of days or on a trackpad (useWeekSwipe, K231, K252, K272); full width, sized by main.css's --bar-* (K47, K49); on the
│                       planner's screens out of sight until Edit plan, where it is sticky
│                       (§6.6); on a short screen out of sight in Edit plan too, until a
│                       tracker's week brings it down (barDown, K295, K374)
├── DemoStatus.vue      the DemoNotice line under the header while a demo account is signed in,
│                       with its end time in the visitor's local time; Keep this account opens the
│                       keep dialog (K217)
├── KeepAccountDialog.vue  the Dialog App.vue mounts once: email, password and repeat password,
│                       then Cancel and Keep account; a taken email shows under Email (K216)
├── ConnectPage.vue     an OAuth consent link (#/connect/<id>, K73), signed in or out: who is
│                       asking, email and password, Read only or Read and change, Cancel and
│                       Connect; then leaves for Claude's callback
├── SettingsPage.vue    the SettingsPage card, at #/settings: in the wide PageDialog on a laptop,
│   │                   its tabs upright down the left (K339); folded a page under
│   │                   AppPageHead (K397). Either way a tab per
│   │                   section (K119, the Tabs primitive), each at #/settings/<tab>:
│   │                   Appearance (Week title, Marks, Press animation, then Theme, K136,
│   │                   K205), Daily goal (K85),
│   │                   Your data (Export and Import…, see §4) and Connections; a demo
│   │                   account has no Connections tab and no Import…
│   └── ConnectionsSection.vue   the Connections row (K74): the MCP address with Copy and how to
│                       connect Claude, the Apps connected by OAuth, and the personal Tokens
├── ProfilePage.vue     the ProfilePage card, at #/profile (K106): in the narrow PageDialog on a
│                       laptop (K339), folded a page under AppPageHead (K397). Then Account
│                       (who is signed in, or "Signed in to a demo account"; Sign out through
│                       useSignOut), Your goals and Your
│                       limits (K107), each a TextArea that saves when typing pauses
│                       (useNoteDraft, F18)
├── AskPage.vue         #/ask (K67–K71, K83, K84): the SidePanel with the HistoryList, and
│                       beside it AppPageHead (K397), then one centred column: the Transcript (Document; the
│                       View switch is off, `viewSwitch`, K401) and the question box with
│                       the QuotaChip; deleting asks in a ConfirmDialog of its own
├── ItemPage.vue        the ItemPage card, at #/item/<tracker>/<id> (K64, K319), in the PageDialog
│   │                   App.vue mounts over the week, compact (K330): the name (a TitleField,
│   │                   K257), with the group in brackets after it (K407), teleported to the
│   │                   dialog's head on a laptop; then the sections in two columns (K327): the week's
│   │                   plan (or the latest, read-only), Group (the Section layout, K408), Notes,
│   │                   Details and Recent weeks, as the
│   │                   type's arrangement shows them (K66, K104), in the account's look (K326),
│   │                   Recent weeks hidden while it has no marks; Options, Add another, Remove and Save
│   │                   teleported to the dialog's foot (K332). It provides LABEL_COLUMN, so its fields
│   │                   sit beside their labels (K321)
│   ├── PlanFields.vue  the plan's controls: the numbers a box each, label over it (K406), then an exercise's
│   │                   Measure, Sides and Weight with its kg box (K329); a mobility item's
│   │                   without Weight; a food's or a habit's Measure and its goal, a sentence (K428)
│   ├── PlanBox.vue     one box of the plan: its value, its unit inside, and a press anywhere on it
│   │                   putting the cursor in its input
│   ├── RecentWeeks.vue the RecentWeeks card: up to eight weeks, newest first, a met week's count
│   │                   in pen, a counted day with its number (DayMarkDrawing small, K199)
│   ├── PlanNumbers.vue the plan's number boxes, wide or as rows (K348, K406), shared by PlanFields
│   │                   and ItemProgramme
│   ├── PlanWords.vue   a plan that can't change here, as words: a `dl`
│   ├── ItemProgramme.vue  a programme activity's plan (§8, K505): its boxes, Increase, the saved
│   │                   line with Undo (K506) and the FromDay line, over `useItemProgramme`
│   ├── ItemProgrammeChange.vue  Pause, Resume and End for it: the ChangeSheet, and Show it in the
│   │                   plan
│   └── ItemCharts.vue  Charts, which ends the page (K507): an activity's Work (K289), its line, the
│                       legend and its WorkChart, weeks labelled by date, none for a run or food; a
│                       programme's activity has Plan, its step chart, beside its Work (K180)
├── CustomiseTrackersPage.vue  the CustomiseTrackersPage card, at #/customise-trackers (K431): in the
│                       narrow PageDialog on a laptop, folded a page under AppPageHead; the live
│                       trackers in order, each with a RowGrip (listArrange.ts) and its colour's
│                       ColourSwatches (K435); a move saves as the row is put down, a colour
│                       as it is picked
├── NewTrackerPage.vue  the NewTrackerPage card, at #/new-tracker (K124, K322): on a laptop in the
│                       PageDialog, the trackers list at its left and Cancel and Add tracker in its
│                       foot; folded a page under AppPageHead (K397), Cancel and Add tracker at
│                       its end and the list under the form; "New tracker" and the Name field; Kind, a
│                       SegmentedControl of the registry's kinds with the chosen kind's line;
│                       the list's entries, each name over its kind and size, the new one last
│                       on tile; Add tracker adds it last, from the week on screen (K125), and
│                       goes back to the week on the new tracker, with focus on Menu (K373);
│                       Escape and Cancel too (K318, K322)
├── AppPageHead.vue     every other page's top line (K397): ui/page-head's PageHead with Menu
│                       (SidebarToggle) and the way back, named by the page's own tracker, else
│                       `currentTracker`, else the first screen, "Today" while it shows (K432)
├── ProgrammesPage.vue  the Programmes page, at #/programmes (§8, K147, K161): the Started,
│                       Order, Library, Reference and Add tabs; Preview and start opens in
│                       place in the library
├── ProgrammeBuilder.vue  the programme builder, at #/programmes/new and #/programmes/<id>/edit
│                       (K183): the form (ActivityCard, ValueField, ExceptionWeekEditor,
│                       StartValueEditor) beside the weeks, and the foot bar with Save
├── ProgrammeOverview.vue  a run's overview, at #/programme/<tracker> (§8, K142, K148): the
│                       plan in ProgrammeGrid, the Work tab, the Changes tab with Undo and the
│                       ChangeSheet
├── ProgrammeWork.vue   the overview's Work tab (K180): the whole programme's WorkChart, then a
│                       chart per activity, two to a row
├── TrackerWorkPage.vue a plain tracker's Work page, at #/work/<tracker> (K289, K291): the
│                       tracker's total with its unit and what it leaves out, then "By activity";
│                       opened by the sidebar's Progress (K296, K372)
├── SyncStatus.vue      loading, offline and conflict Banners above the planner
├── EmailStatus.vue     "Confirm your email." Banner, with Send it again, until it is confirmed
├── ImportPrompt.vue    this browser's log from before accounts, offered once (§7)
├── WeekHeader.vue      the page's h1, the week ("19–25 October"): on the planner's screens a band
│                       fixed at the top, with a hairline once a screen is under it (K88); visually
│                       hidden in Edit plan, on a short screen and on paper, where each
│                       SectionHeader prints the week over its own page (K97); by its dates or
│                       "Week 46" (K131); on another week, "View current week" after it, or
│                       under it as a quiet link when folded (K130, K235); one line (K350,
│                       everyone's since K373): Menu at its start (SidebarToggle), the tracker
│                       on show's name,
│                       centred on the page (`band-name`, `aria-hidden`, fitted by bandName.ts's
│                       fitBandName), View current week after it, and nothing at its end
│                       (K365, K368); PositionDots under the name, or down the left margin
│                       folded (K443, K444); Menu opens AppSidebar, the ui/sidebar drawer of the
│                       tracker's actions, Manage trackers and the person's (K369, K372, K375, K376, K383; M or Q toggles it). Manage trackers is at one height on every screen (K441):
│                       SidebarGroup's `rows` holds the first group's place at four items, and SidebarRest
│                       makes up the items a screen leaves out further down. Its open state is shared in
│                       composables/sidebar.ts
├── PlannerMessages.vue the four messages above, at the top of the planner's first screen: Today's,
│                       or the first tracker's in Edit plan and another week (K432)
├── TodayScreen.vue     the TodayScreen card (K432, K433), before the trackers while the days on
│   │                   show include today: what is planned for today, and what was missed
│   │                   in the last 7 days or else tomorrow's (K517)
│   └── TodayGroup.vue  a tracker's activities in one list: its name, a button to its screen, over
│                       its colour's line, and a row each with today's DayMark
└── TrackerSection.vue  one per tracker the week shows, in position order (K123): its
    │                   SectionHeader with the tracker's name; in Edit plan the title as a
    │                   TitleField that renames the tracker (Enter or a press away saves,
    │                   Escape restores; K308), the daily target's Stepper ("Exercises a
    │                   day", from the kind's itemsLabel) after it while Daily goal is on and
    │                   the kind has a target (K85, K309); Add and Delete tracker are the
    │                   sidebar's (K369); "Go to <next>" at its foot (K42); the title line
    │                   sr-only off a short screen (K350, K373); on a short screen the line
    │                   starts with Menu for this tracker, then the name and the week, and in
    │                   Edit plan ends with the week's button and the green Save (K295,
    │                   K374); `data-tight` on a list taller than
    │                   the window (useTightList, K303)
    └── TrackerGrid.vue a <table> (WeekGrid card): day names, one TrackerRow per item, the
        │               kind's chips, and the days that met the tracker's daily target
        │               (in Edit plan a RowGrip per row moves it, K276, §6.9); in a strength
        │               or mobility tracker a GroupRow per group (§6.10)
        ├── GroupRow.vue    a group's heading (K277 to K279): folded, its name, its items' names
        │                   and a box a day with the sets added up; a press opens or folds it;
        │                   in Edit plan its name is a field that renames the group (K282)
        └── TrackerRow.vue  name (a link to the item's page) and chips on one line, the
                            item's notes under them, from the details store (a button
                            opening a Popover, K43), or for notes hidden from the
                            week a NoteMark after the chips that opens them (K335);
                            7 × DayMark, the same in Edit plan (K120)
```

## 2. Weekly plans

Each week has its own **plan**: the exercises (with sets, reps or a duration, per-side, weight and goal), the
cardio (with a time, a distance and a goal) and the foods (with goals). Ticks live in a separate **log**, keyed by week and item id.

- **Carry forward.** A week without a plan of its own shows the plan of the latest earlier week that
  has one (`planSource` in `src/lib/plans.ts`); weeks before the first plan show the earliest one,
  and with no plans at all the stores show the defaults (none for cardio, K90). The API's `insights.py` ports this rule,
  the defaults and the goal and met-day rules, and the shared cases in `fixtures/insights/` keep
  the two in step ([api.md](api.md) §1.1, §9).
- **A week gets its own plan when it first changes**, ticks included: the store copies what the week
  shows into `plans[week]` and edits that copy (`own()`). Until then, an unplanned week follows its
  source, so changing this week's plan also changes the weeks ahead that haven't been touched.
- **A change can count from a day of the week.** A week's items hold the values in force on
  Sunday, and its day values hold Monday to Saturday's where they differ ([api.md](api.md) §3, Day
  values). `dayItems` (`src/lib/plans.ts`) and the API's `plan_items.day_items` give the items as
  they stand on a day. An item's goal for the week is the sum of its seven days' targets over 7,
  rounded up (`weekGoal` in `src/lib/tracker.ts`, `plan_items.week_goal_of`), the programmes' rule
  (K163), which `programme_replay` now takes from `plan_items.week_goal_from`. A day's counted sets
  are judged by that day's own sets, so Monday at 3 sets reads "3 of 3" after a change to 5 sets
  from Wednesday: the API's tick write, `mark_day` and import read them so. A week carried forward
  has no day values of its own. The shared cases in `fixtures/plan-days/` keep the two sides in
  step ([api.md](api.md) §9).
- **The browser keeps the day values beside the plans**, in each tracker's `days`, by week, as it
  keeps `counts` and `rest` (§3). They never sit inside an item: the item normalisers drop keys
  they don't know, and a plan copy is shallow. An edit counts from a day (`fromDay`, 0 for Monday
  to 6 for Sunday). It writes the new value into the item, which is Sunday's, and into each day
  from `fromDay` on. The days before `fromDay` keep the value they had. A change from Monday
  changes the whole week, so it clears that field's day values. Only the fields that changed move:
  a field already split on another day stays split. A rename and a change of group or measure are
  the week's, and never split. The item page counts an edit from the day its Change day picks
  (K286), and until a pick from today in the current week and from Monday in any other week. The
  pick lasts while the page shows that week. A week that gets its own plan on its first change
  (`own()`) starts with no day values, as a carried week shows none.
- **How a change reads** (K286–K288). On the item page, `FromDay` (a primitive, §6.3) says under
  the plan's fields which day an edit counts from: "Changes count from today, Wed 16 Dec. Change
  day". Its words come from `fromDayLine` and its rows from `fromDayOptions` (`src/lib/words.ts`):
  this week's today and the days before it, or all seven days of another week. Once a value
  changes during the week, `changeSentence` takes the line's place: "From today, Wed 16 Dec: 15
  reps. Mon and Tue keep 12.". Its stretches are the runs of days with the same values of the
  changed fields. A Times a week change adds `goalSentence`'s line under it: "This week’s goal is
  5. Mon and Tue count at 3 a week, the other days at 5." With a change in force, Change day moves
  the latest change to the day picked. `ItemPage` puts the day before it back, with `updateItem`
  from the change's day, then makes the change again from the day picked. In the week view,
  `TrackerSection` reads each week's `planChanges`. Where a field other than Times a week changed,
  the row's chips compare the day before the last change with Sunday (`changedDetails` in
  `src/lib/trackerTypes.ts`): "2 × 12 → 15 from Wed". A row's chips follow the latest week on show
  that plans the item, as a rolling window's rows do. In a week whose reps or time changed, each
  column's DayMark names its day's amount after the sets: "2 of 2 sets of 12 reps".
- There is no "Copy plan to next week" any more (K58): carry-forward already gives an untouched
  week the latest plan, and a week with its own plan changes by editing it.
- Items keep their ids when copied, so a week's ticks stay attached to the same exercise or food.
  Removing an item from one week leaves weeks with their own plan alone; its ticks stay in the log,
  uncounted.
- An item's notes and fields are not part of any week's plan. They are its details, kept in rows
  of their own by section, item id and week (the details store, §3). A week reads its details by
  the same rule as its plan, so an edit on one week reaches the later weeks that have no row of
  their own, whatever their plans. Before 2026-11-01 each week's copy of an item carried its own
  note, so an edit on one week missed the weeks with their own plan. From then until K194
  the details were one copy for every week, so an edit in November changed October too.

## 3. Stores

`usePlannerStore` is a setup store. It keeps what is app-wide: the week, the mode, the mark set and
the settings.

| State                         | Kept by                                   | Notes                                                                       |
| ----------------------------- | ----------------------------------------- | --------------------------------------------------------------------------- |
| `accent`                      | the sync store: server and per-user cache | default `#30d158`. The accent is kept but draws nothing (K13)               |
| `goals`, `goalsKnown`         | the sync store: server and per-user cache | My goals, `''` by default; Ask and the MCP read them. `goalsKnown` is below |
| `limits`, `limitsKnown`       | the sync store: server and per-user cache | Your limits (K107), `''` by default; read and sent like `goals`             |
| `dailyGoal`, `dailyGoalKnown` | the sync store: server and per-user cache | Daily goal (K85), `true` by default; sent only once known, like `goals`     |
| `weekTitle`, `weekTitleKnown` | the sync store: server and per-user cache | Week title (K131, K132), `dates` by default or `number`; sent once known    |
| `weekView`, `weekViewKnown`   | the sync store: server and per-user cache | Week view (K243): `week` (Mon–Sun) by default, `last7` or `last14`; sent once known |
| `pressAnimationPick`, `pressAnimationKnown` | the sync store: server and per-user cache | the press animation picked (K205, K206): `pop`, `wiggle`, `stardust`, `explosion`, `fireworks`, `whirlpool`, `stamp`, `splat`, `ripple`, `random` or `none`, or null unpicked; sent once known. Before the account's is known it is this device's pick from before K206 (`tracker-settings-v1`), sent once to an account whose settings have none. `pressAnimation` is what plays: the pick, else Pop, or None under reduced motion |
| `restLook`, `restLookKnown`   | the sync store: server and per-user cache | Rest days (K218): `band` by default, or `name`; sent only once known (F3)   |
| `restColour`, `restColourKnown` | the sync store: server and per-user cache | Rest day colour (K218, K225): `green` by default, `blue`, `violet` or `sand`; sent only once known |
| `sectionLook`, `sectionLookKnown` | the sync store: server and per-user cache | How the activity page sets its sections apart (Settings › Labs, K325): `'tiles'` by default and until the account's is read; sent only once known. ItemPage reads it as `data-section-look` |
| `shadeWeeks`, `shadeWeeksKnown` | the sync store: server and per-user cache | Shade even weeks (K301): `false` by default and until the account's is read; sent only once known |
| `iconNames`, `iconNamesKnown` | the sync store: server and per-user cache | Names under the icons (Settings › Labs, K336): `false` by default and until the account's is read, so Menu, Close and Save are icons alone, each name in a Tooltip; sent only once known. WeekHeader and AppNavbar pass it to Menu and Save, and AppSidebar to Close (IconButton's `name`) |
| `todayBorder`, `todayBorderKnown` | the sync store: server and per-user cache | Today's highlight (Settings › Labs, K363; the key is K352's Today's border): `'none'` by default and until the account's is read, or `orange`, `pale-red`, `ink`, `violet` or `sand`; sent only once known. App sets it on the root as `data-today-border` |
| `recommendedColour`, `recommendedColourKnown` | the sync store: server and per-user cache | Recommended days' colour (Settings › Labs, K416): `'violet'` by default and until the account's is read, or `none`, `orange`, `amber`, `ink`, `blue`, `dark-green` or `light-green`; sent only once known. App sets it on the root as `data-recommended-colour` |
| `nameSize`, `nameSizeKnown`, `sidebarSize`, `sidebarSizeKnown` | the sync store: server and per-user cache | The activity names' and the sidebar's text on a laptop or desktop (Settings › Labs, K391): a whole percent of the size each had, 70 to 110, `90` and `75` by default and until the account's is read; each sent only once known. App sets them on the root as `--name-share` and `--side-share`, and main.css reads them |
| `uiSize`, `uiSizeKnown` | the sync store: server and per-user cache | The whole interface's size on a laptop or desktop (Settings › Labs, K410): a whole percent, 70 to 110, `100` by default and until the account's is read; sent only once known. App sets it on the root as `--ui-share`, and main.css multiplies `--u` by it |
| `wheelClicks`, `wheelClicksKnown` | the sync store: server and per-user cache | How many clicks of a mouse wheel, at a tracker's edge, move on to the next (Settings › Labs › Scrolling, K420, K500: 2 for Sensitive, 3 for Normal): a whole number, 1 to 6, `2` by default (K436) and until the account's is read; sent only once known. App passes its choice's clicks (`scrollingOf`) to `useScreenSprint` |
| `todayWidth`, `todayWidthKnown` | the sync store: server and per-user cache | The most of the page Today's tiles take, in percent (Settings › Labs › Width of Today, K440): 75 by default and until the account's is read, or 50 or 100; sent only once known. TodayScreen reads it, and folded it changes nothing. `composables/hugTiles.ts` measures the tiles, puts each where `lib/brickWall.ts` says so the list is as short as it can be (K501), and makes the block as wide as they reach (K439) |
| `todayColumns`, `todayColumnsKnown` | the sync store: server and per-user cache | How many columns the tile of what is planned for today has (Settings › Labs › Columns of Today, K509): 1 by default and until the account's is read, or 2; sent only once known. TodayScreen passes it to TodayGroup, and `composables/hugTiles.ts` gives the tile its two where they fit |
| `groupLayout`, `groupLayoutKnown` | the sync store: server and per-user cache | Where the activity page shows an activity's group (Settings › Labs › Activity group, K407, K408): `'name'`, in brackets after its name, by default and until the account's is read, or `'section'`, a Group section of its own; sent only once known. ItemPage reads it |
| `itemSections`                | the sync store: server and per-user cache | each kind's item-page arrangement (K66); `{}` is every page as it comes     |
| `theme`                       | `tracker-settings-v1` (the device)        | `system` (default), `light` or `dark`                                       |
| `markSet`                     | `tracker-settings-v1` (the device)        | `squiggles` (default), `filled`, `ticks`, `stamped-ticks`, `faces`, `stamped-faces` |
| `configMode`                  | no                                        | `false` (normal mode) on every load                                         |
| `weekOffset`                  | no                                        | `0` is the current week, or the window ending today; each step is 7 days    |
| `now`                         | no                                        | a ref so "today" can move; see §5                                           |

The stores start empty (showing the defaults) and never write the user's data themselves. The sync
store fills them with `adopt` and saves their changes (§7).

**Derived:** `monday`, `weekKey`, `currentWeekKey`, `otherWeek` (another week is on screen, so
"View current week" shows; K130; on a phone's strip in Mon–Sun, no day of this week is on show, K390;
in Last 7 and Last 14 days, today is off screen, and it reads "View today", K246), `dates` (the week's dates, with the year when it isn't this one),
`label` (the band's and print's title: `dates`, or "Week 46" by `weekTitle`; K131), `barLabel`
(the same without a year), `rolling`, `weeks`, `nowLabel` and `days` (`name` "Thu", `date` "22",
`full` "Thursday 22 October" for the DayMarks' names, `key`, `week` and `index`, `isToday`, and
`isFuture` for days still to come). `today` is today as a `Day`, whatever is on screen;
`todayOnShow` says whether the week, not Edit plan, has it on show (on a phone's strip, the days it
rests on), and `showToday` brings it back for Home (K432).

**The columns (K243).** `days` are the grid's columns. With Week view on `week`, or in Edit plan,
they are the week Mon–Sun. With `last7` or `last14` and outside Edit plan (`rolling`), they are
the 7 or 14 days ending on today plus 7 × `weekOffset`. Each day carries its own week's Monday
(`week`) and its place in that week (`index`, 0 for Monday), and `weeks` lists the weeks the
columns fall in. The data stays keyed by week: `TrackerSection` passes each column's `week` and
`index` to the trackers store's reads and writes (`markOf`, `countOf`, `restDays`, `dayCounts`,
`toggle`, `toggleRest`, each with an optional `week` that defaults to `weekKey`), so a press on last
Saturday saves to last week. `windowItems` gives a window's rows (every item its weeks plan, K244; on a phone's strip only the
weeks of the days on show at rest, `rowWeeks`, K386; a tracker made since those keeps the rows of
every week the strip holds, and no Add, K389)
and `plannedIn` whether a day's week plans an item; a day that doesn't has no box. `weekKey` is the
week holding the last column, which Edit plan, the item pages and a programme's week link use. A
rolling `label` is "Last 7 days" on the window ending today, else the window's dates (K246), and
`nowLabel` says "View today" there. App sets `--days` on the root for the grid's row height.

**The day names stay (K344).** On screen a grid's heading row is a subgrid row, `sticky` at
`--grid-stick` (the band's height on the week, the bar's in Edit plan), so the names stay while
the rows scroll under them. A grid that scrolls sideways (a phone's strip, a 14-day window folded)
is the scroll container its row would stick in, so it holds an `aria-hidden` copy of the names
instead (`data-slot="day-names-copy"`), sticky at the same place. The copy always lies over the
grid's own names (z-4), so the browser's own sticky places it with no wait for the page to hear of
a scroll; it lies under them (z-2) only while the days scroll sideways and the names haven't gone
up, and while the keyboard is on a name. A press on a name in it goes to the name's own button.

**Shade and slide (K248–K250, K270, K271, K301).** In a rolling view each day's `shade` is true when
Shade even weeks is on (`shadeWeeks`, off by default and until the account's is read) and its week's ISO
number is even; the grid marks a shaded cell `data-shade` and main.css paints it `tile`, under a
rest day's band (a paused stretch takes `--shade-stops` from TrackerRow). `prevWeek`, `nextWeek`
and `thisWeek` go through `moveTo`, which records `shift`: the days moved (`by`, back negative) and
a count (`n`). A view switch or Edit plan leaves `shift` alone. TrackerGrid watches `shift.n`:
before Vue redraws it copies the table (`takeDays`), and after the redraw `playDaySlide`
(src/lib/daySlide.ts) slides the old and new copies over the day columns while the real days are
see-through (`data-sliding`), 720ms, easing in and out (`DAY_SLIDE`). Under reduced motion it fades
the new copy in instead, over 280ms.

**A phone's strip (K252, K253).** App sets `stripScreen` from a media query (a coarse pointer,
folded: upright under 600px wide, or on its side 540px tall or less and under 760px wide) and
`landscape` from another. `strip` is `stripScreen` outside Edit plan; `manyWeeks` (`rolling` or
`strip`) tells TrackerSection the columns span weeks. On the strip `days` run from a Monday
`STRIP_WEEKS` (4) weeks back to today, or in Mon–Sun this Sunday, every day shaded by its week
while Shade even weeks is on;
`loadEarlier` adds `STRIP_MORE` (4). `stripShown` is 7, or 14 for Last 14 days on its side. At
today a rolling view's title counts the days on show, `Last ${stripShown} days` (K274). The
grid keeps the scroll (`src/lib/dayStrip.ts` holds its arithmetic): it measures its width with a
ResizeObserver (a new width only, so iOS's toolbar doesn't move it), sets `--strip-col`, and says
the last day on show as it moves (`setStripLive`) and once it rests (`setStripRest`; null at the
end), asking for earlier weeks when it rests near its start. It rests on the browser's `scrollend`
where it has one, else 160ms after the last scroll event (iOS Safari), and never while an arrow's
scroll is still on its way. Every tracker's strip asks with its first day, and only the first ask
from that start loads (`loadEarlier(first)`), so four weeks load at a time, not four per tracker.
The store keeps `stripLive` for the title and `stripLast` for the strips: each grid follows
`stripLast` only once it changes, since moving a strip mid-scroll would snap it. `label`,
`barLabel`, `otherWeek` and `numberedWeek` (the week a "Week 46" title stands for, for a screen
reader) read the days on show. On the strip `prevWeek`, `nextWeek` and `thisWeek` don't move
`weekOffset`: they record `stripMove` (`by` 7, −7, or null for the end, and a count), and each
grid scrolls there, smoothly unless reduced motion, adding to where a scroll still on its way is
going. `setConfigMode` turns the last day the title names into `weekOffset` for Edit plan and,
on Save, back into `stripLast`. AppNavbar's swipe does nothing on the strip.

**Actions:** `setConfigMode`, `prevWeek`, `nextWeek`, `thisWeek` (each recording `shift`, or on a phone's strip `stripMove`), `loadEarlier`, `setStripLive`, `setStripRest`, `refreshNow`, `setGoals` and
`setLimits` (normalised as the API stores them; the same text again changes nothing),
`setDailyGoal`, `setWeekTitle`, `setWeekView`, `setRestLook`, `setRestColour`, `setPressAnimation`, `offerDevicePressAnimation` (the one-time upload, K206), `setTheme`, `arrangementFor` and `setArrangement` (by kind), `portableSettings`
(the accent and, once known, Daily goal, the week title, the rest look and colour, the press animation, the goals and the limits, and the arrangement),
`savedSettings` (the same, or null while the user has none of their own), `adopt` (replace the
settings wholesale) and `clear` (forget the user on sign-out, the details store included, keeping
the theme). The daily picks are not the planner's: they are the trackers' daily targets (K123), and
the sync store adds them to the settings it sends and caches.

`App.vue` writes the account's two rest settings to the root, always: `<html>` carries
`data-rest-look` (`band` or `name`) and `data-rest-colour` (`green`, `blue`, `violet` or `sand`),
Band and Green until the account's are known. `main.css` maps the colour to the rest roles
(`--rest`, `--rest-band`, `--rest-hover`) and the look to the band's paint (§6.1, K218, K225).

A tracker's rest days are in the trackers store, not the planner's: each tracker's data holds
`rest`, a week Monday to seven flags, Monday first, left out while it has none. The API, the
API and the export files word the same days as a 7-bit mask per week (`restToMasks`,
`restFromMasks`). `restOf(id)` gives the map, `restDays(id)` the visible week's seven flags as a
copy, and `toggleRest(id, day)` flips one day of the visible week. A rest day is the tracker's, not
an item's, so `toggleRest` never gives the week a plan of its own (F9). It has no lock check: the
grid gates it with `sync.locked` (§8).

`useTrackersStore` (`src/stores/trackers.ts`, K123) holds `list`, the account's trackers, ended
ones included, and `data`, each tracker's `{ plans, log, counts?, rest?, days? }` by tracker id.
`days` holds the plans' day values (§2): each week with any, to `{ day: { item id: { field:
value } } }`, day `"0"` (Monday) to `"5"` (Saturday), in the API's shape ([api.md](api.md) §3,
Day values). A week or a tracker with none leaves the key out. It reads the planner's
week, so week navigation moves every tracker, and each tracker's plans carry forward as §2 says.
A plan item is a strength item (`{ id, name, sets?, reps, duration?, perSide?, weight?, target, group? }`,
`group?` 1 to 40 characters once trimmed, K277),
a cardio item (`{ id, name, duration?, distance?, target }`: seconds in all and km) or a food or
a habit (`{ id, name, target, measure?, perDay?, unit? }`), by the tracker's kind. A food's or a
habit's `measure` (K424) is `"light"` or `"count"`, and none is yes or no; only a count has `perDay`,
1 to 20, and `unit`, a word of up to 20 characters (K428).

- **The trackers:** `ordered` (by position, then id), `shown` (the ones on the planner, by
  `showsIn`, in that order: while today is on show, this week's alone, so a removed tracker goes at
  once from a rolling window or a phone's strip too; looking back, those of the weeks on show, and
  on a phone this week's as well, K510), `live` (the ones not gone by today's week: what New tracker and Customise
  trackers list, their lines from `useTrackerLine`), `arrangeTrackers` (a new order of the live ones,
  the ended ones after them, K431), `setColour` (a tracker's colour, null for none, K434), `get`, `has`, `kindOf` and `typeOf` (a tracker's kind and its registry
  entry; an id not loaded yet reads as its fixed kind for the first three) and `dailyTarget`
  (the tracker's, null for cardio; the kind's default until the trackers load).
- **A tracker's week:** `plansOf`, `logOf`, `itemsOf` (its own plan, the one it carries forward,
  or `defaultItems`), `markOf`, `isDone`, `totalFor`, `dayCounts`, `grandTotal` and `goalsMet`.
  Totals count only the week's items, so a removed item's history stays in the log without
  inflating the numbers. `itemsOf` gives Sunday's values.
- **A week's days:** `planDaysOf(id)` (the day values by week), `daysOf(id, week?)` (one week's
  own, `{}` for a carried week or none), `dayItemsOf(id, day, week?)` (the items as they stand on
  that day, by `dayItems`), and `fromDayOf(week?)` (the day an edit counts from until a pick from the
  item page's Change day, K286: today's index in the current week, else 0). `setsOf(id, item, day, week?)` and
  `recoveryOf(id, item, day, week?)` read the day's own item, so a press counts against that
  day's sets. The grid reads each column's sets and run the same way, from the column's own day
  and week (`TrackerSection` gives `TrackerGrid` a list a column, and `TrackerRow` hands each
  DayMark its day's), so a change from a day of the week, and each week of a rolling window, count
  right. `goalsMet` counts each item's goal for the week (`weekGoal`). `planChanges(items,
  days)` (`src/lib/plans.ts`) lists each item's changes in the week: the day it counts from, the
  field, and the values before and after, for the week view's chip and the plan's sentence (K287,
  K288).
- **Changing a week** (the visible week only): `toggle` (the kind's cycle in the device's mark set:
  great, partial and missed in each drawing for strength and cardio; on a food or a habit yes and no,
  or good, in between and bad, in the solid fill whatever the set, and a count as counted sets are,
  K424; on a strength or mobility item with 1 or more sets on that day it counts one set instead, empty → 1 →
  … → its sets and on up to 20, with `partial-solid` below the sets and `great-solid` at and past
  them, K198, K201, K207; its `press` argument is a press, `back` for a long press, the mark before or
  one set fewer, or `empty` for a triple press), `changeTarget(id, item, delta, fromDay?)` (0–7), `addItem` (a name and the fields the kind records, `NewItem`; goal 3
  unless the input names one; the new id, or `null` for an empty name), `updateItem(id, item,
  input, fromDay?)` (keeps the id, the history and, when the input names none, the goal; `false`
  for an empty name or an item not in the week), `renameItem(id, item, name)` (the name alone,
  for the whole week) and `removeItem` (its day values go with it). `changeTarget` and
  `updateItem` count from `fromDay`, Monday when left out, by `changeFrom` (`src/lib/plans.ts`,
  §2): the input is the item as it stands on that day. `arrange` keeps the week's day values. An exercise counts reps or time, never both: a duration stores reps
  as 0, steps count as reps (`measure: "steps"`, K238), and a run (`measure: "run"`, K239) keeps
  no sets, reps, time or sides; sets are whole and at most 20, a weight positive and at most 500 kg; a cardio item's time is
  whole seconds up to 86,400 and its distance km to 2 places up to 1,000, each left out at zero.
- **Changing a tracker:** `createTracker({ name, kind })` (after every other, empty, with its kind's
  daily target, from the week on screen; the id is made here with `newId`; `null` for a blank name
  or past 100 trackers), `renameTracker` (1 to 60 characters), `setDailyTarget` and
  `changeDailyTarget` (1–8; `false` for cardio) and `endTracker` (Delete tracker, K122: it ends
  from the week on screen, and an earlier end stays). Nothing removes a tracker.
- **From the sync store:** `adopt` (the trackers and their data wholesale), `adoptWeek(id, week,
  items, days?)` (one week's plan and its day values, from a conflict), `adoptTracker` and
  `clear`.

Food, habit and cardio goals work like exercise goals (met once the count reaches a non-zero goal). On
food and habits only a green day counts (K425); on the others every mark does. A day
turns green once the marks that count reach the tracker's daily target (K30, K57); cardio has none (K90).

**My goals** are the person's own words about what they are aiming for, and **Your limits**
(K107) what they have to work around: injuries, equipment, time, food. Both are set on the Profile
page and read by Ask and the MCP's `goals` tool. `goalsKnown` turns true once the goals came from
the server, from a cache that carried them, or from `setGoals`. Until then `portableSettings`
leaves them out, so a tab that hasn't read them never sends or caches a stand-in `''` that would
erase the saved ones (§7). Settings that `adopt` receives without `goals` keep the ones the store
has. The limits follow the same rules with `limitsKnown`, `setLimits` and their own key, so a
cache from before them, which carries goals but no limits, can't erase saved limits. Neither
setter debounces: the Profile page commits a box's draft when the person stops typing, so one
change is one write. The module also re-exports
`exerciseDetails` from `src/lib/trackerTypes.ts`, which gives the chips after a name, on its line (K43):
"3 × 12" or "3 × 8 each side" (or "10 reps a set" and "8 each side" without sets, "3 sets" without
reps), "3 × 45 s" or "1 min 30 s each side" for a timed exercise (`durationText` in
`src/lib/words.ts`), then "16 kg" when weighted, and no chip at all for none of these (the Chip
card's words).

`Tracked` (`src/lib/tracker.ts`), the item shape every kind's items share, is `{ id, name, target }`.
It has no `notes`: they are the item's details.

`useDetailsStore` (`src/stores/details.ts`) holds `docs`: each tracker's details by item id, then
by week Monday (`DetailsMap` in `src/lib/storage.ts`), keyed by tracker id. A tracker with none may
have no entry, and an item with none has no rows. One week's details are
`{ notes?, fields?, notesHidden?, recommendedDays? }` (`ItemDetails`): the item's notes in markdown,
its text fields by key, `notesHidden: true` when the notes are hidden from the week (K335), and the
days it is best done on, `mon` to `sun` in week order (K415). A blank key is
left out, and so are `notesHidden` while the notes show and an empty `recommendedDays`. A row of `{}` is a week whose details were
cleared. It is kept, so that week shows nothing,
not an earlier week's details. The sync store fills it through `adopt` and saves its changes like
the plans (§7). It caches and sends each row on its own, by item and week.

**Which row a week reads** is `detailsSource` (`src/lib/plans.ts`), the rule `planSource` uses for
plans. A week reads its own row. With none, it reads the latest earlier row. With none of those,
it reads the earliest row: a week before an item's first row shows that row, as a week before the
first plan shows the earliest plan. An item with no rows has no source. The API's
`details_source` ports the rule, and the cases in `fixtures/insights/details-source/` keep the two
in step.

**What an edit writes** is `editWeek` (`src/lib/weekDetails.ts`), a pure function that returns the
rows to write. The edited week gets its own row, and on the current week or a later one the
later weeks with no row of their own follow it. Earlier weeks never change, so an edit also pins
its neighbours with what they showed before the edit:

- the week before it, on any week, when no row the item has is earlier. The earliest-row fallback
  would otherwise carry the edit back to every earlier week. An item with no rows showed `{}`, so
  its first note pins a cleared week before it;
- the week after it, on a week before the current one, when that week has no row of its own, so
  the edit changes only that week.

Once the week before has its row, later edits of the same week pin nothing more, so a note typed
in pauses writes one pin. An edit that leaves the week's document as it was writes nothing.

These pins are for the screen until the server answers. A device's rows can be stale, so the
server writes an edit's pins itself, by the same rule, from its own rows (K195, `week_store.put_details`
with `pin`). It decides them by the current week the device showed when the edit was made, which
the write carries, so a write sent after the week changed still does what the screen said. Its
pins replace the device's (§7). The store records each edit's week, the weeks it pinned here and
that current week (`takeEdits`) for the sync store.

The store offers:

- `get(section, id, week)` (a frozen `{}` when that week shows none), `notesOf(section, id, week)`,
  `fieldOf(section, id, week, key)`, `notesHiddenOf(section, id, week)`,
  `recommendedDaysOf(section, id, week)` and `rowsOf(section, id)` (the item's rows by week);
- `canSetNotes(section, id, week, text)`, which the page asks of a new item's notes before it adds it
  (`id` null for an item not added yet);
- `setNotes(section, id, week, text)` and `setField(section, id, week, key, text)`, which store the
  document as the API would and write `editWeek`'s rows, with `planner.currentWeekKey` as the
  current week. They return `false`, changing nothing, over a limit (§4), over 32 KB, for a bad
  field key, a 33rd field or an id the API can't name;
- `setNotesHidden(section, id, week, hidden)`, the item page's Show in the week (K335): the week's
  document with or without `notesHidden`, written through `editWeek` like a notes edit, so it
  holds from that week on and earlier weeks keep theirs. The notes and fields stay as they are;
- `setRecommendedDays(section, id, week, days)`, the item page's Recommended (K417), written the same
  way: from that week on, with the notes and fields as they are;
- `add(section, id, week, doc)`, a new item's notes, fields and recommended days in one write at the week on screen,
  with the same checks. No plan before the week holds a new item, so nothing is pinned;
- `adopt` (every tracker), `adoptItem(section, id, week, doc)` (one week's row, from a conflict;
  `null` removes the row, `{}` keeps it cleared) and `clear`.

Every reader passes the week on screen (`planner.weekKey`): the item page's Notes, Details and
print, the week row's note (`TrackerSection`'s `noteFor`, '' for a hidden note, and
`hiddenNoteFor`, which gives a hidden note to the row's NoteMark) and a new item's add. The import
summary reads every row (`docs`), since an import keeps an item with any.

**Recommended days in the week** (K415). `TrackerSection`'s `recommendedFor(item)` gives the grid a
flag for each column: a day the activity is planned on, past, marked or to come (K518). `plannedDay` (`src/lib/today.ts`) decides
it. An activity the order plans has the order's days (`plannedOn`, K513), and any other its
recommended days. Rest days and days its programme isn't running have none. `useActivityDays`
(`src/composables/activityDays.ts`) reads an activity's weeks for it. `recommendedFor` gives none while Labs has the colour on None. `TrackerGrid`
passes the flags to a row's `DayMark`s, and to a folded group's boxes for any of its items.

A page that saves as you type keeps its own draft of the text and calls a setter on each change,
so a trailing space stays in the field while the stored copy is trimmed.

`useSessionStore` also keeps what the API offers, from `GET /api/auth/options`: `mail` (it sends
email), `demo` (it makes demo accounts, so the sign-in form shows Try the demo) and `ask`,
three-state: `null` until the API has said, then `true` or `false`. It loads
after every sign-in, including a remembered user's (F9), and again when the browser comes back
online; a failed read leaves `ask` as it was, and `askOff()` sets it false when the API answers
503 `ask-off`. The sidebar's Ask and the `#/ask` page show only while it is `true`.

For a visitor demo the store keeps `guestUntil` (when the server deletes the account, in epoch
seconds, from `guest.until` in `/auth/me`; remembered with the user in `tracker-session-v1`, so a
reload knows a guest at once) and `isGuest` (`guestUntil` is set). `startDemo()` posts
`/auth/guest` and signs in as the new account. `keep(email, password)` posts `/auth/keep`. It
refuses with `unsent` while changes on the device are unsent, holds sync for the request
(`hold`, then `release` on a refusal), and on success moves the device's data to the new name
(`rename`) and carries on signed in. `demoEnded` is true after a demo's session is lost: the app
forgets that demo's data, and the sign-in card says the demo ended. Signing out clears it.

`useAskStore` holds the Ask page (docs/api.md §3.2). Nothing of a conversation is kept in the
browser's storage; the history lives on the server.

| State                | Notes                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `turns`              | the open conversation, as the Transcript draws it (`done`, `streaming`, `stopped`, `error`) |
| `conversationId`     | the open conversation's id; `null` for a new one until `start` names it                     |
| `status`             | `idle` or `asking`                                                                          |
| `draft`              | the question box's words, kept while the person is on another page                          |
| `remaining`, `limit` | questions left today and the cap, from `GET /api/ask` and each `start`; `null` until read   |
| `openAt`             | when asking opens again (ms), from a 429's `retryAfter`; `null` when not known              |
| `conversations`      | the history list from `GET /api/ask/conversations`: `{ id, title, updatedAt }`              |
| `unsynced`           | changes still in the outbox when the last question went (F11)                               |
| `offline`, `notice`  | the last call couldn't reach the server; one line about the conversation (not kept, gone)   |

`ask()` sends the box's words (or a Try again's question): it awaits `sync.flush()` first, notes
what is still pending, and posts `{question, today, conversation?}` with `today` the browser's
date (F15) and `conversation` left out for a new one, or after a new one's first turn wasn't kept
(`done.saved` false). Text deltas collect in a buffer that is drawn once per animation frame.
`done` and `error` end the turn; a refused answer's text is discarded. A stream that ends with
neither is a failure, as is 30 seconds with no frame (`stream`, §7). Stop aborts the stream and
keeps what arrived. A question the server never took (429, 503 `ask-off`, offline, a deleted
conversation's 404) goes back where it was: the box's words to the box, and a Try again's question
to its failed turn, in its place. After a 404 that turn opens the new conversation. `open(id)` shows a past conversation,
`newConversation()` empties the page, and `remove(id)` and `removeAll()` delete on the server and
return the sentence for the ConfirmDialog when they can't. Every call sends `X-Expected-User`. The
store clears itself, with any answer still streaming, when the session signs out or changes user;
`App.vue` creates it so that watch always runs.

In `AskPage.vue`, Return in the question box sends, like Send, and Shift+Return starts a new
line. A Return that picks an input method's candidate (`isComposing`) is left to the input method.
While an answer is being written, Return does nothing, so a next question can wait in the box.

The planner writes only the theme and `markSet`, each merged into whatever
`tracker-settings-v1` already holds.
`writeKey` skips the write when the stored string already matches, and swallows storage errors, so
with storage blocked or full the app keeps working in memory.

## 4. Storage format and validation

| Key                                            | Holds                                                                           | Written |
| ---------------------------------------------- | ------------------------------------------------------------------------------- | ------- |
| `tracker-session-v1`                           | `{ user }`: the last signed-in user                                             | yes     |
| `tracker-cache-v12:<user>`                     | the user's trackers with their `rev`, each one's data by id, and the settings    | yes     |
| `tracker-outbox-v12:<user>`                    | writes not yet sent (§7)                                                        | yes     |
| `tracker-runs-v1:<user>`                       | each programme tracker's run, for its locked days and values offline (§8), and the order of the programmes or the one offered; signing out removes it | yes     |
| `tracker-ask-view-v1`                          | the Ask page's view on this device                                              | yes     |
| `tracker-connections-seen-v1`                  | the new-connection banners dismissed in this tab, by connection id; in `sessionStorage`, the rest are in `localStorage` | yes     |
| `tracker-import-v1:<user>`                     | the first-login prompt's answer, `imported` or `dismissed` (§7)                 | yes     |
| `tracker-settings-v1`                          | `theme`, read before first paint by `public/theme-init.js`, and `markSet`; a `pressAnimation` written before K206 is read once, for the account (§3) | both    |
| `tracker-open-groups-v1`                       | the open groups' keys, `<tracker>\|g:<lower-case name>`, per device and never synced (K277, K279); signing out removes it | yes     |
| `tracker-cache-v11:<user>`, `-outbox-v11:<user>` | the cache and outbox from before measures; moved at sign-in as they are       | never   |
| `tracker-cache-v10:<user>`, `-outbox-v10:<user>` | the cache and outbox from before day values; moved at sign-in as they are     | never   |
| `tracker-cache-v9:<user>`, `-outbox-v9:<user>` | the cache and outbox from before Steps and Run; moved at sign-in as they are    | never   |
| `tracker-cache-v8:<user>`, `-outbox-v8:<user>` | the cache and outbox from before rest days; moved at sign-in as they are        | never   |
| `tracker-cache-v7:<user>`, `-outbox-v7:<user>` | the cache and outbox from before counted sets; moved at sign-in as they are     | never   |
| `tracker-cache-v6:<user>`, `-outbox-v6:<user>` | the cache and outbox from before details had weeks; moved at sign-in (below)    | never   |
| `tracker-cache-v5:<user>`, `-outbox-v5:<user>` | the cache and outbox from before trackers; moved at sign-in onto the first three | never   |
| `tracker-cache-v4:<user>`, `-outbox-v4:<user>` | the cache and outbox from before Cardio; moved at sign-in as they are           | never   |
| `tracker-cache-v3:<user>`, `-outbox-v3:<user>` | the cache and outbox from before item details; moved at sign-in, notes lifted   | never   |
| `tracker-cache-v2:<user>`, `-outbox-v2:<user>` | the cache and outbox from before the solid and hatch drawings; moved at sign-in | never   |
| `tracker-cache-v1:<user>`, `-outbox-v1:<user>` | the cache and outbox from before marks had kinds; moved at sign-in (below)      | never   |
| `tracker-v2`, `-diet-v2`                       | exercise and food `{ plans, log }` from before accounts                         | never   |
| `tracker-v1`, `-diet-v1`                       | the single-list format from before weekly plans                                 | never   |

Since accounts, nothing writes the keys from before them. They stay because they hold what a browser
recorded locally, which the first-login import (§7) reads with the parsing, migration and
validation below (`readLegacyData`, `src/lib/legacy.ts`). Signing out does not remove them. Browsers isolate storage per origin, so a cache belongs to
one origin and one user.

**The renames.** Every key began `exercise-planner-` until 2026-10-24, then `fitness-planner-`
until 2026-10-26, when the app became Tracker (K44). `migrateKeyPrefix` (`src/lib/storage.ts`),
called from `src/main.ts` before the stores start, moves each key under an earlier name to its
`tracker-` name, newest name first, outbox included, so unsent writes survive. A value already
under the new name wins (so a `fitness-planner-` copy beats an `exercise-planner-` one), and a copy
that fails (storage full) leaves the old key for the next load to retry. `public/theme-init.js`
runs before that, so it reads the old settings keys when the new one is absent. The sync store's
earlier cache versions (`OLD_CACHE_PREFIXES`) are named under `tracker-`, since the move has run by
sign-in.

**The cache and outbox took new names with the marks** (K14 in [decisions.md](decisions.md)). A tab
left open on the code from before the marks reads `"great"` as an empty day, and on another tab's
`storage` event it adopted the cache and wrote it back with every box empty, which the newer tab then
adopted in turn: a press flickered and left the box empty, though the server kept the mark. It could
also drop the newer tab's queued marks from the shared outbox. Under the `-v2` names the two never
read each other. At sign-in `start` walks the old names newest first (`OLD_CACHE_PREFIXES`,
`OLD_OUTBOX_PREFIXES`): it moves this user's cache from the newest one that has it (unless one under
the current name already exists, which is newer), merges each old outbox in, the newer write
winning for the same cell, then deletes the old keys; signing out deletes them too.

The solid and hatch drawings (#38) added mark values without a new version, so a tab left open on
the code before them emptied every solid or hatch day in newer tabs, the same way. The names went
to `-v3` on 2026-10-26 (K41). `src/lib/__tests__/format.spec.ts` now records what each version
stores (the marks, and the fields an exercise and a food keep) and fails when the stored format
changes under the same names.

The names went to `-v4` on 2026-11-01, when notes moved from plan items into item details. A
`-v4` cache holds each section's `details` and `detailRevs` beside its plans, log and `revs`, and
its plan items carry no `notes`. Moving a `-v3` cache lifts its notes into details by the export's
rule below (`liftNotes`, `normaliseState(v, true)`). The server lifted the same notes from its own
plans (migration 7, [api.md](api.md) §2), so lifted notes are not sent. The exception is a section
whose plan writes were still queued in the old outbox: a note there may have been edited or cleared
offline, after the copy the server lifted. Each of its lifted items queues a `details` write marked
`lifted`, and so does each item in a queued week's plan with no note in the cache, which sends a
cleared document. The server's rev 1 is migration 7's copy of the old note, so a 409 at rev 1 to a
lifted write sends it again at rev 1, and the device's copy wins, as the queued plan write would
have. A note the server already holds is accepted as it is (P7). A conflict at rev 2 or later means
the note changed after the migration, so it brings the server's copy in, as for any write. A newer
edit to the item before the lifted write is sent replaces it and stays `lifted`. An id the details
path can't name (§7) queues nothing.

The names went to `-v5` on 2026-11-09 with Cardio (K90). A `-v5` cache holds a third section,
`cardio`, whose items keep a `duration` and a `distance`. A tab still open on older code would
write the cache back without it, and drop queued cardio writes from the shared outbox, since it
doesn't know the section. A `-v4` cache and outbox already hold item details, so they move as they
are: nothing is lifted and no details write is queued (`SINCE.details` in `src/lib/syncFormat.ts`).
A cache from before Cardio reads as no cardio.

The names went to `-v6` on 2026-11-14, when trackers became the account's own (K123). A `-v6`
cache is `{ trackers, sections, settings }`: the trackers as `GET /api/state` lists them, each with
its `rev`, and under `sections` each tracker's `{ plans, log, details, revs, detailRevs }` by
tracker id (`normaliseState`, which drops data for an id with no tracker and reads each tracker's
plans by its kind). The API's state carries each tracker's details and their revisions under keys
of their own; `stateFromApi` moves them into its section, and reads none of the version 5 keys
the API still sends for older tabs. Every older cache holds the first three trackers under fixed
keys: `legacyState` maps it onto them, named, with the daily targets its settings hold, their
revisions not known yet (0). One it can't read is dropped, and the app loads afresh. Every older
outbox names those trackers' ids already, so its writes move as they are and go out as they were
queued: marks and plans made offline on older code still reach the server. A tracker write at
revision 0 that conflicts goes again at the server's revision, since this device never saw one.

The names went to `-v7` on 2026-11-29, when an item's details came to belong to weeks. A `-v7`
cache keeps the `-v6` shape, but each section's `details` holds every item's rows by week Monday,
`{}` rows included, and `detailRevs` holds each row's revision by item and week. A tab still open
on `-v6` code would read a week's row as a document with no notes, and write the cache back with
every note gone. Moving an older cache gives each item's one document a single row, at the
tracker's first week with a plan or a mark, or at the current week with neither
(`detailsAtWeek(docs, firstWeek(plans, log) ?? currentWeek)`). Each item's revision moves to the
same week. This is where the API's migration puts the same document, so every week shows what it
showed before. A `details` write queued in an older outbox has no week. It moves to the current
week, which is the week the older code's write changed on screen. A write lifted from a `-v3` cache
moves to its tracker's first week instead, where the server keeps migration 7's copy of the note.
The moved cache then gets a row at that week for each such write, holding what the week shows
(`{}` for an item with none). That row is what the write sends, and it is the document the older
code would have sent. Without it the current week would have no row of its own, the write would
send nothing (§7), and the edit made offline would be lost.

The names went to `-v8` on 2026-11-30, when a press came to count sets (K198). A `-v8` cache keeps
the `-v7` shape and adds each section's `counts` when it has any: by week Monday and item id, the
seven counted sets of a day, 0 for none, read against the log they sit beside (`normaliseCounts`).
A `-v7` cache and outbox move as they are, since no day in them has a count. A tab still open on
`-v7` code would write the cache back without its counts.

The names went to `-v9` on 2026-12-05, when a day came to be a rest day (K218, K222). A `-v9` cache
keeps the `-v8` shape and adds each section's `rest` when it has any: by week Monday, seven flags,
Monday first, read by `normaliseRest`, which drops a key that isn't a real Monday and a week with
no rest day. A `-v8` cache and outbox move as they are, whole, and read as having no rest days,
since none in them has one. A tab still open on `-v8` code would write the cache back without its
rest days.

The names went to `-v10` on 2026-12-08, when an exercise could be counted in steps or be a run
(K238, K239). A `-v10` cache keeps the `-v9` shape, and an exercise or mobility item may carry
`measure`, `"steps"` or `"run"`, which `normaliseExercise` and `normaliseMobility` keep. A run
keeps only its weight and goal, with reps 0. A `-v9` cache and outbox move as they are, and their
items read as reps or time, as before. A tab still open on `-v9` code would write the cache back
without the measure, so a steps item would read as reps and a run as an empty exercise.

The names went to `-v11` on 2026-12-16 (K290), when a change to a plan came to count from a day (§2). A
`-v11` cache keeps the `-v10` shape and adds each section's `days` when it has any: the plans'
day values by week, each week read against its own plan by `normalisePlanDaysByWeek`
(`src/lib/plans.ts`, the API's `day_values.normalise_plan_days`). A value for an item the week
doesn't have, a field its kind doesn't change by day, or a week with no plan drops. A `-v10`
cache and outbox move as they are, and read as having no day values; a moved plan write is marked
`keepDays` and goes without `days`, so the server keeps its own. A tab still open on `-v10`
code would write the cache back without them. This tab adopts that cache as its state and its
base, so its next plan write for the week would send `days: {}` and clear the change on the
server. The outbox moves with the cache, since a plan write reads the week's items and day values
from the store when it is sent.

The names went to `-v12` on 2026-12-28 (K427), when a food got a measure (K424). A `-v12` cache keeps
the `-v11` shape, and a food or a habit may carry `measure`, `perDay` and `unit`. A `-v11` cache and
outbox move as they are. Every plan write says each food's and habit's measure, `"yes"` included, and
the API reads an item with no `measure` as an older tab's and keeps the saved one. A plan write moved
from an older outbox is marked `keepMeasure` and goes without it, for the same reason.

**The next rename.** `VERSION` in `src/lib/syncFormat.ts` is the one number to raise: the prefixes, and the
older names to move from, come from it. `SINCE` in the same file says which version each change of shape
came in, so a change that an older cache must be converted for adds its own line there.
`syncNewestOld.spec.ts` moves edits made offline under the version before, whatever it is.

**Groups (K277).** A strength or mobility item may carry `group`, a name of 1 to 40 characters
that `normaliseExercise` and `normaliseMobility` trim, dropping anything else (blank, too long, not
text). Cardio and food drop it. Items with the same group, case aside, are one block in the plan,
kept together by the moves that make groups (`src/lib/rowOrder.ts`, §6.10). The cache kept its
`-v10` name (until K290 moved it to `-v11` for day values), since an older tab that rewrote it would lose the groups and nothing else: it can't
empty a mark, as the earlier changes could. The shared case in `fixtures/transfer/parse/groups.json`
keeps the app's and the API's rules in step.

**Migration.** Before weekly plans, one list served every week: `{ exercises, log }` under
`tracker-v1` (the design prototype's shape, under its key renamed) and `{ foods, log }` under
`tracker-diet-v1`. When a v2 key is missing and its v1 key exists, `parsePlannerData` and
`parseDietData` convert it: the list becomes the plan for every week in the log and for the current
week, so every week looks as it did. A v2 value that is not a JSON object also falls back to
migrating v1 (or to nothing without one). Before accounts, the stores saved the converted result as
v2; now the conversion only feeds the import.

`parsePlannerData` (`src/lib/storage.ts`) validates field by field:

- Plans whose week key is not `YYYY-MM-DD`, or whose value is not an array, drop out.
- Items without a string `id` and `name` drop out; `reps` rounds and floors at 0; `target` rounds
  and clamps to 0–7, defaulting to 3.
- `duration` (seconds per set) is kept only as a whole number above 0, capped at 3600.
- `sets` is kept only as a whole number from 1 to 20 (larger values cap at 20); `weight` (kg) only
  as a positive number, rounded to 2 decimals and capped at 500. Otherwise the key is left out.
- An exercise or a food keeps no `notes` (they are its details, below). A `notes` key on an item
  in an export of version 4 or a `-v3` cache (K43) is read only to lift it into details: trimmed
  of spaces, tabs and line breaks at its ends and cut to 500 characters, counted as code points so
  the API's Python agrees (`normaliseNotes`).
- Log weeks whose key is not `YYYY-MM-DD`, and entries that are not arrays, drop out; the rest
  normalise to exactly seven days (`normaliseMark`): `"great"`, `"partial"` and `"missed"` stay,
  a `true` from before marks had kinds reads as `"great"`, and anything else is an empty day (`null`).
- When migrating, a v1 payload that is not a JSON object, or whose list is not an array, yields the
  defaults; an empty list stays empty. The prototype trusted its stored data and crashed outright on
  a payload without `log`.

`parseDietData` applies the same rules to foods, with four default foods (Vegetables 7, Fruit 5,
Fish 2, Nuts 3).

**Item details** (`normaliseDetails`, `normaliseDetailsMap`), in the cache, an export and the
API's replies, follow the API's rules exactly ([api.md](api.md) §3):

- `notes` is a string trimmed of spaces, tabs and line breaks at its ends, cut to 20,000 code points
  (`MAX_DETAILS_NOTES`) and trimmed again. A blank note is left out.
- `fields` keeps keys matching `[a-z][a-z0-9_]{0,31}`, whether or not the type lists them, so
  changing a type's field list never loses text. Each value is trimmed and cut to 500 code points
  (`MAX_FIELD`), blanks drop out, and the first 32 that remain are kept.
- `notesHidden` stays only as `true` (K335): anything else means the notes show, and is left out.
- `recommendedDays` is the weekdays an activity is best done on (K415), left out with none.
- Any other key is dropped, and an empty `fields` is left out.
- A document over 32 KB as compact UTF-8 JSON (`detailsFit`) drops out of a map, as does an item id
  over 128 characters or `__proto__`. 20,000 characters of a multi-byte script can pass 32 KB, so
  the item page says "These notes are too long to save" for that case.

The notes render with `src/lib/markdown.ts` (markdown-it, raw HTML off, no images, headings, tables
or rules). The row shows one line of inline formatting, where a link is its underlined text. The
whole note opens in a Popover that scrolls when it is taller than the window, and the item page
shows it whole. Links there open in a new tab with `rel="noopener noreferrer"`. The notes are
edited on the item page, a new item's included (K104, K259). The
field counts from 19,000 characters (`NOTES_COUNT_FROM`), and a blank one clears the notes.

`parseSettings` accepts any `#rrggbb` accent (K3a, K13), clamps the daily pick to
1–8, reads My goals with `normaliseGoals` and Your limits with `normaliseLimits` (each trimmed, cut
to 1,000 code points, `''` when blank or not a string), accepts only `system`, `light` or `dark` as the theme and only one of `MARK_SETS`
as the mark set, falling back to the defaults otherwise. Settings saved before the theme option existed
load as `system`, and before the mark set existed as `squiggles`.

**Export and import.** Settings → Export downloads `tracker-YYYY-MM-DD.json` (`sync.exportFile`):

```json
{
  "format": "tracker-export",
  "version": 7,
  "exportedAt": "2026-10-24T09:30:00.000Z",
  "trackers": [
    {
      "id": "exercise",
      "name": "Strength",
      "kind": "strength",
      "position": 0,
      "dailyTarget": 3,
      "startWeek": null,
      "endWeek": null
    }
  ],
  "sections": { "exercise": { "plans": {}, "log": {} } },
  "details": {
    "exercise": { "pu": { "2026-10-05": { "notes": "Slow." }, "2026-11-02": {} } }
  },
  "settings": { "accent": "#30d158", "dailyPick": 3, "foodPick": 2, "goals": "" },
  "conversations": [{ "id": "Kq3x…", "title": "…", "createdAt": 0, "updatedAt": 0, "turns": [] }]
}
```

`trackers` lists every tracker, ended ones too, in the week's order and without revisions;
`sections` and `details` hold each one's data by id. `details` maps each item id to its rows by
week Monday, each row `{ notes?, fields?, notesHidden?, recommendedDays? }`, without revisions. The file holds every row the
device has. A row of `{}` is a week cleared on purpose, as in the store (§3). `dailyPick` and `foodPick` are the `exercise` and `diet`
trackers' targets, kept for a reader from before trackers. `settings` also
carries `itemSections` when a type's item page is arranged (K66); a file's arrangement is
normalised like the cache's, and applies with the other settings only to an account that has none.
The plans, marks and settings are the device's, unsynced changes included. Ask's conversations
live only on the server, so Export reads them from `GET /api/export` (`api.md` §3) and adds that
list; an account with none writes no `conversations` key. The order of the programmes comes from there too. Offline, the file downloads without
them and says so. The theme is not
exported, because it belongs to the device rather than the person. Import… reads a file through
`parseExport` (`src/lib/transfer.ts`), which rejects anything that is not JSON, has another
`format`, or has a `version` other than 1 to 7 (a version 1 file's `true` days read as `"great"`,
K12; version 4 added notes on plan items, K43; version 5 moved them into `details`; version 6
carries the trackers, K123; version 7 keeps the details by week). Every version reads as
`{ trackers, sections, settings, conversations? }`, each section's details by item and week. A
file of version 5 or older has no trackers of its own, and its fixed keys (`exercise`, `cardio`,
`diet`) become the first three trackers' sections. A file of version 6 or 7 is read for the first
three ids and each of its trackers, by that tracker's kind; data under any other id drops
(`parseExport`, the API's `parse_export`; the parse fixtures hold the two to it).

A section with rest days also carries `rest` (K218), a Monday to a mask of its rest days (Monday
in bit 0, 1 to 127), the shape `GET /api/state` sends. It took no new version: a reader from before
it drops the key, and a section without one has no rest days. Its `settings` may carry `restLook`
and `restColour`, each kept only when it is one of its choices, and `shadeWeeks` (K301), kept only
when it is a boolean; a file without it leaves Shade even weeks unset, which reads as off. It may
also carry `sectionLook` (Labs), kept only when it is `tiles`, `dividers` or `bands`; a file without
it leaves it unset, which reads as tiles; and `iconNames` (Labs, K336), kept only when it is a
boolean; a file without it leaves it unset, which reads as icons only. `todayBorder` (Today's
highlight, K363) is kept only when it is `none` or one of the five colours; a file without it
leaves it unset, which reads as None, and any other value is left out. `nameSize` and `sidebarSize`
(K391) are each kept only as a whole number from 70 to 110; left out, they read as 90 and 75.
`uiSize` (Interface size, K410) is kept the same way; left out, it reads as 100. `wheelClicks` (K420)
is kept only as a whole number from 1 to 6; left out, it reads as 2 (K436). `todayWidth` (Width
of Today, K440) is kept only when it is 50, 75 or 100; left out, it reads as 75. `todayColumns`
(Columns of Today, K509) is kept only when it is 1 or 2; left out, it reads as 1.
`groupLayout` (Activity group, K407) is kept only when it is `name` or `section`; a file without it
leaves it unset, which reads as the name line. `recommendedColour` (Recommended days, K416) is kept
only when it is `none` or one of the seven colours; a file without it leaves it unset, which reads
as Violet. A file's `todayFill` (K353)
and `nameTitle` (K350) are always left out: since K363 and K373 the app reads them nowhere, and
the server keeps the account's own.

A file of version 6 or older holds one document per item. `parseExport` puts each one at its
tracker's first week (D3), so every week shows it, as the `-v6` cache move does. The first week
is the Monday of the tracker's earliest plan or log week in the file (`firstWeek` in
`src/lib/weekDetails.ts`, the API's `first_week`). A key that isn't a real date doesn't count. A
tracker with neither puts it at the current week, which `parseExport` takes as its second
argument (this week's Monday by the clock without one). My goals
came without a new version, as `foodPick` did: an older reader drops the key, and a file without
it reads as no goals. Your limits (`limits`) came the same way. The `cardio` section came the same way (K90): a file without it reads as no
cardio. A cardio item keeps `duration` in whole seconds (capped at 86,400) and `distance` in km to 2
places (capped at 1,000), each only when above zero (`normaliseCardio`, the API's
`normalise_cardio`).

A file of version 4 or older carries its notes on plan items, so `liftNotes` lifts them into
`details`, and any `details` key in it is ignored. Per item, the note comes from the latest week
whose copy of the item has a non-blank one, and from the first such copy in that week. Only items
the plan normaliser keeps count. The API's `lift_notes` and its migration 7 apply the same rule.

Files exported under the earlier names carry
`"format": "fitness-planner-export"` or `"exercise-planner-export"` and import the same way
(`OLD_EXPORT_FORMATS`, in both languages). It validates the rest with the same normalisers
as storage, so a hand-edited file loads the way a hand-edited `localStorage` value would. Missing
`settings`, or settings that are not an object, mean "no settings".

An import **merges and never deletes**. The app posts the file, and the API's `import_data` merges it:

- A week that already has a plan keeps it; a week with no plan takes the file's.
- Per week, item and day, a marked day keeps its mark and an empty one takes the file's, so an
  import can add marks but never clears or changes one.
- Rest days add up per week and day: a day that is a rest day on either side stays one, so an
  import never clears one (K218). The confirm step counts "rest days" the file adds.
- An item with any rows keeps them all, and an item with none takes all of the file's rows. A
  cleared row (`{}`) is the account's own, so an item whose rows are all cleared keeps them and
  takes nothing (F6).
- The file's accent and daily pick apply only when the account has no settings of their own yet.
- The file's My goals fill the account's when those are empty, and never replace goals already
  saved (K72). Its limits do the same with the account's limits (K107).
- The file's Ask conversations are added when the account has none with their id; one it has is
  never changed.

Confirming sends the file to `POST /api/import` (`sync.importFile`, with its `conversations` when
it has any): the server merges it against
the account's real state in one transaction, and the app then reads the account afresh (after any
read already in flight, which predates the import). Local writes still queued go out first, so the
server merges against everything this device has; if they cannot be sent, nothing is imported. When
the import cannot be done, the Settings page says why (offline, a server failure, an ended session,
a full account) and
keeps the file ready to try again. The confirm step names how many weeks and marked days the file
adds, and how many items gain notes or details ("…plus the notes and details of two items"). It
counts items, not rows: an item gains them when it has no rows and the file has a document for it.
The count comes before
anything is written (`mergeSummary`, through `useImportSummary`, which the first-login prompt
shares), and names the rest: the exercises and foods a day, your goals and your limits (each
filling empty ones counts as a change on its own), and how many conversations from Ask the account
doesn't have yet (Settings reads the history list first when the file has any). It is computed from the current state, so it stays right if another tab or a settings
change lands while it is open. Importing the same file twice adds nothing the second time. Adding a week can change what
an unplanned week carries forward from (§2). The import took its history from the file, so that is
the intended result.

`fixtures/transfer/` holds the parse and merge cases as JSON, each with its expected result.
`src/lib/__tests__/transfer.spec.ts` runs every parse case, and checks what each merge case adds. The format is the contract for the API's
import and export as well: the API's tests (`api/tests/test_parity.py`) run the same files.
`fixtures/types/registry.json` does the same for the tracker-type registry (§1).

## 5. Decisions beyond the design

- **Cells are buttons.** The prototype's cells were clickable `div`s. Each day is a `DayMark`: a
  `button` with `aria-pressed` and a name such as "Squats, Friday 23 October, today" (today also
  carries `aria-current="date"`), so the grid works from the keyboard and with a screen reader. The
  grid is a `<table role="grid">` with `row`, `columnheader`, `rowheader` and `gridcell` roles, and
  one tab stop (§6.5).
- **One screen per section, not a window.** The handoff drew the app as a macOS window (traffic
  lights, a framed window on a backdrop). The app fills the browser instead: each tracker the
  week shows is a screen (K123), the page sprints between them, and the navbar keeps out of sight until it is
  wanted (K24, K25; §6.6). Edit plan has a sticky navbar (K27) and is one tracker per screen under
  it too (K99), full width at the week's sizes, its rows and boxes the size the view gives them (K281). Settings has no navbar (K52) and is full
  width in rows like the week (K51), and an item's page follows it, rows and all (K64, K65). The navbar keeps the week controls with View current week after them (K130), and
  everything else is in the sidebar (K369, K375).
- **Light and dark themes.** The handoff is dark-only. Settings offers System (the default, which
  follows `prefers-color-scheme` live), Light and Dark. `App.vue` toggles a `dark` class on
  `<html>`; `public/theme-init.js` applies the saved choice before first paint so a dark preference
  does not flash light while the bundle loads. It is a plain file rather than an inline script
  because the nginx CSP allows scripts only from `'self'`.
- **Settings page.** The handoff calls accent and daily pick user settings but shows no UI for
  them. Settings started as a popover and became a page of its own (`SettingsPage.vue`, at
  `#/settings`) so it has room to grow. App reads the hash (as it does for invite and reset links).
  On a laptop it opens as a PageDialog over the week, its tabs upright down the left (K339): focus
  goes to the open tab, and Esc, × or the browser's Back closes it with focus back where it was, or
  on Menu. Folded (under 760px wide, or upright under 1000px) it stays a page in place of the week, without
  the Header (K52): arriving moves focus to the page's heading, and coming back puts it on Menu. It is in tabs (K119), one per section: Appearance, Daily goal, Your data,
  Connections and Labs, on
  Reka UI's Tabs with automatic activation, and only the open tab's section renders. Each tab has
  an address: `#/settings` and `#/settings/appearance` open Appearance, and
  `#/settings/daily-goal`, `#/settings/data`, `#/settings/connections` and `#/settings/labs`
  open theirs. App keeps
  the open tab (`v-model:tab`), from the address on a hash change; choosing a tab writes its
  address with `history.replaceState`, so a reload keeps it and Back still leaves Settings. A tab
  Settings doesn't have opens the week. The sidebar's Settings and **S** open `#/settings`. The
  **Profile page** (`ProfilePage.vue`, at `#/profile`, K106) works the same way, opened from the
  sidebar's Profile; on a laptop it is a narrow dialog with focus in Your goals, and focus comes
  back to Menu (K373). Signing out (on the Profile page) drops any page's hash, so the next sign-in opens on the week. The marks' pens are fixed, so
  there is no Ink setting (K10). Appearance holds Rest days (Band or Name only) and Rest day colour
  (Green, Blue, Violet or Sand), RadioCards with a small week and a swatch as their pictures (K218,
  K225), and under Week view the Shade even weeks Switch, off by default, with a hint saying what
  it does (K301). A fifth tab, Labs (K325), is last, at `#/settings/labs`, for a guest too. It holds ten rows, each but Activity sections with a hint under it (K423), and all saved with the account like the others: Interface size (K410), a Stepper whose pick takes effect 600ms after the last press, so the page doesn't resize under the pointer; the text sizes on a laptop (K391), two Steppers, Activity names and Sidebar text; Scrolling (K500), a SegmentedControl of Normal and Sensitive; Width of Today (K440), a SegmentedControl of 50%, 75% and 100%; Columns of Today (K509), a SegmentedControl of One and Two; Activity sections, a SegmentedControl of Tiles, Dividers and Bands; Activity group (K407, K408), a SegmentedControl of Name line and Section; Names under the icons (K336), a Switch; Today's highlight (K363), a RadioCard of None and five colours, each with a filled swatch (`RadioCardTodaySwatch`); and Recommended days (K416), a RadioCard of None and seven colours, each with a box in the colour (`RadioCardRecommendedSwatch`). All of them sync as settings. Tracker name as the title (K350) left Labs in K373, as everyone's header. The theme and per-side choices are SegmentedControls: `aria-pressed` buttons in a
  `role="group"`. Marks is a RadioCard (a `radiogroup` of `role="radio"` rows), each row showing
  its set's three marks with `DayMarkDrawing`, the mark without its button (K20). Press animation
  is a RadioCard with `columns`, short rows two to a row folded, and a box under it that plays the
  chosen animation on a pick or a press (K205), centred on its mark, not the button with its caption. The pick is the account's (K206).
- **An item's own page** (K64, K65, K319, the ItemPage card). The handoff has nowhere to keep more
  about an exercise or a food than its row. `ItemPage.vue`, at `#/item/<section>/<id>`, is in
  its own compact sizes (K330: `--set-*` and `--fs-title` set on `[data-slot='item-page']` and the
  compact PageDialog in `src/styles/main.css`, each `max(Npx, N × u)`, fixed px folded) and, since
  K313, no page of its own: App.vue mounts it in the PageDialog over the week, `compact`, `height:
  'fit'` and with the account's `sectionLook` (the dialog's own paragraph is below). Its layout
  began as option A of the mockup `261101-item-page`, rows like Settings (K65; K64 first built
  option B). Each section is its heading over its content (`SECTION` in `src/lib/itemPage.ts`;
  `ROW`, the 344u name column of `--grid-name-w`, stays for the New tracker page). On a laptop
  the sections sit in two columns, each a list (K327): `columnsOf` in `src/lib/itemSections.ts`
  splits the arranged order by the arrangement's `left` keys (the plan alone by default), and a
  column with nothing shown is left out. Folded (`useMediaQuery(FOLDED)`) it is one column in the
  order. How the sections are set apart is the account's look (K326): the page and the dialog carry
  `data-section-look` (`tiles`, `dividers`, `bands`), and main.css draws each. The fields sit in a
  label column (K321): ItemPage provides `LABEL_COLUMN` (`src/lib/labelColumn.ts`), and TextField,
  SegmentedControl and GroupField then draw the label at the left, `--label-col` wide (112u,
  K330), `--label-gap` before the value; the read-only lists use `PAIRS`, a dt beside its dd. On a
  laptop the name goes to the dialog's head (the selector PAGE_DIALOG provides as `name`, `Teleport
  defer`), under the dialog's title, the type, "Exercise"; folded it leads the body. Where the
  group shows is the account's `groupLayout` (Settings › Labs › Activity group). In the name line
  (K407, the default) a GroupField with `place="name"` sits right after the name in
  `[data-slot="item-name-line"]`, wrapping under it when the two don't fit: no label, "(Upper
  body)" in the name's serif at its size, weight 400, or "Add to a group" in the sans, the field
  unseen over the words and opening in place on a press (the input keeps the name "Group"). In the
  Section layout (K408) it is the Group section instead, below. The dialog's `beside` place is
  unused. The
  sections come in this order (K104 put the plan first):
  - the plan: its numbers a box each, its label over it (`PlanFields.vue`, K406; rows under 440px,
    K348), or a food's or a habit's goal as a sentence (K428), its other controls one to a line
    beside their labels, Recommended (a DaysField, K417: the details' days, so no day the plan
    changes from applies to them; when their number
    differs from the goal, `goalDaysText` in `src/lib/words.ts` gives the line under them, K429). A box left by a press is saved as the press lands
    (`useAfterPress`, K430), since saving changes the page's height and the centred modal moves.
    A programme's activity has the same section (K505, `ItemProgramme.vue`), its numbers saved into its programme
    (§8);
  - Group (K408), only in the Section layout and only where an item can be grouped (a strength or
    mobility item in the week, or a new one; never a programme's): first in the right column on a
    laptop, after the plan folded. Its heading line ends, while the item is in a group, in "Remove
    from group", a quiet Button with a minus-circle icon that clears it; under the heading a
    GroupField with `place="section"`, and under that a line in `ink-secondary` naming the group's
    other items in plan order ("With Pull-ups, Dips and Rows.", `groupMatesLine`), none when it is
    alone, or "Activities in a group fold together in the week." while in no group. In the name-line
    layout the page draws no Group: it hands `useTileArrange` the arrangement through `leaveOut`
    (its `shown` option, so counts and steps cover the tiles on show) and saves through `putBack`,
    so Group keeps its place for when the layout changes;
  - Notes, at the page's text size (`--set-text`), formatted and editable where they stand: a
    NotesEditor (K254), saving markdown as you type (below);
  - Details, the type's fields, saving as you type, where a web address in Link adds "Open
    youtube.com in a new tab";
  - Recent weeks (`RecentWeeks.vue`), up to eight weeks ending with the opened week, never before
    the item's first plan. Every mark counts toward a week's count, missed included (K9, K65), but only a green day
    on a food or a habit (K425).
    A counted day shows its count, read against that day's sets in that week's plan (K198, K199):
    after a change from Wednesday, Monday's count reads against Monday's sets.

  That is the default order. **Options** (K66, K380), a quiet Button at the left end of
  the dialog's foot (K385; the page teleports its foot there, `Teleport defer`, to the selector the
  dialog provides under `PAGE_DIALOG`), puts the page in arranging: a line saying the choice is every exercise page's (or
  every food page's), then the page's own tiles in their columns (K334, §6.9), hidden ones faded.
  Each tile's heading line holds a grip ("Move Notes", RowGrip with `tile`), the heading and a
  Switch, "Show" (named "Show Notes"); the tiles' content is `inert`. A drag by a grip moves a
  tile within its column or across (K327's `left`); the keyboard carries it with Space, the
  arrows and Space. Folded, one column in the order. The arrangement's `left` is sent with the
  settings and stored with `order` and `hidden` (`item_sections.py`). A Show change, a drop and a
  keyboard tile put down call the planner store's `setArrangement`, so every page of the type
  follows and it syncs as a settings operation. The button reads "Done" while arranging; Done or
  Escape leaves (the next Escape closes the dialog, K313); Escape with a tile carried puts it back
  first. Outside arranging the page renders only the shown sections, in order, so print follows
  too; with none shown it says "Every section is hidden. Press Options to show one."

  The plan section edits the week the planner shows through the trackers store's own actions
  (`updateItem`, `changeTarget`), so a change shows in that week's row and in the weeks after it with no plan of
  their own, and the page says so. Its heading is "This week's plan", or "Plan for the week of 19
  October" for another week. An item not in that week (an old address, or an item since removed)
  shows "Latest plan", read-only, from the closest week whose own plan holds it: the latest at
  or before the week opened, else the earliest after it (K196). Its notes and details are read
  from that plan's week, not the week opened.

  **The notes** (K254–K256, mockup `261209-inline-edit`) are a NotesEditor
  (`src/components/ui/notes-editor/`), for an item in the week the page shows; an item not in it
  shows them read-only, rendered by `renderNote`. The editor is Tiptap (pinned exactly, with
  `marked`) set up in `src/lib/notesEditor.ts`: the starter kit without headings, rules and
  underline, and a `marked` instance of the notes' own that reads with `breaks` on (as
  markdown-it renders them) and reads a heading's "#", a rule, raw HTML, a table and an image's
  "!" as the words they are, and a checklist's "[ ]" too. A note read and written back renders the same
  under `renderNote` (`src/lib/__tests__/notesEditor.spec.ts`), and focus going in and out of a note
  without an edit saves nothing (K450). Each edit emits markdown, its trailing space trimmed;
  the page saves it through the details store with the same limits and messages as before (20,000
  characters, the count from 19,000, the 32 KB check) when the editor emits `blur`, and from
  `onBeforeUnmount` or a hidden tab if they still have focus (K259). The page's notes are plain
  words in the sans, upright, with "Add notes" (the editor's `placeholder`) while empty (K262,
  K264, K267). A change from elsewhere replaces the text
  without being written back. Selected words get the FormatBar (`src/components/ui/format-bar/`):
  Bold, Italic, Bulleted list, Numbered list, Link and Code, over the selection on a laptop and,
  on a touch screen (`pointer: coarse`), full width above the keyboard for as long as the notes
  have focus, placed by the visual viewport (K256). Its buttons keep focus in the notes. Link
  takes a web address only (`safeLink`), and says so under its field when it gets anything else (K480). ⌘-click opens a link in the notes; a plain click edits.

  **The name and Delete** (K120, K257, K332) are the same in Edit plan and outside it, for an item in
  the week the page shows: the page is the one place an item changes. The `<h1>` (`title-1` at
  `--fs-title`) holds a TitleField (`src/components/ui/title-field/`, `data-testid=
  "item-name-field"`): a `contenteditable="plaintext-only"` span named "Name", so a click puts the
  cursor in the name where it lands, with no fill (K262) and nothing beside it (K261). Enter or a click away saves the trimmed
  name into the week's plan (`updateItem`), not per keystroke; Escape puts the old name back (and
  stops there, so arranging stays on). Enter on an empty name shows "Enter a name." under the
  title and keeps the field; a click away from an empty name puts the old name back. A rename
  from elsewhere replaces the name only while it is untouched. An item not in the week, or a
  programme's, has the plain title. The dialog's foot ends the page (K332), outside the
  arrangement and hidden while arranging: Add another on an item just added there, then Remove,
  the danger Button (K333, K384) with its tooltip, then Save (K377). Options starts it (K385). Save (`finish()`) adds a new item or
  saves the name, flushes the notes and details, and emits `close`; a missing name or a field with an
  error keeps the page open, focus on it. While Save is pressed the name's blur waits for its click
  (`onSavePress`), so Save can say a name is missing; a press that ends in no click does what the blur
  put off (K389). A new item whose page goes away in the middle of a press is not added. Remove asks through `useConfirm` ("Remove <name>?", `removes`, K384),
  notes the week, and removes the item and leaves for the week (`leaveForWeek`) only when that
  week still shows. PageDialog's foot hides while empty, so an item not in the week and a programme's
  activity show Options alone; a new item's holds Options and Save.

  **A new item** (K104, K259, K260), at `#/new/<section>`, is the same `ItemPage.vue` with no
  `itemId`: what the sidebar's Add, A and Edit plan's Add open. The head is the dialog's (×
  alone; no Back, Add or Cancel); the type line, "New exercise", is the dialog's title for a
  screen reader only (`titleHidden`, K367), so the head starts with the name, an empty
  TitleField with "Activity name" in it, which takes focus (K258). Every row shows, the plan even when the type hides it, but Recent weeks,
  hidden while it has no marks (K332); the foot has Options and Save (K377, K385). The plan, notes and
  details are held on the page. Enter in the name, or a click away from a name, calls `add()`:
  the trackers store's `addItem` with the plan (the kind's start for a plan with an error), then
  the details store's `add` with the notes and fields that fit, then `history.replaceState` to the
  item's address, so the same component stays mounted, focus stays put and Back still goes to the
  week. From then on it is the item's page (`createdId`), saying "Added to this week’s plan."
  until left. Enter moves focus to the foot's Add another (K332). Add another emits `another`: App
  replaces the address with `#/new/<section>` and bumps the new page's key, so a fresh page mounts
  in the same dialog with its empty name focused. The row shows in the week behind once the name is
  entered, on Enter or a click away, not per letter. App keeps the dialog's kind as `new`, so closing it puts focus on the Add that
  opened it: an empty tracker's own Add, else Menu, the band or Edit plan's line naming the
  tracker (on a short screen the tracker's line's Menu; App's `menuFor`, K373, K374).

  **Saving** (K259): every typed field saves when it loses focus. TextField and the plan's fields
  emit the native `change`; the notes the editor's `blur`; the switches save as they are pressed.
  The fields are TextField's `plain` variant (K262). The plan's number rules (K269) live in
  `exerciseForm.ts`: `wholeOnly` keeps digits and a point or comma as typed, and `wholeNumberError`
  says "Enter a whole number."; Times a week (0 to 7, typed, K266) and Weight's Bodyweight | In kg
  switch (`inKg`, K268) are in `PlanFields.vue`.

- **The page's address and focus.** App opens the page for an address whose section is a registry
  section and whose id the API could name, once the data shows the item is in the visible week or
  in some week's plan. Any other `#/item/…` address opens the week and drops the hash, as does an
  item another tab removed from every plan. Arriving moves focus to the item's name. Opened from the
  week, App marks its history entry (`markFromWeek`), so closing the dialog goes back through
  history and the browser's Back agrees. Opened from an address, closing replaces the entry with
  the page under it. Either way focus returns to that item's name in its row. The new item page's
  `#/new/<section>` (`newItemHref`, `parseNewHash`) works the same way: the dialog's ×, Escape, a
  press on the scrim and an item page's Remove all leave through `closeSheet` and `leaveForWeek`
  (`src/lib/routes.ts`), and back on the week focus goes to Menu, the band naming that tracker and
  the page resting on its screen (App's `menuFor`, K302, K373), or on a short screen to the
  tracker's line's Menu (K374). Signing out on the page drops the hash, as on Settings.
- **The page dialog** (K319, the Dialog card's Page size, `src/components/ui/dialog/PageDialog.vue`).
  `PageDialog` is Reka UI's modal Dialog in the middle of the window: 960u wide (960px at
  1280 × 800; `width: 'wide'` is 1120u, Settings', and `'narrow'` 720u, Profile's, K339), never wider than the window less `--page-dialog-x` a side, and the window's height
  less `--page-dialog-y` (48u) at the top and the bottom (`height: 'fit'` makes it as tall as its
  content, as New tracker is and the activity pages are). `compact` (K330) gives the head a `line`
  under it, smaller padding and ×, and two more places under `PAGE_DIALOG`, `name` and `beside`:
  ItemPage teleports the name, with its group after it (K407), to `name`; `beside` is unused since
  K407; `sectionLook` sets `data-section-look`. Its scrim is the system's (`data-slot="page-dialog-scrim"`); a press
  on it closes the dialog. Folded (a phone or an upright iPad) it covers the screen. The week
  behind doesn't move: Reka locks the page's scroll, and wheel and touch events inside the dialog
  or on the scrim stop there, so the screens' sprint and swipe (K38, K98) never hear them. It
  prints alone. Its head holds the title (the kind, `kicker` drawing it as a small label; New
  tracker's in `title-2`), and ×; its body scrolls; a `foot` holds the content's buttons, teleported to the
  selector it provides under `PAGE_DIALOG` (New tracker's Cancel and Add tracker; ItemPage's
  Options, Remove and Save, K385). `split`
  (Settings) leaves the body's scroll to the content: Settings' tab list stays put beside its open
  part, `[data-slot="page-dialog-part"]`, which scrolls. The title
  names the dialog. On open focus stays where the content put it (the name), else goes
  to the body's first control; on close it goes to what had it as the dialog opened, or where the
  consumer says (`close-auto-focus`: App's `sheetClosed`, Menu or the activity's name). Escape closes it, after a field's own Escape: the name puts back a changed name
  (K262) and Arranging ends first; Escape in a name with nothing to put back asks ItemPage's
  `close`, which App answers with `closeSheet`.
  **The address.** App's `sheet` is `item`, `new`, `tracker`, `arrange`, `settings`, `profile` or null, from the address, and the
  dialog opens once the data is here, signed in, with no link's screen in front. `#/new-tracker` is
  `tracker` only when the window isn't folded (`inDialog`, App's `folded` media query); folded it
  stays the New tracker page. `#/customise-trackers` is `arrange` by the same rule (K431). The week
  under it keeps its tracker on show as the order changes, and rests on it again as the dialog
  closes, since the browser's Back puts the old scroll position back. The dialog opens over `base`, the
  address of the page on screen: the week as a rule. The dialog's history entry notes that page's
  address under `trackerPanelOver` (`markPanelOver`), so a reload, Back and Forward put the dialog
  over the same page; an address from outside, with none noted, has the week under it. `closeSheet`
  goes back through history when the dialog was opened from the week (`cameFromWeek`), else
  replaces the entry with `base`; a `closing` flag keeps it to one Back. Every entry the app has shown
  carries `trackerSeen` (`markSeen`, `entrySeen`), and App marks how an entry was opened only while
  it is new: Back and Forward onto an old one leave its marks as they are. An address naming no item
  (`dropSheet`) drops the dialog and keeps the page under it. Signing out forgets both.
- **The name is a link.** In the week and in Edit plan, each row's name is an `<a href>` to its
  item's page (`data-slot="item-link"`). It looks as it always has, underlines under the pointer and
  prints as plain text. There is no Edit button and no Remove or Delete in the grid: the page is where an item changes (K104, K120). In the grid the link is the
  name cell's widget, so Enter opens the page in one press, and F2 reaches the cell's other controls
  (§6.5).
- **Config mode and normal mode.** Normal mode, the default on every load, only marks cells. The
  sidebar's Edit tracker (Edit programme on a programme, K519), E, or the keyboard's hidden button of the
  same name (K82, K91, K369) turns on
  config mode (Edit plan), where the bar is in view. The green Save at the end of its line (on a
  short screen, of each tracker's title line, K374), the sidebar's Finish editing, E, Esc or the
  hidden button (reading "Save") turns Edit plan off (K371). No long press, double-click or
  handle opens it (K292). `useShortcuts`
  (`src/composables/shortcuts.ts`) carries the week's keys: E, Esc (full screen first, then Edit
  plan), F full screen (Print is the browser's ⌘P), and A for the new item page of the tracker on show, as the week's + opens it, in
  both modes, or on a short screen the Add button of the screen showing most (K318, K346), D the question that removes the tracker on show (K383;
  D is AppSidebar's), and ← and → for the previous and the next week, unless
  focus is in a grid, a SegmentedControl, tabs, a menu, a list or a slider, which move by the
  arrows themselves (K133). On a touch screen `useWeekSwipe` (`src/composables/weekSwipe.ts`)
  does the same for a sideways swipe (K231), but on a phone's strip of days, which scrolls (K252): passive touch listeners judge the finger when it
  lifts, at least 60px sideways and twice as far sideways as up or down, so the page's own scroll
  and snap are untouched; a swipe in a field, a dialog, a popover or a sideways scroller, or on a
  pinch-zoomed page, stays theirs. With a trackpad a swipe comes as wheel steps more sideways than
  up or down (K272): a non-passive wheel listener takes them from the browser (and sets
  `overscroll-behavior-x: none` on the root while the week is mounted), so Back and Forward don't
  fire, and `SidewaysSwipe` moves one week a swipe once it has gone 40px, ignoring its momentum
  with `MomentumWatch` by speed alone (a late step merged while
  the page redraws looks like a mouse wheel's click). `App.vue` adds H for the Today screen (K432), B for back, M and Q for the sidebar, C, T, R, P and S for their pages (K399, K431), L for Settings on Labs (K396)
  and ? for the list of every shortcut (`ShortcutsDialog`, its content `shortcutList` in
  `src/lib/shortcutList.ts`, K383), signed in, on every page. `ownedElsewhere` leaves a key alone in a field,
  with Ctrl, ⌘ or Alt, repeating, mid-composition, or while a dialog or popover is open. In a dialog, App's Q and X press its ×, or, where the activity modal on a laptop has none, PageDialog's unseen close in its place (`dialogForKey`, `closeDialog`, K395, K404); a dialog with neither gets an Escape. Esc goes
  back from Settings and Profile folded, Ask, Programmes, an overview, the builder and a Work page (K323):
  `useEscapeBack` (`src/composables/escapeBack.ts`), on while one of them is on screen and no
  PageDialog is open, presses the page's own Back, the one control marked `data-page-back`. Esc
  and Back then share the history step and the focus return (`OPENERS`, `bandIcon`), and a nested
  page steps back one level, as its Back does. A field with focus is blurred first, so it saves as
  a press on Back would leave it. Esc stays with an open dialog, confirm, menu, list of options or
  popover, and with a handler that took it first (`defaultPrevented`); a field counts as the
  page's, since none of these pages uses Esc in one. New tracker's page keeps its own Escape
  (K322), which runs first. The sidebar's
  Manage trackers holds the tracker on show's Delete tracker (named "Delete tracker Strength", asked
  first), which follows the tracker as the screens move (`useTrackerOnShow`, K316, K369, K375), and
  its first group the tracker's Add; the A key opens the add page too (K318). Edit plan puts the daily target right
  after the title: a Stepper at max(44px, 40u) reading "4 per day", its label ("Exercises a day",
  "Foods a day") for a screen reader only (K56, K63, K309). The week beside the titles is left out there. An item is added on the new item page, and changed
  and removed on its page (K64, K104, K120), so rows have no Stepper and no Remove: Edit plan's grid
  has the week's columns. The mode is not saved, so the
  app always opens ready for ticking.
- **Exercises and foods are editable.** The handoff had no way to change an item after adding it.
  The item's page changes everything about it, the same in both modes: its name (its title, K257),
  its plan, and Delete (K104, K120, K332). The Edit dialogs of K54 are gone. Sets and
  weight can be left empty (an empty weight shows a grey "Bodyweight" placeholder; no field is
  marked optional), weight in kg; the sets/reps chip and the weight chip are separate so they
  wrap in the narrow name column.
- **Steppers mark their bounds** (goal 0/7, daily pick 1/8) with `aria-disabled` and ignore the
  click there. `disabled` would drop keyboard focus mid-press. The store still clamps as a backstop.
- **Today refreshes.** A one-minute tick and `visibilitychange` both call `refreshNow`, which
  updates `now` only when the date has changed. When a new week starts, another week on screen stays
  on screen: `weekOffset` counts from this week, so it is counted again. A tab left open past midnight moves today (its tab
  stop and screen-reader name) within a minute, and the Today screen's lists with it.
- **Export and import live in Settings.** Before accounts, data lived in one browser and the export
  file was the only way to move it or back it up. It is still each person's own copy of their data.
  Import is additive by design: restoring an old backup over newer data cannot lose the newer
  data.
- **Tabs stay in sync** through `storage` events on the user's cache key: a tab adopts another tab's
  state instead of overwriting it, and their writes share one outbox (§7). The plan had proposed a
  `BroadcastChannel`; the cache already lives in `localStorage`, whose events carry the same news
  with no second channel to keep in step.
- **Every tracker is a screen of the same week**, in position order, sharing the week navigation
  and the print sheet (K123).
- **No Picked row, no dates in the header** (K28, K29): the grids show each day by its name alone,
  and nothing counts a day against the daily pick. A day that reaches it turns green instead
  (K30): `TrackerSection` passes `metDays` to the grid for a tracker with a daily target, which
  draws the day's name in `pen`, underlined (K60). The rule is `metDays` in `src/lib/tracker.ts`:
  a day is met when the items marked on it reach the tracker's daily target. The day names are
  max(20px, 27u), the rows' name size. Each tracker keeps its own target (K123); the `exercise` and
  `diet` trackers' also stay in the settings `dailyPick` and `foodPick` for older tabs (K57). **Daily goal** (K85), `dailyGoal` beside them, turns all of it off: while it is
  false both grids get no met days and Edit plan shows no Stepper, and the picks are kept. Like
  `goals`, a tab sends it only once it knows it (from the server, its cache or the person):
  `PortableSettings.dailyGoal` is optional, absent reads as on, and the API keeps the saved value
  when it is absent, so a cache from before it can't switch it back on. The sections have no weekly figure (K31), Settings no totals switch (K32), and the grids no Week
  column (K33). The Header has a Full screen button where the browser supports one and the window is at least 640px wide (K34, K160).
- **Print is the light theme on white paper, from either theme** (§6.7).
- **Narrow screens.** Folded (held upright under 1000px wide, or under 760px wide), the navbar
  puts the week across its first row (by CSS order), "View current week" after it or, without room, under
  it (K130). There is no wordmark on any screen (K81). The markup keeps the desktop order, which is the
  tab order. Held upright under 1000px wide,
  or on any screen under 760px wide, the grids fold (K26): each row's name line spans the seven
  days above its boxes, so nothing scrolls sideways down to 320px. A phone opens on the week, like
  every other screen, on its Today screen (K432). This supersedes the phone's Today list and the
  sticky name column (K5).

## 6. Styling and the design system

Tailwind CSS 4, through `@tailwindcss/vite`, on the design system in `brand/design-system/`
([brand.md](brand.md)). Components style themselves with utility classes in their templates and
have no `<style>` blocks. Everything global is in `src/styles/main.css`.

### 6.1 Tokens and roles

- **Generated tokens.** `npm run tokens` writes `src/styles/tokens.css` from
  `brand/design-system/project/tokens.json` (through `scripts/design_preview.py --tokens-css` with
  `--dark-selector .dark`) and drops the generated `@font-face` rules. It holds every role's light
  value on `:root` and dark value on `.dark`, spacing, radius, the font
  families and the type-style classes. Nobody edits it by hand, and `.prettierignore` keeps
  Prettier off it, so a regeneration diff is always the tokens' own change.
- **Role utilities.** `main.css` imports Tailwind, then `tokens.css` into Tailwind's `components`
  layer (above the theme, below the utilities), then maps each role to a
  Tailwind colour in `@theme inline` (`--color-canvas: var(--canvas)`). Templates write
  `bg-canvas`, `text-ink-secondary` or `border-control-border`, and both themes follow without
  `dark:` variants. The roles are `canvas`, `panel`, `tile`, `line`, `control-border`, `ink`,
  `on-ink`, `ink-secondary`, `error-ink`, `focus`, `pen`, `pen-partial`, `pen-missed`,
  `caution-ink`, `paused-ink` and `scrim`. `paused-ink` draws only a pause: the programme grid's
  "Paused until …" line (K166), and the lead of the week view's paused row and of the item page's
  lede (K169). tokens.css still declares `edit`, which drew Edit plan's line along the window's top
  (K112, K273) until K314 took the line away; nothing maps or uses it.
- **No palette.** `--color-*: initial` switches Tailwind's default colours off, keeping only
  `transparent` and `current`, so a palette class such as `bg-red-500` or `text-white` generates
  nothing. Every colour on screen comes from a role.
- **Rest roles** (K218, K225). Each of the four rest colours is two tokens, `rest-<colour>` (the ink:
  the day's name and "rest") and `rest-band-<colour>` (the band and the swatch), plus
  `rest-hover-<colour>` (the ink at 8% over the band, K229), each with a light and a dark value.
  `App.vue` sets `data-rest-colour` and `data-rest-look` on `<html>` (§3), and `main.css` maps the
  colour to `--rest`, `--rest-band` and `--rest-hover` (utilities `text-rest` and `bg-rest-band`),
  and the look to `--rest-paint`: the band, or `transparent` for Name only, which also swaps the
  hover for `tile`. Green applies before any attribute is set. The band is each cell's own
  background, on screen only (K224, K228): the heading cell paints it as a background colour, a day
  cell as a gradient of the one colour, so padding never shrinks its DayMark, and a paused row's
  single cell as a gradient with stops in the rest days' columns. The design system's gate holds
  every pair to its contrast.
- **Dark variant.** `@custom-variant dark` keys `dark:` to the `.dark` class rather than the media
  query, so the Light and Dark settings can override the OS. `public/theme-init.js` sets the class
  before first paint, and `App.vue` keeps it in step afterwards.
- **Type.** The type-style classes (`display`, `title-1`, `title-2`, `body-large`, `body`,
  `caption`, `label`, `note`) come from `tokens.css`. `main.css` adds the note's italic and the
  smaller `display` below 640px, in the same layer, so a utility beside a type class wins. One
  block is unlayered on purpose: the page sizes of Settings, an item's page and the dialogs (K51,
  K65, K55), scoped to `:is([data-slot='settings-page'], [data-slot='item-page'],
[data-slot='dialog'], [data-slot='confirm-dialog'])` and keyed on the primitives' `data-slot`
  names, so it beats their fixed utilities there and nowhere else. After it, one rule gives the item
  page's notes field NoteEditor's skin: a `tile` fill and the italic serif at the page's text size
  (`--set-text`), at least 240u tall. Numbers use `tabular-nums`. The fonts are the Fontsource variable
  packages, imported in `src/main.ts` so Vite bundles them under `/assets/` (the CSP allows only
  `'self'`), with the latin files preloaded in `index.html`.
- **Shape, focus and scroll.** `rounded-sm`, `rounded-md` and `rounded-lg` follow the radius tokens,
  and `shadow-overlay` is the one shadow. A global `:focus-visible` rule draws a solid 2px `focus`
  outline at a 2px offset on every interactive element, but not after a shortcut (K409, §6.5).
  `scroll-padding-top` on `<html>` keeps
  keyboard-focused content from scrolling under the sticky navbar; on the planner's screens it is
  0, since the navbar is out of sight there.

### 6.2 The marks' pens

`pen`, `pen-partial` and `pen-missed` are ordinary roles with fixed values (K10), mapped to
`text-pen`, `text-pen-partial` and `text-pen-missed`. A mark is a kind with its drawing (`Mark` in
`src/lib/storage.ts`): `great`, `partial` and `missed` are the zigzag, and `-solid` or `-hatch` names
the others (K17); `markKind` and `markDrawing` read them back. For a marked day `DayMark` fills the
mark's drawing (`MARK_DRAWINGS`, traced outlines filled with `fill-rule: evenodd`) in its kind's pen
(`MARK_PENS` in `src/components/ui/day-mark`), then draws the box over it. The ink runs a little
past the box. The device's mark set (`markSet` in the planner store, passed to DayMark as `set`)
changes only the drawing (K20, K21): `markLook` gives the zigzag or hatch drawing (squiggles, which
draw a stored solid fill as the zigzag), the solid drawing (Filled in, K141), or a tick or face
symbol (`MARK_SYMBOLS`) stroked in the pen, or stamped: the solid drawing in the pen with the
symbol in `canvas` (in print, the light canvas). In the week each drawing turns and tilts by
its `seed`, the item's id and the date (`markVariation`, K203). The button's presses come from
`pressHandlers` (`src/lib/presses.ts`, K201): a press is `add` as it comes up, a long press
(500ms, within 10px) `back` as soon as it is long enough, and the third of three presses each
within 400ms `empty`; the click a pointer press ends with is ignored, any other click is `add`,
Backspace is `back` and Delete `empty`. It emits `toggle` with the press, then, for an `add`, waits
for the update and plays the account's press animation over the button when the box gained a set or
landed on great (`animationPen`, `playPressAnimation`, K204). The planner store's `pressAnimation`
is the pick, or Pop unpicked and None when App's `useMediaQuery` reports reduced motion (K205); the stores step the day
with `cycleDay` (`nextMark`, `prevMark`) or `countDay` (`nextCount`, `fewerCount`)
(`src/lib/tracker.ts`) over `cycleFor(type, markSet)`, which reads
the type's `cycle` from the registry. The cycles live in `src/lib/trackerTypes.ts`, and `tracker.ts`
re-exports them. In the squiggles `EXERCISE_CYCLE` is every zigzag and hatch mark, drawing first; in
Filled in the solid fill's kinds once (`EXERCISE_FILLED_CYCLE`, K141); in a symbol set the plain
kinds once (`EXERCISE_KIND_CYCLE`). A food or a habit steps `YES_CYCLE` or `LIGHT_CYCLE` in every
set (K424), and `markLook` gives yes a tick, no a cross and a traffic light no symbol. A drawing another set chose steps on from the first of
its kind there.
`isDone` is true for any mark; the totals count what `markCounts` does. [brand.md](brand.md) §4 has the values.

### 6.3 The primitives

`src/components/ui/<name>/` holds the shared components, one folder each with the `.vue` file and
an `index.ts`. They are shadcn-vue (K1): owned source on Reka UI, added with the shadcn-vue CLI
(`components.json`: the Lucide icon library, `src/styles/main.css` as the stylesheet) and restyled
to the tokens and the cards. `cn` (`src/lib/utils.ts`) merges a consumer's classes over a
component's own.

| Group      | Primitives                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Basics     | Button (primary, secondary, quiet, danger (K333) and save (K377), 44px tall, `sm` 36px from 640px up), IconButton (44px, a required `label`; a toggle's `aria-pressed` draws nothing of its own, K315; a link with `href`, K296; the `week` size, K305; `name`, its words under the icon as a BarAction's tile, K336), TextLink, Tabs with TabsList, TabsTrigger and TabsContent (K119; `orientation="vertical"`, upright down the left, K339), BrandMark, BarAction (the Header's actions, K47: icons only with a Tooltip, or `named`, K336) |
| Forms      | TextField, TextArea, SegmentedControl (TextField, SegmentedControl and GroupField beside their label under `LABEL_COLUMN`, K321), Switch, Checkbox (K191), Stepper, RadioCard, ColourSwatches (`colour-swatches`, a row of measured colours with None first, K435), FromDay (`from-day`, the day a plan change counts from, K286), DaysField (`days-field`, an activity's recommended days, K417) |
| Overlays   | Dialog (and its Page size, PageDialog, `page-dialog`: a page in a modal 960u wide and the window's height, K319; wide for Settings and narrow for Profile, K339), ConfirmDialog with ConfirmHost, ShortcutsDialog (every keyboard shortcut, opened by ?, K383), Popover (its title in `label` for a short choice, `heading`), Menu with MenuItem (K106), Tooltip (`tooltip`, an icon's name in words, in place, K312; `disabled` while the control shows its name, and TooltipGroup, one timer for the bar's or the band's icons, K336) |
| Pages      | PageHead (`page-head`, the top line of every page but the week: Menu, the way back by name, the title, K397), Sidebar (`sidebar`, K369; `current`, the page on screen, K398) |
| Planner    | RowGrip (`row-grip`, the grip that moves a row, a tile or a tracker, K276), TitleField (`title-field`, a title that is its own field, K257), NotesEditor (`notes-editor`, an activity's notes, typed in place, K254) and its FormatBar (`format-bar`, K256), DayMark (a changed week's day `amount`, K287), Chip (a changed week's `parts` and `said`, K287), PositionDots (`position-dots`, a ring for each screen, the one on show filled, K443), SectionHeader                                 |
| Feedback   | InlineMessage, Banner, DemoNotice (`demo-notice`, the visitor demo's line, K217)                                                                                                                                                     |
| Programmes | ProgrammeGrid (`programme-grid`, the plan's weeks, K142), ChangeSheet (`change-sheet`, the two-step change, K144), ProgrammeChart (`programme-chart`, an activity's step chart, K145), WorkChart (`work-chart`, work week by week, K180) |
| Ask        | Transcript (the turns in rows, answers through `answer()` in `src/lib/markdown.ts`), AnswerProgress (main.css's `pen-write` keyframe), QuotaChip, SidePanel (S1), HistoryList                                                        |

The other cards are composed in the screens: Header in `AppNavbar.vue`, Panel in `AuthCard.vue`
and `ImportPrompt.vue`, WeekGrid in `TrackerGrid.vue` and `TrackerRow.vue`, PlannerScreen in
`TrackerSection.vue` (the class lists in `src/lib/screens.ts`), NewTrackerPage in
`NewTrackerPage.vue`, SettingsPage in
`SettingsPage.vue`, ProgrammesPage in `ProgrammesPage.vue`, ConnectionsSection in `ConnectionsSection.vue`, ConnectPage in `ConnectPage.vue`. Icons are `@lucide/vue` at a 1.5px stroke, `aria-hidden` beside words. A
primitive's colour transitions last 120ms at most, stop under `prefers-reduced-motion`, and name
the properties they animate, so the focus ring never fades in.

### 6.4 Confirmations

`useConfirm()` (`src/composables/useConfirm.ts`) asks a yes-or-no question and returns a promise:
true for the verb, false for Cancel or Escape. One `<ConfirmHost />`, mounted once in `App.vue`,
shows the open question in a ConfirmDialog (Reka's AlertDialog). A newer question answers an older
one false. `returnFocus` names where focus goes on closing when the control that asked has gone, as
after a removal. Removing an item on its page (`ItemPage`, K120) asks this way. `removes: true` makes the verb the
red danger Button with its bin, for a question that takes something away (K384). Sign out uses a ConfirmDialog of its own, on the Profile page and from the bar's profile menu
(`useSignOut`), because it shows the unsynced count, a busy state and an error. From the menu, a
sign-out the server refuses opens the same dialog with the reason, since the bar has no room for it. So do the Ask page's two removals (one conversation,
or all): Cancel returns focus to the bin that asked (its `data-history-delete`), and a delete moves
it to the next conversation's bin, else to New conversation.

A question never outlives what it asked about. It is answered false when the component that asked
goes away, and `App.vue` closes any open question (`dismissConfirm()`) when the signed-in user
changes, as when another tab signs in as someone else. Delete also notes the week before
asking and do nothing if the week changed while the question was open (past midnight on Sunday).

### 6.5 Keyboard in the grids

Each grid is one tab stop, following the WAI-ARIA grid pattern with a roving tabindex
(`createGridNav` in `src/composables/gridNav.ts`, run by `useGridNav` from `TrackerGrid`):

- **The stop** starts on today's DayMark in the first row (`[aria-current="date"]`), else the first
  day, else the first name or cell, else, in a grid with no rows, Monday's name (K227), and then stays on
  the last cell focused. A `MutationObserver` keeps
  exactly one stop as rows come and go.
- **Widgets.** A day cell's focus is its DayMark, and a name cell's is the name's link. Space and
  Enter belong to the DayMark. Enter on a name follows the link, opening the item's page in one
  press, and Space on it does nothing. A day's name in the heading is a widget too (K223): Space or
  Enter on it marks the day as a rest day, or unmarks it, and a locked day's name does nothing.
- **The heading row** joins the roving focus (K223), the rows being `table.rows`: the heading, the
  body and the footer. In the heading only a cell holding a widget is a stop, so the empty corner
  isn't. Up from the first row reaches the day names, and Up from a row's name lands on Monday's
  name. Home and End stay in the heading row, and Ctrl+Home goes to Monday's name. A grid with no
  rows keeps its one stop on Monday's name (K227), so the grid is still one tab stop.
- **Keys.** Arrows move cell by cell over the names and days, and never
  wrap. Home and End go along the row, Ctrl+Home and Ctrl+End to the grid's ends. An `aria-hidden`
  cell is skipped.
- **Groups (K279).** A group's heading is a widget: its button (`data-slot="group-toggle"`), on
  which Enter or Space opens or folds the group. Its folded boxes are `aria-hidden`, so the keys
  pass over them.
- **Grips (K276).** In Edit plan each row has a grip, a `RowGrip` button (`free` in
  `createGridNav`). The grid leaves grips out of its roving focus: each keeps its own place in the
  Tab order, and its own keys. §6.9 has what they do. A group's name in Edit plan
  (`[data-group-name]`, K282) is free the same way, so the arrows move the cursor in it.
- **The ring after a pointer press (K283).** A press focuses a DayMark, a day's name or a group's
  heading without the focus ring, but a browser rings it (`:focus-visible`) once any key is
  pressed, even a shortcut such as E. `useShortcuts` notes the element a pointer press last focused
  (document listeners for `pointerdown`, `keydown` and `focusin`, in the capture phase) and blurs
  it when a shortcut runs (`dropPointerFocus`).
- **No ring after a shortcut (K409).** `holdRing` (`src/composables/focusRing.ts`) puts
  `data-ring-held` on `<html>`, and `main.css` then draws no ring but a text field's. `useShortcuts`,
  `useEscapeBack`, App's dialog keys (Q, X, L), the sidebar's M and Q and the shortcuts list's ? call
  it, so a new shortcut in `useShortcuts` needs nothing more. Tab, an arrow, Home, End or F2 lifts it;
  lifted inside a dialog, it is held again once that dialog closes. Code that shows something with the
  ring (Tooltip, the day names' copy) asks `showsRing`, not `:focus-visible`.
- **Controls in a cell.** The other controls in a cell (the note's button beside the name's link)
  stay out of the Tab order. F2 on the cell lets them in; Enter stays the widget's own. Tab moves
  among them, and Escape puts focus back on the cell, or on its widget: the name's link, in a name
  cell.

"Skip to today", first in the tab order in `AppNavbar.vue`, focuses today's first mark: on the Today
screen (K432), else in the first grid that has today. In another week it takes the first day. Tabbing to it brings the navbar into view on the planner's screens.

### 6.6 The planner's screens

`App.vue` puts `planner-screens` on `<html>` while the planner shows outside Edit plan. That
class turns on main.css's `full:` variant. In Edit plan it puts `edit-screens` there instead, which
turns on the `edit:` variant (K99): each section is at least the window less the sticky bar, whose
height AppNavbar publishes as `--bar-height` from a ResizeObserver, with Edit plan's fixed rows
from the top. Settings and an item's page are ordinary pages that scroll, so neither has either
class. With it, each section is a screen (`SCREEN` in
`src/lib/screens.ts`: the window's height less the fixed week's `--week-band`, which has 24u for
the dots (`--week-dots-room`) in an unfolded window 900px tall or more, 36u from 1100px, K444, K499; a column that
starts at the top with the arrow to the next screen at its foot (K114),
and `data-planner-screen`) and its grid takes the height left (`SCREEN_GRID`). WeekHeader, before
the sections, is the fixed week: `sticky` at the top on the canvas, so the screens move under it
(K88). `bandHeight()` measures it while it is sticky, or else Edit plan's sticky bar (K99), and the
sprint takes it off the window's top, so each screen rests just under it. `useScreenSprint` (`src/composables/screenSprint.ts`) keeps the
page from resting across two screens. It stands on three files, all in `src/composables/`:
`screenGestures.ts` (what a wheel or a finger means, as numbers in and an answer out),
`screenPlaces.ts` (where the screens stand, and the marks on them) and `currentTracker.ts` (K356,
below). `screenSprint.ts` exports their names too. A wheel moves on by edge push (K345, below). A fling, and a wheel
step the browser won't let the page cancel, sprints as soon as the line between two
screens is a step (4% of the window, at least 16px) inside it, while it is still moving (K45); a finger on the
screen waits until it lifts; a scrollbar drag or the keyboard 120ms after the scroll stops (K38).
`sprintTarget` picks the place, in the direction of travel, and `sprintTo` moves there, setting the
position each frame so a fling's momentum can't carry the page past it. With a mouse or a
trackpad it takes `SPRINT_MS` (260ms), eased out; on a touch screen it takes `slideMs`, eased in
and out (K357, below).
#### 6.6.1 Moving between the screens

**Edge push (K345).** A scroll inside a screen stops at its edge (`edgeOf`: its
foot at the window's foot going down, its top under the band going up), and the rest of that
gesture is held there: `EdgePush.arrive()` marks the swipe (`SwipeWatch`, below) that moved the
page, and the rest of it, its momentum or a fast spin, is swallowed. Moving on takes a fresh push from the edge:
as many clicks of a mouse wheel as Settings › Labs › Scrolling says (K500: 2 at Sensitive, the default, 3 at Normal), or
`EDGE_WHEEL_SHARE` (0.30) of the window under the band on a trackpad, or `EDGE_SCROLLS` (2) swipes
in one push, however short of that share, each `SCROLL_PX` (30px) or more, at Sensitive only (K498). A page within a pixel of the edge
is at it, so a swipe's first part-pixel step there counts too. `push()` adds each step and forgets the sum after `EDGE_RESET_MS` (650ms)
without one, when the wheel turns back, or at another screen's edge. A mouse wheel's click (a step
of `CLICK_PX`, 10px, or more after `CLICK_QUIET_MS`, 25ms, of quiet, or any step in lines) is a
push of its own (K421). A click under 50px with the same swipe's next step right behind it was a
trackpad swipe's first step, and counts as pixels. A quick spin's clicks come closer than 25ms: after
a click of 50px or more, each step of exactly that size, or a whole number of them, is a click too
(`spinClick`, K437). Once clicks have moved on, the rest of that turn is held until the wheel pauses
for `WHEEL_MS` (150ms) or turns back. A spin that scrolled the page is still held. `SwipeWatch` tells a trackpad's new swipe from the rest of the last, by a rule
fitted to a recording of a MacBook trackpad (`src/composables/__tests__/fixtures/
trackpad-swipes.json`): a step after `SWIPE_GAP_MS` (90ms) of silence, or, once a swipe is
`SWIPE_MIN_MS` (200ms) old, a rebuild of speed inside its coasting (two steps running at least
1px/ms and twice as fast as the slowest since its speed fell to a quarter of its peak). A step
back under `SETTLE_PX` (6px) from a swipe that has moved the page is the fingers settling, and is
held. The same rule serves a new push inside a move's momentum (K95); `MomentumWatch` serves the
week's sideways swipe (K272). Nothing moves on while a sprint runs (K96). `moveOn` sprints to the next screen's top
(`rest`) both ways, or wraps round (K92); the wrap rests on a screen's top in both directions too.
A scroll the wheel didn't make (a fling, an uncancellable step, a scrollbar drag, the keyboard)
still goes through `sprintTarget`, which sends a move up to the earlier screen's top (K116).
A scroll that keyboard focus made (Tab to a control out of sight, `restOnFocus`) rests on that
control's own screen with the control in sight, never on the next screen or on a tall one's top
(K432): Today has tab stops on every row.
The screens scroll the wheel themselves (K108): a step they let through is cancelled and scrolled
by `window.scrollBy`, because Chrome lets a page cancel only a scroll sequence's first wheel event
and sends the rest uncancellable once that one goes through, which left a swipe's momentum free to
carry the page past the edge. A pinch (Ctrl), a mostly sideways step (a Mac's Back and
Forward), a step over an inner area that can scroll that way, and one already uncancellable stay
the browser's. A wheel the other way stops the sprint and scrolls back (K89). After a resize or rotation, the page
settles on the screen that fills more of the window (K40). It replaced `scroll-snap-type: y mandatory`, which a mouse wheel couldn't
cross from the end of a tall screen. On a touch screen (`(hover: none) and (pointer: coarse)`) the
script mostly stands aside and main.css snaps instead (K98): `mandatory` with `scroll-snap-stop: always`, so
one swipe moves one screen and a fling keeps iOS's own momentum. The script still runs the arrows there,
turning snapping off while they move (`touchSnaps`, `snapOff`). The wrap round on touch is a snap
too (K100): an inert copy of the last screen stands above the first and of the first below the last
(`data-snap-copy`, snap points in main.css). Once the page rests on one (`scrollend`, or 120ms
still), `place()` jumps it to the same spot on the real screen. A MutationObserver remakes the
copy of a screen that changes, or all of them when the screens' class on `<html>` changes or a
screen comes or goes, waiting for rest if the page is moving. The screen the page rests on, when taller than the window, gets stops
inside it (K101, K102): `layStops()` adds an absolutely placed `data-snap-stop` mark at each of
`stopOffsets()` (every 80% of the window, and the screen's foot), snap points in main.css, because
iOS won't scroll freely inside a snap area taller than the window. An open group that fits in the
window under the band and the stuck day names gets a stop that shows it whole (K403):
`openGroupSpans()` measures each open group, from its heading's cells (less the day names) to its
last member's, and `stopOffsets()` brings a step that would carry past one unseen back to its top,
then steps on from there. A group's stop just after a plain step takes that step's place, and one
just before the foot goes halfway to it, so no swipe moves on only a few pixels. A group taller
than the window keeps the plain steps. Opening or folding a group changes rows inside the screen,
so the MutationObserver has the stops laid again. `snapsOn()` counts the same stops, so
`keepInView`, `carryEnds` and `holdTracker` rest where a swipe can. Every other screen, and every
copy, has none, so a swipe up onto a screen lands on its top. A swipe up from a screen's top onto a
tall screen frees that screen for the touch (K118, `tallAbove`, `data-snap-free`): its top mark,
`data-snap-top` in each section, is its one snap position, so the browser's fling ends at its top.
A copy is remade only when the screen it copies changes. A ResizeObserver on the body and the window's resize keep
them where they belong. A slow drag turns sooner than the snap would (K103): from `touchstart` the
script notes the snap positions (`snapPoints`) and the finger's places; while the finger is slower
than 0.3px a ms over the last 100ms, or still, and `turnTarget()` finds the drag has gone a fifth
of the window, snapping is off. On `touchend` the browser's smooth `scrollTo` carries the page to
the next snap point the way it went, and snapping comes back on when it rests there, or after
`GLIDE_MS`. A faster finger turns snapping back on, so a fling stays iOS's own. A `touchcancel` counts as a lift.
A finger moves on by edge push too (K345). While the page rests on a screen, `guard()` sets the
other screens' snap points aside, so a swipe or a fling that scrolls a tracker comes back to its
edge and never leaves it; `unguard()` restores them, and keeps the page where it was: WebKit on an
iPhone can move the page to its top as they come back. At an edge, the first `touchmove` that goes
`TAP_SLOP_PX` (8px) is cancelled, since iOS lets a page cancel only a touch's first move and a
tap's finger shifts a few pixels, and the script takes the touch: snapping goes off, and the
screens and the copies beyond each end follow the finger by a transform damped by `rubberBand`
(0.55 at first, less as the pull grows). A row of day names that has stuck under the band
(K344) holds its place, and one that has not moves with its screen until it does (`stretch`,
`stuckAt`); the copies of the names on sideways grids are raised over the grids' own (`raise`).
On lift, `pullTarget` moves on after a pull of `EDGE_TOUCH_SHARE` (0.32) of the whole window, the
finger's own travel counted, or `FLICK_SHARE` (0.12) when the finger is still going at
`FLICK_SPEED` (0.5px/ms) as it lifts. A shorter pull springs back (`springBack`): a script loop
that sets the stretch frame by frame over `SPRING_MS` (400ms) along `slideEase`, so the day names
stand where they would stick in each frame; at once when motion is reduced. A slow drag never
turns past the edges of the screen it began on. A drag the browser carries past the edge by
`EDGE_TOUCH_SHARE` of the window moves on, and a shorter one comes back to the edge (`overrun`,
by a smooth `scrollTo`, which keeps the browser's own speed).

**Only the current tracker shows (K356).** `currentTracker` (`src/composables/currentTracker.ts`) names the tracker
the band names; `useTrackerOnShow` reads it. Every other tracker's screens and the copies beyond
the ends and round the wrap carry `data-tracker-off`, which main.css hides at opacity 0.01 (not
0: WebKit drops a screen's painting at 0) on the week's screens, with a 100ms fade out and a 150ms
fade in (`FADE_OUT_MS`, `FADE_MS`), at once under reduced motion. A clear `::after` cover stops
taps on a hidden tracker; the screens keep their place, snap points and place in the accessibility
tree. A move makes its target current as it starts (`sprintTo`, `glide`, a wrap), and a scroll no
one sprints makes the tracker showing most current (`followCurrent`). A pull swaps at the move-on
point with the finger still down (`swapPull`, `pullReach`, `SWAP_SLACK_PX` 8, `FLICK_KEEP` 0.5),
and swaps back when it falls short. Keyboard focus into a hidden tracker makes it current at once.
Nothing is hidden on a short screen or in Edit plan, and the band, the bar and dialogs are never hidden.

**Touch slides (K357).** On a touch screen `sprintTo` takes `slideMs`: `TOUCH_SLIDE_MS` (500ms)
along `slideEase`, a cubic ease in and out, or longer where its middle would pass `PULL_PACE` (a
sixth of the window a frame), which is a slide of more than about 1.7 windows. `FRAME_CAP_MS`
(20ms) caps each frame's step of the course, so a late frame carries on from where the last
left off. It covers a pull's move on, the arrows and a wrap. The browser-driven glides (`scrollTo`
with `behavior: 'smooth'`: the slow-drag turn of K103, `overrun`, the glide of K116) keep the
browser's speed.

**The keyboard on a phone (K355).** `useKeyboardViewport` (`src/composables/`) reads
`visualViewport` while a dialog is open and gives the part of the screen that shows: its `top`,
`height` and the `bottom` the keyboard covers. It is null while nothing is hidden (a laptop, no
keyboard) and while pinch-zoomed. On a phone (folded) `PageDialog` takes its top and height from it; the card dialogs
(Dialog, ChangeSheet, RunActionSheet) take `cardInView` (`ui/dialog/index.ts`), which centres the
card in that part and caps its height there. When the keyboard opens, the focused field scrolls
into the dialog's view.

When a swipe rests partway into a different screen than the last one it rested on (`restingOn`),
`place(swiped)` glides on to that screen's top (K116). The app's own moves set `restingOn` so they
stay where they chose: `focusOnScreen()` rests the page on the focused element's screen
(`restOn()`: its top, its foot, or the element in the middle) before focusing with
`preventScroll`, which App.vue uses back on the week from the page dialog
(K111, K319); `screenInView()` names the screen showing most under the band, and App.vue notes it the
moment `configMode` flips (a sync watcher) and calls `restOnScreen()` once the new layout has
rendered (a post watcher), so Edit plan on or off keeps the tracker on show (K115); AppNavbar's
A key (`addHere`) opens the add page of the tracker on show, as the sidebar's Add does; on a short
screen, the screen showing most of itself (K346, K374). Custom variants in main.css carry
the layout, all screen-only so paper keeps the table: `screen:` (the WeekGrid is a CSS grid),
`full:`, `edit:` (Edit plan's screens, K99), `folded:` (upright under 1000px wide, or under 760px
wide) and `short:` (landscape, 540px tall or less, on the week's screens and Edit plan's alike,
K284), where each tracker's title is a line above its grid whether the week folds or not (K298).
`low:` is `short:`'s query on every page, for the sidebar's columns (K441).

#### 6.6.2 Sizes, rows and controls

- **Sizes follow the screen.** `--u` in main.css is 1 at 1280×800, clamped between 0.75 and 1.6.
  On a laptop or desktop it is then multiplied by Interface size (`--ui-share`, K410), never under
  0.75; `--g`, the rows' and boxes' scale, is not.
  The named sizes (`--fs-name`, `--grid-name-w`, `--screen-pad-x`, …) derive from it, and folded
  they switch to `--n` (1 on a phone, up to 1.4; 0.9 on a phone on its side, K251). Components set `text-(length:--fs-name)` beside a
  type class, so the class keeps the font and weight and the size follows the screen. The other
  families: `--bar-*` sizes the Header (K47, K306); `--week-ib` and
  `--week-ib-icon` the week's icons (IconButton's `week` size: the band's, the bar's, a title
  line's and the pages' Menu, 30u in 48u, never under 26px in 44px, a phone's exactly; K305);
  `--page-title` is every page's title, the band's size (K397). On a laptop
  `data-page-sizes="tracker"` gives Programmes, a programme and Work the week's text sizes and the
  activity modal's controls (K402). `data-page-column` centres a page's column, `--page-col` wide,
  under its full-width top line. `--set-*` sizes the Settings and Ask
  pages' and the dialogs' type and controls (K51, K55), and Settings' dialog has the activity modal's (K411); `--edit-ib` and `--edit-ib-icon` the
  pages' IconButtons: a dialog's Close, arranging's moves (K54's row
  button; K104 dropped the edit button's `--grid-edit-w`, K120 the Remove column's
  `--grid-remove-w`). Elsewhere on screen (the style guide) `--grid-row-min` and
  `--grid-row-max` are a fixed max(76px, 100u) (K54); paper keeps its 76px cell.
- **Edit plan at the view's size (K281).** Edit plan shows the Mon–Sun week, but its rows and
  boxes stay the size the view it was opened from gives them, so opening and closing it moves no
  row. main.css gives `.edit-screens` the planner's row rules (least 56px, 52px short, less in a
  tight list, K303; tallest
  82u, 74g with a mouse, or 1.25 × the view's day width, K347), working the day width out from `--view-days`, the view's day
  count that App puts on the root (`windowLength`, 7 or 14), not the seven on show. Edit plan's
  screens fill as the week's do (`edit:` beside `full:` in `SCREEN_GRID`, TrackerSection and
  TrackerGrid's `max-height`), and `--mark-max`, 86% of the view's day width (128px folded, where
  the days are a week's width anyway), caps DayMark's and GroupRow's `min(86cqw, 86cqh, …)`. A
  tracker whose few rows share the screen would still come out a pixel or three shorter, since
  Edit plan's bar and controls leave less of it, so `src/lib/viewRows.ts` measures each tracker's
  row in the view the moment Edit plan opens (App's sync watcher on `configMode`, before anything
  re-renders) and TrackerSection holds that grid's `--grid-row-min` and `--grid-row-max` there. A
  change of the window's width in Edit plan forgets them, and the rules size the rows again; a
  change of height alone (a phone's toolbar) keeps them. The measure skips the screens' wrap copies
  (`data-wrap-copy`, K92). Unfolded, Edit plan's screens
  start at the view's gap under the band (`--edit-screen-top`), under a bar the band's height, so
  the title and the grid stay where they were; folded they keep 48px above the title line (K306, K310).
- **Edit plan on a short screen (K284).** `short:` reaches `.edit-screens` too, so TrackerRow's
  chips and note drop out and its row header loses its padding, as in the view; a folded row's grip
  is in front of its name (K379). App passes AppNavbar `overlay` on Edit plan's screens when
  `(orientation: landscape) and (max-height: 540px)` matches: the bar stays fixed above the top,
  `--bar-height` is 0 (AppNavbar sets it in a sync watcher as Edit plan turns on, before the page
  rests on its screen), and `playEditBarMotion` gets
  `barStays`, so it doesn't slide. In Edit plan each tracker's week button (SectionHeader's `page`
  slot, `data-slot="bar-pull"`, `aria-controls` the bar's id, `BAR_ID`) sets `barDown`, a ref
  shared by TrackerSection and AppNavbar, which brings the bar down until a `pointerdown` outside
  the bar and the week buttons, or Esc (its `escape` shortcut puts the bar back before leaving
  Edit plan). Brought down, the bar is laid out as folded (`short:` beside `folded:`), so it fits
  the window's width (K299). SectionHeader hides its actions there (`edit:short:hidden`); Add is in the
  sidebar. `--grid-row-max` is held at
  least `--grid-row-min`, so the grid's max-height never counts rows shorter than they are.
- **A short screen's title line (K285, K295, K298).** SectionHeader is one line (`short:flex
  short:flex-nowrap`) on every short screen: its `start` slot (TrackerSection's Menu, K374), the
  title, cut with an ellipsis before anything else gives way, then the page's title or the `page`
  slot, then the `end` slot. TrackerSection gives the first tracker's SectionHeader `page`, the
  store's `barLabel`, so it follows the strip's `stripLive` as the bar's label does; SectionHeader
  shows it `short:` only, `aria-hidden`. In Edit plan every tracker fills the `page` slot with the
  week's button (K295), and the `end` slot the green Save (`data-slot="line-done"`, K374). Each control is a 44px target with `-my-2.5`, so
  the line keeps the title's height.
- **The grid.** `TrackerGrid` makes the table `display: grid` with its row groups and rows
  `display: contents`, so the cells place themselves and gridNav still walks `table.rows`. Rows
  share the height (`minmax(--grid-row-min, 1fr)`), and a `max-height` of the rows at
  `--grid-row-max` plus the header row's `--grid-head-h` stops them at `--grid-row-cap`, or 1.25 × a day's
  width where that is less (K110). The cap is 82g; inside `(hover: hover) and (pointer: fine)` it
  is 74g, and `--grid-row-max` never falls under the name's line plus the note's plus 12px, so a
  two-line row keeps its room (K347). Every screen's content starts at its top, with the arrow
  to the next screen at its foot (K114). Each day cell is a size container that `DayMark fill` fills (86%, up to 128px). Folded,
  each `TrackerRow` sets `--line-row` and `--box-row`, the two grid lines it takes. By default nothing
  marks today (K36). With Settings › Labs › Today's highlight on a colour, App sets
  `data-today-border` on the root, main.css maps it to `--today-line` and `--today-on`, and fills
  today's heading (`data-today`, and its copy over a sideways grid): unfolded the heading's
  `::before`, folded the name's button's `::before`. Each stops `--today-foot` short of the foot,
  the line the button keeps free for "rest", so the fill is even round the name and rounded at
  every corner; on a rest day it runs to the foot (K364). No line anywhere, and the rows' cells
  carry no mark of today (K363, which replaced K352's line and K353's switch).
- **A tight list (K303).** `useTightList` (TrackerSection) marks a screen `data-tight` while its
  list ends more than a pixel below the screen's least height (the window under the band). It
  measures with the mark taken off and puts it back before the browser paints, so tightening
  never undoes it; a ResizeObserver on the screen and the grid, a MutationObserver on the grid's
  rows and the window's `resize` decide again. Only the planner's screens decide: Edit plan keeps
  the mark the view had. main.css's `[data-tight]` rules: `--grid-row-min` 48px; folded,
  `--grid-name-top` 4n (10n otherwise) and `--grid-box-h` at most 52px (`--grid-box-loose` is the
  size it would have); on a phone on its side 46px rows and boxes' line. Unfolded and not short, a
  name has 2px above and below (`--grid-name-y`). Every row stays one height, tight or not (K340).
- **The navbar and Menu.** `WeekHeader` draws Menu (`SidebarToggle`, `data-place="band"`) alone
  at the band's start, an IconButton of the `week` size, so the band keeps its height (K368,
  K373). Unfolded, Edit plan's bar is the band's height less its hairline
  (`h-[calc(var(--week-band)-1px)]`), its line where the band's is, so Menu stands where the
  band's did and the grid doesn't move (K306, K370). The band stays the one thing pinned along
  the top edge, so iOS Safari fills the status bar with its canvas (K233). `AppNavbar` starts Edit
  plan's bar with the toggle pressed (`data-place="bar"`, K294), drawn as the band's (K315), and on a short screen
  TrackerSection starts each title line with one (`data-place="line"`). A press on any of them
  opens the sidebar (`openSidebar`, `src/composables/sidebar.ts`). As it closes, `focusSidebarToggle` puts
  focus back on the Menu that opened it, if the keyboard did; when Edit plan has come or gone since, that is
  the Menu in sight. The band's and the bar's controls take `@mousedown.prevent`, so a
  pointer's press doesn't focus them: on a touch screen a focused control in the sticky band
  scrolled the page up onto the copy of the last screen (K100). `WeekHeader` and `AppNavbar` each
  name the tracker on show with `useTrackerOnShow` (`src/composables/trackerOnShow.ts`, K356): it
  reads the shared `currentTracker` ref (§6.6), and calls `followCurrent` on every scroll and
  resize, on mount, and again once the screens are drawn when a tracker is added or deleted; App calls
  their exposed `show(id)` where it has just rested the page on a tracker, so focus coming back
  finds Menu with the band naming that tracker, or on a short screen that tracker's own Menu
  (`menuFor`, K373, K374). The sidebar's Delete tracker asks with `useDeleteTracker`
  (`src/composables/deleteTracker.ts`, K122), then rests the page on the tracker that takes the
  screen, the next or else the one before, and focus goes to Menu (`sidebarToggle()` in
  `src/composables/sidebar.ts`, which skips a touch screen's inert copies). A Tab
  into the band can make Chrome scroll the pinned band's control into view where the band would
  be in the flow, so `WeekHeader` notes the scroll as Tab goes down and puts the page back on
  `focusin`. The band's name sits in three columns from Menu's edge, and `fitBandName` sets a name
  too long for its room a size smaller, then cuts it (K350, K365). After
  a week change `App.vue` rests the tracker that was on show under the band again
  (`trackerInView`, `restOnTracker`, K234). When a phone's strip rests on other weeks and the rows
  leave that tracker's screen too short to fill the window, `holdTracker` moves the page to the
  nearest place it may rest on the same tracker, unless a finger, a sprint, a glide or a pull is
  moving the page (K389). `holdTracker` first puts the tracker back where its top stood,
  since a removed tracker's screen over it comes and goes and iOS doesn't keep the place itself
  (K510). A removed tracker has no screen once this week is back, so the page rests
  on the next one, or else the one before (`standsFor` in `src/composables/staysOnShow.ts`, K510).
  With no tracker on show a phone has no strip to scroll, and the arrows move the days themselves
  (`moveStrip`). Edit plan's bar is sticky, so the page sits below it
  and it covers nothing. The only floating bar left is `has-[:focus-visible]`, which slides the
  fixed bar over the screens for the keyboard and not for focus a press left in it (K359); Escape
  takes focus out of it (`useBarEscape`).
  `html.planner-screens` turns off text selection and the iOS callout outside fields, popovers and
  dialogs, for a day box's own long press (K201). The bar is moved out of view with a transform,
  never hidden, so its controls stay reachable by Tab.
- **The arrows between the screens** (K42, K90). A chevron IconButton at the foot of each screen
  but the last. Each names the tracker it goes to: on a new account Strength has "Go to
  Cardio" and Cardio has "Go to Food". Nothing points back up. Each sprints
  to its screen's top with `sprintToScreen`, by the heading's id. A short screen leaves them out.
- **Test ids and heading ids** follow the tracker's id: the heading is `tracker-<id>-heading`
  (the skip link goes to the first one), the grid `<id>-grid`, the arrow `to-<id>`
  (named for the tracker it goes to), and in Edit plan the title's field
  `name-field-<id>` and the daily target `<id>-a-day`. Menu is `band-sidebar-toggle`,
  `bar-sidebar-toggle` and on a short screen `line-sidebar-toggle-<id>`; Save `bar-done` and on a
  short screen `line-done-<id>`, and Edit plan's week there `bar-pull-<id>`. The sidebar's items
  are `sidebar-add`, `sidebar-edit-plan`, `sidebar-delete-<id>`, `sidebar-new-tracker`,
  `sidebar-customise-trackers`,
  `sidebar-programmes`, `sidebar-home` (every page but the week, K398), `sidebar-ask`, `sidebar-progress`, `sidebar-settings`, `sidebar-print`
  and `sidebar-profile` (K369). The new tracker page
  `new-tracker-page`, with `new-tracker-name`, `new-tracker-add` and `new-tracker-cancel`. Customise
  trackers `customise-trackers-page`, with `customise-trackers-lede` and `customise-trackers-said`.
- **Settings, Profile and Ask** are pages of their own (`#/settings` with its tabs' `#/settings/<tab>`, `#/profile`, `#/ask`), outside the screens and with
  no bar (K52). On a laptop Settings and Profile open in the PageDialog instead (K339): × closes
  them, and Esc, Back and the scrim close them too. Folded, and Ask always, each starts with AppPageHead (K397): Menu, the way back named by the tracker the week will rest
  on (`back-to-week`, `data-page-back`) and the title. App mounts a second AppSidebar for these pages
  with `page` set (K398). Leaving one rests the week on that tracker and puts focus on Menu. Ask fills the window (K67, K70): the SidePanel (`h-dvh`) and the page beside it
  scroll on their own, the page in Settings' rows at about 70% of its sizes (K83:
  `[data-slot="ask-page"]` in main.css sets smaller `--set-*`, `--set-caption`, `--ask-measure`,
  `--side-panel-w` and `--ask-q-col`), in one centred column as wide as a question and a 95-character answer (K401), with the question
  box as the last row, as wide as the column. With `viewSwitch`, off in the app, a SegmentedControl
  named "View" chooses the Transcript's `view` (K84): Document, the default (rows, layout A), or Conversation
  (one centred 760u column, questions in tiles at the right); `localStorage`
  `tracker-ask-view-v1` keeps it per device. Folded, the panel is a
  drawer opened from the end of the top line. `#/ask` shows the week while `session.ask` is not
  `true`, and drops the address once it is `false`; signing out on either page drops it too.

#### 6.6.3 The Today screen (K432, K517)

`TodayScreen` is one more `[data-planner-screen]` before the
trackers, so the sprint, the wrap, the snaps and their copies, the arrows and focus need no case for
it. Its `data-tracker` is `TODAY_SCREEN` (`:today`, `src/lib/screens.ts`). A tracker's id never has a
colon, so the two can't meet. `screenHeadingId` gives a screen's heading id, `today-heading` or
`tracker-<id>-heading`.

- **When it shows.** The trackers store's `todayShows`: `todayOnShow` and at least one tracker.
  `screenIds` lists the screens in order, and `screenName` is what the band and the way back call one.
- **No tracker on show.** `useTrackerOnShow` returns `screen`, the screen on show, and `onShow`, its
  tracker, null on Today. The sidebar's group, A and D read `onShow`; the band reads `screen`.
- **Coming and going.** As `todayShows` changes, App keeps the tracker on show where it was in the
  window, or rests on the first tracker when Today was on show and has gone. Going into Edit plan or
  out of it holds nothing here: that rests on the tracker's own top (K115). Edit plan opened from
  Today rests on the first tracker. Focus that was in Today goes to the first tracker's heading.
- **The messages** move between Today and the first tracker, so App keeps where the import question
  stands (`useImportAnswer`, `src/composables/importAnswer.ts`): put off, under way, or just added. The
  confirm banner's is the session store's `resend`.
- **The lists** (K517). `src/lib/today.ts` is the rule, for the week's borders too: `todayStanding` gives an activity the
  first list, missed with its day, or tomorrow. It reads the order's part from `listsOn` and the rest from the recommended days,
  never today's own mark, so a marked row keeps its list. TodayScreen shows tomorrow's only when nothing was missed and
  neither day is a rest day. `missedText` writes "Planned for Mon", and `planInWords`
  (`src/lib/trackerTypes.ts`) the plan, "2 sets of 15" (K502). The
  rule reads the recommended days whatever their Labs colour.
- **The marks.** `useDayMarks` (`src/composables/dayMarks.ts`) gives what a tracker's DayMarks show
  and do on a list of days. TrackerSection passes the week's columns and TodayGroup today alone, so
  a mark is the same in both.
- **The tiles.** `useHugTiles` (`src/composables/hugTiles.ts`) measures each list's tiles, sets the list as wide as they
  reach so that it is centred by itself (K503), and sets their `left` and `top` from `brickWall` (`src/lib/brickWall.ts`, K501). The DOM keeps the trackers' order. Folded, CSS
  lays out one column. It runs as the block's ref is set, so the tiles are in place when App puts the page back
  on a tracker as Edit plan closes. A tile with `data-two` (four planned or more, with two columns picked, K509) is
  tried with two first: it gets `data-two-up`, which its classes read, unless that makes it wider than its list.
- **An activity's page** opened from either closes back to the row on the screen on show.

### 6.7 Print

The `@media print` block in `main.css` gives a landscape sheet in the light theme's colours on
white paper from either theme (K16). It re-points the roles at the light theme's values, the only
literal colours the system allows (`src/styles/__tests__/print.spec.ts` holds them to
`tokens.json`): words, boxes and marks keep their light colours, chips are outlined, and `--canvas`,
`--panel` and `--tile` go transparent. Shadows and transitions are off.

- Anything marked `data-noprint` is hidden: the Today screen (K432), the navbar, the week band's Menu, a short screen's line's Menu and Save, the arrows between the screens, the sync status,
  the import prompt, Edit plan's controls and Add buttons, and a section's hint line if it has one. Dialogs, the
  popover and Banners carry `print:hidden`.
- Each tracker prints on a page of its own (`print:break-before-page` on every screen after the
  first, K97),
  under the week in display: SectionHeader's `week`, shown only on paper. The page's `<h1>`
  (WeekHeader) stays for a screen reader but doesn't print.
- A rest day's band is screen-only (K224, K228): it is each cell's own background inside
  `@media screen`, so paper has none, whatever the look. The name and "rest" print in the colour's
  light ink, as Name only does. A paused row's single cell takes no band either.
- A met day's name keeps its `pen` and its underline (K60). A table split across pages repeats its
  header.
- A rolling window prints as it is on screen, titled "Last 7 days", "Last 14 days" or its dates
  (K247). Fourteen days leave about 60px a column on A4 landscape, so a grid with
  `data-days="14"` prints its boxes at 48px in a 52px cell, the drawing 45px.
  `e2e/rolling-days.spec.ts` holds the fourteen days to the page's width.
- After the first, each tracker's heading stays with its grid (`print:break-inside-avoid`), and a
  section header never ends a page (`print:break-after-avoid`). The trackers print in the week's
  order, each after the first set apart by a rule.
- An item's page prints alone, as a page, its head (the type and the name), its notes and its
  filled details, each detail as its label beside its value with no box (K321): the dialog is static on paper
  and the week behind is left out (K313, K319). The dialog's head, the plan, Recent weeks, the notes' field
  and its button are `data-noprint`, and each row prints its heading over its content, with no rule. The
  notes print as read even while they are being edited. In the week, a name's link prints as plain
  text.

### 6.8 The style guide

`src/styleguide/` is the living style guide (K2): every primitive and planner component rendered by
its real source, in each state. `src/main.ts` mounts it instead of the app at `/styleguide` when
`import.meta.env.DEV` is true or Vite's mode is `e2e` (the browser suite's build), so a production
build drops it. The page's Theme menu sets the same
`.dark` class the app does (`src/styleguide/look.ts`), and the address carries it
(`/styleguide?theme=dark`), so a browser test can open either theme.
Each section is one entry in `src/styleguide/sections.ts`. Coverage excludes the folder, and the
browser checks run against it.

The RecentWeeks section draws the card's eight weeks in two mark sets, then two weeks of an
exercise with counted sets. The ItemPage section renders
the app's own `ItemPage` with `example` set, so it doesn't take focus as it arrives. ItemPage reads
the stores, so the section sets up a Pinia of its own with the card's items, and edits there save
nowhere. It shows one state at a time, chosen with a SegmentedControl, because two pages on one
screen would repeat the same named regions, which axe's `landmark-unique` rule fails. The WeekGrid
section's key
table names Enter on a name (opens its page) and F2 (into the cell's other controls).

### 6.9 Moving rows in Edit plan

Edit plan's rows move up and down the week's plan by their grips (K276). Three files share the work:

- `src/lib/rowOrder.ts` is the arrangement, with no DOM. `blocksOf` reads a plan as blocks: an
  item, or a group with its items (§4, K277). `rowsOf` turns the blocks into the rows the grid
  draws. `resolveDrop` reads where a carried row would land from the rows' measured places: it
  passes a row once its leading edge reaches that row's middle (K378). `groupDrop` turns that move
  into grouping with the block above the gap, for a row slid right.
  `stepDrop` does the same for one press of an arrow key, and `applyDrop` gives the plan that
  results. The group moves (`joinGroup`, `clearGroup`, `groupWith`, `leaveGroup`) live here too.
- `src/composables/rowArrange.ts` (`useRowArrange`) runs the pointer and the keys. A press on a
  grip measures every row (the union of its drawn cells, since a `<tr>` is `display: contents` on
  screen; a cell with an empty box, an open group's on a phone, is left out). After 4px the row lifts. Each move resolves the drop again, and the other rows slide by
  `--row-dy` (the carried row by `--row-dx` too, up to `GROUP_PX`, 36px), a translate on their cells (main.css, `table[data-arranging]`). Near the window's top
  (under `--bar-height`) or its foot the page scrolls 8px a frame, once the pointer has gone that
  way, and never past the row's own tracker (`carryBounds`, K387). While a row is carried
  (`carryStarts`, `carryEnds` in `screenSprint.ts`) scroll snapping is off and the screens are
  neither placed nor copied; let go on a touch screen, the page goes to the nearest place it may
  rest that shows the row, measured before its slide starts, where it stands. Escape or `pointercancel` puts the row back. Let go, the grid emits `arrange`
  with the new plan, if it changed, and the carried rows settle with the Web Animations API. The
  keys work on a copy (`preview`) until Space puts the row down. Every step is announced through
  the grid's `announce` event, which TrackerSection says in a polite live region. `cancel()` puts
  a carried row back unsaved, by key or by pointer: TrackerGrid calls it when Edit plan closes,
  when another week comes on show, and when the items change from outside (a sync), since the
  order it carried was the old plan's.
- `TrackerGrid` turns the grips on with its `arrange` prop. TrackerSection sets it in Edit plan
  for a tracker with no programme, and saves the new order with the trackers store's `arrange`.
  That replaces the week's own plan with the items in their new order (`own()`), so later weeks
  with no plan of their own carry it (K127). `arrange` refuses a list that isn't the week's items,
  and takes only the order and each item's group from the list: every other field is the week's
  own item, by id, so a list read before a sync can't put an old weight or name back.

The grip takes the press itself (`touch-action: none`), so a finger drags from it at once. The
gestures that read a touch on the page leave it alone: the week's swipe (`NOT_A_SWIPE`) and the
screens' sprint (`useScreenSprint`). Under reduced motion
nothing slides or settles.

An activity's page arranges its sections the same way (K334). `src/composables/carry.ts` holds
what a row, a tile and a line of the plain list share: `useCarry`, one thing carried at a time by
the pointer or the keys, so a key picks up nothing while a pointer holds a grip; the press that
follows the pointer (`followPress`), the keys (`carryKey`), the edge scroll step, the slide
(`slideFrom`) and the live region (`useAnnouncer`).
Customise trackers' one plain list has its own, `src/composables/listArrange.ts` (`useListArrange`,
K431), on the same `carry.ts`. `src/composables/tileArrange.ts` (`useTileArrange`) measures the page's columns and tiles at a
press, moves the other tiles by `translate` to open a dashed slot, and on the drop saves
`placeSection(arrangement, key, column, index)` (`src/lib/itemSections.ts`). Its keys carry a
preview moved by `stepSection`. Its `shown` option maps every arrangement it reads or makes to the
one on show, so a section the page doesn't draw (Group in the name-line layout, K408) is never
counted or stepped past. Near the dialog body's top or foot the body scrolls. ItemPage
draws the tiles from the preview and says each step in its own live region.

### 6.10 Groups

A strength or mobility tracker's items with the same `group` (§4) fold under one heading row in the
week (K277 to K280, mockup `261214-activity-groups`):

- **The rows.** `TrackerGrid` takes `groups` (TrackerSection sets it for an exercise plan with no
  programme) and builds its rows with `rowsOf(blocksOf(items), isOpen)`: a group's heading, then
  its items when it is open. A grid row's height comes from `--row-tracks`, so an open heading
  takes a shorter track (`--grid-open-head`) than an item's.
- **The heading.** `GroupRow` draws the group's name and a chevron in a button, with the items'
  names under it while folded. The names are a space apart in the text and joined by a CSS
  " · ", so the words on show are the start of the button's name (WCAG 2.5.3). Folded, each day is
  one `aria-hidden` DayMark drawing from `groupDay` (`src/lib/groupDay.ts`): the sets added up over
  the items the day's week plans, a mark with no count or a run's day adding 1, in the best mark's
  pen (K278). A day none of them has marked is an empty box, and in a rolling window a day whose
  week plans none of them has no box. A press anywhere on the row opens it, never marking a day.
- **Open or folded** is kept per device: `useOpenGroups` (`src/composables/openGroups.ts`) holds
  the open groups' keys (`<tracker>|g:<lower-case name>`) in `localStorage` `tracker-open-groups-v1`. A group
  starts folded.
- **Open (K279).** Each item's row carries `data-member`, and main.css puts its name cell in by
  28u with a 3px `line` rule down the left; folded (a phone), the rule runs down the name's line
  and the boxes' line, 3px in, and stays at the edge while the days scroll.
- **Making a group (K280).** In Edit plan a dragged row slid 36px to the right
  groups with the block above its gap (`groupDrop`'s `onto`, §6.9; K378): "Group with Deep Squats" names a new group after that row,
  cut to 40 characters, and "Add to Push Ups" joins the group at its top. A member carried out of
  its group's rows leaves it. The keys move a row but never group it: on the activity page the
  Group field (`src/components/ui/group-field`, GroupField card), a combobox that offers the
  tracker's groups (`trackers.groupsOf`) or a new one, does it by name through `trackers.setGroup`, after the item's name or in its Group section as
  Settings › Labs › Activity group picks (K407, K408),
  which joins the group at its top (`joinGroup`) or, given "", takes the item out to just after
  the group (`clearGroup`). The field shows for a strength or mobility item in the week, or a new
  one once it has a name, and never for a programme's.
- **Renaming a group (K282).** In Edit plan `GroupRow` (given `naming`) draws the name as a
  `TitleField` (`data-group-name`) and the chevron alone as the toggle button. Enter or a blur
  emits `rename`; TrackerGrid moves the group's open state to its new key (`useOpenGroups().move`)
  and emits `rename-group`, and TrackerSection saves it through `trackers.renameGroup`, which is
  `arrange` over `renameGroup` in rowOrder, the Group field's path: this week's plan, carried
  forward (K127). Every item of the group takes the name, trimmed and cut to 40 characters; a name
  another group has (case aside) joins the two, spelled as that group is, the renamed items at
  its top. Enter and Escape then focus the heading's button (the new key's). The rename draws the
  heading again under its new key, so a blur that moved focus to another control in the row (Tab
  to the grip) sends that control's `data-slot` with `rename` (TitleField's `blur` carries its
  `FocusEvent`), and TrackerGrid focuses the same control in the new row. A pointer drop that
  makes a new group (`commit`'s `drop` is `onto` an `i:` row) sets TrackerGrid's `fresh` to its key,
  and that heading's field opens with the name selected (`TitleField.select(true)`, no ring).
  Over MCP, `update_item` already sets an item's `group`; there is no tool to rename a group in
  one call.
- **The API** keeps `group` in the plan it stores, checks it as the app does, and takes it in
  `add_item` and `update_item` ([mcp.md](mcp.md)); the reports give each item's group.

## 7. Accounts and sync

**Signing in.** `session.init()` runs before the first render. A user remembered in
`tracker-session-v1` is signed in at once and their cache shown, then `GET /api/auth/me`
confirms it. A 401 asks them to sign in again, keeping unsent writes; being offline keeps them
working from the cache. With nobody remembered the app waits for the server, then shows the
sign-in form, which asks for an email and links to `#/signup`. That form creates an
account (`POST /api/auth/signup`) and signs straight in; once anyone is signed in, `App.vue` drops
`#/signup` from the address. A taken or malformed email and a password outside 10 to 256 characters
show on their own fields; a closed sign-up, the hourly limit and connection trouble show once above the button.
`request` treats only a 409 `conflict` as a plan conflict, so a sign-up's 409 `exists` arrives as
a refusal like any other. Invite and reset links arrive as `#/invite/<token>` and
`#/reset/<token>`. The token goes to the API in request bodies only, and the fragment is cleared once the link is used or turns
out to be invalid; offline or busy, the page offers to try again.

**The visitor demo** ([spec](specs/2026-12-05-visitor-demo.md)). Where the API makes demo
accounts, the sign-in form shows Try the demo, which calls `session.startDemo()`; a refusal shows
in place of the caption. A demo is an ordinary account with an end time, so everything else here
applies to it. Once signed in, the DemoNotice line shows on each page, and Keep this account turns
the demo into a member. When the demo's session ends, the device forgets its cache, outbox and
runs, and the sign-in card's intro says the demo ended and was deleted. If the reply to Keep this account
was lost, the app asks `/auth/me` first, and carries on only as the account with the email that was sent (K449). Signing out of a demo
always asks first.

**Email** (`api.md` §4.1). The sign-in form asks `GET /api/auth/options` whether the API sends
email, and only then links "Forgot your password?" to `#/forgot`. The session store asks again
after every sign-in and when the browser comes back online, for the `ask` flag too (§3). That form posts the email and
then always says a link is on its way if there is an account, whatever the server found. The
account the API returns on sign-in and from `/auth/me` carries `admin: true` for an admin, read
from the account on every request (§8, The shared library). It carries `confirmed` for an email
account while mail is on; the session store keeps it, and `EmailStatus` shows the confirm banner while it
is false, with "Send it again" (`POST /api/auth/confirm/resend`). A confirm link,
`#/confirm/<token>`, opens `ConfirmEmail` whether or not anyone is signed in, ahead of every other
screen; it posts the token, clears the fragment once used or dead, and, when the link was for the
signed-in user, ends the banner. A connect link, `#/connect/<id>`, works the same way for
`ConnectPage`: it shows signed in or out, comes ahead of every other screen, and survives a
sign-out, so the person arriving from Claude never loses the request. The page never creates a
session: approving takes the account's email and password, even when signed in. A mailed reset link is the same `#/reset/<token>` as before. Signing out ends the server
session, then deletes the user's cache, outbox and runs, and the open groups, from the device. It is refused while offline: the
cookie is HttpOnly, so only the server can end it.

**One user per tab, always.** Every read and write sends `X-Expected-User` with the user the tab
shows, and the API refuses any other with 401 (`api.md` §3). A tab left open as one person can then
never read or write the account of someone who signed in afterwards in another tab: the cookie is
shared, the name is not. The session store also follows `storage` events on the session key, so
when another tab signs out or in as someone else, this tab stops syncing, clears the stores, and
follows. Every request gives up after 15 seconds and counts as offline, its body included, so one dead connection
cannot stall syncing; replies that arrive after a sign-out or a user switch are ignored. A
`DELETE` sends no body but still sends `Content-Type: application/json`, which the API asks of
every write.

**One person per page, too** (K448). `session.person` goes up each time one person replaces another, or
signs out. `App.vue` keys the page, the bar and the dialogs on it, so nothing typed or loaded for one person stays
on screen for the next, and the programmes store clears. The page being replaced still saves what was
typed as it closes, so each place that saves then asks `useSamePerson()`
(`src/composables/samePerson.ts`) first. A first sign-in and keeping a demo leave it alone: the person is the
same.

**Ask's stream** (`api.md` §3.2). `stream()` in `src/lib/api.ts` posts the question with `fetch`
and reads the reply's body with `getReader()`, since `EventSource` can't post. It splits the
server-sent events at blank lines, wherever the chunks break, skips `:` comments (the 15-second
keep-alives) and frames whose data isn't a JSON object, and hands each event to the store in
order. A refusal before the stream maps exactly as `request` maps it (one `errorFor`), so 503
`ask-off` is a refusal and a 503 from the proxy is offline. The stream ends well only at `done` or
`error`. Ending without either, a dropped connection, or 30 seconds with no frame at all
(keep-alives count) is `cut`: a proxy that cuts a stream still answered 200 (W5's C3). Stop aborts
it as `stopped`. Either way the reader is cancelled, so the request closes and the API stops the
answer and keeps the question. Before asking, the store awaits `sync.flush()`: marks still in the
outbox aren't on the server, so the page says how many the answer won't include (F11).

**Writes.** The stores change state at once. A watcher in the sync store (`contents`: one text per
tracker, so a mark reads again only the tracker it is on) then diffs their state
against `base`, the state the server is known to hold, and turns each difference into an operation
in the outbox:

- `plan`: a week's plan, sent as `PUT /api/plans/<section>/<week>` with `{ items, days, rev }`:
  its items, its day values (§2) and the revision last seen. A change to either queues it. `days`
  always goes, `{}` for none, since the API keeps the saved day values when the key is missing
  (a tab on older code); leaving it out could never clear them. A 409 brings the server's items
  and day values in;
- `tick`: one day of one item and its mark (or `null`), `PUT /api/ticks/…` with `{ "mark": … }`,
  and `"sets"` beside it on a day with a count (K198), so devices marking different days never collide. An outbox saved before marks had kinds holds
  `done` instead; it is read as `"great"` or `null` on load;
- `rest`: one day of one tracker's week made a rest day, or cleared (K218), `PUT
  /api/rest/<section>/<week>/<day>` with `{ "rest": true|false }`. `week` is the week's Monday and
  `day` 0 (Monday) to 6. Its key is `rest/<section>/<week>/<day>`, so a newer press on the same day
  replaces a queued one, and devices resting different days never collide. The last write wins per
  day, as a mark's does, and the reply (`{}`) carries no revision, so nothing is stored from it and
  there is no conflict to resolve. A 404 comes from an API without the route (the web image can
  land first), so the write stays queued and is retried like a server failure, as a details
  write's is (below);
- `details`: one week's row of one item's details, sent as
  `PUT /api/details/<section>/<item>/<week>` with `{ details, rev }`. The revision is that week's
  own row's, last seen (`detailRevs`, by item and week), and 0 when the week has no row yet.
  Clearing them sends `{}`. Taking off the last recommended day sends `recommendedDays: []`
  (`daysCleared`, K419): the API keeps the saved days when the key is missing, since older code drops them. An edit's write carries `pins`, the weeks `editWeek` pinned here
  (§3), and `current`, the current week when the edit was made; it goes with `"pin": true` and
  that `current`; the pinned rows are not writes of their own (`withPins`, in
  `capture`). A write that replaces one with `pins` keeps both lists and the newer `current`. The server writes the pins
  from its own rows and returns them; the device takes each one's row and revision (`takePins`),
  keeping a queued write of its own for that week. When the server's pins aren't the device's, or
  a pinned edit gets a 409, the state is read once the outbox is empty, so a stale pin gives way
  to the server's rows (K195). A reply without `pins` comes from an API from before K195: the
  device's pins then go as writes of their own, as they did before. A row
  gone from the store sends nothing: the API has no route that removes one. An item whose id
  holds `/`, or is `.` or `..`, can't be named in that path, so it has no details (`isDetailsId`,
  below);
- `tracker-create`: a tracker made here, `POST /api/trackers` with its own `id` (from `newId`),
  `name`, `kind` and the `week` it starts in, so sending it again returns the stored one. The
  server places it last: its position is taken here, unless Customise trackers has put it before a
  tracker the server had already (K431), and a place, a name, daily target or colour changed since
  is queued as a patch;
- `tracker-patch`: a tracker's `name`, `position` and `dailyTarget`, `PATCH /api/trackers/<id>`
  with the revision last seen; a 409 brings the server's copy in, with a notice, as for a plan. The
  op's `colour: true` says the colour changed here (K434), and only then does the write carry
  `colour`, null for none. So a device whose cache is from before colours never clears one. A newer
  patch that replaces a queued one keeps the flag;
- `tracker-end`: Delete tracker (K122), `POST /api/trackers/<id>/end` with the `week` that was on
  screen. The server keeps an earlier end, and so does the device. For a programme removed with an
  earlier week on screen the server answers this week, and the device takes that (K510);
- `settings`: every setting at once, `PUT /api/settings`. `sendSettings` holds the list. The accent
  and the item pages' arrangement always go. The two daily picks never do: a target goes as a
  `tracker-patch`, with its revision, and the API keeps the setting in step. Every other choice goes only once this device
  knows it: it has read it from the server, or the person has set it here. A new setting follows
  that rule too. A body without a key keeps the saved value on the server, so an older tab can't reset a setting
  it doesn't have. After a read whose settings have no press animation, a pick this
  device kept before K206 is marked known and so goes up once (`offerDevicePressAnimation`).
  `itemSections` always goes, `{}` for the default: the API keeps the saved arrangement when the
  key is missing (a tab on older code), so leaving it out could never reset one.

`send()` is a switch with a branch per kind, and a kind without one fails to type-check
(`unhandled(op: never)`). Before 2026-11-01 anything that was not a plan or a tick went out as
settings, which a fourth kind would have done silently. `isQueued` checks each kind's own fields,
so an outbox entry of another kind, or whose tracker id isn't a tracker id, is dropped on load.
Tracker operations come first in each batch the diff makes, so a new tracker exists on the server
before its plans, marks and details reach it; a daily target change is a `tracker-patch`, not a
settings write.

A newer operation for the same plan, cell, rest day, week of an item's details or settings replaces a queued
one. A plan that replaces a queued one keeps its place, so a day's count still goes after the plan whose
sets it was made against (K446). Each
carries an id, so the reply to one already in flight removes only that one. Plan, details and
settings operations read their values when sent, so the server always gets the latest. Operations
go out one at a time, in order. A tick on a week with no plan of its own creates the plan first, as
on the device.

**Details wait for the typing to pause.** Notes save as you type, so a details operation is queued
and cached at once, then held for `DETAILS_DELAY` (1 s) after its item's last change, and sent once
with the latest text. A reload in that second keeps the edit, since it is already in the outbox.
Other operations go past held details, because nothing depends on an item's details being sent
first. An import sends held details at once, so the server merges against them. A read in that
second (focus, the minute timer) finds the outbox busy and skips `GET /api/state`; it is marked
pending (`readPending`), and runs once the held details are sent and the outbox is empty.

| Reply                                               | What happens                                                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| success                                             | dequeued; a plan's or details' new revision is stored                                                                         |
| 409 with a copy this device sent                    | sent again at the server's revision: only the reply to the earlier write was lost (K445)                                      |
| 409 with any other server copy                      | that week shows the server's plan and its day values, or that week of the item the server's details, with a notice            |
| 409 with no server plan or details                  | sent again as a create                                                                                                        |
| offline, a timeout, or a 5xx with no API error code | kept; retried after 5 s, doubling to 60 s, and at once when the browser is back online                                        |
| 404 to a details write or a rest write              | kept and retried as for a 5xx, holding the operations behind it (below)                                                       |
| 409 `locked-day` to a rest write                    | dropped, with a notice naming the tracker and day; the state is read again so the change is undone here (§8)                  |
| 401                                                 | kept; the sign-in form appears, and sending resumes after signing in                                                          |
| any other refusal                                   | dropped, so one bad write cannot block the rest, with a notice that it was undone (for 413 `quota`, that the account is full); the state is read again, which undoes it here |

**A write whose reply was lost** may have been saved, so the next edit would conflict with this device's own
copy. Each queued plan, details or tracker write therefore keeps a fingerprint of what it last sent (`sent`,
`src/lib/fingerprint.ts`), and an operation that replaces it keeps those too. A 409 whose copy has one of
them is this device's own, and the newer edit goes again (K445).

**Storage that is full or blocked.** `writeKey` says whether it saved. When the outbox can't be saved, the
sync store keeps it in memory and sends from there (`unsaved`), and no read replaces the state while it
holds anything. `saveFailed` is true until a save works again, and while changes wait `SyncStatus` says
they aren't saved on this device and to keep the page open (K447).

Two devices creating the same week from the same carried plan send identical items, which the API
accepts without a conflict (P7 in [decisions.md](decisions.md)), so the common case raises no notice.
Details follow the same rule.

**A details conflict** is one week's. It brings the server's copy of that week's row in: the sync
store writes it into `base` first, so adopting it is no change to send back, then `adoptItem` puts
it in the details store at that week. The item's other weeks keep what they have. A cleared copy
(`{}`) is kept as a cleared row. A conflict with `details: null` means the week has no row on the
server, so the write goes again as a create, at rev 0. A write lifted from a `-v3` cache (§4) is
the exception: a 409 at rev 1
is migration 7's copy of the old note, so it is sent again at rev 1 instead. `SyncStatus` shows `DETAILS_CONFLICT_NOTICE`: "An item's notes or
details were changed on another device, so this device now shows that version." An item page open
on that item takes the server's copy into its field instead of overwriting it on the next keystroke.

**A 404 on a details write** comes from an API older than details, which has no such route. The web
image can land before the API's (P28), so the write is treated as a server failure: kept, retried
with the backoff, and holding the outbox behind it. Dropping it, as for any other refusal, would
lose the notes typed while the API was behind. The API must therefore deploy first
([deployment.md](deployment.md) §3.1). A 404 to a rest write, which comes from an API without the rest route, is kept the same way. A 404
to any other write is still dropped.

A write that would 404 for good must therefore never be queued: it would hold the outbox forever.
That is a details write for an id the path can't name. Starlette decodes `%2F` before routing, so
`PUT /api/details/exercise/a%2Fb` gets 404 `not-found`, and the browser folds `.` and `..` out of
a path. `isDetailsId` (`src/lib/storage.ts`) is `isItemId` without a `/` and not `.` or `..`. The
details store's setters refuse any other id (false, so nothing is queued), and the item page says "This item’s notes can’t be saved: its id has a slash in it." (or "…details…",
or "its id isn’t one the server takes" for the rest). A `-v3` lift queues nothing for one, and
`sendDetails` drops one already queued by older code as refused. The API's details route refuses
the same ids with 400 `invalid` (`check_details_id`, [api.md](api.md) §3). The app makes no such
id: `newId()` is `x` and base36, and MCP's are made the same way. Only an import or a plan from
elsewhere can carry one; plans and ticks keep any id of 1 to 128 characters, so its plan and marks
still work.

**Reads.** `GET /api/state` runs at start, on focus, on returning to a visible tab, and every minute
while visible. It replaces local state only when the outbox is empty, and only if nothing changed
locally while the read was in flight. A read first diffs the stores against `base` itself, because
Vue runs the watcher after a reply can already have landed. Without that, an edit made in the same
tick as the reply would be overwritten before it was ever queued. A refresh therefore never undoes
an edit that has not reached the server.

Most reads bring the answer already on show. `shown` holds that answer as text until anything here
changes: an edit, a reply to a write, or another tab's copy. A read with the same text changes
nothing, so the page isn't redrawn. `reads` still counts it: a programme's run or a Work chart that
couldn't be read is asked for again after each good read.

`stateFromApi` reads each tracker's day values from its section's `days`, each week against its
own plan; an API from before day values sends none, which reads as none. It reads each tracker's
details from `detailsByWeek` and their revisions from
`detailRevsByWeek`, by item and week, `{}` rows included ([api.md](api.md) §3). The API still
sends the older `details` and `detailRevs`, the current week's document per item, for tabs on older
code; the app reads them only when `detailsByWeek` is missing. That is an API from before details
had weeks, mid-deploy. Each document then goes at its tracker's first week, as the `-v6` move puts
it (§4).

**Export and import** write and send version 7, rows by week (§4). The file also has the server's Ask
conversations, programme library, runs and their order, from `GET /api/export`; when that can't be read, the file goes without
them and the page says so. Import says how many programmes a file adds. `exportFile` writes every row
the details store holds, cleared ones too, and each tracker's day values as `planDays`.
`importFile` sends the parsed file's rows by week and its `planDays`. A
file of version 6 or older was given its weeks when it was read, so the server stores the rows as
they come.

**The cache** holds the last state the stores showed, with each plan's revision and day values and
each row of an item's details' revision, so a reload or a cold start offline shows data at once. It
is written on every change, and on every read that brings a different answer. Another tab's
write to it arrives as a `storage` event, and this tab adopts it as both its state and its `base`:
that tab's own writes are already in the shared outbox. Adopting it also counts as a local change,
so a read this tab already had in flight cannot overwrite it. Adopting never writes the cache back:
a tab still open on older code words the cache differently (before K57 its settings had no
`foodPick`, and before My goals no `goals`), and a write-back would set the two tabs echoing it
between them, each undoing the other's marks as they were made.

**My goals, Your limits and older tabs (F1).** A tab from before My goals neither reads nor sends
them, and one from before Your limits neither reads nor sends those. The rules below are written
for the goals; the limits follow each of them with their own key. Three rules keep an older tab's
writes from erasing them. The API keeps the saved goals when a settings write
leaves them out. `normaliseState` keeps `goals` only when a cache or reply carries them as text,
so adopting that tab's cache keeps the goals this tab has. And a tab that has never read them
(it started from that tab's cache, offline) sends and caches settings without them until a
read brings them. The diff compares the goals, so an edit to them is sent. The Profile page's
boxes follow the same rule: a box takes typing only once its note is known, or once the last read
from the server found an account with no settings at all (`sync.blank`: a new one, whose notes are
empty). That stays true when this tab saves one note, until the next read, so the other box stays
open; it never makes a note known, so nothing is sent for a note the person didn't type in. A box
saves
its draft when typing pauses for 600 ms or the box loses focus, so one pause is one write (F18).
A reload or a closed tab (`pagehide`) saves it at once.
Goals that change elsewhere show in the box unless the person is mid-pause. The cache is validated with the
storage normalisers when read, and outbox entries one by one, so a damaged key cannot break the app
or stick the outbox. A plan write for a week the stores no longer hold is dropped rather than sent
as an empty plan.

`SyncStatus` shows "Loading your data…" before the first state arrives. Offline, it shows a retry
button and how many changes are waiting. Conflict and refused-write notices stay until dismissed.
It sits in a live region that is always present, so screen readers announce each message.

**The first-login import.** Before accounts, each browser kept its own log under the keys in §4.
After sign-in, once the app has read the account from the server in this session (`sync.fresh`; a
cached copy could be stale), `ImportPrompt` reads those keys (`readLegacyData`). If they hold
anything the account lacks, it offers to add it, naming what it would add:

- **Add to my account** sends it through `importFile`, the same server merge as a file import, so
  nothing in the account is replaced or deleted.
- **Not mine** remembers the answer for this user on this browser.
- **Later** asks again on the next load.

The answer is kept in `tracker-import-v1:<user>` (`imported` or `dismissed`), which signing
out leaves in place. If the account already holds everything the keys do (imported from another
device, say), the prompt records `imported` and never appears. Only an accent or daily pick in the
settings key counts as data: every device still writes its theme there. The old keys are never
changed, so a browser shared by two people offers its log to each until each answers.

The single-list format (v1) needs trimming first. The old app copied its one list onto every
logged week and onto the current week, so the screen looked as before. Imported into an account,
that copy on the current week would replace the account's own carried-forward plan for this week
and later ones, and an empty list would empty them. So the import puts the list only on the weeks
it was ticked in (on the current week only if it was never ticked), adds no plan for an empty list,
and reads a damaged v1 key as nothing rather than as the default exercises.

**Accepted limits.**

- Tabs share one outbox through `localStorage`, which Chrome copies between tab processes
  asynchronously. Two tabs of one user editing within that delay can each rewrite the outbox from
  a stale copy and lose the other's queued write. Duplicate sends are harmless (ticks carry their
  value, identical plans are accepted); this narrower case would need one outbox per tab.
- When a session ends by itself (expiry, a reset elsewhere), the device keeps that user's cache and
  outbox so unsent changes survive, and the sign-in form fills in their email. Words still being
  typed are queued too: sync holds until the page has closed and saved them, then stops. Only
  signing out on purpose clears the device.

## 8. Programmes

A programme is a plan of several weeks that the server writes into a tracker's weeks (the spec
[specs/2026-11-17-programmes.md](specs/2026-11-17-programmes.md)). [programmes.md](programmes.md)
documents the format and the changes, and [api.md](api.md) §3.4 the routes. This section is how
it is built: the API side first, then the web side (**In the app**, below).

**A run is a tracker.** Starting a programme makes a tracker of its kind (strength, mobility or
cardio) and a row in `programme_runs`: the run's own copy of the document, its parameters and its
start date. The run's weeks are ordinary `plans` rows, one per calendar week, so every reader
works unchanged: the week view, history, insights, Ask, the MCP read tools and the export. Each
activity's item id is its key (K155), so a week's ticks stay on the same activity whatever the
engine writes. Only the engine writes a programme tracker's plans: the generic plan write and the
MCP's item tools refuse one.

**The modules.**

- `programme.py` is pure: no database, no clock. It parses a document and reports every problem
  with its JSON path, resolves the parameters, and computes a field's value for an activity week
  (`Series`) in decimals under one fixed context. It also builds the JSON Schema.
- `programme_replay.py` is pure too, with today always an argument. `replay` steps day by day from
  the run's first Monday and applies each change on its from day. `check_change` and
  `preview_change` check and preview a change, `week_items` turns a calendar week into plan items,
  and `day_to_json` and `day_from_json` store a day for sealing. Its docstring is the reference for
  the change format.
- `run_store.py` loads runs, seals days, writes the weeks and builds the run object and its grid.
  `run_changes.py` starts, changes, ends, restarts and re-opens them, and `week_store.py` holds the
  lock on a day's mark. `programme_api.py`, `programme_tools.py` and `ask.py` call them, each with a `store.When`: now
  in Unix seconds and the server's `TIMEZONE`, from which today and the lock follow.
- `programme_order.py` is the order of the programmes as pure rules (K513 to K515), and `order_store.py` keeps it (K520): it
  replays the marks a day can still get, stores the days before those as they were planned, and builds `order` for
  `/api/state`. `order_api.py` takes a new order, a restart passes the places on, and export and import carry it
  ([programmes.md](programmes.md) §13, [api.md](api.md) §3.6).

**The five principles** (spec §1) and what holds each:

- **P1, the past never changes.** A change takes effect today or later, and a write rewrites today's
  calendar week and later ones only. Past days are sealed (below), and the replay reads a sealed day
  from the record, never from its own output. A stored run loads without the week-by-week range
  check (K158), so an engine change can't stop it loading.
- **P2, no surprises.** A change is a preview until it comes back with the preview's `rev`,
  `confirm_token`: a hash of the log's revision and of the change itself (its body with
  `dropHandEdits`, its from day and its reason). A different `rev` means the log moved or the
  change isn't the one previewed, and the answer is a fresh preview of the change sent. The run's
  own `rev`, the log's alone, never confirms a change.
- **P3, no jumps.** A value change adds a segment to the field's series at the activity week in
  force (`Series.origin`), so the weeks after continue from the value shown (K150). Increases keep
  the activity's own weeks (K149).
- **P4, one engine.** Only the server expands a programme. The run object carries the grid it
  computed, and every client shows that grid rather than computing a week.
- **P5, every change recorded.** `run_changes` keeps each change with when it was made, its from
  day, the change, the reason, the source (`app`, or an MCP connection's name) and the undo that
  reversed it. End programme is a row there too (K156), which the replay passes by. A re-open
  (K165) is a row too: the replay reads an end that a re-open follows as a pause of the whole
  programme from the end's day, resumed on the re-open's day at the paused week.

**The log is the source of truth.** The weeks are what the replay computes from the run's
document, parameters, start date and log. Changes apply in from-day order, then by `seq`. An undo
leaves its change out of the replay. The same log gives the same weeks on every machine, since the
engine works in decimals and never reads the clock.

**Writing the weeks.** A start writes every week of the run. A change writes today's calendar week
and every later one from the new replay (`write_weeks`), never an earlier one. A week whose items
read as stored keeps its revision, and a later week the run no longer has is deleted. A week's row
holds one value per item, so the current week carries Sunday's values; its days before today keep
their own in the sealed record, which the grid reads (`splits`). Its goal counts its days (K163):
`week_goal` sums each day's target, 0 on a day the activity doesn't run, over 7 and rounds up.
`week_items` and the grid's cells both call it. After End programme, the days from its day count 0,
and `end_run` rewrites the weeks up to it. Each seal also rewrites today's week and later ones, so a
week written before K163 takes the new goal once; a week that reads the same keeps its rev. The
tracker's `endWeek` follows the run's last day: the Monday after it, or none while the programme is
paused with no end date.

**Sealing** (spec §8). Before every start, change and end, and on the first read each day, every
unsealed day up to yesterday is copied into `programme_days`: the day's plan as the replay gives
it, with its programme and activity weeks, as `day_to_json` writes it. Each day is read back as a
later read will read it. A read takes the write lock only when it has a day to seal or a status to
store, so only the first read each day writes. Sealing never checks the quota. A change that
continues from a sealed day's value reads it from the record (`ActivityDay.base`), so a later
engine fix can't move it. Days from End programme's day on are no longer the run's and are never
sealed, unless a re-open follows: then they are sealed as paused, up to yesterday. A re-open also
writes the weeks the end had hidden, as paused, and moves `endWeek` later (K165).

**The lock.** A change's from day is today or later. `week_store.set_tick` on a programme tracker takes
today, any later day (K159) and yesterday, which it records as late; it raises `LockedDay` for an
earlier day, and for any day when the caller gives no `When`, so a path that forgets today fails
closed. `/api/state` carries `today`, so a client can lock past days by the server's date rather
than its own clock.

A rest day (K218) follows the same lock (K220). `week_store.set_rest` takes today, yesterday and any later
day, so a rest day can be planned ahead, and raises `LockedDay` for an earlier day, and for any day
when the caller gives no `When`. Setting or clearing one writes no `mark_events` row, since a rest
day belongs to a day and not an item, and it never gives the week a plan of its own, so a programme's
weeks go on showing what the engine wrote.

**The evidence.** Every mark on a programme tracker, a cleared day included, also goes into
`mark_events`: the day, the item, the mark, when it was entered, its source and whether it was
late. The weekly bitmasks in `ticks` stay the fast path every reader uses. The run's tables count
towards the quota (`store.usage`): its document and parameters, each log entry, each sealed day and
`RUN_ROW_BYTES` a row, mark events included. Only a start, a change and a library save check it,
so a full account still seals and takes marks (P1).

**Status.** A run reads as `upcoming` before its start, `running`, `paused` while the whole
programme is paused, or `ended` (K157). `programme_runs.status` stores it as at the last write or
seal, so a read can tell whether it has a status to store. An ended run is replayed once for the state:
`programme_runs.summary_json` keeps its summary until the run changes ([api.md](api.md) §2).

**Stored runs always load.** A run's document was checked against each week's limits when it
started, so loading it again skips that check (`check_ranges=False`). A run that still fails to
load, seal or replay raises `RunUnreadable` and never takes another tracker down: `/api/state`
leaves its summary out and logs it, `seal_runs` passes over it, and its own routes answer 500
`run-unreadable`. Ask's context leaves it out and logs it (`ask.programme_runs`), so Ask still
answers. The MCP's `list_programmes` lists the other runs, and `get_programme`,
`change_programme`, `end_programme` and `restart_programme` refuse it with a sentence that names
the tracker.

**Export and import.** The export carries the library and each run whole: its copy, parameters,
log, sealed days and mark events, with no new file version. An import adds a run only with a
tracker it adds, and only when the run's document, parameters, sealed days and log all read; a
programme tracker the account has takes nothing from a file.

**The shared library** (K171, the spec
[specs/2026-11-19-shared-library.md](specs/2026-11-19-shared-library.md), [api.md](api.md) §3.5).
An admin publishes a snapshot of a library programme into `shared_programmes`, and any user copies
one back into their own library. Three choices hold it together:

- **The admin flag is the server's check.** `users.admin` is set only by `tracker-admin admin`.
  `sessions.session_user` reads it with the session on every request into `SessionUser.admin`, so
  publish and unpublish check it on every call, and a flag cleared mid-session takes effect at
  once. `/auth/me` and the sign-in answers carry `admin: true` for an admin only. An MCP token
  carries no admin rights, so no tool publishes.
- **A snapshot, not a flag on the library row.** `shared_programmes` keeps its own copy of the
  document under its own id. Editing or deleting the admin's programme changes nothing shared,
  and `published_by` is `ON DELETE SET NULL`, so deleting the admin's account doesn't empty the
  shared library. `(published_by, source_id)` finds the row a second publish replaces. A publish
  previews first, and its token covers the library programme's `rev` and the replaced row's
  `rev`, checked under the write lock (P2).
- **No owner leaves the server.** A username is an email address, so the shared summaries carry
  no owner, user id or source. The admin's own library summaries alone carry `shared`, the link
  from a library programme to its shared copy.

A copy goes through `programme_library.add_programme`, so the library's cap and the account's quota apply, and
the copy keeps no link back. The shared library is no account's data: no quota counts it, and
export and import leave it out.

**In the app.** The web app computes no plan value (P4). Every number it shows comes from the
server: the start preview, the run's grid, a change's preview and the run a confirmed change sends
back.

- **The sync store** (`src/stores/sync.ts`) keeps `today` and `runs` from each `/api/state`, and
  stores them under `tracker-runs-v1:<user>` (`RUNS_PREFIX`), apart from the cache, so a device
  offline still knows which trackers are programmes and which days are locked. `locked(tracker,
  day)` is true for a programme tracker's days before yesterday by the server's `today`, never the
  device's clock; nothing is locked before the server has said what today is. It passes the run
  ids to the trackers store (`setProgrammes`). There `isProgramme` stops `addItem`, `updateItem`,
  `removeItem` and `changeTarget` on a programme tracker, so Edit plan never writes its plan.
  `hold` and `release` serve keeping a demo (K216): on hold the store sends and reads nothing and
  ignores replies on their way, while the stores keep showing the week; `release` carries on for the
  same user, and `start` or `stop` also end a hold. `rename(from, to)` moves the cache, the outbox
  and the runs to the kept account's name.
  It also keeps the state's `order` and `orderOffer` with the runs (K520), offline too. The server works the order out from
  the marks, so a second after the last mark, rest day or details of a programme are sent, the store reads the state again
  (`ORDER_DELAY`). `takeOrder` shows an order a save brought back, and a read sent before the save can't undo it. `settleOrder`
  waits for a read that began before the mark and reads again. A save calls it first, and isn't sent when the
  mark had moved the places.
- **The order of the programmes.** `src/lib/programmeOrder.ts` checks and reads it: `plannedOn` says whether the order plans an
  activity on a day, or null when the activity keeps its recommended days, and `listsOn` gives Today's part of it, from the
  days ahead once the device is past the day it was sent. `saveOrder` in the programmes store sends a new one.
  Before there is an order, `orderArrange.ts` sends the offer first and the change after it: the offer's places go from
  Monday, and its rows from today (K523).
- **The programmes store** (`src/stores/programmes.ts`) holds the library, the open overview's run
  (`run`) and each tracker's run as last read (`byTracker`). `loadPage` reads `/programmes` and
  `/state` for the Programmes page. `previewStart`, `start`, `loadRun`, `previewChange`,
  `confirmChange` and `endRun` call the routes in [api.md](api.md) §3.4, and so do the builder's
  `draft` (the newest call wins) and `replace` (a 409 comes back as a conflict with the server's
  copy). `ensureRun` reads a tracker's run again when the state lists a newer `rev`, or once the server's
  today is later than the run's: a new day doesn't change `rev`. A read that failed
  for a passing reason (offline, a server's fault, a busy server) is made again after the next good
  read of the state. After a save,
  `landing` holds the saved programme's id until the Library row has landed (K174). `adding` holds the
  tracker whose overview is to open with the Add activity form open, until it has (K511). A start, a confirmed change and an end
  call `sync.refresh()`, so the week reads the plans the server wrote. Nothing here queues: offline
  (`offline`), the controls are disabled with one line saying why. `src/lib/programmes.ts` holds
  the API types, the wording, the change bodies and `runsFromState`. `src/lib/work.ts` words the
  work charts (K179, spec 2026-11-19-work-charts §5): amounts with a thousands separator, the line
  over each chart, and the sentence naming what the total leaves out.
- **The views.** `ProgrammesPage.vue` is `#/programmes`: the Started, Order, Library, Reference and Add tabs (K161, K520), and
  Preview and start in place in the library list (K147). `ProgrammeBuilder.vue` is
  `#/programmes/new` and `#/programmes/<id>/edit` (K183 to K192): its state is the document
  itself, read and written by path through `src/lib/programmeDraft.ts`, and the weeks beside it
  come from `POST /api/programmes/draft`. With unsaved changes its `leaveGuard` asks before the page
  goes (spec F9): App calls `blocks` on each hash change with the address of the page it shows
  (`pageAddress`: under the PageDialog, the page's), so a dialog over the builder opens without a
  question, and `ask` before a tracker added in one opens the week. `ProgrammeOverview.vue` is
  `#/programme/<tracker>`: the plan in `ui/programme-grid/ProgrammeGrid.vue` (K142, K143), the
  Changes tab with Undo, the controls, and Show it in the plan with its bar at the foot (K148).
  `ui/change-sheet/ChangeSheet.vue` is the two-step change sheet (K144) that the overview opens,
  and an activity's page for Pause, Resume and End (`ItemProgrammeChange.vue`).
- **A programme activity's numbers** (K505, K506). `useItemProgramme` (`src/composables/itemProgramme.ts`)
  reads them from the run's grid on the day changes count from, through `src/lib/programmeEdit.ts`. A box
  that is left previews a Set value or Set increase and confirms it at once, one save after another, and
  tries once more when the plan moved on between the two. A Set value doesn't reach a week with its own
  number, a deload or one set by hand. When the preview shows that, an Edit week for the week on show is
  sent instead. Undo is the log's own `undo`, from today or the start of a run still to begin
  (`firstChangeDay`). Save in the foot waits for what is still saving, and stays on a box with an error.
  Any other way out leaves the save running, and a refusal then goes to the sync notice. An end set for a
  later day refuses every change, so the plan is in words from then on (`ending`). The charts are `ItemCharts.vue`'s (`ui/programme-chart/`, K145, and the work).
- **The work charts** (K179–K181). The run's `work` is the server's (W4): a total over the
  weighted activities and a series per activity, each a week per grid week. The overview's Work
  tab, between Plan and Changes, is `ProgrammeWork.vue`: "The whole programme" with its line, the
  legend, its chart (300px) and what it leaves out, then "By activity", a chart (200px) per
  activity. The activity's page shows its own chart beside the step chart, in Charts (K507).
  `ui/work-chart/WorkChart.vue` draws a column per week, outlined at the work planned and filled
  with `pen` to the work done, this week on a `tile` band. Every chart lays its weeks on the
  run's grid weeks (`workFrame`), so an activity added later or ended early lines up with the
  total. Columns sit at least 18px apart; when they don't fit, the plot scrolls sideways inside
  itself with the axis fixed at the left, opening on this week (K181). A run from an older
  server, with no `work`, shows no Work tab and no chart. In the week view the sidebar's Programme
  opens the overview, named for the run's week ("Week 4 of 8. Open the programme", K296), and
  `TrackerSection.vue` reads the run's week for each paused activity's sentence, which `TrackerRow.vue` shows in place
  of its boxes; `TrackerGrid.vue` puts a lock by a locked day's name, and `DayMark`'s `locked`
  keeps its box from pressing (K146). App.vue routes the two addresses (`src/lib/routes.ts`), and
  the sidebar's Programmes, or P, opens the page (K160, K373).
- **A plain tracker's work** (K289, K291). `GET /api/trackers/{id}/work?weeks=8` (`trackerWork`
  in `src/lib/api.ts`) sends the same shape as a run's `work`, its weeks with no programme week;
  `total` is null when nothing in the tracker counts reps or kg. `src/stores/work.ts` reads it
  once the tracker's changes have reached the server (`sync.loaded`, nothing pending), and again
  when the tracker's plans, day values or marks change or the week turns; nothing is cached, so
  offline a chart never read says it couldn't load. A programme tracker's and a food tracker's
  are never read. `WorkChart`'s `dated` labels each week by its Monday ("19 Oct") and names this
  week "This week", and `plainFrame` (`src/lib/work.ts`) lays every chart on the same Mondays.
  The activity's page shows its chart in Charts (`ItemCharts.vue`); `#/work/<tracker>`
  is `TrackerWorkPage.vue`, opened from the sidebar's Progress (K296, K372); Back puts focus on
  Menu (K302, K373).
- **Refused writes.** The outbox can hold a mark or a rest day made offline that reaches the server
  after its grace day, or a plan write to a programme tracker. The server refuses them with 409
  `locked-day` and `programme-tracker`. The sync store then drops the write, reads
  the state again so the change is undone here, and names it in its notice: `lateNotice` names
  the first refused mark's item and day and counts the rest, `lateRestNotice` does the same for
  rest days by tracker and day (set or cleared alike), and `programmeNotice` names the
  tracker. A mark or a rest day is never dropped silently. The grid gates a press on a locked
  day's name with `sync.locked`, as it gates a mark, so the refusal only meets a write queued
  before the day locked.
- **Import.** The app's import passes the file's `programmes`, `runs` and `order` through to
  `POST /api/import` as they are (`src/lib/transfer.ts`, `importFile` in the sync store). The
  server reads and checks them, so a run imported through the app keeps its log and its locked
  days. Settings says so when the server left the file's order out.
