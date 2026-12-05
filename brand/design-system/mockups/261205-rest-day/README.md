# How a rest day looks in the week

**Question:** how a day marked as a rest day looks in a tracker's week, so that choosing to rest
reads as a win. A rest day is per tracker. It is marked by pressing the day's name in the grid's
heading, and pressing it again undoes it. A rest day keeps the run of met days going. Marks still
work on a rest day, so a set or two is recorded as usual. There is no weekly rest goal. These parts
stay as they are: the boxes, the marks, a met day's green underline (K60) and the rows.

**Status:** decided (K218).

**Link:** https://claude.ai/artifact/XsfRTbYBX6uz9MMEYKdrye

## Decided in round 2

Two new rows in Settings › Appearance, between Marks and Press animation:

1. **Rest days:** a RadioCard, Band or Name only, each with a small Tue–Thu week as its picture.
   Band by default. Saved with the account.
2. **Rest day colour:** a RadioCard in columns, Green (the default), Blue, Violet or Sand, each with
   a swatch of its band shade holding "Wed rest" in its ink. Each colour is a pair of shades per
   theme, measured: the ink at least 4.5:1 on `canvas` and on its band, and the box, `pen` and
   `pen-missed` at least 3:1 on the band. A free colour picker is left out because it could choose
   a band the boxes and marks don't show on.

| Colour | Ink light / dark | Band light / dark |
| --- | --- | --- |
| Green | `#2f6e47` / `#7fd69c` | `#e2efe4` / `#1e3326` |
| Blue | `#2f5f9e` / `#9cc0f0` | `#e2ebf7` / `#213049` |
| Violet | `#5a4aa0` / `#b9a9f2` | `#ebe5f6` / `#2e2842` |
| Sand | `#6b5a3e` / `#d6c29a` | `#efe6d6` / `#352e22` |

Green overlaps with `pen`, which the system keeps for a day done well, and a met day's name is
already green and underlined. A green rest day has no underline and says "rest" under its name.

On a day marked as rest whose marks also reach the daily goal, the rest look wins.

## Decision

Round 1: both looks, A (a band down the day) and B (the name only), chosen as a preference in
Settings › Appearance. The band green rather than violet, and the colour chosen in Settings ›
Appearance. John, 2026-12-05: "do option A and option B, let the user choose which as a preference
in the settings > appearance tab. for option A, the background color for the rest day should be
green rather than purple. the color should be choosable by the user in settings > appearance".

Round 2: the two rows, the four colours and the defaults as shown. John, 2026-12-05, picked "Yes, as shown (Recommended)". Recorded as K218.

## Rounds

- **1, 2026-12-05:** A (band), B (name only) and C (looks like a met day), all in violet but C.
  John chose A and B as a setting, with a choosable colour, green by default. C dropped.
- **2, 2026-12-05:** the two Appearance rows, four colours with green first, and the week following
  the picks. John accepted them as shown.
