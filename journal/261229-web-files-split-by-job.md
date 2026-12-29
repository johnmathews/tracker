# 2026-12-29: web files split by job, and one home for shared parts

> Purpose: what the review found in the shape of the web app's code, and what moved where. Some files each
> held several jobs, and logic copied between screens had begun to differ.

## 1. One home for what screens share

- The page surfaces are listed once in `main.css`.
- The folded and short window sizes come from `src/lib/folded.ts`. A test compares them with
  `main.css`.
- The bar and Edit plan's line use one tracker name field (`nameField.ts`).
- The two change sheets share preview and confirm (`previewConfirm.ts`). One difference stays on
  purpose: only the RunActionSheet moves focus to the summary when the run has changed meanwhile.
- Rows, tiles and Customise trackers' list share one drag helper (`useCarry`). This fixed a fault: a
  key could pick up a second row or tile while a pointer held the first.

## 2. Files split, moving code only

- `ItemPage.vue`, `App.vue`, `SettingsPage.vue`, `ProgrammesPage.vue`, `screenSprint.ts` and
  `src/stores/sync.ts`.
  [architecture.md](../docs/architecture.md) §1 says where each part went.
- `SettingsPage.vue` keeps the import's state itself, so an import waiting for its answer is still
  there after a look at another tab.
- `screenSprint.ts` still exports the names it did, so its tests pass unchanged. `useScreenSprint`
  itself stays one long function: its handlers share about forty variables.
- `src/stores/sync.ts` went last, after the change to how settings are saved. The store keeps sending,
  reading and conflicts, which share the revisions they compare.
