# Tracker

> Purpose
>
> A weekly workout and diet log: your own trackers, their items down the side, Monday–Sunday
> across the top, one click to tick a day. A Vue 3 + Vite single-page app (Tailwind CSS 4, shadcn-vue on Reka UI,
> built to the Notebook design system) with light and dark themes, and a Python API that keeps each
> person's data in sync across devices.

## 1. What it does

- **Today.** The app opens on Today, the screen before your trackers. First comes
  what is for today, each with its plan beside it: the session the order of your programmes gives
  today, the activities recommended today, and those with no days of their own. Under it is **Missed
  in the last 7 days** or, when nothing was missed, **Tomorrow**, which a rest day leaves out. Each row has today's box, the same one as in the tracker. A press on a tracker's name goes to that
  tracker.
- **Trackers.** The week holds your trackers, one screen each. A new account has three:
  Strength, Cardio and Food. Each tracker has a name and a kind, set when it is made: Strength,
  Cardio, Food, Mobility or Habits. The kind decides what an item records and how a day is marked.
  Dots show which one you are on: in a row under the name, or down the left margin on a phone. On a
  laptop, a press on a dot goes there.
  **New tracker** in the sidebar makes another, which starts empty in the week on screen and shows
  last. In Edit plan a click on a tracker's name renames it. **Delete tracker** in the sidebar
  takes the tracker on screen off this week and every week after, after a confirmation. It goes at
  once, on every device and in every view. Earlier weeks keep it, with its marks and notes: go back
  to one to see it. An
  account holds up to 100 trackers.
- **Strength.** Each day, pick a few exercises (default three) and mark their cells. A press steps
  a day through green (done well), yellow (partly done) and red (too difficult), first in a
  zigzag, then a hatch, and back to empty: the colour says how it went, and the marker drawing is
  yours to choose. **Marks** in Settings swaps the squiggles for a solid fill, ticks (a tick, a
  wave, a wave) or faces (happy, so-so, so-so), drawn in marker or stamped on a coloured box; a
  press then steps green, yellow, red and back to empty. On an exercise with 1 or more sets, a
  press counts one set instead: 1, 2 … up to its sets and on past them, up to 20, on a box filled
  yellow until the last set and green from it. On any box, a long press steps the day back (one
  set fewer, or the mark before) and three quick presses empty it. Each exercise has a weekly goal of 0–7 days, set
  on its page. A day whose marked exercises reach **Exercises a day** turns green: its
  name in the header goes green and is underlined. **Daily goal** in Settings turns this off,
  and the per-day counters with it, for every tracker; the numbers are kept.
- **Rest days.** Press a day's name in a tracker's heading to mark it as a rest day, and press it
  again to unmark it. A rest day belongs to that tracker, and its marks still count. It keeps your
  run of met days going: Ask and the MCP tool `consistency` count it as met. **Rest days** in
  Settings picks a soft band down the day or its name only, and **Rest day colour** picks green,
  blue, violet or sand. A programme tracker's locked days can't be rested.
- **Mobility.** A Mobility tracker holds stretches and holds: sets, then reps or a hold time in
  seconds, each side if you like, and no weight. Its days are marked as an exercise's, sets counted the same way, and it has
  a daily target of its own (default three). A new Mobility tracker starts empty.
- **Cardio.** The Cardio screen holds cycling, running and the like. Each item has a
  time, a distance in km, both or neither, shown as chips ("30 min", "5 km"), and a weekly goal.
  A press steps a day through green, yellow and red, as an exercise's does. Cardio has no daily
  target, so no day turns green. A new account starts with none.
- **Food.** Each food records its days in one of three ways, chosen under **Measure** on its page. **Yes
  or no** is a tick or a cross. **Traffic light** is green for good, yellow for in between or red for
  bad: "did I eat enough vegetables?". **Count** is a number with a target for the day and a unit, such
  as 5 cups: each press adds one, yellow until the target and green from it. Only a green day counts
  towards the weekly goal and Foods a day. An empty box means nothing was logged. Defaults are Vegetables (7), Fruit (5),
  Fish (2) and Nuts (3). A day whose green foods reach **Foods a day** (default two) turns green,
  as an exercise day does.
