# Click to edit an activity's name and notes

**Question:** how an activity's page edits its name and its notes with one click, as Linear does
with an issue's title and description, with no Add notes, Edit notes or pen to press first. It
covers the activity's own page and the new activity page. Details and the plan keep their boxes,
print keeps the formatted notes, an activity not in the week stays read-only, and the new page's
Notes keep the open 3-line box (K237).

John, 2026-12-09: "if i click on the text i immediatly am able to begin editing it ... this is
excellent low-friction UI. can we do this? if yes, also i want to be able to click on the title of
an activity to update it ... this design pattern should be applied across the create/edit activity
views".

**Status:** decided: 1B, 2A, 3A, 4A, 5A (K254 to K258).

**Link:** https://claude.ai/artifact/MZ74hXZM1JWuczQRQtcoa7

## Options

Every option is a live prototype (`proto.js`, `proto.css`), at 1280×800 and 390×844 in both
themes, with `try.html` at full size. Proposed values: the tile fill behind the name and the notes
under the pointer and while editing (`--candidate-hover`, `--candidate-edit`), reaching 12u past
the words (8px folded) so nothing moves.

### 4. The formatting bar's look (decided: A)

Select words in the notes, and a bar offers Bold, Italic, Bulleted list, Numbered list, Link and
Code (the formats the notes store); a pressed button shows a format the words have, and a press
removes it; Link turns the bar into a "Paste a link" field. On a laptop it shows over the
selection. Proposed: 44px buttons, 22px icons, the selection in `focus` at 28%.

- **A. The Menu card's panel:** `panel`, 1px `line`, `radius-lg`, `shadow-overlay`; a pressed
  format `ink` with `on-ink`. (Recommended: built from a card the app has, calm on the page.)
- **B. An ink pill, as Linear's:** `ink` fill, `on-ink` icons, round ends; a pressed format
  `on-ink`.

### 5. The bar on a phone (decided: A)

iOS puts its own Copy and Paste menu above a selection.

- **A. Above the keyboard,** full width, the whole time the notes are being edited, so Bold or a
  list can start before typing. (Recommended: one place, never under the phone's menu.)
- **B. Under the selection,** only while words are selected; can end up behind the keyboard.

### 1. The notes (decided: B)

- **A. A click turns the words into their markdown, in place.** Same italic serif, same place,
  the cursor where the click landed (the formatted text's offset mapped onto the markdown, syntax
  skipped). Click away or Esc: formatted again. A link still opens; a drag still selects. No notes
  yet: the open 3-line box (K237). (Recommended: one click, the notes stay markdown as stored, no
  new editor.)
- **B. Formatted while you type,** as Linear's editor: "- " starts a list, **word** turns bold.
  Needs a rich text editor (Tiptap, about 100 kB) and a markdown round trip on every save.
- **C. Always the box,** showing the markdown, as the details are. Formatted only on paper.

### 2. The name (decided: A)

- **A. The name is the field.** A click puts the cursor where it landed, in the title's own type
  and place; the chips stay. A tile fill under the pointer and while typing. Enter or a click away
  saves; Esc puts the old name back; Enter on an empty name says "Enter a name.". No pen.
  (Recommended: the closest to Linear, and nothing moves.)
- **B. A click opens today's box** (K121's field), the cursor where the click landed, no Done, no
  pen; the chips hide while it is open.

### 3. The name on the new activity page (decided: A)

- **A. The name where the title goes:** an empty title with "Name" in it in `ink-secondary`, the
  cursor there on arrival. (Recommended: one look for a new activity and an existing one.)
- **B. Keep the Name box:** today's labelled TextField.

## Decision

- **1. The notes: B, formatted while you type.** John, 2026-12-09: "stay formatterd, like in
  linear", and asked for a bar over selected words, as Linear's, "this avoids having to care about
  markdown formatting" (questions 4 and 5).
- **2. The name: A, the name is the field.** John, 2026-12-09, picked "2A. The name is the field
  (Recommended)".
- **3. The new page's name: A, where the title goes.** John, 2026-12-09, picked "3A. Name as the
  title (Recommended)".
- **4. The bar's look: A, the Menu card's panel.** John, 2026-12-09, picked "4A. Menu card's panel
  (Recommended)".
- **5. The bar on a phone: A, above the keyboard.** John, 2026-12-09, picked "5A. Above the
  keyboard (Recommended)".

Recorded as K254 (the notes), K255 (the FormatBar), K256 (above the keyboard on touch), K257 (the
name is the field) and K258 (the new page's name).

## Rounds

- **1, 2026-12-09:** the first options for questions 1 to 3. John picked 1B, 2A and 3A.
- **2, 2026-12-09:** 1A, 1C, 2B and 3B off the page; the decided picks shown together; questions
  4 (the bar's look) and 5 (the bar on a phone) added at the top, after John's screenshot of
  Linear's selection bar. John picked 4A and 5A.
