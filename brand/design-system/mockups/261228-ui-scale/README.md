# One size for the whole interface

**Question:** how an Interface size setting in Labs scales the app on a laptop or desktop, and whether Settings gets smaller for everyone. A phone and a tablet stay as they are.

**Status:** decided, 2026-12-28: Q1 A, Q2 A (K410, K411)

**Link:** https://claude.ai/artifact/JfP2NQK6Pu4a6CZeWqLav7 (slug `8f073168-f33f-448f-b8b6-b74e74e9d504`)

The pictures are captures of the real app on the e2e suite's fixtures, with `--u` in `src/styles/main.css` multiplied by the size and never under 0.75px.

## Options

1. **The day boxes.** A (recommended): they keep their size, as with the browser at 75%. B: they shrink too (`--g` as well as `--u`).
2. **Settings.** A (recommended): the activity dialog's sizes (K330), for every account on a laptop or desktop. B: as today.

In every option: a Stepper, Interface size, first in Labs, 70% to 110% in steps of 5%, 100% until an account picks, saved with the account. Text and buttons keep their smallest sizes.

## Decision

John picked A for both on 2026-12-28. K410: Interface size scales everything but the rows and day boxes. K411: Settings has the activity modal's sizes on a laptop or desktop, for every account.

## Rounds

- **1, 2026-12-28:** the first options.
