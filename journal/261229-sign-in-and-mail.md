# 2026-12-29: sign-in, OAuth and mail

> Purpose: what the review of sign-in, OAuth and mail changed in the API. The decisions are K453 to K455.

## 1. What was asked

John asked for the findings of the whole-codebase review to be fixed. This is the share that covers accounts,
connections and mail.

## 2. What changed

- **Sessions, connections and tokens** are stored in the same transaction as a check that the password, or the
  session asking, is still the account's own.
- **A disabled account's reset links** do nothing until it is enabled, and the unused ones are deleted.
- **A busy database** is OAuth's 503 with `Retry-After` on the token and revoke endpoints, as the docs said.
- **A refused app's page** says what can be done. A client id that is no URL gets that page too.
- **The mail log** holds the status and the name of Resend's error, never its message, which may repeat the address.
- **Old OAuth rows** are cleared hourly, before the day's copy is written. Until now only the next connection
  request cleared them.
- **`tracker-admin`** copies the database before a pending migration, as the API does at startup (K468).
- **Refusals** have one typed list, one status table and one handler, so a new route needs no `try` of its own.
- **Written once now:** the config's defaults, a link's lifetime, a token's prefix, the MCP path and the scopes.

## 3. Tests for what already worked

Several safeguards could be removed with every test green. Each has a test now, and each test was seen to fail
with its line broken:

- a disabled account's session, the account budget after its first hour, and the signed-in browser it lets past
- the mail limits under parallel requests, and mail going out after the reply
- the backup thread going round again, and a copy cut short
- another origin refused on every route that writes

## 4. Worth knowing

- **A race test needs both requests held at the same point.** Two of them started both threads together and
  sometimes passed with the check removed. They now meet at the password hash, after the first check.
- **A real lock tests a busy database.** The old test replaced the function that would have hit it, so it never
  saw the 500.

## 5. What is left

- The tracker and programme routes still have `try` blocks that a handler could replace. They wait for the split
  of `app.py`.
