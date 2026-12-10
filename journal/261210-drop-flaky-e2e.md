# Three flaky browser tests removed

> Purpose
>
> Records why three e2e tests were removed on 2026-12-10, and what they checked.

## 1. The request

John asked whether the fling test was the only flaky test, then: "lets remove the flaky tests -
they cost us more than they benefit us."

## 2. What the CI history showed

The e2e logs of the last 60 CI runs (10 November to 10 December 2026) were read for every test
that failed, or passed only on its retry. Confirmed:

- `touch.spec.ts`, a fast swipe up on a phone gliding to a tall tracker's top in one movement
  (K116, K118): failed in 23 runs, 6 of them on the retry too. It had been skipped on CI since
  2026-12-09 (JOH-32), and it failed once locally on 2026-12-10 at load average ~10.
- `screens.spec.ts`, a light or a hard trackpad flick moving one screen (K45, K94): failed in 3
  runs (10, 15 and 30 November).
- `trackers.spec.ts`, Add tracker on the folded bar's second line beside Settings at 375px, and
  the new tracker page fitting (K124): failed in 2 runs (2 and 10 December). Add tracker sat
  16.5px off Settings' line.

The unit tests and the API tests did not flake in those runs.

Strongly supported: the first two read the browser's momentum frame by frame, and a busy runner
drops frames. Suspected: the third measures while the bar is still settling.

## 3. What changed

- The three tests are gone. `touch.spec.ts` loses its `fling` and `tops` helpers, and the CI skip
  goes with them.
- `docs/development.md` §3.3 says a flaky test is removed, not skipped, and lists the three.
  `docs/deployment.md` no longer mentions the skip.
- JOH-34 records what each test checked. JOH-32 stays open for the product question: whether a
  fling over the strip of days stops short on a slow phone.

## 4. What is deliberately not done

- No replacement checks. A new one for any of the three must not time the browser frame by
  frame.
- The e2e retry on CI stays at one, and the 15-minute limit stays.
- The decisions K45, K94, K116, K118 and K124 stand. Only their automatic checks are gone.
