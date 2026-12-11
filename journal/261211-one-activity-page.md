# One page to add and edit an activity

> Purpose
>
> Records how the new-activity page and the activity page became one page on 2026-12-11, what
> John decided on the mockup's comments (K259 to K269), and the traps found on the way.

## 1. The request

John: "i want the edit activity and create activity views to be essentially the same and i want to
work on this view first", with the design in an artifact he could comment on.

## 2. The mockup, and why it became the page alone

The first artifact (`261211-one-activity-page`) was a mockup page of scaled frames: today's two
screens, then the options side by side. John: "with the view embedded into the artifact i cannot
isolate individual ui elements to comment on. i need to be able to have just the ui as the
artifact". It was republished as the screen alone at full size, real DOM, each option a `#hash`
of the same page (`ui.html`). From then on every decision came from a comment on an element.

## 3. What was decided

- K259, K260: one page, saved as each field loses focus. The name adds the activity, and the page
  becomes its page in place (the address replaced, not pushed, so Back still goes to the week).
  Before that every row shows, empty, with a line saying how it saves.
- K261 to K265: no chips beside the name; every typed field plain like the title (no box or fill),
  with hints; "Muscle groups" for Works (label only, the key stays `works`); no notes hint; the
  plan in three rows.
- K266 to K268: Measure and Sides keep their switches; Times a week typed; Weight a switch,
  Bodyweight | In kg. K267: the notes in the sans, upright, on this page.
- K269: number fields. John asked what a letter or a non-whole number does. Letters were already
  dropped as typed, but Sets and Reps also dropped the point, so "2.5" became 25 without a word.
  Now a point or comma stays and says "Enter a whole number.", and Times a week is 0 to 7.

## 4. Traps

- **Two comments missed.** Rounds 3 to 10 answered seven comments; the Times a week and Weight
  threads were left open while the build started, and a broad chat question ("keep the
  controls?") was recorded as K266 although the Times a week comment asked the opposite. Found by
  reading the threads again. Rule kept since: before calling a design decided, check every thread
  is resolved, and apply all of them to the mockup before the code changes in one batch.
- **K261's first wording was wrong.** It said only the item page drew the chips; the week's rows
  draw them too (`type.details`, TrackerRow), so the chip helpers stay.
- **Save on leave needs a flush.** A field still focused when the page goes (Back, a hidden tab)
  never blurs in time, so the page saves what it holds from `onBeforeUnmount` and on
  `visibilitychange`.
- **The notes' blur comes a turn late:** the editor waits to see whether focus went to the
  FormatBar's link field, so tests leave the notes with `leaveNotes` (notesKit), which awaits it.

## 5. What changed

`NewItemPage.vue` is gone; `ItemPage.vue` takes an optional `itemId`. TextField gained a `plain`
variant, NotesEditor a `placeholder` and a `blur` emit, TitleField lost its fill. `PlanFields.vue`
lays out the rows, the typed Times a week and the Weight switch. The cards (ItemPage, TextField,
NotesEditor, TitleField), `docs/architecture.md`, `docs/development.md` and `docs/brand.md` follow.

## 6. Coverage threshold lowered to 90%

Shipping took two extra coverage runs. With the machine's load average between 12 and 46, one
test file's worker failed to start, its file's lines went uncovered, and the 100% lines and
functions gate failed although every test that ran passed. John: "e2e test threshold must be lower
than 100%. it can be 90%." The front-end coverage gate in `vitest.config.ts` (the only percentage
threshold, since e2e has none) is now 90% for lines, functions, statements and branches; it was
100, 100, 99 and 98. The API's coverage gate is unchanged.
