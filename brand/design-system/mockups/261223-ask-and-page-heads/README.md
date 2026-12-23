# Ask, the way back, and Programmes

**Question:** how the pages beside the tracker say where you are and how to get back; how wide Ask's answer is and where it sits; what the shortcuts list shows on a page with no week; and the sizes on Programmes. The tracker view stays as it is.

**Status:** decided, 2026-12-23

**Link:** https://claude.ai/artifact/1ojMSKK66Mvf79DjBLTmvL (slug `06865061-5129-4bc0-950d-41c82e520f45`)

`gen.py` writes `index.html`; `proto.js` and `proto.css` draw every window. Menu works in each.

## Options

1. **The top of every page.** A (recommended): the tracker's own line, with Menu, "← Strength & Mobility" and the title centred. B: the title at the left, under them. C: as A, with the arrow alone.
2. **Ask's answer.** Lines of 95 characters, from 68. A (recommended): the question beside the answer, centred together. B: the question above the answer.
3. **The shortcuts list on Ask.** A (recommended): the tracker's keys greyed. B: left out.
4. **Programmes.** A (recommended): the tracker's text sizes and the activity window's buttons. B: only the two faulty buttons.

In every option: Ask shows Document with no switch, its code kept; M and Q open the sidebar on every page; T, P, S and C work on every page; H goes to the first tracker, and B and Esc go back a step.

## Decision

John, 2026-12-23, picked A for all four questions.

## Rounds

- **1, 2026-12-23:** the first options.
