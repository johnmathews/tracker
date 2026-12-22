# Faster test suites

> Purpose
>
> Records why CI took over 20 minutes in December 2026, the changes made on 2026-12-22, and
> what was left alone.

## 1. The problem

- The e2e job was cancelled at its 25-minute limit on 2026-12-22 (run 51016925360). Its rerun passed
  in 23.5 minutes, so one push took 51 minutes.
- The suite had grown to 584 tests on one runner, two at a time. The ten slowest tests were 7% of
  the time, so no handful of tests was to blame.
- The API's 3,079 tests ran one at a time in 9 to 10 minutes. Building the app took 70% of its time
  on Pydantic models for the same 24 MCP tools, again for every test with a client.

## 2. What changed

- **e2e in four shards**, each on its own runner. The repo is public, so the minutes are free.
- **API tests on four workers** (pytest-xdist, with pytest-cov for the coverage), and each MCP
  tool's schema built once per run (`api/tests/conftest.py`). On 64 tests the shared schemas cut
  CPU time from 20.6 s to 13.6 s. Coverage is 99.84%.
- **A port per checkout.** Every worktree used 5179 and reused a server already there, so one
  session's suite could test another session's code.
- **A build, not the dev server.** A page load took 250 requests on the dev server and takes 10 on
  the build, about a third less time. Editing a file no longer breaks a run in progress.

- **Vitest on five workers locally.** Its default was 11 on John's Mac. With another session's
  browser suite running, 11 workers took 188 seconds and 24 tests hit the 5-second limit. Five
  workers took 92 seconds and every test passed. GitHub keeps Vitest's default.

Checked on John's Mac at a load near 30: the browser suite passed in 5.7 minutes (583 tests, 1
skipped) and the API suite in 2.3 to 3.6 minutes.

## 3. Decisions

- John: the full e2e suite runs only on GitHub. Locally, run the specs for the screens that
  changed. `main` may go red more often; a red run never deploys.
- The style guide stays out of production. The e2e build is a Vite mode, not an environment
  variable, so no stray setting can switch it on, and CI fails if it is in `dist/`.
- Left alone: the fixed waits and the axe checks in both themes. Cutting them risks coverage for
  less gain.
