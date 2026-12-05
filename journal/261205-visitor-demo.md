# Try the demo

> Purpose: why a visitor can now try Tracker without an account, how a demo account works, and
> what was decided and found along the way (K212–K217).

## 1. Why

John asked whether Tracker had a demo mode. It didn't: `seed-demo` is local-only, so a visitor to
the public host had to sign up to see anything. Of three options, John chose the second: guest
sessions. Each visitor gets a real account of their own, filled with sample weeks, that ends
after a day.

## 2. What changed

- **The API** (migration 24): `users.guest_until` and `users.guest_client`.
  - `POST /api/auth/guest` makes a guest. It seeds the guest in the same transaction, and a failed
    seed leaves no guest.
  - `POST /api/auth/keep` turns a guest into a member under an email.
  - A guest's sign-out deletes it, and a sweep deletes ended guests: when a guest is made, on
    sign-in, and in the hourly backup thread.
  - Guests get 403 `guest` from tokens, import and the email routes. `token_user` and
    `tracker-admin token create` refuse them.
  - `transaction()` now nests as a savepoint, so a guest's creation and its seed share one
    transaction.
- **The web app**:
  - The session store learned `startDemo`, `keep`, `isGuest` and `demoEnded`.
  - The sync store learned `rename`, and `hold` and `release` for the keep request.
  - New: the DemoNotice primitive and card, `DemoStatus` on every page, and `KeepAccountDialog`.
  - The sign-in form has Try the demo, and the sign-out question has the demo's words.
  - Settings hides Connections and Import for a guest.
- **Docs**: [the spec](../docs/specs/2026-12-05-visitor-demo.md), [api.md](../docs/api.md) §3 to
  §8, the README, [deployment.md](../docs/deployment.md), K212–K217, and voice.md's "The visitor
  demo".

## 3. Decisions and what we learned

- **A guest is an ordinary account with an end time.** The evaluation found every per-user table
  cascades from `users`. So deletion is one `DELETE`, and nothing else needed a guest case.
- **Kept accounts count as sign-ups.** Without that, 3 guests an hour from one client, each kept,
  would get round the hourly sign-up limit (K216).
- **Holding sync, not stopping it.** The first build stopped sync during the keep request, so the
  week behind the dialog flashed "Loading your data…". Sync now holds: nothing goes out, and the
  stores keep what they show.
- **The guest name never shows.** Profile showed "Signed in as guest-…" until review caught it.
  It now says "Signed in to a demo account".
- **The hourly limit counts guests made, not guests alive.** Review in `/done` found that the
  first build counted live rows, and a guest's sign-out deletes its row. So a loop of Try the demo
  and sign out never reached the limit, and each round held the write lock for a whole seed. The
  count now lives in the API process, like lockout's (confirmed by a test that loops three times).
- **Two races closed in the same review.** A sign-out racing another tab's Keep no longer fails
  with a server error, and a Keep that returns after another tab signed out leaves that tab's
  choice alone.
- **Behind a proxy, the per-client limit needs `CLIENT_IP_HEADER`.** Without it every visitor is
  one client, and 3 demos an hour serve everyone (api.md §8).

## 4. Left open

Low-risk follow-ups, not built:

- The connect consent screen asks a guest for a password it doesn't have.
- A two-tab race while keeping.
- A rolled-back sweep's log count.
- A possible second Set-Cookie on keep.
