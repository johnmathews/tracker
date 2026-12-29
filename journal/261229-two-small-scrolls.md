# 2026-12-29: two small scrolls make a big one

> Purpose: how "two little scrolls" became a setting, and what the dots' spacing turned out to be.
> The decisions are K498, K500 and K499 (mockup `261229-dots-room`).

## 1. The scrolls

- John's two small scrolls, about 0.1 seconds apart, didn't change tracker at the home display.
- The first guess was the trackpad: its push is 0.30 of the window, about 345px there against about 220px where
  it was tuned. Two made-up 86px swipes stayed on every tracker in Chromium. K498 makes two such swipes move on.
- John said it still didn't work, then that localhost did. The first try was probably on the live site, which
  didn't have the change (not checked).
- A recorder in the local dev server then showed a **mouse**: single 13px clicks, moving on at the second.
- Replayed through the code from before and after K498, John's mouse and trackpad recordings move on the same
  number of times. So K498 is not what John liked. The 2 clicks of K436 are.
- The live account most likely has a higher count saved in Labs, since K436 left saved counts alone (inferred:
  the live setting wasn't read). Choosing Sensitive there saves 2.
- Ask which device it is before building anything for a scroll.
- A page can rest up to half a pixel from a tracker's edge. In a zoomed browser, a first step smaller than a
  pixel was taken for a scroll inside the tracker, and the rest of that swipe was ignored. Fixed too.

## 2. The dots

- John took the screenshot for the layout with less space. It measures as the roomy one (E of K444).
- The dots stand 9px under the tracker's colour line and 20px over the hairline. K443 placed them midway from
  the name, and the colour line takes up some of that space.
- So a lower threshold would change nothing in that window. John picked B of the mockup: centred, with
  12u more from 1100px tall.
