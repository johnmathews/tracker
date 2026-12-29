# 2026-12-29: a tile for each tracker on Today

> Purpose: what John said about Today on a wide desktop, and what changed. The decisions are K439 and
> K440.

## 1. What John saw

Today had just shipped with its lists as wide as a tracker's week (K438). On a wide desktop the names were
at one edge and the week at the other: "i hate the super wide single column with a big blank gap in the
middle". John asked for a table no wider than its content, and a tile or column for each tracker.

## 2. The pick

The mockup `261229-today-tiles` had tiles as wide as their content (A), tiles of one width (B) and columns
with no tile (C). B was the recommended one. John picked A, for the uneven fit: "its organic and more like
how something might be written onto a whiteboard".

## 3. What changed

- Each tracker has a tile in both lists, its name always above its rows. Names beside and Names above left
  Labs the day they arrived.
- Labs has Width of Today instead: 50%, 75% or 100% of the page. It started at 100%, the picture John picked;
  John set it to 75% the same day.
- The setting is a new column (migration 39). `today_layout` stays, unused, so the API can be rolled back.

## 4. Worth knowing

- CSS can't make a block that wraps as wide as its longest line. Without help the tiles stand left of a blank
  strip. `src/composables/hugTiles.ts` measures the longest line and sets the width.
- 50% of a small laptop's page is narrower than a row, so the block is never held under 520u.

## 5. What is deliberately not done

- The tiles are not packed: a short tile leaves space under it until the next line. Packing would put trackers
  out of their order.