- **Habits.** A Habits tracker is for anything else, such as sleep, reading or mood. It works as Food
  does, with a daily target of its own (default two), and a new habit's goal is every day.
- **Programmes.** A programme is a multi-week plan, written in a formal format an agent can push
  or built in the app's form, and kept in a library. Start one and it becomes a tracker of its own. Change it on any day,
  with a preview first; the days before yesterday stay locked, so the record of the past never
  moves. On the **Order** tab you arrange your programmes and rest days into seven places, and a day
  you miss moves the rest along, so no programme falls behind. See
  [docs/programmes.md](docs/programmes.md).
- **Normal mode and config mode.** The app opens in normal mode, where you only mark cells. The
  line at the top stays put and names the screen on show, and Today and the trackers move under it,
  one screen at a time.
  **Edit tracker** in the sidebar (or **E**) turns on config mode, called Edit plan in these documents. On a
  programme's tracker the item says **Edit programme**: a tracker stays as it is, and a programme ramps up or down. Its line
  keeps Menu at the start, the tracker's name in the middle and a green **Save** at the end (a tick on a phone);
  Save, **Finish editing** in the sidebar, **E** or **Esc** goes back:
  - while **Daily goal** is on, a counter after the title of each tracker with a daily target,
    reading "− 3 per day +", sets it (1–8): exercises a day, foods a day. Each tracker
    has its own, the same for every week. The week isn't shown over the trackers in config mode,
    since the bar shows it;
  - a click on a tracker's title puts the cursor in it: Enter or a click away saves the name, and
    Escape puts the old one back;
  - a tracker with no rows shows an **Add exercise** (or Add cardio, food or habit) row under its day names that opens the new item page (on a phone, not in weeks before the tracker was made or after it was deleted);
  - **Add exercise** in the sidebar (or the **A** key, on the tracker on screen; on a programme it is **Add activity**, which opens the programme's page with the form open)
    opens a new item page for that tracker in a modal over the dimmed week (on a phone, the whole
    screen): a name, then this week's plan, notes and details, in two columns on a laptop. Sets,
    reps and times a week sit in a small table. An exercise starts at one set of one rep, and
    takes sets, reps or a time in seconds (a plank), "Per set" or "Each side" and an optional
    weight in kg (e.g. squats with a 12 kg kettlebell); a mobility item takes the same without the
    weight; cardio takes minutes and a distance in km.
    The activity joins the week when you press Enter in its name or click away from it, and
    everything after that saves as you leave each field. **Save**, in the modal's foot, adds it and
    closes the modal in one press. **Esc**, the **×**, a
    click on the dimmed week and the browser's Back close the modal; a name never entered adds
    nothing. **Add another**, in the modal's foot, clears it for the next activity. A new activity goes to
    the top of the list;
  - each row has a grip at the left of its name: drag it up or down, or press Space, then ↑ or ↓, then Space, to move the row;
  - strength and mobility activities can share a **group**, such as Push Ups for its variations,
    set in the activity page's Group field, or by sliding a dragged row to the right: it groups
    with the row above it. Dragging up and down never groups. A
    folded group is one row whose boxes add up the day's sets; a press opens it. In Edit plan a
    click on the group's name renames it;
  - **New tracker** in the sidebar opens a modal over the week on a laptop and a page on
    a phone: a name, a kind with a line saying what it records, and your trackers listed beside
    it (under it on a phone), the new one last, filling in as you type. **Esc** closes it;
  - **Customise trackers** in the sidebar, or **R**, lists your trackers in order. Drag one by its
    grip, or press Space, then ↑ or ↓, then Space. Today comes before them. Each can have
    a colour, a line under its name;
  - pressing a name opens that item's page, where everything about it changes, in either mode:
    a click on its name renames it, its notes edit where they stand, formatted, with a bar for
    selected words, and **Remove**, at the modal's bottom right, takes it off the week after a
    confirmation (its marks stay stored). A note is markdown and belongs to its week, as the plan does; it shows under the
    item's name, and pressing it opens the whole note with its links. New items start with a goal
    of 3.
- **An item's own page.** Pressing an item's name, in either mode, opens its page in the same
  modal over the dimmed week, compact enough that a whole activity fits a laptop screen without
  scrolling. Its head holds the kind and the name, with the activity's group in
  brackets after it (or, as Settings › Labs › Activity group picks, a Group section of its own). Its foot holds **Options**, **Remove** and **Save**. Changes save as you make them, so **Save**, **Esc**, **Q**, **X** or a click on the week close it, with no **×** on a laptop, and focus goes back to the name; on a phone
  it fills the screen. On a laptop its sections sit in two columns: the plan at the left, the rest at
  the right. Each section sits on a tile, under a divider or under a header band, as Settings › Labs
  picks. First comes
  the week's plan for the item, with a line saying which day a change counts from. **Recommended**
  picks the days it is best done on: the week colours the border of each planned day's box, past and marked days too. An
  activity in the order of your programmes is planned on its session's days. On a tracker
  without a programme, the plan also shows the activity's Work chart, week by week, and the tracker
  has a Work page for its total. Then the notes, up to 20,000 characters of markdown, which save as
  you type. The Notes heading has a **Show in the week** switch: off, the week hides that activity's note line and keeps a small mark that opens it. Then the details: equipment, what it works and a link for an exercise or a mobility
  item, a route and a
  link for cardio, and a serving and examples for a food, a link for a habit. Last come its last eight weeks, with how many days were marked
  against the goal; every mark counts, missed included, but only a green day on a food or a habit. Notes and details belong to weeks, as the plan does: an edit
  on this week carries on into the weeks after it, an edit on an earlier week changes only that
  week, and a line under the name says so on an earlier week. **Options** chooses which of these every exercise page shows, in which column,
  and in what order, by dragging each section's tile by its grip (or Space, the arrow keys and Space), in two columns on a laptop and one on a phone, and the same for every cardio,
  food and mobility page; the choice is saved with your account. Closing the modal returns to the
  name you pressed.
- **Weekly plans.** Each week has its own plan, so reps, sets, weights and goals can change from week
  to week. A week you haven't changed carries over the latest earlier week's plan; it gets its own
  copy the first time you change it or mark a cell. So a change to this week also reaches the weeks
  after it that you haven't changed yet. Within a week, a change to an amount or a goal counts from
  a day: today by default, or an earlier day picked with **Change day** on the item's page. The days
  before keep what they had. Raise Push Ups from 3 × 12 to 15 reps on a Wednesday, and Monday and
  Tuesday stay at 12. The week view's chip then reads "3 × 12 → 15 from Wed".
- **Menu** (three lines) at the left of the week's line opens the **sidebar** from the left, over
  the page. On the week it has three groups: the tracker on show's (Add exercise, Edit tracker, Ask,
  Progress; on a programme Add activity, Edit programme, Ask, Programme), **Manage trackers** (New tracker, Customise trackers, Programmes library, Delete tracker), and yours at its
  foot (Print…, Settings, Profile). On Today the first group has Ask alone, and on every other page **Home** and Ask;
  what acts on a tracker is left out there. Manage trackers is at the same height on every screen. **M** or **Q** opens and closes it, and **?** lists every
  keyboard shortcut: **C** for Ask, **T** for a new tracker, **R** to customise them, **D** to remove the tracker on show and
  the rest. The week's line names the tracker on show, centred;
  `←` / `→` and a sideways swipe move between weeks for every tracker, and past weeks persist.
  From the keyboard, the second Tab stop is a hidden **Edit tracker**, or **Edit programme** on a programme (**Save** while editing). **Print…** (or the browser's ⌘P) produces a page for each tracker, with the week at the top of each, in
  the light theme's colours on white paper.
- **Keys** on the week: **E** goes into Edit plan and out again, **Esc** leaves full screen or Edit
  plan, **F** is full screen, **A** adds to the tracker on show, in Edit plan too, and **D** removes it.
  On every page, **M** or **Q** opens the sidebar, **C** Ask, **T** a new tracker, **R** Customise trackers, **P** Programmes,
  **S** Settings and **L** its Labs tab. **H** goes to Today, the first screen, and **B** goes back, as the
  browser's button does. **?** lists the shortcuts, with the ones that need a tracker greyed on other
  pages. **Q** or **X** closes the dialog
  that is open. The other keys do nothing while you type in a field or
  a dialog is open. With the sidebar open they still work: it closes first.
- **Esc goes back** from every page the week opens: Settings, Profile, Ask, Programmes, a
  programme's overview, the programme builder and a Work page. It does what the way back at the
  top of the page does, one page at a time, so an overview opened from Programmes goes back there first. An open
  menu or question takes the Esc first. Esc in Ask's question box keeps the words for next time.
- **One screen per tracker.** The week fills the screen, and the bar stays out of sight. Edit plan
  puts its line in the week's place, so nothing below it moves. The sidebar's **Add exercise**
  opens a new item page for the tracker on screen, and **Progress** (a line going up) its Work
  page, or **Programme** a programme's overview. A food or habit tracker has no Progress. On a programme
  the first item is **Add activity**, which opens the overview with its form open. On a phone on its side, which has no room for the week's line, each tracker's
  title line has Menu at its start, then the name and the week; in Edit plan it ends with the
  week, "Week 51 ⌄", which brings the week's arrows down, then the green tick, Save. The sidebar there
  is wider, a column per group, so every item is in sight. A tracker with more rows than fit on its screen draws them a little shorter, so more show:
  every row is one height. Scrolling brings
  each tracker in turn, each taking the screen. A scroll stops at a tracker's edge, and moving on takes a fresh push from it: two clicks of a mouse wheel, one big scroll or two small ones on a trackpad, or a finger's pull past about a third of the screen (a quick flick needs less). With Settings › Labs › Scrolling at Normal it takes three clicks, or one big scroll. Only the current tracker shows, and the others fade out. An arrow at the
  foot of a screen leads to the next one. The
  screens wrap round: scrolling on past the last brings the first up from below, and scrolling up
  past the first brings the last down from above. Held upright, a phone or an iPad folds the week: each row's name
  above its seven boxes. A day that reaches its daily target turns green (while Daily goal is on).
- **Week view.** Settings picks **Mon–Sun**, **Last 7 days** or **Last 14 days**. The last two end
  on today, so on a Monday you still see last weekend. **Shade even weeks**, off by default, gives
  every second week a darker background. On a phone
  the days are one strip that scrolls sideways and snaps to a day, back as far as you scroll.
- **Settings** opens as a dialog over the week on a laptop, with its tabs down the left, and as a page on a phone. It sets how marks are drawn (Squiggles, Filled in, Ticks, Stamped ticks,
  Faces or Stamped faces), the theme (System, Light or Dark), the Week view and Shade even weeks. It has the **Daily goal** switch,
  which turns the daily targets and green days on or off on every device. It also holds export and
  import, and the Claude connections. **Labs** holds designs still being tried: Interface size makes
  the text, buttons and dialogs smaller or larger on a laptop or desktop and leaves the day boxes as
  they are, Activity names and Sidebar text set the size of each there, Scrolling sets how
  much a mouse or trackpad scrolls before the next tracker comes (Normal or Sensitive), Today screen puts each tracker's name beside its
  activities there or above them, Activity sections
  picks how the activity page sets its sections apart (Tiles, Dividers or Bands), Activity group puts an activity's group in brackets after its name or in a section of its own, and Names under the icons shows each icon's name beneath it in the band and the bar, Today's highlight fills today's day name in a colour of your choice, and Recommended days picks the border colour of the boxes on an activity's planned days, or none. Each has a tab of its own, with its own address:
  `#/settings/appearance`, `#/settings/daily-goal`, `#/settings/data`,
  `#/settings/connections` and `#/settings/labs`.
- **The top of every other page** is the week's own line: Menu, an arrow with the name of the tracker
  it goes back to, and the page's title in the middle. Ask, Programmes, a programme and the Work page
  have it, and on a phone so do Settings, Profile, New tracker and Customise trackers; on a laptop those four are dialogs
  that close with ×.
- **Profile** is the last item in the sidebar, beside the email you signed in with. The Profile page shows the account with Sign out, and two notes in your own words:
  **Your goals** (what you are working towards) and **Your limits** (what you have to work around:
  injuries, equipment, time, food). On a laptop it opens as a small dialog. Each saves when you pause typing. Ask and your Claude
  connections read them.
- **Ask** is a page where you ask an AI (Claude) about what you track: whether you are doing too
  much or too little for your goals, whether your diet is good enough, how steady your weeks are.
  It reads your plans, marks, weekly goals, daily targets, Your goals and Your limits, and the answer streams in
  as it is written, with a Stop button. It may say plainly that something is too little or too
  much, quote your goals and notes back, and count streaks. It sees each exercise's sets, reps and
  weight, the days a plan changed during the week, and the order of your programmes. Each account may ask 30 questions in
  any 24 hours by default; a chip under the box says how many are left. **History**, a panel down the left
  (a drawer on a phone), keeps every conversation on the server, synced across devices and in the
  export: pick one to carry on, start a **New conversation**, or remove one or all. Each
  question sits beside its answer, in one centred column.
  Ask shows in
  the sidebar only where the API has an Anthropic key, and only for an account
  `tracker-admin ask <email>` has let in (`docs/api.md` §3.2). Answers come from an AI
  and can be wrong, and aren't medical advice.
- **Try the demo.** A visitor can tap **Try the demo** on the sign-in screen and land in an
  account of their own, filled with three weeks of sample marks and a running programme, with no
  email or password. It is deleted on sign-out or after 24 hours, unless they **Keep this
  account** by adding an email and a password
  ([docs/specs/2026-12-05-visitor-demo.md](docs/specs/2026-12-05-visitor-demo.md)).
- **Accounts and sync.** Anyone can **Create an account** from the sign-in screen with an email and
  a password, or be invited by a link that names their email. Every account signs in with its email. Sign-up
  closes once `MAX_USERS` accounts exist (`docs/api.md` §4), and each account may store 5 MiB
  (§3). Where the API has a Resend key, a new account gets an email to **confirm** its address,
  and **Forgot your password?** emails a reset link (§4.1). Plans, marks, notes, details and the daily targets are
  stored on the server and sync across devices; the theme and the marks stay with each device. The app opens from a cached
  copy and keeps working offline, sending changes once the connection is back.
- **Export and import.** Settings → **Export** downloads your plans, marks, notes, details, daily
  targets, goals, the order of your programmes and Ask conversations as a JSON file; **Import…** merges such a file into your
  account. An import only adds: weeks you already have keep their plan, an item with notes or
  details on any week keeps all of them, no mark is ever cleared or changed, goals fill yours only when they
  are empty, and a conversation you already have stays as it is. The export is your own copy of
  your data.
- **Moving a log from before accounts.** A browser that kept a log before accounts existed offers
  it once you sign in: **Add to my account** merges it in, **Not mine** stops the question for you
  on that browser, **Later** asks next time. A log in another browser or profile can be moved with
  Export there and Import… here.
- **Ask an agent.** claude.ai, Claude Code and ChatGPT (on the web) connect to the API's MCP
  endpoint (`/api/mcp`) by URL and an OAuth sign-in. Claude Code, Claude Desktop and scripts can use a personal token
  instead, which you create in Settings › Connections. The agent reads how your weeks are going,
  as the app shows them, with each exercise's amounts and any change during the week. With write
  access it can edit plans, marks, rest days and the order of your programmes, and a plan change counts from a day, today by
  default. It can also write a
  programme in the `tracker-programme/1` format, save it to your library, start it and change it,
  showing each change's preview first ([docs/programmes.md](docs/programmes.md)).
  [docs/mcp.md](docs/mcp.md) says how to connect.

## 2. Getting started

Prerequisites: Node `22.18+` or `24.12+`, and **npm 11**. Node 24.12+ ships npm 11; on Node 22,
upgrade npm first, because the bundled npm 10.9 crashes while resolving this project's dependencies.

```bash
git clone https://github.com/johnmathews/tracker.git
cd tracker
npm install -g npm@11      # Node 22 only; or run: npx -y npm@11 ci
npm ci
npm run dev                # http://localhost:5173
```

The app needs the API to sign in. Run it alongside (Python 3.13 and [uv](https://docs.astral.sh/uv/)),
with `PUBLIC_ORIGIN` set to the dev server's origin. Then create an account at
<http://localhost:5173/#/signup>, or mint yourself an invite:

```bash
cd api && uv sync
export PUBLIC_ORIGIN=http://localhost:5173 COOKIE_SECURE=false DATA_DIR=./.data
uv run tracker-admin invite you@example.com          # prints http://localhost:5173/#/invite/…
uv run uvicorn --factory tracker_api.app:create_app_from_env --port 8000
```

For an account that already has data, seed the demo instead (same shell, any time; a second run
adds nothing):

```bash
uv run tracker-admin seed-demo                       # demo@example.com, password demo-password
```

It runs only against a local stack, and never overwrites a mark or a note. It also adds the
programme Beginner 5×5 to the library, and a running programme from it, started three weeks back.
The Programmes page and the week then show one. When it starts the run, it prints the run's
overview address, `#/programme/beginner-5x5-run` ([docs/programmes.md](docs/programmes.md)).
An empty shared library gains one programme, Base miles, so its section has something to show.
To publish to the shared library yourself, make your account an admin:
`uv run tracker-admin admin you@example.com` ([docs/api.md](docs/api.md) §3.5).
The database lives in `api/.data` (git-ignored). Accounts and data survive restarts, rebuilds and
branch switches. Deleting that folder, or `git clean -x`, starts over.

Vite forwards `/api` and the three OAuth discovery paths ([docs/api.md](docs/api.md) §3.3) to `http://127.0.0.1:8000` (set `API_URL` to change it). Open the invite link
from the dev server's own address: the API checks the `Origin` of every write, so
`http://127.0.0.1:5173` and `http://localhost:5173` are different origins.

Day-to-day commands:

```bash
npm test                   # Vitest suite (jsdom)
npm run test:coverage      # suite + coverage report in coverage/
npm run test:e2e           # Playwright browser checks: axe, phone width, focus (add a spec's path to run just it)
npm run lint               # oxlint + ESLint
npm run format             # Prettier
npm run type-check         # vue-tsc
npm run tokens             # regenerate src/styles/tokens.css from the design system
npm run build              # type-check + production build into dist/
npm run preview            # serve dist/ locally
```

In development, <http://localhost:5173/styleguide> shows the living style guide: every component
in each state, in either theme, with no sign-in needed.

[docs/development.md](docs/development.md) covers the toolchain, conventions and test layout, and
[docs/brand.md](docs/brand.md) the brand and the design system.

## 3. Deploy

Two containers: the app (static files on nginx, port **8080**) and the API (port **8000**), with
nginx forwarding `/api/` to the API so the browser sees one origin. CI publishes both as
multi-architecture images (`linux/amd64` and `linux/arm64`) to GHCR once CI passes on a push to `main`:

| Image                             | Tags                        |
| --------------------------------- | --------------------------- |
| `ghcr.io/johnmathews/tracker`     | `latest`, `sha-<short sha>` |
| `ghcr.io/johnmathews/tracker-api` | `latest`, `sha-<short sha>` |

Run them with Docker Compose. The API service must be named `fitness-api`, since that is the
host `nginx.conf` forwards to:

```yaml
services:
  web:
    image: ghcr.io/johnmathews/tracker:latest
    ports:
      - '8080:8080'
    restart: unless-stopped
  fitness-api:
    image: ghcr.io/johnmathews/tracker-api:latest
    environment:
      PUBLIC_ORIGIN: https://fitness.example.com # the address people open
      MAX_USERS: '50' # sign-up closes at this many accounts; '0' = invites only
      MAX_GUESTS: '20' # live demo accounts at once; '0' turns Try the demo off
      # Optional: email for confirming addresses and resetting passwords (docs/api.md §4.1)
      # RESEND_API_KEY: re_...
      # MAIL_FROM: Tracker <planner@fitness.example.com>
    volumes:
      - ./fitness-data:/data # owned by uid 10001
    mem_limit: 256m
    restart: unless-stopped
```

Create the data directory first, owned by the API's user. Docker would otherwise create it as
root, and the API (uid 10001) could not write its database:

```bash
mkdir fitness-data && sudo chown 10001:10001 fitness-data
```

Then start both, and create the first account at `/#/signup`, or mint one and open the link it
prints:

```bash
docker compose up -d
docker compose exec fitness-api tracker-admin invite <email>
```

Sign-up is open by default: anyone who can reach the address can create an account until 50
exist. Set `MAX_USERS` on the API to change the cap, or to `'0'` to allow invites only.
Try the demo is on by default too, with its own cap: 20 live demo accounts, and 3 an hour from one
client (`MAX_GUESTS`, `GUESTS_PER_CLIENT_HOUR`). Demo accounts don't count towards `MAX_USERS`.
Set `MAX_GUESTS` to `'0'` to turn the demo off.

Behind a proxy such as Cloudflare, set `CLIENT_IP_HEADER` and `TRUSTED_PROXIES` on the API
([docs/deployment.md](docs/deployment.md) §1). Without them every visitor counts as one client: five wrong
passwords from anyone lock that account for everyone, its owner included, for 15 minutes, and 3 demos an
hour serve everybody.

Serve it over HTTPS: the session cookie is `Secure`. For a plain-http trial, set
`COOKIE_SECURE: 'false'` on the API. Update with `docker compose pull && docker compose up -d`.
`GET /healthz` (nginx) and `GET /api/healthz` (the API) both return 200.
`docker compose up --build` in this repo runs both from source, serving the app on
`http://localhost:8083` (its `PUBLIC_ORIGIN`), and `scripts/compose-smoke.sh` checks the whole path
end to end.

[docs/deployment.md](docs/deployment.md) covers the images, nginx, CI and restoring a backup, and
[docs/api.md](docs/api.md) the API, accounts, backups and `tracker-admin`.

## 4. Documentation

| Doc                                                                                    | Covers                                                                                                                       |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)                                           | Components, stores, storage format, design decisions                                                                         |
| [docs/development.md](docs/development.md)                                             | Toolchain, scripts, conventions, tests                                                                                       |
| [docs/deployment.md](docs/deployment.md)                                               | Docker images, nginx, CI, GHCR publishing, restoring a backup, sign-up, email, Cloudflare and the egress proxy for agents    |
| [docs/api.md](docs/api.md)                                                             | The API service: endpoints, accounts, email, CLI, backups                                                                    |
| [docs/mcp.md](docs/mcp.md)                                                             | Connecting an agent over MCP: OAuth, tokens, clients, example questions                                                      |
| [docs/programmes.md](docs/programmes.md)                                               | The `tracker-programme/1` format for people and agents: values, progressions, changes, the lock on past days                |
| [docs/brand.md](docs/brand.md)                                                         | The brand, the design system and how to change them                                                                          |
| [docs/decisions.md](docs/decisions.md)                                                 | Why accounts, sync and the design system are built the way they are                                                          |
| [docs/specs/2026-10-24-brand-design.md](docs/specs/2026-10-24-brand-design.md)         | The approved brand spec (Notebook): intent, rules and calls K1–K8                                                            |
| [docs/specs/2026-11-14-account-trackers.md](docs/specs/2026-11-14-account-trackers.md) | The account trackers spec: kinds, ids, the weeks a tracker shows in, state and export v6 (K122–K126)                         |
| [docs/specs/2026-11-17-programmes.md](docs/specs/2026-11-17-programmes.md)             | The programmes spec: the format, runs, changes on any day, the lock and the views (K142–K166)                                |
| [docs/specs/2026-12-05-visitor-demo.md](docs/specs/2026-12-05-visitor-demo.md)         | The visitor demo spec: guests, caps, keeping, screens (K212–K217)                                                            |
| [docs/specs/2026-12-16-plan-changes-from-a-day.md](docs/specs/2026-12-16-plan-changes-from-a-day.md) | Plan changes that count from a day: day values, the week's goal, the screens, the readers, the Work page (K286–K291) |
| [docs/specs/2026-12-28-recommended-days.md](docs/specs/2026-12-28-recommended-days.md) | Recommended days: which boxes take the colour, where the days are kept, programmes and MCP (K415–K418) |
| [docs/specs/2026-12-29-today-and-tracker-colours.md](docs/specs/2026-12-29-today-and-tracker-colours.md) | Today and a tracker's colour: what Today lists, its rows, and where the colour shows (K432–K435, K438–K440) |
| [docs/specs/2027-01-01-programme-order.md](docs/specs/2027-01-01-programme-order.md) | The order of the programmes: seven places, missed days, Today's lists and the week's borders (K513–K521) |
| [design_handoff_exercise_planner/](design_handoff_exercise_planner/README.md)          | The original design spec and HTML prototype                                                                                  |

Development history lives in [`journal/`](journal/).
