# Press animation feedback, counting one set, and the Edit plan bar easing in

> Purpose: what John's feedback of 2026-12-02 on the press animation (K204, K205) and on counting
> sets turned out to be caused by, what was decided (K206–K210), and what was learnt building it.

## 1. The feedback and its causes

John sent six items. Each was traced before anything was built (engineering-team run
`manual-20261202T131211Z`, evaluation report F1–F8):

1. **Is the animation choice per user or per machine?** Per device, by design: K205 kept it in
   `tracker-settings-v1` like Marks. Confirmed by reading the store and the sync path. John wants
   it on the account.
2. **Random favours a few animations.** It did not, in the long run: 90,000 simulated presses of
   the shipped `nextPressAnimation('random')` came out between 9,872 and 10,168 each (confirmed).
   Short runs clump, and Pop, Wiggle and Stamp look alike on a 64px box (filed as JOH-17).
   Particles were suspected of being clipped by the cells' `container-type: size`; a covering test
   with pointer events on the particles found none covered (confirmed not the cause).
3. **Press to try it plays off to the right.** The layer centred on the whole button (mark,
   gap and caption): 58px right of the mark at 1440 wide (measured).
4. **The ripple is thin.** Two 2.5px rings.
5. **The bar jumps in Edit plan.** Measured frame by frame: the bar went from −135px to 0 and the
   first tracker's heading from 109px to 182px in one frame. A slide on the bar alone would still
   have read as a jump, since the page moved too.
6. **A timed exercise with sets doesn't count them** (sent mid-run). Not time vs reps: a new
   timed exercise with 3 sets counted locally, and John's timed Back extensions and Hangs counted in
   production. A read-only query of the production database showed Deep Squats saved with
   `sets: 1, duration: 120`, and K198 counted only from 2 sets (confirmed). The MCP tools could not
   show this (filed as JOH-18).

## 2. What was decided

John's picks are in `request.md` of the run and in `docs/decisions.md` §4.37:

- **K206:** the press animation is the account's, in a nullable `settings.press_animation`
  (migration 22). NULL keeps "unpicked", which K205's reduced-motion default needs. A device's pick
  from before K206 is uploaded once to an account whose settings have none, then leaves the device
  key.
- **K207:** an exercise with 1 or more sets counts sets ("Count from 1 set (Recommended)"). The
  client and the API are held to one shared fixture, `fixtures/counted-sets.json`.
- **K208:** Random deals from a shuffled deck, so every nine presses play all nine.
- **K209:** Ripple is a wave of ink, then two 4px rings (mockup option C).
- **K210:** the bar and the page ease in over 300ms and out over 200ms ("Do A, but make it slower");
  under reduced motion the bar fades for 150ms and nothing moves. John's Chrome reports reduced
  motion, so he sees the fade.

The mockup is `brand/design-system/mockups/261202-ripple-and-edit-bar`.

## 3. What was learnt building it

- **Tailwind v4's translate utilities set the `translate` property, not `transform`.** A transform
  animation on the bar added to its `-translate-y-[110%]` instead of replacing it, so on closing
  the bar vanished at once. The bar is animated with `translate` now.
- **A CSS transition beats a Web Animation in the cascade.** The bar's own transition starts on the
  same class switch, so `playEditBarMotion` reads its style to start the transition, then cancels it.
- **The page's transform fooled the screen sprint.** It measures screens with
  `getBoundingClientRect`, which includes the transform. 120ms into a 200ms ease it saw the page
  resting across two screens and moved it on. The e2e test for K115 caught it (Food ended 684px
  away). `pageEasing()` makes the sprint wait, on the mouse path (`settle`) and on touch (`place`).
- **The code review caught two defects the unit tests could not see:**
  - The wave had no `fill`, so after 520ms it fell back to its base style, a solid square of ink
    over the box for about 460ms.
  - A bar floated by keyboard focus was animated anyway and popped back.
  Both were fixed, with tests. The wave fix was checked in the browser: opacity 0 at 600ms.
- **Two e2e tests measured mid-motion** once the bar eased in: the K99 test read the bar's foot
  while it was still sliding (774 expected vs 691 settled). It now waits for the bar's and the page's
  animations to end before measuring, as does the new K210 test between its phases.
- `touch.spec.ts:78` (a fling in Edit plan) failed once in a full local run and passed 3 of 3 alone
  and in a second full run: the known flake on GitHub #75, noted there (strongly supported).
- The worktree's local stack ran on a copy of `api/.data`, so migration 22 never touched John's own
  local database.

## 4. What is deliberately not done

- Pop, Wiggle and Stamp were not made more distinct (JOH-17). That is a visual change, so it needs a
  mockup, and John did not ask for it.
- Marks and Theme stay on the device: John chose "Press animation only".
- There is no way back to "unpicked" once a pick is made. The Settings list has no Default row, and
  none was asked for.
- Toggling Edit plan twice within 300ms can leave the first page animation running under the
  second, so the page may jump briefly at its end. The reviewer judged it not worth the
  complexity, and so did this run.
- An e2e check on the ripple's last frame (opacity after the wave ends) was not added. The browser
  check above is the evidence.
