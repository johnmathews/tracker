# Smaller names and sidebar text on a laptop

**Question:** how much smaller the activity names and the sidebar's text get on a laptop or desktop, and the control in Labs that tunes them. A phone and a tablet, the day names, the boxes and the row heights stay as they are.

**Status:** decided, 2026-12-23 (K391, K392, K394)

**Link:** https://claude.ai/artifact/QFksbwzf7L634CiaefyJDM (slug `bc51a3aa-a47e-4d42-a11d-bf149141a130`)

`gen.py` writes `index.html`; `proto.js` and `proto.css` draw every window. The steppers at the top move the two live windows.

## Options

1. **How much smaller,** the default for everyone. A (recommended): 90%. B: 80%. Any mix of the two texts works.
2. **Sets, reps and notes.** A (recommended): they shrink with the names, never under 16px. B: they stay.
3. **The control in Labs.** A (recommended): a Stepper for each, in steps of 5% from 70% to 110%. B: Small, Medium, Large.

4. **How wide the sidebar is** on a laptop or desktop, with its text at 75%. A (recommended): max(260px, 255u), three quarters of today's max(320px, 340u), as the text is. B: max(280px, 300u). C: max(250px, 220u). A phone keeps its width.

In every option a name is never under 16px, the sidebar's words never under 14px, and the sidebar's icons shrink with its words.

## Decision

John, 2026-12-23, picked A for questions 1 to 3: names 90%, the sidebar 90%, the sets, reps and notes shrink too, and steps of 5% in Labs. After trying it in the app he set the sidebar to 75%.

Question 4: B, max(280px, 300u).

Built differently from the drawing: the count in a box shrinks too, since it is always the size of the reps (K342), and the two Steppers stand first in Labs.

## Rounds

- **1, 2026-12-23:** the first options.
- **2, 2026-12-23:** the sidebar's width, after John tried the build: "the sidebar seems unessarily wide".
