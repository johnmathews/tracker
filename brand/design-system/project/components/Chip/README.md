A small quiet tag under an exercise name that says how much: sets × reps or time, each side, or the weight, and in a week whose plan changed on a day, the change ("2 × 12 → 15 from Wed", K287). After a programme's name it can say one state instead: "Shared".

## Use

- `label` type (16/22, 600) in `ink-secondary` on a `tile` fill, `radius-sm`, `space-2` side padding, no border. Chips sit `space-2` apart and wrap; they never truncate. In a WeekGrid row a chip is one size up, at 18, and grows with the screen (K46), and drops its fill (below).
- One chip for the count, one for the weight. Write them from the exercise's fields:

  | Fields | Chip |
  | --- | --- |
  | sets and reps | "3 × 12" |
  | sets and reps, each side | "3 × 8 each side" |
  | reps only | "10 reps a set" |
  | reps only, each side | "8 each side" |
  | sets only | "3 sets" |
  | sets and time | "3 × 45 s", "3 × 2 min" |
  | time only, each side | "1 min 30 s each side" |
  | weight | "16 kg" (a second chip) |
  | a count's target for a day (K424) | "5 cups a day", or "5 a day" with no unit |
  | nothing | no chip (not a dash) |
  | a run (K239) | no amount chip, only its weight's, if it has one (K354) |

- Use the multiplication sign "×" with spaces, never "x" or "*". Figures, not words: chips are data.
- **A changed week (K287, mockup `261216-plan-changes-from-a-day`, option 2A):** when a week's plan changes on a day (a change that counts from Wednesday, K286), the chip says the change: the week's chip before the change and after it, written once, with the old and new parts side by side. "2 × 12 → 15 from Wed": the old number in the chip's `ink-secondary` at 400, the arrow "→", the new number in `ink` at 600, then "from Wed" back in the chip's own look, as a programme's split week says "40 → 45 kg" (K148). The arrow sits at what changed, so a change of sets reads "2 → 3 × 2 min from Wed", and a weight "16 → 20 kg from Wed"; a weight added or taken off reads "Bodyweight → 16 kg from Wed" and "16 kg → bodyweight from Wed". A chip that didn't change stays as it was. With more than one day of changes, the chip says the last one, against the day before it. A change of Times a week has no chip: the activity's page says it (K288). A run has no amount chip, so a change from a run to a counted measure reads "None → 2 × 12 from Wed", and back "2 × 12 → none from Wed" (K354). The row keeps its height: in the week the chip stays on the name's line, and the name is cut first. The next week, with no change of its own, has the plain chip again.
- **In a week row (K342, mockup `261218-week-rows`):** the chips share the name's line and sit on its baseline, so the numbers and the name read as one line of text. On screen a week row's chip has no fill and no side padding: the label's `ink-secondary` at 400, straight on the row's `canvas`, at the chip size (`--detail-text`: `--fs-chip`, or 90% of it on a laptop or desktop, K392) with a 1.25 line height. The chips sit 12u apart and 12u after the name (8px folded). They never wrap: a name too long for the line beside them is cut with an ellipsis, and the chips stay whole (WeekGrid, K340). The note takes the line below (K43). Everywhere else a chip keeps its `tile` fill, and on paper a week row's chip prints outlined like any other. The app's Chip takes `inWeek` for it.
- **A state (K171):** one chip, "Shared", after a library programme's name on the admin's Programmes page, on the name's line, `space-3` after it, wrapping under it on a narrow screen. It says the programme is in the shared library. It is the only state a chip names; a state that needs an action, or a colour, is not a chip. Nobody but the admin sees it.
- Never the `pen` colour, never a colour per exercise type, never clickable. A chip is information, not a filter or a button.
- **Print:** the fill drops and a 1px rule outlines the chip, so it survives black-and-white printing.

## States

One state. Chips don't hover, select or dismiss. "Shared" is words in a chip, not a state of the chip: it looks like every other. A changed week's chip is the same chip with two inks in it (above).

## Accessibility

- Plain text in a `<span>`; a screen reader reads "Squats, 3 × 15, 16 kg" in order, and "Strength 5×5, Shared" after the name's heading. Read "×" as "by" only if testing shows a screen reader skipping it; VoiceOver and NVDA read "times".
- A changed week's chip draws its words for the eye only (`aria-hidden`) and says the change in words for a screen reader: "2 × 12, then 2 × 15 from Wednesday" (the chip before, then after, from the day in full), since an arrow reads as "right arrow".
- `ink-secondary` on `tile` meets 4.5:1 in both themes (measured by the gate), and so does the new number's `ink` on `tile`. A week row's chip, `ink-secondary` on `canvas`, meets it too.

## You provide

The text, already formatted as in the table above, or "Shared". For a changed week, the parts in order, each plain, old or new, and the words a screen reader says (`changedDetails` in `src/lib/trackerTypes.ts` writes both from the item before and after the change).
