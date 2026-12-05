# Visitor demo

> Purpose
>
> How a visitor tries Tracker without an account. "Try the demo" makes a short-lived account of
> their own, filled with sample data. It is the authority for the visitor demo's build.

**Status:** asked for by John on 2026-12-05 ("lets do a visitor demo"), option 2 of three: guest
sessions. Answers taken from John the same day: 24 hours, deleted then or on sign-out; a visitor
can keep the demo as a real account; guests have their own cap, apart from `MAX_USERS`; guests get
no import, API tokens, MCP or email. Screens picked on mockup
[261205-visitor-demo](../../brand/design-system/mockups/261205-visitor-demo/README.md): 1A, 2B,
3A, 4A, 5A (K212–K217). Built.

## 1. Terms

- **Guest:** an account made by Try the demo. It is an ordinary account with an end time
  (`users.guest_until`). Every endpoint, cache and cascade treats it like any other account,
  except where §3 says otherwise.
- **Member:** every other account, made by sign-up or an invite, or a guest that was kept.
- **Keep:** turn a guest into a member by adding an email and a password.
- **Sweep:** deleting every guest whose end time has passed.

## 2. Rules

- **D1. A guest needs nothing from the visitor.** `POST /api/auth/guest` with `{}` makes the
  account, signs it in and returns 201. The account is named `guest-` and 16 random URL-safe
  characters, with no `@`, so no mail route can match it. Its password hash is a fixed string that
  argon2 cannot parse, so nobody can sign in to it with a password. The UI never shows the name: it
  says "demo account".
- **D2. A guest comes filled.** In the transaction that makes it, the guest gets what
  `tracker-admin seed-demo` makes: three weeks of marks, three items' details and the 5×5
  programme running. The dates come from `config.today()`. The shared library is never touched.
  If the seed fails, no guest is left.
- **D3. A guest lasts 24 hours.** The 24 hours is fixed, not a setting. Its session ends at
  `guest_until` and never slides past it. A guest session past that time is refused even before
  the sweep removes the account.
- **D4. A guest is deleted twice over.**
  - Sign-out deletes it at once, with every row it owns (the cascades).
  - A sweep deletes ended guests when a guest is made, on every sign-in, and at the start of the
    hourly backup thread. A failed sweep never stops the backup.
  - Each sweep logs one line with a count and no names. Deleted guests stay in the daily backups
    until those roll off, up to 7 days, like any deleted data.
- **D5. Guests have their own caps.** They don't count towards `MAX_USERS` or the hourly sign-up
  limit.
  - `MAX_GUESTS` (default 20) is the most live guests at once. At the cap: 403 `demo-full`, with
    `Retry-After`.
  - `MAX_GUESTS=0` turns the demo off: 403 `demo-off`, and `/auth/options` says `demo: false`, so
    the button is hidden.
  - `GUESTS_PER_CLIENT_HOUR` (default 3) is how many guests one client may make in a rolling
    hour, counted from when each was made, even once deleted, so signing out gives no place
    back. Past it: 429 `too-many`, with `Retry-After`. A client is counted as lockout counts it,
    so behind a proxy the API needs `CLIENT_IP_HEADER` and `TRUSTED_PROXIES`
    ([deployment.md](../deployment.md) §1).
- **D6. A guest can't reach outside the app.**
  - 403 `guest` from personal tokens (`GET`, `POST` and `DELETE /api/tokens`), import, and the
    confirm and resend email routes.
  - A token on a guest's account is refused, and `tracker-admin token create` refuses to make one.
    OAuth can't reach a guest either, since approving a connection signs in with a password.
  - Ask is off for a guest whatever `tracker-admin ask` says, and only admins publish.
  - Export works.
- **D7. Keeping a guest keeps everything.** `POST /api/auth/keep` with `{email, password}` keeps
  the user id, so every tracker, mark and run stays.
  - It refuses as sign-up does: `email`, `password`, `exists`, `closed`, `too-many`. A refusal
    leaves the guest as it was.
  - Once kept, the account counts towards `MAX_USERS` and the hourly sign-up limit, its session
    lasts as long as any member's, and a confirm mail goes out when mail is on.
  - The web app refuses to keep while changes on the device are unsent (`unsent`). It holds sync
    during the request, then moves the device's cache, outbox and runs to the new name.

## 3. Screens and copy

The copy lives in [voice.md](../../brand/design-system/project/voice.md), "The visitor demo".
The screens:

- **The way in (1A).** Under the sign-in form, after an "or" rule: a full-width secondary "Try the
  demo" button and one caption line. When the demo can't start, an InlineMessage takes the
  caption's place.
- **Inside the demo (2B).** On every page, the DemoNotice: one line under the header, "Demo
  account, deleted tomorrow at 21:40. Keep this account", in the visitor's local time. Settings
  has no Connections tab and no Import, and the import prompt never shows. Profile says "Signed
  in to a demo account".
- **Keeping it (3A).** "Keep this account" opens a Dialog over the page: email, password and repeat
  password, then Cancel and Keep account. A taken email gets its own line under Email. Once kept,
  the notice goes and focus moves to the page's title.
- **When it has ended (4A).** The sign-in card's intro says the demo ended and was deleted. The
  app forgets the ended demo's data on the device.
- **Signing out (5A).** Always asks: "End the demo?", with Cancel and End demo.

## 4. Non-goals

- No change to how members sign up, sign in or confirm email.
- No admin view of guests beyond `tracker-admin users` marking them and counting them apart.
- No analytics on demo use.
- No browser-only demo, and no demo that works before the first contact with the API.
- `tracker-admin seed-demo` stays local-only: it makes a fixed, confirmed account with a known
  password, which must never exist on a public host.

## 5. Where it lives

- API: `api/src/tracker_api/auth.py` (`create_guest`, `delete_account`, `delete_guests`,
  `keep_guest`), `seed.py` (`seed_guest`), `app.py` (the routes and the guest gate), `backup.py`
  (the hourly sweep). Reference: [api.md](../api.md) §2 to §8.
- Web: `src/stores/session.ts` (`startDemo`, `keep`, `isGuest`), `src/stores/sync.ts` (`hold`,
  `release`, `rename`), `src/components/LoginForm.vue`, `DemoStatus.vue`,
  `KeepAccountDialog.vue`, and the DemoNotice primitive (`src/components/ui/demo-notice/`).
- Design system: the DemoNotice card, and the Dialog, ConfirmDialog, Button and Panel cards'
  notes on the demo.
- Tests: `api/tests/test_guest.py`, `src/components/__tests__/Demo.spec.ts`, `e2e/demo.spec.ts`.
