# Settings and Profile as modals over the week

**Question:** what shape Settings and Profile take as dialogs over the week, the way an activity
and New tracker open. Three questions: Settings' shape on a laptop, what a phone shows, and
Profile's size. What each one holds stays as it is, word for word: Settings' five tabs and their
settings, and Profile's Account, Your goals and Your limits. The same in every option:

- × in the dialog's head replaces the page's arrow back.
- Esc, ×, the browser's Back and a press on the dimmed week close the dialog. The week comes back
  as it was, with focus on the bar's Settings or Profile.
- Each tab keeps its address (`#/settings/labs` opens Settings on Labs over the week), and
  choosing a tab replaces the address.
- The Profile menu keeps Profile and Sign out. Profile opens the Profile dialog.
- Sign out with unsent changes asks first ("Sign out now?"). The question opens on top of the
  dialog, over a second dimming.
- Settings opens even before the account has loaded, as the page does today.
- The bar shows Settings and Profile in Edit plan, so the dialogs open over Edit plan. The S key
  opens Settings over the week too.

**Status:** decided: Q1 B, Q2 B, Q3 A (K339)

**Link:** https://claude.ai/artifact/9EytMuRu65KwoBrmZP9Cgm (slug `42bcd5d2-4825-4094-ad35-5b2f187c31ae`)

The page draws every window with `proto.js` (a 1440 × 900 laptop at u = 1.125 and a 390 × 844
phone) and `proto.css` (the cards' styles, every proposed value a `--candidate-*` property), each
in a light and a dark pane side by side. Settings' tabs are the SettingsPage card's own markup,
extracted from its `preview.html` into `settings-card.js`; Connections is the ConnectionsSection
card's listed state. Each dialog is measured as it is drawn, and a table gives every tab's height
in 1 A and 1 B. `try.html` is one live window: the bar's Settings and Profile, the Profile menu,
the tabs, Sign out's question, Esc, × and the dimmed week all work, with a switch for each
question, the window and the theme.

## Options

### 1. Settings on a laptop

- **A.** The activity modal's shape: 960u wide (1080px at 1440 × 900), its head "Settings" and ×,
  the five tabs in a row under the head, staying put while a tab scrolls. One height on every tab:
  the window's height less 48u above and below (792px), because Appearance alone is taller. Every
  tab keeps the page's rows, the heading on the left. Switching tabs never moves the dialog's
  edges; sized to each tab instead, it would jump between 358px (Daily goal) and 792px. It costs
  empty space: Daily goal, Your data and Labs leave more than half of the dialog empty.
  (Recommended: it matches the activity modal and New tracker.)
- **B.** Wider, 1120u (1260px), at A's height, with the tabs as a list down the left: the open one
  in ink with a 3px ink rule at its right edge, on the list's line. Each tab's settings fill the
  right side under their heading: Marks fits three to a row (two in A) and Appearance scrolls
  about 300px less. Connections is only a little shorter, since its lines stop at a reading width.
  It covers almost all of the week, the Tabs card needs an upright form, and on a phone the list
  goes back to a row of tabs.

### 2. On a phone

- **A.** A sheet over the whole screen, as the activity modal is on a phone: the title and × in
  its head, Settings' tabs wrapping onto two lines under it and staying put. Back and Esc close it
  as on a laptop. The title is 22px sans, where the page has a 30px serif heading.
  (Recommended: × is the way out on every screen.)
- **B.** Settings and Profile stay pages on a phone, as New tracker does: the arrow back, then the
  heading, the tabs scrolling with the page. A phone and a laptop then show one screen two ways.

### 3. Profile's size on a laptop

- **A.** Narrower, 720u (810px), and as tall as its content: 775px at 1440 × 900, of the most it
  can be, 792px. The headings keep their place at the left in a 160u column, and the sections sit
  24u apart (32u on the page). More of the week shows round it; Profile and Settings differ in
  size. (Recommended: no empty space.)
- **B.** Settings' size (1 A's, 1080 × 792px), with the page's rows and spacing. One family look.
  The three sections need 742px of a 714px body, so the last 28px scroll.

Contrast: everything is the system's colours, now on `panel` where the pages had `canvas`. Every
pairing that changes is measured on the page and passes in both themes (the yellow mark is held to
1.5:1, as on the page). The brief named "Sign out everywhere" or "Delete account" for the confirm on
top; Profile has neither, so the page draws Sign out's own question, "Sign out now?".

## Decision

Q1 B (wider, tabs down the left), Q2 B (pages on a phone), Q3 A (Profile narrow, sized to its content). All in K339. 2026-12-18. John: "settings on a laptop: B, on a phone  B, profile A". Recorded in `docs/decisions.md` §4.54.

## Rounds

- **1, 2026-12-18:** the first options. John, note 10 of his UI feedback: "i want the settings
  views and profile views to become modals like the "add activity" and "add tracker" features."
- **2, 2026-12-18:** John picked. Q1 B (wider, tabs down the left), Q2 B (pages on a phone), Q3 A (Profile narrow, sized to its content). All in K339.
