# Dependabot: the December triage

> Purpose
>
> Records the triage of the seven open Dependabot alerts on 2026-12-10, what each one exposed,
> and how the lockfile now clears them.

## 1. The alerts

All seven were npm dev dependencies in `package-lock.json`. None reach the production image: the
Dockerfile runs `npm ci` in a build stage and ships only `dist/` on nginx.

| Alert   | Package     | Locked | Fixed in | Exposure here                                                    |
| ------- | ----------- | ------ | -------- | ---------------------------------------------------------------- |
| 8       | cross-spawn | 7.0.6  | 7.1.0    | Critical. Windows-only command injection. Dev and CI run macOS and Linux. |
| 10, 11  | cross-spawn | 7.0.6  | 7.1.1    | Windows-only argument and command injection. Same as above.      |
| 6       | minimatch   | 11.0.3 | 11.0.7   | Slow compile of long wildcard patterns. Patterns come from repo config. |
| 9       | minimatch   | 11.0.3 | 11.0.8   | `escape()` output mismatch. Only lint tooling uses minimatch, on patterns from repo config. |
| 4, 12   | glob        | 13.0.6 | 14.0.6   | `ignore` pattern limits. Only js-beautify's CLI uses glob, and @vue/test-utils never runs it. |

None was exploitable in this project. They were fixed anyway because the fix is a lockfile change.

## 2. The fix

- **cross-spawn**: `npm update cross-spawn` moved it to 7.1.2, inside eslint's and npm-run-all2's
  `^7.0.x` ranges.
- **minimatch**: the existing override (added for the November alert, #57) went from `^11.0.3`
  to `^11.0.8`, which resolves to 11.0.12.
- **glob**: js-beautify 2.0.3 asks for `glob ^13.0.6`, and no 13.x release carries the fix
  (13.0.7 predates it). A new override forces `^14.0.6`, which resolves to 14.0.9. glob 14 still
  exports `globSync` and `hasMagic`, the two names js-beautify's CLI imports.

`npm audit` reports 0 vulnerabilities afterwards. Every frontend CI step passed locally: lint,
format, type-check, 2,943 unit tests, the build, the token and design-system checks, and 222 e2e
tests.

## 3. When to drop the overrides

Remove the `glob` override once js-beautify depends on glob 14 or later. Remove the `minimatch`
override once nothing in `npm ls minimatch` resolves below 11.0.8 without it.
