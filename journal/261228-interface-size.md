# 2026-12-28: one size for the whole interface

> Purpose: why Settings › Labs has Interface size, and how it scales the app. The decisions are K410
> and K411.

## 1. What John asked for

John had been setting the browser to 75%, mostly because the Settings dialog looked too big. He asked
for a Labs setting that scales the whole interface.

## 2. What was picked

Mockup `261228-ui-scale` put two questions, and he picked A for both:

- The day boxes keep their size. Text, buttons, margins and dialogs scale.
- Settings takes the activity modal's sizes on a laptop or desktop, for every account.

## 3. How it scales

- Almost every size comes from one unit, `--u`, so the setting multiplies that.
- CSS `zoom` was ruled out: dragging, the scroll stops and the menus measure in screen pixels.
- At 2576 × 1281 the Settings dialog is 1344 × 1166 at 75%, the same as the browser at 75%.
- In a small window most text is already at its least size, so the setting changes less there.

## 4. Two things found while building

- The Settings dialog resizes with the setting, which moved − and + away from the pointer. The page
  now resizes 600ms after the last press.
- With Settings' smaller controls, "100%" was 1px too wide for its field. `text-size.spec.ts` caught
  it. The field's width now follows its text as well as its height.

## 5. Shipped

John tried it on the local stack, on a copy of the data, and approved it. It went to `main` in one push.
