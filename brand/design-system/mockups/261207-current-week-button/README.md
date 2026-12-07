# Where View current week goes on a phone

**Question:** on a phone held upright, where "View current week" goes in the week band on another week, so it is less prominent than the framed button under the title (K130, P2). It still shows only on another week and goes back to this week. A desktop, a phone on its side and Edit plan's bar stay as they are.

**Status:** decided: C (K235)

**Link:** https://claude.ai/artifact/QjjisR9WnBEYvztgiYCzoC

## Options

- **A.** Words in the band's top right corner, beside the handle, in the space above the title: 15px, ink-secondary, underlined as a link, a 44px target. The band keeps this week's height; the title stays centred at 30px. (Recommended: the words stay, and nothing moves when the week changes.)
- **B.** A quiet back arrow (Lucide `undo-2`), 24px in ink-secondary, no frame, at the right end of the title's line, named "View current week" for a screen reader. The band keeps its height. No words.
- **C.** Under the title as now, but an underlined link without the frame: 15px, ink-secondary, a 24px line. The band grows 28px on another week instead of 50px.

## Decision

C, 2026-12-07, chosen from the options in the question ("C: link under the title"), over A, the recommended one. Recorded as K235 in `docs/decisions.md`. In the app the link's press target is 44px tall, centred on its 24px line.

## Rounds

- **1, 2026-12-07:** the first options. John, on the phone: "the "view current week" sits below the week number and takes a lot of space. Let's move it to the side or something, so it isn't so prominent."
