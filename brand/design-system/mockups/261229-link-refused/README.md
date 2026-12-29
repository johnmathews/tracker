# When a link can’t be used

**Question:** what the FormatBar does when Add is pressed with an address it can't use. Today it does
nothing and says nothing. The bar's place, its field and Add stay as they are.

**Status:** decided, 2026-12-29: A (K480)

**Link:** https://claude.ai/artifact/WnGBwR5FKgMkmWMrsbfvcz (private)

## Options

- **A.** An error under the field, as TextField's: `caption` in `error-ink` with the 16px `circle-alert`,
  the border in `error-ink`, gone as soon as the text changes. The bar grows by one line. (Recommended:
  it says what to do, and looks like every other field.)
- **B.** Add at 40% until the field holds a web address. No words, and the bar keeps its height.

## Decision

**A.** John (2026-12-29), asked with A recommended: "yes to all". Built in FormatBar as K480.

## Rounds

- **1, 2026-12-29:** the first options.
