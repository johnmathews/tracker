# Dependabot: Vite's dev-server hole and three action bumps

> Purpose
>
> Records the fix for Dependabot alert 13 (JOH-57) on 2026-12-21, the three GitHub Actions bumps
> shipped with it, and the semver ReDoS that `npm audit` found along the way.

## 1. The alert

Alert 13 (`GHSA-p4f5-76q4-ffq7`, critical) covers Vite `>= 8.3.0, < 8.3.7`. The lockfile held
8.3.5. Vite's resolver embedded part of the request URL, unescaped, in two virtual modules, so an
HTTP request to the dev server could inject code into a module Vite trusts.

- **Exposure here:** only while the dev server listens on the network. Phone checks over
  Tailscale start it with `npm run dev -- --host`, so the developer's Mac was open to anyone on
  the same Wi-Fi or tailnet for those sessions.
- **Not exposed:** the live site. The Dockerfile builds `dist/` and nginx serves it, so the dev
  server never runs in production.

## 2. The fix

- **Vite** went from `^8.2.2` (locked 8.3.5) to `^8.4.4`, the version Dependabot's PR #100
  proposed. The lockfile also moved Vite's own dependencies: rolldown 1.2.15 → 1.5.1, postcss
  8.5.31 → 8.5.35, `@oxc-project/types` 0.155.0 → 0.163.0 and source-map-js 1.2.2 → 1.3.0.
- **semver** went from 6.3.1 / 7.8.5 to 6.3.2 / 7.8.6 by `npm audit fix`. `npm audit` reported
  `GHSA-rfgr-cjwv-66j6`, a moderate ReDoS in range parsing, before Dependabot had raised an alert.
  The ranges come from package manifests in the repo, so it was not exploitable here.
- **Actions**, pinned by SHA, each SHA checked against its tag with `gh api`:
  - `astral-sh/setup-uv` v10.3.2 → v10.4.2 (#99)
  - `actions/setup-node` v7.1.0 → v7.2.0 (#98)
  - `docker/login-action` v4.7.0 → v4.8.0 (#72)

The change landed as one push to `main`, and Dependabot closes its four PRs once it sees the
versions there. `npm audit` and `pip-audit` both report no known vulnerabilities after the change.
